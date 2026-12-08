import { describe, expect, it } from 'vitest';
import { decode, encode } from '$lib/url-state';
import { EXAMPLE_2 } from '$lib/theory/activation/samples';
import { presetState, presets } from './presets';
import {
	DEFAULT_STATE,
	SLIDE_DATA,
	isActivationHash,
	stateFromHash,
	type ActivationLink,
	type ActivationState
} from './state';

describe('URL state', () => {
	it('accepts the cross-tool link shape, a program alone', () => {
		const link: ActivationLink = { source: EXAMPLE_2 };
		expect(isActivationHash(link)).toBe(true);
		expect(stateFromHash(link)).toEqual({
			source: EXAMPLE_2,
			tab: 'activations',
			step: null,
			args: false,
			layout: 38,
			data: SLIDE_DATA,
			word: 4
		});
	});

	it('accepts a link that opens the alignment calculator', () => {
		const link: ActivationLink = { source: '', tab: 'alignment', data: '"Hi"\nx : 4', word: 8 };
		expect(isActivationHash(link)).toBe(true);
		expect(stateFromHash(link)).toMatchObject({ tab: 'alignment', data: '"Hi"\nx : 4', word: 8 });
	});

	it('accepts its own saved shape, with extra fields ignored', () => {
		const saved: ActivationState = {
			source: EXAMPLE_2,
			tab: 'memory',
			step: 7,
			args: true,
			layout: 21,
			data: 'x : 2',
			word: 8
		};
		expect(isActivationHash(saved)).toBe(true);
		expect(stateFromHash(saved)).toEqual(saved);
		expect(stateFromHash({ ...DEFAULT_STATE })).toEqual(DEFAULT_STATE);
		expect(isActivationHash({ source: 'x', other: 1 })).toBe(true);
		expect(stateFromHash({ source: 'x', other: 1 } as never)).not.toHaveProperty('other');
		// A saved last step is null.
		expect(stateFromHash({ source: 'x', step: null }).step).toBeNull();
	});

	it('survives a round trip through the hash', () => {
		const text = encode(DEFAULT_STATE);
		expect(decode(text, isActivationHash)).toEqual(DEFAULT_STATE);
		for (const p of presets) {
			const state = presetState(p);
			expect(stateFromHash(decode(encode(state), isActivationHash)!)).toEqual(state);
		}
	});

	it('rejects values of the wrong shape', () => {
		for (const bad of [
			null,
			'Class Main {}',
			[],
			{},
			{ source: 1 },
			{ source: 'x', tab: 'stack' },
			{ source: 'x', step: -1 },
			{ source: 'x', step: 1.5 },
			{ source: 'x', step: '2' },
			{ source: 'x', args: 'yes' },
			{ source: 'x', layout: 7 },
			{ source: 'x', data: 3 },
			{ source: 'x', word: 2 },
			{ source: 'x', word: '4' }
		])
			expect(isActivationHash(bad), JSON.stringify(bad)).toBe(false);
	});

	it('opens on Example at step 4, as slide 20 draws it', () => {
		expect(DEFAULT_STATE).toMatchObject({ tab: 'activations', step: 4, word: 4, data: '"Hello"' });
	});
});
