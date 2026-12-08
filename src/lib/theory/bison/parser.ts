/**
 * The parser bison makes of a grammar file, built with the LR engine of
 * `theory/grammar`: the canonical LR(1) automaton and its action/goto
 * table (Bottom-up Parsing III), with the precedence and associativity of
 * %left, %right and %nonassoc (Parsing with Bison, slide 4: a later line
 * binds tighter) settling shift/reduce conflicts. What they leave is settled
 * by bison's defaults (slides 12–14): shift over reduce, and the earlier rule
 * of a reduce/reduce conflict.
 *
 * A rule's precedence is that of its last token, or of the token after
 * `%prec`; the engine's table is used as it is, and the entries where a
 * `%prec` rule meets a shift are settled again with the rule's own
 * precedence, the same way.
 *
 * bison builds an LALR(1) parser and counts the conflicts of that table;
 * `summary` gives bison's message for it ("1 shift/reduce conflict"), and
 * the conflicts listed are those of the LR(1) table, with the LR(1) states
 * they are in.
 */
import type { Diagnostic } from '../diagnostics';
import {
	DEFAULT_MAX_STATES,
	lalr1Automaton,
	lr1Automaton,
	type Augmented,
	type LrAutomaton,
	type LrItem
} from '../grammar/lr';
import {
	lrTable,
	readPrecedence,
	rulePrecedence,
	type LrAction,
	type LrConflict,
	type LrResolution,
	type LrTable,
	type Precedence,
	type PrecedenceDeclaration
} from '../grammar/lr-table';
import { END_MARKER } from '../grammar/types';
import { ruleText } from './reader';
import type { BisonSpec } from './types';

/** bison's name for the end of the input. */
export const END_NAME = '$end';
/** bison's name for its added start symbol (rule 0: `$accept: exp $end`). */
export const ACCEPT_NAME = '$accept';

export interface ConflictReport {
	/** The LR(1) states that have it. */
	states: number[];
	/** The lookahead token (`$end` for the end of the input). */
	token: string;
	kind: 'shift/reduce' | 'reduce/reduce';
	/** The two items, as bison writes them: `exp: exp • '+' exp`. */
	items: [string, string];
	/** Rule ids: null for the shift, then the rule reduced; or the two rules of a reduce/reduce conflict. */
	rules: [number | null, number];
	/** What the parser does. */
	chosen: 'shift' | 'reduce' | 'error';
	/** The rule reduced when `chosen` is reduce. */
	chosenRule: number | null;
	by: 'precedence' | 'default';
	/**
	 * How it is settled: bison's line in Parser.output for a conflict that
	 * precedence settles (`Conflict between rule 2 and token '+' resolved as
	 * reduce (%left '+').`), else the default bison takes.
	 */
	text: string;
}

export interface BisonParser {
	spec: BisonSpec;
	/** The LR(1) automaton; null when it has too many states. */
	automaton: LrAutomaton | null;
	/** Its table as bison settles the conflicts; null when there is no automaton. */
	table: LrTable | null;
	/** The conflicts of the LR(1) table, the same conflict in several states listed once. */
	conflicts: ConflictReport[];
	/** Conflicts that no declaration settles in bison's LALR(1) table: what bison reports. */
	unresolved: { sr: number; rr: number };
	/** bison's messages about them: `warning: 1 shift/reduce conflict [-Wconflicts-sr]`. */
	summary: string[];
	diagnostics: Diagnostic[];
}

/** An item as bison writes it: `exp: exp • '+' term`, `$accept: • exp $end`. */
export function bisonItem(aug: Augmented, item: Pick<LrItem, 'production' | 'dot'>): string {
	const p = aug.productions[item.production];
	const accept = p.id === aug.production.id;
	const lhs = accept ? ACCEPT_NAME : p.lhs;
	const rhs = accept ? [...p.rhs, END_NAME] : p.rhs;
	if (rhs.length === 0) return `${lhs}: • %empty`;
	const parts = [...rhs.slice(0, item.dot), '•', ...rhs.slice(item.dot)];
	return `${lhs}: ${parts.join(' ')}`;
}

/** A token as bison's reports name it: `$end` for the end of the input. */
export const tokenName = (t: string): string => (t === END_MARKER ? END_NAME : t);

interface Candidate {
	action: LrAction;
	item: LrItem;
	production: number;
}

