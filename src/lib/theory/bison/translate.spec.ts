import { describe, expect, it } from 'vitest';
import { formatValue } from './interpret';
import { buildParser } from './parser';
import { defaultClasses, scanInput } from './scan';
import {
	CALCULATOR,
	DANGLING_ELSE,
	REDUCE_REDUCE,
	SHIFT_REDUCE,
	run,
	spec,
	valueOf
} from './test-helpers';
import {
	TRACE_CELL_BUDGET,
	outputAt,
	paramsAt,
	readSymbolTable,
	resultText,
	symbolsAt,
	translate,
	type Translation
} from './translate';
import { treeText, valueTree } from './tree';
import type { Value } from './types';

const int = (value: number): Value => ({ kind: 'int', value });
const XY: [string, Value][] = [
	['x', int(3)],
	['y', int(5)]
];

/** The stack of a step as the page writes it: `$ exp=4 '+' term=6`. */
const stackText = (t: Translation, i: number) =>
	t.steps[i].stack
		.map((c) =>
			c.symbol === null
				? '$'
				: `${c.symbol}${c.value.kind === 'unset' ? '' : `=${formatValue(c.value)}`}`
		)
		.join(' ');

const tree = (t: Translation) => treeText(valueTree(t.value!)!.tree);

describe('translate: Calculator.yy (slides 10–11)', () => {
	it('computes the value of the input', () => {
		expect(valueOf(run(CALCULATOR, 'x + 2 * (y - 1)', { symbols: XY }).translation)).toBe('11');
		expect(valueOf(run(CALCULATOR, '2 + 3 * 4').translation)).toBe('14');
		expect(valueOf(run(CALCULATOR, '(2 + 3) * 4').translation)).toBe('20');
		expect(valueOf(run(CALCULATOR, '7 - 2 - 1').translation)).toBe('4');
		expect(valueOf(run(CALCULATOR, '7 / 2').translation)).toBe('3');
	});

	it('shifts each token with its yylval and reduces with the rule, running its action', () => {
		const t = run(CALCULATOR, '4 + x', { symbols: XY }).translation;
		expect(t.outcome).toBe('accept');
		expect(t.steps.map((s) => s.text.replace(/\d+\)?$/, 'n'))).toEqual([
			'NUM: shift, and go to state n',
			'reduce using rule 7 (factor: NUM), and go to state n',
			'reduce using rule 6 (term: factor), and go to state n',
			'reduce using rule 3 (exp: term), and go to state n',
			"'+': shift, and go to state n",
			'ID: shift, and go to state n',
			'reduce using rule 8 (factor: ID), and go to state n',
			'reduce using rule 6 (term: factor), and go to state n',
			"reduce using rule 1 (exp: exp '+' term), and go to state n",
			'accept'
		]);
		expect(stackText(t, 1)).toBe('$ NUM=4');
		expect(stackText(t, 8)).toBe("$ exp=4 '+' term=3");
		expect(stackText(t, 9)).toBe('$ exp=7');
	});

	it('marks the default action $$ = $1 and the action that ran', () => {
		const t = run(CALCULATOR, '4 + x', { symbols: XY }).translation;
		expect(t.steps.map((s) => s.source)).toEqual([
			null,
			'default',
			'default',
			'default',
			null,
			null,
			'action',
			'default',
			'action',
			null
		]);
		expect(t.steps.map(resultText).filter(Boolean)).toEqual([
			'$$ = 4',
			'$$ = 4',
			'$$ = 4',
			'$$ = 3',
			'$$ = 3',
			'$$ = 7'
		]);
	});

	it('gives the cells $1 … $n are for a reduction', () => {
		const t = run(CALCULATOR, '4 + x', { symbols: XY }).translation;
		const step = t.steps[8];
		expect(step.refs.map((r) => `$${r.n}=${step.stack[r.cell].symbol}`)).toEqual([
			'$1=exp',
			"$2='+'",
			'$3=term'
		]);
		expect(step.lookup.token).toBe('$end');
	});

	it('records the lookup of symTable.lookup ($1)', () => {
		const t = run(CALCULATOR, 'x', { symbols: XY }).translation;
		const lookup = t.steps.find((s) => s.rule === 7)!;
		expect(lookup.effects).toMatchObject([{ kind: 'lookup', name: 'x', value: int(3) }]);
		const missing = run(CALCULATOR, 'z + 1').translation;
		expect(valueOf(missing)).toBe('symTable.lookup ("z") + 1');
		expect(missing.steps.find((s) => s.rule === 7)!.diagnostics.map((d) => d.severity)).toEqual([
			'info'
		]);
	});

	it('reports an error in an action on its step, and goes on', () => {
		const t = run(CALCULATOR, '1 / 0 + 2').translation;
		expect(t.outcome).toBe('accept');
		expect(valueOf(t)).toBe('3');
		const failed = t.steps.find((s) => s.failed)!;
		expect(failed.rule).toBe(4);
		expect(t.diagnostics.map((d) => d.message)).toEqual([
			`Step ${t.steps.indexOf(failed) + 1}, rule 5: Division by zero: 1 / 0.`
		]);
	});

	it('stops at a syntax error, as yyparse does', () => {
		const t = run(CALCULATOR, '2 +').translation;
		expect(t.outcome).toBe('error');
		expect(t.value).toBeNull();
		expect(t.steps[t.steps.length - 1].text).toMatch(
			/^syntax error: action\[\d+, \$end\] is blank$/
		);
	});

	it('gives the parse tree of an accepted input', () => {
		const t = run(CALCULATOR, '2', {}).translation;
		expect(t.tree).toMatchObject({ symbol: 'exp', children: [{ symbol: 'term' }] });
	});

	it('stops at the step limit', () => {
		const t = run(CALCULATOR, '1 + 2 + 3', { maxSteps: 4 }).translation;
		expect(t.outcome).toBe('limit');
		expect(t.steps[t.steps.length - 1].kind).toBe('limit');
		expect(TRACE_CELL_BUDGET).toBeGreaterThan(0);
	});
});

