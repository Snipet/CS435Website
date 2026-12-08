import { describe, expect, it } from 'vitest';
import { charLiteralName, readBison, ruleText, scanBison, stringLiteralName } from './reader';
import { CALCULATOR, DANGLING_ELSE, spec } from './test-helpers';

/** The messages of a file's diagnostics, with their severity and the text they point at. */
const problems = (text: string) =>
	readBison(text).diagnostics.map(
		(d) =>
			`${d.severity}: ${d.message}${d.span ? ` @ ${text.slice(d.span.start, d.span.end)}` : ''}`
	);

const rules = (text: string) => spec(text).rules.map((r) => `${r.id + 1} ${ruleText(r)}`);

describe('scanBison', () => {
	it('splits a file into its sections and tokens', () => {
		const { tokens, diagnostics } = scanBison(`%{ int x; %}
%token<value> NUM /* a number */
%%
exp : exp '+' NUM { $$ = $1 + $3; } | NUM ;
%%
int main () {}
`);
		expect(diagnostics).toEqual([]);
		expect(tokens.map((t) => t.kind)).toEqual([
			'prologue',
			'directive',
			'tag',
			'id',
			'comment',
			'separator',
			'id',
			'colon',
			'id',
			'char',
			'id',
			'code',
			'bar',
			'id',
			'semi',
			'separator',
			'epilogue'
		]);
	});

	it('reports what is not closed', () => {
		expect(scanBison('%{ x').diagnostics.map((d) => d.message)).toEqual([
			'%{ is not closed by %}.'
		]);
		expect(scanBison('%%\na : b { x ;').diagnostics.map((d) => d.message)).toEqual([
			'The { is not closed by a }.'
		]);
		expect(scanBison("%%\na : 'b ;").diagnostics.map((d) => d.message)).toEqual([
			'The character literal is not closed.'
		]);
		expect(scanBison('/* x').diagnostics.map((d) => d.message)).toEqual([
			'The comment is not closed.'
		]);
	});

	it('does not end an action at a brace in a string or a comment', () => {
		const { tokens } = scanBison('%%\na : B { printf ("}"); /* } */ $$ = 1; } ;');
		const code = tokens.find((t) => t.kind === 'code')!;
		expect(code.value).toBe(' printf ("}"); /* } */ $$ = 1; ');
	});
});

describe('literal names', () => {
	it('names character and string literals as bison writes them', () => {
		expect(charLiteralName('+')).toBe("'+'");
		expect(charLiteralName("'")).toBe("'\\''");
		expect(charLiteralName('\n')).toBe("'\\n'");
		expect(stringLiteralName('==')).toBe('"=="');
	});
});