/**
 * One entry of the table settled as bison settles it (and as `lrTable` does),
 * with the precedence of each rule given by `ruleLevel`.
 */
function settleEntry(
	state: number,
	t: string,
	shift: Candidate | null,
	reduces: Candidate[],
	terminals: ReadonlyMap<string, Precedence>,
	ruleLevel: (production: number) => Precedence | null
): { action: LrAction | null; conflicts: LrConflict[] } {
	const conflicts: LrConflict[] = [];
	const conflict = (
		kind: LrConflict['kind'],
		a: Candidate,
		b: Candidate,
		resolution: LrResolution
	) =>
		conflicts.push({
			state,
			terminal: t,
			kind,
			items: [a.item, b.item],
			actions: [a.action, b.action],
			resolution
		});
	const resolve = (production: number): LrResolution => {
		const shiftAction: LrAction = { kind: 'shift', state: -1 };
		const tp = terminals.get(t);
		const rp = ruleLevel(production);
		if (!rp || !tp) return { action: shiftAction, by: 'default', reason: '' };
		if (tp.level > rp.level) return { action: shiftAction, by: 'precedence', reason: '' };
		if (rp.level > tp.level)
			return { action: { kind: 'reduce', production }, by: 'precedence', reason: '' };
		if (tp.assoc === 'left')
			return { action: { kind: 'reduce', production }, by: 'precedence', reason: '' };
		if (tp.assoc === 'right') return { action: shiftAction, by: 'precedence', reason: '' };
		return { action: { kind: 'error' }, by: 'precedence', reason: '' };
	};
	let shifting = shift !== null;
	let errorEntry = false;
	const kept: Candidate[] = [];
	for (const r of reduces) {
		const resolution = shift && shifting ? resolve(r.production) : null;
		if (!shift || !resolution || resolution.by === 'default') {
			kept.push(r);
			continue;
		}
		const kind = resolution.action.kind;
		conflict('shift/reduce', shift, r, {
			...resolution,
			action: kind === 'shift' ? shift.action : resolution.action
		});
		if (kind === 'shift') continue;
		shifting = false;
		if (kind === 'error') errorEntry = true;
		else kept.push(r);
	}
	if (shift && shifting && kept.length > 0)
		conflict('shift/reduce', shift, kept[0], {
			...resolve(kept[0].production),
			action: shift.action
		});
	for (const other of kept.slice(1))
		conflict('reduce/reduce', kept[0], other, {
			action: kept[0].action,
			by: 'default',
			reason: ''
		});
	return {
		action: errorEntry
			? { kind: 'error' }
			: shift && shifting
				? shift.action
				: (kept[0]?.action ?? null),
		conflicts
	};
}

/** The shift and the reduces of a state on each terminal, as lrTable finds them. */
function candidates(
	a: LrAutomaton,
	stateId: number
): Map<string, { shift: Candidate | null; reduces: Candidate[] }> {
	const aug = a.augmented;
	const isNonterminal = new Set(aug.grammar.nonterminals);
	const state = a.states[stateId];
	const targetOf = new Map(state.transitions.map((t) => [t.symbol, t.to]));
	const out = new Map<string, { shift: Candidate | null; reduces: Candidate[] }>();
	const entry = (t: string) => {
		let e = out.get(t);
		if (!e) {
			e = { shift: null, reduces: [] };
			out.set(t, e);
		}
		return e;
	};
	for (const item of state.items) {
		const p = aug.productions[item.production];
		const y = p.rhs[item.dot];
		if (y !== undefined) {
			if (isNonterminal.has(y)) continue;
			const to = targetOf.get(y);
			const e = entry(y);
			if (to !== undefined && (!e.shift || (e.shift.item.lookahead !== y && item.lookahead === y)))
				e.shift = { action: { kind: 'shift', state: to }, item, production: -1 };
			continue;
		}
		const accept = p.id === aug.production.id;
		const t = accept ? END_MARKER : item.lookahead!;
		const e = entry(t);
		if (e.reduces.some((c) => c.production === p.id)) continue;
		e.reduces.push({
			action: accept ? { kind: 'accept' } : { kind: 'reduce', production: p.id },
			item,
			production: p.id
		});
	}
	for (const e of out.values())
		e.reduces.sort((x, y) =>
			x.action.kind === 'accept' ? -1 : y.action.kind === 'accept' ? 1 : x.production - y.production
		);
	return out;
}

