/**
 * A cache simulator for the loop interchange example of Register Allocation,
 * slides 51–52: a fully associative cache with least-recently-used (LRU)
 * replacement.
 *
 * Memory is divided into lines of `lineSize` bytes; the cache holds
 * `capacity / lineSize` of them. An access to a byte whose line is in the
 * cache is a hit; otherwise it is a miss, the line is brought in, and when the
 * cache is full the line used least recently leaves it. The decks are silent
 * on writes: a write is an access like a read (a write miss brings the line
 * in), and how the line goes back to memory is not counted.
 */
import type { Diagnostic } from '../diagnostics';

export interface CacheConfig {
	/** Bytes the cache holds. */
	capacity: number;
	/** Bytes per line. */
	lineSize: number;
}

export interface CacheCounts {
	accesses: number;
	hits: number;
	misses: number;
}

/** Misses per access (0 without accesses). */
export const missRate = (c: CacheCounts): number => (c.accesses ? c.misses / c.accesses : 0);

/** Problems with a configuration: sizes that are not positive whole numbers, a cache smaller than a line. */
export function checkCacheConfig(config: CacheConfig): Diagnostic[] {
	const out: Diagnostic[] = [];
	const whole = (n: number) => Number.isInteger(n) && n > 0;
	if (!whole(config.lineSize)) {
		out.push({
			severity: 'error',
			message: 'The line size must be a whole number of bytes, at least 1.'
		});
	}
	if (!whole(config.capacity)) {
		out.push({
			severity: 'error',
			message: 'The capacity must be a whole number of bytes, at least 1.'
		});
	} else if (whole(config.lineSize) && config.capacity < config.lineSize) {
		out.push({ severity: 'error', message: 'The cache must hold at least one line.' });
	} else if (whole(config.lineSize) && config.capacity % config.lineSize !== 0) {
		out.push({
			severity: 'warning',
			message: `The capacity is not a whole number of lines: the cache holds ${Math.floor(config.capacity / config.lineSize)} lines.`
		});
	}
	return out;
}

/** The line a byte address falls in. */
export const lineOf = (address: number, lineSize: number): number => Math.floor(address / lineSize);

/** A fully associative LRU cache. Construct it with a configuration that `checkCacheConfig` accepts. */
export class LruCache {
	/** Lines the cache holds. */
	readonly lines: number;
	readonly lineSize: number;
	/** Resident lines, least recently used first (a Map keeps insertion order). */
	#resident = new Map<number, true>();
	#counts: CacheCounts = { accesses: 0, hits: 0, misses: 0 };

	constructor(config: CacheConfig) {
		this.lineSize = config.lineSize;
		this.lines = Math.floor(config.capacity / config.lineSize);
		if (!(this.lines >= 1)) throw new Error('A cache must hold at least one line.');
	}

	/** Accesses the byte at `address`; true for a hit. */
	access(address: number): boolean {
		const line = lineOf(address, this.lineSize);
		this.#counts.accesses++;
		if (this.#resident.has(line)) {
			this.#resident.delete(line);
			this.#resident.set(line, true);
			this.#counts.hits++;
			return true;
		}
		this.#counts.misses++;
		if (this.#resident.size >= this.lines) {
			this.#resident.delete(this.#resident.keys().next().value!);
		}
		this.#resident.set(line, true);
		return false;
	}

	/** The lines in the cache, least recently used first. */
	contents(): number[] {
		return [...this.#resident.keys()];
	}

	get counts(): CacheCounts {
		return { ...this.#counts };
	}
}

/** Runs byte addresses through a fresh cache and counts hits and misses. */
export function simulate(addresses: Iterable<number>, config: CacheConfig): CacheCounts {
	const cache = new LruCache(config);
	for (const a of addresses) cache.access(a);
	return cache.counts;
}
