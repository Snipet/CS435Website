import type { Question } from '$lib/components/exam/types';

/** The bool functions of the limited parser for E → T | T + E, in the slides' layout. */
const FUNCTIONS_T_FIRST = [
	'bool match (TOKEN tok) { return *next++ == tok; }',
	'',
	'bool E1 () { return T (); }',
	'bool E2 () { return T () && match (PLUS) && E (); }',
	'',
	'bool E () { TOKEN* save = next; return E1 ()',
	'                                    || (next = save, E2 ()); }',
	'bool T1 () { return match (INT); }',
	'bool T2 () { return match (INT) && match (TIMES) && T (); }',
	'bool T3 () { return match (OPEN) && E () && match (CLOSE); }',
	'',
	'bool T () { TOKEN* save = next; return T1 ()',
	'                                    || (next = save, T2 ())',
	'                                    || (next = save, T3 ()); }'
].join('\n');

/** The same functions for E → T + E | T: the two productions of E change places. */
const FUNCTIONS_PLUS_FIRST = [
	'bool match (TOKEN tok) { return *next++ == tok; }',
	'',
	'bool E1 () { return T () && match (PLUS) && E (); }',
	'bool E2 () { return T (); }',
	'',
	'bool E () { TOKEN* save = next; return E1 ()',
	'                                    || (next = save, E2 ()); }',
	'bool T1 () { return match (INT); }',
	'bool T2 () { return match (INT) && match (TIMES) && T (); }',
	'bool T3 () { return match (OPEN) && E () && match (CLOSE); }',
	'',
	'bool T () { TOKEN* save = next; return T1 ()',
	'                                    || (next = save, T2 ())',
	'                                    || (next = save, T3 ()); }'
].join('\n');

/** A predictive parser for E → T [ + E ], T → ( E ) | a [ * T ]. */
const PREDICTIVE_PARSER = [
	'main () {',
	'  // E $',
	'  E ();',
	"  if (token == '$')",
	"    match ('$');",
	'  else',
	'    error ("main");',
	'}',
	'',
	'// E -> T [ + E ]',
	'E () {',
	'  T ();',
	"  if (token == '+') {",
	"    match ('+');",
	'    E ();',
	'  }',
	'}',
	'',
	'// T -> ( E ) | a [ * T ]',
	'T () {',
	"  if (token == '(') {",
	"    match ('(');",
	'    E ();',
	"    match (')');",
	'  }',
	"  else if (token == 'a') {",
	"    match ('a');",
	"    if (token == '*') {",
	"      match ('*');",
	'      T ();',
	'    }',
	'  }',
	'  else',
	'    error ("T");',
	'}'
].join('\n');

/** The function that builds the AST for E → T { + T }. */
const AST_LOOP = [
	'Node*',
	'E () {',
	'  Node* tree = T ();',
	"  while (token == '+') {",
	"    match ('+');",
	"    Node* plus = makeNode ('+');",
	'    plus->left  = tree;',
	'    plus->right = T ();',
	'    tree = plus;',
	'  }',
	'  return tree;',
	'}'
].join('\n');

/** The left-factored expression grammar and its LL(1) parsing table. */
const DECK_TABLE = [
	'E → T X            T → ( E ) | int Y',
	'X → + E | ε        Y → * T | ε',
	'',
	'     int     *      +      (        )      $',
	'T    int Y                 ( E )',
	'E    T X                   T X',
	'X                   + E             ε      ε',
	'Y            * T    ε               ε      ε'
].join('\n');