/**
 * The table of an automaton with bison's declarations: `lrTable`, with the
 * entries where a %prec rule meets a shift settled with that rule's
 * precedence. Rules without %prec are settled by the engine alone.
 */
export function bisonTable(a: LrAutomaton, spec: BisonSpec): LrTable {
	const declarations: PrecedenceDeclaration[] = spec.precedence.map((l) => ({
		assoc: l.assoc,
		terminals: [...l.tokens]
	}));
	const base = lrTable(a, { method: 'lr1', precedence: declarations });
	const withPrec = new Set(spec.rules.filter((r) => r.prec !== null).map((r) => r.id));
	if (withPrec.size === 0) return base;
	const g = a.augmented.grammar;
	const { terminals } = readPrecedence(g, declarations);
	const ruleLevel = (production: number): Precedence | null => {
		const rule = spec.rules[production];
		if (rule?.prec) return terminals.get(rule.prec) ?? null;
		return rulePrecedence(g, terminals, production).precedence;
	};
	const action = base.action.map((row) => [...row]);
	const redone = new Set<string>();
	const extra: LrConflict[] = [];
	const columnOf = new Map(base.terminals.map((t, i) => [t, i]));
	for (const state of a.states) {
		for (const [t, { shift, reduces }] of candidates(a, state.id)) {
			if (!shift || !reduces.some((r) => withPrec.has(r.production))) continue;
			const settled = settleEntry(state.id, t, shift, reduces, terminals, ruleLevel);
			action[state.id][columnOf.get(t)!] = settled.action;
			redone.add(`${state.id} ${t}`);
			extra.push(...settled.conflicts);
		}
	}
	const conflicts = [
		...base.conflicts.filter((c) => !redone.has(`${c.state} ${c.terminal}`)),
		...extra
	].sort((x, y) => x.state - y.state || columnOf.get(x.terminal)! - columnOf.get(y.terminal)!);
	return {
		...base,
		action,
		conflicts,
		unresolved: conflicts.filter((c) => c.resolution.by === 'default').length
	};
}

/** For specs: settles every entry with `settleEntry` (no %prec), to compare with lrTable. */
export function settleAll(
	a: LrAutomaton,
	declarations: readonly PrecedenceDeclaration[]
): {
	action: (LrAction | null)[][];
	conflicts: LrConflict[];
} {
	const g = a.augmented.grammar;
	const { terminals } = readPrecedence(g, declarations);
	const columns = [...g.terminals.filter((t) => t !== END_MARKER), END_MARKER];
	const action: (LrAction | null)[][] = [];
	const conflicts: LrConflict[] = [];
	for (const state of a.states) {
		const found = candidates(a, state.id);
		const row: (LrAction | null)[] = [];
		for (const t of columns) {
			const e = found.get(t);
			if (!e) {
				row.push(null);
				continue;
			}
			const settled = settleEntry(
				state.id,
				t,
				e.shift,
				e.reduces,
				terminals,
				(p) => rulePrecedence(g, terminals, p).precedence
			);
			row.push(settled.action);
			conflicts.push(...settled.conflicts);
		}
		action.push(row);
	}
	return { action, conflicts };
}

/** The precedence a rule has, and the token it comes from. */
function rulePrecedenceOf(
	spec: BisonSpec,
	terminals: ReadonlyMap<string, Precedence>,
	production: number
): { token: string | null; precedence: Precedence | null } {
	const rule = spec.rules[production];
	if (rule?.prec) return { token: rule.prec, precedence: terminals.get(rule.prec) ?? null };
	const r = rulePrecedence(spec.grammar, terminals, production);
	return { token: r.terminal, precedence: r.precedence };
}

