/**
 * What a program must satisfy before it runs, and the return addresses of its
 * call sites. Names: one method per name, a method `main` without
 * parameters, parameters named once per method, every name a parameter of the
 * method it is used in, every call to a method of the class with as many
 * arguments as it has parameters. Types: Int and Bool, as in Cool; `+ - *`
 * and `<` `<=` take Ints, `=` two values of one type, the condition of `if`
 * is a Bool and its branches have one type, an argument has its parameter's
 * type, a body its method's return type.
 *
 * Return addresses (Run-time Environments, slides 25–27): every call site has
 * a marker, `(*)`, `(**)`, …, the place execution resumes after the call. A
 * marker written in the source labels the call before it; a call left
 * unmarked gets the smallest marker no call has. `readProgram` gives them in
 * source order, the calls in main first and then those of the other methods;
 * `numberSites` gives them in the order a run first reaches the calls (what
 * `analyzeProgram` does), so that slide 15's Example 2, written without
 * markers, gets slide 25's: `f(3)` in main is `(*)`, `f(x - 1)` in f `(**)`.
 */
import type { Diagnostic } from '../diagnostics';
import type { Span } from '../regex/ast';
import {
	parseProgram,
	type CallExpr,
	type Expr,
	type MarkerToken,
	type Method,
	type ParseResult,
	type Program,
	type TypeName
} from './syntax';

export interface CallSite {
	/** Index in source order: `CallExpr.site`. */
	id: number;
	/** `(*)`, `(**)`, … */
	marker: string;
	stars: number;
	/** The marker is written in the source (else it is given here). */
	written: boolean;
	markerSpan: Span | null;
	/** The method the call is in. */
	method: string;
	callee: string;
	span: Span;
	/** The call as written, white space collapsed: `f(x - 1)`. */
	text: string;
}

export interface ReadResult {
	/** Null while the text has errors. */
	program: Program | null;
	/** The call sites of the program, in source order. */
	sites: CallSite[];
	diagnostics: Diagnostic[];
}

/** The marker with `stars` stars: `(*)`, `(**)`. */
export const markerText = (stars: number): string => `(${'*'.repeat(stars)})`;

const TYPES: readonly string[] = ['Int', 'Bool'];

