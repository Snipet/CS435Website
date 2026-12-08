import { describe, expect, it } from 'vitest';
import { buildCfg } from '$lib/theory/tac/blocks';
import { liveness } from '$lib/theory/tac/liveness';
import { parseTac, printTac } from '$lib/theory/tac/parse';
import { allocate, buildRig, colorRig, type Rig } from '$lib/theory/tac/regalloc';
import { ALLOCATION_EXAMPLE } from '$lib/theory/tac/samples';
import { SLIDE_ORDER_3 } from './presets';
import { SLIDE_ORDER } from './state';
import {
	choiceAt,
	chooseAt,
	coloringFrames,
	describeRig,
	frameText,
	layoutRig,
	listText,
	liveBefore,
	livenessNotes,
	livenessRows,
	nodesLeft,
	registersUsed,
	removalOrder,
	spillRounds,
	stackText,
	summaryText
} from './view';

const instrs = parseTac(ALLOCATION_EXAMPLE).program!.instrs;
const live = liveness(instrs, { liveOnExit: ['b'] });
const rig = buildRig(instrs, live);

describe('the live sets on the graph (slide 13)', () => {
	const cfg = buildCfg(instrs);
	const notes = livenessNotes(cfg, live);

	it('labels each arrow with the live-in set of the block it enters', () => {
		// B1 → B2 (f := 2 * e), B1 → B3 (b := d + e), B2 → B4, B3 → B4, B3 → exit, B4 → exit, B4 → B1.
		expect(notes.edges).toEqual({
			'entry->0': '{b,c,f}',
			'0->1': '{c,e}',
			'0->2': '{c,d,e,f}',
			'1->3': '{c,f}',
			'2->3': '{c,f}',
			'2->exit': '{b}',
			'3->exit': '{b}',
			'3->0': '{b,c,f}'
		});
	});

	it('writes the live-out set after each statement', () => {
		const after = (text: string) => notes.after![instrs.findIndex((i) => printTac([i]) === text)];
		expect(after('a := b + c')).toBe('{a,c,f}');
		expect(after('d := -a')).toBe('{c,d,f}');
		expect(after('b := d + e')).toBe('{b,c,e,f}');
		expect(after('f := 2 * e')).toBe('{c,f}');
		expect(notes.before).toEqual({});
	});

	it('writes the live-in set at the top of each block when asked', () => {
		const withIn = livenessNotes(cfg, live, { blockIn: true });
		expect(withIn.before![0]).toBe('{b,c,f}'); // L1:, before a := b + c
		expect(withIn.before![1]).toBe('{b,c,f}');
		expect(liveBefore(live, instrs.length)).toEqual(['b']);
	});

	it('writes the live-in set at the top of a block no arrow enters', () => {
		const code = parseTac('  x := 1\n  return x\n  y := x + 1\n  return y').program!.instrs;
		const l = liveness(code);
		const n = livenessNotes(buildCfg(code), l);
		expect(n.before).toEqual({ 2: '{x}', 3: '{y}' });
	});

	it('lists every statement with its sets', () => {
		const rows = livenessRows(instrs, live);
		expect(rows.map((r) => r.text)).toEqual([
			'a := b + c',
			'd := -a',
			'e := d + f',
			'if … goto L2',
			'f := 2 * e',
			'goto L3',
			'b := d + e',
			'e := e - 1',
			'if … goto L4',
			'b := f + c',
			'if … goto L1'
		]);
		expect(rows[6]).toMatchObject({ in: ['c', 'd', 'e', 'f'], out: ['b', 'c', 'e', 'f'] });
	});
});

