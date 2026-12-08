import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { formatCitation } from '$lib/lectures';
import { tool } from '$lib/tools/catalog/symbol-table';
import { analyze } from '$lib/theory/scope/analyze';
import { runDynamic } from '$lib/theory/scope/dynamic';
import {
	DEFAULT_PRESET_ID,
	LARGER,
	PRESET_STEPS,
	TYPE_CHECKING,
	presetFor,
	presetState,
	presets
} from './presets';
import { DEFAULT_STATE } from './state';
import { scopingRows, stepTitle } from './view';

const preset = (id: string) => presets.find((p) => p.id === id)!;

/** What the page computes for a preset. */
function load(id: string) {
	const state = presetState(preset(id));
	return { state, a: analyze(state.source, { rules: state.rules }) };
}

const messages = (source: string, rules: 'c' | 'java' = 'c') =>
	analyze(source, { rules }).diagnostics.map((d) => `${d.severity}: ${d.message}`);

describe('every preset', () => {
	it('has a unique id and a label, in one of two groups', () => {
		const ids = presets.map((p) => p.id);
		expect(new Set(ids).size).toBe(ids.length);
		expect(ids).toContain(DEFAULT_PRESET_ID);
		for (const p of presets) expect(p.label.length).toBeGreaterThan(3);
		expect(new Set(presets.map((p) => p.group))).toEqual(
			new Set(['Semantic Analysis and Symbol Tables', 'Other programs'])
		);
	});

	it('cites the slides of the deck (the larger program is on no slide)', () => {
		for (const p of presets) {
			if (p.id === 'larger') {
				expect(p.cite).toBeUndefined();
				continue;
			}
			expect(formatCitation(p.cite!), p.id).toMatch(
				/^Semantic Analysis and Symbol Tables · slides? \d/
			);
		}
		expect(formatCitation(preset('list-of-tables').cite!)).toBe(
			'Semantic Analysis and Symbol Tables · slides 25–30'
		);
		for (const p of presets)
			for (const q of p.questions ?? []) {
				expect(q.prompt.length, p.id).toBeGreaterThan(5);
				expect(q.answer.length, p.id).toBeGreaterThan(5);
				expect(q.cite.deck).toBe('17');
			}
	});

	it.each(presets.map((p) => [p.id] as const))(
		'%s has no syntax errors and runs both phases',
		(id) => {
			const { a } = load(id);
			expect(a.parse.diagnostics).toEqual([]);
			expect(a.resolution!.steps.length).toBeGreaterThan(5);
			expect(a.types!.steps.length).toBeGreaterThan(0);
		}
	);

	it('opens on the steps the slides show', () => {
		const at = (id: string) => {
			const { state, a } = load(id);
			return stepTitle(a.resolution!.steps[state.step!], state.source, a.resolution!);
		};
		expect(at('list-of-tables')).toBe('Declare y: VarDecl, variable, at level 2');
		expect(at('table-of-lists')).toBe('Declare y: VarDecl, variable, at level 2');
		expect(at('scope-levels')).toBe('Declare k: VarDecl, variable, at level 2');
		expect(at('kinds-of-names')).toBe('Enter a block: level 3');
		expect(at('use-before-declared')).toBe('Use of x: VarExpr: undeclared');
		expect(PRESET_STEPS).toEqual({ slide33: 7, slide14: 7, slide10: 7, slide19: 9 });
	});

	it('loads the default preset as the page opens', () => {
		expect(presetState(preset(DEFAULT_PRESET_ID))).toEqual(DEFAULT_STATE);
		expect(presetFor(DEFAULT_STATE)?.id).toBe(DEFAULT_PRESET_ID);
	});
});

describe('presetFor', () => {
	it('keeps the loaded preset while the program is its program, white space aside', () => {
		const p = preset('dynamic-scoping');
		expect(presetFor({ source: p.value.source.replace(/\n/g, '\n\n  ') })?.id).toBe(p.id);
		expect(presetFor({ source: `${p.value.source} int y;` })).toBeNull();
		expect(presetFor({ source: LARGER }, 'larger')?.id).toBe('larger');
		expect(presetFor({ source: LARGER }, 'type-checking')?.id).toBe('larger');
	});
});

