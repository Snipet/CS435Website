/**
 * What the page shows of the engine's traces: the operations of each step on
 * each implementation, in the words of slides 27–28 and 35–36, with the
 * running times of slides 30 and 37; step titles; the marks on the program
 * text; the bindings and declarations so far; the rows comparing static and
 * dynamic scoping.
 */
import type { Tone } from '$lib/components/ui/types';
import type { Diagnostic } from '$lib/theory/diagnostics';
import type { Span } from '$lib/theory/regex/ast';
import type { Bound, DynamicRun, RunEvent } from '$lib/theory/scope/dynamic';
import { valueText } from '$lib/theory/scope/dynamic';
import type {
	Declaration,
	Resolution,
	ResolveStep,
	ScopeInfo,
	Use
} from '$lib/theory/scope/resolve';
import { entryText, itemText, type Entry, type NameKind } from '$lib/theory/scope/symtab';
import { lineOf } from '$lib/theory/scope/syntax';
import type { TypeStep } from '$lib/theory/scope/typecheck';
import { printType } from '$lib/theory/scope/types';

/** The kinds of names of slide 9, as the page names them. */
export const KIND_TEXT: Record<NameKind, string> = {
	variable: 'variable',
	parameter: 'parameter',
	function: 'function',
	class: 'class name',
	field: 'class member',
	method: 'class-member function'
};

