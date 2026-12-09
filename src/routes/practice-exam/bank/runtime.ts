import type { Question } from '$lib/components/exam/types';

/** The first example of the slides (slides 14 and 17–20). */
const EXAMPLE = `Class Main {
  g() : Int { 1 };
  f() : Int { g() };
  main(): Int { { g(); f(); } };
}`;

/** Example 2 with its return addresses (slide 25). */
const EXAMPLE_2 = `Class Main {
  g() : Int { 1 };
  f(x : Int) : Int { if x = 0 then g()
                     else f(x - 1)(**)fi };
  main(): Int { { f(3); (*) } };
}`;

/** Main ( h, g ( h, g ( h ) ) ). */
const TWO_PROCEDURES = `Class Main {
  h() : Int { 2 };
  g(x : Int) : Int { if x = 0 then h()
                     else h() + g(x - 1) fi };
  main() : Int { { h(); g(1); } };
}`;

/** Main ( t(3) ( t(2) ( t(1), t(0) ), t(1) ) ). */
const BRANCHING = `Class Main {
  t(n : Int) : Int { if n < 2 then 1
                     else t(n - 1) + t(n - 2) fi };
  main() : Int { t(3) };
}`;

/** Main, f(1), f(0), h(5): three calls, three return addresses. */
const THREE_CALLS = `Class Main {
  h(y : Int) : Int { y + 1 };
  f(x : Int) : Int { if x = 0 then h(5)(***)
                     else f(x - 1)(**) fi };
  main() : Int { { f(1); (*) } };
}`;

/** Main, f(4), g(4), g(5): one procedure called from two sites of another. */
const TWO_SITES = `Class Main {
  g(y : Int) : Int { y * 2 };
  f(x : Int) : Int { g(x)(**) + g(x + 1)(***) };
  main() : Int { { f(4); (*) } };
}`;

/** Main ( c ( a, b ( a, a ) ), a ): twelve calls and returns before Main returns. */
const NESTED_CALLS = `Class Main {
  a() : Int { 1 };
  b() : Int { a() + a() };
  c() : Int { { a(); b(); } };
  main() : Int { { c(); a(); } };
}`;

