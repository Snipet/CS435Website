/**
 * What the views show, computed from the engine's results: the live sets on
 * the control-flow graph (slide 13), the interference graph's layout
 * (slides 15–19), the steps of the coloring heuristic with the stack as the
 * slides write it (slides 25–42), the choices a user can make at a step, and
 * the spill code of each round (slide 42).
 */
import { edgeKey, type CfgAnnotations } from '$lib/components/cfg/cfg-layout';
import type { Cfg } from '$lib/theory/tac/blocks';
import { formatLiveSet, type Liveness } from '$lib/theory/tac/liveness';
import { printInstr } from '$lib/theory/tac/parse';
import {
	insertSpillCode,
	neighbors,
	registerName,
	type Allocation,
	type AllocationRound,
	type Coloring,
	type Rig
} from '$lib/theory/tac/regalloc';
import type { TacInstr } from '$lib/theory/tac/types';

// ---------------------------------------------------------------- liveness

/** The live set at the point before instruction `index` (the end of the code past the last statement). */
export function liveBefore(live: Liveness, index: number): string[] {
	const k = live.flow.stmts.findIndex((i) => i >= index);
	return k === -1 ? live.liveOnExit : live.in[k];
}

/**
 * The live sets on the graph (slide 13): after each statement its live-out
 * set, and on each arrow the live-in set of the block it enters ({b} into the
 * exit). A block no arrow enters (unreachable code) has its live-in set at
 * its top; with `blockIn` every block has.
 */
export function livenessNotes(
	cfg: Cfg,
	live: Liveness,
	opts: { blockIn?: boolean } = {}
): CfgAnnotations {
	const before: Record<number, string> = {};
	const after: Record<number, string> = {};
	const edges: Record<string, string> = {};
	for (const b of cfg.blocks) {
		if (!opts.blockIn && cfg.edges.some((e) => e.to === b.id)) continue;
		for (let i = b.start; i < b.end; i++) before[i] = formatLiveSet(liveBefore(live, i));
	}
	live.flow.stmts.forEach((i, k) => (after[i] = formatLiveSet(live.out[k])));
	for (const e of cfg.edges) {
		const set =
			typeof e.to === 'number' ? liveBefore(live, cfg.blocks[e.to].start) : live.liveOnExit;
		edges[edgeKey(e)] = formatLiveSet(set);
	}
	return { before, after, edges };
}

export interface LivenessRow {
	/** Instruction index. */
	instr: number;
	text: string;
	in: string[];
	out: string[];
}

/** Each statement with its live-in and live-out sets. */
export function livenessRows(instrs: readonly TacInstr[], live: Liveness): LivenessRow[] {
	return live.flow.stmts.map((i, k) => ({
		instr: i,
		text: printInstr(instrs[i]),
		in: live.in[k],
		out: live.out[k]
	}));
}

// ------------------------------------------------------------- the RIG

export interface RigPoint {
	name: string;
	x: number;
	y: number;
	label: { x: number; y: number; anchor: 'start' | 'middle' | 'end' };
}

export interface RigLayout {
	points: RigPoint[];
	/** The view box: x, y, width, height. */
	box: [number, number, number, number];
	radius: number;
}

/** Room for a label beside a node, horizontally and vertically. */
const LABEL_W = 64;
const LABEL_H = 30;
const LABEL_GAP = 13;

/**
 * The nodes on a circle, clockwise from the top in `compareVariables` order:
 * for a … f this is where slide 15 draws them (a at the top, b and c on the
 * right, d at the bottom, e and f on the left).
 */
export function layoutRig(nodes: readonly string[]): RigLayout {
	const n = nodes.length;
	const radius = n <= 1 ? 0 : Math.max(80, 24 / Math.sin(Math.PI / n));
	const points = nodes.map((name, i): RigPoint => {
		const angle = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(1, n);
		const cos = Math.cos(angle);
		const sin = Math.sin(angle);
		const x = n <= 1 ? 0 : radius * cos;
		const y = n <= 1 ? 0 : radius * sin;
		const lx = (radius + LABEL_GAP) * cos;
		const ly = (radius + LABEL_GAP) * sin;
		const anchor = n <= 1 ? 'start' : cos > 0.35 ? 'start' : cos < -0.35 ? 'end' : 'middle';
		const label =
			n <= 1
				? { x: LABEL_GAP, y: 5, anchor }
				: anchor === 'middle'
					? { x: lx, y: sin < 0 ? ly - 2 : ly + 12, anchor }
					: { x: lx, y: ly + 5, anchor };
		return { name, x, y, label: label as RigPoint['label'] };
	});
	const half = radius + LABEL_GAP;
	return {
		points,
		box: [-(half + LABEL_W), -(half + LABEL_H), 2 * (half + LABEL_W), 2 * (half + LABEL_H)],
		radius
	};
}