const listText = (names: readonly string[]): string =>
	names.length <= 1
		? (names[0] ?? '')
		: `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Every call in `e`, in source order (the order of their closing parentheses). */
function callsIn(e: Expr, out: CallExpr[] = []): CallExpr[] {
	switch (e.kind) {
		case 'call':
			for (const a of e.args) callsIn(a, out);
			out.push(e);
			break;
		case 'if':
			callsIn(e.cond, out);
			callsIn(e.then, out);
			callsIn(e.else, out);
			break;
		case 'block':
			for (const x of e.body) callsIn(x, out);
			break;
		case 'binary':
			callsIn(e.left, out);
			callsIn(e.right, out);
			break;
	}
	return out;
}

/** Checks names and types; returns the diagnostics. */
export function checkProgram(program: Program): Diagnostic[] {
	const diagnostics: Diagnostic[] = [];
	const methods = new Map<string, Method>();
	for (const m of program.methods) {
		if (methods.has(m.name))
			diagnostics.push({
				severity: 'error',
				message: `Method ${m.name} is defined twice.`,
				span: m.nameSpan
			});
		else methods.set(m.name, m);
	}
	const main = methods.get('main');
	if (!main)
		diagnostics.push({
			severity: 'error',
			message: 'There is no method main: the program starts by calling main.',
			span: program.methods.length ? undefined : { start: 0, end: 0, source: null }
		});
	else if (main.params.length > 0)
		diagnostics.push({
			severity: 'error',
			message: 'main takes no arguments.',
			span: main.params[0].span
		});

	const names = [...methods.keys()];
	for (const m of program.methods) {
		const scope = new Map<string, TypeName | null>();
		for (const p of m.params) {
			const known = TYPES.includes(p.type);
			if (!known)
				diagnostics.push({
					severity: 'error',
					message: `Unknown type ${p.type}: the types are Int and Bool.`,
					span: p.typeSpan
				});
			if (scope.has(p.name))
				diagnostics.push({
					severity: 'error',
					message: `Parameter ${p.name} of ${m.name} is declared twice.`,
					span: p.span
				});
			else scope.set(p.name, known ? (p.type as TypeName) : null);
		}
		const returns = TYPES.includes(m.returnType) ? (m.returnType as TypeName) : null;
		if (!returns)
			diagnostics.push({
				severity: 'error',
				message: `Unknown type ${m.returnType}: the types are Int and Bool.`,
				span: m.typeSpan
			});

		/** The type of `e`, or null when it is unknown (an error was reported). */
		const typeOf = (e: Expr): TypeName | null => {
			switch (e.kind) {
				case 'int':
					return 'Int';
				case 'bool':
					return 'Bool';
				case 'var': {
					if (!scope.has(e.name)) {
						const params = [...new Set(m.params.map((p) => p.name))];
						diagnostics.push({
							severity: 'error',
							message: params.length
								? `Unknown name ${e.name}: the parameters of ${m.name} are ${listText(params)}.`
								: `Unknown name ${e.name}: ${m.name} has no parameters.`,
							span: e.span
						});
						return null;
					}
					return scope.get(e.name) ?? null;
				}
				case 'call': {
					const argTypes = e.args.map(typeOf);
					const target = methods.get(e.name);
					if (!target) {
						diagnostics.push({
							severity: 'error',
							message: `Unknown method ${e.name}: the class defines ${listText(names)}.`,
							span: e.nameSpan
						});
						return null;
					}
					if (target.params.length !== e.args.length) {
						diagnostics.push({
							severity: 'error',
							message: `${e.name} takes ${plural(target.params.length, 'argument')}; this call passes ${e.args.length}.`,
							span: e.span
						});
					} else {
						target.params.forEach((p, i) => {
							const t = argTypes[i];
							if (t && TYPES.includes(p.type) && t !== p.type)
								diagnostics.push({
									severity: 'error',
									message: `Argument ${i + 1} of ${e.name} is ${t}; the parameter ${p.name} is ${p.type}.`,
									span: e.args[i].span
								});
						});
					}
					return TYPES.includes(target.returnType) ? (target.returnType as TypeName) : null;
				}
				case 'if': {
					const c = typeOf(e.cond);
					if (c && c !== 'Bool')
						diagnostics.push({
							severity: 'error',
							message: `The condition of if is ${c}; it must be Bool.`,
							span: e.cond.span
						});
					const a = typeOf(e.then);
					const b = typeOf(e.else);
					if (a && b && a !== b) {
						diagnostics.push({
							severity: 'error',
							message: `The branches of if are ${a} and ${b}; they must have one type.`,
							span: e.span
						});
						return null;
					}
					return a ?? b;
				}
				case 'block': {
					let t: TypeName | null = null;
					for (const x of e.body) t = typeOf(x);
					return t;
				}
				case 'binary': {
					const a = typeOf(e.left);
					const b = typeOf(e.right);
					if (e.op === '=') {
						if (a && b && a !== b)
							diagnostics.push({
								severity: 'error',
								message: `= compares two values of one type; these are ${a} and ${b}.`,
								span: e.span
							});
						return 'Bool';
					}
					for (const [side, t, operand] of [
						['left', a, e.left],
						['right', b, e.right]
					] as const) {
						if (t && t !== 'Int')
							diagnostics.push({
								severity: 'error',
								message: `${e.op} takes Int operands; the ${side} one is ${t}.`,
								span: operand.span
							});
					}
					return e.op === '<' || e.op === '<=' ? 'Bool' : 'Int';
				}
			}
		};

		const body = typeOf(m.body);
		if (body && returns && body !== returns)
			diagnostics.push({
				severity: 'error',
				message: `${m.name} returns ${returns}, but its body is ${body}.`,
				span: m.body.span
			});
	}
	return diagnostics;
}

/**
 * The marker each call site carries: the ones written, then the others as
 * the module comment says. Problems with written markers are diagnostics.
 */
export function callSites(
	text: string,
	parsed: Pick<ParseResult, 'calls' | 'callEnds' | 'tokens' | 'markers'>,
	program: Program
): { sites: CallSite[]; diagnostics: Diagnostic[] } {
	const diagnostics: Diagnostic[] = [];
	const { calls, callEnds, tokens, markers } = parsed;
	const byClose = new Map(callEnds.map((t, i) => [t, i]));
	const written = new Map<number, MarkerToken>();
	const owner = new Map<number, number>();
	const describe = (site: number) =>
		`${collapse(text.slice(calls[site].span.start, calls[site].span.end))}`;
	for (const m of markers) {
		const before = tokens[m.after];
		let site: number | undefined;
		if (before?.kind === 'punct' && before.text === ')') site = byClose.get(m.after);
		else if (before?.kind === 'punct' && before.text === ';' && tokens[m.after - 1]?.text === ')')
			site = byClose.get(m.after - 1);
		const marker = markerText(m.stars);
		if (site === undefined) {
			diagnostics.push({
				severity: 'warning',
				message: `${marker} does not follow a call, so it marks nothing.`,
				span: m.span
			});
			continue;
		}
		if (written.has(site)) {
			diagnostics.push({
				severity: 'warning',
				message: `The call ${describe(site)} is already marked ${markerText(written.get(site)!.stars)}; ${marker} is left out.`,
				span: m.span
			});
			continue;
		}
		const other = owner.get(m.stars);
		if (other !== undefined) {
			diagnostics.push({
				severity: 'error',
				message: `${marker} already marks the call ${describe(other)}: every call site has its own return address.`,
				span: m.span
			});
			continue;
		}
		written.set(site, m);
		owner.set(m.stars, site);
	}

	// The calls of each method, main's first.
	const order: { method: string; site: number }[] = [];
	const methods = [...program.methods].sort(
		(a, b) => Number(b.name === 'main') - Number(a.name === 'main')
	);
	const methodOf = new Map<number, string>();
	for (const m of program.methods) for (const c of callsIn(m.body)) methodOf.set(c.site, m.name);
	for (const m of methods)
		for (const c of callsIn(m.body)) order.push({ method: m.name, site: c.site });

	const stars = new Map<number, number>();
	for (const [site, m] of written) stars.set(site, m.stars);
	let next = 1;
	for (const { site } of order) {
		if (stars.has(site)) continue;
		while (owner.has(next)) next++;
		stars.set(site, next);
		owner.set(next, site);
	}

	const sites = calls.map((c, id): CallSite => {
		const n = stars.get(id) ?? 0;
		const w = written.get(id);
		return {
			id,
			marker: markerText(n),
			stars: n,
			written: !!w,
			markerSpan: w?.span ?? null,
			method: methodOf.get(id) ?? '',
			callee: c.name,
			span: c.span,
			text: describe(id)
		};
	});
	return { sites, diagnostics };
}

/**
 * The sites with new markers for the calls the source leaves unmarked: the
 * smallest free marker to each, in the order of `first` (site ids, e.g. the
 * order a run reaches them), then the others in the order of their markers.
 */
export function numberSites(sites: readonly CallSite[], first: readonly number[]): CallSite[] {
	const taken = new Set(sites.filter((s) => s.written).map((s) => s.stars));
	const order = [...first, ...[...sites].sort((a, b) => a.stars - b.stars).map((s) => s.id)].filter(
		(id, i, all) => all.indexOf(id) === i && sites[id] && !sites[id].written
	);
	const stars = new Map<number, number>();
	let next = 1;
	for (const id of order) {
		while (taken.has(next)) next++;
		stars.set(id, next);
		taken.add(next);
	}
	return sites.map((s) => {
		const n = stars.get(s.id);
		return n === undefined ? s : { ...s, stars: n, marker: markerText(n) };
	});
}

/** The call as text: markers left out, white space runs as one space, none after `(` or before `)`. */
function collapse(s: string): string {
	return s
		.replace(/\(\*+\)/g, '')
		.replace(/\s+/g, ' ')
		.replace(/\(\s/g, '(')
		.replace(/\s\)/g, ')')
		.trim();
}

/** Parses and checks a program: what the tool runs. */
export function readProgram(text: string): ReadResult {
	const parsed = parseProgram(text);
	if (!parsed.program) return { program: null, sites: [], diagnostics: parsed.diagnostics };
	const checked = checkProgram(parsed.program);
	const marks = callSites(text, parsed, parsed.program);
	const diagnostics = [...parsed.diagnostics, ...checked, ...marks.diagnostics].sort(
		(a, b) => (a.span?.start ?? -1) - (b.span?.start ?? -1)
	);
	const ok = !diagnostics.some((d) => d.severity === 'error');
	return { program: ok ? parsed.program : null, sites: ok ? marks.sites : [], diagnostics };
}