/** The conflicts of a table as bison describes them, each listed once. */
function reports(spec: BisonSpec, table: LrTable): ConflictReport[] {
	const aug = table.augmented;
	const declarations = spec.precedence.map((l) => ({ assoc: l.assoc, terminals: [...l.tokens] }));
	const { terminals } = readPrecedence(spec.grammar, declarations);
	const rule = (p: number | null) =>
		p === null || p >= spec.rules.length
			? `rule 0 (${ACCEPT_NAME}: ${spec.start} ${END_NAME})`
			: `rule ${p + 1} (${ruleText(spec.rules[p])})`;
	const out: ConflictReport[] = [];
	const byKey = new Map<string, ConflictReport>();
	for (const c of table.conflicts) {
		const token = tokenName(c.terminal);
		const items: [string, string] = [bisonItem(aug, c.items[0]), bisonItem(aug, c.items[1])];
		const first = c.actions[0];
		const second = c.actions[1];
		const rules: [number | null, number] = [
			first.kind === 'reduce' ? first.production : null,
			second.kind === 'reduce' ? second.production : -1
		];
		const won = c.resolution.action;
		const chosen: ConflictReport['chosen'] =
			won.kind === 'reduce' ? 'reduce' : won.kind === 'error' ? 'error' : 'shift';
		const chosenRule = won.kind === 'reduce' ? won.production : null;
		let text: string;
		if (c.kind === 'reduce/reduce') {
			text = `Reduce using ${rule(rules[0])} rather than ${rule(rules[1])}: bison reduces by the earlier rule.`;
		} else if (c.resolution.by === 'default') {
			const r = rulePrecedenceOf(spec, terminals, rules[1]);
			const ruleMissing = !r.precedence;
			const tokenMissing = !terminals.get(c.terminal);
			const missing =
				ruleMissing && tokenMissing
					? `the rule or for ${token}`
					: ruleMissing
						? r.token === null
							? 'the rule (it has no token)'
							: `the rule (its token ${r.token} has none)`
						: token;
			text = `Shift ${token} rather than reduce using ${rule(rules[1])}: no precedence is declared for ${missing}, and bison shifts.`;
		} else {
			const r = rulePrecedenceOf(spec, terminals, rules[1]);
			const tp = terminals.get(c.terminal)!;
			const head = `Conflict between rule ${rules[1] + 1} and token ${token} resolved as`;
			if (chosen === 'error') text = `${head} an error (%nonassoc ${token}).`;
			else if (r.precedence && tp.level !== r.precedence.level)
				text =
					chosen === 'shift'
						? `${head} shift (${r.token} < ${token}).`
						: `${head} reduce (${token} < ${r.token}).`;
			else text = `${head} ${chosen} (%${tp.assoc} ${token}).`;
		}
		const key = JSON.stringify([c.kind, token, items, rules, chosen, chosenRule]);
		const seen = byKey.get(key);
		if (seen) {
			if (!seen.states.includes(c.state)) seen.states.push(c.state);
			continue;
		}
		const report: ConflictReport = {
			states: [c.state],
			token,
			kind: c.kind,
			items,
			rules,
			chosen,
			chosenRule,
			by: c.resolution.by,
			text
		};
		byKey.set(key, report);
		out.push(report);
	}
	return out;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Builds the parser of a grammar file; see the module comment. */
export function buildParser(spec: BisonSpec, opts?: { maxStates?: number }): BisonParser {
	const diagnostics: Diagnostic[] = [];
	const maxStates = opts?.maxStates ?? DEFAULT_MAX_STATES;
	const automaton = lr1Automaton(spec.grammar, { trace: false, maxStates });
	if (automaton.truncated) {
		diagnostics.push({
			severity: 'error',
			message: `The LR(1) automaton has more than ${maxStates} states; the parser is not built.`
		});
		return {
			spec,
			automaton: null,
			table: null,
			conflicts: [],
			unresolved: { sr: 0, rr: 0 },
			summary: [],
			diagnostics
		};
	}
	const table = bisonTable(automaton, spec);
	const lalr = bisonTable(lalr1Automaton(automaton), spec);
	const unresolved = {
		sr: lalr.conflicts.filter((c) => c.kind === 'shift/reduce' && c.resolution.by === 'default')
			.length,
		rr: lalr.conflicts.filter((c) => c.kind === 'reduce/reduce').length
	};
	const summary: string[] = [];
	const check = (found: number, expected: number | null, kind: string, flag: string) => {
		if (expected !== null) {
			if (found !== expected)
				summary.push(`error: ${kind} conflicts: ${found} found, ${expected} expected`);
		} else if (found > 0) summary.push(`warning: ${plural(found, `${kind} conflict`)} [${flag}]`);
	};
	check(unresolved.sr, spec.expect.sr, 'shift/reduce', '-Wconflicts-sr');
	check(
		unresolved.rr,
		spec.expect.rr ?? (spec.expect.sr !== null ? 0 : null),
		'reduce/reduce',
		'-Wconflicts-rr'
	);
	return {
		spec,
		automaton,
		table,
		conflicts: reports(spec, table),
		unresolved,
		summary,
		diagnostics
	};
}
