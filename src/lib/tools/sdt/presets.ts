/**
 * Presets from Parsing with Bison: Calculator.yy and Calculator.l (slides
 * 10–11), the declarations of slides 3–7 building a tree with %union and
 * %parse-param, an action in the middle of a rule (slide 9), the
 * precedence declarations of slide 4, and the conflicts of slides 12–14 with
 * the parse bison's defaults give. Bottom-up Parsing III's precedence
 * example (slides 18–21) and its questions on the dangling else (slides 17
 * and 22) go with them.
 */
import type { Citation } from '$lib/lectures';
import type { Preset } from '$lib/components/ui/types';
import {
	CALCULATOR_INPUT,
	CALCULATOR_SPEC,
	CALCULATOR_SYMBOLS,
	DEFAULT_STATE,
	type SdtState
} from './state';

export type SdtPresetValue = Pick<SdtState, 'spec' | 'input'> &
	Partial<Omit<SdtState, 'spec' | 'input'>>;

/** A question posed on a slide, with its answer. */
export interface SlideQuestion {
	prompt: string;
	answer: string;
	cite: Citation;
}

export interface SdtPreset extends Preset<SdtPresetValue> {
	questions?: readonly SlideQuestion[];
}

/** Slides 5–9: %union, %type<treePtr>, %token<name> ID, %parse-param and cmpdStmt's action. */
export const TREE_SPEC = `%{
  #include "TreeNode.h"
%}

%parse-param {
  TreePtr& syntaxTree
}

%union {
  int      iVal;
  char*    name;
  TreePtr  treePtr;
}

%token<iVal>   INT
%token<name>   ID
%token         LBRACE "{" RBRACE "}" SEMI ";" ASSIGN "=" INT_TYPE "int"
%left          '+'
%type<treePtr> cmpdStmt localDecls stmtList stmt exp

%%

program    : cmpdStmt                     { syntaxTree = $1; }
           ;

cmpdStmt   : LBRACE localDecls stmtList RBRACE
             {
               $$ = new TreeNode (StmtK, CmpdK, $2, $3);
             }
           ;

localDecls : localDecls INT_TYPE ID SEMI  { $$ = new Decls ($1, $3); }
           | %empty                       { $$ = new Decls (); }
           ;

stmtList   : stmtList stmt                { $$ = new Stmts ($1, $2); }
           | %empty                       { $$ = new Stmts (); }
           ;

stmt       : ID ASSIGN exp SEMI           { $$ = new Assign ($1, $3); }
           | cmpdStmt
           ;

exp        : exp '+' exp                  { $$ = new Plus ($1, $3); }
           | INT                          { $$ = new Const ($1); }
           | ID                           { $$ = new Var ($1); }
           ;
`;

/** Slide 9: A: B {...} C {...} ; C's value is $3. */
export const MIDRULE_SPEC = `%token NUM

%%

A : B { $$ = $1 * 10; } C
      {
        printf ("$1 = %d, $2 = %d, $3 = %d\\n", $1, $2, $3);
        $$ = $2 + $3;
      }
  ;

B : NUM ;
C : NUM ;
`;

/** Slide 4: %left, %right and %nonassoc, lowest first. */
export const PRECEDENCE_SPEC = `%token NUM
%token PLUS_TOKEN "+" MINUS_TOKEN "-" EXPONENT_TOKEN "^"

%left     PLUS_TOKEN MINUS_TOKEN
%right    EXPONENT_TOKEN
%nonassoc UMINUS_TOKEN

%%

exp : exp PLUS_TOKEN exp              { $$ = new Plus ($1, $3); }
    | exp MINUS_TOKEN exp             { $$ = new Minus ($1, $3); }
    | exp EXPONENT_TOKEN exp          { $$ = new Power ($1, $3); }
    | MINUS_TOKEN exp %prec UMINUS_TOKEN { $$ = new Negate ($2); }
    | NUM
    ;
`;

/** Bottom-up Parsing III, slides 18–21: E → E + E | E * E | int with %left '+' and %left '*'. */
export const OPERATORS_SPEC = `%token INT

%left '+'
%left '*'

%%

E : E '+' E   { $$ = new Plus ($1, $3); }
  | E '*' E   { $$ = new Times ($1, $3); }
  | INT
  ;
`;