describe('translate: actions in the middle of a rule (slide 9)', () => {
	const MID = `%token NUM
%%
A : B { $$ = $1 + 1; } C { printf ("%d %d %d\\n", $1, $2, $3); $$ = $3; } ;
B : NUM ;
C : NUM ;`;

	it("runs the mid-rule action when its empty rule is reduced; C's value is $3", () => {
		const t = run(MID, '5 7').translation;
		expect(valueOf(t)).toBe('7');
		expect(t.output.map((o) => o.text).join('')).toBe('5 6 7\n');
		const mid = t.steps.find((s) => s.rule === 0)!;
		expect(mid.text).toMatch(/^reduce using rule 1 \(@1: %empty\)/);
		expect(mid.refs.map((r) => `$${r.n}=${mid.stack[r.cell].symbol}`)).toEqual(['$1=B']);
		expect(resultText(mid)).toBe('$$ = 6');
	});

	it('shows the output up to a step', () => {
		const t = run(MID, '5 7').translation;
		const printed = t.output[0].step;
		expect(outputAt(t, printed - 1)).toEqual([]);
		expect(outputAt(t, printed).map((o) => o.text)).toEqual(['5 6 7\n']);
	});
});

describe('translate: empty rules and actions not run', () => {
	it('gives no value to an empty rule without an action', () => {
		const t = run("%%\nlist : %empty | list 'x' ;", 'x').translation;
		expect(t.steps[0].source).toBe('empty');
		expect(resultText(t.steps[0])).toBe('$$ = —');
	});

	it('keeps $$ = $1 for an action it does not run, with a note', () => {
		const t = run('%token NUM\n%%\ne : NUM { if ($1) $$ = 2; } ;', '5').translation;
		const step = t.steps.find((s) => s.kind === 'reduce')!;
		expect(step.source).toBe('unread');
		expect(valueOf(t)).toBe('5');
		expect(step.diagnostics[0].message).toBe(
			'The action is not run: the interpreter does not read if. $$ keeps the value bison gives it before the action: $1.'
		);
	});
});