describe('what the presets show', () => {
	it('the scope levels of slide 14: k multiply declared under C-, the inner k refused under Java', () => {
		const { state } = load('scope-levels');
		expect(messages(state.source)).toEqual([
			'error: multiply declared variable k: k is already declared in this scope (level 1, on line 1).'
		]);
		expect(messages(state.source, 'java')).toEqual([
			'error: multiply declared variable k: k is already declared in this scope (level 1, on line 1).',
			'error: variable k is already defined in f (Java: an inner scope cannot define a variable of an outer scope).'
		]);
	});

	it('the kinds of names of slide 10: legal in Java, the field and the method clash under C-', () => {
		const { state, a } = load('kinds-of-names');
		expect(state.rules).toBe('java');
		expect(a.diagnostics).toEqual([]);
		expect(messages(state.source, 'c')).toEqual([
			'error: multiply declared method Test: Test is already declared in this scope (level 1, on line 2).'
		]);
	});

	it('the dynamic scoping of slides 16–17: 10 and hello', () => {
		const { state, a } = load('dynamic-scoping');
		const run = runDynamic(a.program!, a.resolution!, state.source);
		expect(run.output).toBe('10\nhello\n');
		const rows = scopingRows(a.resolution!, run, state.source).filter((r) => r.differs);
		expect(
			rows.map((r) => [r.name, r.static, r.dynamic.map((b) => `${b.type} in ${b.fn}`)])
		).toEqual([['x', null, ['int in f1', 'String in f2']]]);
	});

	it('the type checking program: four errors in C and C++, more in Java', () => {
		expect(messages(TYPE_CHECKING)).toEqual([
			'error: Argument 1 of show: int cannot convert to String (parameter label).',
			'error: total takes 2 arguments, but the call passes 1.',
			'error: big is not a function: its type is bool, and it cannot be called.',
			'error: Operand type mismatch: String + int: + takes two numbers.'
		]);
		expect(messages(TYPE_CHECKING, 'java')).toEqual([
			'error: undeclared function big.',
			'error: m is int: it cannot be initialized with double.',
			'error: Argument 1 of show: int cannot convert to String (parameter label).',
			'error: total takes 2 arguments, but the call passes 1.',
			'error: Type mismatch: a String cannot be assigned to n (int).',
			'error: The condition of if must be bool, not int.',
			'error: main returns int: it cannot return double.'
		]);
	});

	it('the larger program: no errors in C-, the scale of the run differs from the global one', () => {
		expect(messages(LARGER)).toEqual([]);
		expect(messages(LARGER, 'java')).toEqual([
			'error: variable scale is already defined in main (Java: an inner scope cannot define a variable of an outer scope).'
		]);
		const { state, a } = load('larger');
		const run = runDynamic(a.program!, a.resolution!, state.source);
		expect(run.output).toBe('best 6\nscaled 4\ncalls 5\n5! 120\n');
		const rows = scopingRows(a.resolution!, run, state.source).filter((r) => r.differs);
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({ name: 'scale', fn: 'scaled' });
		expect(rows[0].static?.decl.level).toBe(0);
		expect(rows[0].dynamic.map((b) => `${b.type} in ${b.fn}`)).toEqual([
			'int in main',
			'double in main'
		]);
	});
});

describe('the catalog entry', () => {
	it('places the tool among the semantic tools and cites the deck', () => {
		expect(tool).toMatchObject({ slug: 'symbol-table', title: 'Symbol Tables', stage: 'semantic' });
		for (const c of tool.cites ?? []) expect(c.deck).toBe('17');
	});
});

describe('copy', () => {
	// Pages say what a tool does; they never describe a teaching purpose (docs/ARCHITECTURE.md §1).
	const forbidden =
		/helps? you|\blearn|study aid|intuition|explor(e|ing)|discover|common mistake|misconception|understand/i;
	const here = fileURLToPath(new URL('.', import.meta.url));
	const route = fileURLToPath(new URL('../../../routes/symbol-table/', import.meta.url));
	const engine = fileURLToPath(new URL('../../theory/scope/', import.meta.url));
	const sources = [
		...[here, engine].flatMap((dir) =>
			readdirSync(dir)
				.filter((f) => /\.(svelte|ts)$/.test(f) && !f.endsWith('.spec.ts'))
				.map((f) => dir + f)
		),
		...readdirSync(route).map((f) => route + f),
		fileURLToPath(new URL('../catalog/symbol-table.ts', import.meta.url))
	];

	it('has no teaching-purpose phrasing', () => {
		expect(sources.length).toBeGreaterThan(15);
		for (const file of sources) expect(readFileSync(file, 'utf8'), file).not.toMatch(forbidden);
		for (const p of presets) expect(p.description).not.toMatch(forbidden);
	});

	it('names no person, university or course number', () => {
		for (const file of sources)
			expect(readFileSync(file, 'utf8'), file).not.toMatch(/\b(CMSC|CS) ?\d{3}\b|universit/i);
	});
});