export function scopeText(s: ScopeInfo): string {
	switch (s.kind) {
		case 'global':
			return 'the global scope';
		case 'function':
			return `the scope of ${s.name}`;
		case 'class':
			return `the scope of class ${s.name}`;
		case 'block':
			return s.owner === 'while'
				? 'the while body'
				: s.owner === 'if'
					? 'the if branch'
					: s.owner === 'else'
						? 'the else branch'
						: 'a block';
	}
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const line = (source: string, span: Span) => lineOf(source, span.start);
const tables = (n: number) => `${n} table${n === 1 ? '' : 's'}`;

/** One line of the step's title, e.g. "Declare x: VarDecl, variable, at level 2". */
export function stepTitle(step: ResolveStep, source: string, res: Resolution): string {
	switch (step.kind) {
		case 'enter':
			return `Enter ${scopeText(step.scope)}: level ${step.scope.level}`;
		case 'exit':
			return step.scope.kind === 'global'
				? 'Exit the global scope: every use is linked'
				: `Exit ${scopeText(step.scope)}: back to level ${step.table.level}`;
		case 'declare': {
			const d = step.decl;
			const what = `Declare ${d.name}: ${d.nodeClass}, ${KIND_TEXT[d.kind]}, at level ${d.level}`;
			if (step.outcome === 'multiple') return `${what}: multiply declared`;
			if (step.outcome === 'hides') return `${what}: refused (Java)`;
			return d.ahead ? `${what}, before the bodies` : what;
		}
		case 'use': {
			const u = step.use;
			const what = `Use of ${u.name}: ${u.nodeClass}`;
			const d = step.found && res.declById.get(step.found.decl);
			if (d) return `${what}, bound to the ${d.nodeClass} on line ${line(source, d.nameSpan)}`;
			if (step.builtin) return `${what}, a library function`;
			return `${what}: undeclared`;
		}
	}
}

/** The problems a trace finds, each with the index of the step that finds it. */
export function stepErrors(
	steps: readonly { diagnostics: readonly Diagnostic[] }[]
): { step: number; diagnostic: Diagnostic }[] {
	return steps.flatMap((s, step) => s.diagnostics.map((diagnostic) => ({ step, diagnostic })));
}

/** The operations a step performs on one implementation, and their running time. */
export interface Ops {
	lines: string[];
	cost: string;
}

/** Method 1, a list of hash tables (slides 27–28; running times, slide 30). */
export function listOps(step: ResolveStep, source: string, res: Resolution): Ops {
	switch (step.kind) {
		case 'enter':
			return {
				lines: [
					`Increment the current level number: now ${step.scope.level}.`,
					`Add a new empty hash table to the back of the list, for ${scopeText(step.scope)}.`
				],
				cost: 'Time to initialize a new, empty hash table: probably proportional to its capacity.'
			};
		case 'exit':
			return {
				lines: [
					`Remove the last table from the list: ${step.removed.length ? step.removed.map(entryText).join('; ') : 'it is empty'}.`,
					`Decrement the current level number: now ${step.table.level}.`
				],
				cost: 'O(1), if memory deallocation is ignored.'
			};
		case 'declare': {
			const d = step.decl;
			const look = `Look up ${d.name} in the last table in the list (level ${d.level})`;
			if (step.outcome === 'multiple')
				return {
					lines: [
						`${look}: ${entryText(step.inLast!)} is there.`,
						`Issue a "multiply declared ${d.kind}" error; ${d.name} is not added.`
					],
					cost: 'Expected O(1) time.'
				};
			const lines = [`${look}: not there.`];
			for (const p of step.probes)
				lines.push(
					`Java: look up ${d.name} in the table of level ${p.level}: ${p.found ? `${entryText(p.found)}, a ${KIND_TEXT[p.found.kind]} of ${d.fn}` : 'not there'}.`
				);
			if (step.outcome === 'hides')
				lines.push(
					'Issue an error: an inner scope cannot define a variable of an outer scope (Java).'
				);
			else lines.push(`Add ${entryText(entryOf(d))} to the last table.`);
			return { lines, cost: 'Expected O(1) time.' };
		}
		case 'use': {
			const u = step.use;
			const lines = step.probes.map((p, i) => {
				const where =
					i === 0 ? `the last table (level ${p.level})` : `the table of level ${p.level}`;
				return `Look up ${u.name} in ${where}: ${p.found ? `found ${entryText(p.found)}` : 'not there'}.`;
			});
			lines.push(useOutcome(step, source, res));
			return {
				lines,
				cost: `Looked in ${tables(step.probes.length)}; the worst case is O(depth of nesting).`
			};
		}
	}
}

/** Method 2, a hash table of lists (slides 35–36; running times, slide 37). */
export function hashOps(step: ResolveStep, source: string, res: Resolution): Ops {
	switch (step.kind) {
		case 'enter':
			return {
				lines: [`Increment the current level number: now ${step.scope.level}.`],
				cost: 'O(1).'
			};
		case 'exit': {
			const lines = [
				step.scanned === 1
					? 'Scan the one list in the table, looking at its first item.'
					: `Scan all ${step.scanned} lists in the table, looking at the first item on each.`
			];
			const level = step.table.level + 1;
			if (step.removedItems.length)
				lines.push(
					`Remove the items of level ${level}: ${step.removedItems.map((e) => `${e.name}: ${itemText(e)}`).join('; ')}.`
				);
			else lines.push(`No first item is at level ${level}.`);
			if (step.emptied.length)
				lines.push(
					`${step.emptied.join(', ')} ${step.emptied.length === 1 ? 'has' : 'have'} an empty list now and ${step.emptied.length === 1 ? 'leaves' : 'leave'} the table.`
				);
			lines.push(`Decrement the current level number: now ${step.table.level}.`);
			return {
				lines,
				cost: `Proportional to the number of names in the symbol table (${step.scanned}).`
			};
		}
		case 'declare': {
			const d = step.decl;
			const f = step.first;
			const look = f
				? `Look up ${d.name}: found; the first item of its list is ${itemText(f)}.`
				: `Look up ${d.name}: not found.`;
			if (step.outcome === 'multiple')
				return {
					lines: [
						look,
						`Level ${f!.level} = the current level: issue a "multiply declared ${d.kind}" error.`
					],
					cost: 'Expected O(1) time.'
				};
			if (step.outcome === 'hides')
				return {
					lines: [
						look,
						`Level ${f!.level} ≠ ${d.level}, but ${d.name} is a ${KIND_TEXT[f!.kind]} of ${d.fn}: issue an error (Java).`
					],
					cost: 'Expected O(1) time.'
				};
			const entry = entryOf(d);
			return {
				lines: f
					? [
							look,
							`Level ${f.level} ≠ the current level ${d.level}: add ${itemText(entry)} to the front of ${d.name}’s list.`
						]
					: [look, `Add ${d.name} to the table with the list ${itemText(entry)}.`],
				cost: 'Expected O(1) time.'
			};
		}
		case 'use': {
			const u = step.use;
			const f = step.found;
			return {
				lines: [
					f
						? `Look up ${u.name}: found; the first item of its list is ${itemText(f)}.`
						: `Look up ${u.name}: not found.`,
					useOutcome(step, source, res)
				],
				cost: 'Expected O(1) time.'
			};
		}
	}
}

/** The entry a declaration makes. */
function entryOf(d: Declaration): Entry {
	return {
		name: d.name,
		type: d.type,
		level: d.level,
		decl: d.id,
		kind: d.kind,
		namespace: 'name'
	};
}

function useOutcome(step: Extract<ResolveStep, { kind: 'use' }>, source: string, res: Resolution) {
	const u = step.use;
	if (step.found) {
		const d = res.declById.get(step.found.decl);
		return d
			? `Link the ${u.nodeClass} to the ${d.nodeClass} of ${d.name} on line ${line(source, d.nameSpan)}.`
			: `Link the ${u.nodeClass} to its declaration.`;
	}
	if (step.builtin) return `${u.name} is in no table: it is a library function.`;
	const what = u.nodeClass === 'CallExpr' ? 'function' : 'variable';
	return step.later
		? `In no table: issue an "undeclared ${what}" error (${u.name} is declared later, on line ${line(source, step.later.nameSpan)}).`
		: `In no table: issue an "undeclared ${what}" error.`;
}

// ── the same step under other rules ───────────────────────────────────

const resolveKey = (s: ResolveStep): string =>
	s.kind === 'declare'
		? `declare ${s.decl.id}`
		: s.kind === 'use'
			? `use ${s.use.id}`
			: `${s.kind} ${s.scope.node ?? 'global'}`;

const typeKey = (s: TypeStep): string => `${s.node} ${s.nodeClass} ${s.span.start}`;

function sameStep<T>(
	key: (s: T) => string,
	from: readonly T[],
	at: number | null,
	to: readonly T[]
): number | null {
	if (at === null || !from[at]) return null;
	const k = key(from[at]);
	const i = to.findIndex((s) => key(s) === k);
	return i < 0 ? null : i;
}

/**
 * The step of trace `to` that processes what step `at` of trace `from` does
 * (the same declaration, use or scope), for the same program under other
 * rules; null (the last step) when there is none.
 */
export const sameResolveStep = (
	from: readonly ResolveStep[],
	at: number | null,
	to: readonly ResolveStep[]
): number | null => sameStep(resolveKey, from, at, to);

/** The step of phase 2 that checks the same node, under other rules. */
export const sameTypeStep = (
	from: readonly TypeStep[],
	at: number | null,
	to: readonly TypeStep[]
): number | null => sameStep(typeKey, from, at, to);

// ── marks on the program text ─────────────────────────────────────────

export interface Mark {
	start: number;
	end: number;
	tone: Tone;
	/** What the mark is, e.g. "use" or "declaration" (shown as a tooltip and spoken). */
	label: string;
}

/** Marks for a step of phase 1: the scope, the declaration or the use and what it binds to. */
export function resolveMarks(step: ResolveStep, res: Resolution): Mark[] {
	switch (step.kind) {
		case 'enter':
		case 'exit':
			return step.scope.span
				? [{ ...step.scope.span, tone: 'info', label: scopeText(step.scope) }]
				: [];
		case 'declare': {
			const d = step.decl;
			const marks: Mark[] = [];
			const clash = step.inLast ?? step.hidden;
			const other = clash && res.declById.get(clash.decl);
			if (other) marks.push({ ...other.nameSpan, tone: 'muted', label: 'earlier declaration' });
			marks.push({
				...d.nameSpan,
				tone: step.outcome === 'added' ? 'accept' : 'reject',
				label: step.outcome === 'added' ? 'declaration' : 'refused declaration'
			});
			return marks;
		}
		case 'use': {
			const marks: Mark[] = [];
			const d = step.found && res.declById.get(step.found.decl);
			if (d) marks.push({ ...d.nameSpan, tone: 'accept', label: 'its declaration' });
			if (step.later)
				marks.push({ ...step.later.nameSpan, tone: 'muted', label: 'later declaration' });
			marks.push({
				...step.use.span,
				tone: step.found || step.builtin ? 'active' : 'reject',
				label: step.found || step.builtin ? 'use' : 'undeclared use'
			});
			return marks;
		}
	}
}

/** Marks for a step of phase 2. */
export function typeMarks(step: TypeStep): Mark[] {
	const errors = step.diagnostics.filter((d) => d.severity === 'error');
	const marks: Mark[] = [
		{
			...step.span,
			tone: errors.length ? 'reject' : 'active',
			label: errors.length ? 'type error' : 'checked'
		}
	];
	for (const d of step.diagnostics)
		if (d.span && (d.span.start !== step.span.start || d.span.end !== step.span.end))
			marks.push({
				...d.span,
				tone: d.severity === 'error' ? 'reject' : 'muted',
				label: d.severity
			});
	return marks;
}

/** Marks for an event of the dynamic run: the use and the declaration it binds to. */
export function runMarks(e: RunEvent, res: Resolution): Mark[] {
	switch (e.kind) {
		case 'use': {
			const marks: Mark[] = [];
			const d = e.bound && res.declById.get(e.bound.decl);
			if (d) marks.push({ ...d.nameSpan, tone: 'accept', label: 'active declaration' });
			marks.push({ ...e.span, tone: e.bound ? 'active' : 'reject', label: 'use' });
			return marks;
		}
		case 'declare':
			return [{ ...e.span, tone: 'accept', label: 'declaration made active' }];
		case 'call':
		case 'return':
			return [{ ...e.span, tone: 'info', label: e.kind }];
		case 'print':
			return [{ ...e.span, tone: 'active', label: 'output' }];
		case 'skip':
			return [{ ...e.span, tone: 'muted', label: 'skipped' }];
		case 'stop':
			return e.span ? [{ ...e.span, tone: 'reject', label: 'stop' }] : [];
		case 'start':
			return [];
	}
}

export interface Segment {
	text: string;
	mark: Mark | null;
}

export interface ListingLine {
	number: number;
	/** Offset of the line's first character. */
	start: number;
	segments: Segment[];
}

/** The program's lines, split where marks start and end (a later mark covers an earlier one). */
export function listingLines(source: string, marks: readonly Mark[]): ListingLine[] {
	const lines: ListingLine[] = [];
	let start = 0;
	const text = source.endsWith('\n') ? source.slice(0, -1) : source;
	for (const [i, raw] of text.split('\n').entries()) {
		const end = start + raw.length;
		const cuts = new Set([start, end]);
		for (const m of marks) for (const p of [m.start, m.end]) if (p > start && p < end) cuts.add(p);
		const points = [...cuts].sort((a, b) => a - b);
		const segments: Segment[] = [];
		for (let k = 0; k + 1 < points.length; k++) {
			const a = points[k];
			const b = points[k + 1];
			let mark: Mark | null = null;
			for (const m of marks) if (m.start <= a && b <= m.end && m.start < m.end) mark = m;
			const prev = segments[segments.length - 1];
			if (prev && prev.mark === mark) prev.text += source.slice(a, b);
			else segments.push({ text: source.slice(a, b), mark });
		}
		lines.push({ number: i + 1, start, segments });
		start = end + 1;
	}
	return lines;
}

// ── tables of bindings and declarations ───────────────────────────────

export interface BindingRow {
	use: Use;
	line: number;
	/** The declaration it binds to, or null (library function or undeclared). */
	decl: Declaration | null;
	declLine: number | null;
	/** What it binds to, in words. */
	target: string;
}

/** The uses linked up to step `upTo` (inclusive), in the order they were processed. */
export function bindingRows(res: Resolution, upTo: number, source: string): BindingRow[] {
	return res.uses
		.filter((u) => u.step <= upTo)
		.map((u) => {
			const decl = u.decl === null ? null : (res.declById.get(u.decl) ?? null);
			return {
				use: u,
				line: line(source, u.span),
				decl,
				declLine: decl ? line(source, decl.nameSpan) : null,
				target: decl
					? `${decl.nodeClass} ${decl.name}: ${printType(decl.type)}, ${decl.level}`
					: u.builtin
						? `library function ${u.builtin.name}: ${printType(u.builtin.type)}`
						: 'undeclared'
			};
		});
}

/** The declarations processed up to step `upTo` (inclusive). */
export function declarationRows(res: Resolution, upTo: number): Declaration[] {
	return res.declarations.filter((d) => d.step <= upTo);
}

// ── static and dynamic scoping ─────────────────────────────────────────

export interface ScopingRow {
	use: number;
	name: string;
	line: number;
	/** The function the use is in. */
	fn: string | null;
	/** Static scoping: the declaration (from phase 1), or null. */
	static: { decl: Declaration } | null;
	/** Dynamic scoping: each declaration the use bound to during the run. */
	dynamic: {
		decl: Declaration | null;
		fn: string | null;
		type: string;
		count: number;
		values: string[];
	}[];
	/** Times the run found no active declaration. */
	unbound: number;
	/** The use ran. */
	reached: boolean;
	/** Dynamic scoping bound it to a declaration static scoping does not (or to none). */
	differs: boolean;
}

/** One row per use of a variable (VarExpr), in program order. */
export function scopingRows(res: Resolution, run: DynamicRun, source: string): ScopingRow[] {
	return res.uses
		.filter((u) => u.nodeClass === 'VarExpr')
		.sort((a, b) => a.span.start - b.span.start)
		.map((u) => {
			const stat = u.decl === null ? null : (res.declById.get(u.decl) ?? null);
			const dyn = run.uses.get(u.id);
			const dynamic = (dyn?.bindings ?? []).map((b) => ({
				decl: res.declById.get(b.decl) ?? null,
				fn: b.fn,
				type: printType(b.type),
				count: b.count,
				values: b.values
			}));
			const reached = !!dyn;
			const differs =
				reached &&
				((dyn.unbound > 0 && stat !== null) ||
					dynamic.some((b) => b.decl?.id !== stat?.id) ||
					(stat === null && dynamic.length > 0));
			return {
				use: u.id,
				name: u.name,
				line: line(source, u.span),
				fn: u.fn,
				static: stat ? { decl: stat } : null,
				dynamic,
				unbound: dyn?.unbound ?? 0,
				reached,
				differs
			};
		});
}

/** One line describing an event of the run. */
export function eventText(e: RunEvent, source: string, res: Resolution): string {
	switch (e.kind) {
		case 'start':
			return 'The global declarations are made; main is called next.';
		case 'call':
			return `Call ${e.fn}: its declarations become active as it runs.`;
		case 'declare': {
			const b = e.binding;
			const value = b.kind === 'function' ? '' : ` = ${valueText(b.value)}`;
			return `${capitalize(KIND_TEXT[b.kind])} ${printType(b.type)} ${b.name}${value} is now active (${b.nodeClass}, line ${line(source, e.span)}).`;
		}
		case 'use': {
			const what = e.write ? 'Assignment to' : e.nodeClass === 'CallExpr' ? 'Call of' : 'Use of';
			if (!e.bound)
				return e.nodeClass === 'CallExpr' && (e.name === 'print' || e.name === 'printf')
					? `${what} ${e.name}: a library function.`
					: `${what} ${e.name}: no declaration of ${e.name} is active.`;
			return `${what} ${e.name}: the most recent active declaration is ${boundText(e.bound, res, source)}${e.nodeClass === 'VarExpr' ? `, value ${valueText(e.value)}` : ''}.`;
		}
		case 'print':
			return `Output: ${JSON.stringify(e.text.replace(/\n$/, ''))}.`;
		case 'return':
			return `${e.fn} returns${e.value.kind === 'void' ? '' : ` ${valueText(e.value)}`}: its declarations are no longer active.`;
		case 'skip':
			return e.reason;
		case 'stop':
			return e.reason;
	}
}

/** "int x in f1 (line 3)", "the global int x (line 1)", "the function g (line 9)". */
export function boundText(b: Bound, res: Resolution, source: string): string {
	const d = res.declById.get(b.decl);
	const at = d ? ` (line ${line(source, d.nameSpan)})` : '';
	const name = d?.name ?? '';
	if (d?.kind === 'function' || d?.kind === 'method') return `the function ${name}${at}`;
	if (!b.fn) return `the global ${printType(b.type)} ${name}${at}`;
	return `${printType(b.type)} ${name} in ${b.fn}${at}`;
}
