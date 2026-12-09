/**
 * A small seeded random number generator (mulberry32): the same seed gives
 * the same exam, so an attempt can be drawn again from its seed.
 */

export type Rng = () => number;

/** Numbers in [0, 1) from a 32-bit seed. */
export function rngOf(seed: number): Rng {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** A 32-bit seed from text (FNV-1a), e.g. to give each question its own stream. */
export function seedOf(text: string, seed = 0): number {
	let h = (0x811c9dc5 ^ seed) >>> 0;
	for (let i = 0; i < text.length; i++) {
		h ^= text.charCodeAt(i);
		h = Math.imul(h, 0x01000193) >>> 0;
	}
	return h >>> 0;
}

/** An integer in [0, n). */
export function below(rng: Rng, n: number): number {
	return Math.floor(rng() * n);
}

/** A shuffled copy (Fisher–Yates). */
export function shuffled<T>(list: readonly T[], rng: Rng): T[] {
	const out = [...list];
	for (let i = out.length - 1; i > 0; i--) {
		const j = below(rng, i + 1);
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}
