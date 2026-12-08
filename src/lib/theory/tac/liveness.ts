/**
 * Liveness analysis (Global Optimizations, slides 42–53; Register Allocation,
 * slide 13).
 *
 * A variable x is live at statement s if some statement s′ uses x, there is a
 * path from s to s′, and that path has no assignment to x in between
 * (slide 44). L(x, s, in) and L(x, s, out) are computed with the four rules
 * (slides 47–50), all false at first (slide 51), statement by statement from
 * the last to the first, until every statement satisfies the rules:
 *
 * 1. L(x, p, out) = ∨ { L(x, s, in) | s a successor of p }
 * 2. L(x, s, in) = true if s refers to x on the right-hand side
 * 3. L(x, x := e, in) = false if e does not refer to x
 * 4. L(x, s, in) = L(x, s, out) if s does not refer to x
 *
 * The decks are silent on what is live when the code ends: `liveOnExit` says
 * (Register Allocation, slide 13 has b live there). `*x := y` reads x and y;
 * `x := *y` reads y; `store f, fa` reads f; `f := load fa` reads no variable.
 */
import { flowGraph, type FlowGraph } from './blocks';
import { defOf, sortVariables, usesOf, variablesOf, type TacInstr } from './types';

export interface LivenessOptions {
	/** Variables live after the last statement (and at every jump to the exit). */
	liveOnExit?: readonly string[];
}

/** One update: a statement whose sets broke the rules, and its new sets. */
export interface LivenessStep {
	/** Statement position in the flow graph. */
	stmt: number;
	/** The pass, from 1: each pass visits the statements from last to first. */
	pass: number;
	before: { in: string[]; out: string[] };
	in: string[];
	out: string[];
}

export interface Liveness {
	flow: FlowGraph;
	/** Every variable of the code, in `compareVariables` order. */
	vars: string[];
	/** Live sets per statement position, sorted. */
	in: string[][];
	out: string[][];
	liveOnExit: string[];
	steps: LivenessStep[];
	/** Passes made, the last one changing nothing. */
	passes: number;
}

const sameSet = (a: readonly string[], b: readonly string[]) =>
	a.length === b.length && a.every((x, i) => x === b[i]);

/** The live set before s, given the live set after it (rules 2–4). */
export function transferLive(s: TacInstr, out: readonly string[]): string[] {
	const def = defOf(s);
	const uses = usesOf(s);
	return sortVariables([...new Set([...out.filter((v) => v !== def), ...uses])]);
}

/** Which rule gives L(x, s, in) (2, 3 or 4). */
export function liveInRule(s: TacInstr, x: string): 2 | 3 | 4 {
	if (usesOf(s).includes(x)) return 2;
	if (defOf(s) === x) return 3;
	return 4;
}

export function liveness(instrs: readonly TacInstr[], opts: LivenessOptions = {}): Liveness {
	const flow = flowGraph(instrs);
	const vars = sortVariables([...new Set([...variablesOf(instrs), ...(opts.liveOnExit ?? [])])]);
	const liveOnExit = sortVariables([...new Set(opts.liveOnExit ?? [])]);
	const n = flow.stmts.length;
	const ins: string[][] = flow.stmts.map(() => []);
	const outs: string[][] = flow.stmts.map(() => []);
	const steps: LivenessStep[] = [];
	const inOf = (k: number) => (k === flow.exit ? liveOnExit : ins[k]);
	let passes = 0;
	let changed = true;
	while (changed) {
		changed = false;
		passes++;
		for (let k = n - 1; k >= 0; k--) {
			const out = sortVariables([...new Set(flow.succ[k].flatMap(inOf))]);
			const inn = transferLive(instrs[flow.stmts[k]], out);
			if (!sameSet(out, outs[k]) || !sameSet(inn, ins[k])) {
				steps.push({
					stmt: k,
					pass: passes,
					before: { in: ins[k], out: outs[k] },
					in: inn,
					out
				});
				ins[k] = inn;
				outs[k] = out;
				changed = true;
			}
		}
	}
	return { flow, vars, in: ins, out: outs, liveOnExit, steps, passes };
}

/** The sets after the first `count` steps (all empty before the first). */
export function livenessAt(l: Liveness, count: number): { in: string[][]; out: string[][] } {
	const ins: string[][] = l.flow.stmts.map(() => []);
	const outs: string[][] = l.flow.stmts.map(() => []);
	for (const s of l.steps.slice(0, count)) {
		ins[s.stmt] = s.in;
		outs[s.stmt] = s.out;
	}
	return { in: ins, out: outs };
}

/**
 * Assignments whose variable is dead right after them (slide 45: x := … is
 * dead code if x is dead after the assignment). Calls are kept: they may do
 * more than assign. Instruction indices, in order.
 */
export function deadAssignments(instrs: readonly TacInstr[], l: Liveness): number[] {
	return l.flow.stmts.filter((i, k) => {
		const s = instrs[i];
		const d = defOf(s);
		return d !== null && s.kind !== 'call' && !l.out[k].includes(d);
	});
}

/** Two sets as the decks write them: `{a,c,f}`. */
export const formatLiveSet = (vars: readonly string[]) => `{${vars.join(',')}}`;
