import { describe, expect, it } from 'vitest';
import { buildCfg } from '$lib/theory/tac/blocks';
import { parseTac } from '$lib/theory/tac/parse';
import { ALLOCATION_EXAMPLE, CFG_LOOP, GLOBAL_EXAMPLE_2 } from '$lib/theory/tac/samples';
import { describeCfg, edgeKey, edgePath, layoutCfg, shownText } from './cfg-layout';

const cfgOf = (text: string) => buildCfg(parseTac(text).program!.instrs);

describe('layoutCfg', () => {
	it('draws the blocks of Global Optimizations slide 7 as the slide writes them', () => {
		const cfg = cfgOf(GLOBAL_EXAMPLE_2);
		const l = layoutCfg(cfg);
		const texts = l.boxes
			.filter((b) => typeof b.node === 'number')
			.map((b) => b.rows.map((r) => r.text));
		expect(texts).toEqual([
			['X := 3', 'B > 0'],
			['Y := Z + W', 'X := 4'],
			['Y := 0'],
			['A := 2 * X']
		]);
		expect(l.boxes.map((b) => b.title)).toEqual(['entry', 'B1', 'B2', 'B3', 'B4', 'exit']);
	});

	it('keeps boxes apart and gives every edge a route', () => {
		const cfg = cfgOf(ALLOCATION_EXAMPLE);
		const l = layoutCfg(cfg);
		for (const a of l.boxes) {
			for (const b of l.boxes) {
				if (a === b) continue;
				const apart =
					a.x + a.width <= b.x ||
					b.x + b.width <= a.x ||
					a.y + a.height <= b.y ||
					b.y + b.height <= a.y;
				expect(apart).toBe(true);
			}
		}
		expect(l.edges).toHaveLength(cfg.edges.length);
		expect(l.edges.every((e) => e.points.length >= 2)).toBe(true);
		expect(l.edges.find((e) => e.key === '3->0')!.back).toBe(true);
		expect(l.width).toBeGreaterThan(0);
	});

	it('puts annotations between the lines and on the edges', () => {
		const cfg = cfgOf(ALLOCATION_EXAMPLE);
		const l = layoutCfg(cfg, {
			notes: { before: { 1: '{b,c,f}' }, after: { 1: '{a,c,f}' }, edges: { '0->1': '{c,e}' } }
		});
		const b1 = l.boxes.find((b) => b.node === 0)!;
		expect(b1.rows.slice(0, 3).map((r) => [r.kind, r.text])).toEqual([
			['note', '{b,c,f}'],
			['instr', 'a := b + c'],
			['note', '{a,c,f}']
		]);
		expect(l.edges.find((e) => e.key === edgeKey({ from: 0, to: 1 }))!.label!.text).toBe('{c,e}');
	});

	it('draws a block that jumps to itself as a loop on its right side', () => {
		const l = layoutCfg(cfgOf(CFG_LOOP), { notes: { edges: { '1->1': '{x,i}' } } });
		const b2 = l.boxes.find((b) => b.node === 1)!;
		const loop = l.edges.find((e) => e.key === '1->1')!;
		const right = b2.x + b2.width;
		expect(loop.back).toBe(true);
		expect(loop.points[0].x).toBe(right);
		expect(loop.points.at(-1)!.x).toBe(right);
		expect(loop.points.every((p) => p.y > b2.y && p.y < b2.y + b2.height)).toBe(true);
		expect(Math.max(...loop.points.map((p) => p.x))).toBeGreaterThan(right);
		expect(loop.label!.x).toBeGreaterThan(right);
		expect(loop.label!.x + loop.label!.width).toBeLessThanOrEqual(l.width);
	});

	it('shows every instruction in the code style', () => {
		const [i] = parseTac('goto L\nL:').program!.instrs;
		expect(shownText(i, 'slide')).toBeNull();
		expect(shownText(i, 'code')).toBe('goto L');
		const l = layoutCfg(cfgOf(CFG_LOOP), { style: 'code' });
		expect(l.boxes.find((b) => b.node === 1)!.rows.map((r) => r.text)).toEqual([
			'L:',
			'x := x * x',
			'i := i + 1',
			'if i < 10 goto L'
		]);
	});

	it('describes the graph in words', () => {
		expect(describeCfg(cfgOf(CFG_LOOP))).toBe(
			'Control-flow graph. B1: x := 1; i := 1; to B2. B2: x := x * x; i := i + 1; i < 10; to exit and B2.'
		);
		expect(
			edgePath([
				{ x: 0, y: 0 },
				{ x: 0, y: 10 }
			])
		).toBe('M 0 0 L 0 10');
	});
});
