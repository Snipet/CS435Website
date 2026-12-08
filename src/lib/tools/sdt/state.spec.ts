import { describe, expect, it } from 'vitest';
import { decode, encode } from '$lib/url-state';
import { presetState, presets } from './presets';
import {
	CALCULATOR_INPUT,
	CALCULATOR_SPEC,
	CALCULATOR_SYMBOLS,
	DEFAULT_STATE,
	isSdtHash,
	stateFromHash,
	type SdtLink,
	type SdtState
} from './state';

describe('URL state', () => {
	it('accepts the link shape { spec, input }', () => {
		const link: SdtLink = { spec: '%%\ne : NUM ;', input: '4' };
		expect(isSdtHash(link)).toBe(true);
		expect(stateFromHash(link)).toEqual({
			spec: '%%\ne : NUM ;',
			input: '4',
			symbols: '',
			number: null,
			identifier: null,
			view: 'steps',
			step: null
		});
		expect(stateFromHash({ ...link, symbols: 'x = 3' }).symbols).toBe('x = 3');
	});

	it('accepts its own saved shape, with extra fields ignored', () => {
		const saved: SdtState = {
			spec: CALCULATOR_SPEC,
			input: '1 + 2',
			symbols: 'x = 1',
			number: 'NUM',
			identifier: '',
			view: 'rules',
			step: 3
		};
		expect(isSdtHash(saved)).toBe(true);
		expect(stateFromHash(saved)).toEqual(saved);
		expect(stateFromHash({ ...DEFAULT_STATE })).toEqual(DEFAULT_STATE);
		expect(isSdtHash({ spec: '', input: '', other: 1 })).toBe(true);
		expect(stateFromHash({ spec: '', input: '', other: 1 } as never)).not.toHaveProperty('other');
	});

	it('rejects values of the wrong shape', () => {
		for (const bad of [
			null,
			'spec',
			[],
			{},
			{ spec: 'x' },
			{ input: 'x' },
			{ spec: 1, input: '' },
			{ spec: '', input: 2 },
			{ spec: '', input: '', symbols: 3 },
			{ spec: '', input: '', number: 4 },
			{ spec: '', input: '', identifier: false },
			{ spec: '', input: '', view: 'table' },
			{ spec: '', input: '', step: -1 },
			{ spec: '', input: '', step: 1.5 },
			{ spec: '', input: '', step: '2' }
		])
			expect(isSdtHash(bad), JSON.stringify(bad)).toBe(false);
	});

	it('survives the trip through the URL hash', () => {
		for (const p of presets) {
			const state = presetState(p);
			const back = decode(encode(state), isSdtHash);
			expect(back).not.toBeNull();
			expect(stateFromHash(back!)).toEqual(state);
		}
	});

	it('opens on the last step of Calculator.yy (slides 10–11)', () => {
		expect(DEFAULT_STATE).toEqual({
			spec: CALCULATOR_SPEC,
			input: CALCULATOR_INPUT,
			symbols: CALCULATOR_SYMBOLS,
			number: null,
			identifier: null,
			view: 'steps',
			step: null
		});
		expect(CALCULATOR_SPEC).toContain("exp    : exp '+' term     { $$ = $1 + $3; }");
		expect(CALCULATOR_SPEC).toContain('factor : NUM');
		expect(CALCULATOR_SPEC).toContain('| ID               { $$ = symTable.lookup ($1); }');
	});
});
