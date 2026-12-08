/**
 * What the page shows at each step of an analysis: the values at the points
 * of the graph (as CfgView annotations), the statement being updated, and
 * what changed. Pure.
 */
import { edgeKey, type CfgAnnotations } from '$lib/components/cfg';
import { buildCfg, type Cfg, type CfgNode } from '$lib/theory/tac/blocks';
import {
	constPropAt,
	constantPropagation,
	type ConstProp,
	type CpRule,
	type CpValue
} from '$lib/theory/tac/constprop';
import {
	deadAssignments,
	formatLiveSet,
	liveness,
	livenessAt,
	type Liveness
} from '$lib/theory/tac/liveness';
import { printInstr } from '$lib/theory/tac/parse';
import { defOf, usesOf, variablesOf, type TacInstr } from '$lib/theory/tac/types';

export const CONSTANT_RULES: { rule: CpRule; text: string }[] = [
	{ rule: 1, text: 'if C(x, pᵢ, out) = ⊤ for any i, then C(x, s, in) = ⊤' },
	{ rule: 2, text: 'if C(x, pᵢ, out) = c & C(x, pⱼ, out) = d & d <> c then C(x, s, in) = ⊤' },
	{ rule: 3, text: 'if C(x, pᵢ, out) = c or ⊥ for all i, then C(x, s, in) = c' },
	{ rule: 4, text: 'if C(x, pᵢ, out) = ⊥ for all i, then C(x, s, in) = ⊥' },
	{ rule: 5, text: 'C(x, s, out) = ⊥ if C(x, s, in) = ⊥' },
	{ rule: 6, text: 'C(x, x := c, out) = c if c is a constant' },
	{ rule: 7, text: 'C(x, x := f(…), out) = ⊤' },
	{ rule: 8, text: 'C(x, y := …, out) = C(x, y := …, in) if x <> y' }
];

export const LIVENESS_RULES: { rule: number; text: string }[] = [
	{ rule: 1, text: 'L(x, p, out) = ∨ { L(x, s, in) | s a successor of p }' },
	{ rule: 2, text: 'L(x, s, in) = true if s refers to x on the RHS' },
	{ rule: 3, text: 'L(x, x := e, in) = false if e does not refer to x' },
	{ rule: 4, text: 'L(x, s, in) = L(x, s, out) if s does not refer to x' }
];

/** Where the values of statement k are drawn. */
interface Points {
	/** Annotation keys of the point before statement k. */
	before: (k: number) => string[];
	after: (k: number) => string;
	/** Statement positions in each block. */
	blockStmts: number[][];
}

function points(cfg: Cfg, stmts: readonly number[]): Points {
	const blockStmts = cfg.blocks.map((b) =>
		stmts.flatMap((i, k) => (i >= b.start && i < b.end ? [k] : []))
	);
	const blockOf = (k: number) =>
		cfg.blocks.findIndex((b) => stmts[k] >= b.start && stmts[k] < b.end);
	return {
		blockStmts,
		before(k) {
			const b = cfg.blocks[blockOf(k)];
			const pos = blockStmts[b.id].indexOf(k);
			if (pos > 0) return [`after:${stmts[blockStmts[b.id][pos - 1]]}`];
			const keys: string[] = [];
			for (let i = b.start; i <= stmts[k]; i++) keys.push(`before:${i}`);
			return keys;
		},
		after: (k) => `after:${stmts[k]}`
	};
}

/** Notes for the graph: the value before each block and after each statement. */
function notesFor(
	cfg: Cfg,
	stmts: readonly number[],
	inText: (k: number) => string,
	outText: (k: number) => string,
	edgeText: (from: CfgNode, to: CfgNode) => string | null
): CfgAnnotations {
	const p = points(cfg, stmts);
	const before: Record<number, string> = {};
	const after: Record<number, string> = {};
	for (const ks of p.blockStmts) {
		if (!ks.length) continue;
		for (const key of p.before(ks[0])) before[Number(key.split(':')[1])] = inText(ks[0]);
		for (const k of ks) after[stmts[k]] = outText(k);
	}
	const edges: Record<string, string> = {};
	for (const e of cfg.edges) {
		const t = edgeText(e.from, e.to);
		if (t !== null) edges[edgeKey(e)] = t;
	}
	return { before, after, edges };
}

const lastStmt = (p: number[][], block: CfgNode) =>
	typeof block === 'number' ? (p[block].at(-1) ?? null) : null;
const firstStmt = (p: number[][], block: CfgNode) =>
	typeof block === 'number' ? (p[block][0] ?? null) : null;

export interface StepView {
	notes: CfgAnnotations;
	/** Annotation keys changed by the step. */
	emphasize: string[];
	/** Instruction index of the statement updated, if any. */
	current: number | null;
	/** Rules the step used. */
	rules: number[];
}

export interface ConstantsModel {
	cfg: Cfg;
	/** The analysis of the variable shown. */
	cp: ConstProp;
	variable: string;
	/** Every variable, for the variable picker. */
	vars: string[];
}

export function constantsModel(
	instrs: readonly TacInstr[],
	variable: string | null
): ConstantsModel | null {
	const all = constantPropagation(instrs);
	if (!all.vars.length) return null;
	const chosen = variable && all.vars.includes(variable) ? variable : all.vars[0];
	return {
		cfg: buildCfg(instrs),
		cp: constantPropagation(instrs, { vars: [chosen] }),
		variable: chosen,
		vars: all.vars
	};
}

