import type { Question } from '$lib/components/exam/types';

/** A grammar written for the bank: token names in capitals, four non-terminals. */
const PROGRAM_GRAMMAR = [
	'Prog → Prog Stmt | Stmt',
	'Stmt → ID = Expr | print Expr',
	'Expr → Expr + Term | Term',
	'Term → ID | NUM | ( Expr )'
].join('\n');

/** Ambiguity, Precedence, Associativity & Top-Down Parsing, slide 11. */
const DANGLING_ELSE = ['E → if E then E', '  | if E then E else E', '  | OTHER'].join('\n');

/** Same deck, slide 3. */
const AMBIGUOUS = 'E → E + E | E * E | ( E ) | int';

/** Same deck, slides 8 and 10. */
const CASCADE = ['E → E + T | T', 'T → T * F | F', 'F → int | ( E )'].join('\n');

/** Introduction to Parsing, slides 12, 13 and 15. */
const ARITHMETIC = ['E → int', 'E → E + E', 'E → E * E', 'E → ( E )'].join('\n');

/** Two independent chains under one start production. */
const TWO_CHAINS = ['S → A B', 'A → a A | a', 'B → b B | b'].join('\n');

export const questions: Question[] = [
	{
		id: 'grammars-cfg-four-tuple',
		kind: 'select',
		topic: 'grammars',
		prompt:
			'On the slides a context-free grammar is a four-tuple `G = (N, T, S, P)`. Select every statement that is true by that definition.',
		options: [
			{
				text: '`S` is an element of `N`.',
				correct: true,
				why: 'The start symbol is one of the non-terminals.'
			},
			{
				text: 'The left-hand side of every production in `P` is a single non-terminal.',
				correct: true,
				why: 'A production is written for one non-terminal `E ∈ N`: `E → ε` or `E → Y1 Y2 … Yn`.'
			},
			{
				text: 'A production may have `ε` as its right-hand side.',
				correct: true,
				why: '`E → ε` is one of the two forms a production takes.'
			},
			{
				text: 'A right-hand side may hold terminals and non-terminals together.',
				correct: true,
				why: 'Each symbol `Yi` of a right-hand side is taken from `N ∪ T`.'
			},
			{
				text: '`P` may hold several productions with the same left-hand side.',
				correct: true,
				why: '`P` is a set of productions with no limit per non-terminal; the arithmetic grammar of the slides has four for `E`.'
			},
			{
				text: 'Every right-hand side holds at least one terminal.',
				correct: false,
				why: 'A right-hand side may be `ε` or hold non-terminals only, since each `Yi` is in `N ∪ T`.'
			},
			{
				text: '`T` is the set of strings that the grammar generates.',
				correct: false,
				why: '`T` is the set of terminals; the strings of terminals that `S` derives form the language `L(G)`.'
			}
		],
		cite: { deck: '09', slide: 14 },
		explanation:
			'A context-free grammar consists of a set of non-terminals `N`, a set of terminals `T`, a start symbol `S` that is a non-terminal, and a set of productions `P`. For a non-terminal `E ∈ N`, a production is either `E → ε` or `E → Y1 Y2 … Yn` where each `Yi` is in `N ∪ T`.',
		group: 'grammars-tuple-instance',
		tool: 'grammar'
	},
	{
		id: 'grammars-tuple-of-grammar',
		kind: 'fill',
		topic: 'grammars',
		prompt:
			'Write out the four-tuple `(N, T, S, P)` of this grammar. A symbol is a non-terminal exactly when it is the left-hand side of a production, and every other symbol is a terminal. The start symbol is the left-hand side of the first production. `|` separates alternatives, each of which is a production of its own.\n\n`N` = [[1]] (a set of symbols)\n\n`T` = [[2]] (a set of symbols)\n\n`S` = [[3]] (one symbol)\n\nNumber of productions in `P`: [[4]]',
		code: PROGRAM_GRAMMAR,
		blanks: [
			{ label: 'N', answer: '{ Prog, Stmt, Expr, Term }', match: 'set', wide: true },
			{ label: 'T', answer: '{ ID, =, print, +, NUM, (, ) }', match: 'set', wide: true },
			{ label: 'S', answer: 'Prog' },
			{ label: 'Number of productions in P', answer: '9', match: 'number' }
		],
		cite: { deck: '09', slide: [14, 15] },
		explanation:
			'The left-hand sides are `Prog`, `Stmt`, `Expr` and `Term`, so these four form `N`. `ID` and `NUM` have no production: they are terminals, like `=`, `print`, `+`, `(` and `)`, which makes seven. `S` is `Prog`, and counting every alternative gives 2 + 2 + 2 + 3 = 9 productions.',
		group: 'grammars-tuple-instance',
		tool: 'grammar'
	},
	{
		id: 'grammars-dangling-else-tuple',
		kind: 'select',
		topic: 'grammars',
		prompt:
			'The slides give this grammar for conditionals. A symbol is a non-terminal exactly when it is the left-hand side of a production, and `|` separates the alternatives of one non-terminal. Select every statement that is true of the four-tuple `(N, T, S, P)` of the grammar.',
		code: DANGLING_ELSE,
		options: [
			{
				text: '`P` holds three productions, each with `E` on its left-hand side.',
				correct: true,
				why: 'Each of the three alternatives of `E` is a production of its own.'
			},
			{
				text: '`P` holds one production, because the grammar has one left-hand side.',
				correct: false,
				why: 'Alternatives separated by `|` are separate productions with the same left-hand side.'
			},
			{
				text: '`OTHER` is an element of `N`, because it is written in capital letters.',
				correct: false,
				why: '`OTHER` is never a left-hand side, so it is a terminal; the spelling does not decide.'
			},
			{
				text: '`|` is an element of `T`.',
				correct: false,
				why: '`|` is the notation that separates alternatives, not a symbol of the grammar.'
			},
			{
				text: '`T` has exactly three elements: `if`, `then` and `else`.',
				correct: false,
				why: '`OTHER` is a terminal too: `T = { if, then, else, OTHER }`.'
			},
			{
				text: '`E` is an element of both `N` and `T`, because it also occurs on right-hand sides.',
				correct: false,
				why: 'Non-terminals occur on right-hand sides as well; `E` has productions, so it is in `N` only.'
			}
		],
		cite: { deck: '09', slide: 26 },
		explanation:
			'`N = { E }`, `T = { if, then, else, OTHER }` and `S = E`. Each alternative is a production of its own, as `S → 0 | 1` on the slides stands for `S → 0` and `S → 1`, so `P` holds the three productions `E → if E then E`, `E → if E then E else E` and `E → OTHER`. `OTHER` has no production, so it is a terminal although it is written in capitals.',
		group: 'grammars-tuple-instance',
		tool: 'grammar'
	},
	{
		id: 'grammars-language-membership',
		kind: 'select',
		topic: 'grammars',
		prompt:
			'Select every string that is in `L(G)` for this grammar, whose start symbol is `List`. The grammar uses no EBNF: `{` and `}` are terminals.',
		code: [
			'List → List ; Stmt | Stmt',
			'Stmt → id = Expr | { List }',
			'Expr → Expr + id | id'
		].join('\n'),
		options: [
			{
				text: '`{ id = id } ; id = id`',
				correct: true,
				why: 'A block `{ List }` is a `Stmt`, so it can be the first statement of a `List` of two.'
			},
			{
				text: '`{ id = id ; { id = id } }`',
				correct: true,
				why: 'The `List` inside the outer braces is two statements joined by `;`, the second one a block.'
			},
			{
				text: '`id = id ;`',
				correct: false,
				why: '`;` comes only from `List → List ; Stmt`, which puts a `Stmt` after it.'
			},
			{
				text: '`{ id = id ; }`',
				correct: false,
				why: 'The `;` inside the braces has no `Stmt` after it, and `List → List ; Stmt` always puts one there.'
			},
			{
				text: '`{ }`',
				correct: false,
				why: 'A `List` derives at least one `Stmt`; no production has `ε` as its right-hand side.'
			},
			{
				text: '`id = id = id`',
				correct: false,
				why: 'An `Expr` derives `id`s joined by `+` only, so no second `=` can follow.'
			},
			{
				text: '`{ id = id } id = id`',
				correct: false,
				why: 'Two statements of a `List` are always separated by `;`.'
			},
			{
				text: '`id = Expr`',
				correct: false,
				why: '`List →* id = Expr`, but `Expr` is a non-terminal: this is a sentential form, and `L(G)` holds strings of terminals only.'
			}
		],
		cite: { deck: '09', slide: 22 },
		explanation:
			'`L(G)` is the set of strings of terminals that the start symbol derives. Here a `List` is one or more `Stmt` separated, not ended, by `;`; a `Stmt` is `id = Expr` or a `List` in braces; an `Expr` is one or more `id` joined by `+`.',
		tool: 'grammar'
	},
	{
		id: 'grammars-ones-then-zero',
		kind: 'select',
		topic: 'grammars',
		prompt:
			'A leftmost derivation replaces the leftmost non-terminal in every step, and a rightmost derivation the rightmost one. Select every statement that is true of this grammar from the slides.',
		code: ['S → 1 A', 'A → 0 | 1 A'].join('\n'),
		options: [
			{
				text: '`1 1` is in `L(G)`.',
				correct: false,
				why: 'The only way to remove `A` is `A → 0`, so every string of the language ends in `0`.'
			},
			{
				text: '`0` is in `L(G)`.',
				correct: false,
				why: 'The only production of `S` puts a `1` first.'
			},
			{
				text: '`L(G)` is finite.',
				correct: false,
				why: '`A → 1 A` can be applied any number of times: `1 0`, `1 1 0`, `1 1 1 0`, …'
			},
			{
				text: '`L(G)` is the language of the regular expression `1*0`.',
				correct: false,
				why: '`1*0` also matches `0`; the language of the grammar is that of `11*0`.'
			},
			{
				text: 'The grammar is ambiguous.',
				correct: false,
				why: 'Each string of the language has a single derivation, hence a single parse tree.'
			},
			{
				text: 'Every derivation from `S` is a leftmost derivation and a rightmost derivation at once.',
				correct: true,
				why: 'A sentential form that still holds a non-terminal is `S` or some `1`s followed by `A`, so the one non-terminal a step replaces is the leftmost and the rightmost.'
			}
		],
		cite: { deck: '09', slide: 27 },
		explanation:
			'A derivation is `S → 1 A`, then `A → 1 A` any number of times, then `A → 0`, so the language is that of `11*0`. Every sentential form holds at most one non-terminal: a string has one derivation, which is leftmost and rightmost at once, and one parse tree.',
		tool: 'grammar'
	},
	{
		id: 'grammars-unbalanced-parenthesis',
		kind: 'open',
		topic: 'grammars',
		prompt:
			'With the productions of this grammar read as rewrite rules, the slides state that `( int ) )` cannot be obtained from `E` by any sequence of replacements. Explain why no derivation can produce it.',
		code: ARITHMETIC,
		answer:
			'`E → ( E )` is the only production that holds a parenthesis, and each time it is applied it adds one `(` together with one `)`. The other three productions add none. So every sentential form derived from `E` has as many `(` as `)`, and `( int ) )` has one `(` and two `)`.',
		rubric: [
			'`E → ( E )` is the only production that adds parentheses.',
			'Each use of it adds exactly one `(` and one `)`, so every sentential form has equally many of the two.',
			'`( int ) )` has one `(` and two `)`, so no derivation reaches it.'
		],
		cite: { deck: '09', slide: 13 },
		explanation:
			'The argument is an invariant of the replacements: the start string `E` has as many `(` as `)`, namely none, and every production keeps the two numbers equal. A string in which they differ is therefore not in the language.',
		tool: 'grammar'
	},
	{
		id: 'grammars-step-arrows',
		kind: 'select',
		topic: 'grammars',
		prompt:
			'Between two strings of grammar symbols the slides write `→` for one derivation step, in which one non-terminal is replaced by the right-hand side of one of its productions, `→*` for zero or more steps and `→+` for one or more steps. Select every statement that is true for this grammar.',
		code: ['S → a S b | A', 'A → c A | ε'].join('\n'),
		options: [
			{
				text: '`S →* S`',
				correct: true,
				why: 'Zero steps lead from a string to itself.'
			},
			{
				text: '`S →+ S`',
				correct: false,
				why: 'A first step gives `a S b` or `A`; no later step removes the terminals or brings `S` back alone.'
			},
			{
				text: '`S → ε`',
				correct: false,
				why: 'There is no production `S → ε`; it takes the two steps `S → A → ε`.'
			},
			{
				text: '`S →+ ε`',
				correct: true,
				why: '`S → A → ε` is two steps.'
			},
			{
				text: '`a S b → a A b`',
				correct: true,
				why: 'One step with the production `S → A`; the rest of the string stays as it is.'
			},
			{
				text: '`a S b → a b`',
				correct: false,
				why: 'It takes two steps, `a S b → a A b → a b`, and `→` is exactly one.'
			},
			{
				text: '`a S b →* a b`',
				correct: true,
				why: '`a S b → a A b → a b`.'
			},
			{
				text: '`S → a A b`',
				correct: false,
				why: 'Two steps are needed: `S → a S b → a A b`.'
			},
			{
				text: '`A →* c c`',
				correct: true,
				why: '`A → c A → c c A → c c`, the last step with `A → ε`.'
			},
			{
				text: '`a A b →* a c c`',
				correct: false,
				why: 'A step replaces a non-terminal only, so the terminal `b` stays in every string derived from `a A b`.'
			}
		],
		cite: { deck: '09', slide: [19, 20] },
		explanation:
			'One step replaces a single non-terminal by the right-hand side of one of its productions and leaves the rest of the string as it is. `→*` allows zero steps, so every string derives itself; `→+` needs at least one. In this grammar `S` reaches `ε`, and `a S b` reaches `a b`, only through `A`, in two steps.',
		tool: 'grammar'
	},
	{
		id: 'grammars-rightmost-select',
		kind: 'select',
		topic: 'grammars',
		prompt:
			'A derivation is a **rightmost** derivation when every one of its steps replaces the rightmost non-terminal of the sentential form it is applied to. Select every sequence below that is a rightmost derivation in this grammar.',
		code: ['S → A B | c S | d', 'A → a A | a', 'B → b B | b'].join('\n'),
		options: [
			{
				text: '`S → c S → c c S → c c d`',
				correct: true,
				why: 'Each sentential form holds one non-terminal, so each step replaces the rightmost one (which is also the leftmost).'
			},
			{
				text: '`S → A B → A b → a A b → a a b`',
				correct: true,
				why: '`B` is replaced while it is the rightmost non-terminal; after that `A` is the only one left.'
			},
			{
				text: '`S → c S → c A B → c A b → c a b`',
				correct: true,
				why: 'In `c A B` the step replaces `B`, the rightmost non-terminal; every other form holds a single non-terminal.'
			},
			{
				text: '`S → A B → A b B → A b b → a b b`',
				correct: true,
				why: 'Both steps on `B` are taken before `A` is replaced, and `B` stands to the right of `A`.'
			},
			{
				text: '`S → A B → a B → a b`',
				correct: false,
				why: 'The second step replaces `A` in `A B` although `B` stands to its right: this is the leftmost derivation.'
			},
			{
				text: '`S → A B → a A B → a A b → a a b`',
				correct: false,
				why: 'The second step replaces `A` in `A B`, which is not the rightmost non-terminal; with its third step on `B` the derivation is neither leftmost nor rightmost.'
			},
			{
				text: '`S → A B → A b → a a b`',
				correct: false,
				why: 'The last step would replace `A` by `a a`, which is not a right-hand side of `A`: the sequence is not a derivation.'
			}
		],
		cite: { deck: '09' },
		explanation:
			'Check each step against the sentential form before it. A form with a single non-terminal can be continued in one place only, so such a step is rightmost and leftmost at once. In `A B` a rightmost step must replace `B`, and `A → a A → a a` takes two steps, not one.',
		tool: 'grammar'
	},
	{
		id: 'grammars-rightmost-forms',
		kind: 'fill',
		topic: 'grammars',
		prompt:
			'Under the grammar stands the **rightmost** derivation of `not id and ( id )`, which has seven steps. Fill in its three missing sentential forms.',
		code: [
			'S → S and B | B',
			'B → not B | ( S ) | id',
			'',
			'S → S and B → [[1]] → S and ( B ) → [[2]] → [[3]]',
			'  → not B and ( id ) → not id and ( id )'
		].join('\n'),
		blanks: [
			{ label: 'Sentential form after step 2', answer: 'S and ( S )', match: 'code', wide: true },
			{ label: 'Sentential form after step 4', answer: 'S and ( id )', match: 'code', wide: true },
			{ label: 'Sentential form after step 5', answer: 'B and ( id )', match: 'code', wide: true }
		],
		cite: { deck: '09' },
		explanation:
			'A rightmost derivation replaces the rightmost non-terminal in every step: `S → S and B → S and ( S ) → S and ( B ) → S and ( id ) → B and ( id ) → not B and ( id ) → not id and ( id )`. Everything to the right of `and` is finished before the `S` to its left is replaced.',
		tool: 'grammar'
	},
	{
		id: 'grammars-same-tree-leftmost',
		kind: 'fill',
		topic: 'grammars',
		prompt:
			'The grammar is from the slides; the derivation under it is neither leftmost nor rightmost. It defines one parse tree of `int + int * int`. Fill in the two missing sentential forms of the **leftmost** derivation that defines **the same** parse tree.\n\n`E` → [[1]] → [[2]] → `int + E * E` → `int + int * E` → `int + int * int`',
		code: [
			AMBIGUOUS,
			'',
			'E → E * E → E * int → E + E * int → int + E * int → int + int * int'
		].join('\n'),
		blanks: [
			{ label: 'Sentential form after step 1', answer: 'E * E', match: 'code', wide: true },
			{ label: 'Sentential form after step 2', answer: 'E + E * E', match: 'code', wide: true }
		],
		cite: { deck: '10', slide: 6 },
		explanation:
			'The derivation applies `E → E * E` first and later replaces the left `E` by `E + E`, so its tree has `*` at the root and `int + int` under the left child. A parse tree has exactly one leftmost derivation; for this tree it is `E → E * E → E + E * E → int + E * E → int + int * E → int + int * int`. The chain `E → E + E → int + E → int + E * E` reaches the same form `int + E * E`, but it begins the leftmost derivation of the other parse tree of the string, the one with `+` at the root.',
		group: 'grammars-ambiguity-and-derivations',
		tool: 'grammar'
	},
	{
		id: 'grammars-count-derivations',
		kind: 'fill',
		topic: 'grammars',
		prompt:
			'Consider the string `a a b b` and its derivations from `S` in this grammar. Two derivations are different when their sequences of sentential forms differ. Write each answer as a number in digits.\n\nThe string has [[1]] parse tree(s) and [[2]] different derivations. Each of these derivations has [[3]] steps, and [[4]] of them are mixed, that is, neither leftmost nor rightmost.',
		code: TWO_CHAINS,
		blanks: [
			{ label: 'Number of parse trees', answer: '1', match: 'number' },
			{ label: 'Number of derivations', answer: '6', match: 'number' },
			{ label: 'Steps in each derivation', answer: '5', match: 'number' },
			{ label: 'Number of mixed derivations', answer: '4', match: 'number' }
		],
		cite: { deck: '09' },
		explanation:
			'The one parse tree applies `S → A B`, then `A → a A` and `A → a` under `A`, and `B → b B` and `B → b` under `B`: five non-terminal nodes, so five steps in every derivation. After the first step, the two steps on the `A` side and the two on the `B` side can be interleaved in 6 ways. One of the six is the leftmost derivation and one the rightmost, which leaves 4 mixed ones.',
		group: 'grammars-tree-many-derivations',
		tool: 'grammar'
	},
	{
		id: 'grammars-tree-derivations',
		kind: 'select',
		topic: 'grammars',
		prompt:
			'Under the grammar stands the parse tree of `x x c y`. Select every statement that is true.',
		code: [
			'S → A c B',
			'A → x A | x',
			'B → y B | y',
			'',
			'          S',
			'        / | \\',
			'       A  c  B',
			'      / \\    |',
			'     x   A   y',
			'         |',
			'         x'
		].join('\n'),
		options: [
			{
				text: '`S → A c B → x A c B → x x c B → x x c y` defines this tree.',
				correct: true,
				why: 'It applies the four productions of the tree, always at the leftmost non-terminal.'
			},
			{
				text: '`S → A c B → A c y → x A c y → x x c y` defines this tree.',
				correct: true,
				why: 'It applies the same four productions at the same nodes, always at the rightmost non-terminal.'
			},
			{
				text: '`S → A c B → x A c B → x A c y → x x c y` defines this tree.',
				correct: true,
				why: 'The step on `B` comes between the two steps on the `A` side; the productions and their nodes are the same.'
			},
			{
				text: 'Every derivation that defines this tree has exactly four steps.',
				correct: true,
				why: 'A derivation applies one production for each non-terminal node, and the tree has four: `S`, `A`, `A` and `B`.'
			},
			{
				text: 'Exactly three different derivations define this tree.',
				correct: true,
				why: 'After `S → A c B`, the step `B → y` can come before, between or after the two steps on the `A` side.'
			}
		],
		cite: { deck: '09' },
		explanation:
			'A derivation defines a parse tree, and the tree does not record the order of the replacements: one tree can have many derivations. Here the three derivations differ only in where `B → y` falls among the steps `A → x A` and `A → x`, and each has one step for each of the four non-terminal nodes.',
		group: 'grammars-tree-many-derivations',
		tool: 'grammar'
	},
	{
		id: 'grammars-steps-per-tree',
		kind: 'choice',
		topic: 'grammars',
		prompt:
			'In this grammar from the slides, `int * int + int` has exactly one parse tree, and its leftmost derivation takes 8 steps. How many steps does its rightmost derivation take?',
		code: CASCADE,
		options: [
			{
				text: 'Exactly 8.',
				correct: true,
				why: 'Both derivations define the one parse tree and apply one production for each of its 8 non-terminal nodes.'
			},
			{
				text: 'Fewer than 8.',
				correct: false,
				why: 'The rightmost derivation applies the same productions as the leftmost one, in another order.'
			},
			{
				text: 'More than 8.',
				correct: false,
				why: 'The order of the replacements changes, not their number.'
			},
			{
				text: 'It cannot be told from what is given.',
				correct: false,
				why: 'It can: the number of steps is the number of non-terminal nodes of the tree, whatever the order of the replacements.'
			}
		],
		cite: { deck: '10', slide: 10 },
		explanation:
			'The leftmost and the rightmost derivation of a string with one parse tree both define that tree, and every derivation of a tree replaces each of its non-terminal nodes once. The tree of `int * int + int` has 8 such nodes: the root `E`; `E`, `T`, `T`, `F`, `F` over `int * int`; and `T`, `F` over the last `int`.',
		group: 'grammars-tree-many-derivations',
		tool: 'grammar'
	},
	{
		id: 'grammars-ambiguity-evidence',
		kind: 'select',
		topic: 'grammars',
		prompt:
			'Each statement gives one fact about a string `w` of terminals and a grammar `G`. Select every fact that, taken **alone**, shows that `G` is ambiguous as the slides define it.',
		options: [
			{
				text: '`w` has two different parse trees.',
				correct: true,
				why: 'This is the definition: more than one parse tree for some string.'
			},
			{
				text: '`w` has two different leftmost derivations.',
				correct: true,
				why: 'A parse tree has exactly one leftmost derivation, so two leftmost derivations are two parse trees.'
			},
			{
				text: '`w` has two different rightmost derivations.',
				correct: true,
				why: 'A parse tree has exactly one rightmost derivation as well.'
			},
			{
				text: '`w` has two different derivations.',
				correct: false,
				why: 'One parse tree can have many derivations, which differ only in the order of the replacements.'
			},
			{
				text: '`w` has a leftmost derivation and a rightmost derivation that are different sequences of sentential forms.',
				correct: false,
				why: 'The leftmost and the rightmost derivation of one parse tree differ as soon as a sentential form holds two non-terminals.'
			},
			{
				text: '`w` has a derivation that is neither leftmost nor rightmost.',
				correct: false,
				why: 'Such derivations exist for a single parse tree whenever its replacements can be interleaved.'
			},
			{
				text: 'Two productions with the same left-hand side are both applied in a derivation of `w`.',
				correct: false,
				why: 'In the rewritten expression grammar of the slides one parse tree applies `E → E + T` at one node and `E → T` at another; that says nothing about a second tree.'
			}
		],
		cite: { deck: '10', slide: 6 },
		explanation:
			'A grammar is ambiguous if it has more than one parse tree for some string; equivalently, some string has more than one leftmost derivation, or more than one rightmost derivation. Derivations in general do not count, because one parse tree has many derivations, among them its one leftmost and its one rightmost derivation.',
		group: 'grammars-ambiguity-and-derivations',
		tool: 'ambiguity'
	},
	{
		id: 'grammars-two-derivations-why',
		kind: 'open',
		topic: 'grammars',
		prompt:
			'A string `w` has two different derivations in a grammar `G`. Explain why this alone does **not** show that `G` is ambiguous. Then state what about the **leftmost** derivations of `w` would show it, and why that is enough.',
		answer:
			'A derivation fixes the order in which the non-terminals are replaced, and the parse tree it defines does not record that order. One parse tree therefore has many derivations in general, for example its leftmost and its rightmost derivation, and the two derivations of `w` may define the same tree. `G` is ambiguous if some string has more than one parse tree. `w` would show that by having two different leftmost derivations: each parse tree has exactly one leftmost derivation, so these would define two different parse trees of `w`.',
		rubric: [
			'Two derivations may differ only in the order of the replacements and then define the same parse tree.',
			'Ambiguity is defined by parse trees: more than one parse tree for some string.',
			'Two different leftmost derivations of `w` would show it.',
			'That is enough because each parse tree has exactly one leftmost derivation, so two different leftmost derivations define two different parse trees.'
		],
		cite: { deck: '10', slide: 6 },
		explanation:
			'The slides define ambiguity as more than one parse tree for some string and give the equivalent test of more than one leftmost derivation for some string. A derivation defines a parse tree, but one tree has many derivations, so two derivations in general prove nothing; two leftmost derivations do, because a tree has only one.',
		group: 'grammars-ambiguity-and-derivations',
		tool: 'ambiguity'
	},
	{
		id: 'grammars-count-parse-trees',
		kind: 'fill',
		topic: 'grammars',
		prompt:
			'Next to each string under the grammar, write the number of parse trees the string has in this grammar (0 for a string that is not in its language).',
		code: [
			'E → E - E | - E | id',
			'',
			'id - id - id      [[1]]',
			'- id - id         [[2]]',
			'id - - id         [[3]]',
			'- id - id - id    [[4]]'
		].join('\n'),
		blanks: [
			{ label: 'Parse trees of id - id - id', answer: '2', match: 'number' },
			{ label: 'Parse trees of - id - id', answer: '2', match: 'number' },
			{ label: 'Parse trees of id - - id', answer: '1', match: 'number' },
			{ label: 'Parse trees of - id - id - id', answer: '5', match: 'number' }
		],
		cite: { deck: '10', slide: 6 },
		explanation:
			'`id - id - id` has 2 trees (the root is the first or the second `-`), and so has `- id - id`: `( - id ) - id` or `- ( id - id )`. `id - - id` has only `id - ( - id )`. For `- id - id - id` the root is the unary `-` over `id - id - id` (2 trees), the first binary `-` (1 tree) or the second binary `-` with `- id - id` to its left (2 trees), 5 in all. A string with more than one parse tree makes the grammar ambiguous.',
		tool: 'ambiguity'
	},
	{
		id: 'grammars-cascade-reading',
		kind: 'select',
		topic: 'grammars',
		prompt:
			'Every string of the language of this grammar has exactly one parse tree. Below, a string **groups as** a parenthesized copy of itself when each added pair of parentheses encloses what a single node of its parse tree derives. An operator `op` is left-associative when `int op int op int` groups as `( int op int ) op int`, and right-associative when it groups as `int op ( int op int )`. An operator `p` has higher precedence than an operator `q` when `int p int q int` groups as `( int p int ) q int` and `int q int p int` groups as `int q ( int p int )`. Select every statement that is true **for this grammar**.',
		code: ['E → E * T | T', 'T → F + T | F', 'F → int | ( E )'].join('\n'),
		options: [
			{
				text: '`int + int * int` groups as `( int + int ) * int`.',
				correct: true,
				why: 'The `*` can only come from `E → E * T` at the root, and its left `E` derives `int + int` through `T → F + T`.'
			},
			{
				text: '`int * int + int` groups as `int * ( int + int )`.',
				correct: true,
				why: 'The root applies `E → E * T`, and the `T` to the right of `*` derives `int + int`.'
			},
			{
				text: '`int * int * int` groups as `( int * int ) * int`.',
				correct: true,
				why: '`E → E * T` is left-recursive: the left `E` derives `int * int`, and a `T` cannot derive a `*` outside parentheses.'
			},
			{
				text: '`int + int + int` groups as `( int + int ) + int`.',
				correct: false,
				why: '`T → F + T` is right-recursive: the `F` before the first `+` derives one `int`, so the string groups as `int + ( int + int )`.'
			},
			{
				text: '`+` has higher precedence than `*` (it binds tighter).',
				correct: true,
				why: '`+` is produced by `T`, lower in the cascade than `*`, so in a string that mixes the two without parentheses each `+` lies inside an operand of a `*`.'
			},
			{
				text: '`*` is right-associative.',
				correct: false,
				why: 'The recursion of `E → E * T` is on the left, which makes `*` left-associative.'
			},
			{
				text: '`+` is right-associative.',
				correct: true,
				why: 'The recursion of `T → F + T` is on the right.'
			},
			{
				text: '`( int * int ) + int` is not in the language.',
				correct: false,
				why: '`F → ( E )` makes a product in parentheses an operand of `+`: `T → F + T` with `F → ( E )`.'
			}
		],
		cite: { deck: '10', slide: [7, 10] },
		explanation:
			'A precedence cascade has one non-terminal per level, and the operator produced further from the start symbol binds tighter: here that is `+`, not `*`. The side of the recursion gives the associativity: `E → E * T` groups products to the left, `T → F + T` groups sums to the right. The slides use the same structure with `+` above `*` and both recursions on the left.',
		group: 'grammars-cascade-structure',
		tool: 'ambiguity'
	},
	{
		id: 'grammars-left-recursion-grouping',
		kind: 'open',
		topic: 'grammars',
		prompt:
			'In this grammar from the slides, `int + int + int` has only one parse tree, the one that groups the string as `( int + int ) + int`. Explain from the productions why the grouping `int + ( int + int )` has no parse tree, and name the associativity that the form of `E → E + T` gives `+`.',
		code: CASCADE,
		answer:
			'A `T` derives `T * F` or `F`, and an `F` derives `int` or `( E )`, so a `T` cannot derive a `+` that is outside parentheses. The root therefore cannot apply `E → T`, whose `T` would derive both `+`; it applies `E → E + T`. The grouping `int + ( int + int )` would need the `T` of that production, to the right of the root `+`, to derive `int + int`, which is impossible. The recursion of `E → E + T` is on the left, and that makes `+` left-associative.',
		rubric: [
			'A `T` (through `T * F`, `F`, `int`, `( E )`) cannot derive a `+` outside parentheses.',
			'The root cannot apply `E → T`, whose `T` would derive both `+`; it applies `E → E + T`.',
			'The grouping `int + ( int + int )` would need the `T` of the root’s `E → E + T` to derive `int + int`, which has a `+` outside parentheses.',
			'Names it: `E → E + T` is recursive on the left, which makes `+` left-associative.'
		],
		cite: { deck: '10', slide: [7, 10] },
		explanation:
			'The rewritten grammar enforces precedence of `*` over `+` and left associativity by its structure: sums are built by `E → E + T`, whose right operand is a `T` that holds no `+` outside parentheses, so further sums can only nest on the left.',
		group: 'grammars-cascade-structure',
		tool: 'ambiguity'
	}
];
