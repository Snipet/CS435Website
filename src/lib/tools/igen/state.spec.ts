import { describe, expect, it } from 'vitest';
import { decode, encode } from '$lib/url-state';
import { presets, presetState } from './presets';
import {
	DEFAULT_STATE,
	MAX_SIZE,
	SLIDE_13,
	isIgenHash,
	isSize,
	stateFromHash,
	type IgenHash,
	type IgenState
} from './state';

describe('URL state', () => {
	it('accepts the minimal link shape, { source }, and opens the whole translation', () => {
		const link: IgenHash = { source: 'x := x + 1' };
		expect(isIgenHash(link)).toBe(true);
		expect(stateFromHash(link)).toEqual({
			source: 'x := x + 1',
			mode: 'rules',
			size: 4,
			loop: 'top-test',
			step: null
		});
	});

	it('accepts a link with the options', () => {
		const link: IgenHash = { source: 'a[i]', mode: 'direct', size: 8, loop: 'inverted' };
		expect(isIgenHash(link)).toBe(true);
		expect(stateFromHash(link)).toEqual({ ...link, step: null });
	});

	it('accepts its own saved shape, through encode and decode, with extra fields ignored', () => {
		const saved: IgenState = {
			source: 'while i < n do i := i + 1',
			mode: 'direct',
			size: 2,
			loop: 'inverted',
			step: 7
		};
		const back = decode(encode(saved));
		expect(isIgenHash(back)).toBe(true);
		expect(stateFromHash(back as IgenHash)).toEqual(saved);
		const extra = { ...saved, view: 'trace' };
		expect(isIgenHash(extra)).toBe(true);
		expect(stateFromHash(extra)).toEqual(saved);
	});

	it('rejects anything else', () => {
		for (const bad of [
			null,
			'x + y',
			[],
			{},
			{ source: 3 },
			{ source: 'x', mode: 'fast' },
			{ source: 'x', size: 0 },
			{ source: 'x', size: 2.5 },
			{ source: 'x', size: MAX_SIZE + 1 },
			{ source: 'x', size: '4' },
			{ source: 'x', loop: 'bottom' },
			{ source: 'x', step: -1 },
			{ source: 'x', step: 1.5 },
			{ source: 'x', step: '2' }
		]) {
			expect(isIgenHash(bad), JSON.stringify(bad)).toBe(false);
		}
		expect(isIgenHash({ source: 'x', step: null })).toBe(true);
	});

	it('takes element sizes from 1 to MAX_SIZE', () => {
		expect(isSize(1)).toBe(true);
		expect(isSize(MAX_SIZE)).toBe(true);
		expect(isSize(0)).toBe(false);
		expect(isSize(Number.NaN)).toBe(false);
	});

	it('opens on slide 13 with the rules, S = 4 and the top-test while', () => {
		expect(DEFAULT_STATE).toEqual({
			source: SLIDE_13,
			mode: 'rules',
			size: 4,
			loop: 'top-test',
			step: null
		});
		expect(SLIDE_13).toBe('x + y * z');
	});

	it('every preset opens a state the hash accepts', () => {
		for (const p of presets) expect(isIgenHash(presetState(p)), p.id).toBe(true);
	});
});
