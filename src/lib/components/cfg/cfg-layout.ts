/**
 * Layout of a control-flow graph drawn as the decks draw it (Local
 * Optimizations, slide 6; Global Optimizations, slides 4–16; Register
 * Allocation, slide 13): one box per basic block with its instructions, top to
 * bottom, arrows between boxes, with optional annotations (a live set, X = 3)
 * at the points between the instructions and on the arrows.
 *
 * In the `slide` style a block shows what the slides show: no labels, no
 * `goto`, no `if … goto` without a condition, and a branch as its condition
 * (`B > 0`). The `code` style shows every instruction.
 */
import dagre from '@dagrejs/dagre';
import type { Cfg, CfgEdge, CfgNode } from '$lib/theory/tac/blocks';
import { printInstr, printTest } from '$lib/theory/tac/parse';
import type { TacInstr } from '$lib/theory/tac/types';

export type CfgStyle = 'slide' | 'code';

/** Font metrics of the drawing (monospace). */
export const CHAR_WIDTH = 7.8;
export const LINE_HEIGHT = 20;
export const NOTE_HEIGHT = 18;
const PAD_X = 10;
const PAD_Y = 6;
const TERMINAL_W = 52;
const TERMINAL_H = 24;

export interface CfgAnnotations {
	/** Text at the point before instruction i (only shown before a block's first line). */
	before?: Record<number, string>;
	/** Text at the point after instruction i. */
	after?: Record<number, string>;
	/** Text on an edge, keyed by `edgeKey`. */
	edges?: Record<string, string>;
}

export const edgeKey = (e: Pick<CfgEdge, 'from' | 'to'>) => `${e.from}->${e.to}`;

/** A row of a block box: an instruction or an annotation. */
export type BoxRow =
	| { kind: 'instr'; index: number; text: string; y: number }
	| { kind: 'note'; text: string; y: number; at: 'before' | 'after'; index: number };

export interface BoxLayout {
	node: CfgNode;
	x: number;
	y: number;
	width: number;
	height: number;
	rows: BoxRow[];
	/** Block id, or the entry / exit. */
	title: string;
}

export interface EdgeLayout {
	edge: CfgEdge;
	key: string;
	points: { x: number; y: number }[];
	label: { text: string; x: number; y: number; width: number } | null;
	/** Drawn against the flow (a back edge). */
	back: boolean;
}

export interface CfgLayout {
	boxes: BoxLayout[];
	edges: EdgeLayout[];
	width: number;
	height: number;
}

/** The text an instruction shows in a block, or null when the style hides it. */
export function shownText(i: TacInstr, style: CfgStyle): string | null {
	if (style === 'code') return printInstr(i);
	if (i.kind === 'label' || i.kind === 'goto') return null;
	if (i.kind === 'branch') return i.test ? printTest(i.test) : null;
	return printInstr(i);
}

/** An edge to the same or an earlier block. */
const isBack = (e: CfgEdge) =>
	typeof e.from === 'number' && typeof e.to === 'number' && e.to <= e.from;

/** An edge from a block to itself. */
const isSelf = (e: CfgEdge) => typeof e.from === 'number' && e.from === e.to;
/** How far a self-loop reaches out to the right, and above and below the middle. */
const SELF_LOOP_WIDTH = 26;
const SELF_LOOP_RISE = 12;

const textWidth = (s: string) => [...s].length * CHAR_WIDTH;

