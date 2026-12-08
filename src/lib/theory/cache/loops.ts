/**
 * The loop interchange example of Register Allocation, slides 51–52:
 *
 *     for (j = 1; j < 10; j++)              for (i = 1; i < 1000; i++)
 *        for (i = 1; i < 1000; i++)            for (j = 1; j < 10; j++)
 *           a[i] *= b[i]                          a[i] *= b[i]
 *
 * run through a fully associative LRU cache (cache.ts). Each `a[i] *= b[i]`
 * reads b[i], reads a[i] and writes a[i]. Elements take 4 bytes. The arrays
 * have as many elements as the loop over i needs (a[0] … a[999] for
 * `i < 1000`); a starts at address 0 and b at the first line boundary after
 * the end of a, so the two never share a line. The decks are silent on the
 * layout; this is the default.
 */
import type { Diagnostic } from '../diagnostics';
import { LruCache, checkCacheConfig, lineOf, type CacheConfig, type CacheCounts } from './cache';

/** Bytes per array element. */
export const ELEMENT_SIZE = 4;

/** `for (v = from; v < to; v++)`. */
export interface LoopRange {
	from: number;
	to: number;
}

export interface LoopBounds {
	i: LoopRange;
	j: LoopRange;
}

/** The bounds of slides 51–52. */
export const SLIDE_BOUNDS: LoopBounds = { i: { from: 1, to: 1000 }, j: { from: 1, to: 10 } };

/** Which loop is outside: `j-outer` is slide 51, `i-outer` slide 52 (the interchanged loop). */
export type LoopOrder = 'j-outer' | 'i-outer';
export const LOOP_ORDERS: readonly LoopOrder[] = ['j-outer', 'i-outer'];

/** Accesses simulated at most, over both loops. */
export const MAX_ACCESSES = 2_000_000;

export type ArrayName = 'a' | 'b';

export interface ArrayPlacement {
	name: ArrayName;
	/** Address of element 0. */
	base: number;
	/** Elements. */
	length: number;
	/** Bytes. */
	size: number;
	/** First and last line the array occupies. */
	lines: [number, number];
}

/** Where a and b are in memory: a at 0, b at the first line boundary after a. */
export function placeArrays(bounds: LoopBounds, lineSize: number): ArrayPlacement[] {
	const length = Math.max(0, bounds.i.to);
	const size = length * ELEMENT_SIZE;
	const place = (name: ArrayName, base: number): ArrayPlacement => ({
		name,
		base,
		length,
		size,
		lines: [lineOf(base, lineSize), lineOf(base + Math.max(size, 1) - 1, lineSize)]
	});
	const a = place('a', 0);
	return [a, place('b', Math.ceil(size / lineSize) * lineSize)];
}

export interface LoopAccess {
	array: ArrayName;
	index: number;
	write: boolean;
	address: number;
	/** The iteration of the outer loop, from 0. */
	outer: number;
}

const count = (r: LoopRange) => Math.max(0, r.to - r.from);

/** Accesses one loop makes. */
export const accessCount = (bounds: LoopBounds): number => 3 * count(bounds.i) * count(bounds.j);

/** The accesses of a loop order, in program order. */
export function* loopAccesses(
	order: LoopOrder,
	bounds: LoopBounds,
	arrays: readonly ArrayPlacement[]
): Generator<LoopAccess> {
	const base = {
		a: arrays.find((x) => x.name === 'a')!.base,
		b: arrays.find((x) => x.name === 'b')!.base
	};
	const body = function* (i: number, outer: number): Generator<LoopAccess> {
		yield { array: 'b', index: i, write: false, address: base.b + i * ELEMENT_SIZE, outer };
		yield { array: 'a', index: i, write: false, address: base.a + i * ELEMENT_SIZE, outer };
		yield { array: 'a', index: i, write: true, address: base.a + i * ELEMENT_SIZE, outer };
	};
	const [outer, inner] = order === 'j-outer' ? [bounds.j, bounds.i] : [bounds.i, bounds.j];
	for (let o = outer.from; o < outer.to; o++) {
		for (let n = inner.from; n < inner.to; n++) {
			yield* body(order === 'j-outer' ? n : o, o - outer.from);
		}
	}
}