/** Slide 12: E: 'X' | E '+' E ; */
export const SHIFT_REDUCE_SPEC = `%%

E : 'X'       { $$ = new X (); }
  | E '+' E   { $$ = new Plus ($1, $3); }
  ;
`;

/** Slide 13: prog : A | B ; A : 'X' ; B : 'X' ; */
export const REDUCE_REDUCE_SPEC = `%%

prog : A | B ;
A    : 'X'    { $$ = 'A'; } ;
B    : 'X'    { $$ = 'B'; } ;
`;

/** Slide 14: S → if (E) S | if (E) S else S | other; E and the other statement are IDs. */
export const DANGLING_ELSE_SPEC = `%token IF ELSE ID

%%

S : IF '(' E ')' S          { $$ = new If ($3, $5); }
  | IF '(' E ')' S ELSE S   { $$ = new If ($3, $5, $7); }
  | ID
  ;

E : ID ;
`;

const BISON = 'Parsing with Bison';
const CONFLICTS = 'Conflicts';

export const presets: readonly SdtPreset[] = [
	{
		id: 'calculator',
		label: 'Calculator.yy',
		group: BISON,
		description:
			'Calculator.yy with the NUM of Calculator.l: the scanner sets yylval, each reduction runs its action on $1 … $n and pushes $$, factor : ID looks the name up in the symbol table, and a rule without an action passes $1 up. The value of exp is the value of the input.',
		cite: { deck: '16', slide: [10, 11] },
		value: {
			spec: CALCULATOR_SPEC,
			input: CALCULATOR_INPUT,
			symbols: CALCULATOR_SYMBOLS,
			view: 'steps'
		}
	},
	{
		id: 'tree',
		label: 'A syntax tree with %union',
		group: BISON,
		description:
			'The declarations of slides 3–7 at work: a %union of three fields, typed tokens and non-terminals, token aliases, and %parse-param { TreePtr& syntaxTree }, which the first rule sets. Each action builds a node with new; cmpdStmt builds new TreeNode (StmtK, CmpdK, $2, $3) as on slide 9.',
		cite: { deck: '16', slide: [3, 9] },
		value: { spec: TREE_SPEC, input: '{ int x; int y; x = 2; y = x + 3; }', view: 'result' }
	},
	{
		id: 'mid-rule',
		label: 'An action in the middle of a rule',
		group: BISON,
		description:
			"A: B {...} C {...} ; bison makes the action in the middle a rule of its own, @1: %empty, reduced before C is read. The action is $2 of A, with the value it sets, and C's value is $3.",
		cite: { deck: '16', slide: 9 },
		value: { spec: MIDRULE_SPEC, input: '4 2', view: 'steps' }
	},
	{
		id: 'precedence',
		label: '%left, %right and %nonassoc',
		group: BISON,
		description:
			'The declarations of slide 4, lowest precedence first: + and - group to the left, ^ to the right, and unary minus binds tightest through %prec UMINUS_TOKEN. The tree shows the grouping bison’s table gives.',
		cite: { deck: '16', slide: 4 },
		value: { spec: PRECEDENCE_SPEC, input: '- 2 ^ 3 ^ 2 + 4 - 1', view: 'result' }
	},
	{
		id: 'shift-reduce',
		label: "E: 'X' | E '+' E",
		group: CONFLICTS,
		description:
			"X+X+X has two parses, (X+X)+X and X+(X+X). bison reports one shift/reduce conflict and settles it by shifting '+', so the parse is X+(X+X).",
		cite: { deck: '16', slide: 12 },
		value: { spec: SHIFT_REDUCE_SPEC, input: 'X+X+X', view: 'result' }
	},
	{
		id: 'shift-reduce-left',
		label: "E: 'X' | E '+' E with %left '+'",
		group: CONFLICTS,
		description:
			"The same grammar with %left '+': the associativity declaration overrides the shift. The conflict is settled as a reduce, bison reports no conflict, and X+X+X is parsed as (X+X)+X.",
		cite: { deck: '16', slide: 12 },
		value: { spec: `%left '+'\n\n${SHIFT_REDUCE_SPEC}`, input: 'X+X+X', view: 'result' }
	},
	{
		id: 'reduce-reduce',
		label: 'prog : A | B',
		group: CONFLICTS,
		description:
			"X can be an A or a B: one reduce/reduce conflict. bison reduces by the rule written first, A : 'X', so B : 'X' is never used. Ambiguous – rewrite!",
		cite: { deck: '16', slide: 13 },
		value: { spec: REDUCE_REDUCE_SPEC, input: 'X', view: 'rules' }
	},
	{
		id: 'dangling-else',
		label: 'The dangling else',
		group: CONFLICTS,
		description:
			'if (E1) if (E2) S1 else S2: with else next and if (E2) S1 on the stack, the parser can shift else or reduce. bison shifts, so else goes with the inner if, as in the tree of slide 14.',
		cite: { deck: '16', slide: 14 },
		value: {
			spec: DANGLING_ELSE_SPEC,
			input: 'if (E1) if (E2) S1 else S2',
			view: 'result'
		},
		questions: [
			{
				prompt: 'If else follows then we can shift or reduce. Which do we want?',
				answer:
					'The shift: else then goes with the nearest if, the inner one, which is what the language means. bison shifts when nothing is declared, so the parse is if (E1) { if (E2) S1 else S2 }.',
				cite: { deck: '15', slide: 17 }
			},
			{
				prompt: 'Can eliminate conflict by ?',
				answer:
					'Declaring else with higher precedence than then (or just relying on the default shift action). Here a %nonassoc line for a token THEN before %nonassoc ELSE, and %prec THEN on the rule without else, settle it as a shift with no conflict reported.',
				cite: { deck: '15', slide: 22 }
			}
		]
	},
	{
		id: 'operators',
		label: 'E → E + E | E * E | int',
		group: CONFLICTS,
		description:
			"The ambiguous grammar of Bottom-up Parsing III with %left '+' and %left '*': a rule has the precedence of its last terminal, * binds tighter than +, and both group to the left.",
		cite: { deck: '15', slide: [18, 21] },
		value: { spec: OPERATORS_SPEC, input: '1 + 2 * 3 + 4', view: 'result' },
		questions: [
			{
				prompt: 'We have a shift/reduce on input +. Do we want a shift or reduce?',
				answer:
					'With E * E on the stack, reduce: the rule E → E * E has the precedence of *, which is higher than that of +. So 2 * 3 is reduced before + 4 is read.',
				cite: { deck: '15', slide: [18, 20] }
			},
			{
				prompt: 'Now we also have a shift/reduce on input +. Which is chosen?',
				answer:
					"With E + E on the stack, reduce: the rule E → E + E and the token + have the same precedence, and %left '+' makes it a reduce. So 1 + 2 * 3 + 4 groups as (1 + 2 * 3) + 4.",
				cite: { deck: '15', slide: 21 }
			}
		]
	}
];

