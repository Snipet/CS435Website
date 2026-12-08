import { describe, expect, it } from 'vitest';
import type { Effect } from '$lib/theory/bison';
import { makeParser, readSpec, readSymbols, runTranslation, scanText, tokenClasses } from './model';
import { presetState, presets } from './presets';
import {
	actionText,
	assignText,
	cellSymbol,
	cellValue,
	effectText,
	focusSpans,
	inputCells,
	outcomeText,
	outputText,
	resultTree,
	ruleRows,
	stepText,
	symbolRows
} from './view';

function load(id: string, change: { input?: string; symbols?: string } = {}) {
	const state = { ...presetState(presets.find((p) => p.id === id)!), ...change };
	const spec = readSpec(state.spec).spec!;
	const parser = makeParser(spec);
	const scanner = scanText(spec, tokenClasses(spec, state), state.input);
	const translation = runTranslation(parser, scanner, readSymbols(state.symbols))!;
	return { state, spec, parser, translation };
}

describe('stepText', () => {
	const { spec, translation } = load('calculator');
	const texts = translation.steps.map((s) => stepText(spec, translation, s));

	it('says what each step does', () => {
		expect(texts[0]).toBe('Shift ID, with yylval = "x": action[0, ID] = shift 2.');
		expect(texts[1]).toBe(
			'Reduce by rule 8, factor: ID. The action gives $$ = 3. factor is pushed with it; goto state 6.'
		);
		expect(texts[2]).toBe(
			'Reduce by rule 6, term: factor. No action: $$ = 3, bison’s default $$ = $1. term is pushed with it; goto state 5.'
		);
		expect(texts[texts.length - 1]).toBe('Accept: the input is an exp, and its value is 11.');
	});

	it('names the rule a mid-rule action is in', () => {
		const mid = load('mid-rule');
		const step = mid.translation.steps.find((s) => s.rule === 0)!;
		expect(stepText(mid.spec, mid.translation, step)).toBe(
			'Reduce by rule 1, @1: %empty, the action in the middle of rule 2 (its $2). The action gives $$ = 40. @1 is pushed with it; goto state 4.'
		);
	});

	it('says where a syntax error is', () => {
		const bad = load('calculator', { input: 'x +' });
		const last = bad.translation.steps[bad.translation.steps.length - 1];
		expect(stepText(bad.spec, bad.translation, last)).toMatch(
			/^Syntax error: action\[\d+, \$end\] is blank\. yyparse calls yyerror \("syntax error"\) and returns 1\.$/
		);
		expect(actionText(last)).toBe('error');
		expect(outcomeText(bad.spec, bad.parser, bad.translation)).toBe(
			'Rejected: syntax error (2 tokens, 32 LR(1) states).'
		);
	});
});

describe('cells and actions', () => {
	const { spec, parser, translation } = load('calculator');

	it('writes the stack with $ at the bottom and the values beside', () => {
		const step = translation.steps[translation.steps.length - 2];
		expect(step.stack.map((c) => [cellSymbol(c), cellValue(c.value)])).toEqual([
			['$', ''],
			['exp', '3'],
			["'+'", ''],
			['term', '8']
		]);
		expect(actionText(step)).toBe('reduce 1');
		expect(actionText(translation.steps[0])).toBe('shift 2');
	});

	it('writes the input left, $end last', () => {
		expect(
			inputCells(translation, translation.steps[0]).map(
				(c) => `${c.symbol}${c.value && `=${c.value}`}`
			)
		).toEqual(['ID="x"', "'+'", 'NUM=2', "'*'", "'('", 'ID="y"', "'-'", 'NUM=1', "')'", '$end']);
	});

	it('writes assignments, values and the outcome', () => {
		expect(assignText('$$', { kind: 'int', value: 7 })).toBe('$$ = 7');
		expect(assignText('$2', { kind: 'unset' })).toBe('$2 has no value');
		expect(outcomeText(spec, parser, translation)).toBe(
			'Accepted: exp = 11 (9 tokens, 32 LR(1) states).'
		);
	});
});