describe('the RIG drawing', () => {
	it('puts a at the top and the rest clockwise, as slide 15 does', () => {
		const { points } = layoutRig(rig.nodes);
		const at = Object.fromEntries(points.map((p) => [p.name, p]));
		expect(at.a.x).toBeCloseTo(0);
		expect(at.a.y).toBeLessThan(0);
		expect(at.b.x).toBeGreaterThan(0);
		expect(at.c.x).toBeGreaterThan(0);
		expect(at.d.y).toBeGreaterThan(0);
		expect(at.e.x).toBeLessThan(0);
		expect(at.f.x).toBeLessThan(0);
		expect([at.a, at.b, at.f].map((p) => p.label.anchor)).toEqual(['middle', 'start', 'end']);
	});

	it('keeps neighbors apart on bigger graphs', () => {
		const nodes = Array.from({ length: 20 }, (_, i) => `t${i}`);
		const { points, box } = layoutRig(nodes);
		const gap = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
		expect(gap).toBeGreaterThanOrEqual(47);
		for (const p of points) {
			expect(p.label.x).toBeGreaterThan(box[0]);
			expect(p.label.x).toBeLessThan(box[0] + box[2]);
		}
		expect(layoutRig(['x']).points[0]).toMatchObject({ x: 0, y: 0 });
		expect(layoutRig([]).points).toEqual([]);
	});

	it('is described in words', () => {
		expect(describeRig(rig)).toBe(
			'Register interference graph: 6 nodes, 11 edges. a: c, f; b: c, e, f; c: a, b, d, e, f; d: c, e, f; e: b, c, d, f; f: a, b, c, d, e.'
		);
		expect(describeRig(rig, { registers: { a: 2 }, spilled: ['f'], faint: ['d'] })).toContain(
			'a in r2: c, f; b: c, e, f; c: a, b, e, f; e: b, c, f; f spilled: a, b, c, e. Removed: d.'
		);
	});
});

describe('the steps of the coloring', () => {
	it('gives the stacks and captions of slides 25–37 for k = 4', () => {
		const c = colorRig(rig, 4, { order: SLIDE_ORDER });
		const frames = coloringFrames(c);
		expect(frames).toHaveLength(13);
		expect(frames.map((f) => stackText(f.stack))).toEqual([
			'Stack: {}',
			'Stack: {a}',
			'Stack: {d, a}',
			'Stack: {c, d, a}',
			'Stack: {b, c, d, a}',
			'Stack: {e, b, c, d, a}',
			'Stack: {f, e, b, c, d, a}',
			'Stack: {e, b, c, d, a}',
			'Stack: {b, c, d, a}',
			'Stack: {c, d, a}',
			'Stack: {d, a}',
			'Stack: {a}',
			'Stack: {}'
		]);
		const text = (f: number) => frameText(rig, c, frames, f);
		expect(text(0)).toBe('Start with the RIG and k = 4.');
		expect(text(1)).toBe('Remove a: 2 neighbors, fewer than k = 4. Push it on the stack.');
		// Slide 27: all nodes now have fewer than 4 neighbors.
		expect(text(2)).toBe(
			'Remove d: 3 neighbors, fewer than k = 4. Push it on the stack. Every node left now has fewer than 4 neighbors.'
		);
		expect(text(6)).toContain('The graph is empty: now assign registers');
		expect(text(7)).toBe('Pop f. No neighbor has a register yet. f gets r1.');
		expect(text(8)).toBe('Pop e. Neighbors with registers: f r1. e gets r2.');
		expect(text(11)).toBe('Pop d. Neighbors with registers: c r4, e r2, f r1. d gets r3.');
		expect(frames[12].registers).toEqual({ f: 1, e: 2, b: 3, c: 4, d: 3, a: 2 });
		expect(removalOrder(c)).toEqual(SLIDE_ORDER);
	});

	it('gets stuck, picks f and spills it with k = 3 (slides 38–42)', () => {
		const c = colorRig(rig, 3, { order: SLIDE_ORDER_3, spill: ['f'] });
		const frames = coloringFrames(c);
		expect(frames.map((f) => f.kind)).toEqual([
			'start',
			'remove',
			'stuck',
			'spill-candidate',
			'remove',
			'remove',
			'remove',
			'remove',
			'color',
			'color',
			'color',
			'color',
			'spill',
			'color'
		]);
		expect(stackText(frames[3].stack)).toBe('Stack: {f, a}');
		expect(frameText(rig, c, frames, 2)).toBe(
			'Stuck: every node left has k = 3 or more neighbors. Pick a node as a candidate for spilling.'
		);
		expect(frameText(rig, c, frames, 3)).toBe(
			'f (4 neighbors) is the candidate for spilling: remove it, push it on the stack and continue the simplification.'
		);
		// Slide 41: b r3, c r1, d r3, e r2 and f with ?.
		expect(frames[12]).toMatchObject({ node: 'f', registers: { c: 1, e: 2, d: 3, b: 3 } });
		expect(frameText(rig, c, frames, 12)).toBe(
			'Pop f. Neighbors with registers: b r3, c r1, d r3, e r2. They use r1, r2 and r3, all k = 3 registers: optimistic coloring fails and f is spilled.'
		);
		expect(frames[13].spilled).toEqual(['f']);
		expect(nodesLeft(rig, frames[2])).toEqual([
			{ node: 'b', degree: 3 },
			{ node: 'c', degree: 4 },
			{ node: 'd', degree: 3 },
			{ node: 'e', degree: 4 },
			{ node: 'f', degree: 4 }
		]);
	});

	it('says when optimistic coloring works', () => {
		// A 4-cycle with k = 2: stuck at once; w's two neighbors end up in one register.
		const cycle: Rig = {
			nodes: ['w', 'x', 'y', 'z'],
			edges: [
				['w', 'x'],
				['w', 'z'],
				['x', 'y'],
				['y', 'z']
			]
		};
		const c = colorRig(cycle, 2, { spill: ['w'] });
		const frames = coloringFrames(c);
		const at = frames.findIndex((f) => f.kind === 'color' && f.node === 'w');
		expect(c.spilled).toEqual([]);
		expect(frameText(cycle, c, frames, at)).toBe(
			'Pop w. Neighbors with registers: x r1, z r1. w gets r2. It was a candidate for spilling; its neighbors use fewer than k = 2 registers (optimistic coloring).'
		);
	});
});