/** The text form of the graph for screen readers. */
export function describeRig(
	rig: Rig,
	opts: {
		registers?: Record<string, number>;
		spilled?: readonly string[];
		faint?: readonly string[];
	} = {}
): string {
	const faint = new Set(opts.faint ?? []);
	const shown = rig.nodes.filter((n) => !faint.has(n));
	const edges = rig.edges.filter(([a, b]) => !faint.has(a) && !faint.has(b));
	const head = `Register interference graph: ${plural(shown.length, 'node')}, ${plural(edges.length, 'edge')}.`;
	const parts = shown.map((n) => {
		const near = neighbors(rig, n).filter((m) => !faint.has(m));
		const reg =
			opts.registers && n in opts.registers
				? ` in ${registerName(opts.registers[n])}`
				: opts.spilled?.includes(n)
					? ' spilled'
					: '';
		return `${n}${reg}: ${near.length ? near.join(', ') : 'no neighbors'}`;
	});
	const out = faint.size ? ` Removed: ${[...faint].join(', ')}.` : '';
	return `${head} ${parts.join('; ')}.${out}`;
}

export const plural = (n: number, word: string) =>
	`${n} ${word}${n === 1 ? '' : word.endsWith('s') ? 'es' : 's'}`;

// ---------------------------------------------------------- the coloring

/** The stack as slides 25–41 write it, top first: `Stack: {d, a}`. */
export const stackText = (stack: readonly string[]) => `Stack: {${stack.join(', ')}}`;

export type FrameKind = 'start' | 'remove' | 'stuck' | 'spill-candidate' | 'color' | 'spill';

/** The graph and the stack after a step of the heuristic. */
export interface ColoringFrame {
	kind: FrameKind;
	/** The node the step is about. */
	node: string | null;
	/** Neighbors the node had in the graph left when it was removed. */
	degree: number | null;
	/** The stack, top first: removed from the graph and not yet colored. */
	stack: string[];
	/** Registers given so far. */
	registers: Record<string, number>;
	spilled: string[];
	phase: 'simplify' | 'color';
}

/**
 * One frame per step: the start (slide 25), each removal, getting stuck and
 * the spill candidate (slides 38–40), and each node popped and colored or
 * spilled (slides 32–37, 41). Frame i + 1 shows the graph after simplify step i.
 */
export function coloringFrames(c: Coloring): ColoringFrame[] {
	const frames: ColoringFrame[] = [
		{
			kind: 'start',
			node: null,
			degree: null,
			stack: [],
			registers: {},
			spilled: [],
			phase: 'simplify'
		}
	];
	let stack: string[] = [];
	for (const s of c.simplify) {
		if (s.kind !== 'stuck') stack = s.stack;
		frames.push({
			kind: s.kind,
			node: s.kind === 'stuck' ? null : s.node,
			degree: s.kind === 'stuck' ? null : s.degree,
			stack,
			registers: {},
			spilled: [],
			phase: 'simplify'
		});
	}
	let registers: Record<string, number> = {};
	let spilled: string[] = [];
	for (const s of c.color) {
		if (s.kind === 'color') registers = { ...registers, [s.node]: s.register };
		else spilled = [...spilled, s.node];
		frames.push({
			kind: s.kind,
			node: s.node,
			degree: null,
			stack: s.stack,
			registers,
			spilled,
			phase: 'color'
		});
	}
	return frames;
}

/** Neighbors of `node` still in the graph (not on `stack`). */
export function degreeLeft(rig: Rig, node: string, stack: readonly string[]): number {
	return neighbors(rig, node).filter((m) => !stack.includes(m)).length;
}

/** The nodes in the graph at a frame with their neighbor counts. */
export function nodesLeft(rig: Rig, frame: ColoringFrame): { node: string; degree: number }[] {
	if (frame.phase === 'color') return [];
	return rig.nodes
		.filter((n) => !frame.stack.includes(n))
		.map((node) => ({ node, degree: degreeLeft(rig, node, frame.stack) }));
}

/** A choice at a frame: the next node to remove, or the spill candidate. */
export interface Choice {
	kind: 'remove' | 'spill';
	options: { node: string; degree: number }[];
	/** The node the steps shown take next. */
	next: string;
}

/** What may be picked after frame `f` (null where the next step is not a pick). */
export function choiceAt(
	rig: Rig,
	c: Coloring,
	frames: readonly ColoringFrame[],
	f: number
): Choice | null {
	const frame = frames[f];
	const step = c.simplify[f];
	if (!frame || frame.phase !== 'simplify' || !step || step.kind === 'stuck') return null;
	const left = nodesLeft(rig, frame);
	if (step.kind === 'remove') {
		return { kind: 'remove', options: left.filter((x) => x.degree < c.k), next: step.node };
	}
	return { kind: 'spill', options: left, next: step.node };
}

/**
 * The order and spill candidates that take `node` after frame `f`: the
 * removals and candidates shown up to frame `f`, then `node`. The steps after
 * it follow the default rule.
 */
