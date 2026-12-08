import { describe, expect, it } from 'vitest';
import { formatCitation } from '$lib/lectures';
import { tool } from '$lib/tools/catalog/activation-records';
import { layoutData, parseData } from '$lib/theory/activation/alignment';
import { analyzeProgram } from '$lib/theory/activation/analyze';
import { stackAt } from '$lib/theory/activation/steps';
import {
	DEFAULT_PRESET_ID,
	alignmentPreset,
	isProgramPreset,
	presetState,
	presets,
	programPreset
} from './presets';
import { DEFAULT_STATE } from './state';

const preset = (id: string) => presets.find((p) => p.id === id)!;
const BANNED =
	/helps? you|\blearn|intuition|explor(e|ing)|discover|common mistake|misconception|understand/i;

describe('every preset', () => {
	it('has a unique id and cites Run-time Environments', () => {
		expect(new Set(presets.map((p) => p.id)).size).toBe(presets.length);
		expect(presets.some((p) => p.id === DEFAULT_PRESET_ID)).toBe(true);
		for (const p of presets) {
			expect(p.cite).toBeDefined();
			expect(formatCitation(p.cite!)).toMatch(/^Run-time Environments · slides? \d/);
			for (const q of p.questions ?? [])
				expect(formatCitation(q.cite)).toMatch(/^Run-time Environments · slide \d/);
		}
	});

	it.each(presets.filter(isProgramPreset).map((p) => [p.id] as const))(
		'%s runs to the end without diagnostics, at a step it has',
		(id) => {
			const state = presetState(preset(id));
			const a = analyzeProgram(state.source);
			expect(a.diagnostics).toEqual([]);
			expect(a.run!.outcome).toBe('returned');
			if (state.step !== null) expect(state.step).toBeLessThan(a.run!.events.length);
		}
	);

	it.each(presets.filter((p) => !isProgramPreset(p)).map((p) => [p.id] as const))(
		'%s reads its data without diagnostics',
		(id) => {
			const state = presetState(preset(id));
			expect(state.tab).toBe('alignment');
			expect(parseData(state.data).diagnostics).toEqual([]);
		}
	);

	it('states what it shows, with no word on the site’s purpose', () => {
		const copy = [
			tool.title,
			tool.summary,
			...presets.flatMap((p) => [
				p.label,
				p.description ?? '',
				...(p.questions ?? []).flatMap((q) => [q.prompt, q.answer])
			])
		];
		for (const text of copy) {
			expect(text).not.toMatch(BANNED);
			expect(text).not.toMatch(/\b(CMSC|CS) ?\d/);
		}
	});
});

describe('presetState', () => {
	it('opens the default preset on the default state', () => {
		expect(presetState(preset(DEFAULT_PRESET_ID))).toEqual(DEFAULT_STATE);
	});

	it('keeps the calculator’s data when it loads a program, and the program when it loads data', () => {
		const current = { ...DEFAULT_STATE, data: 'x : 2', word: 8 as const };
		const p = presetState(preset('fibonacci'), current);
		expect(p).toMatchObject({ data: 'x : 2', word: 8, step: null, args: true, layout: 38 });
		const d = presetState(preset('hello'), p);
		expect(d).toMatchObject({ source: p.source, tab: 'alignment', data: '"Hello"', word: 4 });
	});

	it('finds the preset the state shows, the one loaded first', () => {
		const state = presetState(preset('slide-29'));
		expect(programPreset(state, 'slide-29')?.id).toBe('slide-29');
		// The same program: the first preset with it.
		expect(programPreset(state)?.id).toBe('example-2');
		expect(programPreset({ source: `  ${state.source.replace(/\n/g, '\n\n')}  ` })?.id).toBe(
			'example-2'
		);
		expect(programPreset({ source: 'main() : Int { 1 };' })).toBeNull();
		expect(alignmentPreset(presetState(preset('word-8')))?.id).toBe('word-8');
		expect(alignmentPreset({ data: '"Hello"', word: 8 })).toBeNull();
	});
});

describe('the slides the presets show', () => {
	it('slide 29: the second f’s AR is popped with the result 1', () => {
		const state = presetState(preset('slide-29'));
		const a = analyzeProgram(state.source);
		const ars = stackAt(a.run!, a.sites, state.step!);
		expect(ars.map((ar) => ar.label)).toEqual(['Main', 'f(3)', 'f(2)']);
		expect(ars[2]).toMatchObject({ popped: true });
		expect(ars[2].fields[0]).toMatchObject({ kind: 'result', text: '1' });
	});

	it('slides 40–41: data on 4-byte and 8-byte words', () => {
		const hello = presetState(preset('hello'));
		const h = layoutData(parseData(hello.data).data, hello.word);
		expect(h.items.map((i) => [i.offset, i.size, i.padding])).toEqual([[0, 5, 3]]);
		const wide = presetState(preset('word-8'));
		const w = layoutData(parseData(wide.data).data, wide.word);
		expect(w.items.map((i) => [i.offset, i.size, i.padding])).toEqual([
			[0, 5, 3],
			[8, 4, 4],
			[16, 1, 7],
			[24, 8, 0],
			[32, 3, 5]
		]);
		expect([w.total, w.words, w.dataBytes, w.paddingBytes]).toEqual([40, 5, 21, 19]);
	});
});