describe('choosing the next node', () => {
	it('offers the nodes with fewer than k neighbors, and the spill candidates when stuck', () => {
		const c = colorRig(rig, 3, { order: SLIDE_ORDER_3, spill: ['f'] });
		const frames = coloringFrames(c);
		expect(choiceAt(rig, c, frames, 0)).toEqual({
			kind: 'remove',
			options: [{ node: 'a', degree: 2 }],
			next: 'a'
		});
		// After a the next step is getting stuck: no pick.
		expect(choiceAt(rig, c, frames, 1)).toBeNull();
		const stuck = choiceAt(rig, c, frames, 2)!;
		expect(stuck.kind).toBe('spill');
		expect(stuck.options.map((o) => o.node)).toEqual(['b', 'c', 'd', 'e', 'f']);
		expect(stuck.next).toBe('f');
		// Coloring steps are not picks.
		expect(choiceAt(rig, c, frames, 9)).toBeNull();
	});

	it('writes the order up to the pick, then the pick', () => {
		const c = colorRig(rig, 3, { order: SLIDE_ORDER_3, spill: ['f'] });
		expect(chooseAt(c, 2, 'e')).toEqual({ order: ['a'], spill: ['e'], step: 3 });
		expect(chooseAt(c, 4, 'd')).toEqual({ order: ['a', 'b', 'd'], spill: ['f'], step: 5 });
		const k4 = colorRig(rig, 4, { order: SLIDE_ORDER });
		const pick = chooseAt(k4, 1, 'b');
		expect(pick).toEqual({ order: ['a', 'b'], spill: [], step: 2 });
		const replay = colorRig(rig, 4, pick);
		expect(replay.ignored).toEqual([]);
		expect(removalOrder(replay).slice(0, 2)).toEqual(['a', 'b']);
	});
});

describe('rounds and spill code', () => {
	it('lists the code of the second round with f in memory (slide 42)', () => {
		const a = allocate(instrs, 3, { liveOnExit: ['b'], order: SLIDE_ORDER_3, spill: ['f'] });
		const [s] = spillRounds(a);
		expect(s).toMatchObject({ round: 0, spilled: ['f'], slots: { f: 'fa' }, inserted: [3, 7, 14] });
		expect(s.instrs).toEqual(a.rounds[1].instrs);
		expect(summaryText(a, 3)).toBe(
			'k = 3: round 1 spills f; in round 2 every temporary gets a register.'
		);
		expect(registersUsed(a)).toBe(3);
	});

	it('says when every temporary gets a register at once, and when it gives up', () => {
		expect(summaryText(allocate(instrs, 4, { liveOnExit: ['b'] }), 4)).toBe(
			'k = 4: every temporary gets a register.'
		);
		const a = allocate(instrs, 1, { liveOnExit: ['b'], maxRounds: 2 });
		expect(summaryText(a, 1)).toMatch(
			/^k = 1: round 1 spills .*; after 2 rounds temporaries are still spilled\.$/
		);
	});

	it('joins lists in words', () => {
		expect(listText([])).toBe('');
		expect(listText(['f'])).toBe('f');
		expect(listText(['a', 'b', 'c'])).toBe('a, b and c');
	});
});
