import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { formatCitation } from '$lib/lectures';
import { formatValue, ruleText, treeText } from '$lib/theory/bison';
import { tool } from '$lib/tools/catalog/sdt';
import { makeParser, readSpec, readSymbols, runTranslation, scanText, tokenClasses } from './model';
import { DEFAULT_PRESET_ID, presetFor, presetState, presets } from './presets';
import { DEFAULT_STATE } from './state';
import { resultTree } from './view';

const preset = (id: string) => presets.find((p) => p.id === id)!;

/** What the page computes for a preset. */
function load(id: string) {
	const state = presetState(preset(id));
	const read = readSpec(state.spec);
	if (!read.spec) throw new Error(JSON.stringify(read.diagnostics));
	const spec = read.spec;
	const parser = makeParser(spec);
	const scanner = scanText(spec, tokenClasses(spec, state), state.input);
	const table = readSymbols(state.symbols);
	const translation = runTranslation(parser, scanner, table)!;
	return { state, read, spec, parser, scanner, table, translation };
}

const tree = (id: string) => {
	const { spec, translation } = load(id);
	return treeText(resultTree(spec, translation)!.tree);
};

describe('every preset', () => {
	it.each(presets.map((p) => [p.id] as const))('%s runs to the end without errors', (id) => {
		const r = load(id);
		expect(r.read.diagnostics).toEqual([]);
		expect(r.parser.table).not.toBeNull();
		expect(r.scanner.scan.diagnostics).toEqual([]);
		expect(r.table.diagnostics).toEqual([]);
		expect(r.translation.outcome).toBe('accept');
		expect(r.translation.diagnostics).toEqual([]);
		for (const step of r.translation.steps) expect(step.failed).toBe(false);
	});

	it('has a unique id, a group, a description and a valid citation', () => {
		expect(new Set(presets.map((p) => p.id)).size).toBe(presets.length);
		for (const p of presets) {
			expect(p.group).toBeTruthy();
			expect(p.description!.length).toBeGreaterThan(40);
			expect(formatCitation(p.cite!)).toMatch(
				/^(Parsing with Bison|Bottom-up Parsing III) · slides? \d/
			);
		}
	});

	it('opens on the default state with the calculator', () => {
		expect(DEFAULT_PRESET_ID).toBe('calculator');
		expect(presetState(preset('calculator'))).toEqual(DEFAULT_STATE);
		expect(presetFor(DEFAULT_STATE)?.id).toBe('calculator');
		expect(presetFor({ ...DEFAULT_STATE, input: '1' })).toBeNull();
		expect(presetFor({ ...DEFAULT_STATE, input: '  x +  2 * (y - 1) ' })?.id).toBe('calculator');
		// The view and the step are not part of what a preset is.
		expect(presetFor({ ...DEFAULT_STATE, view: 'rules', step: 2 })?.id).toBe('calculator');
		// The two presets on the grammar of slide 12 are told apart by the %left line.
		expect(presetFor(presetState(preset('shift-reduce-left')), 'shift-reduce')?.id).toBe(
			'shift-reduce-left'
		);
	});
});

describe('Parsing with Bison, slides 10–11: Calculator.yy', () => {
	it('computes x + 2 * (y - 1) = 11 with x = 3 and y = 5', () => {
		const { translation, spec } = load('calculator');
		expect(formatCitation(preset('calculator').cite!)).toBe('Parsing with Bison · slides 10–11');
		expect(formatValue(translation.value!)).toBe('11');
		expect(spec.rules.map(ruleText)).toEqual([
			"exp: exp '+' term",
			"exp: exp '-' term",
			'exp: term',
			"term: term '*' factor",
			"term: term '/' factor",
			'term: factor',
			'factor: NUM',
			'factor: ID',
			"factor: '(' exp ')'"
		]);
	});

	it('reads NUM with atoi and ID with strdup, as Calculator.l sets yylval', () => {
		const { scanner } = load('calculator');
		expect(
			scanner.rules
				.filter((r) => r.kind === 'number' || r.kind === 'identifier')
				.map((r) => r.action)
		).toEqual([
			'{ yylval.value = atoi (yytext); return NUM; }',
			'{ yylval.symbol = strdup (yytext); return ID; }'
		]);
	});
});

describe('Parsing with Bison, slides 3–9: a tree with %union and %parse-param', () => {
	it('sets syntaxTree to the tree of the compound statement', () => {
		const { translation } = load('tree');
		expect(translation.params.map(([n]) => n)).toEqual(['syntaxTree']);
		expect(tree('tree')).toBe(
			'TreeNode(StmtK, CmpdK, Decls(Decls(Decls, x), y), Stmts(Stmts(Stmts, Assign(x, Const(2))), Assign(y, Plus(Var(x), Const(3)))))'
		);
	});

	it('numbers its tokens from 258 (slide 3)', () => {
		const { spec } = load('tree');
		expect(
			spec.symbols
				.filter((s) => s.kind === 'token' && s.number! >= 258)
				.map((s) => `${s.name} ${s.number}`)
		).toEqual([
			'INT 258',
			'ID 259',
			'LBRACE 260',
			'RBRACE 261',
			'SEMI 262',
			'ASSIGN 263',
			'INT_TYPE 264'
		]);
	});
});

