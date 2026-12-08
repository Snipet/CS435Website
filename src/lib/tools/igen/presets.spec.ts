import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { formatCitation } from '$lib/lectures';
import { parseSource } from '$lib/theory/igen';
import { tool } from '$lib/tools/catalog/igen';
import { generatedTac } from './output';
import {
	DEFAULT_PRESET_ID,
	SUM_PROGRAM,
	WHILE_SOURCE,
	presetById,
	presetFor,
	presetState,
	presets
} from './presets';
import { DEFAULT_STATE, type IgenState } from './state';

const preset = (id: string) => presetById(id)!;

describe('catalog entry', () => {
	it('registers /igen in the intermediate stage, citing Code Generation', () => {
		expect(tool).toMatchObject({
			slug: 'igen',
			title: 'Intermediate Code Generation',
			stage: 'intermediate',
			order: 10
		});
		expect(tool.cites.map(formatCitation)).toEqual(['Code Generation · slides 10–22']);
		expect(tool.keywords).toContain('three-address code');
	});
});

describe('every preset', () => {
	it('has a unique id and cites Code Generation', () => {
		expect(new Set(presets.map((p) => p.id)).size).toBe(presets.length);
		expect(presetById(DEFAULT_PRESET_ID)).not.toBeNull();
		for (const p of presets) {
			expect(p.cite, p.id).toBeDefined();
			expect(formatCitation(p.cite!)).toMatch(/^Code Generation · slides? \d/);
			for (const q of p.questions ?? []) {
				expect(formatCitation(q.cite)).toMatch(/^Code Generation · slides? \d/);
				expect(q.prompt).toMatch(/\?$/);
				expect(q.answer.length).toBeGreaterThan(20);
			}
		}
	});

	it('cites the slides the brief names', () => {
		const cites = Object.fromEntries(presets.map((p) => [p.id, formatCitation(p.cite!)]));
		expect(cites).toEqual({
			'slide-13': 'Code Generation · slides 12–13',
			'slides-14-15': 'Code Generation · slides 14–15',
			'slides-16-17': 'Code Generation · slides 16–17',
			'slide-18': 'Code Generation · slide 18',
			'slide-19': 'Code Generation · slide 19',
			'slide-20': 'Code Generation · slide 20',
			'slide-21': 'Code Generation · slide 21',
			sum: 'Code Generation · slide 22'
		});
	});

	it.each(presets.map((p) => [p.id] as const))('%s parses without diagnostics', (id) => {
		const { program, diagnostics } = parseSource(preset(id).value.source);
		expect(diagnostics).toEqual([]);
		expect(program).not.toBeNull();
	});

	it('asks the question of slide 14', () => {
		expect(preset('slides-14-15').questions?.[0]).toMatchObject({
			prompt: 'Why is a single function igen insufficient for assignments like x := x + 1?',
			cite: { deck: '19', slide: 14 }
		});
	});
});

describe('presetState and presetFor', () => {
	it('opens the default preset on the default state', () => {
		expect(presetState(preset(DEFAULT_PRESET_ID))).toEqual(DEFAULT_STATE);
		expect(presetFor(DEFAULT_STATE)?.id).toBe(DEFAULT_PRESET_ID);
	});

	it('keeps the options a preset does not set, and sets the ones it does', () => {
		const current = { mode: 'direct', size: 8, loop: 'inverted' } as const;
		expect(presetState(preset('slide-21'), current)).toEqual({
			source: 'f(x + 1, y)',
			...current,
			step: null
		});
		expect(presetState(preset('slide-19'), current)).toMatchObject({
			source: WHILE_SOURCE,
			mode: 'direct',
			loop: 'top-test'
		});
	});

	it('tells the two while presets apart by the form of while', () => {
		const top = { ...DEFAULT_STATE, source: WHILE_SOURCE, loop: 'top-test' } as const;
		expect(presetFor(top)?.id).toBe('slide-19');
		expect(presetFor({ ...top, loop: 'inverted' })?.id).toBe('slide-20');
	});

	it('finds a preset whatever the spacing or the mode, and none once the program changes', () => {
		expect(presetFor({ ...DEFAULT_STATE, source: '  x +   y * z\n' })?.id).toBe('slide-13');
		expect(presetFor({ ...DEFAULT_STATE, mode: 'direct', size: 2 })?.id).toBe('slide-13');
		expect(presetFor({ ...DEFAULT_STATE, source: 'x + y' })).toBeNull();
		expect(presetFor({ ...DEFAULT_STATE, source: SUM_PROGRAM }, 'sum')?.id).toBe('sum');
	});
});

describe('the code of the presets', () => {
	const code = (id: string, options: Partial<Pick<IgenState, 'mode' | 'size' | 'loop'>> = {}) =>
		generatedTac({ ...presetState(preset(id)), ...options });

	it('slide 13, operands in place: t1 := y * z, t2 := x + t1', () => {
		expect(code('slide-13', { mode: 'direct' })).toBe('t1 := y * z\nt2 := x + t1');
	});

	it('slides 14–15, operands in place: x := x + 1', () => {
		expect(code('slides-14-15', { mode: 'direct' })).toBe('x := x + 1');
	});

	it('slide 21: the arguments, the params, the call', () => {
		expect(code('slide-21')).toBe(
			[
				't4 := x',
				't5 := 1',
				't2 := t4 + t5',
				't3 := y',
				'param t2',
				'param t3',
				't1 := call f, 2'
			].join('\n')
		);
	});

	it('gives no code for a program with errors', () => {
		expect(generatedTac({ source: 'x +' })).toBeNull();
		expect(generatedTac({ source: '' })).toBeNull();
	});
});

describe('copy', () => {
	// Pages say what a tool does; they never describe a teaching purpose (docs/ARCHITECTURE.md §1).
	const forbidden =
		/helps? you|\blearn|intuition|explor(e|ing)|discover|common mistake|misconception|understand/i;
	const here = fileURLToPath(new URL('.', import.meta.url));
	const route = fileURLToPath(new URL('../../../routes/igen/', import.meta.url));
	const engine = fileURLToPath(new URL('../../theory/igen/', import.meta.url));
	const catalog = fileURLToPath(new URL('../catalog/igen.ts', import.meta.url));
	const files = (dir: string) =>
		readdirSync(dir)
			.filter((f) => /\.(svelte|ts)$/.test(f) && !f.endsWith('.spec.ts'))
			.map((f) => dir + f);
	const sources = [...files(here), ...files(route), ...files(engine), catalog];

	it('has no teaching-purpose phrasing, and names no course', () => {
		expect(sources.length).toBeGreaterThan(15);
		for (const file of sources) {
			const text = readFileSync(file, 'utf8');
			expect(text, file).not.toMatch(forbidden);
			expect(text, file).not.toMatch(/\b(CMSC|CS) ?\d/);
		}
	});
});
