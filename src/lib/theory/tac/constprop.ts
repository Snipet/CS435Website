/**
 * Global constant propagation (Global Optimizations, slides 14–41).
 *
 * For each variable x and statement s, C(x, s, in) and C(x, s, out) take one
 * of the values ⊥ (unreachable, uninitialized, no information so far), a
 * constant c, or ⊤ (conflicting information: x is not a constant), ordered
 * ⊥ < c < ⊤ (slides 15, 38). The entry statement starts with C(x, s, in) = ⊤,
 * every other value with ⊥ (slide 30); statements are visited first to last,
 * pass after pass, and a statement that breaks one of rules 1–8 is updated:
 *
 * 1. C(x, pᵢ, out) = ⊤ for some i ⇒ C(x, s, in) = ⊤
 * 2. C(x, pᵢ, out) = c, C(x, pⱼ, out) = d, d ≠ c ⇒ C(x, s, in) = ⊤
 * 3. C(x, pᵢ, out) = c or ⊥ for all i ⇒ C(x, s, in) = c
 * 4. C(x, pᵢ, out) = ⊥ for all i ⇒ C(x, s, in) = ⊥
 * 5. C(x, s, out) = ⊥ if C(x, s, in) = ⊥
 * 6. C(x, x := c, out) = c if c is a constant
 * 7. C(x, x := f(…), out) = ⊤
 * 8. C(x, y := …, out) = C(x, y := …, in) if x ≠ y
 *
 * Rules 1–4 together are C(x, s, in) = lub { C(x, p, out) | p a predecessor
 * of s } (slide 39). As on the slides, rule 7 covers every right-hand side
 * other than a constant: `x := y` gives ⊤ even where y is a constant (each
 * variable is analyzed on its own). Statements that assign no variable
 * (branches, `param`, `*x := y`) leave every value as it is (rule 8).
 */
import { flowGraph, type FlowGraph } from './blocks';
import { defOf, variablesOf, type TacInstr, type TacOperand } from './types';

export const BOTTOM = '⊥';
export const TOP = '⊤';
/** ⊥, a constant, or ⊤. */
export type CpValue = typeof BOTTOM | typeof TOP | number;

/** lub in the order ⊥ < c < ⊤, constants incomparable (slide 39). */
export function lub(a: CpValue, b: CpValue): CpValue {
	if (a === BOTTOM) return b;
	if (b === BOTTOM) return a;
	if (a === TOP || b === TOP) return TOP;
	return a === b ? a : TOP;
}

export type CpRule = 'entry' | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/** The rule that gives C(x, s, in) from the values out of the predecessors. */
export function inRule(preds: readonly CpValue[]): 1 | 2 | 3 | 4 {
	if (preds.includes(TOP)) return 1;
	const consts = new Set(preds.filter((v) => typeof v === 'number'));
	if (consts.size > 1) return 2;
	if (consts.size === 1) return 3;
	return 4;
}

/** C(x, s, out) from C(x, s, in) (rules 5–8), with the rule used. */
export function transferConst(
	s: TacInstr,
	x: string,
	value: CpValue
): { value: CpValue; rule: 5 | 6 | 7 | 8 } {
	if (value === BOTTOM) return { value: BOTTOM, rule: 5 };
	if (defOf(s) !== x) return { value, rule: 8 };
	if (s.kind === 'copy' && s.src.kind === 'const') return { value: s.src.value, rule: 6 };
	return { value: TOP, rule: 7 };
}

export interface CpChange {
	var: string;
	point: 'in' | 'out';
	from: CpValue;
	to: CpValue;
	rule: CpRule;
}

export interface CpStep {
	/** Statement position in the flow graph. */
	stmt: number;
	pass: number;
	changes: CpChange[];
}

/** Values per statement position, then per variable. */
export type CpTable = Record<string, CpValue>[];

export interface ConstProp {
	flow: FlowGraph;
	vars: string[];
	/** The values set at the start (entry ⊤, all else ⊥). */
	initial: { in: CpTable; out: CpTable };
	in: CpTable;
	out: CpTable;
	steps: CpStep[];
	passes: number;
}

export interface ConstPropOptions {
	/** Variables to analyze (default: every variable of the code, in order of appearance). */
	vars?: readonly string[];
}