export function chooseAt(
	c: Coloring,
	f: number,
	node: string
): { order: string[]; spill: string[]; step: number } {
	const done = c.simplify.slice(0, f);
	const order = done.flatMap((s) => (s.kind === 'remove' ? [s.node] : []));
	const spill = done.flatMap((s) => (s.kind === 'spill-candidate' ? [s.node] : []));
	if (c.simplify[f]?.kind === 'spill-candidate') spill.push(node);
	else order.push(node);
	return { order, spill, step: f + 1 };
}

const registerList = (regs: readonly number[]) => listText(regs.map(registerName));

/** "a", "a and b", "a, b and c". */
export function listText(items: readonly string[]): string {
	if (items.length <= 1) return items.join('');
	return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** What happened at a frame, in words. */
export function frameText(
	rig: Rig,
	c: Coloring,
	frames: readonly ColoringFrame[],
	f: number
): string {
	const frame = frames[f];
	const k = c.k;
	const left = nodesLeft(rig, frame);
	const emptied = frame.phase === 'simplify' && left.length === 0;
	const toColor = ' The graph is empty: now assign registers, starting with the top of the stack.';
	switch (frame.kind) {
		case 'start':
			return rig.nodes.length
				? `Start with the RIG and k = ${k}.`
				: 'The code has no temporaries: there is nothing to color.';
		case 'remove': {
			const before = f > 0 ? nodesLeft(rig, frames[f - 1]) : [];
			const allNow = left.length > 0 && left.every((x) => x.degree < k);
			const allBefore = before.every((x) => x.degree < k);
			return (
				`Remove ${frame.node}: ${plural(frame.degree!, 'neighbor')}, fewer than k = ${k}. Push it on the stack.` +
				(allNow && !allBefore ? ` Every node left now has fewer than ${k} neighbors.` : '') +
				(emptied ? toColor : '')
			);
		}
		case 'stuck':
			return `Stuck: every node left has k = ${k} or more neighbors. Pick a node as a candidate for spilling.`;
		case 'spill-candidate':
			return (
				`${frame.node} (${plural(frame.degree!, 'neighbor')}) is the candidate for spilling: remove it, push it on the stack and continue the simplification.` +
				(emptied ? toColor : '')
			);
		case 'color':
		case 'spill': {
			const node = frame.node!;
			const prev = frames[f - 1].registers;
			const colored = neighbors(rig, node).filter((m) => m in prev);
			const has = colored.map((m) => `${m} ${registerName(prev[m])}`).join(', ');
			const candidate = c.simplify.some((s) => s.kind === 'spill-candidate' && s.node === node);
			if (frame.kind === 'spill') {
				const used = [...new Set(colored.map((m) => prev[m]))].sort((a, b) => a - b);
				return `Pop ${node}. Neighbors with registers: ${has}. They use ${registerList(used)}, all k = ${k} registers: optimistic coloring fails and ${node} is spilled.`;
			}
			const reg = registerName(frame.registers[node]);
			const start = colored.length
				? `Pop ${node}. Neighbors with registers: ${has}.`
				: `Pop ${node}. No neighbor has a register yet.`;
			return (
				`${start} ${node} gets ${reg}.` +
				(candidate
					? ` It was a candidate for spilling; its neighbors use fewer than k = ${k} registers (optimistic coloring).`
					: '')
			);
		}
	}
}

/** The removal order of a coloring, spill candidates included: "a, f, b, d, e, c". */
export function removalOrder(c: Coloring): string[] {
	return c.simplify.flatMap((s) => (s.kind === 'stuck' ? [] : [s.node]));
}

// ----------------------------------------------------- spilling and rounds

export interface SpillRound {
	/** The round that spilled (from 0). */
	round: number;
	spilled: string[];
	/** Memory location of each spilled temporary: f → fa. */
	slots: Record<string, string>;
	/** The code with the loads and stores; the next round works on it. */
	instrs: TacInstr[];
	inserted: number[];
}

/** The code each spilling round leaves for the next (slide 42). */
export function spillRounds(a: Allocation): SpillRound[] {
	return a.rounds.flatMap((r: AllocationRound, n) => {
		if (!r.coloring.spilled.length) return [];
		const s = insertSpillCode(r.instrs, r.coloring.spilled);
		return [{ round: n, spilled: r.coloring.spilled, ...s }];
	});
}

/** The result in one line. */
export function summaryText(a: Allocation, k: number): string {
	const spills = a.rounds
		.filter((r) => r.coloring.spilled.length)
		.map((r) => `round ${a.rounds.indexOf(r) + 1} spills ${listText(r.coloring.spilled)}`);
	if (a.gaveUp) {
		return `k = ${k}: ${listText(spills)}; after ${plural(a.rounds.length, 'round')} temporaries are still spilled.`;
	}
	const done = `every temporary gets a register`;
	if (!spills.length) return `k = ${k}: ${done}.`;
	return `k = ${k}: ${listText(spills)}; in round ${a.rounds.length} ${done}.`;
}

/** Registers the final code uses. */
export function registersUsed(a: Allocation): number {
	const last = a.rounds[a.rounds.length - 1];
	return new Set(Object.values(last.coloring.registers)).size;
}
