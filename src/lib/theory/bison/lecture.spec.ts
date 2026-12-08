import { describe, expect, it } from 'vitest';
import { parseGrammar, tokenizeInput } from '../grammar/parse';
import { lectureForm, lectureTokens } from './lecture';
import { CALCULATOR, DANGLING_ELSE, REDUCE_REDUCE, SHIFT_REDUCE, spec } from './test-helpers';

const MID = '%token NUM\n%%\nA : B { $$ = 1; } C { f (); } D ;\nB : NUM ;\nC : NUM ;\nD : %empty ;';
const STRINGS = '%token EQ "=="\n%token ID\n%%\ns : ID "==" ID | ID "!=" ID | ID "M1" ;';

describe('lectureForm', () => {
	it('writes Calculator.yy in the notation of the parsing tools', () => {
		const f = lectureForm(spec(CALCULATOR));
		expect(f.grammar).toBe(
			[
				'exp → exp + term | exp - term | term',
				'term → term * factor | term / factor | factor',
				'factor → NUM | ID | ( exp )'
			].join('\n')
		);
		expect(f.precedence).toBe('');
	});

	it('writes the precedence lines of the tokens the rules use', () => {
		const f = lectureForm(spec(`%left '+' UNUSED\n%right '^'\n${SHIFT_REDUCE}`));
		expect(f.grammar).toBe('E → X | E + E');
		expect(f.precedence).toBe("%left '+'");
	});

	it('puts the start symbol first', () => {
		const f = lectureForm(spec("%start s\n%%\nt : 'x' ;\ns : t t ;"));
		expect(f.grammar).toBe('s → t t\nt → x');
	});

	it('names mid-rule symbols M1, M2, … and writes empty rules with ε', () => {
		const f = lectureForm(spec(MID));
		expect(f.grammar).toBe(
			['A → B M1 C M2 D', 'M1 → ε', 'M2 → ε', 'B → NUM', 'C → NUM', 'D → ε'].join('\n')
		);
		expect(f.names.get('@1')).toBe('M1');
		expect(f.names.get('$@2')).toBe('M2');
	});

	it('renames a literal whose text another symbol has, with a prime', () => {
		const f = lectureForm(spec(STRINGS));
		expect(f.names.get('"M1"')).toBe('M1');
		expect(f.grammar).toBe('s → ID EQ ID | ID "!=" ID | ID M1');
		const mid = lectureForm(spec('%%\ns : "M1" { $$ = 1; } \'x\' ;'));
		expect([...mid.names].filter(([k]) => k.includes('M1') || k.includes('@'))).toEqual([
			['"M1"', 'M1'],
			['@1', 'M1’']
		]);
	});

	it('reads back as the same grammar', () => {
		for (const text of [CALCULATOR, SHIFT_REDUCE, REDUCE_REDUCE, DANGLING_ELSE, MID, STRINGS]) {
			const s = spec(text);
			const f = lectureForm(s);
			const { grammar, diagnostics } = parseGrammar(f.grammar);
			expect(diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
			const name = (x: string) => f.names.get(x) ?? x;
			const ours = s.grammar.productions.map((p) => [name(p.lhs), p.rhs.map(name)]);
			const theirs = grammar!.productions.map((p) => [p.lhs, p.rhs]);
			expect(new Set(theirs.map((x) => JSON.stringify(x)))).toEqual(
				new Set(ours.map((x) => JSON.stringify(x)))
			);
			expect(grammar!.start).toBe(name(s.start));
			expect(new Set(grammar!.terminals)).toEqual(
				new Set(
					s.grammar.terminals
						.filter((t) => s.grammar.productions.some((p) => p.rhs.includes(t)))
						.map(name)
				)
			);
		}
	});
});

describe('lectureTokens', () => {
	it('writes the tokens of an input as a token string of the lecture grammar', () => {
		const s = spec(CALCULATOR);
		const f = lectureForm(s);
		const text = lectureTokens(f, ['ID', "'+'", 'NUM', "'*'", "'('", 'NUM', "')'"]);
		expect(text).toBe('ID + NUM * ( NUM )');
		const g = parseGrammar(f.grammar).grammar!;
		expect(tokenizeInput(text, g.terminals).tokens).toEqual([
			'ID',
			'+',
			'NUM',
			'*',
			'(',
			'NUM',
			')'
		]);
		expect(lectureTokens(f, [])).toBe('');
	});
});
