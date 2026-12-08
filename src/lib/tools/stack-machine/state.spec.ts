import { describe, expect, it } from 'vitest';
import { decode, encode } from '$lib/url-state';
import { presetState, presets } from './presets';
import {
	DEFAULT_STATE,
	SLIDE_EXPR,
	isStackMachineHash,
	stateFromHash,
	type StackMachineLink,
	type StackMachineState
} from './state';

describe('URL state', () => {
	it('accepts a link with only the expression, or with the machine', () => {
		const link: StackMachineLink = { expr: '1 + 2' };
		expect(isStackMachineHash(link)).toBe(true);
		expect(stateFromHash(link)).toEqual({
			expr: '1 + 2',
			machine: 'accumulator',
			step: null,
			node: null
		});
		for (const machine of ['stack', 'accumulator', 'x86'] as const) {
			expect(isStackMachineHash({ expr: '1', machine })).toBe(true);
			expect(stateFromHash({ expr: '1', machine }).machine).toBe(machine);
		}
	});

	it('accepts its own saved shape, with extra fields ignored', () => {
		const saved: StackMachineState = { expr: '(1 - 2) * 3', machine: 'x86', step: 4, node: 2 };
		expect(isStackMachineHash(saved)).toBe(true);
		expect(stateFromHash(saved)).toEqual(saved);
		expect(stateFromHash({ ...DEFAULT_STATE })).toEqual(DEFAULT_STATE);
		expect(isStackMachineHash({ expr: '1', other: true })).toBe(true);
		expect(stateFromHash({ expr: '1', other: true } as never)).not.toHaveProperty('other');
	});

	it('rejects values of the wrong shape', () => {
		for (const bad of [
			null,
			'1 + 2',
			[],
			{},
			{ machine: 'stack' },
			{ expr: 3 },
			{ expr: '1', machine: 'register' },
			{ expr: '1', machine: 1 },
			{ expr: '1', step: -1 },
			{ expr: '1', step: 1.5 },
			{ expr: '1', node: '2' }
		])
			expect(isStackMachineHash(bad), JSON.stringify(bad)).toBe(false);
	});

	it('survives the trip through the URL hash', () => {
		for (const p of presets) {
			const state = presetState(p);
			const back = decode(encode(state), isStackMachineHash);
			expect(back).not.toBeNull();
			expect(stateFromHash(back!)).toEqual(state);
		}
		const link = decode(encode({ expr: SLIDE_EXPR }), isStackMachineHash);
		expect(stateFromHash(link!)).toEqual(DEFAULT_STATE);
	});

	it('opens on the whole table of Run-time Environments, slide 52', () => {
		expect(DEFAULT_STATE).toEqual({
			expr: '3 + (7 + 5)',
			machine: 'accumulator',
			step: null,
			node: null
		});
	});
});
