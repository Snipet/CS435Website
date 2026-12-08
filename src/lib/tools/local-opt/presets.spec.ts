import { describe, expect, it } from 'vitest';
import { formatCitation } from '$lib/lectures';
import { printTac } from '$lib/theory/tac/parse';
import { fixpointPasses, readCode, runPasses, runPeephole } from './model';
import { DEFAULT_PRESET_ID, presetFor, presetState, presets } from './presets';
import { DEFAULT_STATE, isLocalOptHash, readNames, badNames, stateFromHash } from './state';

const COPY =
	/helps? you|\blearn|intuition|explor(e|ing)|discover|common mistake|misconception|understand/i;

describe('local-opt presets', () => {
	it('read without errors, cite their slides and fit the hash validator', () => {
		for (const p of presets) {
			const s = presetState(p);
			expect(readCode(s.code).instrs, p.id).not.toBeNull();
			expect(runPeephole(s.asm).diagnostics).toEqual([]);
			expect(isLocalOptHash(s)).toBe(true);
			expect(formatCitation(p.cite!)).toMatch(/^Local Optimizations · slides? /);
			expect(`${p.label} ${p.description}`).not.toMatch(COPY);
			expect(presetFor(s, p.id)?.id).toBe(p.id);
		}
		expect(presets.some((p) => p.id === DEFAULT_PRESET_ID)).toBe(true);
		expect(presetFor(DEFAULT_STATE)?.id).toBe(DEFAULT_PRESET_ID);
	});

	it('ends the worked example at slide 32', () => {
		const s = presetState(presets.find((p) => p.id === 'worked-example')!);
		const r = runPasses(readCode(s.code).instrs!, s.passes, s.live);
		expect(printTac(r.results.at(-1)!.after)).toBe('a := x * x\nf := a + a\ng := 6 * f');
	});

	it('ends the dead code preset as slide 18 does', () => {
		const s = presetState(presets.find((p) => p.id === 'dead')!);
		const r = runPasses(readCode(s.code).instrs!, s.passes, s.live);
		expect(printTac(r.results.at(-1)!.after)).toBe('x1 := z + y\nx2 := 2 * x1');
	});

	it('applies every peephole rule once on the peephole preset', () => {
		const s = presetState(presets.find((p) => p.id === 'peephole')!);
		const r = runPeephole(s.asm);
		expect(r.steps.map((x) => x.rule).sort()).toEqual([
			'addiu-0',
			'addiu-lw',
			'move-move',
			'move-self'
		]);
		expect(r.steps.at(-1)!.code).toEqual(['move $a $b', 'lw $c 4($b)', 'move $a $c']);
	});

	it('finds passes that reach a fixed point', () => {
		const s = presetState(presets.find((p) => p.id === 'worked-example')!);
		const passes = fixpointPasses(readCode(s.code).instrs!, s.live);
		const r = runPasses(readCode(s.code).instrs!, passes, s.live);
		expect(printTac(r.results.at(-1)!.after)).toBe('a := x * x\nf := a + a\ng := 6 * f');
	});

	it('carries renamed results forward', () => {
		const r = runPasses(readCode('x := 1\nx := x + 1').instrs!, ['ssa'], ['x']);
		expect(r.live).toEqual(['x1']);
	});
});

describe('local-opt state', () => {
	it('accepts the link shape and its own shape', () => {
		expect(isLocalOptHash({ code: 'a := 1' })).toBe(true);
		expect(isLocalOptHash({ code: 'a := 1', live: ['a'] })).toBe(true);
		expect(isLocalOptHash({ code: 'a := 1', live: null, passes: ['dead'], step: 0 })).toBe(true);
		expect(isLocalOptHash({ code: 1 })).toBe(false);
		expect(isLocalOptHash({ code: 'a', passes: ['fast'] })).toBe(false);
		expect(isLocalOptHash({ code: 'a', view: 'graph' })).toBe(false);
		const s = stateFromHash({ code: 'a := 1' });
		expect(s).toMatchObject({ code: 'a := 1', live: null, passes: [], view: 'passes', step: null });
	});

	it('reads names typed in a field', () => {
		expect(readNames(' a, b  c,a ')).toEqual(['a', 'b', 'c']);
		expect(badNames(['a', '1x', 'b’'])).toEqual(['1x']);
	});
});
