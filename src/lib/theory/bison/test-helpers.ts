/**
 * Helpers and grammar files of Parsing with Bison for the specs:
 * Calculator.yy (slides 10–11, with the rules the slide leaves out as `...`)
 * and the conflict examples of slides 12–14.
 */
import { formatValue } from './interpret';
import { buildParser, type BisonParser } from './parser';
import { readBison } from './reader';
import { defaultClasses, scanInput, type TokenClasses } from './scan';
import { translate, type Translation, type TranslateOptions } from './translate';
import type { BisonSpec } from './types';

/** Calculator.yy (slide 10); NUM declared as Calculator.l (slide 11) returns it. */
export const CALCULATOR = `%{
  #include "SymbolTable.h"
%}

%union {
  int    value;
  char* symbol;
}

%token<value>  NUM
%token<symbol> ID
%type<value>   exp term factor

%%

exp : exp '+' term { $$ = $1 + $3; }
    | exp '-' term { $$ = $1 - $3; }
    | term
    ;

term : term '*' factor { $$ = $1 * $3; }
     | term '/' factor { $$ = $1 / $3; }
     | factor
     ;

factor : NUM
       | ID { $$ = symTable.lookup ($1); }
       | '(' exp ')' { $$ = $2; }
       ;

%%
`;

/** Slide 12: E: 'X' | E '+' E ; with a node for each rule. */
export const SHIFT_REDUCE = `%%
E : 'X'       { $$ = new X (); }
  | E '+' E   { $$ = new Plus ($1, $3); }
  ;
`;

/** Slide 13: prog : A | B ; A : 'X' ; B : 'X' ; each giving its name. */
export const REDUCE_REDUCE = `%%
prog : A | B ;
A    : 'X' { $$ = 'A'; } ;
B    : 'X' { $$ = 'B'; } ;
`;

/** Slide 14: S → if (E) S | if (E) S else S | other, the other statement an ID. */
export const DANGLING_ELSE = `%token IF ELSE ID

%%

S : IF '(' E ')' S          { $$ = new If ($3, $5); }
  | IF '(' E ')' S ELSE S   { $$ = new If ($3, $5, $7); }
  | ID
  ;

E : ID ;
`;

/** Reads a grammar file that must have no errors. */
export function spec(text: string): BisonSpec {
	const read = readBison(text);
	if (!read.spec) throw new Error(`grammar file has errors: ${JSON.stringify(read.diagnostics)}`);
	return read.spec;
}

/** Reads, builds and runs: the translation of `input`. */
export function run(
	text: string,
	input: string,
	opts?: TranslateOptions & { classes?: TokenClasses }
): { parser: BisonParser; translation: Translation } {
	const s = spec(text);
	const parser = buildParser(s);
	const scan = scanInput(s, opts?.classes ?? defaultClasses(s), input);
	if (scan.diagnostics.length > 0)
		throw new Error(`input has errors: ${JSON.stringify(scan.diagnostics)}`);
	return { parser, translation: translate(parser, scan.tokens, opts) };
}

/** The value of the start symbol, as the page writes it. */
export const valueOf = (t: Translation): string => (t.value ? formatValue(t.value) : 'none');