export const DEFAULT_PRESET_ID = 'calculator';

/** The state a preset opens: its last step, an empty symbol table unless it has one. */
export function presetState(p: Preset<SdtPresetValue>): SdtState {
	return {
		...DEFAULT_STATE,
		symbols: '',
		...p.value,
		number: p.value.number ?? null,
		identifier: p.value.identifier ?? null,
		step: p.value.step ?? null
	};
}

const sameText = (a: string, b: string) =>
	a.trim().replace(/\s+/g, ' ') === b.trim().replace(/\s+/g, ' ');

/** The state has the grammar file, input and symbol table of the preset. */
function fits(state: SdtState, p: Preset<SdtPresetValue>): boolean {
	const s = presetState(p);
	return (
		sameText(state.spec, s.spec) &&
		sameText(state.input, s.input) &&
		sameText(state.symbols, s.symbols)
	);
}

/**
 * The preset the state shows: `loaded` while the grammar file, input and
 * symbol table are still the preset's, else the first preset that has them.
 */
export function presetFor(state: SdtState, loaded: string | null = null): SdtPreset | null {
	const last = loaded ? presets.find((p) => p.id === loaded) : undefined;
	if (last && fits(state, last)) return last;
	return presets.find((p) => fits(state, p)) ?? null;
}
