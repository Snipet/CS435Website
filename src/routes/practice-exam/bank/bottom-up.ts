import type { Question } from '$lib/components/exam/types';

/** A left-recursive expression grammar with two levels of precedence. */
const CASCADE = `E → E + T | T
T → T * int | int`;

/** One assignment statement. */
const ASSIGNMENT = `S → id = E ;
E → E + id | id`;

/** Calls with argument lists, and the forms of a bottom-up parse of id ( id , id ). */
const CALL_FORMS = `L → L , E | E
E → id | id ( L )

Sentential forms, from the input down to L:

id ( id , id )
[[1]]
[[2]]
[[3]]
[[4]]
E
L`;

/** The LR(1) table of S → a S b | c, its states numbered as the construction makes them. */
const NESTED_TABLE = `S → a S b | c

state |  a    b         c    $         |  S
  0   |  s1             s2             |  g3
  1   |  s4             s5             |  g6
  2   |                      r S→c     |
  3   |                      accept    |
  4   |  s4             s5             |  g7
  5   |       r S→c                    |
  6   |       s8                       |
  7   |       s9                       |
  8   |                      r S→aSb   |
  9   |       r S→aSb                  |`;

/** Expressions with calls of one argument. */
const CALL_ARGUMENT = `E → E + T | T
T → id | id ( E )`;

/** Two non-terminals that derive ε, one of them left recursive. */
const NULLABLE = `S → A B
A → A a | ε
B → b | ε`;

/** Bottom-up Parsing III, slide 14: state 4. */
const STATE_4 = `E → E + ( • E ), $/+
E → • E + ( E ), )/+
E → • int, )/+`;

/** Bottom-up Parsing III, slide 14: state 6. */
const STATE_6 = `E → E + ( E • ), $/+
E → E • + ( E ), )/+`;

/** A closed set of items with one shift/reduce and one reduce/reduce conflict. */
const FIVE_ITEMS = `[A → b •, c]
[A → b •, d]
[B → b • c, d]
[C → b •, d]
[D → b • e A, $]`;

/** Bottom-up Parsing III, slide 21: the state after E + E, in full. */
const PLUS_STATE = `E → E + E •, $/+/*
E → E • + E, $/+/*
E → E • * E, $/+/*`;

/** The dangling else with else declared lower than then. */
const ELSE_LOWER = `%left else
%left then`;