export const questions: Question[] = [
	// ───────────────────────── recursive descent with backtracking ─────────────────────────
	{
		id: 'top-down-backtrack-search-rules',
		kind: 'select',
		topic: 'top-down',
		group: 'top-down-backtrack-search',
		prompt:
			'Recursive descent with backtracking, as the slides run it on `( int )` and on `int * int`. Select every statement that is true of this parser.',
		options: [
			{
				text: 'It starts with the start symbol and tries the productions of a non-terminal in the order in which the grammar writes them.',
				correct: true,
				why: 'The slides start with the top-level non-terminal and try its rules in order.'
			},
			{
				text: 'After a mismatch, the children added by the most recent choice are removed, the input pointer goes back to where that alternative started, and the next production of that non-terminal, if it has one, is tried.',
				correct: true,
				why: 'This is the backtrack step that follows every mismatch on the slides.'
			},
			{
				text: 'When every production of a non-terminal has failed, the search goes back to the choice made before it, if there is one, removes the children added there, and tries the next production of that earlier non-terminal, if it has one.',
				correct: true,
				why: 'On `int * int` the slides exhaust the choices for T2 and T1 and then backtrack to the choice for E0, whose next production is tried.'
			},
			{
				text: 'After a mismatch, the next production is tried from the token that did not match: the input pointer never moves back.',
				correct: false,
				why: 'The pointer goes back to where the failed alternative started: on `int * int`, `T → int` matches `int`, `+` then fails against `*`, and `T → int * T` starts at the first `int` again.'
			},
			{
				text: 'A token can be matched, given back by backtracking, and matched again later in the same parse.',
				correct: true,
				why: 'On `int * int` the first `int` is matched under `T → int`, given back after the mismatch at `*`, and matched again under `T → int * T`.'
			},
			{
				text: 'On `int * int` with `E → T + E | T` and `T → ( E ) | int | int * T`, the production `T → int` is tried more than once.',
				correct: true,
				why: 'It is tried for T1 and for T2 under `E → T + E`, and again for both under `E → T`: four times.'
			},
			{
				text: 'On `( int )` with `E → T | T + E` and `T → int | int * T | ( E )`, the first production tried for `T` is `T → ( E )`, because `(` is the next token.',
				correct: false,
				why: 'The parser does not look at the next token to choose: it tries `T → int` and `T → int * T` first, and each ends in a mismatch at `(`.'
			},
			{
				text: 'The input is accepted when the tree is complete and the input pointer is past the last token.',
				correct: true,
				why: 'The parse ends with "End of input, accept"; a complete tree with tokens left over is not accepted.'
			}
		],
		cite: { deck: '11', slide: [5, 20] },
		explanation:
			'The parser tries the rules in the order written, without looking at the next token to choose one. On a mismatch it undoes the most recent choice: the children are removed, the input pointer goes back to where that alternative started, and the next production is tried. A non-terminal with no production left sends the search back to the choice before it, and only a complete tree at the end of the input is accepted. Because backtracking gives tokens back, the same token and the same production can be tried several times.',
		tool: 'rd-backtracking'
	},
	{
		id: 'top-down-backtrack-count-tries',
		kind: 'fill',
		topic: 'top-down',
		group: 'top-down-backtrack-search',
		prompt:
			'Recursive descent with backtracking, as on the slides, parses the input `a b b` with the grammar below. The productions of a non-terminal are tried in the order written, and a complete tree with tokens left over is treated like a mismatch.\n\nCount a production each time it is tried, also when it is tried again after backtracking. Until the input is accepted, [[1]] productions are tried in total. The production tried right after the first mismatch is [[2]] (write it like `S → a B`). Counting also the matches that backtracking undoes later, the message `Match! Advance input.` appears [[3]] times.',
		code: 'S → a B c | a B\nB → b | b b',
		blanks: [
			{ label: 'Productions tried', answer: '6', match: 'number' },
			{
				label: 'Production tried after the first mismatch',
				answer: 'B → b b',
				match: 'code',
				wide: true
			},
			{ label: 'Number of matches', answer: '8', match: 'number' }
		],
		cite: { deck: '11', slide: [17, 20] },
		explanation:
			'Tried in order: `S → a B c`, `B → b` (mismatch: `c` is not `b`), `B → b b` (mismatch: `c` against the end of the input), then the choices for B are exhausted and the search goes back to S: `S → a B`, `B → b` (the last `b` is left over), `B → b b`, accept. That is 6 tries. `a` is matched once under each production of S and `b` 1 + 2 times under each, which makes 2 + 6 = 8 matches.',
		tool: 'rd-backtracking'
	},
	{
		id: 'top-down-limited-accepted-inputs',
		kind: 'select',
		topic: 'top-down',
		group: 'top-down-limited-functions',
		prompt:
			"The functions below are written, in the manner of the slides' (limited) recursive descent parser, for the grammar `E → T + E | T`, `T → int | int * T | ( E )`: one function per production, numbered in the order written, and one per non-terminal. `INT`, `TIMES`, `PLUS`, `OPEN` and `CLOSE` are the tokens `int`, `*`, `+`, `(` and `)`. `next` points to the next token, and a comparison at the end of the token stream fails. An input is accepted when `E ()` returns true **and** `next` then points to the end of the token stream.\n\nSelect every input that is accepted.",
		code: FUNCTIONS_PLUS_FIRST,
		options: [
			{
				text: '`int * int`',
				correct: false,
				why: '`T1 ()` matches `int`, so `T ()` returns true without calling `T2 ()`; `E1 ()` fails at `*`, `E2 ()` succeeds, and `E ()` returns true with `* int` left over.'
			},
			{
				text: '`( int * int )`',
				correct: false,
				why: 'Inside the parentheses `E ()` returns true after the first `int`; `match (CLOSE)` then meets `*`, so `T3 ()` fails, no production of T is left, and the outermost `E ()` returns false.'
			},
			{
				text: '`int + int * int`',
				correct: false,
				why: 'The inner `E ()` succeeds on the second `int` alone, so the outer `E ()` returns true with `* int` left over.'
			},
			{
				text: '`int * ( int )`',
				correct: false,
				why: '`T ()` returns true after `int`, as for `int * int`; `* ( int )` is left over.'
			},
			{
				text: '`( int ) + int`',
				correct: true,
				why: '`T3 ()` matches `( int )`, `match (PLUS)` succeeds, and the inner `E ()` matches the last `int` through `E2 ()`: `next` is at the end of the stream.'
			}
		],
		cite: { deck: '11', slide: [33, 34] },
		explanation:
			'`T ()` returns as soon as `T1 ()` succeeds, so at an `int` that is followed by `*`, `T2 ()`, the function for `int * T`, is never called: the parser cannot backtrack once a production is successful. The four inputs with `*` are sentences of the grammar and are rejected all the same. `( int ) + int` uses `int * T` nowhere, and because `E1 ()`, the function for `T + E`, is called before `E2 ()`, the tokens `+ int` are not left over.',
		tool: 'rd-backtracking'
	},
	{
		id: 'top-down-limited-rejects-sentence',
		kind: 'open',
		topic: 'top-down',
		group: 'top-down-limited-functions',
		prompt:
			"The slides' (limited) recursive descent parser for `E → T | T + E`, `T → int | int * T | ( E )` consists of the functions below. `next` points to the next token, and an input is accepted when `E ()` returns true and `next` then points to the end of the token stream.\n\n`int * int` is a sentence of the grammar. Explain, by following the calls, why these functions reject it, and state the limitation of the parser that this shows.",
		code: FUNCTIONS_T_FIRST,
		answer:
			'`E ()` calls `E1 ()`, which calls `T ()`. `T ()` calls `T1 ()` first; `T1 ()` matches the first `int` and returns true, so `T ()` returns true at once and `T2 ()`, the function for `int * T`, is never called. `E1 ()` and then `E ()` return true while `next` points at `*`: the tokens `* int` are left over, so the input is not accepted. Nothing can go back into `T ()` to try `T2 ()`: the parser cannot backtrack once a production is successful.',
		rubric: [
			'`T ()` calls `T1 ()` first, and `T1 ()` succeeds by matching the first `int`.',
			'Because `T1 ()` succeeded, `T ()` returns true without calling `T2 ()` (`int * T`), and `E1 ()` and `E ()` return true as well.',
			'`next` then points at `*`, not at the end of the token stream (`* int` is left over), so the input is rejected.',
			'The limitation: once a production has been successful, the parser cannot backtrack to try another production of that non-terminal.'
		],
		cite: { deck: '11', slide: 33 },
		explanation:
			'The function of a non-terminal returns as soon as one of its productions succeeds and is never entered again to try the next one. With `T → int` written before `T → int * T`, the longer production is never reached on an input that starts with `int`.',
		tool: 'rd-backtracking'
	},

	// ───────────────────────── left recursion and its removal ─────────────────────────
	{
		id: 'top-down-remove-left-recursion',
		kind: 'fill',
		topic: 'top-down',
		group: 'top-down-left-recursion-rewrite',
		prompt:
			"Left recursion is removed from the grammar `B → B or id | not B | id` by the slides' general rule, with a new non-terminal `B’` (it may be typed `B'`) and without EBNF. Keep the alternatives in the order in which the original grammar writes them, and fill in the three right-hand sides.",
		code: 'B  → [[1]] | [[2]]\nB’ → [[3]] | ε',
		blanks: [
			{ label: 'First alternative of B', answer: 'not B B’', match: 'code', wide: true },
			{ label: 'Second alternative of B', answer: 'id B’', match: 'code', wide: true },
			{ label: 'First alternative of B’', answer: 'or id B’', match: 'code', wide: true }
		],
		cite: { deck: '11', slide: 26 },
		explanation:
			'The grammar has the form `S → S α1 | β1 | β2` with α1 = `or id`, β1 = `not B` and β2 = `id`. The rule rewrites it as `S → β1 S’ | β2 S’` and `S’ → α1 S’ | ε`, which gives `B → not B B’ | id B’` and `B’ → or id B’ | ε`. The `B` in `not B` is not at the left end of its alternative, so it stays as it is.',
		tool: 'll1'
	},
	{
		id: 'top-down-left-recursive-grammars',
		kind: 'select',
		topic: 'top-down',
		prompt:
			'As the slides define it, a grammar is left-recursive when it has a non-terminal `V` with `V →+ V α` for some string `α`. Select every grammar that is left-recursive.',
		options: [
			{
				text: '`S → S a | b`',
				correct: true,
				why: '`S → S a` is itself a derivation `S →+ S a`.'
			},
			{
				text: '`S → a S | b`',
				correct: false,
				why: '`S` comes back only after the token `a`: the recursion is on the right.'
			},
			{
				text: '`S → A a | b` and `A → S c | d`',
				correct: true,
				why: '`S → A a → S c a`, so `S →+ S c a` although no production starts with its own left-hand side.'
			},
			{
				text: '`S → c A | b` and `A → S a | d`',
				correct: false,
				why: '`S → c A → c S a` and `A → S a → c A a` both put the token `c` in front: neither non-terminal derives a string that starts with itself.'
			},
			{
				text: '`S → A S b | c` and `A → a | ε`',
				correct: true,
				why: 'With `A → ε`, `S → A S b → S b`, so `S →+ S b`.'
			},
			{
				text: '`E → T + E | T` and `T → int | ( E )`',
				correct: false,
				why: 'The productions of `E` start with `T`, and those of `T` start with a token, so no derivation from `E` or `T` reaches a string that starts with the same non-terminal.'
			},
			{
				text: '`A → B c`, `B → C d | e` and `C → A f | g`',
				correct: true,
				why: '`A → B c → C d c → A f d c`, so `A →+ A f d c`.'
			}
		],
		cite: { deck: '11', slide: [23, 27] },
		explanation:
			'A production `V → V α` is the direct case. The definition asks only for a derivation of one or more steps, so it also covers recursion through other non-terminals (`S → A α`, `A → S β` gives `S →+ S β α`) and through a non-terminal that derives ε in front of `V`. A non-terminal that returns only after a token has been produced is not left-recursive.',
		tool: 'rd-predictive'
	},
	{
		id: 'top-down-rewrite-same-strings',
		kind: 'select',
		topic: 'top-down',
		group: 'top-down-left-recursion-rewrite',
		prompt:
			"The grammar `S → S a | b` generates `b` followed by zero or more `a`. Select every grammar below that generates exactly the same strings **and** is not left-recursive. As in the slides' EBNF, `{ α }` is zero or more `α` and `[ α ]` is an optional `α`.",
		options: [
			{
				text: '`S → b S’` and `S’ → a S’ | ε`',
				correct: true,
				why: "This is the slides' rewrite with right recursion, `S → β S’` and `S’ → α S’ | ε`, with β = `b` and α = `a`."
			},
			{
				text: '`S → b { a }`',
				correct: true,
				why: 'It is the form `β { α }`: `b` followed by zero or more `a`.'
			},
			{
				text: '`S → a S | b`',
				correct: false,
				why: 'It generates zero or more `a` followed by `b`: the `a` stand on the wrong side.'
			},
			{
				text: '`S → b [ a ]`',
				correct: false,
				why: 'An optional `a` gives only `b` and `b a`.'
			},
			{
				text: '`S → b S’` and `S’ → S’ a | ε`',
				correct: false,
				why: 'It generates the same strings, but `S’ → S’ a` is left-recursive.'
			},
			{
				text: '`S → b S’` and `S’ → a S’`',
				correct: false,
				why: 'Without `S’ → ε` the recursion of `S’` never ends, so `S` derives no string of terminals at all.'
			},
			{
				text: '`S → { a } b`',
				correct: false,
				why: 'The repetition stands before `b`, so the `a` come first.'
			},
			{
				text: '`S → b | b A` and `A → a | a A`',
				correct: true,
				why: "`S` gives `b` alone or `b` followed by one or more `a`, and `A` is right-recursive: the same strings and no left recursion, although it is not the grammar the slides' rule produces."
			}
		],
		cite: { deck: '11', slide: [24, 25] },
		explanation:
			'`S → S α | β` generates all strings of the form `β { α }`; here that is `b { a }`. The rewrite with right recursion is `S → β S’`, `S’ → α S’ | ε`. The question asks for two properties only, the same strings and no left recursion, so any grammar with both is selected and a grammar with only one of them is not.',
		tool: 'rd-predictive'
	},
	{
		id: 'top-down-left-recursion-loop',
		kind: 'open',
		topic: 'top-down',
		group: 'top-down-left-recursion-rewrite',
		prompt:
			"A recursive-descent parser has a function `V ()` for the non-terminal of `V → V a | b`. Explain what goes wrong when `V ()` uses the production `V → V a`, and how the slides' rewrite `V → b V’`, `V’ → a V’ | ε` avoids the problem while generating the same strings.",
		answer:
			'To parse a V by `V → V a` the function first has to parse a V, so `V ()` calls `V ()` before any token has been matched. The new call is in the same situation, with the same next token, and makes the same call again, so the calls never end (with backtracking, the tree grows down its left edge without end). `V → V a | b` generates `b` followed by zero or more `a`. In the rewrite, `V ()` first matches `b`, and `V’ ()` calls itself only after it has matched an `a`, so every recursive call comes after a token has been consumed, and `V’ → ε` ends the repetition. The strings are still `b` followed by zero or more `a`.',
		rubric: [
			'With `V → V a`, `V ()` calls `V ()` (the tree expands V again) before any token has been matched.',
			'The inner call sees the same input position and does the same thing, so the recursion never ends.',
			'The rewritten grammar still generates `b` followed by zero or more `a`.',
			'In the rewrite the recursion is on the right: `V’` recurs only after the token `a` has been matched, and `V’ → ε` ends it.'
		],
		cite: { deck: '11', slide: [23, 24] },
		explanation:
			'A left-recursive rule makes the parser call the same function again with the input pointer where it was, since no token is matched in between. `S → S α | β` generates `β { α }`, and `S → β S’`, `S’ → α S’ | ε` generates the same strings with right recursion, which is not a problem for recursive descent.',
		tool: 'rd-predictive'
	},

	// ───────────────────────── recursive descent with prediction ─────────────────────────
	{
		id: 'top-down-one-token-prediction',
		kind: 'select',
		topic: 'top-down',
		prompt:
			'A recursive-descent parser with prediction uses lookahead as the rule determiner and never backtracks. Suppose it looks at one token only: the next token has to determine which alternative of a rule to use, whether to parse an optional part `[ … ]`, and whether to parse a repeated part `{ … }` once more. Each grammar below is a whole grammar, and the input ends after a string of its first non-terminal. Select every grammar for which this one token of lookahead is always enough.',
		options: [
			{
				text: '`S → a S b | c`',
				correct: true,
				why: '`a` selects `a S b` and `c` selects `c`.'
			},
			{
				text: '`S → a b | a c`',
				correct: false,
				why: 'Both alternatives start with `a`.'
			},
			{
				text: '`L → id { + id }`',
				correct: true,
				why: 'The repeated part is parsed again on `+` and left at the end of the input.'
			},
			{
				text: '`L → { id + } id`',
				correct: false,
				why: '`id` can start the repeated part and can also come right after it, so one token cannot tell whether to repeat.'
			},
			{
				text: '`A → B c | d` and `B → d | e`',
				correct: false,
				why: '`d` can start `B c` (through `B → d`) and is also the alternative `d`.'
			},
			{
				text: '`S → id [ = S ]`',
				correct: true,
				why: 'The optional part is parsed on `=` and skipped at the end of the input.'
			},
			{
				text: '`S → T c | a` and `T → S b | b`',
				correct: false,
				why: '`S → T c → S b c`, so the grammar is left-recursive through `T`, and `a` can start both `T c` (through `T → S b → a b`) and the alternative `a`.'
			}
		],
		cite: { deck: '11', slide: 36 },
		explanation:
			'Lookahead is the rule determiner (one or more tokens), and backtracking is not needed if the grammar is suitable. One token fails when two alternatives can begin with the same token, as in `E → T + E | T`, or when a token that can start a part in brackets can also follow it. `L → id { + id }` and `L → { id + } id` generate the same strings, and only the first is suitable.',
		tool: 'rd-predictive'
	},
	{
		id: 'top-down-predictive-trace-calls',
		kind: 'fill',
		topic: 'top-down',
		prompt:
			'The parser below is written, in the manner of the slides, for `E → T [ + E ]` and `T → ( E ) | a [ * T ]`. `token` is the next token of the input, a successful `match` moves on to the token after it, a call of `error` ends the parse, and every input ends with `$`.\n\nOn the input `a * ( a + a ) $`, `E ()` is called [[1]] times and `T ()` is called [[2]] times. On `a a $`, the function that calls `error` is [[3]]. On `a + * a $`, the function that calls `error` is [[4]].',
		code: PREDICTIVE_PARSER,
		blanks: [
			{ label: 'Calls of E ()', answer: '3', match: 'number' },
			{ label: 'Calls of T ()', answer: '4', match: 'number' },
			{ label: 'Function that calls error on a a $', answer: 'main', accept: ['main ()'] },
			{ label: 'Function that calls error on a + * a $', answer: 'T', accept: ['T ()'] }
		],
		cite: { deck: '11', slide: 37 },
		explanation:
			'On `a * ( a + a ) $`, main calls E, which calls T; this T matches `a` and `*` and calls T, which matches `(` and calls E; that E calls T for `a`, matches `+` and calls E, which calls T for the last `a`: E three times, T four times. On `a a $`, T matches the first `a` and returns, E returns because the token is not `+`, and main finds `a` where it tests for `$`. On `a + * a $`, E matches `+` and calls E, whose T finds `*`, which is neither `(` nor `a`.',
		tool: 'rd-predictive'
	},
	{
		id: 'top-down-ast-loop-shape',
		kind: 'select',
		topic: 'top-down',
		prompt:
			'The slides build the AST for `E → T { + T }` with the function below. Suppose `T ()` matches one number and returns a leaf node for it, and the input is `1 + 2 + 3 $`. Select every statement that is true of the call `E ()` on this input.',
		code: AST_LOOP,
		options: [
			{
				text: "`makeNode ('+')` is called twice.",
				correct: true,
				why: 'The body of the loop runs once for each `+` of the input.'
			},
			{
				text: 'The node returned is the `+` node that was made last.',
				correct: true,
				why: '`tree = plus` ends every pass of the loop, so `tree` is the newest `+` node when the loop is left.'
			},
			{
				text: 'The left child of the node returned is a `+` node whose children are the leaves `1` and `2`.',
				correct: true,
				why: 'The second pass sets `plus->left = tree`, and `tree` is then the node made for `1 + 2`.'
			},
			{
				text: 'The tree groups the input as `1 + ( 2 + 3 )`.',
				correct: false,
				why: 'It groups it as `( 1 + 2 ) + 3`: the loop makes `+` left associative.'
			},
			{
				text: '`E ()` calls itself once for each `+`.',
				correct: false,
				why: '`E ()` only calls `T ()`; the repetition is a loop, not a recursive call.'
			},
			{
				text: 'With `if` in place of `while`, `E ()` would return the same tree.',
				correct: false,
				why: 'The body would run once: `E ()` would return the tree of `1 + 2` and leave `+ 3` unread.'
			}
		],
		cite: { deck: '11', slide: 40 },
		explanation:
			'Each pass makes a new `+` node whose left child is the tree built so far and whose right child is the next operand, so the tree grows to the left: `( 1 + 2 ) + 3`. This keeps the left associativity that the left-recursive `E → E + T | T` implies, after its left recursion has been removed with EBNF.',
		tool: 'rd-predictive'
	},

	// ───────────────────────── First and Follow ─────────────────────────
	{
		id: 'top-down-first-sets',
		kind: 'fill',
		topic: 'top-down',
		prompt:
			'For the grammar below, give each First set as the slides define it (`ε` is a member when the argument derives `ε`). Write a set as a list of its members separated by commas; `ε` may be typed `epsilon`.',
		code: 'S → A B c | d\nA → a A | ε\nB → b B | C\nC → x | ε',
		blanks: [
			{ label: 'First( B )', answer: 'b, x, ε', match: 'set' },
			{ label: 'First( S )', answer: 'a, b, x, c, d', match: 'set' },
			{ label: 'First( B c )', answer: 'b, x, c', match: 'set' }
		],
		cite: { deck: '12', slide: 20 },
		explanation:
			'First(A) = { a, ε } and First(C) = { x, ε }. `B → b B` gives `b` and `B → C` gives all of First(C), so First(B) = { b, x, ε }. For `S → A B c`: First(A) – { ε } = { a }; A derives ε, so First(B) – { ε } = { b, x } is added; B derives ε, so `c` is added, and `c` stops the rule, so ε is not a member. With `S → d`, First(S) = { a, b, x, c, d }, and by the same steps First( B c ) = { b, x, c }.',
		tool: 'll1'
	},
	{
		id: 'top-down-follow-sets',
		kind: 'fill',
		topic: 'top-down',
		prompt:
			'For the grammar below, whose start symbol is `P`, give each Follow set as the slides define it, with `$` for the end of the input. Write a set as a list of its members separated by commas.',
		code: 'P → D S\nD → var id D | ε\nS → id = E S | ε\nE → num | ( E )',
		blanks: [
			{ label: 'Follow( D )', answer: 'id, $', match: 'set' },
			{ label: 'Follow( S )', answer: '$', match: 'set' },
			{ label: 'Follow( E )', answer: 'id, ), $', match: 'set' }
		],
		cite: { deck: '12', slide: 22 },
		explanation:
			'Follow(P) = { $ }. In `P → D S`, First(S) – { ε } = { id } is added to Follow(D), and since S derives ε so is Follow(P): Follow(D) = { id, $ }. S stands at the end of `P → D S` and of `S → id = E S`, so Follow(S) = { $ }. In `S → id = E S`, E is followed by S, which gives `id` and, since S derives ε, Follow(S) = { $ }; `E → ( E )` adds `)`: Follow(E) = { id, ), $ }.',
		tool: 'll1'
	},

	// ───────────────────────── the LL(1) table and the table-driven parse ─────────────────────────
	{
		id: 'top-down-table-epsilon-entries',
		kind: 'select',
		topic: 'top-down',
		prompt:
			"The LL(1) parsing table of the grammar below is built by the slides' rule. Select every entry that holds the right-hand side `ε`.",
		code: 'S → id A | ( S B )\nA → = S | ε\nB → + S B | ε',
		options: [
			{
				text: '`[A, )]`',
				correct: true,
				why: '`)` ∈ Follow(A): B can derive ε, so `)` can come right after S, and A ends `S → id A`.'
			},
			{
				text: '`[A, +]`',
				correct: true,
				why: '`+` ∈ Follow(A): in `( S B )` the S can end with A, and B can start with `+`.'
			},
			{
				text: '`[A, $]`',
				correct: true,
				why: '`$` ∈ Follow(S), and A stands at the end of `S → id A`.'
			},
			{
				text: '`[A, =]`',
				correct: false,
				why: 'It holds `= S`, from First( = S ); `=` is not in Follow(A).'
			},
			{
				text: '`[A, id]`',
				correct: false,
				why: '`id` is neither in First( = S ) nor in Follow(A): the entry is blank.'
			},
			{
				text: '`[B, )]`',
				correct: true,
				why: 'Follow(B) = { ) }: B is always followed by the `)` of `S → ( S B )`.'
			},
			{
				text: '`[B, +]`',
				correct: false,
				why: 'It holds `+ S B`, from First( + S B ); `+` is not in Follow(B).'
			},
			{
				text: '`[B, $]`',
				correct: false,
				why: '`$` is not in Follow(B) = { ) }: the entry is blank.'
			},
			{
				text: '`[S, )]`',
				correct: false,
				why: 'No production of S derives ε, so its row is filled from First sets only: `id` and `(`.'
			},
			{
				text: '`[S, $]`',
				correct: false,
				why: '`$` ∈ Follow(S), but Follow is used only for a production whose right-hand side derives ε, and S has none: the entry is blank.'
			}
		],
		cite: { deck: '12', slide: [24, 25] },
		explanation:
			'A production `A → α` goes in the columns of First(α), and in the columns of Follow(A) only if α derives ε. Follow(S) = { ), +, $ }, Follow(A) = Follow(S) because A ends `S → id A`, and Follow(B) = { ) }. So `A → ε` is in `[A, )]`, `[A, +]` and `[A, $]`, and `B → ε` is in `[B, )]`.',
		tool: 'll1'
	},
	{
		id: 'top-down-not-ll1-other-case',
		kind: 'select',
		topic: 'top-down',
		prompt:
			"The grammar below is **not** LL(1). Select every statement that is true of it and of its LL(1) parsing table, built by the slides' rule.",
		code: 'S → a A b | c\nA → b A | ε',
		options: [
			{
				text: 'It is ambiguous.',
				correct: false,
				why: 'Its sentences are `c` and `a` followed by one or more `b`, and each has exactly one parse tree: the last `b` comes from S, the others from A.'
			},
			{
				text: 'It is left-recursive.',
				correct: false,
				why: '`A → b A` is right-recursive, and S does not recur at all.'
			},
			{
				text: 'Two productions of one non-terminal start with the same symbol, so it is not left-factored.',
				correct: false,
				why: '`a A b` and `c` start differently, and so do `b A` and ε.'
			},
			{
				text: '`A → b A` and `A → ε` are both placed in `[A, b]`.',
				correct: true,
				why: '`b` ∈ First( b A ), and `b` ∈ Follow(A) because of `S → a A b`.'
			},
			{
				text: '`A → ε` is placed in `[A, $]`.',
				correct: false,
				why: 'Follow(A) = { b }: A is always followed by the `b` of `S → a A b`, never by the end of the input.'
			},
			{
				text: '`S → a A b` and `S → c` are both placed in one entry.',
				correct: false,
				why: 'First( a A b ) = { a } and First( c ) = { c } share no token.'
			}
		],
		cite: { deck: '12', slide: 26 },
		explanation:
			'G is not LL(1) if any entry is multiply defined. That happens if G is ambiguous, left-recursive or not left-factored, and in other cases as well; this grammar is one of the other cases. `[A, b]` holds `b A` because `b` ∈ First( b A ) and `ε` because `b` ∈ Follow(A).',
		tool: 'll1'
	},
	{
		id: 'top-down-ll1-trace-rows',
		kind: 'fill',
		topic: 'top-down',
		group: 'top-down-ll1-parse',
		prompt:
			"The slides' LL(1) parsing table is shown below with its grammar. The parser runs on `( int ) + int $`. Each row of the trace shows the stack (top first, `$` at the bottom), the rest of the input, and the action; the first row is `E $`, `( int ) + int $`, `T X`.\n\nWrite a stack as its symbols separated by spaces, top first. The stack of the row that follows the match of `(` is [[1]]. The stack of the first row whose input is `) + int $` is [[2]]. The stack of the first row whose input is `+ int $` is [[3]]. Counting the first row and the `ACCEPT` row, the trace has [[4]] rows.",
		code: DECK_TABLE,
		blanks: [
			{ label: 'Stack after ( is matched', answer: 'E ) X $', match: 'sequence', wide: true },
			{
				label: 'Stack on the first row with input ) + int $',
				answer: 'Y X ) X $',
				match: 'sequence',
				wide: true
			},
			{
				label: 'Stack on the first row with input + int $',
				answer: 'X $',
				match: 'sequence',
				wide: true
			},
			{ label: 'Number of rows', answer: '17', match: 'number' }
		],
		cite: { deck: '12', slide: [11, 12] },
		explanation:
			'The stacks, row by row: `E $`, `T X $`, `( E ) X $`, then after the match `E ) X $`, `T X ) X $`, `int Y X ) X $`, `Y X ) X $` (input `) + int $`), `X ) X $`, `) X $`, `X $` (input `+ int $`), `+ E $`, `E $`, `T X $`, `int Y X $`, `Y X $`, `X $`, `$`. That is 11 rows that replace a non-terminal, 5 that match a token, and the `ACCEPT` row: 17.',
		tool: 'll1'
	},
	{
		id: 'top-down-ll1-algorithm-steps',
		kind: 'select',
		topic: 'top-down',
		group: 'top-down-ll1-parse',
		prompt:
			'The table-driven LL(1) parsing algorithm of the slides keeps a stack and a pointer `next` into the input, which ends with `$`. Select every statement that is true of this algorithm.',
		options: [
			{
				text: 'The stack initially holds the start symbol on top of `$`.',
				correct: true,
				why: 'The algorithm initializes the stack as `< S $ >`, with its top on the left.'
			},
			{
				text: 'With a non-terminal `N` on top, the parser looks up `T[N, *next]` and replaces `N` by the right-hand side found there, with the first symbol of that right-hand side on top.',
				correct: true,
				why: 'For `T[N, *next] = Y1 … Yn` the stack `< N, rest >` becomes `< Y1 … Yn rest >`.'
			},
			{
				text: 'Replacing a non-terminal by a right-hand side advances `next` by one token.',
				correct: false,
				why: '`next` advances only when a terminal on top of the stack is matched.'
			},
			{
				text: 'With a terminal `t` on top, the parser pops `t` and advances `next` when `t` is the next token, and reports an error otherwise.',
				correct: true,
				why: 'This is the case `< t, rest >`: `if t == *next ++ then stack ← < rest > else error ()`.'
			},
			{
				text: 'With a terminal `t` on top, the parser looks up the entry `T[t, *next]`.',
				correct: false,
				why: 'The rows of the table are non-terminals; a terminal is compared with the next token directly.'
			},
			{
				text: 'When `T[N, *next]` is blank, the parser pops `N` and goes on.',
				correct: false,
				why: 'A blank entry is an error.'
			},
			{
				text: 'An entry `ε` pops the non-terminal and pushes nothing, and `next` does not move.',
				correct: true,
				why: 'The right-hand side has no symbols, so `< N, rest >` becomes `< rest >`, as in the rows with the action `ε`.'
			},
			{
				text: 'The parser builds a rightmost derivation in reverse.',
				correct: false,
				why: 'That is a bottom-up (LR) parser; the second L of LL(1) stands for a leftmost derivation.'
			},
			{
				text: 'After a mismatch the parser returns to the table entry used last and takes another production from it.',
				correct: false,
				why: 'There is no backtracking: an entry of an LL(1) table holds one right-hand side, and a mismatch is an error.'
			}
		],
		cite: { deck: '12', slide: [7, 11] },
		explanation:
			'LL(1) stands for a left-to-right scan, a leftmost derivation and 1 token of lookahead. The stack starts as `< S $ >`. A non-terminal on top is replaced by the right-hand side in `T[N, *next]` without reading input (a blank entry is an error); a terminal on top must equal the next token, and is then popped while `next` advances. The loop runs until the stack is empty.',
		tool: 'll1'
	},
	{
		id: 'top-down-left-recursion-table-conflict',
		kind: 'open',
		topic: 'top-down',
		group: 'top-down-left-recursion-rewrite',
		prompt:
			"The grammar `L → L + id | id` is left-recursive. Using First sets and the slides' rule for filling the LL(1) parsing table, explain why its table has a multiply defined entry. Then describe the table of the grammar once the left recursion is removed as `L → id L’`, `L’ → + id L’ | ε`, and say whether that grammar is LL(1).",
		answer:
			'`L → L + id` goes in the columns of First( L + id ) = First(L) = { id }, and `L → id` goes in the columns of First( id ) = { id }. Both productions land in `[L, id]`, so the entry is multiply defined and the grammar is not LL(1): with `id` as the next token the parser cannot tell which production to use. After the rewrite, `L → id L’` is in `[L, id]`, `L’ → + id L’` is in `[L’, +]` because First( + id L’ ) = { + }, and `L’ → ε` is in `[L’, $]` because Follow(L’) = { $ }. No entry holds two productions, so the rewritten grammar is LL(1).',
		rubric: [
			'First( L + id ) = First(L) = { id }, so `L → L + id` is placed in column `id`.',
			'`L → id` is placed in column `id` as well, so `[L, id]` holds two productions (is multiply defined).',
			'After the rewrite, `[L, id]` holds `id L’`, `[L’, +]` holds `+ id L’`, and `[L’, $]` holds `ε` (Follow(L’) = { $ }).',
			'No entry of the rewritten table is multiply defined, so the rewritten grammar is LL(1).'
		],
		cite: { deck: '12', slide: [24, 26] },
		explanation:
			'Every string derived through `L → L + id` starts with the `id` that `L → id` also starts with, so the two productions meet in `[L, id]`: G is not LL(1) if G is left recursive. In the table of the rewritten grammar `[L, id]`, `[L’, +]` and `[L’, $]` each hold one production, so no entry is multiply defined.',
		tool: 'll1'
	},
	{
		id: 'top-down-deck-table-reasons',
		kind: 'select',
		topic: 'top-down',
		group: 'top-down-ll1-parse',
		prompt:
			"The slides' left-factored grammar is `E → T X`, `X → + E | ε`, `T → ( E ) | int Y`, `Y → * T | ε`. Select every true statement about its LL(1) parsing table.",
		options: [
			{
				text: '`[E, int]` holds `T X` because `int` ∈ First( T X ).',
				correct: true,
				why: '`E → T X` goes in the columns of First( T X ) = { (, int }.'
			},
			{
				text: '`[Y, +]` holds `ε` because `+` ∈ Follow(Y).',
				correct: true,
				why: '`Y → ε` goes in the columns of Follow(Y) = { +, ), $ }.'
			},
			{
				text: '`[X, +]` holds `ε` because `+` ∈ Follow(X).',
				correct: false,
				why: 'Follow(X) = { ), $ }; `[X, +]` holds `+ E`, from First( + E ) = { + }.'
			},
			{
				text: '`[E, *]` is blank because `*` is not in First( T X ) and E does not derive ε.',
				correct: true,
				why: 'No production of E can be used with `*` as the next token: a blank entry, which is a parse error.'
			},
			{
				text: '`[Y, $]` holds `ε` because `$` ∈ Follow(Y).',
				correct: true,
				why: 'Y can stand at the end of a sentence, as in `int`, where `T → int Y` is followed by `X → ε`.'
			}
		],
		cite: { deck: '12', slide: [8, 9] },
		explanation:
			'A production goes in the columns of the First set of its right-hand side, and an ε-production in the columns of the Follow set of its left-hand side. Follow(Y) = { +, ), $ } and Follow(X) = { ), $ }: `+` can follow Y, since X can start with `+` after `T → int Y`, but `+` cannot follow X.',
		tool: 'll1'
	},
	{
		id: 'top-down-table-avoids-ebnf',
		kind: 'choice',
		topic: 'top-down',
		prompt:
			'For recursive descent with prediction the slides left-factor `E → T + E | T` as `E → T [ + E ]`. For the table-driven LL(1) parser they write `E → T X`, `X → + E | ε` instead. Which reason do the slides give for avoiding EBNF there?',
		options: [
			{
				text: 'The right-hand sides of the productions must not contain meta-characters.',
				correct: true,
				why: 'The table holds right-hand sides that are plain strings of grammar symbols, so the optional part becomes a new non-terminal with an ε-production.'
			},
			{
				text: '`E → T [ + E ]` is ambiguous, and an ambiguous grammar is not LL(1).',
				correct: false,
				why: 'The grammar with the bracket is not ambiguous; the slides write their predictive parser for it.'
			},
			{
				text: '`E → T [ + E ]` is left-recursive.',
				correct: false,
				why: 'E recurs at the right end, after `+`; right recursion is okay.'
			},
			{
				text: 'EBNF brackets can write a repetition but not an optional part.',
				correct: false,
				why: '`[ α ]` is an optional α and `{ α }` is a repetition.'
			}
		],
		cite: { deck: '12', slide: [5, 6] },
		explanation:
			'For the table the grammar is left-factored and its left recursion removed without EBNF, because right-hand sides must not contain meta-characters. `A → α β | α γ` becomes `A → α A’`, `A’ → β | γ`, and a rest that is empty becomes ε: `E → T X`, `X → + E | ε`.',
		tool: 'll1'
	}
];