describe('readBison: Calculator.yy (slides 10–11)', () => {
	it('reads the file without a diagnostic', () => {
		expect(problems(CALCULATOR)).toEqual([]);
	});

	it('reads the %union as YYSTYPE fields (slide 5)', () => {
		const s = spec(CALCULATOR);
		expect(s.union!.fields.map((f) => `${f.type} ${f.name}`)).toEqual([
			'int value',
			'char* symbol'
		]);
	});

	it('numbers named tokens from 258 and gives characters their codes (slide 3)', () => {
		const s = spec(CALCULATOR);
		const tokens = s.symbols.filter((x) => x.kind === 'token');
		expect(tokens.map((t) => `${t.name} ${t.number} <${t.type ?? ''}>`)).toEqual([
			'NUM 258 <value>',
			'ID 259 <symbol>',
			"'+' 43 <>",
			"'-' 45 <>",
			"'*' 42 <>",
			"'/' 47 <>",
			"'(' 40 <>",
			"')' 41 <>"
		]);
		const nonterminals = s.symbols.filter((x) => x.kind === 'nonterminal');
		expect(nonterminals.map((t) => `${t.name} <${t.type}>`)).toEqual([
			'exp <value>',
			'term <value>',
			'factor <value>'
		]);
	});

	it('numbers the rules from 1, as bison does', () => {
		expect(rules(CALCULATOR)).toEqual([
			"1 exp: exp '+' term",
			"2 exp: exp '-' term",
			'3 exp: term',
			"4 term: term '*' factor",
			"5 term: term '/' factor",
			'6 term: factor',
			'7 factor: NUM',
			'8 factor: ID',
			"9 factor: '(' exp ')'"
		]);
	});

	it('keeps the actions, their $ references and the prologue', () => {
		const s = spec(CALCULATOR);
		expect(s.start).toBe('exp');
		expect(s.prologue[0].code).toContain('#include "SymbolTable.h"');
		const first = s.rules[0].action!;
		expect(first.code).toBe(' $$ = $1 + $3; ');
		expect(first.refs.map((r) => r.n)).toEqual([null, 1, 3]);
		expect(first.setsResult).toBe(true);
		expect(first.statements).toHaveLength(1);
		expect(s.rules[2].action).toBeNull();
	});

	it('builds the context-free grammar of the rules', () => {
		const g = spec(CALCULATOR).grammar;
		expect(g.start).toBe('exp');
		expect(g.nonterminals).toEqual(['exp', 'term', 'factor']);
		expect(g.terminals).toEqual(['NUM', 'ID', "'+'", "'-'", "'*'", "'/'", "'('", "')'"]);
		expect(g.productions.map((p) => p.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
	});
});

describe('readBison: declarations (slides 3–7)', () => {
	it('numbers tokens in order of declaration: #define IF 259 (slide 3)', () => {
		const s = spec('%token ID IF VOID\n%%\nprog : ID | IF | VOID ;');
		expect(s.symbols.filter((x) => x.kind === 'token').map((t) => `${t.name} ${t.number}`)).toEqual(
			['ID 258', 'IF 259', 'VOID 260']
		);
	});

	it('reads %left, %right and %nonassoc lines, the later binding tighter (slide 4)', () => {
		const s = spec(`%left PLUS_TOKEN
%right EXPONENT_TOKEN
%nonassoc UMINUS_TOKEN
%token NUM
%%
exp : exp PLUS_TOKEN exp | exp EXPONENT_TOKEN exp | UMINUS_TOKEN exp | NUM ;`);
		expect(s.precedence.map((l) => `${l.level} %${l.assoc} ${l.tokens.join(' ')}`)).toEqual([
			'1 %left PLUS_TOKEN',
			'2 %right EXPONENT_TOKEN',
			'3 %nonassoc UMINUS_TOKEN'
		]);
		// %left and its kind declare tokens.
		expect(s.symbols.find((x) => x.name === 'PLUS_TOKEN')?.kind).toBe('token');
	});

	it('reads %start (slide 4)', () => {
		const s = spec('%start prog\n%token X\n%%\nitem : X ;\nprog : item ;');
		expect(s.start).toBe('prog');
		expect(s.grammar.start).toBe('prog');
	});

	it('reads %type and %token with a union member (slide 6)', () => {
		const s = spec(`%union {
  int       iVal;
  char*     name;
  TreePtr   treePtr;
}
%type<treePtr> params
%token<name> ID
%%
params : ID { $$ = new Param ($1); } ;`);
		expect(s.symbols.find((x) => x.name === 'params')?.type).toBe('treePtr');
		expect(s.symbols.find((x) => x.name === 'ID')?.type).toBe('name');
		expect(s.union!.fields.map((f) => f.type)).toEqual(['int', 'char*', 'TreePtr']);
	});

	it('reads %parse-param, the variable the actions may set (slide 7)', () => {
		const s = spec(`%parse-param {
  TreePtr& syntaxTree
}
%token X
%%
prog : X { syntaxTree = new Prog (); } ;`);
		expect(s.params.map((p) => `${p.declaration} → ${p.name}`)).toEqual([
			'TreePtr& syntaxTree → syntaxTree'
		]);
		expect(s.rules[0].action!.statements).toHaveLength(1);
	});

	it('reads an alias as the token it names', () => {
		const s = spec('%token EQ "=="\n%token ID\n%%\ncond : ID "==" ID | ID EQ ID ;');
		expect(rules('%token EQ "=="\n%token ID\n%%\ncond : ID "==" ID | ID EQ ID ;')).toEqual([
			'1 cond: ID EQ ID',
			'2 cond: ID EQ ID'
		]);
		expect(s.symbols.find((x) => x.name === 'EQ')?.literal).toBe('==');
	});

	it('reads %expect', () => {
		expect(spec("%expect 1\n%%\nE : 'X' | E '+' E ;").expect).toEqual({ sr: 1, rr: null });
	});

	it('reports a redeclared precedence and an unknown directive', () => {
		expect(problems('%left X\n%left X\n%define api.pure\n%%\na : X ;')).toEqual([
			'error: %left redeclaration for X @ X'
		]);
		expect(problems("%frobnicate\n%%\na : 'x' ;")).toEqual([
			'warning: %frobnicate is not read. @ %frobnicate'
		]);
	});
});

describe('readBison: rules (slide 8)', () => {
	it('reads %empty and empty alternatives', () => {
		expect(rules("%%\nlist : %empty | list 'x' ;")).toEqual(['1 list: %empty', "2 list: list 'x'"]);
		expect(rules("%%\nlist : | list 'x' ;")).toEqual(['1 list: %empty', "2 list: list 'x'"]);
	});

	it('takes a name with rules for a non-terminal, and rejects one without', () => {
		expect(problems("%%\na : b ;\nb : 'x' ;")).toEqual([]);
		expect(problems('%%\na : b ;')).toEqual([
			'error: symbol b is used, but is not defined as a token and has no rules @ b'
		]);
	});

	it('rejects a rule for a token', () => {
		expect(problems('%token X\n%%\na : X ;\nX : a ;')).toContain(
			'error: rule given for X, which is a token @ X'
		);
	});

	it('rejects %empty on a rule that is not empty', () => {
		expect(problems("%%\na : %empty 'x' ;")).toEqual(['error: %empty on non-empty rule @ %empty']);
	});

	it('reports a missing %% and a file without rules', () => {
		expect(problems('%token X')).toHaveLength(1);
		expect(problems('%token X\n%%\n')).toEqual(['error: no rules in the input grammar @ %%']);
	});

	it('reports useless non-terminals and a start symbol that derives nothing', () => {
		expect(problems("%%\na : 'x' ;\nb : 'y' ;")).toEqual([
			'warning: nonterminal useless in grammar: b @ b'
		]);
		expect(problems("%%\na : a 'x' ;")).toEqual([
			'error: start symbol a does not derive any sentence @ a'
		]);
	});

	it('reads %prec', () => {
		const s = spec(
			"%left '-'\n%left UMINUS\n%token NUM\n%%\nexp : exp '-' exp | '-' exp %prec UMINUS | NUM ;"
		);
		expect(s.rules.map((r) => r.prec)).toEqual([null, 'UMINUS', null]);
		expect(problems("%token NUM\n%%\nexp : '-' exp %prec exp | NUM ;")).toContain(
			'error: %prec needs a token: exp is not one. @ exp'
		);
	});
});

describe('readBison: $$ and $n (slide 9)', () => {
	it('rewrites a mid-rule action as an empty rule before its rule: C is $3', () => {
		const text = '%token X\n%%\nA : B { $$ = 1; } C { $$ = $3; } ;\nB : X ;\nC : X ;';
		const s = spec(text);
		expect(rules(text)).toEqual(['1 @1: %empty', '2 A: B @1 C', '3 B: X', '4 C: X']);
		expect(s.rules[0].midrule).toEqual({ parent: 1, position: 2 });
		expect(s.rules[0].action!.code).toBe(' $$ = 1; ');
		expect(s.rules[1].action!.code).toBe(' $$ = $3; ');
		expect(s.symbols.find((x) => x.name === '@1')).toMatchObject({
			kind: 'nonterminal',
			midrule: true
		});
	});

	it('names a mid-rule $@n when its value is not used, @n when it is', () => {
		expect(rules("%%\na : 'x' { f (); } 'y' ;")).toEqual(['1 $@1: %empty', "2 a: 'x' $@1 'y'"]);
		expect(rules("%%\na : 'x' { $$ = 2; } 'y' ;")).toEqual(['1 @1: %empty', "2 a: 'x' @1 'y'"]);
		expect(rules("%%\na : 'x' { f (); } 'y' { $$ = $2; } ;")).toEqual([
			'1 @1: %empty',
			"2 a: 'x' @1 'y'"
		]);
		// One count for the whole file.
		expect(rules("%%\na : { f (); } b { g (); } ;\nb : { h (); } 'x' ;")).toEqual([
			'1 $@1: %empty',
			'2 a: $@1 b',
			'3 $@2: %empty',
			"4 b: $@2 'x'"
		]);
	});

	it('reports $n past the end of the rule, as bison words it', () => {
		expect(problems("%%\nexp : exp '+' exp { $$ = $4; } | 'x' ;")).toEqual([
			"error: integer out of range: '$4' @ $4"
		]);
		// A mid-rule action sees only the symbols before it.
		expect(problems("%%\na : 'x' { $$ = $2; } 'y' ;")).toEqual([
			"error: integer out of range: '$2' @ $2"
		]);
	});

	it('checks types against the %union', () => {
		const union = '%union { int value; }\n%token<value> NUM\n';
		expect(problems(`${union}%%\nexp : NUM { $$ = $1; } ;`)).toEqual([
			"error: $$ of 'exp' has no declared type @ $$"
		]);
		expect(problems(`${union}%token X\n%type<value> exp\n%%\nexp : X { $$ = $1; } ;`)).toEqual([
			"error: $1 of 'exp' has no declared type @ $1"
		]);
		expect(
			problems(`${union}%type<value> exp\n%%\nexp : NUM { $$ = 1; } NUM { $$ = $3; } ;`)
		).toEqual(["error: $$ for the midrule at $2 of 'exp' has no declared type @ $$"]);
		expect(
			problems(
				`${union}%type<value> exp\n%%\nexp : NUM { $<value>$ = 1; } NUM { $$ = $<value>2; } ;`
			)
		).toEqual([]);
	});

	it('warns of a default action whose types clash, and of a typed empty rule', () => {
		const head = '%union { int value; char* name; }\n%token<name> ID\n%type<value> exp\n';
		expect(problems(`${head}%%\nexp : ID ;`)).toEqual([
			'warning: type clash on default action: <value> != <name> @ ID'
		]);
		expect(problems(`${head}%%\nexp : %empty | exp ID { $$ = 1; } ;`)).toEqual([
			'warning: empty rule for typed nonterminal, and no action @ %empty'
		]);
	});

	it('reads the dangling-else file of slide 14', () => {
		expect(problems(DANGLING_ELSE)).toEqual([]);
		expect(rules(DANGLING_ELSE)).toEqual([
			"1 S: IF '(' E ')' S",
			"2 S: IF '(' E ')' S ELSE S",
			'3 S: ID',
			'4 E: ID'
		]);
	});

	it('marks an action it does not run, and says why', () => {
		const read = readBison("%%\na : 'x' { if ($1) $$ = 2; } ;");
		expect(read.spec!.rules[0].action!.statements).toBeNull();
		expect(read.diagnostics.map((d) => d.severity)).toEqual(['warning']);
	});

	it('gives each diagnostic the span of its text', () => {
		const text = "%%\nexp : exp '+' exp { $$ = $1 + $9; } | 'x' ;";
		const [d] = readBison(text).diagnostics;
		expect(text.slice(d.span!.start, d.span!.end)).toBe('$9');
	});
});