/** The loop as the slides write it. */
export function loopText(order: LoopOrder, bounds: LoopBounds = SLIDE_BOUNDS): string {
	const head = (v: 'i' | 'j') => `for (${v} = ${bounds[v].from}; ${v} < ${bounds[v].to}; ${v}++)`;
	const [outer, inner] = order === 'j-outer' ? (['j', 'i'] as const) : (['i', 'j'] as const);
	return `${head(outer)}\n   ${head(inner)}\n      a[i] *= b[i]`;
}

export interface LoopRun extends CacheCounts {
	order: LoopOrder;
	/** Misses in each iteration of the outer loop. */
	outerMisses: number[];
	/** The first accesses (as many as asked for) and whether each hit. */
	first: { access: LoopAccess; hit: boolean }[];
}

export interface InterchangeResult {
	arrays: ArrayPlacement[];
	/** Slide 51's order, then slide 52's; empty when the input has errors. */
	runs: LoopRun[];
	/** Lines the cache holds. */
	lines: number;
	diagnostics: Diagnostic[];
}

/** Checks the bounds: whole numbers, at least one iteration, and the access cap. */
export function checkBounds(bounds: LoopBounds): Diagnostic[] {
	const out: Diagnostic[] = [];
	for (const v of ['i', 'j'] as const) {
		const r = bounds[v];
		if (!Number.isInteger(r.from) || !Number.isInteger(r.to) || r.from < 0) {
			out.push({
				severity: 'error',
				message: `The bounds of ${v} must be whole numbers, from 0 up.`
			});
		} else if (r.to <= r.from) {
			out.push({ severity: 'error', message: `The loop over ${v} must run at least once.` });
		}
	}
	if (!out.length && 2 * accessCount(bounds) > MAX_ACCESSES) {
		out.push({
			severity: 'error',
			message: `The two loops make ${(2 * accessCount(bounds)).toLocaleString('en-US')} accesses; at most ${MAX_ACCESSES.toLocaleString('en-US')} are simulated.`
		});
	}
	return out;
}

/** Runs one loop order through a fresh cache. */
export function runLoop(
	order: LoopOrder,
	config: CacheConfig,
	bounds: LoopBounds = SLIDE_BOUNDS,
	opts: { first?: number } = {}
): LoopRun {
	const arrays = placeArrays(bounds, config.lineSize);
	const cache = new LruCache(config);
	const outerMisses: number[] = [];
	const first: LoopRun['first'] = [];
	const keep = opts.first ?? 0;
	for (const access of loopAccesses(order, bounds, arrays)) {
		const hit = cache.access(access.address);
		while (outerMisses.length <= access.outer) outerMisses.push(0);
		if (!hit) outerMisses[access.outer]++;
		if (first.length < keep) first.push({ access, hit });
	}
	return { order, ...cache.counts, outerMisses, first };
}

/** Both loop orders through the same cache configuration (slides 51 and 52). */
export function interchange(
	config: CacheConfig,
	opts: { bounds?: LoopBounds; first?: number } = {}
): InterchangeResult {
	const bounds = opts.bounds ?? SLIDE_BOUNDS;
	const diagnostics = [...checkCacheConfig(config), ...checkBounds(bounds)];
	const failed = diagnostics.some((d) => d.severity === 'error');
	return {
		arrays: failed ? [] : placeArrays(bounds, config.lineSize),
		runs: failed ? [] : LOOP_ORDERS.map((o) => runLoop(o, config, bounds, { first: opts.first })),
		lines: failed ? 0 : Math.floor(config.capacity / config.lineSize),
		diagnostics
	};
}
