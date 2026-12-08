import { describe, expect, it } from 'vitest';
import { LIST_OF_TABLES } from '$lib/theory/scope/deck';
import { decode, encode } from '$lib/url-state';
import { DEFAULT_PRESET_ID, presetState, presets } from './presets';
import {
	DEFAULT_STATE,
	SLIDE_26_STEP,
	isSymbolTableHash,
	stateFromHash,
	type SymbolTableLink,
	type SymbolTableState
} from './state';

describe('URL state', () => {
	it('accepts the link shape: the program alone, or with rules and a view', () => {
		const bare: SymbolTableLink = { source: 'int x;' };
		expect(isSymbolTableHash(bare)).toBe(true);
		expect(stateFromHash(bare)).toEqual({
			source: 'int x;',
			rules: 'c',
			view: 'symbols',
			impl: 'both',
			step: null,
			typeStep: null,
			runStep: null
		});
		const full: SymbolTableLink = {
			source: 'void main () { }',
			rules: 'java',
			view: 'scoping',
			impl: 'hash'
		};
		expect(isSymbolTableHash(full)).toBe(true);
		expect(stateFromHash(full)).toMatchObject(full);
	});

	it('accepts its own saved shape, with extra fields ignored', () => {
		const saved: SymbolTableState = {
			source: LIST_OF_TABLES,
			rules: 'java',
			view: 'types',
			impl: 'list',
			step: 3,
			typeStep: 0,
			runStep: null
		};
		expect(isSymbolTableHash(saved)).toBe(true);
		expect(stateFromHash(saved)).toEqual(saved);
		expect(stateFromHash({ ...DEFAULT_STATE })).toEqual(DEFAULT_STATE);
		expect(isSymbolTableHash({ source: '', other: 1 })).toBe(true);
		expect(stateFromHash({ source: '', other: 1 } as never)).not.toHaveProperty('other');
	});

	it('rejects values of the wrong shape', () => {
		for (const bad of [
			null,
			'int x;',
			[],
			{},
			{ source: 1 },
			{ source: 'x', rules: 'pascal' },
			{ source: 'x', view: 'trace' },
			{ source: 'x', impl: 'stack' },
			{ source: 'x', step: -1 },
			{ source: 'x', step: 1.5 },
			{ source: 'x', typeStep: '2' },
			{ source: 'x', runStep: true }
		])
			expect(isSymbolTableHash(bad), JSON.stringify(bad)).toBe(false);
	});

	it('survives the URL round trip', () => {
		const state: SymbolTableState = { ...DEFAULT_STATE, view: 'scoping', runStep: 4 };
		expect(decode(encode(state), isSymbolTableHash)).toEqual(state);
	});

	it('opens on the default preset, at the step slide 26 draws', () => {
		const preset = presets.find((p) => p.id === DEFAULT_PRESET_ID)!;
		expect(presetState(preset)).toEqual(DEFAULT_STATE);
		expect(DEFAULT_STATE.step).toBe(SLIDE_26_STEP);
	});
});