describe('translate: the conflict examples (slides 12–14)', () => {
	it('parses X+X+X as X+(X+X) when bison shifts (slide 12)', () => {
		expect(tree(run(SHIFT_REDUCE, 'X+X+X').translation)).toBe('Plus(X, Plus(X, X))');
	});

	it("parses X+X+X as (X+X)+X with %left '+' (slide 12)", () => {
		expect(tree(run(`%left '+'\n${SHIFT_REDUCE}`, 'X+X+X').translation)).toBe(
			'Plus(Plus(X, X), X)'
		);
	});

	it('makes X an A, the earlier rule (slide 13)', () => {
		expect(valueOf(run(REDUCE_REDUCE, 'X').translation)).toBe("'A'");
	});

	it('gives else to the inner if (slide 14)', () => {
		const t = run(DANGLING_ELSE, 'if (E1) if (E2) S1 else S2').translation;
		expect(tree(t)).toBe('If(E1, If(E2, S1, S2))');
		// The stack of slide 14 when else is the lookahead: $ … if (E1) if (E2) S1.
		const atElse = t.steps.find((s) => s.lookup.token === 'ELSE' && s.kind === 'shift')!;
		expect(atElse.stack.map((c) => c.symbol ?? '$').join(' ')).toBe(
			"$ IF '(' E ')' IF '(' E ')' S"
		);
	});
});

describe('translate: %parse-param and the symbol table (slide 7)', () => {
	const PROG = `%parse-param { TreePtr& syntaxTree }
%token ID NUM
%%
prog : stmts { syntaxTree = $1; } ;
stmts : %empty { $$ = new Stmts (); }
      | stmts ID '=' NUM ';' { insert ($2, $4); $$ = new Stmts ($1, new Assign ($2, $4)); }
      ;`;

	it('sets the %parse-param variable', () => {
		const t = run(PROG, 'a = 1; b = 2;').translation;
		expect(t.params.map(([n, v]) => `${n} = ${formatValue(v)}`)).toEqual(['syntaxTree = Stmts #5']);
		expect(paramsAt(t, 0).map(([n, v]) => `${n} = ${formatValue(v)}`)).toEqual(['syntaxTree = —']);
		expect(paramsAt(t, t.steps.length - 1)).toEqual(t.params);
	});

	it('changes the symbol table step by step', () => {
		const t = run(PROG, 'a = 1; b = 2;').translation;
		const first = t.steps.findIndex((s) => s.symbols !== null);
		expect(symbolsAt(t, first - 1, [])).toEqual([]);
		expect(symbolsAt(t, first, []).map(([n]) => n)).toEqual(['a']);
		expect(t.symbols.map(([n, v]) => `${n} = ${formatValue(v)}`)).toEqual(['a = 1', 'b = 2']);
	});
});

describe('translate: without a parser', () => {
	it('gives the parser diagnostics when the automaton is too big', () => {
		const s = spec(CALCULATOR);
		const parser = buildParser(s, { maxStates: 3 });
		const t = translate(parser, scanInput(s, defaultClasses(s), '1').tokens);
		expect(t.outcome).toBe('error');
		expect(t.steps).toEqual([]);
		expect(t.diagnostics).toHaveLength(1);
	});
});

describe('readSymbolTable', () => {
	it('reads name = value lines', () => {
		const { entries, diagnostics } = readSymbolTable(
			'x = 3\n\n// note\ny = 2.5;\nc = \'a\'\ns = "hi"'
		);
		expect(diagnostics).toEqual([]);
		expect(entries.map(([n, v]) => `${n} ${formatValue(v)}`)).toEqual([
			'x 3',
			'y 2.5',
			"c 'a'",
			's "hi"'
		]);
	});

	it('reports a line it does not read, and a name given twice', () => {
		const text = 'x 3\ny = abc\nz = 1\nz = 2';
		const { entries, diagnostics } = readSymbolTable(text);
		expect(entries.map(([n, v]) => `${n} ${formatValue(v)}`)).toEqual(['z 2']);
		expect(
			diagnostics.map(
				(d) => `${d.severity}: ${d.message} @ ${text.slice(d.span!.start, d.span!.end)}`
			)
		).toEqual([
			'error: Write each entry as name = value. @ x 3',
			'error: abc is not a number, a character or a string. @ y = abc',
			'warning: z is given again; the last value is kept. @ z = 2'
		]);
	});
});