describe('effectText', () => {
	const span = { start: 0, end: 0, source: null };
	it('writes each effect', () => {
		const effects: Effect[] = [
			{ kind: 'output', stream: 'stdout', text: '5\n', span },
			{ kind: 'output', stream: 'stderr', text: 'bad', span },
			{ kind: 'lookup', name: 'x', value: { kind: 'int', value: 3 }, span },
			{ kind: 'lookup', name: 'z', value: null, span },
			{ kind: 'insert', name: 'x', value: { kind: 'int', value: 4 }, span },
			{ kind: 'call', text: 'f (2)', result: { kind: 'symbolic', text: 'f (2)', prec: 15 }, span },
			{
				kind: 'param',
				name: 'syntaxTree',
				value: { kind: 'node', id: 2, name: 'X', args: [] },
				span
			},
			{
				kind: 'node',
				value: {
					kind: 'node',
					id: 3,
					name: 'Plus',
					args: [{ kind: 'node', id: 1, name: 'X', args: [] }]
				},
				span
			}
		];
		expect(effects.map(effectText)).toEqual([
			'Writes "5\\n"',
			'Writes to stderr "bad"',
			'lookup ("x") gives 3',
			'lookup ("z"): z is not in the symbol table',
			'insert ("x", …): x = 4 in the symbol table',
			'Calls f (2): not run here, its value is the call written as code',
			'Sets syntaxTree = X #2',
			'new Plus (X #1) makes Plus #3'
		]);
	});
});

describe('focusSpans', () => {
	it('marks the rule reduced and its action in the grammar file', () => {
		const { state, spec, translation } = load('calculator');
		const step = translation.steps.find((s) => s.rule === 0)!;
		const spans = focusSpans(spec, step);
		expect(spans.map((s) => state.spec.slice(s.start, s.end))).toEqual([
			"exp '+' term     { $$ = $1 + $3; }",
			'{ $$ = $1 + $3; }'
		]);
		expect(focusSpans(spec, translation.steps[0])).toEqual([]);
		expect(focusSpans(null, step)).toEqual([]);
	});

	it('marks a mid-rule action by its braces', () => {
		const { state, spec, translation } = load('mid-rule');
		const [span] = focusSpans(
			spec,
			translation.steps.find((s) => s.rule === 0)!
		);
		expect(state.spec.slice(span.start, span.end)).toBe('{ $$ = $1 * 10; }');
	});
});

describe('rules and symbols', () => {
	it('lists rule 0 and the mid-rule rule as bison numbers them', () => {
		const { spec } = load('mid-rule');
		expect(
			ruleRows(spec).map((r) => [r.number, r.text, r.action !== null, r.note, r.midrule])
		).toEqual([
			[0, '$accept: A $end', false, 'Added by bison: reducing it accepts.', null],
			[1, '@1: %empty', true, null, 'The action in the middle of rule 2, its $2.'],
			[2, 'A: B @1 C', true, null, null],
			[3, 'B: NUM', false, '$$ = $1 (the default)', null],
			[4, 'C: NUM', false, '$$ = $1 (the default)', null]
		]);
	});

	it('lists the symbols with their numbers, types and aliases', () => {
		const { spec } = load('tree');
		const rows = symbolRows(spec);
		expect(rows.find((r) => r.name === 'ID')).toEqual({
			name: 'ID',
			kind: 'token',
			number: 259,
			type: '<name>',
			literal: null
		});
		expect(rows.find((r) => r.name === 'LBRACE')?.literal).toBe('"{"');
		expect(rows.find((r) => r.name === "'+'")).toMatchObject({ number: 43, literal: null });
		expect(rows.find((r) => r.name === 'cmpdStmt')).toMatchObject({
			kind: 'nonterminal',
			type: '<treePtr>'
		});
	});
});

describe('results', () => {
	it('draws the %parse-param tree, else the value of the start symbol', () => {
		const t = load('tree');
		expect(resultTree(t.spec, t.translation)?.name).toBe('syntaxTree');
		const d = load('dangling-else');
		expect(resultTree(d.spec, d.translation)?.name).toBe('$$ of S');
		const c = load('calculator');
		expect(resultTree(c.spec, c.translation)).toBeNull();
	});

	it('gathers the output up to a step', () => {
		const { translation } = load('mid-rule');
		const at = translation.output[0].step;
		expect(outputText(translation, at - 1)).toEqual([]);
		expect(outputText(translation, at)).toEqual([
			{ stream: 'stdout', text: '$1 = 4, $2 = 40, $3 = 2\n' }
		]);
	});
});
