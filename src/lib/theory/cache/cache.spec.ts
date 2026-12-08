import { describe, expect, it } from 'vitest';
import { LruCache, checkCacheConfig, lineOf, missRate, simulate } from './cache';

describe('LruCache', () => {
	it('hits on a line it holds and misses on one it does not', () => {
		const c = new LruCache({ capacity: 32, lineSize: 16 });
		expect(c.lines).toBe(2);
		expect(c.access(0)).toBe(false);
		expect(c.access(4)).toBe(true); // same line as 0
		expect(c.access(15)).toBe(true);
		expect(c.access(16)).toBe(false); // the next line
		expect(c.counts).toEqual({ accesses: 4, hits: 2, misses: 2 });
		expect(c.contents()).toEqual([0, 1]);
	});

	it('evicts the line used least recently', () => {
		const c = new LruCache({ capacity: 32, lineSize: 16 });
		c.access(0); // line 0
		c.access(16); // line 1
		c.access(0); // line 0 used again: line 1 is now the oldest
		expect(c.contents()).toEqual([1, 0]);
		expect(c.access(32)).toBe(false); // line 2 replaces line 1
		expect(c.contents()).toEqual([0, 2]);
		expect(c.access(16)).toBe(false);
		expect(c.access(32)).toBe(true);
	});

	it('refuses a cache without a line', () => {
		expect(() => new LruCache({ capacity: 8, lineSize: 16 })).toThrow();
	});
});

describe('simulate', () => {
	it('misses every line again when a scan does not fit', () => {
		// Three lines through a two-line cache, twice: every access misses.
		const scan = [0, 16, 32, 0, 16, 32];
		expect(simulate(scan, { capacity: 32, lineSize: 16 })).toEqual({
			accesses: 6,
			hits: 0,
			misses: 6
		});
		// With room for three lines only the first pass misses.
		expect(simulate(scan, { capacity: 48, lineSize: 16 }).misses).toBe(3);
	});

	it('gives the miss rate', () => {
		expect(missRate({ accesses: 4, hits: 3, misses: 1 })).toBe(0.25);
		expect(missRate({ accesses: 0, hits: 0, misses: 0 })).toBe(0);
	});

	it('puts an address in its line', () => {
		expect(lineOf(63, 64)).toBe(0);
		expect(lineOf(64, 64)).toBe(1);
	});
});

describe('checkCacheConfig', () => {
	it('accepts whole lines', () => {
		expect(checkCacheConfig({ capacity: 4096, lineSize: 64 })).toEqual([]);
	});

	it('reports sizes that cannot be', () => {
		const severities = (capacity: number, lineSize: number) =>
			checkCacheConfig({ capacity, lineSize }).map((d) => d.severity);
		expect(severities(0, 64)).toEqual(['error']);
		expect(severities(4096, 0)).toEqual(['error']);
		expect(severities(32, 64)).toEqual(['error']);
		expect(severities(100, 64)).toEqual(['warning']);
		expect(severities(1.5, 1)).toEqual(['error']);
	});
});
