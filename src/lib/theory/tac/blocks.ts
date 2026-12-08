/**
 * Basic blocks and control-flow graphs (Local Optimizations, slides 3–6).
 *
 * A basic block is a maximal sequence of instructions with no labels except at
 * the first instruction and no branches except in the last. The leaders are
 * the first instruction, every label, and every instruction after a jump
 * (`goto`, `if … goto`, `return`). A call does not end a block (slide 37:
 * calls are not exactly jumps, because they almost always return).
 *
 * Labels written after the last instruction mark the end of the code: a jump
 * to one of them goes to the exit of the graph, and they form no block.
 *
 * The statement graph is the same flow one instruction at a time, labels left
 * out: the graph the dataflow analyses of Global Optimizations run on.
 */
import type { TacInstr } from './types';

export type LeaderReason = 'first' | 'label' | 'after-jump';

export interface BasicBlock {
	/** Position in `blocks`; shown as B1, B2, … (`blockName`). */
	id: number;
	/** Instruction indices [start, end), labels included. */
	start: number;
	end: number;
	reason: LeaderReason;
}

/** A node of the graph: a block's id, or the entry or exit. */
export type CfgNode = number | 'entry' | 'exit';

/**
 * `fall`: execution runs on into the next block (or the exit); `jump`: a
 * `goto` or a taken `if … goto`; `entry`: the edge into the first block;
 * `return`: a `return` to the exit.
 */
export type CfgEdgeKind = 'entry' | 'fall' | 'jump' | 'return';

export interface CfgEdge {
	from: CfgNode;
	to: CfgNode;
	kind: CfgEdgeKind;
}

export interface Cfg {
	instrs: readonly TacInstr[];
	blocks: BasicBlock[];
	/** Entry edge first, then each block's edges, fall-through before jump. */
	edges: CfgEdge[];
	/** Index of the first label after the last instruction (instrs.length when none). */
	codeEnd: number;
}

export const blockName = (id: number) => `B${id + 1}`;

const endsBlock = (i: TacInstr) => i.kind === 'goto' || i.kind === 'branch' || i.kind === 'return';

/** Index after the last instruction that is not a label. */
export function codeEnd(instrs: readonly TacInstr[]): number {
	let end = instrs.length;
	while (end > 0 && instrs[end - 1].kind === 'label') end--;
	return end;
}

/** The leaders and why each one is a leader, in program order. */
export function leaders(instrs: readonly TacInstr[]): { index: number; reason: LeaderReason }[] {
	const end = codeEnd(instrs);
	const out: { index: number; reason: LeaderReason }[] = [];
	for (let i = 0; i < end; i++) {
		if (i === 0) out.push({ index: i, reason: 'first' });
		else if (instrs[i].kind === 'label') out.push({ index: i, reason: 'label' });
		else if (endsBlock(instrs[i - 1])) out.push({ index: i, reason: 'after-jump' });
	}
	return out;
}

/** The instruction index each label stands at (the first statement after it may be further on). */
function labelIndex(instrs: readonly TacInstr[]): Map<string, number> {
	const at = new Map<string, number>();
	instrs.forEach((i, k) => {
		if (i.kind === 'label' && !at.has(i.name)) at.set(i.name, k);
	});
	return at;
}