export function constantPropagation(
	instrs: readonly TacInstr[],
	opts: ConstPropOptions = {}
): ConstProp {
	const flow = flowGraph(instrs);
	const vars = [...(opts.vars ?? variablesOf(instrs))];
	const fill = (v: CpValue) => Object.fromEntries(vars.map((x) => [x, v]));
	const ins: CpTable = flow.stmts.map((_, k) => fill(k === 0 ? TOP : BOTTOM));
	const outs: CpTable = flow.stmts.map(() => fill(BOTTOM));
	const initial = { in: ins.map((r) => ({ ...r })), out: outs.map((r) => ({ ...r })) };
	const steps: CpStep[] = [];
	let passes = 0;
	let changed = true;
	while (changed) {
		changed = false;
		passes++;
		flow.stmts.forEach((i, k) => {
			const changes: CpChange[] = [];
			for (const x of vars) {
				if (k !== 0) {
					const preds = flow.pred[k].map((p) => (p < 0 ? TOP : outs[p][x]));
					const v = preds.reduce<CpValue>(lub, BOTTOM);
					if (v !== ins[k][x]) {
						changes.push({ var: x, point: 'in', from: ins[k][x], to: v, rule: inRule(preds) });
						ins[k][x] = v;
					}
				}
				const t = transferConst(instrs[i], x, ins[k][x]);
				if (t.value !== outs[k][x]) {
					changes.push({ var: x, point: 'out', from: outs[k][x], to: t.value, rule: t.rule });
					outs[k][x] = t.value;
				}
			}
			if (changes.length) {
				steps.push({ stmt: k, pass: passes, changes });
				changed = true;
			}
		});
	}
	return { flow, vars, initial, in: ins, out: outs, steps, passes };
}

/** The values after the first `count` steps. */
export function constPropAt(cp: ConstProp, count: number): { in: CpTable; out: CpTable } {
	const ins = cp.initial.in.map((r) => ({ ...r }));
	const outs = cp.initial.out.map((r) => ({ ...r }));
	for (const s of cp.steps.slice(0, count)) {
		for (const c of s.changes) (c.point === 'in' ? ins : outs)[s.stmt][c.var] = c.to;
	}
	return { in: ins, out: outs };
}

export const formatCpValue = (v: CpValue) => String(v);

/**
 * The code with each use of a variable replaced by its constant where
 * C(x, s, in) is a constant (slide 17: inspect the x = ? of a statement that
 * uses x). Returns the new instructions and the indices of those changed.
 */
export function applyConstants(
	instrs: readonly TacInstr[],
	cp: ConstProp
): { instrs: TacInstr[]; changed: number[] } {
	const at = new Map(cp.flow.stmts.map((i, k) => [i, k]));
	const changed: number[] = [];
	const out = instrs.map((s, i) => {
		const k = at.get(i);
		if (k === undefined) return s;
		const sub = (o: TacOperand): TacOperand => {
			const v = o.kind === 'var' ? cp.in[k][o.name] : undefined;
			return typeof v === 'number' ? { kind: 'const', value: v } : o;
		};
		const next = replaceOperands(s, sub);
		if (next !== s) changed.push(i);
		return next;
	});
	return { instrs: out, changed };
}

/**
 * The instruction with its value operands mapped (names used as addresses,
 * slots and callees stay). The same object when nothing changes.
 */
export function replaceOperands(s: TacInstr, f: (o: TacOperand) => TacOperand): TacInstr {
	const same = (a: TacOperand, b: TacOperand) =>
		a.kind === b.kind &&
		(a.kind === 'var' ? a.name === (b as typeof a).name : a.value === (b as typeof a).value);
	const m = (o: TacOperand) => {
		const r = f(o);
		return same(r, o) ? o : r;
	};
	switch (s.kind) {
		case 'binary': {
			const left = m(s.left);
			const right = m(s.right);
			return left === s.left && right === s.right ? s : { ...s, left, right };
		}
		case 'unary': {
			const arg = m(s.arg);
			return arg === s.arg ? s : { ...s, arg };
		}
		case 'copy': {
			const src = m(s.src);
			return src === s.src ? s : { ...s, src };
		}
		case 'store': {
			const src = m(s.src);
			return src === s.src ? s : { ...s, src };
		}
		case 'param': {
			const arg = m(s.arg);
			return arg === s.arg ? s : { ...s, arg };
		}
		case 'return': {
			if (!s.value) return s;
			const value = m(s.value);
			return value === s.value ? s : { ...s, value };
		}
		case 'branch': {
			if (!s.test) return s;
			const left = m(s.test.left);
			const right = m(s.test.right);
			return left === s.test.left && right === s.test.right
				? s
				: { ...s, test: { ...s.test, left, right } };
		}
		default:
			return s;
	}
}
