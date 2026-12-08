import { describe, expect, it } from 'vitest';
import { formatValue } from './interpret';
import { classCandidates, defaultClasses, MAX_INPUT_TOKENS, scanInput, scannerRules } from './scan';
import { CALCULATOR, DANGLING_ELSE, spec } from './test-helpers';

const tokens = (text: string, input: string) => {
	const s = spec(text);
	const scan = scanInput(s, defaultClasses(s), input);
	return {
		tokens: scan.tokens.map(
			(t) => `${t.name}${t.value.kind === 'unset' ? '' : `=${formatValue(t.value)}`}`
		),
		messages: scan.diagnostics.map(
			(d) => `${d.message} @ ${input.slice(d.span!.start, d.span!.end)}`
		)
	};
};

describe('defaultClasses', () => {
	it('takes NUM for numbers and ID for identifiers (slides 10–11)', () => {
		expect(defaultClasses(spec(CALCULATOR))).toEqual({ number: 'NUM', identifier: 'ID' });
	});

	it('reads the type of the token value when the name does not say', () => {
		const s = spec(`%union { int iVal; char* name; }
%token<iVal> LIT
%token<name> WORD
%%
x : LIT | WORD ;`);
		expect(defaultClasses(s)).toEqual({ number: 'LIT', identifier: 'WORD' });
	});

	it('takes no token when none fits', () => {
		expect(defaultClasses(spec("%token IF ELSE\n%%\ns : IF s ELSE s | 'x' ;"))).toEqual({
			number: null,
			identifier: null
		});
		expect(defaultClasses(spec(DANGLING_ELSE))).toEqual({ number: null, identifier: 'ID' });
	});

	it('lists the named tokens the page may choose from', () => {
		expect(classCandidates(spec(CALCULATOR))).toEqual(['NUM', 'ID']);
		expect(classCandidates(spec(DANGLING_ELSE))).toEqual(['IF', 'ELSE', 'ID']);
	});
});

describe('scannerRules', () => {
	it('writes the rules as Calculator.l writes them (slide 11)', () => {
		const s = spec(CALCULATOR);
		expect(scannerRules(s, defaultClasses(s)).map((r) => `${r.pattern} ${r.action}`)).toEqual([
			`"+" { return '+'; }`,
			`"-" { return '-'; }`,
			`"*" { return '*'; }`,
			`"/" { return '/'; }`,
			`"(" { return '('; }`,
			`")" { return ')'; }`,
			'[0-9]+ { yylval.value = atoi (yytext); return NUM; }',
			'[A-Za-z_][A-Za-z0-9_]* { yylval.symbol = strdup (yytext); return ID; }',
			'[ \\t\\r\\n\\f\\v] { }'
		]);
	});

	it('matches a keyword token by its name in lower case', () => {
		const s = spec(DANGLING_ELSE);
		expect(scannerRules(s, defaultClasses(s)).map((r) => `${r.pattern} ${r.action}`)).toEqual([
			'"if" { return IF; }',
			'"else" { return ELSE; }',
			`"(" { return '('; }`,
			`")" { return ')'; }`,
			'[A-Za-z_][A-Za-z0-9_]* { yylval = strdup (yytext); return ID; }',
			'[ \\t\\r\\n\\f\\v] { }'
		]);
	});

	it('reads doubles for a token whose value is a double', () => {
		const s = spec(
			"%union { double real; }\n%token<real> NUM\n%type<real> e\n%%\ne : e '+' NUM { $$ = $1 + $3; } | NUM ;"
		);
		const number = scannerRules(s, defaultClasses(s)).find((r) => r.kind === 'number')!;
		expect(`${number.pattern} ${number.action}`).toBe(
			'[0-9]+(\\.[0-9]+)? { yylval.real = atof (yytext); return NUM; }'
		);
		expect(
			scanInput(s, defaultClasses(s), '2.5+3').tokens.map((t) => formatValue(t.value))
		).toEqual(['2.5', '—', '3.0']);
	});

	it('keeps a white-space character the grammar uses as a token', () => {
		const s = spec("%token NUM\n%%\nlines : %empty | lines NUM '\\n' ;");
		const rules = scannerRules(s, defaultClasses(s));
		expect(rules.map((r) => r.pattern)).toEqual(['\\n', '[0-9]+', '[ \\t\\r\\f\\v]']);
		expect(scanInput(s, defaultClasses(s), '1\n2\n').tokens.map((t) => t.name)).toEqual([
			'NUM',
			"'\\n'",
			'NUM',
			"'\\n'"
		]);
	});
});

describe('scanInput', () => {
	it('scans the input of Calculator.yy, setting yylval', () => {
		expect(tokens(CALCULATOR, 'x + 2 * (y - 10)')).toEqual({
			tokens: ['ID="x"', "'+'", 'NUM=2', "'*'", "'('", 'ID="y"', "'-'", 'NUM=10', "')'"],
			messages: []
		});
	});

	it('takes the longest match, a keyword winning a tie with an identifier', () => {
		expect(tokens(DANGLING_ELSE, 'if (E1) if (E2) S1 else S2').tokens).toEqual([
			'IF',
			"'('",
			'ID="E1"',
			"')'",
			'IF',
			"'('",
			'ID="E2"',
			"')'",
			'ID="S1"',
			'ELSE',
			'ID="S2"'
		]);
		expect(tokens(DANGLING_ELSE, 'iffy elsewhere').tokens).toEqual(['ID="iffy"', 'ID="elsewhere"']);
	});

	it('matches string literals and aliases', () => {
		const s = spec('%token EQ "==" ASSIGN "="\n%token ID\n%%\ns : ID EQ ID | ID ASSIGN ID ;');
		expect(scanInput(s, defaultClasses(s), 'a==b a=b').tokens.map((t) => t.name)).toEqual([
			'ID',
			'EQ',
			'ID',
			'ID',
			'ASSIGN',
			'ID'
		]);
	});

	it('reports characters that start no token, a run of them at once', () => {
		expect(tokens(CALCULATOR, '1 + $$ 2 # 3').messages).toEqual([
			'No token starts with "$" (nor with the 1 characters after it): the grammar has no token for it. @ $$',
			'No token starts with "#": the grammar has no token for it. @ #'
		]);
	});

	it('scans nothing without a class for numbers', () => {
		const s = spec(CALCULATOR);
		const scan = scanInput(s, { number: null, identifier: 'ID' }, 'x+1');
		expect(scan.tokens.map((t) => t.name)).toEqual(['ID', "'+'"]);
		expect(scan.diagnostics).toHaveLength(1);
	});

	it(`stops after ${MAX_INPUT_TOKENS} tokens`, () => {
		const s = spec(CALCULATOR);
		const scan = scanInput(s, defaultClasses(s), '1+'.repeat(MAX_INPUT_TOKENS));
		expect(scan.tokens).toHaveLength(MAX_INPUT_TOKENS);
		expect(scan.diagnostics.map((d) => d.message)).toEqual([
			`The input has more than ${MAX_INPUT_TOKENS} tokens; the rest is not scanned.`
		]);
	});
});