export function buildCfg(instrs: readonly TacInstr[]): Cfg {
	const end = codeEnd(instrs);
	const ls = leaders(instrs);
	const blocks: BasicBlock[] = ls.map((l, n) => ({
		id: n,
		start: l.index,
		end: n + 1 < ls.length ? ls[n + 1].index : end,
		reason: l.reason
	}));
	const blockAt = new Map<number, number>();
	for (const b of blocks) for (let i = b.start; i < b.end; i++) blockAt.set(i, b.id);
	const labels = labelIndex(instrs);
	const target = (label: string): CfgNode => {
		const k = labels.get(label);
		return k === undefined || k >= end ? 'exit' : blockAt.get(k)!;
	};

	const edges: CfgEdge[] = [];
	if (blocks.length) edges.push({ from: 'entry', to: 0, kind: 'entry' });
	else edges.push({ from: 'entry', to: 'exit', kind: 'entry' });
	const add = (e: CfgEdge) => {
		if (!edges.some((x) => x.from === e.from && x.to === e.to)) edges.push(e);
	};
	for (const b of blocks) {
		const last = instrs[b.end - 1];
		const next: CfgNode = b.id + 1 < blocks.length ? b.id + 1 : 'exit';
		if (last.kind === 'goto') add({ from: b.id, to: target(last.target), kind: 'jump' });
		else if (last.kind === 'return') add({ from: b.id, to: 'exit', kind: 'return' });
		else if (last.kind === 'branch') {
			add({ from: b.id, to: next, kind: 'fall' });
			add({ from: b.id, to: target(last.target), kind: 'jump' });
		} else add({ from: b.id, to: next, kind: 'fall' });
	}
	return { instrs, blocks, edges, codeEnd: end };
}

export const successors = (cfg: Cfg, node: CfgNode): CfgNode[] =>
	cfg.edges.filter((e) => e.from === node).map((e) => e.to);

export const predecessors = (cfg: Cfg, node: CfgNode): CfgNode[] =>
	cfg.edges.filter((e) => e.to === node).map((e) => e.from);

/** Blocks no path from the entry reaches (Local Optimizations, slide 13: unreachable code). */
export function unreachableBlocks(cfg: Cfg): number[] {
	const seen = new Set<CfgNode>(['entry']);
	const work: CfgNode[] = ['entry'];
	while (work.length) {
		for (const s of successors(cfg, work.pop()!)) {
			if (!seen.has(s)) {
				seen.add(s);
				work.push(s);
			}
		}
	}
	return cfg.blocks.filter((b) => !seen.has(b.id)).map((b) => b.id);
}

/**
 * The flow between single instructions, labels left out. Statement k is
 * instruction `stmts[k]`; `succ[k]` holds statement positions, with
 * `stmts.length` standing for the exit; `pred[k]` holds positions, with -1
 * standing for the entry.
 */
export interface FlowGraph {
	stmts: number[];
	succ: number[][];
	pred: number[][];
	/** Position of the statement the exit's predecessors are listed for. */
	exit: number;
}

export function flowGraph(instrs: readonly TacInstr[]): FlowGraph {
	const end = codeEnd(instrs);
	const stmts: number[] = [];
	const pos = new Map<number, number>();
	for (let i = 0; i < end; i++) {
		if (instrs[i].kind !== 'label') {
			pos.set(i, stmts.length);
			stmts.push(i);
		}
	}
	const exit = stmts.length;
	/** The first statement at or after instruction i (the exit past the end). */
	const from = (i: number): number => {
		for (let k = i; k < end; k++) if (pos.has(k)) return pos.get(k)!;
		return exit;
	};
	const labels = labelIndex(instrs);
	const succ = stmts.map((i, k) => {
		const s = instrs[i];
		if (s.kind === 'goto') return [from(labels.get(s.target)!)];
		if (s.kind === 'return') return [exit];
		if (s.kind === 'branch') {
			const t = from(labels.get(s.target)!);
			return t === k + 1 ? [k + 1] : [k + 1, t];
		}
		return [k + 1];
	});
	const pred: number[][] = stmts.map(() => []);
	if (stmts.length) pred[0].push(-1);
	succ.forEach((ss, k) => ss.forEach((s) => s < exit && pred[s].push(k)));
	return { stmts, succ, pred, exit };
}

/** The statement positions of each block, in order (a block of labels only has none). */
export function blockStatements(cfg: Cfg, flow: FlowGraph): number[][] {
	return cfg.blocks.map((b) =>
		flow.stmts.flatMap((i, k) => (i >= b.start && i < b.end ? [k] : []))
	);
}
