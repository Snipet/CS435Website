import { describe, expect, it } from 'vitest';
import type { LinkStates } from '$lib/tools/links';
import {
	DEFAULT_CAPACITY,
	DEFAULT_LINE_SIZE,
	DEFAULT_STATE,
	MAX_K,
	isRegisterAllocationHash,
	stateFromHash,
	type RegisterAllocationHash
} from './state';

describe('isRegisterAllocationHash', () => {
	it('accepts a link from another tool', () => {
		const links: LinkStates['register-allocation'][] = [
			{ code: 'a := b + c' },
			{ code: 'a := b + c', live: ['a'] },
			{ code: 'a := b + c', live: [], k: 2 }
		];
		for (const link of links) {
			const hash: RegisterAllocationHash = link;
			expect(isRegisterAllocationHash(hash)).toBe(true);
		}
	});

	it('accepts the saved state and extra fields', () => {
		expect(isRegisterAllocationHash(DEFAULT_STATE)).toBe(true);
		expect(isRegisterAllocationHash({ ...DEFAULT_STATE, live: null, order: null })).toBe(true);
		expect(isRegisterAllocationHash({ code: '', analysis: 'liveness' })).toBe(true);
	});

	it('rejects other shapes', () => {
		for (const bad of [
			null,
			'a := 1',
			[],
			{},
			{ code: 1 },
			{ code: '', k: 0 },
			{ code: '', k: 2.5 },
			{ code: '', live: 'b' },
			{ code: '', live: [1] },
			{ code: '', order: 'a' },
			{ code: '', view: 'graph' },
			{ code: '', step: -1 },
			{ code: '', round: 1.5 },
			{ code: '', cfg: 'boxes' },
			{ code: '', colors: 'yes' },
			{ code: '', capacity: 0 },
			{ code: '', lineSize: '64' }
		]) {
			expect(isRegisterAllocationHash(bad), JSON.stringify(bad)).toBe(false);
		}
	});
});

describe('stateFromHash', () => {
	it('opens a link with every variable live when it gives none, and 4 registers', () => {
		expect(stateFromHash({ code: 'x := 1' })).toEqual({
			...DEFAULT_STATE,
			code: 'x := 1',
			k: 4,
			live: null,
			order: null,
			spill: null
		});
		expect(stateFromHash({ code: 'x := 1', live: ['x'], k: 2 })).toMatchObject({
			live: ['x'],
			k: 2
		});
	});

	it('keeps the saved state', () => {
		expect(stateFromHash(DEFAULT_STATE)).toEqual(DEFAULT_STATE);
		const saved = {
			...DEFAULT_STATE,
			view: 'coloring' as const,
			step: 5,
			round: 1,
			spill: ['f'],
			cfg: 'code' as const,
			colors: true,
			capacity: 1024,
			lineSize: 16
		};
		expect(stateFromHash(saved)).toEqual(saved);
	});

	it('keeps k and the cache sizes within what the tool offers', () => {
		expect(stateFromHash({ code: '', k: 99 }).k).toBe(MAX_K);
		expect(stateFromHash({ code: '', capacity: 1000, lineSize: 3 })).toMatchObject({
			capacity: DEFAULT_CAPACITY,
			lineSize: DEFAULT_LINE_SIZE
		});
	});
});
