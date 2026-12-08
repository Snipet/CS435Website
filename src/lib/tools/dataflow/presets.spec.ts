import { describe, expect, it } from 'vitest';
import { formatCitation } from '$lib/lectures';
import { readCode } from '$lib/components/cfg/code';
import { formatLiveSet } from '$lib/theory/tac/liveness';
import {
	constantsModel,
	constantsStep,
	describeConstantsStep,
	livenessModel,
	livenessStep
} from './model';
import { DEFAULT_PRESET_ID, presetFor, presetState, presets } from './presets';
import { DEFAULT_STATE, isDataflowHash, stateFromHash } from './state';

const COPY =
	/helps? you|\blearn|intuition|explor(e|ing)|discover|common mistake|misconception|understand/i;

describe('dataflow presets', () => {
	it('read without errors, cite their slides and fit the hash validator', () => {
		for (const p of presets) {
			const s = presetState(p);
			expect(readCode(s.code).instrs, p.id).not.toBeNull();
			expect(isDataflowHash(s)).toBe(true);
			expect(formatCitation(p.cite!)).toMatch(
				/^(Global Optimizations|Register Allocation) · slides? /
			);
			expect(`${p.label} ${p.description}`).not.toMatch(COPY);
			for (const q of p.questions ?? []) expect(`${q.prompt} ${q.answer}`).not.toMatch(COPY);
			expect(presetFor(s, p.id)?.id).toBe(p.id);
		}
		expect(presets.some((p) => p.id === DEFAULT_PRESET_ID)).toBe(true);
		expect(presetFor(DEFAULT_STATE)?.id).toBe(DEFAULT_PRESET_ID);
	});

	it('ends example 2 with X = ⊤ before A := 2 * X', () => {
		const s = presetState(presets.find((p) => p.id === 'example-2')!);
		const instrs = readCode(s.code).instrs!;
		const m = constantsModel(instrs, 'X')!;
		const end = constantsStep(m, m.cp.steps.length);
		const use = instrs.findIndex((i) => i.kind === 'binary' && i.dst === 'A');
		expect(end.notes.before?.[use]).toBe('X = ⊤');
		expect(describeConstantsStep(m, instrs, 0)).toMatch(/^Start: C\(X, s, in\) = ⊤/);
	});

	it('ends the loop with X = 3 after X := 3', () => {
		const s = presetState(presets.find((p) => p.id === 'loop')!);
		const instrs = readCode(s.code).instrs!;
		const m = constantsModel(instrs, 'X')!;
		const end = constantsStep(m, m.cp.steps.length);
		const after = Object.values(end.notes.after ?? {});
		expect(after.slice(1).every((t) => t === 'X = 3')).toBe(true);
	});

	it('labels the arrows of Register Allocation, slide 13', () => {
		const s = presetState(presets.find((p) => p.id === 'register-allocation')!);
		const m = livenessModel(readCode(s.code).instrs!, s.live);
		const end = livenessStep(m, m.live.steps.length);
		expect(Object.values(end.notes.edges ?? {}).sort()).toEqual(
			['{b}', '{b}', '{b,c,f}', '{c,d,e,f}', '{c,e}', '{c,f}'].sort()
		);
		expect(formatLiveSet(m.live.liveOnExit)).toBe('{b}');
		// e := e - 1: e is not live after it ({b,c,f}).
		expect(m.dead).toEqual([9]);
	});

	it('finds the dead assignment of Live and dead', () => {
		const s = presetState(presets.find((p) => p.id === 'live-dead')!);
		const m = livenessModel(readCode(s.code).instrs!, s.live);
		expect(m.dead).toEqual([0]);
	});
});

describe('dataflow state', () => {
	it('accepts the link shape and its own shape', () => {
		expect(isDataflowHash({ code: 'a := 1' })).toBe(true);
		expect(isDataflowHash({ code: 'a := 1', live: ['a'], analysis: 'liveness' })).toBe(true);
		expect(
			isDataflowHash({ code: 'a := 1', live: null, variable: 'a', step: 2, style: 'code' })
		).toBe(true);
		expect(isDataflowHash({ code: 1 })).toBe(false);
		expect(isDataflowHash({ code: 'a', analysis: 'reaching' })).toBe(false);
		expect(isDataflowHash({ code: 'a', step: -1 })).toBe(false);
		expect(isDataflowHash({ code: 'a', live: [1] })).toBe(false);
		expect(stateFromHash({ code: 'a := 1' })).toEqual({
			code: 'a := 1',
			live: null,
			analysis: 'constants',
			variable: null,
			step: null,
			style: 'slide'
		});
	});
});
