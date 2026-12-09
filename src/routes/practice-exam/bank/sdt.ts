import type { Question } from '$lib/components/exam/types';

/** The rules of Calculator.yy (Parsing with Bison, slide 10), the ones the slide leaves out filled in. */
const CALCULATOR_RULES = `exp    : exp '+' term      { $$ = $1 + $3; }
       | exp '-' term      { $$ = $1 - $3; }
       | term
       ;

term   : term '*' factor   { $$ = $1 * $3; }
       | term '/' factor   { $$ = $1 / $3; }
       | factor
       ;

factor : NUM
       | ID                { $$ = symTable.lookup ($1); }
       | '(' exp ')'       { $$ = $2; }
       ;`;

/** A rule in the manner of cmpdStmt (slide 9), with the union of slides 5 and 6. */
const WHILE_RULE = `%union {
  int      iVal;
  char*    name;
  TreePtr  treePtr;
}

%token          WHILE LPAREN RPAREN
%type<treePtr>  whileStmt exp stmt

%%

whileStmt : WHILE LPAREN exp RPAREN stmt
            {
              $$ = new TreeNode (StmtK, WhileK, $3, $5);
            }
          ;`;

const TYPED_DECLARATIONS = `// parser.yy
%union {
  double   dVal;
  char*    text;
  TreePtr  node;
}

%token<dVal>  REAL
%token<text>  NAME
%type<node>   expr args

// scanner.l
{REAL}    { yylval.dVal = atof (yytext); return REAL; }`;

const THREE_OPERATORS = `%token INT
%left  '+'
%left  '*'
%right '^'

%%

E : E '+' E
  | E '*' E
  | E '^' E
  | INT
  ;`;

/** Slide 12. */
const X_PLUS_X = `%%

E : 'X'
  | E '+' E
  ;`;

/** Slides 12 and 13. */
const TWO_CONFLICT_FILES = `File 1:
  %%
  E : 'X' | E '+' E ;

File 2:
  %%
  prog : A | B ;
  A    : 'X' ;
  B    : 'X' ;`;

/** Slide 14: the grammar and the tree drawn under it. */
const IF_TREE = `S → if (E) S
S → if (E) S else S
S → other

        if
       /  \\
     E1    if
         / |  \\
       E2  S1  S2`;

const PRECEDENCE_LINES = `%token    NUM
%right    ASSIGN
%left     PLUS MINUS
%left     TIMES
%right    POWER
%nonassoc UMINUS`;

const MID_RULE = `%token NUM

%%

pair : NUM { $$ = $1 + 1; } NUM { $$ = $1 * $2 - $3; } ;`;

const LIST_VALUES = `%token NUM

%%

list : list ',' item     { $$ = $1 * 2 + $3; }
     | item
     ;

item : NUM
     | '[' list ']'      { $$ = $2 + 1; }
     ;`;

const POSTFIX = `%token NUM
%left '+'
%left '*'

%%

E : E '+' E     { printf ("+ "); }
  | E '*' E     { printf ("* "); }
  | NUM         { printf ("%d ", $1); }
  ;`;

const TREE_ACTIONS = `%union {
  int      iVal;
  TreePtr  treePtr;
}

%token<iVal>    NUM
%left           '+'
%left           '*'
%type<treePtr>  E

%%

E : E '+' E     { $$ = new Plus ($1, $3); }
  | E '*' E     { $$ = new Times ($1, $3); }
  | '(' E ')'   { $$ = $2; }
  | NUM         { $$ = new Const ($1); }
  ;`;