export const questions: Question[] = [
	{
		id: 'bottom-up-lr-direction',
		kind: 'select',
		topic: 'bottom-up',
		prompt:
			'Select every statement that is true of an LR (bottom-up) parser as the slides describe it.',
		options: [
			{
				text: 'It reads the tokens of the input from left to right.',
				correct: true,
				why: 'That is the L of LR.'
			},
			{
				text: 'Its reductions, read from the last one back to the first, are the steps of a rightmost derivation of the input.',
				correct: true,
				why: 'An LR parser builds a rightmost derivation in reverse.'
			},
			{
				text: 'Its reductions, read in the order in which it performs them, are the steps of a rightmost derivation of the input.',
				correct: false,
				why: 'The derivation comes out in reverse: the first reduction is the last step of the derivation.'
			},
			{
				text: 'Its reductions, read from the last one back to the first, are the steps of a leftmost derivation of the input.',
				correct: false,
				why: 'The derivation it traces in reverse is a rightmost one, the R of LR.'
			},
			{
				text: 'It reduces the input string to the start symbol by applying productions in reverse.',
				correct: true,
				why: 'Each reduction replaces a right-hand side by its left-hand side, until only the start symbol is left.'
			},
			{
				text: 'The grammar has to be left-factored before such a parser can be built for it.',
				correct: false,
				why: 'Left factoring is a requirement of predictive top-down parsing; a bottom-up parser needs none.'
			},
			{
				text: 'The left-recursive grammar `E → E + ( E ) | int` can be parsed without removing the left recursion.',
				correct: true,
				why: 'A bottom-up parser needs no removal of left recursion; the slides parse this very grammar bottom-up.'
			},
			{
				text: 'It builds the parse tree from the root down to the leaves.',
				correct: false,
				why: 'It starts at the leaves, the tokens, and builds the tree upward to the root.'
			}
		],
		cite: { deck: '13', slide: [2, 4] },
		explanation:
			'LR stands for a left-to-right scan of the tokens and a rightmost derivation, built in reverse: the parser reduces the string to the start symbol, and its reductions read backward are a rightmost derivation. Unlike an LL(1) parser it needs neither left factoring nor the removal of left recursion.'
	},
	{
		id: 'bottom-up-handle-pick',
		kind: 'select',
		topic: 'bottom-up',
		prompt:
			'The string `E + T * int` is a sentential form of a rightmost derivation in the grammar below. Each option names a right-hand side that occurs in the string, with its production. Select every option that is a handle of this sentential form, as the slides define a handle.',
		code: CASCADE,
		options: [
			{
				text: '`E + T`, reduced with `E → E + T`',
				correct: false,
				why: 'Replacing it gives `E * int`, which no derivation from `E` produces, so it is not a handle although it is a right-hand side.'
			},
			{
				text: '`T`, reduced with `E → T`',
				correct: false,
				why: 'Replacing it gives `E + E * int`, which is not a sentential form: the right operand of `+` is a `T`, and a `T` never begins with `E`.'
			},
			{
				text: '`T * int`, reduced with `T → T * int`',
				correct: true,
				why: '`E → E + T → E + T * int` is a rightmost derivation whose last step replaces `T` by `T * int`.'
			},
			{
				text: '`int`, reduced with `T → int`',
				correct: false,
				why: 'Replacing it gives `E + T * T`, which is not a sentential form: after `*` the grammar allows only `int`.'
			}
		],
		cite: { deck: '13', slide: 4 },
		explanation:
			'β is a handle of a sentential form when A → β and S →* α A γ → α β γ gives that form. Here E → E + T → E + T * int, so the handle is `T * int` with α = `E +` and γ empty. The other right-hand sides in the string reduce to strings that are not sentential forms.',
		tool: 'shift-reduce'
	},
	{
		id: 'bottom-up-reverse-rightmost-forms',
		kind: 'fill',
		topic: 'bottom-up',
		prompt:
			'A bottom-up parser reduces the input `id ( id , id )` to the start symbol `L` of the grammar below, replacing one handle in each step. Fill in the four sentential forms that are missing from the list, writing a space between symbols.',
		code: CALL_FORMS,
		blanks: [
			{ label: 'Second form', answer: 'id ( E , id )', match: 'code', wide: true },
			{ label: 'Third form', answer: 'id ( L , id )', match: 'code', wide: true },
			{ label: 'Fourth form', answer: 'id ( L , E )', match: 'code', wide: true },
			{ label: 'Fifth form', answer: 'id ( L )', match: 'code', wide: true }
		],
		cite: { deck: '13', slide: [5, 10] },
		explanation:
			'The handles are, in order: the `id` after `(` (E → id), the `E` it becomes (L → E), the `id` after `,` (E → id), then `L , E` (L → L , E), then `id ( L )` (E → id ( L )) and last `E` (L → E). Read from the bottom up, the list is a rightmost derivation of the input.',
		tool: 'shift-reduce'
	},
	{
		id: 'bottom-up-handle-right-terminals',
		kind: 'open',
		topic: 'bottom-up',
		prompt:
			'In every sentential form of a bottom-up parse, the string to the right of the handle consists of terminals only. Explain why, starting from the definition of a handle on the slides (`A → β` and `S →* α A γ → α β γ`) and from the kind of derivation that a bottom-up parser traces.',
		answer:
			'A bottom-up parser traces a rightmost derivation in reverse, so the step α A γ → α β γ that a reduction undoes is a step of a rightmost derivation. Such a step replaces the rightmost non-terminal of α A γ. That non-terminal is A, so γ contains no non-terminal: it is a string of terminals. For a shift-reduce parser this means that what stands right of the handle can still be input that has not been examined.',
		rubric: [
			'A bottom-up (LR) parser produces a rightmost derivation in reverse: each reduction undoes one step of it.',
			'A step of a rightmost derivation replaces the rightmost non-terminal of the sentential form.',
			'So in α A γ the non-terminal A is the rightmost one, and γ, the part to the right of the handle β, holds terminals only.'
		],
		cite: { deck: '13', slide: [4, 11] },
		explanation:
			'The handle β comes from a step α A γ → α β γ of a rightmost derivation. In such a step A is the rightmost non-terminal, so γ is all terminals.'
	},
	{
		id: 'bottom-up-trace-configurations',
		kind: 'select',
		topic: 'bottom-up',
		prompt:
			'A shift-reduce parser for the grammar below parses the input `id = id + id ;`. Configurations are written as on the slides: the stack, the divider `I`, the input not yet examined, and `$` after it. Select every configuration that the parser is in at some point of the parse.',
		code: ASSIGNMENT,
		options: [
			{
				text: '`id = id I + id ;$`',
				correct: true,
				why: 'It is reached by three shifts; the `id` on top of the stack is then reduced with E → id.'
			},
			{
				text: '`E I = id + id ;$`',
				correct: false,
				why: 'The first `id` is never reduced: it is the `id` of S → id = E ;, and after it the parser can only shift `=`.'
			},
			{
				text: '`id = E I + id ;$`',
				correct: true,
				why: 'It follows the reduction of the `id` after `=` with E → id.'
			},
			{
				text: '`id = E + id I ;$`',
				correct: true,
				why: 'After `id = E`, the parser shifts `+` and `id`; the handle `E + id` is then on top of the stack.'
			},
			{
				text: '`id = E + E I ;$`',
				correct: false,
				why: 'With `E +` below it, the `id` is part of the handle `E + id` and is not reduced with E → id.'
			},
			{
				text: '`id = id + id I ;$`',
				correct: false,
				why: 'The `id` after `=` is reduced to E before `+` is shifted.'
			},
			{
				text: '`id = E I ;$`',
				correct: true,
				why: 'It follows the reduction with E → E + id.'
			},
			{
				text: '`id = E ; I $`',
				correct: true,
				why: 'After `;` is shifted the whole right-hand side of S → id = E ; is on the stack, just before the last reduction.'
			}
		],
		cite: { deck: '14', slide: [4, 14] },
		explanation:
			'The parse: shift three times to `id = id I + id ;$`, red. E → id, shift twice to `id = E + id I ;$`, red. E → E + id, shift to `id = E ; I $`, red. S → id = E ; and accept at `S I $`. The first `id` is never a handle, and once `E +` is on the stack the next `id` belongs to the handle `E + id`.',
		tool: 'shift-reduce'
	},
	{
		id: 'bottom-up-lr-algorithm-steps',
		kind: 'select',
		topic: 'bottom-up',
		prompt:
			'Select every statement that is true of the LR parsing algorithm on the slides, whose stack holds pairs `< symbol, state >` and whose input is `I = w $` with the index `j`.',
		options: [
			{
				text: 'Before the first action, the stack holds the single pair `< dummy, 0 >`.',
				correct: true,
				why: 'The algorithm starts with stack = < dummy, 0 >, state 0 being the start state of the DFA.'
			},
			{
				text: 'Each step looks up `action` with the state of the top pair and the input token `I[j]`.',
				correct: true,
				why: 'The case is on `action[top_state(stack), I[j]]`.'
			},
			{
				text: '`shift k` pushes `< I[j], k >` and advances `j` by one.',
				correct: true,
				why: 'The slide writes push < I[j++], k >.'
			},
			{
				text: '`reduce X → α` pops |α| pairs and advances `j` by one.',
				correct: false,
				why: 'A reduction pops |α| pairs and pushes one pair; it consumes no input, so j stays as it is.'
			},
			{
				text: 'The state pushed with `X` by `reduce X → α` is `Goto[s, X]`, where `s` is the state on top **after** the |α| pairs have been popped.',
				correct: true,
				why: 'top_state(stack) in the push is evaluated on the stack as the pop has left it.'
			},
			{
				text: 'For a production with a non-empty right-hand side, the state pushed with `X` is `Goto[s, X]`, where `s` is the state that was on top **before** the pairs were popped.',
				correct: false,
				why: 'The Goto lookup uses the state that the pop uncovers, the one the DFA was in before it read α.'
			},
			{
				text: 'A `reduce` with a production `X → ε` pops no pair and pushes one.',
				correct: true,
				why: '|α| is 0: a reduce pops zero or more symbols and always pushes the non-terminal.'
			},
			{
				text: 'The parser halts normally as soon as `I[j]` is `$`.',
				correct: false,
				why: 'It halts normally on the action accept; with `$` as the next token it may still have reductions to perform.'
			}
		],
		cite: { deck: '14', slide: 21 },
		explanation:
			'The stack starts as `< dummy, 0 >`. Each step is a case on `action[top_state(stack), I[j]]`: shift k pushes `< I[j++], k >`; reduce X → α pops |α| pairs and pushes `< X, Goto[top_state(stack), X] >`; accept halts normally; error halts and reports an error. Only a shift moves j, and the Goto lookup is made after the pop.',
		group: 'bottom-up-lr-algorithm',
		tool: 'lr1'
	},
	{
		id: 'bottom-up-table-run-stack',
		kind: 'fill',
		topic: 'bottom-up',
		prompt:
			'The table below is the LR(1) parsing table of the grammar written above it (`s4`: shift and go to state 4; `g7`: goto 7; `r S→c`: reduce with `S → c`; blank: error). The LR parsing algorithm of the slides runs on the input `a a c b b` with a stack of pairs `< symbol, state >` that starts as `< dummy, 0 >`.\n\nIts first three actions are shifts. After them the states on the stack are, from the bottom to the top and with the 0 of `< dummy, 0 >` first, [[1]]. The fourth action is `reduce S → c`: it pops [[2]] pair(s) and pushes `< S, [[3]] >`. The first `reduce S → a S b` of the run pops three pairs and pushes `< S, [[4]] >`.',
		code: NESTED_TABLE,
		blanks: [
			{ label: 'States after three shifts', answer: '0 1 4 5', match: 'sequence' },
			{ label: 'Pairs popped by reduce S → c', answer: '1', match: 'number' },
			{ label: 'State pushed with S after reduce S → c', answer: '7', match: 'number' },
			{
				label: 'State pushed with S after the first reduce S → a S b',
				answer: '6',
				match: 'number'
			}
		],
		cite: { deck: '14', slide: 21 },
		explanation:
			'action[0, a] = s1, action[1, a] = s4 and action[4, c] = s5, so the states are 0 1 4 5. `reduce S → c` pops |c| = 1 pair, which leaves state 4 on top, and Goto[4, S] = 7. After s9 the states are 0 1 4 7 9; `reduce S → a S b` pops three pairs, which leaves state 1 on top, and Goto[1, S] = 6.',
		tool: 'lr1'
	},
	{
		id: 'bottom-up-stack-remembers-states',
		kind: 'open',
		topic: 'bottom-up',
		prompt:
			'A shift-reduce parser decides between shift and reduce by running the parsing DFA on its stack. Explain what is wasteful about doing this after every shift or reduce action, how the stack of the LR parsing algorithm on the slides avoids it, and how the state for the new top of the stack is found after a `reduce X → α`.',
		answer:
			'After a shift or a reduce only the top of the stack has changed, so rerunning the DFA on the entire stack repeats most of the work already done. Instead, each stack element remembers the state it brings the DFA to: the stack holds pairs < symbol, state >, starting with < dummy, 0 >, and the state of the top pair is the state of the DFA for the whole stack. A reduce with X → α pops |α| pairs, which uncovers the state the DFA was in before it read α; one lookup, Goto[top_state(stack), X], gives the state that is pushed together with X.',
		rubric: [
			'Rerunning the DFA on the entire stack after each action repeats most of the work, because the stack below the top has not changed.',
			'For each stack element the parser remembers the state it brings the DFA to: the stack holds pairs < symbol, state >.',
			'The state of the top pair is the state of the DFA after the whole stack, so the action is looked up with it directly.',
			'After a reduce has popped |α| pairs, the state now on top is the one from before α; Goto of that state and X is the state pushed with X.'
		],
		cite: { deck: '14', slide: [20, 21] },
		explanation:
			'The slides call rerunning the DFA on the entire stack wasteful, since most of the work is repeated, and remember for each stack element the state it brings the DFA to. A reduce pops |α| pairs and pushes < X, Goto[top_state(stack), X] >.',
		group: 'bottom-up-lr-algorithm',
		tool: 'lr1'
	},
	{
		id: 'bottom-up-state-row-actions',
		kind: 'select',
		topic: 'bottom-up',
		prompt:
			'State 4 of the LR(1) DFA that the slides build for `S → E`, `E → E + ( E ) | int` consists of the items below, where `$/+` and `)/+` each abbreviate two items, one with each lookahead. Select every statement about row 4 of the parsing table (its action and goto entries) that is true.',
		code: STATE_4,
		options: [
			{
				text: 'The action on `int` is a shift.',
				correct: true,
				why: 'E → • int has `int` right after the dot, so the state has a transition on `int` (s5 on the slides).'
			},
			{
				text: 'The goto entry for `E` is a state.',
				correct: true,
				why: 'Two items have `E` right after the dot, so the state has a transition on `E` (g6 on the slides).'
			},
			{
				text: 'The action on `)` is blank, although `)` is a lookahead of items of this state.',
				correct: true,
				why: 'A lookahead leads to a reduction only in an item whose dot is at the end, and the state has no such item.'
			},
			{
				text: 'The action on `(` is blank, although `(` occurs in the items of this state.',
				correct: true,
				why: 'No item has `(` right after the dot: in E → E + ( • E ) it is left of the dot, and in E → • E + ( E ) the dot is before `E`.'
			},
			{
				text: 'The action on `$` is blank, although `$` is a lookahead of an item of this state.',
				correct: true,
				why: 'No item has its dot at the end, so the row has no reduction, and `$` is never shifted.'
			}
		],
		cite: { deck: '14', slide: 19 },
		explanation:
			'A state shifts on the terminals that stand right after a dot, has goto entries for the non-terminals right after a dot, and reduces on the lookaheads of its complete items. State 4 has `int` and `E` after dots and no complete item, so row 4 holds s5 under int and g6 under E, and every other entry is blank.',
		tool: 'lr1'
	},
	{
		id: 'bottom-up-item-meaning',
		kind: 'select',
		topic: 'bottom-up',
		prompt:
			'A parsing context of an LR(1) parser contains the item `[T → T * • F, +]`. Select every statement that follows from the definition of an LR(1) item on the slides or from the way the slides read an item `[X → α • β, a]`.',
		options: [
			{
				text: '`T → T * F` is a production of the grammar.',
				correct: true,
				why: 'By the definition, an LR(1) item X → α•β, a is a pair in which X → αβ is a production and a is a terminal.'
			},
			{
				text: '`T *` is already on top of the stack.',
				correct: true,
				why: 'What stands left of the dot, α, is already on top of the stack.'
			},
			{
				text: '`+` is already on top of the stack.',
				correct: false,
				why: 'The lookahead is not on the stack; it is the terminal expected after the whole `T`.'
			},
			{
				text: 'The parser is trying to find a `T` followed by a `+`.',
				correct: true,
				why: 'The item is read as trying to find an X followed by an a.'
			},
			{
				text: 'The next token of the input has to be `+`.',
				correct: false,
				why: 'What has to come next is a prefix derived from `F +`: the `+` is due only after the string derived from `F`.'
			},
			{
				text: 'Next, the parser needs to see a prefix derived from `F +`.',
				correct: true,
				why: 'What is still to come is derived from β followed by the lookahead, here `F +`.'
			},
			{
				text: 'If the next token is `+`, the parser reduces with `T → T * F`.',
				correct: false,
				why: 'A reduction needs the dot at the end of the right-hand side; here `F` is still to come.'
			}
		],
		cite: { deck: '15', slide: 5 },
		explanation:
			'An LR(1) item is a pair X → α•β, a in which X → αβ is a production and a is a terminal. The slides read it as: trying to find an X followed by an a, with α already on top of the stack, and next needing to see a prefix derived from βa. Here X is `T`, α is `T *`, β is `F` and a is `+`.'
	},
	{
		id: 'bottom-up-closure-call-items',
		kind: 'select',
		topic: 'bottom-up',
		prompt:
			'For the grammar below, select every item that belongs to `Closure({ [T → id ( • E ), $] })`, computed with the Closure operation of the slides.',
		code: CALL_ARGUMENT,
		options: [
			{
				text: '`[E → • E + T, )]`',
				correct: true,
				why: '`E` is right after the dot with β = `)` and a = `$`, and the First set of `) $` is { ) }.'
			},
			{
				text: '`[E → • E + T, +]`',
				correct: true,
				why: 'Extending [E → • E + T, )] has β = `+ T`, and the First set of `+ T )` is { + }.'
			},
			{
				text: '`[E → • E + T, $]`',
				correct: false,
				why: 'β = `)` does not derive ε, so the `$` of the first item is not in the First set of `) $`.'
			},
			{
				text: '`[E → • T, +]`',
				correct: true,
				why: 'It is added together with [E → • E + T, +]: every production of E gets the lookahead `+`.'
			},
			{
				text: '`[T → • id, )]`',
				correct: true,
				why: 'Extending [E → • T, )] has an empty β, so its lookahead `)` is passed on to the productions of T.'
			},
			{
				text: '`[T → • id, $]`',
				correct: false,
				why: 'The only item with the lookahead `$` is [T → id ( • E ), $], and there `)` follows the `E`, so `$` is never passed on.'
			},
			{
				text: '`[T → • id ( E ), +]`',
				correct: true,
				why: 'Extending [E → • T, +] passes the lookahead `+` on to both productions of T.'
			},
			{
				text: '`[T → id • ( E ), )]`',
				correct: false,
				why: 'Closure adds only items with the dot at the start of the right-hand side.'
			}
		],
		cite: { deck: '15', slide: 10 },
		explanation:
			'Closure adds [Y → •γ, b] for each item [X → α•Yβ, a], each production Y → γ and each b in First(βa). From [T → id ( • E ), $], β is `)`, which gives the items of E with `)`; from [E → • E + T, )], β is `+ T`, which gives the items of E with `+`; the items E → • T pass `)` and `+` on to T → • id and T → • id ( E ). The closure has nine items, and `$` is the lookahead of the first one only.',
		group: 'bottom-up-closure-inner',
		tool: 'lr1'
	},
	{
		id: 'bottom-up-extend-context-count',
		kind: 'fill',
		topic: 'bottom-up',
		prompt:
			'For the grammar `E → int | E + ( E )`, a context contains the item `[E → E + ( • E ), +]`. The slides extend the context with two more items, `E → • int` and `E → • E + ( E )`, both with the lookahead [[1]]. The Closure operation does not stop there: extending `E → • E + ( E )` with that lookahead adds two items with the lookahead [[2]]. In all, `Closure({ [E → E + ( • E ), +] })` holds [[3]] LR(1) items, counting two items that differ only in their lookahead as two.',
		blanks: [
			{ label: 'Lookahead of the first two items added', answer: ')', match: 'code' },
			{ label: 'Lookahead of the next two items added', answer: '+', match: 'code' },
			{ label: 'Number of items in the closure', answer: '5', match: 'number' }
		],
		cite: { deck: '15', slide: [9, 10] },
		explanation:
			'For [E → E + ( • E ), +], β is `)` and a is `+`, and the First set of `) +` is { ) }: the two items get the lookahead `)`. For [E → • E + ( E ), )], β is `+ ( E )`, whose First set is { + }: the same two productions are added with the lookahead `+`, and extending those adds nothing new. The closure holds 1 + 2 + 2 = 5 items.',
		group: 'bottom-up-closure-inner',
		tool: 'lr1'
	},
	{
		id: 'bottom-up-closure-lookaheads',
		kind: 'fill',
		topic: 'bottom-up',
		prompt:
			'The grammar below is given the new start symbol `S’` and the production `S’ → S`.\n\nIn `Closure({ [S’ → • S, $] })`, computed as on the slides, give the set of lookaheads with which each of the following appears, or write `none` if it does not appear at all: `S → • A B` with [[1]], `A → • A a` with [[2]], `B → • b` with [[3]]. Counting two items that differ only in their lookahead as two, the closure holds [[4]] LR(1) items.',
		code: NULLABLE,
		blanks: [
			{ label: 'Lookaheads of S → • A B', answer: '$', match: 'set' },
			{
				label: 'Lookaheads of A → • A a',
				answer: 'a, b, $',
				accept: ['a/b/$', 'a/$/b', 'b/a/$', 'b/$/a', '$/a/b', '$/b/a'],
				match: 'set'
			},
			{ label: 'Lookaheads of B → • b', answer: 'none', match: 'set' },
			{ label: 'Number of items in the closure', answer: '8', match: 'number' }
		],
		cite: { deck: '15', slide: [10, 11] },
		explanation:
			'[S’ → • S, $] adds [S → • A B, $]. Extending that item has β = `B` and a = `$`; B can derive ε, so the First set of `B $` is { b, $ }, and both productions of A are added with `b` and `$`. Extending [A → • A a, …] has β = `a`, which adds them with `a` as well. No item has `B` right after its dot, so no item of B is added. The closure holds 1 + 1 + 3 + 3 = 8 items.',
		group: 'bottom-up-nullable-start',
		tool: 'lr1'
	},
	{
		id: 'bottom-up-epsilon-start-row',
		kind: 'select',
		topic: 'bottom-up',
		prompt:
			'The grammar below is given the new start symbol `S’` and the production `S’ → S`, and its LR(1) DFA and parsing table are built as on the slides; state 0 is the start state. Select every statement about row 0 of the table that is true.',
		code: NULLABLE,
		options: [
			{
				text: 'The action on `a` is a shift.',
				correct: false,
				why: 'No item of state 0 has `a` right after its dot; in A → • A a the dot stands before `A`.'
			},
			{
				text: 'The action on `a` is a reduction with `A → ε`.',
				correct: true,
				why: 'Extending A → • A a has β = `a`, so [A → •, a] is in state 0.'
			},
			{
				text: 'The action on `b` is a reduction with `A → ε`.',
				correct: true,
				why: 'Extending [S → • A B, $] uses the First set of `B $`, which contains `b`, so [A → •, b] is in state 0.'
			},
			{
				text: 'The action on `$` is a reduction with `A → ε`.',
				correct: true,
				why: 'B can derive ε, so `$` is in the First set of `B $` and [A → •, $] is in state 0.'
			},
			{
				text: 'The action on `$` is a reduction with `B → ε`.',
				correct: false,
				why: 'State 0 has no item of B, because none of its items has `B` right after the dot.'
			},
			{
				text: 'The action on `b` is a shift.',
				correct: false,
				why: '`b` is shifted in the state that contains B → • b, which is reached only after an `A` is on the stack.'
			},
			{
				text: 'The goto entries for `S` and for `A` are both states.',
				correct: true,
				why: 'Items of state 0 have `S` and `A` right after the dot, so it has transitions on both.'
			},
			{
				text: 'The goto entry for `B` is a state.',
				correct: false,
				why: 'No item of state 0 has `B` right after its dot.'
			},
			{
				text: 'The action on `$` is accept.',
				correct: false,
				why: 'Accept belongs to the state that contains [S’ → S •, $], which is reached from state 0 on `S`.'
			}
		],
		cite: { deck: '15', slide: [10, 13] },
		explanation:
			'State 0 is Closure({ [S’ → • S, $] }): [S’ → • S, $], [S → • A B, $], and A → • A a and A → • each with the lookaheads `a`, `b` and `$`. Its only complete items are those of A → ε, so row 0 reduces with A → ε on `a`, `b` and `$`, shifts nothing, and has goto entries for S and A only.',
		group: 'bottom-up-nullable-start',
		tool: 'lr1'
	},
	{
		id: 'bottom-up-closure-first-reason',
		kind: 'open',
		topic: 'bottom-up',
		prompt:
			'For an item `[X → α • Y β, a]`, Closure adds `[Y → • γ, b]` for every production `Y → γ` and every `b ∈ First(βa)`. Explain why the lookaheads of the added items are taken from First(βa): use what the slides say an item `[X → α • Y β, a]` means, and say for which β the set First(βa) depends on `a`.',
		answer:
			'The item says that the parser is trying to find an X followed by an a, has α on top of the stack, and next needs to see a prefix derived from Y β a. To find the Y it has to find the right-hand side γ of one of the productions of Y, which is why the items with the dot in front of γ are added. In this context the string derived from Y is followed by what β a derives, so the terminals that can come right after the Y are those that can begin a string derived from β a: First(βa). First(βa) depends on a only when β is empty or can derive ε, and then a is one of the lookaheads; otherwise First(βa) is First(β), whatever a is.',
		rubric: [
			'[X → α • Y β, a] means that α is on the stack and that the input to come has to begin with a string derived from Y β, followed by a.',
			'Finding a Y means finding the right-hand side of a production Y → γ, so items [Y → • γ, …] join the context.',
			'What follows this Y is the beginning of a string derived from β a, so the lookahead b of a new item ranges over First(βa).',
			'First(βa) depends on a exactly when β is empty or derives ε (a is then one of the lookaheads); otherwise it is First(β).'
		],
		cite: { deck: '15', slide: 10 },
		explanation:
			'[X → α•Yβ, a] needs a prefix derived from Yβa. The terminal after the Y is therefore the first terminal of a string derived from βa. When β is empty or derives ε, that terminal can be a itself; otherwise it begins a string derived from β, and First(βa) = First(β) does not depend on a.',
		tool: 'lr1'
	},
	{
		id: 'bottom-up-dfa-construction-rules',
		kind: 'select',
		topic: 'bottom-up',
		prompt:
			'Select every statement that is true of the construction of the LR(1) parsing DFA on the slides.',
		options: [
			{
				text: 'A DFA state is a closed set of LR(1) items.',
				correct: true,
				why: 'This is how the slides define a state of the parsing DFA.'
			},
			{
				text: '`Transition(state, y)` is defined only for a terminal `y`.',
				correct: false,
				why: '`y` can be a terminal or a non-terminal.'
			},
			{
				text: '`Transition(state, y)` takes each item of `state` that has `y` right after the dot, moves the dot over `y` without changing the lookahead, and returns the Closure of these items.',
				correct: true,
				why: 'For each [X → α•yβ, b] in the state it adds [X → αy•β, b] to Items and returns Closure(Items).'
			},
			{
				text: '`Transition(state, y)` always contains every item of `state`.',
				correct: false,
				why: 'It starts from the empty set and holds only the moved items and what Closure adds to them.'
			},
			{
				text: 'A state that contains `[X → α •, b]`, where `X` is not the added start symbol, is labeled “reduce with X → α on b”.',
				correct: true,
				why: 'A complete item labels its state with a reduction on its own lookahead; only the state with [S → E •, $] is labeled accept on $ instead.'
			},
			{
				text: 'A state that contains `[X → α •, b]`, where `X` is not the added start symbol, is labeled with a reduction with `X → α` on every terminal that can follow `X` in some sentential form.',
				correct: false,
				why: 'The label names only the lookaheads b of the complete items that the state contains.'
			},
			{
				text: 'The start state is `Closure({ [S → • E, $] })`, where `S → E` is the production added with the new start symbol `S`.',
				correct: true,
				why: 'The start context is the closure of this one item, and the start state contains it.'
			}
		],
		cite: { deck: '15', slide: [11, 14] },
		explanation:
			'A DFA state is a closed set of LR(1) items; the start state is Closure({ S → •E, $ }); a state that contains [X → α•, b] is labeled “reduce with X → α on b” (the state with [S → E•, $] is labeled accept on $). Transition(state, y), for a terminal or non-terminal y, starts from the empty set, adds [X → αy•β, b] for each [X → α•yβ, b] in the state, and returns the Closure.',
		tool: 'lr1'
	},
	{
		id: 'bottom-up-slide-dfa-continue',
		kind: 'fill',
		topic: 'bottom-up',
		prompt:
			'For `S → E`, `E → E + ( E ) | int`, the slides build the LR(1) DFA as far as state 6, shown below (`$/+` abbreviates two items, one with each lookahead), and stop with “and so on…”. Continue with Transition as the slides define it.\n\nThe transition of state 6 on `)` leads to a state whose only items are `E → E + ( E ) •` with the lookaheads [[1]]. The transition of state 6 on `+` leads to a state whose only items are `E → E + • ( E )` with the lookaheads [[2]]. Give each as a set. Carried on until no new state appears, the construction ends with [[3]] states in all, states 0 to 6 included.',
		code: STATE_6,
		blanks: [
			{
				label: 'Lookaheads after the transition on )',
				answer: '$, +',
				accept: ['$/+', '+/$'],
				match: 'set'
			},
			{
				label: 'Lookaheads after the transition on +',
				answer: '), +',
				accept: [')/+', '+/)'],
				match: 'set'
			},
			{ label: 'Number of states', answer: '12', match: 'number' }
		],
		cite: { deck: '15', slide: [13, 14] },
		explanation:
			'Transition moves the dot and keeps each lookahead: on `)` only E → E + ( E • ), $/+ moves, on `+` only E → E • + ( E ), )/+, and in both cases Closure adds nothing. These are states 7 and 8. State 8 goes on `(` to state 9, which goes on `int` to state 5 and on `E` to state 10; state 10 goes on `)` to state 11 and on `+` back to state 8: 12 states, 0 to 11.',
		tool: 'lr1'
	},
	{
		id: 'bottom-up-lookahead-splits-states',
		kind: 'open',
		topic: 'bottom-up',
		prompt:
			'In the LR(1) DFA that the slides build for `E → E + ( E ) | int`, state 1 consists of the items `E → int •, $/+` and state 5 of the items `E → int •, )/+` (each abbreviates two items, one with each lookahead). Explain why the construction makes two states of them, and what the parser does in each of the two states when the next token is `)`.',
		answer:
			'A DFA state is a set of LR(1) items, and an LR(1) item is a production with a dot together with a lookahead terminal. Items that differ only in the lookahead are different items, so the two sets are different states. The lookaheads record what may follow the E in the context where the `int` was shifted: outside all parentheses a `+` or the end of the input, inside parentheses a `+` or a `)`. A state with [X → α•, b] is labeled with the reduction on b only. So with `)` next, state 5 reduces with E → int, while state 1 has no action: the entry is blank and the parser reports an error.',
		rubric: [
			'A state is a set of LR(1) items and an item includes its lookahead: the same production and dot with another lookahead is another item, so the two sets are two states.',
			'The lookaheads say what can follow this E in each context: `$` or `+` outside parentheses (state 1), `)` or `+` inside them (state 5).',
			'A complete item [X → α •, b] allows the reduction only when the next token is b.',
			'On `)`, state 5 reduces with E → int and state 1 has no action (a blank entry, an error).'
		],
		cite: { deck: '15', slide: 14 },
		explanation:
			'State 1 is labeled E → int on $, + and state 5 is labeled E → int on ), +. The items differ in their lookaheads, so they are different items and different states; only state 5 has an action on `)`.',
		tool: 'lr1'
	},
	{
		id: 'bottom-up-conflict-in-state',
		kind: 'select',
		topic: 'bottom-up',
		prompt:
			'A state of an LR(1) DFA consists of exactly the five items below; `A`, `B`, `C` and `D` are non-terminals and `b`, `c`, `d` and `e` are terminals. Select every statement about this state that is true by the definitions of conflicts on the slides.',
		code: FIVE_ITEMS,
		options: [
			{
				text: 'It has a shift/reduce conflict on `c`.',
				correct: true,
				why: '[B → b • c, d] shifts `c` and [A → b •, c] reduces on `c`.'
			},
			{
				text: 'It has a shift/reduce conflict on `d`.',
				correct: false,
				why: 'No item has `d` right after its dot; the `d` of [B → b • c, d] is a lookahead, which counts only once the dot is at the end.'
			},
			{
				text: 'It has a reduce/reduce conflict on `d`.',
				correct: true,
				why: '[A → b •, d] and [C → b •, d] are two complete items with the same lookahead.'
			},
			{
				text: 'It has a reduce/reduce conflict on `c`.',
				correct: false,
				why: 'Only one complete item, [A → b •, c], has the lookahead `c`.'
			},
			{
				text: 'On `e` it shifts, without a conflict.',
				correct: true,
				why: '[D → b • e A, $] has `e` right after its dot, and no complete item has the lookahead `e`.'
			},
			{
				text: 'On `$` it reduces.',
				correct: false,
				why: '`$` is the lookahead of [D → b • e A, $] only, whose dot is not at the end; no complete item has the lookahead `$`.'
			}
		],
		cite: { deck: '15', slide: [16, 23] },
		explanation:
			'A shift/reduce conflict is [X → α•aβ, b] together with [Y → γ•, a]: the terminal after one dot is the lookahead of a complete item, which holds for `c` only. A reduce/reduce conflict is two complete items with the same lookahead: [A → b •, d] and [C → b •, d]. The lookahead of an item whose dot is not at the end causes no action in this state.',
		tool: 'conflicts'
	},
	{
		id: 'bottom-up-ambiguous-state-conflicts',
		kind: 'fill',
		topic: 'bottom-up',
		prompt:
			'The ambiguous grammar `E → E + E | E * E | int` is given the new start symbol `S` and `S → E`. The state of its LR(1) DFA that the parser is in with `E + E` on top of the stack consists of the items below (`$/+/*` abbreviates three items, one with each lookahead). No precedence is declared.\n\nThe state has a shift/reduce conflict on each terminal of the set [[1]]. With [[2]] (one symbol) as the next token it reduces with `E → E + E` and has no conflict. With `int` as the next token its table entry is [[3]] (write `shift`, `reduce` or `blank`).',
		code: PLUS_STATE,
		blanks: [
			{
				label: 'Terminals with a shift/reduce conflict',
				answer: '+, *',
				accept: ['+/*', '*/+'],
				match: 'set'
			},
			{ label: 'Token with a reduction and no conflict', answer: '$', match: 'code' },
			{ label: 'Entry on int', answer: 'blank', accept: ['error', 'empty'] }
		],
		cite: { deck: '15', slide: [16, 21] },
		explanation:
			'The complete item E → E + E • has the lookaheads `$`, `+` and `*`, so the state reduces on each of them. `+` and `*` also stand right after a dot, so they can be shifted: a shift/reduce conflict on `+` and on `*`, and a reduction without a conflict on `$`. No item has `int` after its dot and `int` is not a lookahead of the complete item, so that entry is blank.',
		tool: 'conflicts'
	},
	{
		id: 'bottom-up-id-sequence-conflict',
		kind: 'select',
		topic: 'bottom-up',
		prompt:
			'The grammar `S → ε | id | id S` is given the new start symbol `S’` with `S’ → S`, and its LR(1) DFA and parsing table are built as on the slides. Select every pair of a state and a next token for which the table has a conflict.',
		options: [
			{
				text: 'The start state, with `$` as the next token',
				correct: false,
				why: 'Its only complete item is [S → •, $]: one reduction on `$`, and nothing shifts `$`.'
			},
			{
				text: 'The start state, with `id` as the next token',
				correct: false,
				why: 'On `id` the start state only shifts; its one complete item has the lookahead `$`.'
			},
			{
				text: 'The state reached from the start state on `id`, with `$` as the next token',
				correct: true,
				why: 'It contains [S → id •, $] and [S → •, $]: a reduce/reduce conflict on `$`.'
			},
			{
				text: 'The state reached from the start state on `id`, with `id` as the next token',
				correct: false,
				why: 'On `id` it only shifts; both of its complete items have the lookahead `$`.'
			},
			{
				text: 'The state reached from the start state on `S`, with `$` as the next token',
				correct: false,
				why: 'It consists of [S’ → S •, $] alone: accept on `$`.'
			}
		],
		cite: { deck: '15', slide: 25 },
		explanation:
			'The start state is [S’ → • S, $], [S → •, $], [S → • id, $], [S → • id S, $]. Its transition on `id` leads to [S → id •, $], [S → id • S, $], [S → •, $], [S → • id, $], [S → • id S, $], the only state with two complete items that share a lookahead: a reduce/reduce conflict on input `$`. The slides rewrite the grammar as S → ε | id S.',
		tool: 'conflicts'
	},
	{
		id: 'bottom-up-else-lower-precedence',
		kind: 'choice',
		topic: 'bottom-up',
		prompt:
			'The grammar `S → if E then S | if E then S else S | OTHER` has the two precedence declarations below, written as for Bison and in this order, so that `else` has the **lower** precedence of the two. Its LR(1) parsing table is built as on the slides, and each shift/reduce conflict is resolved by the rules on the slides. The parser reads `if E then if E then OTHER else OTHER`. With `if E then if E then S` on the stack and `else` as the next token it is in the state of the dangling-else conflict. What does it do in that state, and what does that mean for the inner `if`?',
		code: ELSE_LOWER,
		options: [
			{
				text: 'It shifts `else`, and the inner `if` gets the `else` branch.',
				correct: false,
				why: 'A shift would need `else` to have higher precedence than the rule S → if E then S; the rule has the precedence of `then`, which is the higher one here.'
			},
			{
				text: 'It reduces with `S → if E then S`, and the inner `if` is left without an `else` branch.',
				correct: true,
				why: 'The rule has the precedence of its last terminal `then`, higher than that of `else`, so no condition for a shift holds; the inner `if E then S` becomes a finished S before `else` is shifted.'
			},
			{
				text: 'It reduces with `S → if E then S`, and the inner `if` gets the `else` branch.',
				correct: false,
				why: 'After the reduction the inner `if` is a finished S on the stack, built by the rule that has no `else` part; nothing read later can be added to it.'
			},
			{
				text: 'It shifts `else`, and the inner `if` is left without an `else` branch.',
				correct: false,
				why: 'The precedences call for a reduction here, and a shift would continue S → if E then S • else S for the inner `if`, which would give it the `else` branch.'
			}
		],
		cite: { deck: '15', slide: [19, 22] },
		explanation:
			'The precedence of a rule is that of its last terminal, so S → if E then S has the precedence of `then`. A conflict is resolved with a shift only if no precedence is declared, if the input terminal has the higher precedence, or if the precedences are the same and right associative. Here the rule is higher than `else`, so the parser reduces, as it does for E → E * E against `+`. The inner `if E then S` is then a finished S, so the `else` branch cannot be part of it: the opposite of what the declaration on the slides (else higher than then) and the default shift give, where the `else` goes with the inner `if`.',
		tool: 'conflicts'
	},
	{
		id: 'bottom-up-classes-lr0',
		kind: 'select',
		topic: 'bottom-up',
		prompt:
			'A grammar G is LR(0). According to the diagram of grammar classes on the slides, select every statement that **must** be true of G.',
		options: [
			{
				text: 'G is SLR.',
				correct: true,
				why: 'The LR(0) region lies inside the SLR region.'
			},
			{
				text: 'G is LALR(1).',
				correct: true,
				why: 'SLR lies inside LALR(1), so LR(0) does too.'
			},
			{
				text: 'G is LR(1).',
				correct: true,
				why: 'LALR(1) lies inside LR(1), so LR(0) does too.'
			},
			{
				text: 'G is in the class that the diagram labels LR(k).',
				correct: true,
				why: 'LR(1) lies inside LR(k).'
			},
			{
				text: 'G is unambiguous.',
				correct: true,
				why: 'All the LR classes lie in the part of the diagram for unambiguous grammars.'
			},
			{
				text: 'G is LL(1).',
				correct: false,
				why: 'The LR(0) region reaches outside the LL(1) region, so an LR(0) grammar need not be LL(1).'
			},
			{
				text: 'G is LL(0).',
				correct: false,
				why: 'LL(0) lies inside LR(0), not LR(0) inside LL(0).'
			}
		],
		cite: { deck: '15', slide: 26 },
		explanation:
			'In the diagram the LR classes are nested: LR(0) inside SLR inside LALR(1) inside LR(1) inside LR(k), all among the unambiguous grammars. The LL regions cut across them: LL(0) lies inside LR(0), but LR(0) reaches outside LL(1) and LL(k), so an LR(0) grammar need not be LL.',
		tool: 'conflicts'
	},
	{
		id: 'bottom-up-versus-top-down',
		kind: 'select',
		topic: 'bottom-up',
		prompt:
			'Select every property that the comparison of bottom-up and top-down parsing on the slides lists for **bottom-up** parsers.',
		options: [
			{
				text: 'They recognize a larger class of grammars.',
				correct: true,
				why: 'This is the first property the slides list for bottom-up parsers.'
			},
			{
				text: 'They are not easy to write by hand, but there are excellent tools for them.',
				correct: true,
				why: 'The slides list it for bottom-up parsers.'
			},
			{
				text: 'Whoever writes one is at the mercy of the tool.',
				correct: true,
				why: 'The slides list “at mercy of tool” for bottom-up parsers.'
			},
			{
				text: 'A parser is built fairly quickly.',
				correct: true,
				why: 'The slides list “build parser fairly quickly” for bottom-up parsers.'
			},
			{
				text: 'They emit better errors.',
				correct: false,
				why: 'The slides list better errors for top-down parsers.'
			},
			{
				text: 'Their code is readable.',
				correct: false,
				why: 'Readable code is listed for top-down parsers, which are relatively easy to write by hand.'
			}
		],
		cite: { deck: '15', slide: 27 },
		explanation:
			'For bottom-up parsers the slides list: recognize a larger class of grammars; not easy to write by hand, but some excellent tools; at mercy of tool; build parser fairly quickly. For top-down parsers: relatively easy to write by hand; readable code; emit better errors; fighting with tool unnecessary.'
	}
];