export function constantsStep(m: ConstantsModel, count: number): StepView {
	const { cfg, cp, variable: x } = m;
	const at = constPropAt(cp, count);
	const p = points(cfg, cp.flow.stmts);
	const show = (v: CpValue) => `${x} = ${v}`;
	const multiplePreds = (node: CfgNode) => cfg.edges.filter((e) => e.to === node).length > 1;
	const notes = notesFor(
		cfg,
		cp.flow.stmts,
		(k) => show(at.in[k][x]),
		(k) => show(at.out[k][x]),
		(from, to) => {
			const k = lastStmt(p.blockStmts, from);
			return k !== null && multiplePreds(to) && to !== 'exit' ? show(at.out[k][x]) : null;
		}
	);
	const step = count > 0 ? cp.steps[count - 1] : null;
	const emphasize: string[] = [];
	if (step) {
		for (const c of step.changes) {
			if (c.point === 'in') emphasize.push(...p.before(step.stmt));
			else emphasize.push(p.after(step.stmt));
		}
		// The edges that carry the new out value.
		const b = cfg.blocks.findIndex(
			(bl) => cp.flow.stmts[step.stmt] >= bl.start && cp.flow.stmts[step.stmt] < bl.end
		);
		if (lastStmt(p.blockStmts, b) === step.stmt && step.changes.some((c) => c.point === 'out')) {
			for (const e of cfg.edges) if (e.from === b) emphasize.push(edgeKey(e));
		}
	}
	return {
		notes,
		emphasize,
		current: step ? cp.flow.stmts[step.stmt] : null,
		rules: step
			? [...new Set(step.changes.flatMap((c) => (typeof c.rule === 'number' ? [c.rule] : [])))]
			: []
	};
}

/** What a constant-propagation step did, in words. */
export function describeConstantsStep(
	m: ConstantsModel,
	instrs: readonly TacInstr[],
	count: number
): string {
	if (count === 0) {
		return `Start: C(${m.variable}, s, in) = ⊤ at the entry statement; every other value is ⊥.`;
	}
	const s = m.cp.steps[count - 1];
	const text = printInstr(instrs[m.cp.flow.stmts[s.stmt]]);
	const parts = s.changes.map((c) => `C(${c.var}, s, ${c.point}) = ${c.to} (rule ${c.rule})`);
	return `s = ${text}: ${parts.join('; ')}.`;
}

export interface LivenessModel {
	cfg: Cfg;
	live: Liveness;
	/** Assignments whose variable is dead after them (instruction indices). */
	dead: number[];
}

export function livenessModel(
	instrs: readonly TacInstr[],
	liveOnExit: readonly string[] | null
): LivenessModel {
	const live = liveness(instrs, { liveOnExit: liveOnExit ?? variablesOf(instrs) });
	return { cfg: buildCfg(instrs), live, dead: deadAssignments(instrs, live) };
}

export function livenessStep(m: LivenessModel, count: number): StepView {
	const { cfg, live } = m;
	const at = livenessAt(live, count);
	const p = points(cfg, live.flow.stmts);
	const multipleSuccs = (node: CfgNode) => cfg.edges.filter((e) => e.from === node).length > 1;
	const notes = notesFor(
		cfg,
		live.flow.stmts,
		(k) => formatLiveSet(at.in[k]),
		(k) => formatLiveSet(at.out[k]),
		(from, to) => {
			if (!multipleSuccs(from) || from === 'entry') return null;
			if (to === 'exit') return formatLiveSet(live.liveOnExit);
			const k = firstStmt(p.blockStmts, to);
			return k === null ? null : formatLiveSet(at.in[k]);
		}
	);
	const step = count > 0 ? live.steps[count - 1] : null;
	const emphasize: string[] = [];
	if (step) {
		emphasize.push(...p.before(step.stmt), p.after(step.stmt));
		const b = cfg.blocks.findIndex(
			(bl) => live.flow.stmts[step.stmt] >= bl.start && live.flow.stmts[step.stmt] < bl.end
		);
		if (firstStmt(p.blockStmts, b) === step.stmt) {
			for (const e of cfg.edges) if (e.to === b) emphasize.push(edgeKey(e));
		}
	}
	const rules: number[] = [];
	if (step) {
		const s = cfg.instrs[live.flow.stmts[step.stmt]];
		const uses = usesOf(s);
		const d = defOf(s);
		if (step.out.length !== step.before.out.length) rules.push(1);
		const added = step.in.filter((v) => !step.before.in.includes(v));
		if (added.some((v) => uses.includes(v))) rules.push(2);
		if (d && !uses.includes(d) && step.out.includes(d)) rules.push(3);
		if (added.some((v) => !uses.includes(v))) rules.push(4);
	}
	return { notes, emphasize, current: step ? live.flow.stmts[step.stmt] : null, rules };
}

export function describeLivenessStep(
	m: LivenessModel,
	instrs: readonly TacInstr[],
	count: number
): string {
	if (count === 0) {
		const exit = formatLiveSet(m.live.liveOnExit);
		return `Start: every L(x, s, in) and L(x, s, out) is false. Live at the exit: ${exit}.`;
	}
	const s = m.live.steps[count - 1];
	const text = printInstr(instrs[m.live.flow.stmts[s.stmt]]);
	return `s = ${text}: live after ${formatLiveSet(s.out)}, live before ${formatLiveSet(s.in)} (pass ${s.pass}).`;
}
