import type { Question } from '$lib/components/exam/types';

const EXAMPLE_1 = `  X := 3
  if B > 0 goto L1
  Y := Z + W
  goto L2
L1:
  Y := 0
L2:
  A := 2 * X`;

const EXAMPLE_2 = `  X := 3
  if B > 0 goto L1
  Y := Z + W
  X := 4
  goto L2
L1:
  Y := 0
L2:
  A := 2 * X`;

const LOOP_EXAMPLE = `  X := 3
  if B > 0 goto L1
  Y := Z + W
  goto L2
L1:
  Y := 0
L2:
  A := 2 * X
  if A < B goto L1`;

export const questions: Question[] = [
	{
		id: 'global-opt-replace-uses-loop',
		kind: 'select',
		topic: 'global-opt',
		prompt:
			'In the code below, the branch at `L1` is reached from `Z := X + Y` and, around the loop, from `X := Z - 1`. Select every replacement of a use by a constant that the correctness condition of the slides for global constant propagation allows.',
		code: `  X := 5
  Y := 1
  Z := X + Y
L1:
  if Z > N goto L2
  Y := 2
  Z := Z + Y
  X := Z - 1
  goto L1
L2:
  W := X + Y`,
		options: [
			{
				text: 'In `W := X + Y`, replace `Y` by 2.',
				correct: false,
				why: 'On the path that leaves at `L1` without entering the loop body, the last assignment to `Y` is `Y := 1`.'
			},
			{
				text: 'In `Z := X + Y`, replace `X` by 5.',
				correct: true,
				why: 'The only path to this statement has `X := 5` as its last assignment to `X`.'
			},
			{
				text: 'In `Z := Z + Y`, replace `Y` by 2.',
				correct: true,
				why: 'Every path to this statement passes `Y := 2` immediately before it.'
			},
			{
				text: 'In `W := X + Y`, replace `X` by 5.',
				correct: false,
				why: 'A path through the loop body reaches `W := X + Y` with `X := Z - 1` as the last assignment to `X`.'
			},
			{
				text: 'In `Z := X + Y`, replace `Y` by 1.',
				correct: true,
				why: 'The loop jumps back to `L1`, below this statement, so the only path to it has `Y := 1` as its last assignment to `Y`.'
			},
			{
				text: 'In `if Z > N goto L2`, replace `Z` by 6.',
				correct: false,
				why: 'No path ends with an assignment `Z := 6`: the last assignment to `Z` is `Z := X + Y` on one path and `Z := Z + Y` on the paths around the loop.'
			}
		],
		cite: { deck: '21', slide: [8, 11] },
		explanation:
			'A use of x may be replaced by a constant k only if on every path to the use the last assignment to x is `x := k`, and "all paths" includes paths around loops. `Z := X + Y` is reached only by the straight-line path through `X := 5` and `Y := 1`, and every path to `Z := Z + Y` ends with `Y := 2`. `W := X + Y` is reached both without entering the loop body (last assignments `X := 5` and `Y := 1`) and after it (`X := Z - 1` and `Y := 2`), so neither use there has one constant on every path.',
		tool: 'dataflow'
	},
	{
		id: 'global-opt-diamond-values',
		kind: 'fill',
		topic: 'global-opt',
		prompt:
			'Global constant propagation is run on the code below with the eight rules of the slides, one variable at a time; rule 7 (`x := f(…)`) is applied to every assignment to `x` whose right-hand side is not a constant. `Z := X + Y` is reached from the second `X := 2` and from `Y := 3`. Give the value that the finished analysis associates with each point, as ⊥, a constant or ⊤ (the words `bottom` and `top` are accepted).\n\n`C(X, Z := X + Y, in)` = [[1]]\n\n`C(Y, Y := X + 1, out)` = [[2]]\n\n`C(Y, Y := 3, out)` = [[3]]\n\n`C(Y, Z := X + Y, in)` = [[4]]',
		code: `  X := 2
  if A > 0 goto L1
  Y := X + 1
  X := 2
  goto L2
L1:
  Y := 3
L2:
  Z := X + Y`,
		blanks: [
			{ label: 'C(X, Z := X + Y, in)', answer: '2' },
			{ label: 'C(Y, Y := X + 1, out)', answer: '⊤', accept: ['T'] },
			{ label: 'C(Y, Y := 3, out)', answer: '3' },
			{ label: 'C(Y, Z := X + Y, in)', answer: '⊤', accept: ['T'] }
		],
		cite: { deck: '21', slide: [21, 29] },
		explanation:
			'For X, both predecessors of `Z := X + Y` carry 2 (one branch assigns `X := 2` again, the other leaves the first `X := 2` alone by rule 8), so rule 3 gives 2. For Y, `Y := X + 1` does not assign a constant, so rule 7 gives ⊤ after it, although X is 2 there; `Y := 3` gives 3 by rule 6. At `Z := X + Y` one predecessor carries ⊤ for Y, so rule 1 gives ⊤.',
		tool: 'dataflow'
	},
	{
		id: 'global-opt-example-two-values',
		kind: 'select',
		topic: 'global-opt',
		prompt:
			'The code below is Example 2 of the slides. In its flow graph the two branches meet at `A := 2 * X`, whose predecessors are `X := 4` and `Y := 0`. Global constant propagation for `X` has finished. Select every statement that is true.',
		code: EXAMPLE_2,
		options: [
			{
				text: '`C(X, X := 3, in)` = ⊤.',
				correct: true,
				why: '`X := 3` is the entry of the CFG, and the algorithm sets the value before an entry to ⊤.'
			},
			{
				text: '`C(X, X := 4, in)` = 3.',
				correct: true,
				why: 'Before `X := 4` the value is still the 3 set by `X := 3`; 4 is the value after the statement.'
			},
			{
				text: '`C(X, Y := 0, out)` = 3.',
				correct: true,
				why: '`Y := 0` does not assign `X`, so the 3 before it is also the value after it (rule 8).'
			},
			{
				text: '`C(X, A := 2 * X, in)` = ⊤.',
				correct: true,
				why: 'The two predecessors carry the different constants 4 and 3, so rule 2 gives ⊤.'
			},
			{
				text: '`C(X, A := 2 * X, out)` = ⊤.',
				correct: true,
				why: '`A := 2 * X` assigns `A`, not `X`, so the ⊤ before it is also the value after it (rule 8).'
			}
		],
		cite: { deck: '21', slide: 16 },
		explanation:
			'The slide labels every point of this graph: ⊤ before `X := 3`, 3 after it and on both branches, 4 after `X := 4`, and ⊤ before and after `A := 2 * X`, where the predecessors carry 4 and 3. A value named `in` is the value before the statement, so before `X := 4` it is 3.',
		group: 'global-opt-dont-know',
		tool: 'dataflow'
	},
	{
		id: 'global-opt-loop-example',
		kind: 'select',
		topic: 'global-opt',
		prompt:
			'The code below is the loop example that the slides use for the value ⊥; the slides draw its two branches as `B > 0` and `A < B`. `Y := 0` has two predecessors: `B > 0` and, around the loop, `A < B`. Constant propagation is run for `X`. Select every statement that is true.',
		code: LOOP_EXAMPLE,
		options: [
			{
				text: 'The information for `A < B` depends on `A := 2 * X`, whose predecessors include `Y := 0`, so the information for `Y := 0` depends on itself around a cycle.',
				correct: true,
				why: '`Y := 0` needs the value after `A < B`, and `A < B`, through `A := 2 * X`, needs the value after `Y := 0`.'
			},
			{
				text: 'Right after the initialization of the algorithm, before any update, `C(X, A < B, out)` = ⊥.',
				correct: true,
				why: 'The initialization sets every value except the `in` of the entry to ⊥.'
			},
			{
				text: 'With `C(X, B > 0, out)` = 3 and `C(X, A < B, out)` = ⊥, the rules give `C(X, Y := 0, in)` = ⊥.',
				correct: false,
				why: 'Rule 4 gives ⊥ only when every predecessor carries ⊥; here one carries 3.'
			},
			{
				text: 'With `C(X, B > 0, out)` = 3 and `C(X, A < B, out)` = ⊥, the rules give `C(X, Y := 0, in)` = 3.',
				correct: true,
				why: 'Every predecessor carries 3 or ⊥, so rule 3 gives 3.'
			},
			{
				text: 'When the analysis has finished, `C(X, A < B, out)` = 3.',
				correct: true,
				why: 'The 3 flows around the loop and replaces the initial ⊥ on the edge back to `Y := 0`.'
			},
			{
				text: 'When the analysis has finished, `C(X, X := 3, in)` = 3.',
				correct: false,
				why: '`X := 3` is the entry: the value before it is ⊤; 3 is the value after it.'
			},
			{
				text: 'When the analysis has finished, the use of `X` in `A := 2 * X` can be replaced by 3.',
				correct: true,
				why: 'The finished analysis has X = 3 before `A := 2 * X`, so that use can be replaced by the constant.'
			}
		],
		cite: { deck: '21', slide: [30, 37] },
		explanation:
			'`Y := 0` depends on `A < B`, which depends on `Y := 0`. All points other than the entry start at ⊥; with 3 from `B > 0` and ⊥ from `A < B`, rule 3 gives 3 before `Y := 0`, and the 3 then goes around the loop until every point after `X := 3` has X = 3. Only the point before `X := 3`, the entry, keeps ⊤.',
		group: 'global-opt-bottom-loop',
		tool: 'dataflow'
	},
	{
		id: 'global-opt-lub-table',
		kind: 'fill',
		topic: 'global-opt',
		prompt:
			'A statement `s` has three predecessors `p1`, `p2` and `p3`. By the slides, `C(x, s, in) = lub { C(x, p, out) | p is a predecessor of s }` in the ordering ⊥ < c < ⊤. Fill in `C(x, s, in)` for each row, as ⊥, a constant or ⊤ (the words `bottom` and `top` are accepted).',
		code: `C(x, p1, out)   C(x, p2, out)   C(x, p3, out)   C(x, s, in)
      ⊥               4               ⊥           [[1]]
      4               ⊥               7           [[2]]
      ⊥               ⊥               ⊥           [[3]]
      0               0               ⊥           [[4]]
      4               ⊤               4           [[5]]`,
		blanks: [
			{ label: 'Row 1: ⊥, 4, ⊥', answer: '4' },
			{ label: 'Row 2: 4, ⊥, 7', answer: '⊤', accept: ['T'] },
			{ label: 'Row 3: ⊥, ⊥, ⊥', answer: '⊥' },
			{ label: 'Row 4: 0, 0, ⊥', answer: '0' },
			{ label: 'Row 5: 4, ⊤, 4', answer: '⊤', accept: ['T'] }
		],
		cite: { deck: '21', slide: 39 },
		explanation:
			'⊥ is the least value, so it never raises a least upper bound: rows 1 and 4 give the one constant present (rule 3) and row 3 gives ⊥ (rule 4). Different constants are incomparable, and the only value above both 4 and 7 is ⊤ (rule 2). ⊤ is the greatest value, so a set that contains it has ⊤ as its least upper bound (rule 1).',
		points: 4,
		group: 'global-opt-lub'
	},
	{
		id: 'global-opt-ordering-lub',
		kind: 'select',
		topic: 'global-opt',
		prompt:
			'The slides order the values of constant propagation as ⊥ < c < ⊤ and let `lub` be the least upper bound (the join) of a set of values in this ordering. Select every statement that is true.',
		options: [
			{
				text: '⊥ is below every constant, and every constant is below ⊤.',
				correct: true,
				why: '⊤ is the greatest value, ⊥ is the least, and all constants are in between.'
			},
			{
				text: '0 < 1 in this ordering, because 0 is the smaller constant.',
				correct: false,
				why: 'All constants are incomparable with one another in this ordering.'
			},
			{
				text: '`lub { 0, 1 }` = 1.',
				correct: false,
				why: '0 and 1 are incomparable; the only value above both is ⊤.'
			},
			{
				text: '`lub { 1, ⊥ }` = 1.',
				correct: true,
				why: '⊥ is below 1, so 1 is already an upper bound of both, and nothing lower is.'
			},
			{
				text: '`lub { ⊥, ⊤ }` = ⊤.',
				correct: true,
				why: '⊤ is the greatest value, so it is the least upper bound of any set that contains it.'
			},
			{
				text: 'Rules 1–4 can be written as `C(x, s, in) = lub { C(x, p, out) | p is a predecessor of s }`.',
				correct: true,
				why: 'That is how the slides restate the four rules for the value before a statement.'
			},
			{
				text: 'Rules 5–8 can be written as `C(x, s, out) = lub { C(x, p, in) | p is a successor of s }`.',
				correct: false,
				why: 'Rules 5–8 give the `out` of a statement from the `in` of the same statement and from what the statement assigns.'
			},
			{
				text: 'During the analysis a value can change from ⊥ to a constant and from a constant to ⊤, but never downward.',
				correct: true,
				why: 'Values start as ⊥ and only increase, which is why the algorithm terminates.'
			}
		],
		cite: { deck: '21', slide: [38, 40] },
		explanation:
			'In the ordering, ⊥ is the least value, ⊤ the greatest, and the constants lie in between and are incomparable. So the least upper bound of a constant and ⊥ is the constant, and that of two different constants is ⊤. Rules 1–4 are this `lub` over the `out` values of the predecessors, and since values only increase, each can change at most twice.',
		group: 'global-opt-lub'
	},
	{
		id: 'global-opt-rule-in-or-out',
		kind: 'select',
		topic: 'global-opt',
		prompt:
			'Each rule of the two analyses on the slides gives the value at one program point: the point before a statement (`in`) or the point after it (`out`). A rule that the slides write as an equation gives the value on its left-hand side. Select every rule that gives the value **before** a statement.',
		options: [
			{
				text: 'Constant propagation: the rule whose condition is `C(x, s, in)` = ⊥.',
				correct: false,
				why: 'Rule 5 has the `in` value as its condition and gives `C(x, s, out)` = ⊥.'
			},
			{
				text: 'Constant propagation: the rule whose condition is that `C(x, p, out)` = ⊤ for some predecessor `p` of the statement `s`.',
				correct: true,
				why: 'Rule 1 concludes `C(x, s, in)` = ⊤ from the `out` values of the predecessors.'
			},
			{
				text: 'Constant propagation: the rule for `x := c`, where `c` is a constant.',
				correct: false,
				why: 'Rule 6 gives `C(x, x := c, out)` = c.'
			},
			{
				text: 'Constant propagation: the rule for `y := …`, where `y` is a variable other than `x`.',
				correct: false,
				why: 'Rule 8 gives `C(x, y := …, out)`, which equals the `in` value.'
			},
			{
				text: 'Liveness: the rule for a statement that refers to `x` on its right-hand side.',
				correct: true,
				why: 'Liveness rule 2 gives `L(x, s, in)` = true.'
			},
			{
				text: 'Liveness: the rule for `x := e`, where `e` does not refer to `x`.',
				correct: true,
				why: 'Liveness rule 3 gives `L(x, x := e, in)` = false.'
			},
			{
				text: 'Liveness: the rule for a statement that does not refer to `x`.',
				correct: true,
				why: 'Liveness rule 4 gives `L(x, s, in)`, which equals `L(x, s, out)`.'
			},
			{
				text: 'Liveness: the rule that combines the successors of a statement with ∨.',
				correct: false,
				why: 'Liveness rule 1 gives `L(x, p, out)` from the `in` values of the successors of `p`.'
			}
		],
		cite: { deck: '21', slide: [21, 50] },
		explanation:
			'Constant propagation is a forwards analysis: rules 1–4 give the `in` of a statement from the `out` of its predecessors, and rules 5–8 give the `out` of a statement from its own `in`. Liveness is a backwards analysis: rule 1 gives the `out` of a statement from the `in` of its successors, and rules 2–4 give the `in` of a statement from the statement itself and its `out`.',
		group: 'global-opt-transfer'
	},
	{
		id: 'global-opt-liveness-straight-line',
		kind: 'fill',
		topic: 'global-opt',
		prompt:
			'Liveness is computed for the straight-line code below with the rules of the slides. Only `e` is live after the last statement.\n\nThe set of variables live immediately before the first statement is [[1]].\n\nThe set of variables live immediately after `b := d - a` is [[2]].\n\nExactly one statement is dead code by the definition of the slides. Written out, it is [[3]].',
		code: `a := b + c
d := a * 2
b := d - a
a := b + d
e := a + c
d := e + 1`,
		blanks: [
			{ label: 'Live before the first statement', answer: '{b, c}', match: 'set' },
			{ label: 'Live after b := d - a', answer: '{b, c, d}', match: 'set' },
			{
				label: 'The dead statement',
				answer: 'd := e + 1',
				accept: ['d = e + 1'],
				match: 'code',
				wide: true
			}
		],
		cite: { deck: '21', slide: [44, 50] },
		explanation:
			'Working backwards from {e}: before `d := e + 1` the live set is {e}; before `e := a + c`, {a, c}; before `a := b + d`, {b, c, d}, which is also the set after `b := d - a`; before `b := d - a`, {a, c, d}; before `d := a * 2`, {a, c}; before `a := b + c`, {b, c}. `d` is not live after `d := e + 1`, so that statement is dead code. Every other assignment is used before its variable is assigned again.',
		tool: 'dataflow'
	},
	{
		id: 'global-opt-liveness-loop',
		kind: 'select',
		topic: 'global-opt',
		prompt:
			'Liveness is computed for the code below with the rules of the slides. The condition of a branch counts as a use of its variables, and only `r` is live after the last statement. "Live immediately before" a statement refers to the `in` value of the rules for that statement, "live immediately after" to its `out` value. Select every statement that is true.',
		code: `  i := 0
  m := 0
L1:
  if i >= n goto L2
  t := i * i
  m := m + t
  i := i + 1
  goto L1
L2:
  r := m`,
		options: [
			{
				text: '`i` is live immediately before `i := 0`.',
				correct: false,
				why: '`i := 0` assigns `i` without referring to it, so rule 3 makes `i` not live before it.'
			},
			{
				text: '`n` is live immediately before `i := 0`.',
				correct: true,
				why: 'The branch uses `n`, and no statement assigns `n` on the way there.'
			},
			{
				text: '`m` is live immediately before `m := 0`.',
				correct: false,
				why: '`m := 0` assigns `m` without referring to it (rule 3).'
			},
			{
				text: '`t` is live immediately before `if i >= n goto L2`.',
				correct: false,
				why: 'Every path from the branch to the use of `t` in `m := m + t` passes the assignment `t := i * i` first.'
			},
			{
				text: '`m` is live immediately after `i := i + 1`.',
				correct: true,
				why: 'From there control reaches `r := m` or `m := m + t`, both of which use `m`, with no assignment to `m` in between.'
			},
			{
				text: '`i` is live immediately before `r := m`.',
				correct: false,
				why: 'No statement uses `i` on any path from `r := m`.'
			},
			{
				text: '`t` is live immediately after `m := m + t`.',
				correct: false,
				why: 'The next use of `t` is in the following iteration, after `t := i * i` has assigned it again.'
			},
			{
				text: '`n` is live immediately after `m := m + t`.',
				correct: true,
				why: 'The path around the loop reaches the branch, which uses `n`, with no assignment to `n`.'
			},
			{
				text: '`i` is live immediately after `t := i * i`.',
				correct: true,
				why: '`i := i + 1` uses `i` two statements later, and `m := m + t` does not assign `i`.'
			},
			{
				text: '`r` is live immediately before `r := m`.',
				correct: false,
				why: '`r := m` assigns `r` without referring to it (rule 3); `r` is live only after it.'
			}
		],
		cite: { deck: '21', slide: [44, 50] },
		explanation:
			'A variable is live at a point if some path from it reaches a use of the variable with no assignment to it in between. The live set before the branch is {i, m, n}: `t` is always assigned before `m := m + t` uses it, so `t` is live only between those two statements. Before `m := 0` the set is {i, n}, before `i := 0` it is {n}, and before `r := m` it is {m}.',
		tool: 'dataflow'
	},
	{
		id: 'global-opt-dead-code-as-written',
		kind: 'select',
		topic: 'global-opt',
		prompt:
			'Liveness is computed once for the code below, exactly as it is written. The condition of a branch counts as a use of its variables, and only `z` is live after the last statement. Select every statement that is dead code by the definition of the slides.',
		code: `  x := 1
  y := 2
  if a > 0 goto L1
  x := 3
  z := x + y
  goto L2
L1:
  z := y
L2:
  t := z * 2
  u := t + x`,
		options: [
			{
				text: '`y := 2`',
				correct: false,
				why: '`z := x + y` and `z := y` use `y`, with no assignment to `y` in between.'
			},
			{
				text: '`x := 3`',
				correct: false,
				why: '`z := x + y` uses `x` right after it.'
			},
			{
				text: '`u := t + x`',
				correct: true,
				why: 'No statement follows it and `u` is not live at the end, so `u` is dead after the assignment.'
			},
			{
				text: '`x := 1`',
				correct: false,
				why: 'On the path through `L1` no statement assigns `x` before `u := t + x` uses it, so `x` is live after `x := 1`.'
			},
			{
				text: '`t := z * 2`',
				correct: false,
				why: '`u := t + x` uses `t`, so `t` is live after it; it would be dead code only once `u := t + x` has been deleted and liveness computed again.'
			},
			{
				text: '`z := y`',
				correct: false,
				why: '`t := z * 2` uses `z`, and `z` is live at the end.'
			}
		],
		cite: { deck: '21', slide: [44, 45] },
		explanation:
			'A statement `x := …` is dead code if x is dead after the assignment. In the code as written only `u` is dead after its assignment. `t` and the `x` of `x := 1` are still live because `u := t + x` uses them: `t := z * 2` and `x := 1` are dead code only in the program that remains after `u := t + x` is deleted.',
		tool: 'dataflow'
	},
	{
		id: 'global-opt-dead-after-propagation',
		kind: 'select',
		topic: 'global-opt',
		prompt:
			'The code below is Example 1 of the slides. Assume that `A` and `Y` are the only variables live at the end: `X` is not used anywhere else. Select every statement that is true.',
		code: EXAMPLE_1,
		options: [
			{
				text: 'In the code as shown, `X := 3` is dead code.',
				correct: false,
				why: '`A := 2 * X` uses `X` and both paths to it have no other assignment to `X`, so `X` is live after `X := 3`.'
			},
			{
				text: 'After global constant propagation has rewritten the last statement to `A := 2 * 3`, `X := 3` is dead code.',
				correct: true,
				why: 'No statement uses `X` any more, so `X` is dead after the assignment.'
			},
			{
				text: 'In the code as shown, `X` is live immediately after `Y := 0`.',
				correct: true,
				why: 'The next statement, `A := 2 * X`, uses `X`.'
			},
			{
				text: 'In the code as shown, `X` is live immediately before `X := 3`.',
				correct: false,
				why: '`X := 3` assigns `X` without referring to it, so `X` is not live before it (rule 3).'
			},
			{
				text: '`Y := 0` is dead code, because no statement of the code uses `Y`.',
				correct: false,
				why: '`Y` is live at the end, so it is live after `Y := 0`.'
			},
			{
				text: 'If `X := 4` followed `Y := Z + W` (Example 2 of the slides), neither `X := 3` nor `X := 4` would be dead code, before or after global constant propagation.',
				correct: true,
				why: 'X is ⊤ before `A := 2 * X`, so constant propagation leaves that use in place, and each of the two assignments reaches it on one path.'
			}
		],
		cite: { deck: '21', slide: [42, 45] },
		explanation:
			'A statement `x := …` is dead code if x is dead after the assignment. As shown, `A := 2 * X` uses the value that `X := 3` assigns, so `X := 3` is not dead code; once constant propagation has replaced that use, nothing uses `X` and `X := 3` is dead. In Example 2 the use stays, because X is ⊤ before it, and both assignments to `X` remain live.',
		tool: 'dataflow'
	},
	{
		id: 'global-opt-liveness-rule-cases',
		kind: 'select',
		topic: 'global-opt',
		prompt:
			'Each case below gives the facts that one liveness rule of the slides needs. Select every case in which the value asked for is true.',
		options: [
			{
				text: '`L(x, s, in)`, where `s` is `x := x + 1` and `L(x, s, out)` = false.',
				correct: true,
				why: '`s` refers to `x` on its right-hand side, so rule 2 gives true whatever holds after `s`.'
			},
			{
				text: '`L(x, s, in)`, where `s` is `x := y + 1` and `L(x, s, out)` = true.',
				correct: false,
				why: '`s` assigns `x` and its right-hand side does not refer to `x`, so rule 3 gives false.'
			},
			{
				text: '`L(x, s, in)`, where `s` is `y := z + 1` and `L(x, s, out)` = true.',
				correct: true,
				why: '`s` does not refer to `x`, so rule 4 copies the value after `s`: true.'
			},
			{
				text: '`L(x, p, out)`, where `p` has two successors `s1` and `s2`, `L(x, s1, in)` = false and `L(x, s2, in)` = true.',
				correct: true,
				why: 'Rule 1 takes the ∨ over the successors: one true value is enough.'
			},
			{
				text: '`L(x, p, out)`, where `p` is `y := x + 1` and its only successor `s` has `L(x, s, in)` = false.',
				correct: false,
				why: 'Rule 1 gives the value after `p` from the successor alone: false. The use of `x` in `p` makes `L(x, p, in)` true, not `L(x, p, out)`.'
			},
			{
				text: '`L(x, s, in)`, where `s` is `y := x + 1` and `L(x, s, out)` = false.',
				correct: true,
				why: '`s` refers to `x` on its right-hand side, so rule 2 gives true.'
			}
		],
		cite: { deck: '21', slide: [47, 50] },
		explanation:
			'Rule 1: `L(x, p, out)` is the ∨ of `L(x, s, in)` over the successors s of p. Rule 2: `L(x, s, in)` is true if s refers to x on the right-hand side. Rule 3: `L(x, x := e, in)` is false if e does not refer to x. Rule 4: `L(x, s, in) = L(x, s, out)` if s does not refer to x.',
		group: 'global-opt-transfer'
	},
	{
		id: 'global-opt-init-and-bound',
		kind: 'fill',
		topic: 'global-opt',
		prompt:
			'The constant propagation algorithm of the slides starts with `C(x, s, in)` = [[1]] for every entry `s` of the CFG and with the value [[2]] at every other point (write ⊥ or ⊤; the words `bottom` and `top` are accepted). While it runs, one value `C(x, s, in)` or `C(x, s, out)` can change at most [[3]] times (a number). For a program of 30 statements and a single variable `x`, the slides therefore bound the number of steps by [[4]] (a number).',
		blanks: [
			{ label: 'Value before an entry', answer: '⊤', accept: ['T'] },
			{ label: 'Value at every other point', answer: '⊥' },
			{ label: 'Changes of one value', answer: '2', accept: ['two', 'twice'] },
			{ label: 'Bound on the steps', answer: '120', match: 'number' }
		],
		cite: { deck: '21', slide: [30, 41] },
		explanation:
			'The algorithm sets `C(x, s, in)` = ⊤ for every entry and ⊥ everywhere else. Values only increase: ⊥ can change to a constant and a constant to ⊤, so each value changes at most twice. The number of steps is the number of C values computed times 2, which is the number of statements times 4: 30 × 4 = 120.',
		points: 4,
		group: 'global-opt-termination'
	},
	{
		id: 'global-opt-termination-why',
		kind: 'open',
		topic: 'global-opt',
		prompt:
			'The slides note that simply saying "repeat until nothing changes" does not guarantee that eventually nothing changes. Explain why the constant propagation algorithm of the slides nevertheless terminates, and state the bound on its number of steps for a single variable that follows.',
		answer:
			'In the ordering ⊥ < c < ⊤ the values start as ⊥ and only increase: an update can change ⊥ to a constant and a constant to ⊤, but never lowers a value. So each value `C(x, s, in)` or `C(x, s, out)` can change at most twice. There are two such values per statement, so the number of steps is at most the number of values times 2, which is the number of statements times 4. The algorithm therefore stops, and it is linear in the size of the program.',
		rubric: [
			'Values start as ⊥ and only increase in the ordering ⊥ < c < ⊤; no update lowers a value.',
			'The only changes are ⊥ to a constant and a constant to ⊤, so one value changes at most twice.',
			'The number of steps is at most the number of C values times 2, which is the number of statements times 4.',
			'The algorithm is therefore linear in the size of the program.'
		],
		cite: { deck: '21', slide: [40, 41] },
		explanation:
			'The use of `lub` explains termination: values start as ⊥ and only increase, ⊥ can change to a constant and a constant to ⊤, so `C(x, s, _)` can change at most twice. The number of steps for a single variable is the number of C values computed times 2, the number of program statements times 4.',
		group: 'global-opt-termination'
	},
	{
		id: 'global-opt-bottom-cycles-why',
		kind: 'open',
		topic: 'global-opt',
		prompt:
			'The code below is the loop example of the slides; in its flow graph `Y := 0` has two predecessors. Explain why the value of `X` before `Y := 0` cannot be found by first finishing the analysis of its predecessors, how the value ⊥ resolves this, and what ⊥ means as an initial value.',
		code: LOOP_EXAMPLE,
		answer:
			'The predecessors of `Y := 0` are the branch `B > 0` and, around the loop, the branch `A < B`. The information for `A < B` (and `A := 2 * X`) depends on its own predecessors, which include `Y := 0`, so the dependencies form a cycle and neither can be finished first. Because of cycles all points must have values at all times, so every point other than the entry starts with ⊥, which means "so far as we know, control never reaches this point". With 3 from `B > 0` and ⊥ from `A < B`, rule 3 gives X = 3 before `Y := 0`; the 3 then flows around the loop, and X = 3 at every point after `X := 3`.',
		rubric: [
			'Names the cycle: `A < B` is a predecessor of `Y := 0`, and the information for `A < B` depends on `Y := 0`.',
			'Says that because of cycles every point must have a value at all times, so an initial value is assigned to break the cycle.',
			'Gives the meaning of the initial ⊥: so far as we know, control never reaches this point.',
			'Shows the cycle being broken: 3 and ⊥ at the two predecessors give 3 before `Y := 0`, which then goes around the loop.'
		],
		cite: { deck: '21', slide: [31, 37] },
		explanation:
			'To compute whether X is constant at `Y := 0` the analysis needs its two predecessors, `B > 0` and `A < B`, but the information for `A < B` depends on `Y := 0`. Assigning the initial value ⊥ ("so far as we know, control never reaches this point") lets the analysis break the cycle: the least upper bound of 3 and ⊥ is 3.',
		group: 'global-opt-bottom-loop',
		tool: 'dataflow'
	},
	{
		id: 'global-opt-dont-know-safe',
		kind: 'open',
		topic: 'global-opt',
		prompt:
			'The slides say that it is always safe for a global analysis to say "don\'t know". Explain why this holds for global constant propagation, and say what goes wrong in the code below (Example 2 of the slides) if the analysis instead reports that `X` is 3 before `A := 2 * X`.',
		code: EXAMPLE_2,
		answer:
			'A use of `X` is replaced only where the analysis has established that `X` is definitely a constant there. Where it does not report a constant (the value ⊤), the use is left as it is, so the program computes exactly what it computed before; only an optimization is missed. Reporting a constant that does not hold changes the program. Here the correctness condition fails: on the path through `X := 4` the last assignment to `X` is not `X := 3`. Rewriting the statement to `A := 2 * 3` would make `A` 6 on that path, where the original program computes 8.',
		rubric: [
			'The optimization is applied only where the property is known to be definitely true; "don\'t know" means that a use is not replaced.',
			'Leaving the code as it is keeps the program correct: only an optimization is missed.',
			'For constant propagation the answer that replaces nothing is ⊤, which is the value of X before `A := 2 * X` in this code.',
			'Applies the correctness condition: on the path through `X := 4` the last assignment to `X` is not `X := 3`.',
			'Gives the consequence: `A := 2 * 3` computes 6 on the path where the original program computes 8.'
		],
		cite: { deck: '21', slide: [7, 16] },
		explanation:
			'An optimization that requires a property wants to know either that it is definitely true or that the analysis does not know, and "don\'t know" is always safe because it only prevents the optimization. To replace a use of x by a constant k, the last assignment to x must be `x := k` on every path to the use; in Example 2 one path ends with `X := 4`, so replacing `X` by 3 would change the result on that path.',
		group: 'global-opt-dont-know',
		tool: 'dataflow'
	},
	{
		id: 'global-opt-analysis-traits',
		kind: 'select',
		topic: 'global-opt',
		prompt:
			'Select every statement that the slides make about global optimization and the analysis that it needs.',
		options: [
			{
				text: 'A global optimization depends on knowing a property at a particular point in program execution.',
				correct: true,
				why: 'This is the first trait the slides list for global optimization tasks.'
			},
			{
				text: 'Proving the property at any point requires knowledge of the entire program.',
				correct: true,
				why: 'This is the second trait the slides list for global optimization tasks.'
			},
			{
				text: 'Proving the property at a point requires knowledge only of the basic block that contains the point.',
				correct: false,
				why: 'The slides say that proving the property at any point requires knowledge of the entire program; one basic block is what a local optimization looks at.'
			},
			{
				text: 'If the optimization requires the property to be true, the analysis has to establish either that it is definitely true or that it is definitely false.',
				correct: false,
				why: 'The two answers the slides name are "definitely true" and "don\'t know if it is true"; the analysis never has to prove the property false.'
			},
			{
				text: 'It is always safe for the analysis to say "don\'t know".',
				correct: true,
				why: 'The slides state this: an answer of "don\'t know" only keeps the optimization from being applied.'
			},
			{
				text: 'It is always safe for the analysis to say that the property is definitely true.',
				correct: false,
				why: 'A property reported as true where it does not hold makes the optimization change what the program computes.'
			},
			{
				text: 'In the correctness condition for constant propagation, "all paths" includes paths around loops and through branches of conditionals.',
				correct: true,
				why: 'The slides say so when they discuss why the condition is not trivial to check.'
			},
			{
				text: 'Checking the correctness condition for constant propagation requires an analysis of the entire CFG.',
				correct: true,
				why: 'The slides call this global analysis: an analysis of the entire CFG.'
			}
		],
		cite: { deck: '21', slide: [11, 12] },
		explanation:
			'Global optimization tasks share these traits: the optimization depends on knowing a property at a particular point in program execution, proving it at any point requires knowledge of the entire program, and the analysis answers either "definitely true" or "don\'t know", of which "don\'t know" is always safe. The correctness condition of constant propagation speaks of all paths, including paths around loops and through branches of conditionals, so checking it requires an analysis of the entire CFG.',
		group: 'global-opt-dont-know'
	},
	{
		id: 'global-opt-both-analyses',
		kind: 'select',
		topic: 'global-opt',
		prompt:
			'The slides present two global analyses: constant propagation and liveness. Select every statement that is true of **both** analyses as the slides present them.',
		options: [
			{
				text: 'Information is pushed from inputs to outputs.',
				correct: false,
				why: 'That describes constant propagation, a forwards analysis; liveness pushes information from outputs back towards inputs.'
			},
			{
				text: 'The slides express it in terms of information transferred between adjacent statements.',
				correct: true,
				why: 'Constant propagation is given as simple rules relating the change in information between adjacent statements, and liveness is expressed in terms of information transferred between adjacent statements.'
			},
			{
				text: 'Its algorithm repeatedly picks a statement at which one of its rules does not hold and updates it with the appropriate rule, until the rules hold everywhere.',
				correct: true,
				why: 'Constant propagation repeats this until all points satisfy rules 1–8, liveness until all statements satisfy its rules 1–4.'
			},
			{
				text: 'A value that has changed never changes back.',
				correct: true,
				why: 'Constant propagation values only increase from ⊥ towards ⊤; a liveness value can change from false to true but not the other way around.'
			},
			{
				text: 'Each value can change at most once.',
				correct: false,
				why: 'True of liveness only: a constant propagation value can change twice, from ⊥ to a constant and from the constant to ⊤.'
			},
			{
				text: 'The property computed at each point is boolean.',
				correct: false,
				why: 'True of liveness only: constant propagation has ⊥, the constants and ⊤.'
			},
			{
				text: 'At the start, the value at every point is the same.',
				correct: false,
				why: 'True of liveness only (all false): constant propagation starts with ⊤ before every entry and ⊥ everywhere else.'
			},
			{
				text: 'The rule that combines values where control flow merges or splits takes them from the predecessors of a statement.',
				correct: false,
				why: 'True of constant propagation only (rules 1–4): liveness rule 1 takes the values from the successors.'
			}
		],
		cite: { deck: '21', slide: [18, 53] },
		explanation:
			'Both analyses use local rules between adjacent statements, repeat until the rules hold everywhere, and terminate because values change in one direction only. They differ in direction (constant propagation forwards from the predecessors, liveness backwards from the successors), in the values (⊥, constants and ⊤ against a boolean), in the start (⊤ at the entry and ⊥ elsewhere against all false) and in how often a value can change (twice against once).'
	},
	{
		id: 'global-opt-loop-passes-trace',
		kind: 'fill',
		topic: 'global-opt',
		prompt:
			'The constant propagation algorithm of the slides is run for the single variable `Y` on the code below, in which the branch at `L1` is reached from `Y := 0` and, around the loop, from the second `X := 1`. The algorithm makes passes over the statements in program order, top to bottom. At each statement it first recomputes the `in` value from the current `out` values of the predecessors (the `in` value of the entry, the first statement, keeps the value the algorithm starts it with) and then recomputes the `out` value, and it stops after a pass that changes nothing. Rule 7 (`x := f(…)`) is applied to every assignment whose right-hand side is not a constant, and a statement that assigns no variable (the branch, the `goto`) leaves the value as it is, as rule 8 does. Write each value as ⊥, a constant or ⊤ (the words `bottom` and `top` are accepted).\n\nAfter the first pass, `C(Y, if Y > N goto L2, in)` = [[1]] and `C(Y, Y := Y + X, out)` = [[2]].\n\nAfter the second pass, `C(Y, if Y > N goto L2, in)` = [[3]].\n\nCounting the last pass, which changes nothing, the algorithm makes [[4]] passes (a number).',
		code: `  X := 1
  Y := 0
L1:
  if Y > N goto L2
  Y := Y + X
  X := 1
  goto L1
L2:
  Z := X`,
		blanks: [
			{ label: 'Before the branch, after pass 1', answer: '0' },
			{ label: 'After Y := Y + X, after pass 1', answer: '⊤', accept: ['T'] },
			{ label: 'Before the branch, after pass 2', answer: '⊤', accept: ['T'] },
			{ label: 'Number of passes', answer: '3', match: 'number' }
		],
		cite: { deck: '21', slide: [30, 40] },
		explanation:
			'Pass 1: `Y := 0` leaves 0, and at the branch the predecessors carry 0 and ⊥ (the loop body has not been visited yet), so rule 3 gives 0; `Y := Y + X` then leaves ⊤ by rule 7 and the second `X := 1` passes it on. Pass 2: the predecessors of the branch now carry 0 and ⊤, so rule 1 gives ⊤, which also reaches `Z := X`. Pass 3 changes nothing. The value before the branch went from ⊥ to 0 to ⊤: two changes, the most a value can make.',
		tool: 'dataflow'
	},
	{
		id: 'global-opt-transfer-table',
		kind: 'fill',
		topic: 'global-opt',
		prompt:
			'Rules 5–8 of the slides transfer information across a single statement: they give `C(x, s, out)` from `C(x, s, in)` for the single variable `x`. Rule 7 (`x := f(…)`) is applied to every assignment to `x` whose right-hand side is not a constant. Fill in `C(x, s, out)` for each row, as ⊥, a constant or ⊤ (the words `bottom` and `top` are accepted).',
		code: `statement s      C(x, s, in)      C(x, s, out)
x := 7                ⊤              [[1]]
y := x + 1            4              [[2]]
x := x + 1            4              [[3]]
y := 7                ⊥              [[4]]
y := 0                ⊤              [[5]]`,
		blanks: [
			{ label: 'x := 7 with ⊤ before', answer: '7' },
			{ label: 'y := x + 1 with 4 before', answer: '4' },
			{ label: 'x := x + 1 with 4 before', answer: '⊤', accept: ['T'] },
			{ label: 'y := 7 with ⊥ before', answer: '⊥' },
			{ label: 'y := 0 with ⊤ before', answer: '⊤', accept: ['T'] }
		],
		cite: { deck: '21', slide: [26, 29] },
		explanation:
			'Rule 6: after `x := 7` the value is 7, whatever non-⊥ value came before. Rule 8: a statement that assigns another variable leaves the value of x as it was, so 4 stays 4 and ⊤ stays ⊤, and by rules 5 and 8 alike ⊥ stays ⊥. Rule 7: `x := x + 1` is an assignment to x that is not an assignment of a constant, so the value after it is ⊤ even though x is 4 before it.',
		points: 4,
		group: 'global-opt-transfer'
	},
	{
		id: 'global-opt-using-information',
		kind: 'select',
		topic: 'global-opt',
		prompt:
			'Global constant propagation has finished. For the statement `s`, which is `X := X + Y`, it reports `C(X, s, in)` = 3 and `C(Y, s, in)` = ⊤. Rule 7 (`x := f(…)`) is applied to every assignment whose right-hand side is not a constant. Select every statement that follows.',
		options: [
			{
				text: '`C(X, s, out)` = 3.',
				correct: false,
				why: '`s` assigns `X` a right-hand side that is not a constant, so rule 7 gives ⊤ after it.'
			},
			{
				text: 'The use of `X` in `s` can be replaced by 3, which gives `X := 3 + Y`.',
				correct: true,
				why: '`X` is the constant 3 at the point before `s`, where `s` uses it.'
			},
			{
				text: 'The use of `Y` in `s` can be replaced by a constant.',
				correct: false,
				why: '`Y` is ⊤ before `s`: it is not known to be a constant there.'
			},
			{
				text: '`s` is dead code, because the value of `X` before it is a known constant.',
				correct: false,
				why: 'A statement is dead code when the variable it assigns is dead after it, which the constant values do not tell.'
			}
		],
		cite: { deck: '21', slide: [17, 29] },
		explanation:
			'To use the information, inspect the value associated with a statement that uses x: if x is a constant at that point, replace that use by the constant. Here that is the value before `s`, 3. After `s` the value of `X` is ⊤ by rule 7, and `Y` is ⊤ before `s`, so its use stays.',
		group: 'global-opt-transfer'
	},
	{
		id: 'global-opt-live-and-dead',
		kind: 'choice',
		topic: 'global-opt',
		prompt:
			'The slides illustrate live and dead values with the straight-line code below. Which statement about it is true?',
		code: `X := 3
X := 4
Y := X`,
		options: [
			{
				text: 'Both values are live, because `Y := X` uses `X`.',
				correct: false,
				why: '`Y := X` uses only the value assigned by `X := 4`; the first value is overwritten before any use.'
			},
			{
				text: 'The value that `X := 3` assigns is live, and the value that `X := 4` assigns is dead.',
				correct: false,
				why: 'It is the other way around: `X := 4` comes between `X := 3` and the only use of `X`.'
			},
			{
				text: 'Both values are dead, because `X` is not assigned again after `X := 4`.',
				correct: false,
				why: 'Liveness depends on later uses, not on later assignments: `Y := X` may use the second value.'
			},
			{
				text: 'The value that `X := 3` assigns is dead, and the value that `X := 4` assigns is live.',
				correct: true,
				why: 'The first value is never used; the second may be used, by `Y := X`.'
			}
		],
		cite: { deck: '21', slide: 43 },
		explanation:
			'The first value of X is dead because it is never used: `X := 4` assigns `X` again before `Y := X` reads it. The second value is live because it may be used.'
	}
];
