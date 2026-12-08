import { describe, expect, it } from 'vitest';
import { analyzeProgram } from '$lib/theory/activation/analyze';
import { EXAMPLE_2_MARKED, FIBONACCI } from '$lib/theory/activation/samples';
import { stackAt } from '$lib/theory/activation/steps';
import { CELL_W, CELL_X, LANE_X, PAD, POP_GAP, ROW, fieldName, layoutStack } from './stack-layout';

function ars(text: string, step: number) {
	const a = analyzeProgram(text);
	expect(a.diagnostics).toEqual([]);
	return stackAt(a.run!, a.sites, step);
}

describe('layoutStack', () => {
	it('draws the stack after two calls (slide 26): an AR under its caller’s, a row per field', () => {
		const l = layoutStack(ars(EXAMPLE_2_MARKED, 2));
		expect(l.boxes.map((b) => [b.ar.label, b.y, b.h])).toEqual([
			['Main', PAD, ROW],
			['f(3)', PAD + ROW, 4 * ROW],
			['f(2)', PAD + 5 * ROW, 4 * ROW]
		]);
		expect(l.height).toBe(PAD + 9 * ROW + PAD);
		expect(l.boxes[1].rows.map((r) => [r.text, r.name])).toEqual([
			['(result)', 'result'],
			['3', 'argument'],
			['', 'control link'],
			['(*)', 'return address']
		]);
		// Main's AR is an empty row.
		expect(l.boxes[0].rows).toEqual([{ y: PAD, field: null, text: '', name: '' }]);
	});

	it('points each control link into the last row of its caller’s AR', () => {
		const l = layoutStack(ars(EXAMPLE_2_MARKED, 2));
		expect(l.links.map((k) => [k.activation, k.target])).toEqual([
			[1, 0],
			[2, 1]
		]);
		const [toMain, toF] = l.links;
		expect(toMain.dot).toEqual({ x: CELL_X + CELL_W / 2, y: PAD + ROW + 2 * ROW + ROW / 2 });
		expect(toMain.tip).toEqual({ x: CELL_X + CELL_W + 3, y: PAD + ROW / 2 });
		expect(toF.tip.y).toBe(PAD + 5 * ROW - ROW / 2);
		expect(toMain.d).toBe(
			`M ${toMain.dot.x} ${toMain.dot.y} H ${LANE_X} V ${toMain.tip.y} H ${toMain.tip.x}`
		);
	});

	it('sets the AR just popped apart, under the top (slide 29)', () => {
		const l = layoutStack(ars(EXAMPLE_2_MARKED, 9));
		expect(l.boxes.map((b) => [b.ar.label, b.ar.popped, b.y])).toEqual([
			['Main', false, PAD],
			['f(3)', false, PAD + ROW],
			['f(2)', true, PAD + 5 * ROW + POP_GAP]
		]);
		expect(l.boxes[2].rows[0].text).toBe('1');
	});

	it('never lets two arrows share a stretch of their lane', () => {
		for (const text of [EXAMPLE_2_MARKED, FIBONACCI]) {
			const n = analyzeProgram(text).run!.events.length;
			for (let step = 0; step < n; step++) {
				const l = layoutStack(ars(text, step));
				const spans = l.links
					.map((k) => [Math.min(k.dot.y, k.tip.y), Math.max(k.dot.y, k.tip.y)])
					.sort((a, b) => a[0] - b[0]);
				for (let i = 1; i < spans.length; i++) expect(spans[i][0]).toBeGreaterThan(spans[i - 1][1]);
				for (const k of l.links) {
					const caller = l.boxes.find((b) => b.ar.activation === k.target)!;
					expect(k.tip.y).toBeGreaterThan(caller.y);
					expect(k.tip.y).toBeLessThan(caller.y + caller.h);
				}
			}
		}
	});

	it('names arguments by parameter when there are several', () => {
		const field = { kind: 'argument', param: 'b', text: '2', value: 2, fresh: false } as const;
		expect(fieldName(field, 1)).toBe('argument');
		expect(fieldName(field, 2)).toBe('argument b');
		expect(fieldName({ ...field, kind: 'return address' }, 2)).toBe('return address');
	});
});