export const questions: Question[] = [
	{
		id: 'sdt-grammar-file-parts',
		kind: 'select',
		topic: 'sdt',
		prompt:
			'Select every statement about a Bison grammar file `parser.yy`, and about what Bison makes of it, that agrees with the slides.',
		options: [
			{
				text: 'The prologue, bracketed by `%{` and `%}`, holds user types and includes.',
				correct: true,
				why: 'User types and includes are what the slides put in the prologue, bracketed by `%{` and `%}`.'
			},
			{
				text: '`%token`, `%start` and `%union` lines are Bison declarations and stand before the first `%%`.',
				correct: true,
				why: 'The Bison declarations stand between the prologue and the first `%%`; tokens, the start symbol and the union are declared there.'
			},
			{
				text: 'The grammar rules, with their actions, stand between the two `%%` lines.',
				correct: true,
				why: 'The format is `%%`, grammar rules, `%%`; an action is written in its rule, after the right-hand side.'
			},
			{
				text: 'The epilogue stands between the Bison declarations and the first `%%`.',
				correct: false,
				why: 'The epilogue is the last part of the file, after the second `%%`.'
			},
			{
				text: 'A name that the rules use and that is not declared is taken to be a token.',
				correct: false,
				why: 'A name that is not declared is a non-terminal (and the slides say not to rely on this).'
			},
			{
				text: 'An ε production is written `non-terminal : %empty ;`.',
				correct: true,
				why: 'That is the form the slides give for an ε production.'
			},
			{
				text: '`bison parser.yy -o parser.cc` generates `parser.cc`, whose parser routine is `int yyparse ()`.',
				correct: true,
				why: 'The overview shows this command producing `parser.cc`, with `int yyparse ()` as the parser routine.'
			},
			{
				text: '`bison -d` also generates a header with the token definitions, for the flex scanner to include.',
				correct: true,
				why: 'The slides use `bison -d` to generate `parser.hh` with token definitions for flex, and Calculator.l includes such a header.'
			},
			{
				text: 'The tokens declared with `%token` are numbered from 0, in the order of their declaration.',
				correct: false,
				why: 'Their values are assigned sequentially after the ASCII characters, from 258.'
			}
		],
		cite: { deck: '16', slide: [2, 8] },
		explanation:
			'A grammar file is the prologue in `%{` … `%}`, the Bison declarations, `%%`, the grammar rules, `%%` and the epilogue. `bison parser.yy -o parser.cc` generates the parser, whose routine is `int yyparse ()`, and `-d` adds a header with the token definitions. Token values are assigned after the ASCII characters (258), and a name that is not declared is a non-terminal.'
	},
	{
		id: 'sdt-calculator-action-order',
		kind: 'select',
		topic: 'sdt',
		prompt:
			"A grammar file in the manner of the slides' Calculator.yy has the rules below; `exp` is the start symbol. A rule without an action gets Bison's default action `$$ = $1`, and the scanner sets `yylval` to the number a `NUM` writes. The parser Bison generates reads `8 - 2 * 3`. Select every true statement.",
		code: CALCULATOR_RULES,
		options: [
			{
				text: 'The action `$$ = $1 * $3` runs before the action `$$ = $1 - $3`.',
				correct: true,
				why: "With `exp '-' term` on the stack and `*` as the next token the parser shifts, so `2 * 3` is reduced to a `term` before `exp '-' term` is reduced."
			},
			{
				text: 'When the action `$$ = $1 - $3` runs, `$3` is 6.',
				correct: true,
				why: "`$3` is the value of `term`, which the reduction by `term : term '*' factor` set to 2 * 3 = 6."
			},
			{
				text: 'The action `$$ = $1 - $3` runs as soon as the parser has shifted `-`.',
				correct: false,
				why: "An action runs when its rule is reduced, and for that the whole right-hand side `exp '-' term` must be on the stack."
			},
			{
				text: "The action `$$ = $1 - $3` is called when the parser reduces by `exp : exp '-' term`, before the `exp` of the left-hand side is pushed on the parse stack.",
				correct: true,
				why: 'The slides say it of every action: it is called before the LHS is pushed on the parse stack.'
			},
			{
				text: 'At some point of this parse the action `$$ = $1 - $3` runs with `$3` equal to 2.',
				correct: false,
				why: "With `exp '-' term` on the stack and `*` as the next token the parser shifts, so `8 - 2` is never reduced."
			},
			{
				text: 'All five tokens have been shifted before either of the actions `$$ = $1 * $3` and `$$ = $1 - $3` runs.',
				correct: true,
				why: "The first of the two reductions needs `term '*' factor` on the stack, and its `factor` comes from the last token, `3`."
			},
			{
				text: 'At the end of the parse the value of `exp` is 2.',
				correct: true,
				why: 'The multiplication is reduced first, so the value is 8 - 6 = 2.'
			},
			{
				text: "When the action `$$ = $1 * $3` runs, the parse stack holds only `term '*' factor`.",
				correct: false,
				why: "The stack is `$ exp '-' term '*' factor`: `exp` (with the value 8) and `'-'` wait below the three symbols being reduced."
			}
		],
		cite: { deck: '16', slide: [8, 10] },
		explanation:
			"The parser shifts `8` and reduces it up to `exp`, shifts `-` and `2`, and reduces `2` to `term`. With `*` next it shifts instead of reducing `exp '-' term`, shifts `3`, and only then reduces `term '*' factor` (2 * 3 = 6) and, last, `exp '-' term` (8 - 6 = 2). Each action is called at its reduction, before the left-hand side is pushed.",
		group: 'sdt-action-timing',
		tool: 'sdt'
	},
	{
		id: 'sdt-dollar-references',
		kind: 'select',
		topic: 'sdt',
		prompt:
			'A grammar file has the declarations and the rule below, modeled on the `cmpdStmt` rule of the slides. Select every true statement about the rule and its action.',
		code: WHILE_RULE,
		options: [
			{
				text: '`$$` stands for the value of `whileStmt`.',
				correct: true,
				why: '`$$` is the value of the left-hand side.'
			},
			{
				text: '`$3` stands for the value of `exp`, although `exp` is the first non-terminal of the right-hand side.',
				correct: true,
				why: 'The n of `$n` is the order of the symbol in the rule, terminals counted: `WHILE` is the first symbol, `LPAREN` the second, `exp` the third.'
			},
			{
				text: '`$4` stands for the value of `stmt`.',
				correct: false,
				why: '`stmt` is the fifth symbol of the right-hand side, so its value is `$5`; the fourth symbol is `RPAREN`.'
			},
			{
				text: '`$3` and `$5` are of type `TreePtr`.',
				correct: true,
				why: '`exp` and `stmt` are declared with `%type<treePtr>`, and the union member `treePtr` is a `TreePtr`.'
			},
			{
				text: 'The value that the action assigns to `$$` is kept in the union member `iVal`.',
				correct: false,
				why: '`$$` is the value of `whileStmt`, which is declared with `%type<treePtr>`.'
			},
			{
				text: 'The action passes the values of two of the five symbols of the right-hand side to `new TreeNode`; those of `WHILE`, `LPAREN` and `RPAREN` are not passed to it.',
				correct: true,
				why: 'Only `$3` and `$5` are arguments of `new TreeNode`; the action does not use `$1`, `$2` or `$4`.'
			},
			{
				text: 'The action is called after `whileStmt` has been pushed on the parse stack.',
				correct: false,
				why: 'An action is called before the LHS is pushed on the parse stack; the value it assigns to `$$` is pushed with `whileStmt`.'
			}
		],
		cite: { deck: '16', slide: [6, 9] },
		explanation:
			'Each terminal and non-terminal of a rule has a value, denoted `$n` where n is its order in the rule: `$$` is the left-hand side, `$1` the first symbol of the right-hand side, and so on, with the tokens counted. So `$3` is `exp` and `$5` is `stmt`, both of type `TreePtr` by `%type<treePtr>`, as is `$$`. Only these two are passed to the new node, and the action is called before `whileStmt` is pushed on the parse stack.'
	},
	{
		id: 'sdt-union-value-types',
		kind: 'select',
		topic: 'sdt',
		prompt:
			'A grammar file `parser.yy` has the declarations below, and its flex scanner has the rule shown last. Select every true statement.',
		code: TYPED_DECLARATIONS,
		options: [
			{
				text: '`yylval` is of type `YYSTYPE`, which is this union.',
				correct: true,
				why: 'The `%union` becomes `YYSTYPE`, and `yylval`, the current token value, is of type `YYSTYPE`.'
			},
			{
				text: "In a rule `expr : NAME '(' args ')'`, `$1` is a `char*` and `$3` is a `TreePtr`.",
				correct: true,
				why: '`NAME` is declared with the member `text` (a `char*`) and `args` with the member `node` (a `TreePtr`).'
			},
			{
				text: "In a rule `expr : NAME '(' args ')'`, `$$` is kept in the union member `dVal`.",
				correct: false,
				why: '`$$` is the value of `expr`, which is declared with `%type<node>`.'
			},
			{
				text: 'The scanner sets the value of `args` by assigning to `yylval`.',
				correct: false,
				why: '`yylval` is the value of the current token; the value of a non-terminal such as `args` is computed by the actions in Bison.'
			},
			{
				text: 'After the flex rule has returned `REAL`, the number is available to an action as the `$n` of that `REAL` in its rule.',
				correct: true,
				why: 'What the scanner puts in `yylval` is available in Bison as `$1`, or `$2`, …, by the place of the token in the rule.'
			},
			{
				text: '`%type` names the union member of a non-terminal, and `%token` that of a terminal.',
				correct: true,
				why: 'The slides give `%type<unionMember> non-terminal` and `%token<unionMember> terminal`.'
			},
			{
				text: 'A token that is declared with `%left` cannot be given a union member.',
				correct: false,
				why: 'The member can be given with `%left`, `%right` or `%nonassoc` as well as with `%token`.'
			},
			{
				text: 'Only non-terminals have attribute values; a token has none.',
				correct: false,
				why: 'An attribute value is information associated with each grammar symbol: each terminal and non-terminal has a value.'
			}
		],
		cite: { deck: '16', slide: [5, 7] },
		explanation:
			"The `%union` becomes `YYSTYPE`, the type of `yylval`. `%token<member>` and `%type<member>` say which member holds the value of a terminal or of a non-terminal. A token's value is passed from the lexer through `yylval` and is then available as `$n`; a non-terminal's value is computed in Bison."
	},
	{
		id: 'sdt-midrule-action-values',
		kind: 'fill',
		topic: 'sdt',
		prompt:
			'The rule below has an action in the middle of its right-hand side; in such an action, `$$` sets the value of the action itself. The scanner sets `yylval` to the number each `NUM` writes, and the input is `4 7`.\n\nWhen the action at the end of the rule runs, `$2` is [[1]] and `$3` is [[2]], and the action gives `pair` the value [[3]].',
		code: MID_RULE,
		blanks: [
			{ label: '$2', answer: '5', match: 'number' },
			{ label: '$3', answer: '7', match: 'number' },
			{ label: 'Value of pair', answer: '13', match: 'number' }
		],
		cite: { deck: '16', slide: 9 },
		explanation:
			'Semantic actions have values too, so the action in the middle counts as the second symbol of the rule. `$1` is 4 (the first `NUM`), `$2` is the value of that action, 4 + 1 = 5, and `$3` is 7 (the second `NUM`). The last action computes 4 * 5 - 7 = 13.',
		tool: 'sdt'
	},
	{
		id: 'sdt-list-value-trace',
		kind: 'fill',
		topic: 'sdt',
		prompt:
			"In the grammar file below `list` is the start symbol. A rule without an action gets Bison's default action `$$ = $1`, and the scanner sets `yylval` to the number each `NUM` writes. The parser Bison generates reads `3 , [ 1 , 4 ] , 2`.\n\nThe **first** time the parser reduces by `list : list ',' item`, `$1` is [[1]] and `$3` is [[2]]. The **last** time it reduces by that rule, `$1` is [[3]]. At the end of the parse the semantic value of `list` is [[4]].",
		code: LIST_VALUES,
		blanks: [
			{ label: 'First reduction: $1', answer: '1', match: 'number' },
			{ label: 'First reduction: $3', answer: '4', match: 'number' },
			{ label: 'Last reduction: $1', answer: '13', match: 'number' },
			{ label: 'Value of list', answer: '28', match: 'number' }
		],
		cite: { deck: '16', slide: [8, 9] },
		explanation:
			'An action runs when its rule is reduced, and a bottom-up parser reduces the list inside the brackets first: `1 , 4` gives 1 * 2 + 4 = 6, and the brackets give 6 + 1 = 7. Then `3 , 7` gives 3 * 2 + 7 = 13, and last `13 , 2` gives 13 * 2 + 2 = 28.',
		tool: 'sdt'
	},
	{
		id: 'sdt-postfix-output-order',
		kind: 'fill',
		topic: 'sdt',
		prompt:
			'The grammar file below is a syntax-directed translation: a grammar whose rules carry semantic actions. Here each action prints. The scanner sets `yylval` to the number each `NUM` writes, and the parser Bison generates reads `1 + 2 + 3 * 4`.\n\nWith a space between its items, the output of the parse is [[1]].',
		code: POSTFIX,
		blanks: [{ label: 'Output', answer: '1 2 + 3 4 * +', match: 'sequence', wide: true }],
		cite: { deck: '16', slide: [4, 8] },
		explanation:
			"An action runs when its rule is reduced. `1` and `2` are reduced and printed; with `E '+' E` on the stack and `+` next, the precedences are the same and `%left` makes the parser reduce, which prints `+`. After `3` is printed, `*` has higher precedence than the rule `E : E '+' E` (it is declared on a later line), so the parser shifts; `4` is printed, then `E '*' E` is reduced (`*`) and last `E '+' E` (`+`).",
		tool: 'sdt'
	},
	{
		id: 'sdt-precedence-shift-cases',
		kind: 'select',
		topic: 'sdt',
		prompt:
			"A grammar file has the declarations and rules below. Each option names the symbols on top of the parse stack and the next input token; in each, the parser could shift the token or reduce by the rule whose right-hand side is on top. By the slides' rules for Bison's precedence declarations, select every situation in which the parser **shifts**.",
		code: THREE_OPERATORS,
		options: [
			{
				text: '`E + E` on top of the stack, next token `+`',
				correct: false,
				why: 'The precedences are the same and `+` is left associative: the parser reduces.'
			},
			{
				text: '`E + E` on top of the stack, next token `*`',
				correct: true,
				why: "`*` is declared on a later line than `+`, so the input terminal has higher precedence than the rule `E : E '+' E`."
			},
			{
				text: '`E * E` on top of the stack, next token `+`',
				correct: false,
				why: 'The rule has the precedence of `*`, which is higher than that of `+`: the parser reduces.'
			},
			{
				text: '`E * E` on top of the stack, next token `^`',
				correct: true,
				why: "`^` is declared last and has the highest precedence, higher than that of the rule `E : E '*' E`."
			},
			{
				text: '`E ^ E` on top of the stack, next token `^`',
				correct: true,
				why: 'The precedences are the same and `^` is right associative.'
			},
			{
				text: '`E ^ E` on top of the stack, next token `*`',
				correct: false,
				why: 'The rule has the precedence of `^`, which is higher than that of `*`: the parser reduces.'
			},
			{
				text: '`E * E` on top of the stack, next token `*`',
				correct: false,
				why: 'The precedences are the same and `*` is left associative: the parser reduces.'
			}
		],
		cite: { deck: '15', slide: [19, 21] },
		explanation:
			'A rule has the precedence of its last terminal, and a later line declares a higher precedence, so `+` is lowest and `^` highest. A shift/reduce conflict is resolved with a shift if the input terminal has higher precedence than the rule, or if the precedences are the same and right associative; when the rule is higher, or the precedences are the same and left associative, the parser reduces. That gives a shift for `*` after `E + E`, for `^` after `E * E` and for `^` after `E ^ E`.',
		tool: 'conflicts'
	},
	{
		id: 'sdt-precedence-line-order',
		kind: 'select',
		topic: 'sdt',
		prompt:
			'A grammar file has the declaration lines below, in this order. Select every token that has **higher** precedence than `POWER`.',
		code: PRECEDENCE_LINES,
		options: [
			{
				text: '`ASSIGN`',
				correct: false,
				why: 'It is on the first of the precedence lines, which gives the lowest precedence.'
			},
			{
				text: '`PLUS`',
				correct: false,
				why: 'Its line comes before the line of `POWER`, so its precedence is lower.'
			},
			{
				text: '`MINUS`',
				correct: false,
				why: 'It shares the line of `PLUS`, which comes before the line of `POWER`.'
			},
			{
				text: '`TIMES`',
				correct: false,
				why: 'Its line is the one just before the line of `POWER`, so its precedence is lower.'
			},
			{
				text: '`UMINUS`',
				correct: true,
				why: 'Its line is the last one, and the lowest line in the file has the highest precedence.'
			},
			{
				text: '`NUM`',
				correct: false,
				why: '`%token` declares a token without giving it a precedence; only the `%left`, `%right` and `%nonassoc` lines give one.'
			}
		],
		cite: { deck: '16', slide: 4 },
		explanation:
			'The order of the directives specifies precedence: the lowest one in the file (the highest line number) has the highest precedence. Only `UMINUS` is declared after `POWER`. `ASSIGN`, `PLUS`, `MINUS` and `TIMES` are declared before it and are lower, and `NUM` is only declared as a token.'
	},
	{
		id: 'sdt-shift-reduce-grouping',
		kind: 'select',
		topic: 'sdt',
		prompt:
			'Bison reports one shift/reduce conflict for the grammar file below, in which `X+X+X` has two possible parses, `(X+X)+X` and `X+(X+X)`. Each option is one line put in front of the `%%`. Select every line with which the parser Bison generates parses `X+X+X` as `(X+X)+X`.',
		code: X_PLUS_X,
		options: [
			{
				text: "`%left '+'`",
				correct: true,
				why: "With `E '+' E` on the stack and `+` next, the rule and the token have the same precedence, and `%left` makes the parser reduce: `(X+X)+X`."
			},
			{
				text: "`%right '+'`",
				correct: false,
				why: 'The precedences are the same and right associative, so the parser shifts, which gives `X+(X+X)`.'
			},
			{
				text: '`%start E`',
				correct: false,
				why: 'It only names the start symbol; the conflict is still resolved by shifting, which gives `X+(X+X)`.'
			},
			{
				text: '`%token PLUS`',
				correct: false,
				why: "It declares a token that the rules do not use and gives `'+'` no precedence, so Bison still shifts."
			},
			{
				text: "`%left 'X'`",
				correct: false,
				why: "The rule `E : E '+' E` has the precedence of its last terminal, `'+'`, which still has none, so Bison still shifts."
			}
		],
		cite: { deck: '16', slide: 12 },
		explanation:
			"Bison resolves a shift/reduce conflict by shifting, which parses `X+X+X` as `X+(X+X)`, but an associativity declaration overrides this. Only `%left '+'` turns the choice into a reduction of `E '+' E` when `+` follows, which gives `(X+X)+X`.",
		group: 'sdt-conflicts-slides',
		tool: 'sdt'
	},
	{
		id: 'sdt-conflict-kinds',
		kind: 'select',
		topic: 'sdt',
		prompt:
			'Bison is run on each of the two grammar files below; neither has any declarations. Select every true statement.',
		code: TWO_CONFLICT_FILES,
		options: [
			{
				text: 'For file 1, Bison reports a shift/reduce conflict.',
				correct: true,
				why: "`X+X+X` has two possible parses: with `E '+' E` on the stack and `+` next, the parser can reduce or shift."
			},
			{
				text: 'For file 2, Bison reports a reduce/reduce conflict.',
				correct: true,
				why: "After `X` the parser can reduce by `A : 'X'` or by `B : 'X'`."
			},
			{
				text: 'In the conflict of file 1, one of the two possible parses completes a rule and the other does not.',
				correct: true,
				why: "That is how the slides describe a shift/reduce conflict: the reduction completes `E '+' E`, the shift does not."
			},
			{
				text: 'The conflict of file 2 occurs because the same token could complete two different rules.',
				correct: true,
				why: "That is the slides' description of a reduce/reduce conflict: `X` can be an `A` or a `B`."
			},
			{
				text: 'The parser Bison generates for file 1 parses `X+X+X` as `(X+X)+X`.',
				correct: false,
				why: 'Bison resolves the conflict by shifting, which gives `X+(X+X)`.'
			},
			{
				text: 'Bison resolves the conflict of file 2 by shifting.',
				correct: false,
				why: 'Both choices are reductions; after `X` there is nothing to shift.'
			},
			{
				text: "The slides' remedy for file 2 is an associativity declaration.",
				correct: false,
				why: 'The slides call the grammar ambiguous and say to rewrite it.'
			},
			{
				text: 'Because of its conflict, Bison generates no parser for file 1.',
				correct: false,
				why: 'Bison reports the number of conflicts and resolves this one by shifting; a parser is generated all the same.'
			}
		],
		cite: { deck: '16', slide: [12, 13] },
		explanation:
			'Bison reports the number of shift/reduce and reduce/reduce conflicts. File 1 has a shift/reduce conflict (one parse completes a rule, one does not), which Bison resolves by shifting: `X+(X+X)`. File 2 has a reduce/reduce conflict (the same token could complete two different rules); its grammar is ambiguous and is to be rewritten.',
		group: 'sdt-conflicts-slides',
		tool: 'sdt'
	},
	{
		id: 'sdt-if-tree-slide',
		kind: 'select',
		topic: 'sdt',
		prompt:
			'For the grammar below and the input `if (E1) if (E2) S1 else S2`, the slides show the parse stack `$ … if (E1) if (E2) S1` with `else` as the next token, and draw the tree below as the result of what Bison does at that point. Select every true statement.',
		code: IF_TREE,
		options: [
			{
				text: 'The tree results from shifting `else` at the point shown.',
				correct: true,
				why: 'Bison resolves with a shift; `else S2` then completes `if (E2) S1 else S2`.'
			},
			{
				text: 'In the tree, `S2` is the else part of the `if` whose condition is `E2`.',
				correct: true,
				why: 'The inner `if` has the three children `E2`, `S1` and `S2`.'
			},
			{
				text: 'Of the two possible parses of this input, the one that reduces `if (E2) S1` to `S` at that point makes `S2` the else part of the `if` whose condition is `E1`.',
				correct: true,
				why: 'After that reduction the stack holds `if (E1) S`, and `else S2` completes the rule with `else` for the outer `if`.'
			},
			{
				text: 'For Bison to act as it does at that point, `else` must have been given a precedence declaration.',
				correct: false,
				why: "The shift is Bison's default for a shift/reduce conflict; it needs no declaration."
			},
			{
				text: 'The tree drawn is the parse tree of the input: its leaves, read from left to right, spell the input.',
				correct: false,
				why: 'Its leaves are `E1`, `E2`, `S1` and `S2`; the parentheses and `else` are not in it, and no node is labeled `S`.'
			},
			{
				text: 'The two actions possible at the point shown make a reduce/reduce conflict.',
				correct: false,
				why: 'One is a shift (of `else`) and the other a reduction (by `S → if (E) S`): a shift/reduce conflict.'
			},
			{
				text: 'The tree has a node for each `if` and none for a parenthesis or for `else`.',
				correct: true,
				why: 'Its nodes are the two `if` nodes and the leaves `E1`, `E2`, `S1` and `S2`.'
			}
		],
		cite: { deck: '16', slide: 14 },
		explanation:
			'With `if (E1) if (E2) S1` on the stack and `else` next, the parser can reduce `if (E2) S1` to `S` or shift `else`. Bison resolves with a shift, so `else S2` goes with the inner `if`. The tree drawn is a syntax tree, an `if` node over its condition and its statements, without the parentheses, the `else` token and the non-terminals that a parse tree has.',
		group: 'sdt-dangling-else',
		tool: 'sdt'
	},
	{
		id: 'sdt-else-precedence-rules',
		kind: 'select',
		topic: 'sdt',
		prompt:
			'The dangling-else grammar of the slides is `S → if E then S | if E then S else S | OTHER`. With `if E then S` on top of the parse stack and `else` as the next token, the parser could reduce by `S → if E then S` or shift `else`. Select every statement about Bison that agrees with the slides.',
		options: [
			{
				text: 'By default, the precedence of the rule `S → if E then S` is that of `then`, its last terminal.',
				correct: true,
				why: 'The precedence of a rule is that of its last terminal.'
			},
			{
				text: 'Declaring `else` with higher precedence than `then` eliminates the conflict.',
				correct: true,
				why: 'That is the answer the slides give to how the conflict can be eliminated.'
			},
			{
				text: 'With `else` declared higher than `then`, the parser shifts `else`, because the input terminal has higher precedence than the rule.',
				correct: true,
				why: 'A shift/reduce conflict is resolved with a shift if the input terminal has higher precedence than the rule.'
			},
			{
				text: 'With no precedence declared for the rule or for `else`, the parser reduces by `S → if E then S`.',
				correct: false,
				why: 'With no precedence declared for either rule or terminal the conflict is resolved with a shift, the default shift action.'
			},
			{
				text: 'With `then` and `else` declared together on one `%left` line, the parser shifts `else`.',
				correct: false,
				why: 'In that case the precedences are the same and left associative; a shift needs them to be the same and right associative, so the parser reduces.'
			},
			{
				text: 'Overuse of precedence declarations can end in unexpected parse trees.',
				correct: true,
				why: 'The slides warn of exactly this and advise against overusing the declarations.'
			},
			{
				text: '`bison -v Parser.yy -o Parser.cc` outputs the DFA to the file `Parser.output`.',
				correct: true,
				why: 'That is how the slides ask Bison to output the DFA.'
			}
		],
		cite: { deck: '15', slide: [19, 28] },
		explanation:
			'A rule has the precedence of its last terminal, here `then`. A shift/reduce conflict is resolved with a shift if no precedence is declared for either rule or terminal, if the input terminal has higher precedence than the rule, or if the precedences are the same and right associative. So `else` above `then`, or no declaration at all, gives the shift. The slides warn that overusing precedence declarations ends in unexpected parse trees, and `bison -v` outputs the DFA to `Parser.output`.',
		group: 'sdt-dangling-else',
		tool: 'conflicts'
	},
	{
		id: 'sdt-else-nesting',
		kind: 'fill',
		topic: 'sdt',
		prompt:
			'The grammar `S → if (E) S | if (E) S else S | other` is given to Bison without precedence declarations, so Bison resolves its shift/reduce conflict in its default way. The parser reads\n\n`if (E1) if (E2) if (E3) S1 else S2 else S3`\n\nName each `if` by its condition (`E1`, `E2` or `E3`). In the tree the parse yields, `else S2` belongs to the `if` with the condition [[1]], `else S3` belongs to the `if` with the condition [[2]], and the `if` with the condition [[3]] has no else part.',
		blanks: [
			{ label: 'The if of else S2', answer: 'E3', accept: ['(E3)'] },
			{ label: 'The if of else S3', answer: 'E2', accept: ['(E2)'] },
			{ label: 'The if without an else part', answer: 'E1', accept: ['(E1)'] }
		],
		cite: { deck: '16', slide: 14 },
		explanation:
			'Bison resolves the conflict with a shift. With `if (E3) S1` on top of the stack the first `else` is shifted, and `if (E3) S1 else S2` is reduced to `S`; with `if (E2) S` on top the second `else` is shifted as well. Each `else` goes with the nearest `if` that has none yet, so the input is grouped as `if (E1) { if (E2) { if (E3) S1 else S2 } else S3 }`.',
		group: 'sdt-dangling-else',
		tool: 'sdt'
	},
	{
		id: 'sdt-tree-node-count',
		kind: 'fill',
		topic: 'sdt',
		prompt:
			'The actions of the grammar file below build a syntax tree. The scanner sets `yylval.iVal` to the number each `NUM` writes, and the parser Bison generates reads `( 1 + 2 ) * 3`.\n\nThe parse tree of this input has [[1]] nodes labeled `E` and [[2]] leaves. During the parse the actions execute `new` [[3]] times, and the node created last is a [[4]] node (the name that follows `new`).',
		code: TREE_ACTIONS,
		blanks: [
			{ label: 'Nodes labeled E', answer: '6', match: 'number' },
			{ label: 'Leaves', answer: '7', match: 'number' },
			{ label: 'Executions of new', answer: '5', match: 'number' },
			{ label: 'Node created last', answer: 'Times' }
		],
		cite: { deck: '16', slide: 9 },
		explanation:
			'The parse tree has a leaf for each of the 7 tokens and an `E` for each of the 6 reductions: three by `E : NUM` and one each by the rules for `+`, the parentheses and `*`. The actions make a node in five of them: three `Const`, one `Plus` and one `Times`. The rule for the parentheses passes `$2` up, so the tree the actions build has no node for them, and its root, `Times`, is made by the last reduction.',
		tool: 'sdt'
	},
	{
		id: 'sdt-values-ready',
		kind: 'open',
		topic: 'sdt',
		prompt:
			"Calculator.yy has the rule `exp : exp '+' term { $$ = $1 + $3; }`. Explain why the values `$1` and `$3` are already computed when this action runs, and what becomes of the value that the action assigns to `$$`. Base the explanation on when the parser Bison generates calls an action.",
		answer:
			"The action is called when the parser reduces by the rule, before the left-hand side `exp` is pushed on the parse stack. The parser reduces only when the whole right-hand side `exp '+' term` is on top of the stack, so the `exp` and the `term` of the right-hand side were pushed by earlier reductions, and the actions of those reductions set their values (the value of a token comes from the scanner through `yylval`). The value assigned to `$$` becomes the value of the `exp` that is pushed on the parse stack in place of the right-hand side; a later reduction with this `exp` in its right-hand side, if there is one, reads it as one of its `$n`.",
		rubric: [
			'The action is called when the parser reduces by the rule, before the left-hand side is pushed on the parse stack.',
			"At that moment the whole right-hand side `exp '+' term` is on top of the stack.",
			'The values of that `exp` and `term` were set by the actions of the earlier reductions that pushed them.',
			'`$$` becomes the value of the `exp` that is pushed on the parse stack in place of the right-hand side.'
		],
		cite: { deck: '16', slide: [8, 9] },
		explanation:
			'An action is called before the LHS is pushed on the parse stack, that is, at the reduction by its rule. A bottom-up parser reduces a rule only after everything in its right-hand side has been shifted or reduced, so every `$n` is ready, and `$$` travels up with the left-hand side.',
		group: 'sdt-action-timing'
	},
	{
		id: 'sdt-dangling-else-conflict',
		kind: 'open',
		topic: 'sdt',
		prompt:
			'For the grammar `S → if (E) S | if (E) S else S | other` Bison reports a shift/reduce conflict. Explain, for the input `if (E1) if (E2) S1 else S2`, at which point of the parse two actions are possible and what each of them would do, which one Bison takes, and to which `if` the `else` belongs as a result.',
		answer:
			'The two actions are possible when `if (E1) if (E2) S1` is on the parse stack and `else` is the next token. The parser could reduce `if (E2) S1` to `S` by the rule without `else`, which would leave `else S2` to the outer `if`, the one with the condition `E1`. Or it could shift `else` and go on with the rule `S → if (E) S else S` for the inner `if`. Bison resolves a shift/reduce conflict with a shift, so `else S2` belongs to the inner `if`, the one with the condition `E2`: the tree is an `if` over `E1` and an `if` with the children `E2`, `S1` and `S2`.',
		rubric: [
			'The two actions are possible when `if (E1) if (E2) S1` is on the stack and `else` is the next token.',
			'A reduction would turn `if (E2) S1` into `S` by `S → if (E) S`, and `else S2` would then go with the outer `if`.',
			'A shift of `else` goes on with the rule `S → if (E) S else S` for the inner `if`.',
			'Bison shifts, so `else S2` belongs to the inner `if`, the one with the condition `E2`.'
		],
		cite: { deck: '16', slide: 14 },
		explanation:
			'The slides show the parse stack `$ … if (E1) if (E2) S1` with `else` next and state that Bison resolves with a shift; the tree drawn has `S2` as the third child of the inner `if`.',
		group: 'sdt-dangling-else',
		tool: 'sdt'
	},
	{
		id: 'sdt-tree-from-actions',
		kind: 'open',
		topic: 'sdt',
		prompt:
			"A grammar file declares `%parse-param { TreePtr& syntaxTree }`, its first rule is `program : cmpdStmt { syntaxTree = $1; }`, and it has the slides' rule\n\n`cmpdStmt: LBRACE localDecls stmtList RBRACE { $$ = new TreeNode (StmtK, CmpdK, $2, $3); }`\n\nExplain how the syntax tree of a whole input comes about during the parse and how it reaches the caller of `yyparse`. Say also in what the node that this action builds differs from the parse-tree node for `cmpdStmt`.",
		answer:
			'Each action runs when its rule is reduced and makes a node the value `$$` of the left-hand side of the rule. The children of the node are `$2` and `$3`, the values of `localDecls` and `stmtList`, which are the subtrees that earlier reductions built; so the tree grows from the leaves up, and its root is made last. When the parser reduces by the first rule, the action stores the root in `syntaxTree`, the parameter of `yyparse` that `%parse-param` declares, and the caller finds the tree there. The parse-tree node for `cmpdStmt` has four children, one for each symbol of the right-hand side; the node built here has only the two subtrees, and `LBRACE` and `RBRACE` are left out.',
		rubric: [
			'An action runs when its rule is reduced and makes the new node the value (`$$`) of the left-hand side.',
			'`$2` and `$3` are the values of `localDecls` and `stmtList`, subtrees built by earlier reductions, so the tree is built from the leaves up and its root last.',
			'The action of the first rule stores the root in `syntaxTree`, the parameter of `yyparse` declared with `%parse-param`, where the caller finds it.',
			'The parse-tree node for `cmpdStmt` has four children, `LBRACE` and `RBRACE` among them; the node built has only the two subtrees.'
		],
		cite: { deck: '16', slide: [7, 9] },
		explanation:
			'The value of each symbol is set by the action of the rule that is reduced to it, and `$n` hands the values of the right-hand side to the action, so a node made with `new` can take the subtrees below it as children. `%parse-param { TreePtr& syntaxTree }` is the parser parameter through which the finished tree leaves `yyparse`.'
	}
];