export const questions: Question[] = [
	{
		id: 'runtime-static-dynamic-kinds',
		kind: 'select',
		topic: 'runtime',
		prompt:
			'Select every item that the slides describe as **static** or as determined at compile time, as opposed to dynamic (run-time).',
		options: [
			{
				text: 'The scope of a variable.',
				correct: true,
				why: 'The slides call scope a static concept.'
			},
			{
				text: 'The lifetime of a variable.',
				correct: false,
				why: 'Lifetime is a dynamic (run-time) concept: the portion of execution in which the variable is defined.'
			},
			{
				text: 'The layout of activation records.',
				correct: true,
				why: 'The compiler must determine the layout of activation records at compile-time.'
			},
			{
				text: 'The activation tree of a program.',
				correct: false,
				why: 'The activation tree depends on run-time behavior and may be different for every program input.'
			},
			{
				text: 'The allocation of a global variable.',
				correct: true,
				why: 'A global is assigned a fixed address once, and variables with a fixed address are called statically allocated.'
			},
			{
				text: 'The data stored in the heap.',
				correct: false,
				why: 'The heap stores dynamically allocated data.'
			},
			{
				text: 'The set of currently active procedures.',
				correct: false,
				why: 'It changes with every call and return of the run; a stack tracks it.'
			},
			{
				text: 'The lifetime of an activation.',
				correct: false,
				why: 'It is all the steps of one execution of a procedure, a part of the run.'
			}
		],
		cite: { deck: '18', slide: [12, 34] },
		explanation:
			'Scope is a static concept and lifetime a dynamic one (slide 12). The layout of activation records is determined at compile time (slide 28), and a global gets a fixed address once: it is statically allocated (slide 32). The activation tree depends on run-time behavior (slide 16), and the heap holds dynamic data (slide 34).',
		group: 'runtime-compile-time-layout'
	},
	{
		id: 'runtime-lifetime-pairs',
		kind: 'select',
		topic: 'runtime',
		prompt:
			'A run meets the two assumptions about execution that the slides make. Its steps are numbered in the order they execute, and the lifetime of an activation is written as the range of steps from its call to its return. Select every pair of ranges that **can** be the lifetimes of two different activations of this run.',
		options: [
			{
				text: 'Steps 4–20 and steps 7–12.',
				correct: true,
				why: 'The second range lies inside the first: an activation called, directly or indirectly, by the other, and returning before it.'
			},
			{
				text: 'Steps 4–12 and steps 7–20.',
				correct: false,
				why: 'The second activation begins while the first is active, so the first or something it called is its caller, and it would have to return before step 12.'
			},
			{
				text: 'Steps 4–9 and steps 12–20.',
				correct: true,
				why: 'One activation returns before the other is called, like `g` and `f` called in turn by `main` in the first example of the slides.'
			},
			{
				text: 'Steps 15–18 and steps 2–30.',
				correct: true,
				why: 'The first range lies inside the second; the order in which the two are listed does not matter.'
			},
			{
				text: 'Steps 2–15 and steps 10–30.',
				correct: false,
				why: 'The ranges overlap without one containing the other, which proper nesting rules out.'
			}
		],
		cite: { deck: '18', slide: 13 },
		explanation:
			'Assumption (2) requires that when P calls Q, Q returns before P does, so the lifetimes of activations are properly nested: two lifetimes either lie one inside the other or do not overlap at all. Ranges that overlap only in part (4–12 with 7–20, 2–15 with 10–30) cannot occur.'
	},
	{
		id: 'runtime-lifetime-events',
		kind: 'fill',
		topic: 'runtime',
		prompt:
			'This program is run from `main`; the operands of `+` are evaluated from left to right. Number the calls and the returns of the run 1, 2, 3, … in the order they happen, so that event 1 is the call of `c` by `main`. The lifetime of an activation runs from its call to its return.\n\nThe activation of `b` is called at event [[1]] and returns at event [[2]]. The lifetimes of [[3]] other activations lie inside its lifetime. The activation of `c` returns at event [[4]]. Counting `Main`, four activations are active at two moments of the run: right after event [[5]] and, later, right after event [[6]].',
		code: NESTED_CALLS,
		blanks: [
			{ label: 'Event at which b is called', answer: '4', match: 'number' },
			{ label: 'Event at which b returns', answer: '9', match: 'number' },
			{ label: 'Activations with a lifetime inside that of b', answer: '2', match: 'number' },
			{ label: 'Event at which c returns', answer: '10', match: 'number' },
			{
				label: 'First event after which four activations are active',
				answer: '5',
				match: 'number'
			},
			{
				label: 'Second event after which four activations are active',
				answer: '7',
				match: 'number'
			}
		],
		cite: { deck: '18', slide: [11, 13] },
		explanation:
			'The events are: 1 `main` calls `c`; 2 and 3 `c` calls `a`, which returns; 4 `c` calls `b`; 5 to 8 `b` calls `a` twice (call, return, call, return); 9 `b` returns; 10 `c` returns; 11 and 12 `main` calls `a`, which returns. The lifetime of `b` (4 to 9) includes the steps of the two activations of `a` it calls (5 to 6 and 7 to 8) and lies inside the lifetime of `c` (1 to 10): lifetimes are properly nested. Main, `c`, `b` and `a` are active right after events 5 and 7.',
		tool: 'activation-records'
	},
	{
		id: 'runtime-call-must-hold',
		kind: 'select',
		topic: 'runtime',
		prompt:
			'During a run that meets the two assumptions about execution on the slides, an activation of procedure `P` calls procedure `Q`. Select every statement that **must** be true.',
		options: [
			{
				text: 'This activation of `Q` returns before this activation of `P` does.',
				correct: true,
				why: 'Assumption (2) requires that when P calls Q, Q returns before P does.'
			},
			{
				text: 'The lifetime of this activation of `P` includes every step of this activation of `Q`.',
				correct: true,
				why: 'The lifetime of an activation is all the steps to execute the procedure, including all the steps in the procedures it calls.'
			},
			{
				text: 'When `Q` returns, control goes to the point in `P` immediately after the call.',
				correct: true,
				why: 'Assumption (2): when a procedure is called, control eventually returns to the point immediately after the call.'
			},
			{
				text: '`P` and `Q` are different procedures.',
				correct: false,
				why: 'A procedure can call itself, as `f` does in Example 2 of the slides.'
			},
			{
				text: 'No other activation of `Q` is active while this one runs.',
				correct: false,
				why: 'In Example 2 of the slides several activations of `f` are active at the same time.'
			},
			{
				text: 'The lifetime of this activation of `P` ends at the call, and a new activation of `P` begins when `Q` returns.',
				correct: false,
				why: 'P is suspended, not ended: the same activation resumes, and its lifetime includes the steps of Q.'
			},
			{
				text: 'In the activation tree as the slides draw it, this activation of `Q` is a child of this activation of `P`.',
				correct: true,
				why: 'The slides draw an arrow from an activation to each activation it calls: in their example `g` and `f` stand under `Main`, and the second `g` under `f`.'
			}
		],
		cite: { deck: '18', slide: [10, 14] },
		explanation:
			'By assumption (2) a called procedure returns control to the point immediately after the call, so Q returns before P does. The lifetime of an activation of P includes all the steps in the procedures P calls, and these nested lifetimes are what the activation tree depicts: the slides draw each activation under the one that called it. Nothing forbids recursion: in Example 2, `f` calls `f`.',
		group: 'runtime-proper-nesting'
	},
	{
		id: 'runtime-example-stack-states',
		kind: 'select',
		topic: 'runtime',
		prompt:
			'The program below, the first example of the slides, is run from `main`. A stack tracks the currently active procedures; it is written here in the order the activations began, `Main` first. Select every stack that occurs at some moment of the run.',
		code: EXAMPLE,
		options: [
			{
				text: '`Main`',
				correct: true,
				why: 'Only Main is active when the program starts, between its two calls, and after `f` returns.'
			},
			{
				text: '`Main, g`',
				correct: true,
				why: 'This is the stack while the call `g()` in `main` runs.'
			},
			{
				text: '`Main, f`',
				correct: true,
				why: 'This is the stack after `main` calls `f` and before `f` calls `g`, and again once that `g` has returned.'
			},
			{
				text: '`Main, f, g`',
				correct: true,
				why: 'This is the stack while the call `g()` in `f` runs.'
			},
			{
				text: '`Main, g, f`',
				correct: false,
				why: '`g` calls nothing, and the first activation of `g` has returned before `f` is called.'
			},
			{
				text: '`Main, g, f, g`',
				correct: false,
				why: 'These are the nodes of the activation tree in call order; the stack holds only the activations that have not returned.'
			}
		],
		cite: { deck: '18', slide: [17, 20] },
		explanation:
			'`main` calls `g`, which returns; then `main` calls `f`, which calls `g`. The stack goes through Main; Main, g; Main; Main, f; Main, f, g; Main, f; Main. The activation tree has four nodes, but the stack never holds more than three activations.',
		tool: 'activation-records'
	},
	{
		id: 'runtime-tree-two-procedures',
		kind: 'select',
		topic: 'runtime',
		prompt:
			'This program is run from `main`; the operands of `+` are evaluated from left to right. Its activation tree is drawn as on the slides, with `Main` at the root and one node for each activation. Select every true statement.',
		code: TWO_PROCEDURES,
		options: [
			{
				text: 'The tree has 6 nodes.',
				correct: true,
				why: 'Main, `h` (called by `main`), `g` with argument 1, `h`, `g` with argument 0, and `h`.'
			},
			{
				text: 'Every node labelled `h` is a leaf.',
				correct: true,
				why: '`h` calls no procedure.'
			},
			{
				text: 'Every node labelled `g` has two children.',
				correct: false,
				why: 'The activation of `g` with argument 0 calls only `h`.'
			},
			{
				text: 'At some moment the stack holds two activations of `h`.',
				correct: false,
				why: 'Each activation of `h` returns before the next one is called.'
			},
			{
				text: 'The stack never holds more than three activations, counting the one of `Main`.',
				correct: false,
				why: 'While the last `h` runs the stack holds Main, `g`, `g` and `h`: four activations.'
			},
			{
				text: 'The root has three children.',
				correct: false,
				why: 'It has two, `h` and `g`; the other activations of `h` are children of activations of `g`.'
			},
			{
				text: 'The last activation to begin is an activation of `h`.',
				correct: true,
				why: 'The activation of `g` with argument 0 makes the last call of the run, `h()`.'
			}
		],
		cite: { deck: '18', slide: [14, 16] },
		explanation:
			'`main` calls `h`, then `g(1)`. `g(1)` takes the else branch: it calls `h`, then `g(0)`, and `g(0)` calls `h`. The tree is Main with the children `h` and `g`; that `g` has the children `h` and `g`; the inner `g` has the one child `h`. The deepest stack is Main, `g`, `g`, `h`.',
		tool: 'activation-records'
	},
	{
		id: 'runtime-branching-tree-counts',
		kind: 'fill',
		topic: 'runtime',
		prompt:
			'This program is run from `main`; the operands of `+` are evaluated from left to right.\n\nIts activation tree has [[1]] nodes, counting the root `Main`, and [[2]] of them are leaves. The largest number of activation records on the stack at one time, counting the one of `Main`, is [[3]]. If `main` called `t(4)` instead of `t(3)`, the tree would have [[4]] nodes.',
		code: BRANCHING,
		blanks: [
			{ label: 'Nodes of the tree', answer: '6', match: 'number' },
			{ label: 'Leaves of the tree', answer: '3', match: 'number' },
			{ label: 'Largest number of activation records', answer: '4', match: 'number' },
			{ label: 'Nodes of the tree with t(4)', answer: '10', match: 'number' }
		],
		cite: { deck: '18', slide: [14, 16] },
		explanation:
			'`t(3)` calls `t(2)` and `t(1)`, and `t(2)` calls `t(1)` and `t(0)`: Main and 5 activations of `t`, of which the three with `n < 2` are leaves. The deepest stack is Main, `t(3)`, `t(2)`, `t(1)`. `t(4)` calls `t(3)` (5 activations) and `t(2)` (3 activations), so 1 + 5 + 3 = 9 activations of `t` and 10 nodes with Main. The activation tree depends on run-time behavior, here on the argument.',
		tool: 'activation-records'
	},
	{
		id: 'runtime-typical-ar-contents',
		kind: 'select',
		topic: 'runtime',
		prompt:
			'Procedure `F` calls procedure `G`. Select everything that the slides list among the contents of a **typical** activation record for `G`.',
		options: [
			{
				text: 'Space for the return value of `G`.',
				correct: true,
				why: 'It is the first item of the list on the slides.'
			},
			{
				text: 'The actual parameters of the call.',
				correct: true,
				why: 'Actual parameters are on the list; the caller supplies them.'
			},
			{
				text: 'A pointer to the activation record of `F`.',
				correct: true,
				why: 'This is the control link: it points to the AR of the caller of `G`, which is `F`.'
			},
			{
				text: 'The machine status prior to calling `G`: the contents of the registers and the program counter.',
				correct: true,
				why: 'The list names the machine status prior to calling `G`, the contents of registers and program counter.'
			},
			{
				text: 'The local variables of `G`.',
				correct: true,
				why: 'Local variables are on the list, and the slide before it says whose they are: space for the local variables of `G`.'
			},
			{
				text: 'Space for the return value of `F`.',
				correct: false,
				why: 'The record of `G` has space for the return value of `G`, which `F` needs; the return value of `F` belongs to the record of `F`.'
			},
			{
				text: 'The object code of `G`.',
				correct: false,
				why: 'Object code is in the code area, not in an activation record.'
			},
			{
				text: 'A pointer to the activation record of each procedure that `G` calls.',
				correct: false,
				why: 'The record holds one pointer to another record, the control link, and it points to the record of the caller.'
			},
			{
				text: 'The global variables that `G` uses.',
				correct: false,
				why: 'A global cannot be stored in an activation record: all references to it point to the same object, and it is statically allocated.'
			}
		],
		cite: { deck: '18', slide: [23, 24] },
		explanation:
			'A typical AR for G holds space for the return value of G, the actual parameters, the control link (a pointer to the previous activation record, the one of the caller of G), the machine status prior to calling G (contents of registers and program counter), and the local variables, which slide 23 names as the local variables of G. Object code is in the code area and globals are statically allocated; neither is in an activation record.'
	},
	{
		id: 'runtime-ar-field-order',
		kind: 'fill',
		topic: 'runtime',
		prompt:
			'In the activation record that the slides design for `f` in Example 2, the four fields are, from first to last: [[1]], [[2]], [[3]], [[4]]. Each is one of: argument, control link, result, return address.',
		blanks: [
			{ label: 'First field', answer: 'result', accept: ['return value'] },
			{
				label: 'Second field',
				answer: 'argument',
				accept: ['arguments', 'actual parameter', 'actual parameters']
			},
			{ label: 'Third field', answer: 'control link', wide: true },
			{ label: 'Fourth field', answer: 'return address', wide: true }
		],
		cite: { deck: '18', slide: 25 },
		explanation:
			'The AR for `f` is drawn with result, argument, control link and return address, in that order. The return value is placed first so that the caller can find it at a fixed offset from its own frame.',
		group: 'runtime-ar-design'
	},
	{
		id: 'runtime-example-2-two-calls',
		kind: 'select',
		topic: 'runtime',
		prompt:
			'In Example 2 of the slides, shown below, `(*)` and `(**)` mark return addresses, and each activation record of `f` holds a result, an argument, a control link and a return address. Consider the stack right after the second call to `f`: two activations of `f` have begun and neither has returned. Select every true statement.',
		code: EXAMPLE_2,
		options: [
			{
				text: 'The record of the second activation of `f` holds the argument 2.',
				correct: true,
				why: 'The first activation, with argument 3, calls `f(x - 1)`, that is `f(2)`.'
			},
			{
				text: 'The return address in the record of the first activation of `f` is `(*)`.',
				correct: true,
				why: 'It was called from `main`, and `(*)` marks the point after that call.'
			},
			{
				text: 'The return address in the record of the second activation of `f` is `(*)`.',
				correct: false,
				why: 'It was called from inside `f`, so its return address is `(**)`.'
			},
			{
				text: 'The control link in the record of the second activation of `f` points to the record of `Main`.',
				correct: false,
				why: 'A control link points to the record of the caller, here the first activation of `f`.'
			},
			{
				text: 'The result field in the record of the first activation of `f` holds 3.',
				correct: false,
				why: '3 is its argument; its result is not known until it returns.'
			},
			{
				text: 'The argument 3 is held in the record of `Main`, the caller that supplies it.',
				correct: false,
				why: 'The caller supplies the actual parameter, but it is held in the record of the callee: 3 is in the record of the first activation of `f`.'
			}
		],
		cite: { deck: '18', slide: 26 },
		explanation:
			'After two calls the stack holds Main and two records of `f`. The first holds the argument 3, a control link to the record of Main and the return address `(*)`; the second holds the argument 2, a control link to the first record of `f` and the return address `(**)`. A control link points to the AR of the caller; in the picture each arrow ends at the top edge of that record. Both result fields still read `(result)`.',
		group: 'runtime-example-2-stack',
		tool: 'activation-records'
	},
	{
		id: 'runtime-example-2-after-return',
		kind: 'fill',
		topic: 'runtime',
		prompt:
			'Example 2 of the slides, shown below, is run from `main`; `(*)` and `(**)` mark return addresses. Consider the state right after the call to the second invocation of `f` returns.\n\nThe result field in the activation record of that invocation holds [[1]] (a number). Execution resumes at the return address [[2]] (write the marker), in the activation of `f` whose argument is [[3]]. By then, [[4]] of the activations of `f` have returned.',
		code: EXAMPLE_2,
		blanks: [
			{ label: 'Value in the result field', answer: '1', match: 'number' },
			{ label: 'Return address marker', answer: '(**)', accept: ['**'], match: 'code' },
			{ label: 'Argument of the activation that resumes', answer: '3', match: 'number' },
			{ label: 'Activations of f that have returned', answer: '3', match: 'number' }
		],
		cite: { deck: '18', slide: 29 },
		explanation:
			'The second invocation is `f(2)`. It calls `f(1)`, which calls `f(0)`, which calls `g()`; `g` returns 1 and each `f` returns the value it gets, so the result field holds 1. `f(2)` was called from inside `f`, by the activation with argument 3, so that activation resumes at `(**)`. `f(0)`, `f(1)` and `f(2)` have returned; `f(3)` has not.',
		group: 'runtime-example-2-stack',
		tool: 'activation-records'
	},
	{
		id: 'runtime-fresh-stack-fields',
		kind: 'fill',
		topic: 'runtime',
		prompt:
			'This program is run from `main`. `(*)`, `(**)` and `(***)` mark the return addresses of its three calls. Every activation record except the one of `Main` holds an argument, a control link, a result and a return address, used as in Example 2 of the slides. Consider the moment `h` begins to execute.\n\nCounting the one of `Main`, the stack holds [[1]] activation records. The record pushed most recently holds the argument [[2]] and the return address [[3]] (write the marker). The record pushed just before it holds the argument [[4]] and the return address [[5]].',
		code: THREE_CALLS,
		blanks: [
			{ label: 'Activation records on the stack', answer: '4', match: 'number' },
			{ label: 'Argument in the newest record', answer: '5', match: 'number' },
			{
				label: 'Return address in the newest record',
				answer: '(***)',
				accept: ['***'],
				match: 'code'
			},
			{ label: 'Argument in the record before it', answer: '0', match: 'number' },
			{
				label: 'Return address in the record before it',
				answer: '(**)',
				accept: ['**'],
				match: 'code'
			}
		],
		cite: { deck: '18', slide: [25, 26] },
		explanation:
			'`main` calls `f(1)` (return address `(*)`), which calls `f(0)` (`(**)`), which calls `h(5)` (`(***)`). When `h` begins, the stack holds the records of Main, `f(1)`, `f(0)` and `h(5)`: the newest holds 5 and `(***)`, the one before it 0 and `(**)`.',
		group: 'runtime-fresh-ar-stack',
		tool: 'activation-records'
	},
	{
		id: 'runtime-fresh-after-return',
		kind: 'select',
		topic: 'runtime',
		prompt:
			'This program is run from `main`. `(*)`, `(**)` and `(***)` mark the return addresses of its three calls. Every activation record except the one of `Main` holds an argument, a control link, a result and a return address, used as in Example 2 of the slides: a result field reads `(result)` until the activation it belongs to returns, and the record of an activation that has just returned still shows its result. Consider the state right after `h` returns, before any other procedure returns. Select every true statement.',
		code: THREE_CALLS,
		options: [
			{
				text: 'The result field of the record that `h` used holds 6.',
				correct: true,
				why: '`h` was called with 5 and returns `y + 1`; the result is left in its record, where the caller finds it.'
			},
			{
				text: 'The result field in the record of the activation of `f` with argument 0 holds 6.',
				correct: false,
				why: 'That activation has not returned yet, so its result field still reads `(result)`, like the one of the first `f` in the state the slides draw after a return.'
			},
			{
				text: 'Execution resumes at `(**)`.',
				correct: false,
				why: '`(**)` follows the call `f(x - 1)`; `h` was called at the site marked `(***)`.'
			},
			{
				text: 'Execution resumes in the activation of `f` whose argument is 1.',
				correct: false,
				why: '`h(5)` is called by the activation with `x = 0`, and that activation resumes.'
			},
			{
				text: 'The control link in the record that `h` used points to the record of `Main`.',
				correct: false,
				why: 'It points to the record of its caller, the activation of `f` with argument 0.'
			},
			{
				text: 'Counting the one of `Main`, four activations are still active.',
				correct: false,
				why: 'Three are: Main and the two activations of `f`; `h` has returned.'
			}
		],
		cite: { deck: '18', slide: [29, 30] },
		explanation:
			'`h(5)` returns 5 + 1 = 6, and the value is left in the result field of its record, as the slides draw the state after a return. Its caller, the activation of `f` with `x = 0`, resumes at `(***)`; that activation has not returned, so its own result field still reads `(result)`. Main and the two activations of `f` are active.',
		group: 'runtime-fresh-ar-stack',
		tool: 'activation-records'
	},
	{
		id: 'runtime-two-call-sites',
		kind: 'select',
		topic: 'runtime',
		prompt:
			'This program is run from `main`; the operands of `+` are evaluated from left to right. `(*)`, `(**)` and `(***)` mark the return addresses of its three calls. Every activation record except the one of `Main` holds a result, an argument, a control link and a return address, used as in Example 2 of the slides. Consider the moment the second activation of `g` begins to execute. Select every true statement.',
		code: TWO_SITES,
		options: [
			{
				text: 'The record of the second activation of `g` holds the argument 5.',
				correct: true,
				why: 'It is called as `g(x + 1)` by the activation of `f` with `x = 4`.'
			},
			{
				text: 'The return address in the record of the second activation of `g` is `(**)`.',
				correct: false,
				why: '`(**)` follows the call `g(x)`, which has already returned; the second call is `g(x + 1)`, marked `(***)`.'
			},
			{
				text: 'The control link in the record of the second activation of `g` points to the record of the activation of `f`.',
				correct: true,
				why: 'A control link points to the record of the caller, and `f` makes this call.'
			},
			{
				text: 'The control link in the record of the second activation of `g` points to the record of the first activation of `g`.',
				correct: false,
				why: 'A control link points to the record of the caller, and the first activation of `g` had returned to `f` before `f` made the second call.'
			},
			{
				text: 'The record of the first activation of `g` held the same return address as the record of the second.',
				correct: false,
				why: 'The two calls stand at different points of `f`: the first returns to `(**)`, the second to `(***)`.'
			},
			{
				text: 'The record of the first activation of `g` held a control link to the same record as the record of the second does.',
				correct: true,
				why: 'Both activations of `g` were called by the same activation of `f`, so both control links point to its record.'
			},
			{
				text: 'Counting the one of `Main`, four activations are active.',
				correct: false,
				why: 'Three are: Main, `f` and the second activation of `g`; the first activation of `g` has returned.'
			},
			{
				text: 'The result field in the record of `f` holds 8.',
				correct: false,
				why: '8 is what the first activation of `g` returned; `f` has not returned, and its result will be 8 + 10.'
			}
		],
		cite: { deck: '18', slide: [24, 27] },
		explanation:
			'`main` calls `f(4)` (return address `(*)`); `f` calls `g(4)`, which returns 8 to `(**)`, and then `g(5)`, whose record holds 5, a control link to the record of `f` and the return address `(***)`. A control link points to the AR of the caller, so the records of both activations of `g` link to the record of `f`; a return address is where execution resumes after the call finishes, so the two differ. Main, `f` and the second `g` are active.',
		tool: 'activation-records'
	},
	{
		id: 'runtime-return-address-meaning',
		kind: 'choice',
		topic: 'runtime',
		prompt:
			'Procedure `F` calls procedure `G`, and the activation record of `G` holds a return address, as in Example 2 of the slides. By the slides, what is that return address?',
		options: [
			{
				text: 'The point in `F` where execution resumes after the call to `G` finishes.',
				correct: true,
				why: 'The return address is where execution resumes after a procedure call finishes.'
			},
			{
				text: 'The address of the first instruction of `G`.',
				correct: false,
				why: 'That is where the call goes to, not where execution resumes afterwards.'
			},
			{
				text: 'The address of the activation record of `F`.',
				correct: false,
				why: 'That is the control link.'
			},
			{
				text: 'The address of the field that holds the result of `G`.',
				correct: false,
				why: 'The result has a field of its own in the record; the return address is a point in the code.'
			},
			{
				text: 'The point in `G` where execution resumes after `G` calls another procedure.',
				correct: false,
				why: 'That return address is kept in the record of the procedure that `G` calls.'
			}
		],
		cite: { deck: '18', slide: 27 },
		explanation:
			'The return address is where execution resumes after a procedure call finishes. In Example 2, `(*)` in `main` and `(**)` in `f` are the return addresses of the invocations of `f`: each is the point right after a call, in the caller.'
	},
	{
		id: 'runtime-ar-design-discussion',
		kind: 'select',
		topic: 'runtime',
		prompt:
			'The slides discuss the activation record they design for `f` in Example 2 and how frames are organized in general. Select every statement that agrees with that discussion.',
		options: [
			{
				text: 'Placing the return value first in a frame lets the caller find it at a fixed offset from its own frame.',
				correct: true,
				why: 'The slides give this as the advantage of placing the return value first.'
			},
			{
				text: 'The order of the frame elements can be rearranged.',
				correct: true,
				why: 'There is nothing magical about the organization: the order of frame elements can be rearranged.'
			},
			{
				text: 'The responsibilities of caller and callee have to be divided the way this design divides them.',
				correct: false,
				why: 'The slides say that caller/callee responsibilities can be divided differently.'
			},
			{
				text: 'An organization is better if it improves execution speed or simplifies code generation.',
				correct: true,
				why: 'This is the criterion the slides give for comparing organizations.'
			},
			{
				text: 'The design suits the language of the example only; C, Pascal and FORTRAN each need a different one.',
				correct: false,
				why: 'The slides say that the design would also work for C, Pascal, FORTRAN, etc.'
			},
			{
				text: 'The design is only one of many possible AR designs.',
				correct: true,
				why: 'The notes on the example say so in these words.'
			},
			{
				text: 'Real compilers hold as much of the frame as possible in registers, especially the method result and the arguments.',
				correct: true,
				why: 'The slides say so in the continuation of the discussion.'
			},
			{
				text: 'Real compilers keep the method result and the arguments in memory and hold only the return address in a register.',
				correct: false,
				why: 'The slides say the opposite: as much of the frame as possible is held in registers, especially the method result and the arguments.'
			}
		],
		cite: { deck: '18', slide: [27, 31] },
		explanation:
			'The design is only one of many possible AR designs and would also work for C, Pascal, FORTRAN, etc. (slide 27). The return value comes first so that the caller finds it at a fixed offset from its own frame; the order of the elements and the caller/callee split can be changed, and an organization is better if it improves execution speed or simplifies code generation (slide 30). Real compilers hold as much of the frame as possible in registers, especially method result and arguments (slide 31).',
		group: 'runtime-ar-design'
	},
	{
		id: 'runtime-layout-and-codegen',
		kind: 'open',
		topic: 'runtime',
		prompt:
			'The slides give as their main point that the layout of activation records and the code generator must be designed together. Explain why, by the argument of that slide: what the compiler must determine and when, what the code it generates must do, and how the two depend on each other.',
		answer:
			'The compiler must determine the layout of activation records at compile time, and it must generate code that correctly accesses locations in the activation record. The generated code reads and writes the fields of a record at the places the layout assigns to them, so it is correct only for that layout, and a change to the layout changes the code that has to be generated. The layout and the code generator therefore cannot be designed separately.',
		rubric: [
			'The compiler must determine the layout of activation records at compile time.',
			'The compiler must generate code that correctly accesses locations in the activation record.',
			'The generated code depends on the layout: it must use the locations the layout fixes, so neither can be designed without the other.'
		],
		cite: { deck: '18', slide: 28 },
		explanation:
			'The slide states that the compiler must determine, at compile-time, the layout of activation records and generate code that correctly accesses locations in the activation record; thus the AR layout and the code generator must be designed together.',
		group: 'runtime-compile-time-layout'
	},
	{
		id: 'runtime-why-stack-tracks',
		kind: 'open',
		topic: 'runtime',
		prompt:
			'The slides say that a stack can track the currently active procedures. Explain why a stack is enough: name the assumption about execution the argument starts from, the property of activation lifetimes that follows from it, and how that property matches the way a stack is used.',
		answer:
			'The slides assume that when a procedure is called, control eventually returns to the point immediately after the call (assumption 2). It follows that when P calls Q, Q returns before P does, so the lifetimes of activations are properly nested. The activation that began most recently is therefore always the first to end: last in, first out. Pushing an activation at its call and popping it at its return keeps exactly the currently active procedures on the stack.',
		rubric: [
			'Starts from assumption (2): a called procedure eventually returns control to the point immediately after the call.',
			'States that when P calls Q, Q returns before P does.',
			'States that the lifetimes of activations are properly nested.',
			'Concludes that the most recently called activation is the first to return, the last-in, first-out order of a stack: push at a call, pop at a return.'
		],
		cite: { deck: '18', slide: [13, 16] },
		explanation:
			'Assumption (2) requires that when P calls Q, Q returns before P does; the lifetimes of procedure activations are therefore properly nested, and since activations are properly nested, a stack can track the currently active procedures.',
		group: 'runtime-proper-nesting'
	},
	{
		id: 'runtime-layout-heap-picture',
		kind: 'select',
		topic: 'runtime',
		prompt:
			'Consider the last memory picture of the slides, "Memory Layout with Heap". Like the other memory pictures of the slides, it has the low address at the top and the high address at the bottom. Select every statement that holds **in that picture**.',
		options: [
			{
				text: 'Code is at the lowest addresses.',
				correct: true,
				why: 'Code is the area at the top of the picture, at the low address.'
			},
			{
				text: 'Static Data lies between Code and the Stack.',
				correct: true,
				why: 'From the low address down the picture: Code, Static Data, Stack.'
			},
			{
				text: 'The Heap is at the highest addresses.',
				correct: true,
				why: 'The Heap is drawn at the bottom of the picture, at the high address.'
			},
			{
				text: 'The Stack grows toward higher addresses.',
				correct: true,
				why: 'Its arrow points down the picture, toward the high address and the heap.'
			},
			{
				text: 'The Heap grows toward higher addresses.',
				correct: false,
				why: 'Its arrow points up the picture, toward lower addresses and the stack.'
			},
			{
				text: 'The Heap lies directly after Static Data, and the Stack is at the highest addresses.',
				correct: false,
				why: 'The picture has the Stack after Static Data and the Heap at the high-address end.'
			},
			{
				text: 'The Stack and the Heap grow toward each other.',
				correct: true,
				why: 'They start at opposite ends of the space after Static Data and grow towards each other.'
			}
		],
		cite: { deck: '18', slide: 38 },
		explanation:
			'From the low address to the high address the picture has Code, Static Data, Stack and Heap. The arrow of the stack points toward the high address and the arrow of the heap toward the low address: the two start at opposite ends and grow towards each other (slide 37). Other texts draw the stack and the heap the other way round; the question asks for the picture of the slides.',
		group: 'runtime-stack-heap-growth'
	},
	{
		id: 'runtime-stack-heap-notes',
		kind: 'select',
		topic: 'runtime',
		prompt:
			'Select every statement that agrees with the notes of the slides on the stack and the heap.',
		options: [
			{
				text: 'The stack contains an activation record for each currently active procedure.',
				correct: true,
				why: 'This is the first note on the stack.'
			},
			{
				text: 'The stack contains an activation record for each procedure of the program, whether or not it has been called.',
				correct: false,
				why: 'Only currently active procedures have a record on the stack.'
			},
			{
				text: 'Every activation record is of fixed size, without exception.',
				correct: false,
				why: 'The notes say that each AR is usually of fixed size.'
			},
			{
				text: 'After the stack, the notes say of the heap that it contains all other data.',
				correct: true,
				why: 'The note on the heap follows the one on the stack and reads: heap contains all other data.'
			},
			{
				text: 'Only the heap grows; the stack has a fixed size.',
				correct: false,
				why: 'Both the heap and the stack grow.'
			},
			{
				text: 'So that the heap and the stack do not grow into each other, the notes start them at opposite ends of memory and let them grow towards each other.',
				correct: true,
				why: 'This is the solution the notes give, in these words.'
			},
			{
				text: 'The local variables of the currently active procedures are kept in the heap.',
				correct: false,
				why: 'Each activation record contains the locals, and the activation records are on the stack.'
			}
		],
		cite: { deck: '18', slide: [36, 37] },
		explanation:
			'The stack contains an AR for each currently active procedure; each AR is usually of fixed size and contains the locals. The heap contains all other data. Both grow, and care must be taken that they do not grow into each other; the solution of the notes is to start them at opposite ends of memory and let them grow towards each other.',
		group: 'runtime-stack-heap-growth'
	},
	{
		id: 'runtime-area-notes-sections',
		kind: 'select',
		topic: 'runtime',
		prompt:
			'Select every statement that agrees with the notes of the slides on the code area and the static area, and with the ELF section names those notes attach to them.',
		options: [
			{
				text: 'The code area contains object code.',
				correct: true,
				why: 'This is the note on the code area.'
			},
			{
				text: 'For most languages, the code area is of fixed size and read only.',
				correct: true,
				why: 'The note reads: for most languages, fixed size and read only.'
			},
			{
				text: 'The notes attach `.text` to the code area.',
				correct: true,
				why: '`.text` stands with the fixed-size, read-only code area.'
			},
			{
				text: 'The static area contains data with fixed addresses, for example global data.',
				correct: true,
				why: 'This is the note on the static area.'
			},
			{
				text: 'The static area is always read-only.',
				correct: false,
				why: 'It may be read-only (`.rodata`) or writable (`.data` or `.bss`).'
			},
			{
				text: 'The notes attach `.rodata` to the writable part of the static area.',
				correct: false,
				why: '`.rodata` stands with read-only static data.'
			},
			{
				text: 'The notes attach `.bss` to the heap.',
				correct: false,
				why: '`.bss` stands with writable static data; the notes give no section name for the heap.'
			},
			{
				text: 'The static area grows while the program runs.',
				correct: false,
				why: 'The static area is of fixed size; the heap and the stack are what grow.'
			},
			{
				text: 'The notes attach `.data` to writable static data.',
				correct: true,
				why: 'Writable static data is marked `.data` or `.bss`.'
			},
			{
				text: 'The static area may hold code as well as data.',
				correct: false,
				why: 'The static area contains data, not code.'
			}
		],
		cite: { deck: '18', slide: 35 },
		explanation:
			'The code area contains object code and is, for most languages, fixed size and read only (`.text`). The static area contains data (not code) with fixed addresses, such as global data; it is of fixed size and may be read-only (`.rodata`) or writable (`.data` or `.bss`).'
	},
	{
		id: 'runtime-where-stored',
		kind: 'fill',
		topic: 'runtime',
		prompt:
			'By the notes of the slides on the areas of memory, name the area that holds each item. Answer each with one of: code, static data, stack, heap.\n\nThe object code of a method: [[1]]\nA global variable: [[2]]\nThe control link in the activation record of a currently active procedure: [[3]]\nA `Bar` value that `foo` creates with `new Bar` and that is still used after `foo` returns: [[4]]\nThe local variables of a currently active procedure: [[5]]',
		blanks: [
			{ label: 'Object code of a method', answer: 'code', accept: ['code area'] },
			{
				label: 'A global variable',
				answer: 'static data',
				accept: ['static', 'static area', 'static data area']
			},
			{ label: 'Control link of an active procedure', answer: 'stack' },
			{ label: 'Value that is used after its creator returns', answer: 'heap' },
			{ label: 'Local variables of an active procedure', answer: 'stack' }
		],
		cite: { deck: '18', slide: [34, 36] },
		explanation:
			'The code area contains object code, and the static area contains data with fixed addresses such as global data. The stack contains an AR for each currently active procedure, and the AR holds the control link and the locals. A value that outlives the procedure that creates it cannot be kept in the AR: it is kept in the heap.',
		group: 'runtime-where-values-live'
	},
	{
		id: 'runtime-heap-outlives-ar',
		kind: 'open',
		topic: 'runtime',
		prompt:
			'A method is written `method foo() { new Bar }`. Explain why the `Bar` value cannot be kept in the activation record of `foo`, and say where the slides keep such a value.',
		answer:
			'The activation record of `foo` is deallocated when `foo` returns. The `Bar` value is the result of `foo` and is used by the caller afterwards, so it outlives the procedure that creates it and must survive the deallocation of that record. A value like this is dynamically allocated data, and languages with such data keep it in the heap.',
		rubric: [
			'The `Bar` value outlives the activation of `foo` that creates it.',
			'The activation record of `foo` is deallocated when `foo` returns, so a value kept in it would not survive.',
			'The value is kept in the heap, the area for dynamically allocated data.'
		],
		cite: { deck: '18', slide: 34 },
		explanation:
			'A value that outlives the procedure that creates it cannot be kept in the AR: the `Bar` value must survive the deallocation of the AR of `foo`. Languages with dynamically allocated data use a heap to store dynamic data.',
		group: 'runtime-where-values-live'
	},
	{
		id: 'runtime-global-not-in-ar',
		kind: 'open',
		topic: 'runtime',
		prompt:
			'Explain why a global variable cannot be stored in an activation record: state the property of globals that the slides give as the reason, and say what about activation records conflicts with it. Then say how the slides allocate a global instead and in which area of memory it lies.',
		answer:
			'All references to a global variable point to the same object, from whichever activation they are made. An activation record holds the information of one procedure activation: there is one for each currently active activation, and it is deallocated when the activation is over, so no record is a single lasting place that every reference could point to. A global is therefore assigned a fixed address once; a variable with a fixed address is statically allocated, and it lies in the static data area.',
		rubric: [
			'All references to a global variable point to the same object.',
			'An activation record belongs to one procedure activation (one per activation, deallocated when the activation is over), so it is not a single lasting place that every reference can point to.',
			'A global is assigned a fixed address once: it is statically allocated.',
			'It lies in the static data area.'
		],
		cite: { deck: '18', slide: [32, 35] },
		explanation:
			'All references to a global variable point to the same object, so a global cannot be stored in an activation record, which is the information of one procedure activation (slide 22). Globals are assigned a fixed address once, and variables with a fixed address are statically allocated (slide 32); the static area contains data with fixed addresses, such as global data (slide 35).',
		group: 'runtime-where-values-live'
	},
	{
		id: 'runtime-alignment-offsets',
		kind: 'fill',
		topic: 'runtime',
		prompt:
			'The three strings below are laid out one after another, starting at byte offset 0, on a machine whose words are 8 bytes. As in the example of the slides, a string takes one byte per character with no terminating `\\0`, every datum is word aligned, and padding follows a datum to word align the next one.\n\n"Hello" begins at offset 0 and is followed by [[1]] bytes of padding. "activation" begins at offset [[2]] and is followed by [[3]] bytes of padding. "AR" begins at offset [[4]].',
		code: '"Hello"\n"activation"\n"AR"',
		blanks: [
			{ label: 'Padding after "Hello", in bytes', answer: '3', match: 'number' },
			{ label: 'Offset of "activation"', answer: '8', match: 'number' },
			{ label: 'Padding after "activation", in bytes', answer: '6', match: 'number' },
			{ label: 'Offset of "AR"', answer: '24', match: 'number' }
		],
		cite: { deck: '18', slide: [40, 41] },
		explanation:
			'"Hello" is 5 bytes, so 3 bytes of padding reach offset 8. "activation" is 10 bytes, from offset 8 to offset 17, and 6 bytes of padding reach the next multiple of 8, offset 24, where "AR" begins.',
		group: 'runtime-alignment-padding',
		tool: 'activation-records'
	},
	{
		id: 'runtime-alignment-padding-counts',
		kind: 'select',
		topic: 'runtime',
		prompt:
			'On the slides the string "Hello" takes five characters, without a terminating `\\0`, and 3 padding characters word align the next datum. Assume one byte per character, strings that begin at a word boundary and, unless a statement says otherwise, no terminating `\\0`. Select every true statement.',
		options: [
			{
				text: 'Stored with a terminating `\\0`, "Hello" would need 2 padding characters, on 4-byte words and on 8-byte words alike.',
				correct: true,
				why: 'Six bytes reach the next word boundary at 8 on either word size.'
			},
			{
				text: 'A string of 8 characters needs 8 padding characters on 8-byte words.',
				correct: false,
				why: 'It ends at a word boundary, so the next datum is word aligned with no padding at all.'
			},
			{
				text: 'A string of 9 characters needs the same number of padding characters on 4-byte words as on 8-byte words.',
				correct: false,
				why: 'It needs 3 on 4-byte words (up to 12) and 7 on 8-byte words (up to 16).'
			},
			{
				text: 'With its 3 padding characters, "Hello" is a string of eight characters.',
				correct: false,
				why: 'Padding is not part of the string; it is just unused memory.'
			},
			{
				text: 'Data is word aligned if its size is a whole number of words.',
				correct: false,
				why: 'Data is word aligned if it begins at a word boundary, whatever its size.'
			}
		],
		cite: { deck: '18', slide: [40, 41] },
		explanation:
			'Data is word aligned if it begins at a word boundary, and padding is unused memory added after a datum to word align the next one. "Hello" with a `\\0` is 6 bytes, so 2 bytes of padding reach 8 on either word size. Eight bytes on 8-byte words need none; nine bytes need 3 on 4-byte words and 7 on 8-byte words.',
		group: 'runtime-alignment-padding',
		tool: 'activation-records'
	}
];
