import type { Question } from '$lib/components/exam/types';

export const questions: Question[] = [
	{
		id: 'local-opt-basic-block-definition',
		kind: 'select',
		topic: 'local-opt',
		group: 'local-opt-cfg-fresh',
		prompt: 'Select every statement that is true of basic blocks as the slides define them.',
		options: [
			{
				text: 'In every basic block, a label can stand only at the first instruction.',
				correct: true,
				why: 'The definition allows no labels except at the first instruction.'
			},
			{
				text: 'In every basic block, a branch can stand only in the last instruction.',
				correct: true,
				why: 'The definition allows no branches except in the last instruction.'
			},
			{
				text: 'The last instruction of every basic block is a branch.',
				correct: false,
				why: 'A branch is allowed only there, but it is not required: a block also ends where the next instruction carries a label, and execution falls through.'
			},
			{
				text: 'The first instruction of every basic block carries a label.',
				correct: false,
				why: 'A label is allowed only there, but it is not required: the block `x := 1`, `i := 1` of the slides’ flow graph has none.'
			},
			{
				text: 'Execution cannot jump into a basic block except at its beginning.',
				correct: true,
				why: 'With labels only at the first instruction, there is no other place to jump to.'
			},
			{
				text: 'Each instruction of a basic block is executed after all the preceding instructions of the block have been executed.',
				correct: true,
				why: 'This is the idea the slides draw from the definition: no entry in the middle and no exit before the end.'
			},
			{
				text: 'Every sequence of instructions with no labels except at its first instruction and no branches except in its last instruction is a basic block.',
				correct: false,
				why: 'A basic block is a maximal such sequence; a part of a longer one meets both conditions without being a block.'
			},
			{
				text: 'In every basic block, no variable is assigned more than once.',
				correct: false,
				why: 'That describes single assignment form, into which a block can be rewritten; the definition of a block does not ask for it.'
			}
		],
		cite: { deck: '20', slide: 3 },
		explanation:
			'A basic block is a maximal sequence of instructions with no labels except at the first instruction and no branches except in the last. Hence execution cannot jump into it except at the beginning or out of it except at the end, and each instruction is executed after all the preceding ones. Neither a label nor a branch is required, and "maximal" excludes parts of a block.'
	},
	{
		id: 'local-opt-leaders-and-edges',
		kind: 'fill',
		topic: 'local-opt',
		group: 'local-opt-cfg-fresh',
		tool: 'local-opt',
		prompt:
			'The numbered lines below are the whole body of a function; a label stands in front of the instruction it marks. Split the code into basic blocks and build its control-flow graph by the slides’ definitions, with the basic blocks as the only nodes. Give the first answer as a list of line numbers and the other two as numbers.',
		code: [
			' 1.       s := 0',
			' 2.       i := 0',
			' 3.  L1:  if i >= n goto L3',
			' 4.       t := a + i',
			' 5.       if t < 0 goto L2',
			' 6.       s := s + t',
			' 7.  L2:  i := i + 1',
			' 8.       goto L1',
			' 9.  L3:  return s'
		].join('\n'),
		blanks: [
			{
				label: 'Numbers of the lines that are the first instruction of a basic block',
				answer: '1, 3, 4, 6, 7, 9',
				accept: [
					'(1), (3), (4), (6), (7), (9)',
					'1, 3, 4, 6, 7 and 9',
					'1, 3, 4, 6, 7, and 9',
					'(1), (3), (4), (6), (7) and (9)'
				],
				match: 'set',
				wide: true
			},
			{ label: 'Number of edges of the control-flow graph', answer: '7', match: 'number' },
			{
				label: 'Number of basic blocks that have exactly two outgoing edges',
				answer: '2',
				match: 'number'
			}
		],
		cite: { deck: '20', slide: [3, 5] },
		explanation:
			'A block begins at line 1, at every label (lines 3, 7 and 9) and after every branch (lines 4 and 6, and line 9 again), so the blocks are lines 1–2, 3, 4–5, 6, 7–8 and 9. The edges are 1–2 → 3, 3 → 4–5, 3 → 9, 4–5 → 6, 4–5 → 7–8, 6 → 7–8 and 7–8 → 3; the block of line 9 returns and has none. Only the blocks that end in a conditional branch, 3 and 4–5, have two outgoing edges.'
	},
	{
		id: 'local-opt-cfg-edges',
		kind: 'select',
		topic: 'local-opt',
		group: 'local-opt-cfg-fresh',
		tool: 'local-opt',
		prompt:
			'The numbered lines below are the whole body of a function; a label stands in front of the instruction it marks. Its basic blocks are lines 1–2, lines 3–4, line 5, lines 6–7 and line 8. Select every edge that its control-flow graph has by the slides’ definition.',
		code: [
			' 1.       y := 0',
			' 2.       if x > 0 goto L2',
			' 3.       x := 0 - x',
			' 4.       goto L3',
			' 5.  L2:  y := x * 2',
			' 6.  L3:  x := x - 1',
			' 7.       if x > 0 goto L3',
			' 8.       return y'
		].join('\n'),
		options: [
			{
				text: 'From the block of lines 1–2 to the block of lines 3–4.',
				correct: true,
				why: 'When the branch of line 2 is not taken, execution falls through to line 3.'
			},
			{
				text: 'From the block of lines 1–2 to the block of line 5.',
				correct: true,
				why: 'The branch of line 2 jumps to `L2`, the first instruction of that block.'
			},
			{
				text: 'From the block of lines 1–2 to the block of lines 6–7.',
				correct: false,
				why: 'After line 2, execution continues at line 3 or at line 5, never at line 6.'
			},
			{
				text: 'From the block of lines 3–4 to the block of line 5.',
				correct: false,
				why: 'Line 4 is an unconditional `goto`, so execution cannot fall through to line 5.'
			},
			{
				text: 'From the block of lines 3–4 to the block of lines 6–7.',
				correct: true,
				why: 'Line 4 jumps to `L3`, the first instruction of that block.'
			},
			{
				text: 'From the block of line 5 to the block of lines 6–7.',
				correct: true,
				why: 'Line 5 is not a branch, so execution falls through to line 6.'
			},
			{
				text: 'From the block of lines 6–7 to itself.',
				correct: true,
				why: 'The branch of line 7 jumps to `L3`, the first instruction of its own block.'
			},
			{
				text: 'From the block of lines 6–7 to the block of line 8.',
				correct: true,
				why: 'When the branch of line 7 is not taken, execution falls through to line 8.'
			},
			{
				text: 'From the block of line 8 to the block of lines 1–2.',
				correct: false,
				why: 'A block that returns is terminal: no edge leaves it.'
			}
		],
		cite: { deck: '20', slide: [5, 6] },
		explanation:
			'There is an edge from block A to block B if execution can flow from the last instruction in A to the first instruction in B, by a jump to B’s label or by falling through. A conditional branch gives both, an unconditional `goto` gives only the jump, and a block that ends in `return` is terminal.'
	},
	{
		id: 'local-opt-block-example-rewrite',
		kind: 'select',
		topic: 'local-opt',
		group: 'local-opt-dead-rule',
		prompt:
			'The slides consider the basic block below, with its instructions numbered (1) to (4). Select every statement that is true by the slides’ definition of a basic block and by their rule for dead code elimination.',
		code: ['1.  L:', '2.      t := 2 * x', '3.      w := t + x', '4.      if w > 0 goto L’'].join(
			'\n'
		),
		options: [
			{
				text: '(3) can be changed to `w := 3 * x`, because (3) cannot be executed without (2) having been executed right before.',
				correct: true,
				why: 'In a basic block every instruction runs after all the preceding ones, so `t` holds 2 * x when (3) runs.'
			},
			{
				text: 'The change of (3) to `w := 3 * x` would be just as safe if (3) carried a label that another instruction jumps to.',
				correct: false,
				why: 'Then (3) could be reached without (2) having run, and `t` need not hold 2 * x; the four lines would not be one basic block either.'
			},
			{
				text: 'Once (3) is `w := 3 * x`, (2) can be eliminated on the sole ground that no instruction of this block reads `t` any more.',
				correct: false,
				why: '`t` may still be read outside the block; the rule for dead code elimination asks that `t` appear nowhere else in the program.'
			},
			{
				text: 'Once (3) is `w := 3 * x`, (2) can be eliminated if `t` does not appear anywhere else in the program.',
				correct: true,
				why: 'Then `t := 2 * x` is dead by the slides’ rule: it does not contribute to the program’s result.'
			},
			{
				text: 'Execution can leave the block between (2) and (3).',
				correct: false,
				why: 'Execution cannot jump out of a basic block except at its end, and (2) is not a branch.'
			}
		],
		cite: { deck: '20', slide: [3, 18] },
		explanation:
			'There is no way for (3) to be executed without (2) having been executed right before, so `t + x` is 2 * x + x and (3) can become `w := 3 * x`. Whether (2) can then go is a question about the rest of the program: by the rule for dead code elimination, `t := 2 * x` is dead if `t` does not appear anywhere else in the program, which the block alone does not show.'
	},
	{
		id: 'local-opt-granularity-of-pass',
		kind: 'select',
		topic: 'local-opt',
		prompt:
			'A pass deletes the assignment `x := 3` from a basic block after checking, on every path of the function’s control-flow graph that continues from this assignment, that `x` is not read before it is assigned again. The pass looks at no other function. By the slides’ classification of optimizations, select every statement that is true of this pass.',
		options: [
			{
				text: 'It is a local optimization.',
				correct: false,
				why: 'A local optimization applies to a basic block in isolation; this pass follows the paths that leave the block.'
			},
			{
				text: 'It is a global optimization.',
				correct: true,
				why: 'It applies to one control-flow graph, the body of one function, in isolation.'
			},
			{
				text: 'It is an inter-procedural optimization.',
				correct: false,
				why: 'It does not apply across function boundaries: it looks at no other function.'
			},
			{
				text: 'It is a local optimization, because the statement it deletes lies inside a single basic block.',
				correct: false,
				why: 'The granularity is what the optimization applies to, and this one needs the whole control-flow graph to decide.'
			},
			{
				text: 'A pass that reached the same decision by also reading the bodies of the functions called on those paths would belong to the same class.',
				correct: false,
				why: 'An optimization that applies across function boundaries is inter-procedural, not global.'
			},
			{
				text: 'It needs no analysis beyond the basic block that holds `x := 3`.',
				correct: false,
				why: 'Its check runs over every path of the control-flow graph from the assignment, which is more than the block.'
			}
		],
		cite: { deck: '20', slide: 8 },
		explanation:
			'The slides give three granularities: local optimizations apply to a basic block in isolation, global optimizations apply to a control-flow graph (a function body) in isolation, and inter-procedural optimizations apply across function boundaries. A pass that reasons over the paths of one function’s graph and nothing else is global.'
	},
	{
		id: 'local-opt-algebraic-rewrites',
		kind: 'select',
		topic: 'local-opt',
		group: 'local-opt-algebraic',
		tool: 'local-opt',
		prompt:
			'Arithmetic is on integers and never overflows, `**` is exponentiation, `x << k` multiplies `x` by 2 to the power `k`, and `t` is a fresh temporary. Select every rewriting that leaves each variable other than `t` with the same value as the original statement does, whatever values the variables hold beforehand.',
		options: [
			{
				text: '`x := x + 0` is deleted.',
				correct: true,
				why: 'The statement leaves `x` as it was, so it can be deleted.'
			},
			{
				text: '`y := x * 1` is deleted.',
				correct: false,
				why: '`y` still has to receive the value of `x`: the statement simplifies to `y := x`. Only `x := x * 1` can be deleted.'
			},
			{
				text: '`x := x * 0` is deleted.',
				correct: false,
				why: 'The statement sets `x` to 0; it is simplified to `x := 0`, not deleted.'
			},
			{
				text: '`x := x * 0` becomes `x := 0`.',
				correct: true,
				why: 'A product with 0 is 0.'
			},
			{
				text: '`y := y ** 2` becomes `y := y * y`.',
				correct: true,
				why: 'A square is one multiplication.'
			},
			{
				text: '`y := y ** 2` becomes `y := y << 1`.',
				correct: false,
				why: '`y << 1` is 2 * y, not y * y.'
			},
			{
				text: '`x := x * 16` becomes `x := x << 4`.',
				correct: true,
				why: '16 is 2 to the power 4, as the slide’s `x * 8` is `x << 3`.'
			},
			{
				text: '`x := x * 15` becomes `t := x << 4` followed by `x := t - x`.',
				correct: true,
				why: '16 * x - x is 15 * x; this is the slide’s own rewriting.'
			},
			{
				text: '`x := x * 15` becomes `t := x << 4` followed by `x := x - t`.',
				correct: false,
				why: 'x - 16 * x is -15 * x: the operands of the subtraction are the wrong way round.'
			},
			{
				text: '`x := x * 7` becomes `t := x << 3` followed by `x := t - x`.',
				correct: true,
				why: '8 * x - x is 7 * x, by the same pattern as `x * 15`.'
			}
		],
		cite: { deck: '20', slide: 11 },
		explanation:
			'The slide deletes `x := x + 0` and `x := x * 1`, and simplifies `x := x * 0` to `x := 0`, `y := y ** 2` to `y := y * y`, `x := x * 8` to `x := x << 3` and `x := x * 15` to `t := x << 4; x := t - x`. A statement can be deleted only when it leaves its own target unchanged, and a product with 2ᵏ or 2ᵏ − 1 becomes a shift, or a shift and a subtraction.'
	},
	{
		id: 'local-opt-algebraic-shift-amounts',
		kind: 'fill',
		topic: 'local-opt',
		group: 'local-opt-algebraic',
		tool: 'local-opt',
		prompt:
			'Complete the rewritings in the manner of the slide on algebraic simplification. `x << k` multiplies `x` by 2 to the power `k`, and `t` is a fresh temporary. Each blank after `<<` is a number; each of the other two blanks is one operator.',
		code: [
			'x := x * 32    ⇒    x := x << [[1]]',
			'x := x * 31    ⇒    t := x << [[2]];  x := t [[3]] x',
			'y := y ** 2    ⇒    y := y [[4]] y'
		].join('\n'),
		blanks: [
			{ label: 'Shift amount for x * 32', answer: '5', match: 'number' },
			{ label: 'Shift amount for x * 31', answer: '5', match: 'number' },
			{ label: 'Operator between t and x', answer: '-', match: 'code' },
			{ label: 'Operator between y and y', answer: '*', match: 'code' }
		],
		cite: { deck: '20', slide: 11 },
		explanation:
			'32 is 2⁵, so the product is a shift by 5, as the slide turns `x * 8` into `x << 3`. 31 is 2⁵ − 1, so x * 31 is (x << 5) − x, as the slide turns `x * 15` into `t := x << 4; x := t - x`. A square is one multiplication, `y * y`. Replacing an operator by a cheaper one in this way is what the review list calls strength reduction; the slide notes that `<<` is faster than `*` on some machines, but not on all.'
	},
	{
		id: 'local-opt-folding-branches',
		kind: 'select',
		topic: 'local-opt',
		tool: 'local-opt',
		prompt:
			'The numbered lines below are the whole body of a function. Constant folding evaluates the comparisons of lines 1 and 3 at compile time. Each of these two lines is then deleted or replaced by an unconditional `goto`, whichever keeps the behaviour of the function; no other line is changed, and the lines that remain keep their numbers. Select every statement that is true of the result.',
		code: [
			' 1.       if 3 < 1 goto L1',
			' 2.       x := 1',
			' 3.       if 4 > 2 goto L2',
			' 4.       x := 2',
			' 5.  L1:  x := x + 1',
			' 6.  L2:  return x'
		].join('\n'),
		options: [
			{
				text: 'Line 1 is deleted.',
				correct: true,
				why: '3 < 1 is false, so the jump is never taken and the instruction does nothing.'
			},
			{
				text: 'Line 1 is replaced by `goto L1`.',
				correct: false,
				why: 'That would be right for a comparison that is true; 3 < 1 is false.'
			},
			{
				text: 'Line 3 is replaced by `goto L2`.',
				correct: true,
				why: '4 > 2 is true, so the jump is always taken.'
			},
			{
				text: 'Line 3 is deleted.',
				correct: false,
				why: 'Without the jump, execution would fall through into line 4 and the function would return 3.'
			},
			{
				text: 'In the control-flow graph of the result, no path from the initial node leads to the block that holds line 4.',
				correct: true,
				why: 'Line 4 follows the unconditional `goto` of line 3 and carries no label, so no edge enters its block: it is unreachable code.'
			},
			{
				text: 'In the control-flow graph of the result, no path from the initial node leads to the block that holds line 5.',
				correct: true,
				why: 'No jump to `L1` is left, and the only edge into this block comes from the block of line 4, which is itself unreachable.'
			},
			{
				text: 'In the control-flow graph of the result, no path from the initial node leads to the block that holds line 6.',
				correct: false,
				why: 'The initial node is the block of lines 2–3, and its `goto L2` gives an edge to the block of line 6.'
			},
			{
				text: 'Every execution of the result returns 1.',
				correct: true,
				why: 'Execution runs `x := 1`, jumps to `L2` and returns `x`.'
			}
		],
		cite: { deck: '20', slide: [12, 13] },
		explanation:
			'Operations on constants can be computed at compile time, and that includes the condition of a branch: a condition that is false makes the branch disappear, a condition that is true makes it an unconditional jump. The result is `x := 1`, `goto L2`, `x := 2`, `L1: x := x + 1`, `L2: return x`. Its blocks are lines 2–3, 4, 5 and 6, with edges from 2–3 to 6, from 4 to 5 and from 5 to 6, so lines 4 and 5 cannot be reached along any path: folding has produced unreachable code.'
	},
	{
		id: 'local-opt-folding-danger',
		kind: 'open',
		topic: 'local-opt',
		prompt:
			'The slides ask when constant folding might be dangerous and show the expression `cond ? x : (1 / 0)`. Explain what a compiler that folds every operation on constants does with this expression and how that differs from what the program does at run time. Which requirement that the slides place on optimization does this folding break?',
		answer:
			'`1 / 0` is an operation on two constants, so constant folding computes it at compile time. The division by zero then happens inside the compiler, which fails or has no value to put in its place, although the program itself divides only when `cond` is false and may never do so. A program that may run without error would no longer compile, or would behave differently, and optimization should not alter what the program computes; the compiler therefore has to leave `1 / 0` to run time.',
		rubric: [
			'`1 / 0` has constant operands, so constant folding evaluates it at compile time.',
			'Evaluating it is a division by zero: the error occurs in the compiler, or the compiler has no value to put in its place.',
			'At run time the division is executed only when `cond` is false, possibly never.',
			'Folding therefore changes the behaviour of a program that may run without error, and optimization should not alter what the program computes.'
		],
		cite: { deck: '20', slide: [7, 12] },
		explanation:
			'Constant folding computes operations on constants at compile time, so it moves the evaluation of `1 / 0` from run time, where it may never happen, into the compiler. Optimization should not alter what the program computes, so an operation whose evaluation fails must not be folded.'
	},
	{
		id: 'local-opt-single-assignment-rewrite',
		kind: 'fill',
		topic: 'local-opt',
		group: 'local-opt-single-assignment',
		tool: 'local-opt',
		prompt:
			'In the slides’ single assignment form (SSA form), each assignment is to a temporary that has **not appeared already** in the basic block. Rewrite the basic block below into this form as the slides do: an assignment goes to a fresh temporary when, and only when, that condition requires it, and the later uses of the name read the fresh temporary. The fresh temporary for a name is the name followed by 1 (`p1`, `q1`, `r1`, `s1`).',
		code: [
			'1.  p := q + r',
			'2.  q := p * 2',
			'3.  p := q - r',
			'4.  r := p + q',
			'5.  s := r * p'
		].join('\n'),
		blanks: [
			{
				label: 'Line 2 after the rewriting (the whole statement)',
				answer: 'q1 := p * 2',
				accept: ['q1 = p * 2'],
				match: 'code',
				wide: true
			},
			{
				label: 'Line 5 after the rewriting (the whole statement)',
				answer: 's := r1 * p1',
				accept: ['s = r1 * p1'],
				match: 'code',
				wide: true
			},
			{ label: 'Number of fresh temporaries introduced', answer: '3', match: 'number' }
		],
		cite: { deck: '20', slide: 14 },
		explanation:
			'A name has appeared already whether it was read or assigned. `q` and `r` are read in line 1 and `p` is assigned there, so lines 2, 3 and 4 assign `q1`, `p1` and `r1`: the block becomes `p := q + r`, `q1 := p * 2`, `p1 := q1 - r`, `r1 := p1 + q1`, `s := r1 * p1`. `s` has not appeared before line 5 and keeps its name. The slides’ own example renames `a` in `a := x` for the same reason: `a` was read in the statement before.'
	},
	{
		id: 'local-opt-cse-why-single-assignment',
		kind: 'open',
		topic: 'local-opt',
		group: 'local-opt-cse-single-assignment',
		prompt:
			'Common subexpression elimination, as the slides state it, replaces `w := y + z` by `w := x` when `x := y + z` stands earlier in the same basic block. It assumes that the block is in the slides’ single assignment form (SSA form), where each assignment is to a name that has not appeared already in the block. Explain why this form makes the replacement correct, and give a block of three statements, the first `x := y + z` and the third `w := y + z`, whose second statement makes the replacement wrong.',
		answer:
			'In the form no assignment is to a name that has already appeared in the block, so after `x := y + z` none of `y`, `z` and `x` can be assigned: both right-hand sides compute the same value, and `x` still holds it when `w := y + z` is reached. Without the form this can fail, for example in `x := y + z`, `y := 1`, `w := y + z`: the second `y + z` reads the new `y`, so `w := x` would give `w` the old sum instead. An assignment to `x` as the second statement, such as `x := 0`, breaks the replacement in the same way: `w := x` would then give `w` the value 0.',
		rubric: [
			'In the form, `y` and `z` cannot be assigned after `x := y + z`, because they have already appeared; so the two right-hand sides compute the same value.',
			'`x` cannot be assigned again either, so it still holds that value when `w := y + z` is reached.',
			'The second statement of the example changes `x`, `y` or `z`: it assigns one of these names, which have already appeared in the block, or it changes one of them through a pointer or a call.',
			'It is said why `w := x` is wrong in the example: `w` would receive a value other than the one the original block computes.'
		],
		cite: { deck: '20', slide: [14, 15] },
		explanation:
			'The slides assume a block in single assignment form, where all assignments with the same right-hand side compute the same value. That holds because a name that has appeared is never assigned again, so neither the operands nor the variable holding the earlier result can change in between.'
	},
	{
		id: 'local-opt-cse-without-single-assignment',
		kind: 'select',
		topic: 'local-opt',
		group: 'local-opt-cse-single-assignment',
		tool: 'local-opt',
		prompt:
			'The basic block below is **not** in the slides’ single assignment form (SSA form). Select every replacement that leaves the value assigned by its line unchanged, whatever values `b` and `c` hold on entry to the block.',
		code: [
			'1.  a := b + c',
			'2.  d := b + c',
			'3.  b := a * 2',
			'4.  e := b + c',
			'5.  f := a * 2',
			'6.  a := c + 1',
			'7.  g := a * 2',
			'8.  h := c + 1'
		].join('\n'),
		options: [
			{
				text: 'Line 2 by `d := a`.',
				correct: true,
				why: 'Nothing is assigned between lines 1 and 2, so `a` holds b + c.'
			},
			{
				text: 'Line 4 by `e := a`.',
				correct: false,
				why: 'Line 3 assigns `b`, so `b + c` in line 4 is not the value that line 1 put in `a`.'
			},
			{
				text: 'Line 4 by `e := d`.',
				correct: false,
				why: '`d` holds the sum computed with the old `b`, like `a`.'
			},
			{
				text: 'Line 5 by `f := b`.',
				correct: true,
				why: 'Line 3 put a * 2 in `b`, and neither `a` nor `b` is assigned between lines 3 and 5.'
			},
			{
				text: 'Line 7 by `g := b`.',
				correct: false,
				why: 'Line 6 assigns `a`, so `a * 2` in line 7 is not the value that line 3 put in `b`.'
			},
			{
				text: 'Line 7 by `g := f`.',
				correct: false,
				why: '`f` holds the product computed with the old `a`, like `b`.'
			},
			{
				text: 'Line 8 by `h := a`.',
				correct: true,
				why: 'Line 6 put c + 1 in `a`, and neither `a` nor `c` is assigned between lines 6 and 8.'
			}
		],
		cite: { deck: '20', slide: 15 },
		explanation:
			'`w := y + z` can become `w := x` only while `x` still holds the value of `y + z`: neither the operands nor `x` may have been assigned since `x := y + z`. That is so for lines 2, 5 and 8. Line 3 changes `b` before line 4 and line 6 changes `a` before line 7, so those right-hand sides repeat an earlier text with a different value; in single assignment form the texts themselves would differ (`b1 + c`, `a1 * 2`).'
	},
	{
		id: 'local-opt-copy-propagation-reassigned',
		kind: 'select',
		topic: 'local-opt',
		group: 'local-opt-single-assignment',
		tool: 'local-opt',
		prompt:
			'The basic block below is **not** in the slides’ single assignment form (SSA form). Select every statement that is true, whatever value `b` holds on entry to the block.',
		code: [
			'1.  a := b',
			'2.  c := a + 1',
			'3.  b := c * 2',
			'4.  d := a + b',
			'5.  a := d',
			'6.  e := a - b'
		].join('\n'),
		options: [
			{
				text: 'Replacing line 2 by `c := b + 1` leaves the value assigned to `c` unchanged.',
				correct: true,
				why: 'Neither `a` nor `b` is assigned between lines 1 and 2, so `a` and `b` hold the same value there.'
			},
			{
				text: 'Replacing line 4 by `d := b + b` leaves the value assigned to `d` unchanged.',
				correct: false,
				why: 'Line 3 assigns `b` after the copy, so in line 4 `a` holds the old value of `b`, not the new one.'
			},
			{
				text: 'Replacing line 6 by `e := b - b` leaves the value assigned to `e` unchanged.',
				correct: false,
				why: 'Line 5 makes `a` a copy of `d`; it is no longer a copy of `b`.'
			},
			{
				text: 'Replacing line 6 by `e := d - b` leaves the value assigned to `e` unchanged.',
				correct: true,
				why: 'Line 5 is the copy `a := d`, and neither `a` nor `d` is assigned between lines 5 and 6.'
			},
			{
				text: 'In the single assignment form of the block, where line 3 assigns `b1`, line 5 assigns `a1` and the later uses read these names, every use of `a` after line 1 can be replaced by `b`.',
				correct: true,
				why: 'There `b` is never assigned, so `a` equals `b` in lines 2 and 4, the only lines that still read `a`.'
			},
			{
				text: 'Copy propagation, once it has replaced the uses of `a`, also deletes the copy `a := b` itself.',
				correct: false,
				why: 'Copy propagation only replaces uses; a copy that has become dead is removed by dead code elimination.'
			}
		],
		cite: { deck: '20', slide: 16 },
		explanation:
			'If `w := x` appears in a block, the later uses of `w` can be replaced with uses of `x`, provided that neither has been assigned in between, which single assignment form guarantees. Here line 3 assigns `b` and line 5 assigns `a`, so the copy of line 1 holds only up to line 2 and the copy of line 5 from there on. Copy propagation does not make the program smaller or faster by itself; it might enable constant folding and dead code elimination.'
	},
	{
		id: 'local-opt-copy-and-fold-trace',
		kind: 'fill',
		topic: 'local-opt',
		group: 'local-opt-worked-example',
		tool: 'local-opt',
		prompt:
			'Copy propagation and constant folding are applied to the basic block on the left, one after the other, again and again until neither changes it. Here copy propagation also replaces a use of a variable by the constant that the block assigned to it. No other optimization is applied. Give the right-hand sides of the final block as numbers.',
		code: [
			'a := 4                a := 4',
			'b := a + 2     ⇒      b := [[1]]',
			'c := b * a            c := [[2]]',
			'd := c - b            d := [[3]]'
		].join('\n'),
		blanks: [
			{ label: 'Right-hand side of b', answer: '6', match: 'number' },
			{ label: 'Right-hand side of c', answer: '24', match: 'number' },
			{ label: 'Right-hand side of d', answer: '18', match: 'number' }
		],
		cite: { deck: '20', slide: 17 },
		explanation:
			'Propagating `a := 4` gives `b := 4 + 2` and `c := b * 4`; folding gives `b := 6`. The next round gives `c := 6 * 4`, folded to 24, and `d := c - 6`; the round after gives `d := 24 - 6`, folded to 18. Each folding produces a new constant for the next propagation; the slides’ example of copy propagation and constant folding reaches `x := 10` and `y := 16` in the same way.'
	},
	{
		id: 'local-opt-worked-example-trace',
		kind: 'fill',
		topic: 'local-opt',
		group: 'local-opt-worked-example',
		tool: 'local-opt',
		prompt:
			'The slides optimize the basic block below in six steps: algebraic optimization, copy propagation, constant folding, common subexpression elimination, copy propagation again, and dead code elimination. The algebraic step rewrites the first statement to `a := x * x` and the fifth to `e := b + b`. Complete what the slides show after the later steps.\n\nAfter the first copy propagation, the fourth statement is `d :=` [[1]] and the fifth is `e :=` [[2]].\n\nAfter constant folding, the fifth statement is `e :=` [[3]].\n\nAfter common subexpression elimination, the fourth statement is `d :=` [[4]].\n\nAfter the second copy propagation, the last statement is `g :=` [[5]].\n\nThe final form, after dead code elimination, has [[6]] statements.',
		code: [
			'a := x ** 2',
			'b := 3',
			'c := x',
			'd := c * c',
			'e := b * 2',
			'f := a + d',
			'g := e * f'
		].join('\n'),
		blanks: [
			{
				label: 'Right-hand side of d after the first copy propagation',
				answer: 'x * x',
				match: 'code'
			},
			{
				label: 'Right-hand side of e after the first copy propagation',
				answer: '3 + 3',
				match: 'code'
			},
			{ label: 'Right-hand side of e after constant folding', answer: '6', match: 'number' },
			{
				label: 'Right-hand side of d after common subexpression elimination',
				answer: 'a',
				match: 'code'
			},
			{
				label: 'Right-hand side of g after the second copy propagation',
				answer: '6 * f',
				match: 'code'
			},
			{ label: 'Number of statements in the final form', answer: '3', match: 'number' }
		],
		cite: { deck: '20', slide: [20, 32] },
		explanation:
			'Copy propagation replaces `c` by `x` and `b` by 3: `d := x * x`, `e := 3 + 3`. Folding gives `e := 6`. `x * x` is already held by `a`, so `d := a`. The second copy propagation gives `f := a + a` and `g := 6 * f`; then `b := 3`, `c := x`, `d := a` and `e := 6` are dead, and the final form is `a := x * x`, `f := a + a`, `g := 6 * f`.'
	},
	{
		id: 'local-opt-worked-example-constant',
		kind: 'choice',
		topic: 'local-opt',
		group: 'local-opt-worked-example',
		prompt:
			'The slides’ worked example contains `b := 3` and, after its algebraic step, `e := b + b`. One step later the statement reads `e := 3 + 3`. Under which name do the slides perform the step that makes this change?',
		options: [
			{
				text: 'Copy propagation',
				correct: true,
				why: 'The slides treat `b := 3` like a copy `w := x` and replace the later uses of `b` by 3 under this title.'
			},
			{
				text: 'Constant propagation',
				correct: false,
				why: 'No step of the example carries this title: within a basic block the slides replace `b` by 3 under the title Copy propagation.'
			},
			{
				text: 'Constant folding',
				correct: false,
				why: 'Constant folding is the step after it: it computes 3 + 3 and gives `e := 6`.'
			},
			{
				text: 'Algebraic optimization',
				correct: false,
				why: 'That step came before: it rewrote `b * 2` as `b + b`.'
			},
			{
				text: 'Common subexpression elimination',
				correct: false,
				why: 'That step replaces a repeated right-hand side: `d := x * x` becomes `d := a`.'
			},
			{
				text: 'Dead code elimination',
				correct: false,
				why: 'That step removes whole statements; it does not change an operand.'
			}
		],
		cite: { deck: '20', slide: [23, 24] },
		explanation:
			'On the two slides titled Copy propagation, `c := x` turns `d := c * c` into `d := x * x` and `b := 3` turns `e := b + b` into `e := 3 + 3`: within a block, the slides propagate a constant the way they propagate a copy. Constant folding then computes `e := 6`.'
	},
	{
		id: 'local-opt-dead-code-rounds',
		kind: 'fill',
		topic: 'local-opt',
		group: 'local-opt-dead-rule',
		tool: 'local-opt',
		prompt:
			'Of the variables assigned in the basic block below, only `f` appears anywhere else in the program. Dead code elimination applies the slides’ rule for a dead statement again and again, until no statement of the block is dead. Give each answer as a list of line numbers.',
		code: [
			'1.  a := x + y',
			'2.  b := a',
			'3.  c := b * 2',
			'4.  d := a + 1',
			'5.  e := d',
			'6.  f := c + b'
		].join('\n'),
		blanks: [
			{
				label: 'Lines eliminated when dead code elimination is run on the block as written',
				answer: '4, 5',
				accept: ['(4), (5)', '4 and 5', '(4) and (5)'],
				match: 'set'
			},
			{
				label:
					'Lines eliminated when copy propagation is run on the block first and dead code elimination after it',
				answer: '2, 4, 5',
				accept: ['(2), (4), (5)', '2, 4 and 5', '2, 4, and 5', '(2), (4) and (5)'],
				match: 'set'
			}
		],
		cite: { deck: '20', slide: 18 },
		explanation:
			'`w := rhs` is dead if `w` does not appear anywhere else in the program. As written, `e` appears only in line 5, so line 5 is dead; with it gone `d` appears only in line 4, so line 4 is dead too, while `b` is still read in lines 3 and 6. Copy propagation turns those lines into `c := a * 2` and `f := c + a`; then `b` appears only in line 2, and line 2 is eliminated as well.'
	},
	{
		id: 'local-opt-one-pass-applies',
		kind: 'select',
		topic: 'local-opt',
		group: 'local-opt-dead-rule',
		tool: 'local-opt',
		prompt:
			'Of the variables assigned in the basic block below, only `d` appears anywhere else in the program. Each optimization listed is applied **alone, once**, to the block as written, by its rule on the slides. Select every optimization that changes the block.',
		code: ['a := x + y', 'b := a', 'c := b * b', 'd := c + a'].join('\n'),
		options: [
			{
				text: 'Algebraic simplification',
				correct: false,
				why: 'No statement adds 0, multiplies by a constant or raises to the power 2.'
			},
			{
				text: 'Constant folding',
				correct: false,
				why: 'No operation has constants for its operands.'
			},
			{
				text: 'Common subexpression elimination',
				correct: false,
				why: 'No two statements have the same right-hand side.'
			},
			{
				text: 'Copy propagation',
				correct: true,
				why: 'After `b := a`, the uses of `b` are replaced: `c := b * b` becomes `c := a * a`.'
			},
			{
				text: 'Dead code elimination',
				correct: false,
				why: 'Every assigned variable appears elsewhere: `a`, `b` and `c` later in the block, `d` outside it. `b := a` is dead only after copy propagation.'
			}
		],
		cite: { deck: '20', slide: [11, 19] },
		explanation:
			'Only copy propagation finds something to do, and it gives `c := a * a`. That leaves `b` with no other appearance, so dead code elimination can then remove `b := a`. Each local optimization does very little by itself, and performing one enables others, which is why optimizing compilers perform them repeatedly.'
	},
	{
		id: 'local-opt-dead-and-unreachable',
		kind: 'select',
		topic: 'local-opt',
		group: 'local-opt-dead-rule',
		prompt:
			'Select every statement that agrees with what the slides say about dead code and unreachable code.',
		options: [
			{
				text: 'A dead statement does not contribute to the program’s result.',
				correct: true,
				why: 'The slides define dead as "does not contribute to the program’s result".'
			},
			{
				text: 'Unreachable code is code that cannot be reached along any path.',
				correct: true,
				why: 'This is the slides’ description of unreachable code.'
			},
			{
				text: 'A statement is dead only if it can never be executed.',
				correct: false,
				why: 'That takes dead for unreachable: in the slides’ example, `a := x1` is executed, yet it is dead because `a` appears nowhere else once `x := 2 * a` has become `x2 := 2 * x1`.'
			},
			{
				text: '`w := rhs` in a basic block is dead if `w` does not appear anywhere else in the program.',
				correct: true,
				why: 'This is the slides’ rule for dead code elimination.'
			},
			{
				text: '`w := rhs` in a basic block is dead as soon as `w` does not appear anywhere else in that basic block.',
				correct: false,
				why: 'The rule looks at the whole program: another block may still read `w`.'
			},
			{
				text: 'Removing unreachable code makes the program smaller.',
				correct: true,
				why: 'The slides say so; the removed instructions were part of the code.'
			},
			{
				text: 'Removing unreachable code always makes the program faster.',
				correct: false,
				why: 'The slides say "sometimes also faster", not always.'
			}
		],
		cite: { deck: '20', slide: [13, 18] },
		explanation:
			'The slides eliminate two kinds of code: dead code, which does not contribute to the program’s result, and unreachable code, which cannot be reached along any path. A statement `w := rhs` is dead if `w` does not appear anywhere else in the program, not merely in its block. Removing unreachable code makes the program smaller and sometimes also faster.'
	},
	{
		id: 'local-opt-peephole-statements',
		kind: 'select',
		topic: 'local-opt',
		group: 'local-opt-peephole',
		prompt:
			'Select every statement that the slides make about peephole optimization or about the optimizations presented before it.',
		options: [
			{
				text: 'Peephole optimization improves assembly code.',
				correct: true,
				why: 'The slides introduce it as an optimization on assembly code.'
			},
			{
				text: 'The optimizations presented before peephole optimization work on intermediate code and are target independent.',
				correct: true,
				why: 'The slides say so, and add that they can be applied on assembly language also.'
			},
			{
				text: 'A peephole is a short sequence of instructions, usually contiguous.',
				correct: true,
				why: 'This is the slides’ definition of the peephole.'
			},
			{
				text: 'The optimizer replaces the sequence in the peephole with an equivalent but faster one.',
				correct: true,
				why: 'The replacement must be equivalent, and it is chosen because it is faster.'
			},
			{
				text: 'In a replacement rule `i1, …, in → j1, …, jm`, the left-hand side is the improved version of the right-hand side.',
				correct: false,
				why: 'It is the other way round: the right-hand side is the improved version of the left-hand side.'
			},
			{
				text: 'Every replacement rule has as many instructions on its right-hand side as on its left-hand side.',
				correct: false,
				why: 'n and m are independent: the slides’ rules go from two instructions to one, and `move $a $a →` goes from one to none.'
			},
			{
				text: 'The rule `move $a $b, move $b $a → move $a $b` assumes that `move $b $a` is not the target of a jump.',
				correct: true,
				why: 'The slides state this assumption with the rule.'
			},
			{
				text: 'The rule `addiu $a $b k, lw $c ($a) → lw $c k($b)` assumes that `$b` is dead.',
				correct: false,
				why: 'It assumes that `$a` is dead: the rewritten code no longer sets `$a`.'
			},
			{
				text: 'Many basic block optimizations can be cast as peephole optimizations.',
				correct: true,
				why: 'The slides give `addiu $a $b 0 → move $a $b` and `move $a $a →` as examples.'
			},
			{
				text: 'Like local optimizations, peephole optimizations need to be applied repeatedly.',
				correct: true,
				why: 'One replacement can set up another: the two example rules together eliminate `addiu $a $a 0`.'
			}
		],
		cite: { deck: '20', slide: [33, 35] },
		explanation:
			'The optimizations before this point work on intermediate code and are target independent; peephole optimization improves assembly code. A peephole is a short sequence of (usually contiguous) instructions that the optimizer replaces with an equivalent but faster one, by replacement rules whose right-hand side is the improved version of the left-hand side. The two example rules carry assumptions: `move $b $a` is not the target of a jump, and `$a` is dead.'
	},
	{
		id: 'local-opt-peephole-apply',
		kind: 'fill',
		topic: 'local-opt',
		group: 'local-opt-peephole',
		tool: 'local-opt',
		prompt:
			'The four replacement rules of the slides are applied to the six instructions below until no rule applies. None of the instructions is the target of a jump. `$t4` is dead after the `lw`: its value is not read again before `move $t4 $t5` overwrites it. Write the instruction that is asked for as the rules write instructions.',
		code: [
			'Rules:  move $a $b, move $b $a  →  move $a $b',
			'        addiu $a $b k, lw $c ($a)  →  lw $c k($b)',
			'        addiu $a $b 0  →  move $a $b',
			'        move $a $a  →                 (the instruction is deleted)',
			'',
			'Code:   addiu $t1 $t1 0',
			'        move $t2 $t3',
			'        move $t3 $t2',
			'        addiu $t4 $sp 8',
			'        lw $t5 ($t4)',
			'        move $t4 $t5'
		].join('\n'),
		blanks: [
			{ label: 'Number of rule applications made in total', answer: '4', match: 'number' },
			{ label: 'Number of instructions left', answer: '3', match: 'number' },
			{
				label: 'The lw instruction that is left',
				answer: 'lw $t5 8($sp)',
				accept: ['lw $t5, 8($sp)'],
				match: 'code',
				wide: true
			}
		],
		cite: { deck: '20', slide: [34, 35] },
		explanation:
			'`addiu $t1 $t1 0` becomes `move $t1 $t1` by the third rule and is then deleted by the fourth; the two moves become `move $t2 $t3` by the first rule; `addiu $t4 $sp 8` and the load become `lw $t5 8($sp)` by the second, whose assumption holds because `$t4` is dead after the load. These four applications leave three instructions: `move $t2 $t3`, `lw $t5 8($sp)` and `move $t4 $t5`, to which no rule applies.'
	},
	{
		id: 'local-opt-peephole-jump-target',
		kind: 'open',
		topic: 'local-opt',
		group: 'local-opt-peephole',
		prompt:
			'The slides give the peephole rule `move $a $b, move $b $a → move $a $b` with the assumption that `move $b $a` is not the target of a jump. Explain why the second `move` can be dropped when the assumption holds, and what goes wrong if the rule is applied when it does not hold.',
		answer:
			'After `move $a $b` the registers `$a` and `$b` hold the same value, so a `move $b $a` that runs right after it copies a value into a register that already holds it, and it can be dropped. If another instruction jumps to `move $b $a`, execution can arrive there without having executed `move $a $b`; `$a` and `$b` may then differ, and the second move does real work. Deleting it would change what the program computes on that path.',
		rubric: [
			'After the first move both registers hold the same value, so the second move changes nothing when it runs right after the first.',
			'If the second move is the target of a jump, it can be executed without the first move having been executed just before.',
			'On that path the two registers may differ, so removing the second move changes the program’s result.'
		],
		cite: { deck: '20', slide: 34 },
		explanation:
			'The rule is safe only when the two instructions always run one after the other, which is what the condition on jump targets secures: the same reasoning that lets a local optimization rely on the earlier instructions of a basic block.'
	}
];
