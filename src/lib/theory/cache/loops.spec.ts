import { describe, expect, it } from 'vitest';
import { missRate } from './cache';
import {
	ELEMENT_SIZE,
	MAX_ACCESSES,
	SLIDE_BOUNDS,
	accessCount,
	checkBounds,
	interchange,
	loopAccesses,
	loopText,
	placeArrays,
	runLoop
} from './loops';

const SMALL = { capacity: 4096, lineSize: 64 };
const LARGE = { capacity: 32768, lineSize: 64 };

describe('the loops of slides 51 and 52', () => {
	it('are written as the slides write them', () => {
		expect(loopText('j-outer')).toBe(
			'for (j = 1; j < 10; j++)\n   for (i = 1; i < 1000; i++)\n      a[i] *= b[i]'
		);
		expect(loopText('i-outer')).toBe(
			'for (i = 1; i < 1000; i++)\n   for (j = 1; j < 10; j++)\n      a[i] *= b[i]'
		);
	});

	it('read b[i], read a[i] and write a[i] in each iteration', () => {
		const arrays = placeArrays(SLIDE_BOUNDS, 64);
		const first = [...take(loopAccesses('j-outer', SLIDE_BOUNDS, arrays), 6)].map(
			(a) => `${a.write ? 'write' : 'read'} ${a.array}[${a.index}]`
		);
		expect(first).toEqual([
			'read b[1]',
			'read a[1]',
			'write a[1]',
			'read b[2]',
			'read a[2]',
			'write a[2]'
		]);
		const interchanged = [...take(loopAccesses('i-outer', SLIDE_BOUNDS, arrays), 6)].map(
			(a) => `${a.array}[${a.index}]`
		);
		expect(interchanged).toEqual(['b[1]', 'a[1]', 'a[1]', 'b[1]', 'a[1]', 'a[1]']);
	});

	it('make 9 × 999 iterations of 3 accesses each', () => {
		expect(accessCount(SLIDE_BOUNDS)).toBe(26973);
		expect([...loopAccesses('i-outer', SLIDE_BOUNDS, placeArrays(SLIDE_BOUNDS, 64))]).toHaveLength(
			26973
		);
	});

	it('place a at 0 and b at the next line boundary', () => {
		const [a, b] = placeArrays(SLIDE_BOUNDS, 64);
		expect(a).toEqual({ name: 'a', base: 0, length: 1000, size: 4000, lines: [0, 62] });
		expect(b).toEqual({ name: 'b', base: 4032, length: 1000, size: 4000, lines: [63, 125] });
		expect(ELEMENT_SIZE).toBe(4);
		// With 4-byte lines b follows a directly.
		expect(placeArrays(SLIDE_BOUNDS, 4)[1].base).toBe(4000);
	});
});

describe('interchange', () => {
	it('misses on every pass of slide 51 when a and b do not fit, once on slide 52', () => {
		const r = interchange(SMALL);
		expect(r.diagnostics).toEqual([]);
		expect(r.lines).toBe(64);
		const [slide51, slide52] = r.runs;
		expect(slide51.order).toBe('j-outer');
		expect(slide51).toMatchObject({ accesses: 26973, misses: 9 * 126, hits: 26973 - 1134 });
		expect(slide51.outerMisses).toEqual(Array(9).fill(126));
		expect(slide52.order).toBe('i-outer');
		expect(slide52).toMatchObject({ accesses: 26973, misses: 126 });
		expect(slide52.outerMisses).toHaveLength(999);
		expect(Math.max(...slide52.outerMisses)).toBe(2);
		expect(missRate(slide51)).toBeCloseTo(0.042, 3);
		expect(missRate(slide52)).toBeCloseTo(0.00467, 4);
	});

	it('misses the same when both arrays fit', () => {
		const [slide51, slide52] = interchange(LARGE).runs;
		expect(slide51.misses).toBe(126);
		expect(slide52.misses).toBe(126);
		expect(slide51.outerMisses).toEqual([126, 0, 0, 0, 0, 0, 0, 0, 0]);
	});

	it('misses on every element with one element per line', () => {
		const [slide51, slide52] = interchange({ capacity: 4096, lineSize: 4 }).runs;
		expect(slide51.misses).toBe(9 * 1998);
		expect(slide52.misses).toBe(1998);
	});

	it('records the first accesses', () => {
		const run = runLoop('j-outer', SMALL, SLIDE_BOUNDS, { first: 4 });
		expect(run.first.map((f) => [f.access.array, f.access.index, f.hit])).toEqual([
			['b', 1, false],
			['a', 1, false],
			['a', 1, true],
			['b', 2, true]
		]);
	});

	it('reports a cache without a line and bounds past the cap', () => {
		expect(interchange({ capacity: 32, lineSize: 64 })).toMatchObject({ runs: [], arrays: [] });
		const big = { i: { from: 1, to: 100000 }, j: { from: 1, to: 10 } };
		expect(checkBounds(big)[0].message).toContain(MAX_ACCESSES.toLocaleString('en-US'));
		expect(interchange(SMALL, { bounds: big }).runs).toEqual([]);
		expect(checkBounds({ i: { from: 5, to: 5 }, j: { from: 1, to: 2 } })).toHaveLength(1);
		expect(checkBounds({ i: { from: 0.5, to: 5 }, j: { from: 1, to: 2 } })).toHaveLength(1);
	});
});

function* take<T>(items: Iterable<T>, n: number): Generator<T> {
	if (n <= 0) return;
	for (const x of items) {
		yield x;
		if (--n <= 0) return;
	}
}
