import { describe, expect, it } from 'vitest';
import { analyzeProgram } from '$lib/theory/activation/analyze';
import { EXAMPLE, FIBONACCI } from '$lib/theory/activation/samples';
import { HEADER, MAX_STEP, MIN_STEP, ROW_H, layoutLifetimes, tickEvery } from './lifetimes';

const runOf = (text: string, opts = {}) => analyzeProgram(text, opts).run!;

describe('layoutLifetimes', () => {
	it('draws a row per activation in the order of the calls, indented by depth (slides 11–13)', () => {
		const l = layoutLifetimes(runOf(EXAMPLE), 4);
		expect(l.rows.map((r) => [r.label, r.depth, r.y])).toEqual([
			['Main', 0, HEADER],
			['g()', 1, HEADER + ROW_H],
			['f()', 1, HEADER + 2 * ROW_H],
			['g()', 2, HEADER + 3 * ROW_H]
		]);
		expect(l.rows[1].labelX).toBeGreaterThan(l.rows[0].labelX);
		expect(l.rows[3].labelX).toBeGreaterThan(l.rows[2].labelX);
		expect(l.stepW).toBe(MAX_STEP);
	});

	it('marks the activations live at the step shown, and the running one', () => {
		const l = layoutLifetimes(runOf(EXAMPLE), 4);
		expect(l.rows.map((r) => [r.started, r.live, r.current])).toEqual([
			[true, true, false],
			[true, false, false],
			[true, true, false],
			[true, true, true]
		]);
		expect(l.marker).toBe(l.labelW + 4 * l.stepW + l.stepW / 2);
		expect(layoutLifetimes(runOf(EXAMPLE), 1).rows.map((r) => r.started)).toEqual([
			true,
			true,
			false,
			false
		]);
	});

	it('nests every lifetime within its caller’s', () => {
		for (const text of [EXAMPLE, FIBONACCI]) {
			const run = runOf(text);
			const l = layoutLifetimes(run, 0);
			for (const a of run.activations) {
				if (a.caller === null) continue;
				const row = l.rows[a.id];
				const up = l.rows[a.caller];
				expect(row.x1).toBeGreaterThan(up.x1);
				expect(row.x2).toBeLessThan(up.x2);
				expect(row.x1).toBeLessThan(row.x2);
			}
		}
	});

	it('leaves the bars open when the run stops', () => {
		const run = runOf('f(x : Int) : Int { f(x + 1) };\nmain() : Int { f(0) };', { maxDepth: 3 });
		const l = layoutLifetimes(run, 0);
		expect(l.rows.every((r) => r.open)).toBe(true);
		expect(new Set(l.rows.map((r) => r.x2)).size).toBe(1);
	});

	it('narrows the steps of a long run and thins out the ticks', () => {
		const run = runOf(
			'f(n : Int) : Int { if n = 0 then 0 else f(n - 1) fi };\nmain() : Int { f(90) };'
		);
		const l = layoutLifetimes(run, 0);
		expect(l.stepW).toBe(MIN_STEP);
		expect(l.ticks[1].step).toBe(10);
		expect(l.ticks.at(-1)!.step).toBeLessThan(run.events.length);
	});
});

describe('tickEvery', () => {
	it('steps through 1, 2, 5, 10, 20, 50, …', () => {
		expect([28, 13, 10, 4, 1, 0.2].map((w) => tickEvery(w))).toEqual([1, 2, 5, 10, 50, 200]);
	});
});