export function layoutCfg(
	cfg: Cfg,
	opts: { style?: CfgStyle; notes?: CfgAnnotations } = {}
): CfgLayout {
	const style = opts.style ?? 'slide';
	const notes = opts.notes ?? {};
	const g = new dagre.graphlib.Graph({ multigraph: true });
	g.setGraph({ rankdir: 'TB', nodesep: 36, ranksep: 44, edgesep: 16, marginx: 8, marginy: 8 });
	g.setDefaultEdgeLabel(() => ({}));

	const boxes = new Map<CfgNode, Omit<BoxLayout, 'x' | 'y'>>();
	const terminal = (node: 'entry' | 'exit') =>
		boxes.set(node, { node, width: TERMINAL_W, height: TERMINAL_H, rows: [], title: node });
	terminal('entry');
	for (const b of cfg.blocks) {
		const rows: BoxRow[] = [];
		let y = PAD_Y;
		const shown: number[] = [];
		for (let i = b.start; i < b.end; i++)
			if (shownText(cfg.instrs[i], style) !== null) shown.push(i);
		const first = shown[0] ?? b.start;
		if (notes.before?.[first] !== undefined) {
			rows.push({ kind: 'note', text: notes.before[first], y, at: 'before', index: first });
			y += NOTE_HEIGHT;
		}
		for (const i of shown) {
			rows.push({ kind: 'instr', index: i, text: shownText(cfg.instrs[i], style)!, y });
			y += LINE_HEIGHT;
			if (notes.after?.[i] !== undefined) {
				rows.push({ kind: 'note', text: notes.after[i], y, at: 'after', index: i });
				y += NOTE_HEIGHT;
			}
		}
		if (!rows.some((r) => r.kind === 'instr')) y += LINE_HEIGHT / 2;
		const width = Math.max(64, ...rows.map((r) => textWidth(r.text) + 2 * PAD_X));
		boxes.set(b.id, { node: b.id, width, height: y + PAD_Y, rows, title: `B${b.id + 1}` });
	}
	terminal('exit');
	// A self-loop and its label take room on both sides (the box stays centered).
	const loopRoom = (node: CfgNode) => {
		const e = cfg.edges.find((x) => isSelf(x) && x.from === node);
		if (!e) return 0;
		const text = notes.edges?.[edgeKey(e)];
		return SELF_LOOP_WIDTH + (text !== undefined ? textWidth(text) + 10 : 0);
	};
	for (const [node, box] of boxes)
		g.setNode(String(node), { width: box.width + 2 * loopRoom(node), height: box.height });
	// A jump back to an earlier block (a loop) is laid out pointing down, so the
	// blocks keep their program order from top to bottom; its route is turned
	// around afterwards. Successors are placed in the order of the edges,
	// fall-through first, as the slides draw them. A block that jumps to itself
	// gets a loop on its right side, drawn below (dagre's self-edges come back
	// as stray segments).
	for (const e of cfg.edges) {
		if (isSelf(e)) continue;
		const label = notes.edges?.[edgeKey(e)];
		const [v, w] = isBack(e) ? [e.to, e.from] : [e.from, e.to];
		g.setEdge(
			String(v),
			String(w),
			{
				width: label ? textWidth(label) + 8 : 0,
				height: label ? NOTE_HEIGHT : 0,
				labelpos: 'r',
				labeloffset: 6
			},
			edgeKey(e)
		);
	}
	dagre.layout(g, { disableOptimalOrderHeuristic: true });

	const placed: BoxLayout[] = [...boxes.values()].map((b) => {
		const n = g.node(String(b.node));
		return { ...b, x: n.x - b.width / 2, y: n.y - b.height / 2 };
	});
	let right = 0;
	const edges: EdgeLayout[] = cfg.edges.map((e) => {
		const text = notes.edges?.[edgeKey(e)];
		if (isSelf(e)) {
			const b = placed.find((p) => p.node === e.from)!;
			const x = b.x + b.width;
			const cy = b.y + b.height / 2;
			const dy = Math.min(SELF_LOOP_RISE, b.height / 2 - 4);
			const out = x + SELF_LOOP_WIDTH;
			right = Math.max(right, out + (text !== undefined ? textWidth(text) + 10 : 0) + 8);
			return {
				edge: e,
				key: edgeKey(e),
				points: [
					{ x, y: cy - dy },
					{ x: out, y: cy - dy },
					{ x: out, y: cy + dy },
					{ x, y: cy + dy }
				],
				label: text !== undefined ? { text, x: out + 6, y: cy, width: textWidth(text) } : null,
				back: true
			};
		}
		const back = isBack(e);
		const [v, w] = back ? [e.to, e.from] : [e.from, e.to];
		const ge = g.edge({ v: String(v), w: String(w), name: edgeKey(e) }) as {
			points: { x: number; y: number }[];
			x?: number;
			y?: number;
		};
		return {
			edge: e,
			key: edgeKey(e),
			points: back ? [...ge.points].reverse() : ge.points,
			label:
				text !== undefined && ge.x !== undefined
					? { text, x: ge.x - textWidth(text) / 2, y: ge.y!, width: textWidth(text) }
					: null,
			back
		};
	});
	const graph = g.graph();
	return {
		boxes: placed,
		edges,
		width: Math.ceil(Math.max(graph.width ?? 0, right)),
		height: Math.ceil(graph.height ?? 0)
	};
}

/** An SVG path through the points, rounded at the bends. */
export function edgePath(points: readonly { x: number; y: number }[]): string {
	if (points.length < 2) return '';
	const p = points;
	let d = `M ${p[0].x} ${p[0].y}`;
	for (let i = 1; i < p.length - 1; i++) {
		const mid = { x: (p[i].x + p[i + 1].x) / 2, y: (p[i].y + p[i + 1].y) / 2 };
		d += ` Q ${p[i].x} ${p[i].y} ${mid.x} ${mid.y}`;
	}
	d += ` L ${p[p.length - 1].x} ${p[p.length - 1].y}`;
	return d;
}

/** A text form of the graph for screen readers: blocks, their lines, and where each goes. */
export function describeCfg(cfg: Cfg, style: CfgStyle = 'slide'): string {
	const name = (n: CfgNode) => (typeof n === 'number' ? `B${n + 1}` : n);
	const parts = cfg.blocks.map((b) => {
		const lines: string[] = [];
		for (let i = b.start; i < b.end; i++) {
			const t = shownText(cfg.instrs[i], style);
			if (t !== null) lines.push(t);
		}
		const to = cfg.edges.filter((e) => e.from === b.id).map((e) => name(e.to));
		return `${name(b.id)}: ${lines.join('; ') || 'no instructions'}; to ${to.join(' and ')}`;
	});
	return `Control-flow graph. ${parts.join('. ')}.`;
}