describe('Parsing with Bison, slide 9: an action in the middle of a rule', () => {
	it("makes the action rule @1, its value $2, and C's value $3", () => {
		const { spec, translation } = load('mid-rule');
		expect(spec.rules.map((r) => `${r.id + 1} ${ruleText(r)}`)).toEqual([
			'1 @1: %empty',
			'2 A: B @1 C',
			'3 B: NUM',
			'4 C: NUM'
		]);
		expect(translation.output.map((o) => o.text).join('')).toBe('$1 = 4, $2 = 40, $3 = 2\n');
		expect(formatValue(translation.value!)).toBe('42');
	});
});

describe('Parsing with Bison, slide 4: precedence declarations', () => {
	it('groups + and - to the left, ^ to the right, unary minus tightest', () => {
		expect(load('precedence').parser.summary).toEqual([]);
		expect(tree('precedence')).toBe('Minus(Plus(Power(Negate(2), Power(3, 2)), 4), 1)');
	});
});

describe('Parsing with Bison, slides 12–14: conflicts', () => {
	it("slide 12: bison shifts, X+(X+X); %left '+' makes it (X+X)+X", () => {
		expect(load('shift-reduce').parser.summary).toEqual([
			'warning: 1 shift/reduce conflict [-Wconflicts-sr]'
		]);
		expect(tree('shift-reduce')).toBe('Plus(X, Plus(X, X))');
		expect(load('shift-reduce-left').parser.summary).toEqual([]);
		expect(tree('shift-reduce-left')).toBe('Plus(Plus(X, X), X)');
	});

	it('slide 13: X is an A, the rule written first', () => {
		const { parser, translation } = load('reduce-reduce');
		expect(parser.summary).toEqual(['warning: 1 reduce/reduce conflict [-Wconflicts-rr]']);
		expect(formatValue(translation.value!)).toBe("'A'");
	});

	it('slide 14: else goes with the inner if', () => {
		expect(load('dangling-else').parser.summary).toEqual([
			'warning: 1 shift/reduce conflict [-Wconflicts-sr]'
		]);
		expect(tree('dangling-else')).toBe('If(E1, If(E2, S1, S2))');
	});

	it('poses the questions of Bottom-up Parsing III on the dangling else', () => {
		const qs = preset('dangling-else').questions!;
		expect(qs.map((q) => formatCitation(q.cite))).toEqual([
			'Bottom-up Parsing III · slide 17',
			'Bottom-up Parsing III · slide 22'
		]);
		expect(qs[0].prompt).toContain('Which do we want?');
		expect(qs[0].answer).toContain('shift');
		expect(qs[1].prompt).toBe('Can eliminate conflict by ?');
		expect(qs[1].answer).toContain('higher precedence than then');
	});

	it('Bottom-up Parsing III, slides 18–21: * above +, both to the left', () => {
		expect(load('operators').parser.summary).toEqual([]);
		expect(tree('operators')).toBe('Plus(Plus(1, Times(2, 3)), 4)');
		expect(preset('operators').questions!.map((q) => formatCitation(q.cite))).toEqual([
			'Bottom-up Parsing III · slides 18–20',
			'Bottom-up Parsing III · slide 21'
		]);
	});
});

describe('catalog entry', () => {
	it('registers /sdt in the syntax stage', () => {
		expect(tool).toMatchObject({
			slug: 'sdt',
			title: 'Syntax-Directed Translation',
			stage: 'syntax',
			order: 90
		});
		expect(tool.cites.map(formatCitation)).toEqual(['Parsing with Bison · slides 2–14']);
	});
});

describe('copy', () => {
	// Pages say what a tool does; they never describe a teaching purpose (docs/ARCHITECTURE.md §1).
	const forbidden =
		/helps? you|\blearn|study aid|intuition|explor(e|ing)|discover|common mistake|misconception|understand/i;
	const here = fileURLToPath(new URL('.', import.meta.url));
	const route = fileURLToPath(new URL('../../../routes/sdt/', import.meta.url));
	const sources = [
		...readdirSync(here)
			.filter((f) => /\.(svelte|ts)$/.test(f) && !f.endsWith('.spec.ts'))
			.map((f) => here + f),
		...readdirSync(route)
			.filter((f) => !f.endsWith('.spec.ts'))
			.map((f) => route + f)
	];

	it('has no teaching-purpose phrasing and names no course', () => {
		expect(sources.length).toBeGreaterThan(10);
		for (const file of sources) {
			const text = readFileSync(file, 'utf8');
			expect(text, file).not.toMatch(forbidden);
			expect(text, file).not.toMatch(/\b(CMSC|CS) ?\d{3}\b/);
		}
		expect(`${tool.title} ${tool.summary}`).not.toMatch(forbidden);
		for (const p of presets) {
			expect(p.description).not.toMatch(forbidden);
			for (const q of p.questions ?? []) expect(`${q.prompt} ${q.answer}`).not.toMatch(forbidden);
		}
	});
});
