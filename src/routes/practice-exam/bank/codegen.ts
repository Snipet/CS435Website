import type { Question } from '$lib/components/exam/types';

const TOP_FIRST =
	'Stacks are written top first, and `<init>` stands for what the stack held before the code.';

const IGEN_RULES = [
	'igen(c, t) = emit(t := c)          integer literal c',
	'igen(x, t) = emit(t := x)          variable reference x',
	'igen(e1 + e2, t) =',
	'    t1 = new_temp()',
	'    t2 = new_temp()',
	'    igen(e1, t1)',
	'    igen(e2, t2)',
	'    emit(t := t1 + t2)'
].join('\n');

const IF_RULE = [
	'igen(if e1 then e2 else e3, t) =',
	'    t1 = new_temp()',
	'    L_false = new_label()',
	'    L_end = new_label()',
	'    igen(e1, t1)',
	'    emit(if t1 == 0 goto L_false)',
	'    igen(e2, t)',
	'    emit(goto L_end)',
	'    emit(L_false:)',
	'    igen(e3, t)',
	'    emit(L_end:)'
].join('\n');

const NEW_TEMP_ORDER =
	'`new_temp()` returns `t1`, `t2`, `t3`, … in the order of its calls; inside a rule, `t1` and `t2` stand for whatever its own calls returned.';

export const questions: Question[] = [
	{
		id: 'codegen-stack-add-instruction',
		kind: 'select',
		topic: 'codegen',
		prompt:
			'On the stack machine of the slides **without** an accumulator, the instruction `add` runs on a stack that holds at least two elements. Select every statement that is true of this one instruction.',
		options: [
			{
				text: 'It takes both of its operands from the top of the stack.',
				correct: true,
				why: 'Each instruction takes its operands from the top of the stack; `add` pops two elements.'
			},
			{
				text: 'It removes both of its operands from the stack.',
				correct: true,
				why: 'An instruction removes its operands from the stack before it pushes its result.'
			},
			{
				text: 'It leaves its first operand on the stack, under the sum.',
				correct: false,
				why: 'Both operands are removed; only the sum is put back.'
			},
			{
				text: 'It pushes the sum on the stack.',
				correct: true,
				why: '`add` puts the result back on the stack.'
			},
			{
				text: 'After it, the stack holds exactly one element fewer than before it.',
				correct: true,
				why: 'Two elements are popped and one is pushed.'
			},
			{
				text: 'The instruction itself names the place where the sum goes.',
				correct: false,
				why: 'The location of the result is implicit: it is always the top of the stack.'
			},
			{
				text: 'The elements under its two operands are the same after it as before it.',
				correct: true,
				why: 'In the picture on the slides the stack `5, 7, 9, …` becomes `12, 9, …`: only the two operands are replaced.'
			},
			{
				text: 'It reads one of its operands from a register.',
				correct: false,
				why: 'This machine has no variables or registers; a register for the top of the stack comes only with the accumulator.'
			}
		],
		cite: { deck: '18', slide: [42, 46] },
		explanation:
			'Each instruction of the stack machine takes its operands from the top of the stack, removes them, computes the operation and pushes the result. `add` pops two elements, adds them and puts the result back, so the stack shrinks by one and nothing under the operands changes. The locations of the operands and of the result are implicit, and the machine has no registers.',
		group: 'codegen-stack-add'
	},
	{
		id: 'codegen-stack-two-programs',
		kind: 'select',
		topic: 'codegen',
		prompt: `Two programs for the stack machine of the slides (no accumulator). \`push i\` places the integer i on top of the stack; \`add\` pops two elements, adds them and puts the result back on the stack. ${TOP_FIRST} Select every statement that is true.`,
		code: [
			'Program P      Program Q',
			'push 3         push 7',
			'push 7         push 5',
			'push 5         add',
			'add            push 3',
			'add            add'
		].join('\n'),
		options: [
			{
				text: 'After the first `add` of P, the stack is `12, 3, <init>`.',
				correct: true,
				why: 'The stack `5, 7, 3, <init>` loses 5 and 7 and gets their sum 12.'
			},
			{
				text: 'The first `add` of P adds 3 and 7.',
				correct: false,
				why: 'It adds the two elements on top, 5 and 7; the 3 lies under them.'
			},
			{
				text: 'After the fourth instruction of Q, the stack is `12, 3, <init>`.',
				correct: false,
				why: 'The fourth instruction of Q is `push 3`, which puts 3 on top: `3, 12, <init>`.'
			},
			{
				text: 'P and Q end with different stacks.',
				correct: false,
				why: 'Both end with `15, <init>`.'
			},
			{
				text: 'The largest number of values above `<init>` at one time is the same in P and in Q.',
				correct: false,
				why: 'P holds three values after `push 5`; Q never holds more than two.'
			},
			{
				text: 'In both programs the last `add` runs with 12 on top of the stack and 3 under it.',
				correct: false,
				why: 'That is the stack of P; in Q the 3 was pushed last and is on top of the 12.'
			}
		],
		cite: { deck: '18', slide: 44 },
		explanation:
			'P: `3`, `7, 3`, `5, 7, 3`, then `12, 3`, then `15` (each above `<init>`). Q: `7`, `5, 7`, `12`, `3, 12`, `15`. Both leave `15, <init>`, P with at most three values above `<init>` and Q with at most two.',
		group: 'codegen-stack-add',
		tool: 'stack-machine'
	},
	{
		id: 'codegen-why-stack-machine',
		kind: 'select',
		topic: 'codegen',
		prompt:
			'The slides ask "Why Use a Stack Machine ?" about the stack machine **without** an accumulator. Select every statement that the slides give in answer to that question.',
		options: [
			{
				text: 'Each operation takes its operands from the same place and puts its result in the same place.',
				correct: true,
				why: 'This is the first reason the slides give.'
			},
			{
				text: 'The compilation scheme is uniform, and the compiler is therefore simpler.',
				correct: true,
				why: 'The slides draw both from operands and results being in the same place.'
			},
			{
				text: 'The location of the operands is implicit: there is no need to specify operands explicitly.',
				correct: true,
				why: 'These are the words of the second group of reasons.'
			},
			{
				text: 'There is no need to specify the location of the result.',
				correct: true,
				why: 'The slides list it right after the implicit location of the operands.'
			},
			{
				text: 'Instructions have a smaller encoding (`add` as opposed to `add r1, r2`), and programs are more compact.',
				correct: true,
				why: 'The slides draw both from the instruction `add` as opposed to `add r1, r2`.'
			},
			{
				text: 'Register accesses are faster.',
				correct: false,
				why: 'The slides say this where they optimize the stack machine, as the reason for keeping the top of the stack in the accumulator; the stack machine itself has no registers.'
			},
			{
				text: 'Its `add` instruction does only one memory operation.',
				correct: false,
				why: 'The `add` of the stack machine does three memory operations; the one memory operation is that of `acc ← acc + tos` on the machine with accumulator.'
			},
			{
				text: 'The smaller encoding of instructions and the more compact programs are one reason why Java Bytecode uses a stack evaluation model.',
				correct: true,
				why: 'The slides name Java Bytecode on the same slide, right after the smaller encoding and the more compact programs.'
			}
		],
		cite: { deck: '18', slide: [45, 47] },
		explanation:
			'The slides give three groups of reasons: operands and results in the same place (a uniform compilation scheme and a simpler compiler), implicit locations of operands and result, and `add` as opposed to `add r1, r2` (smaller encoding, more compact programs, one reason why Java Bytecode uses a stack evaluation model). Faster register accesses and the single memory operation of the add belong to the accumulator, the optimization of this machine.',
		group: 'codegen-machine-advantages'
	},
	{
		id: 'codegen-accumulator-why-faster',
		kind: 'open',
		topic: 'codegen',
		prompt:
			'On the slides, the stack machine program for `7 + 5` has three instructions (`push 7`, `push 5`, `add`), and the code for the stack machine with accumulator has five (`acc ← 7`, `push acc`, `acc ← 5`, `acc ← acc + tos`, `pop`). Explain why the slides nevertheless present the accumulator as an optimization of the stack machine.',
		answer:
			'What the slides count is memory operations, not instructions. The `add` of the stack machine does three memory operations: two reads and one write to the stack. The top of the stack is frequently accessed, so it is kept in a register, the accumulator, and register accesses are faster. The add then is `acc ← acc + tos`, which does only one memory operation.',
		rubric: [
			'The `add` of the stack machine does three memory operations: two reads and one write to the stack.',
			'The top of the stack is frequently accessed, and the accumulator is a register that holds it.',
			'Register accesses are faster than memory accesses.',
			'With the accumulator the add is `acc ← acc + tos`, which does only one memory operation.'
		],
		cite: { deck: '18', slide: [48, 49] },
		explanation:
			'The slides optimize the stack machine by keeping the frequently accessed top of the stack in a register: the three memory operations of `add` (two reads, one write) become the one memory operation of `acc ← acc + tos`, and register accesses are faster. The number of instructions is not what is being reduced.',
		group: 'codegen-machine-advantages'
	},
	{
		id: 'codegen-accumulator-nary-scheme',
		kind: 'fill',
		topic: 'codegen',
		prompt:
			'By the scheme of the slides for the stack machine with accumulator, `op(e₁, e₂, e₃, e₄)` is evaluated starting on the stack `<init>`. The four operands are the integers 8, 1, 6 and 2, in this order, and evaluating an integer puts it in the accumulator. Stacks are written top first and end with `<init>`.\n\nUp to the moment op is applied, the accumulator is pushed [[1]] times. Right before op is applied, the accumulator holds [[2]] and the stack is [[3]]. Applying op pops [[4]] values.',
		blanks: [
			{ label: 'Number of pushes', answer: '3', match: 'number' },
			{ label: 'Accumulator right before op', answer: '2', match: 'number' },
			{
				label: 'Stack right before op, top first',
				answer: '6, 1, 8, <init>',
				accept: ['6, 1, 8', '6, 1, 8, init'],
				match: 'sequence',
				wide: true
			},
			{ label: 'Values popped', answer: '3', match: 'number' }
		],
		cite: { deck: '18', slide: 50 },
		explanation:
			'With n = 4, e₁, e₂ and e₃ are evaluated in order and the accumulator is pushed after each: 8, then 1, then 6, so the stack is `6, 1, 8, <init>`. e₄ is evaluated last and its result, 2, stays in the accumulator. Applying op pops the n - 1 = 3 saved values.'
	},
	{
		id: 'codegen-accumulator-trace-fresh',
		kind: 'fill',
		topic: 'codegen',
		prompt:
			'The code below is the code for `(2 + 9) + (4 + (1 + 6))` on the stack machine with accumulator, by the scheme of the slides. It is run starting on the stack `<init>`. Stacks are written top first and end with `<init>`, as in the table of the slides; every answer describes the machine right **after** the numbered instruction has run.\n\nAfter instruction 12 the accumulator holds [[1]] and the stack is [[2]]. After instruction 14 the accumulator holds [[3]] and the stack is [[4]]. After instruction 17 the accumulator holds [[5]]. The largest number of values above `<init>` at any moment of the run is [[6]].',
		code: [
			' 1  acc ← 2',
			' 2  push acc',
			' 3  acc ← 9',
			' 4  acc ← acc + tos',
			' 5  pop',
			' 6  push acc',
			' 7  acc ← 4',
			' 8  push acc',
			' 9  acc ← 1',
			'10  push acc',
			'11  acc ← 6',
			'12  acc ← acc + tos',
			'13  pop',
			'14  acc ← acc + tos',
			'15  pop',
			'16  acc ← acc + tos',
			'17  pop'
		].join('\n'),
		blanks: [
			{ label: 'Accumulator after instruction 12', answer: '7', match: 'number' },
			{
				label: 'Stack after instruction 12, top first',
				answer: '1, 4, 11, <init>',
				accept: ['1, 4, 11', '1, 4, 11, init'],
				match: 'sequence',
				wide: true
			},
			{ label: 'Accumulator after instruction 14', answer: '11', match: 'number' },
			{
				label: 'Stack after instruction 14, top first',
				answer: '4, 11, <init>',
				accept: ['4, 11', '4, 11, init'],
				match: 'sequence',
				wide: true
			},
			{ label: 'Accumulator after instruction 17', answer: '22', match: 'number' },
			{ label: 'Largest number of values above <init>', answer: '3', match: 'number' }
		],
		cite: { deck: '18', slide: [50, 52] },
		explanation:
			'Instructions 1 to 5 leave 11 in the accumulator and the stack `<init>`; 6 to 11 push 11, 4 and 1 (three values, the most at any moment) and load 6. Instruction 12 adds the top, 1, giving 7, and does not pop: the stack is still `1, 4, 11, <init>`. After the pop, instruction 14 adds 4, giving 11 over `4, 11, <init>`; instruction 16 adds the saved 11, giving 22.',
		tool: 'stack-machine'
	},
	{
		id: 'codegen-slide-table-run',
		kind: 'select',
		topic: 'codegen',
		prompt:
			'The code of the slides for `3 + (7 + 5)` on the stack machine with accumulator is run starting on the stack `<init>` (stacks are written top first). Select every statement that is true of this run.',
		code: [
			'acc ← 3',
			'push acc',
			'acc ← 7',
			'push acc',
			'acc ← 5',
			'acc ← acc + tos',
			'pop',
			'acc ← acc + tos',
			'pop'
		].join('\n'),
		options: [
			{
				text: 'Right before the first `acc ← acc + tos` runs, the accumulator holds 5 and the top of the stack is 7.',
				correct: true,
				why: 'The stack is `7, 3, <init>` and `acc ← 5` has just run.'
			},
			{
				text: 'Right after the first `acc ← acc + tos`, the stack is `3, <init>`.',
				correct: false,
				why: 'The instruction does not pop: the stack is still `7, 3, <init>` until the `pop` that follows.'
			},
			{
				text: 'The stack is `3, <init>` right before the code of `7 + 5` starts and again right after that code ends.',
				correct: true,
				why: 'The code of `7 + 5` is the third to the seventh instruction, and evaluating a subexpression preserves the stack.'
			},
			{
				text: 'When the second `acc ← acc + tos` runs, the top of the stack is the value of `7 + 5`.',
				correct: false,
				why: 'The value of `7 + 5`, 12, is in the accumulator; the top of the stack is the first operand, 3.'
			},
			{
				text: 'The second `push acc` saves the first operand of the outer `+`.',
				correct: false,
				why: 'It saves 7, the first operand of the inner `+`; the first `push acc` saves 3 for the outer one.'
			},
			{
				text: 'The stack never holds more than two values above `<init>`.',
				correct: true,
				why: 'The largest stack of the run is `7, 3, <init>`.'
			},
			{
				text: 'Each `pop` moves the popped value into the accumulator.',
				correct: false,
				why: 'A `pop` only removes the top of the stack: the accumulator is 12 before and after the first `pop`, which removes 7.'
			},
			{
				text: 'After the last instruction, the accumulator holds 15 and the stack is `<init>`.',
				correct: true,
				why: 'The result of the expression is in the accumulator, and its evaluation preserves the stack.'
			}
		],
		cite: { deck: '18', slide: [52, 53] },
		explanation:
			'The table of the slides: the accumulator goes 3, 3, 7, 7, 5, 12, 12, 15, 15, and the values on the stack above `<init>` are none, then `3`, `3`, `7, 3`, `7, 3`, `7, 3`, `3`, `3`, and none again. The stack before and after the evaluation of `7 + 5` is `3, <init>`, and at each add the first operand is on top of the stack while the second is in the accumulator.',
		group: 'codegen-nested-sum-run',
		tool: 'stack-machine'
	},
	{
		id: 'codegen-why-preserve-stack',
		kind: 'open',
		topic: 'codegen',
		prompt:
			'The slides note that it is very important that the evaluation of a subexpression preserves the stack. Explain what would go wrong in the code for `3 + (7 + 5)` on the stack machine with accumulator if the code of the subexpression `7 + 5` left the stack different from how it found it.',
		answer:
			'For `e₁ + e₂` the scheme evaluates e₁, pushes the accumulator, evaluates e₂ and then runs `acc ← acc + tos` and `pop`: the add takes its first operand from the top of the stack. The stack before the code of `7 + 5` is `3, <init>`, and because that code preserves the stack it is `3, <init>` again afterwards, with 12 in the accumulator. If the code of `7 + 5` left the stack different, for example with an extra value pushed, one value too many popped or the top value replaced, the outer `acc ← acc + tos` would not find the saved 3 on top of the stack and the sum would be wrong; if the depth of the stack changed, the last `pop` would also not bring the stack back to `<init>`.',
		rubric: [
			'The outer `acc ← acc + tos` takes its first operand, the saved 3, from the top of the stack.',
			'The code of `7 + 5` runs between the push of 3 and the outer add.',
			'The stack is `3, <init>` before the code of `7 + 5` and has to be `3, <init>` after it.',
			'With a different stack the value on top at the outer add need not be the saved 3, so the outer add can produce a wrong sum.'
		],
		cite: { deck: '18', slide: 53 },
		explanation:
			'The scheme saves the first operand on the stack and expects it on top of the stack when the operator is applied. That holds only if the code of the second operand leaves the stack as it found it: the stack before and after the evaluation of `7 + 5` is `3, <init>`.',
		group: 'codegen-nested-sum-run'
	},
	{
		id: 'codegen-subtraction-operand-order',
		kind: 'fill',
		topic: 'codegen',
		prompt:
			'The scheme of the slides for the stack machine with accumulator is used for subtraction too: the code for `e₁ - e₂` is the code of e₁, `push acc`, the code of e₂, one subtracting instruction, then `pop`. The code for `9 - (5 - 2)` is generated this way and run.\n\nWith the subtracting instruction `acc ← tos - acc`: right before the **second** subtracting instruction runs, the accumulator holds [[1]] and the top of the stack is [[2]]; at the end the accumulator holds [[3]]. If both subtracting instructions were `acc ← acc - tos` instead, the accumulator would hold [[4]] at the end.',
		blanks: [
			{ label: 'Accumulator before the second subtraction', answer: '3', match: 'number' },
			{ label: 'Top of the stack before the second subtraction', answer: '9', match: 'number' },
			{ label: 'Accumulator at the end', answer: '6', match: 'number' },
			{ label: 'Accumulator at the end with acc - tos', answer: '-12', match: 'number' }
		],
		cite: { deck: '18', slide: [50, 53] },
		explanation:
			'The code is `acc ← 9`, `push acc`, `acc ← 5`, `push acc`, `acc ← 2`, subtract, `pop`, subtract, `pop`. The first operand is on top of the stack and the second is in the accumulator, so `acc ← tos - acc` gives 5 - 2 = 3 and then 9 - 3 = 6. `acc ← acc - tos` would give 2 - 5 = -3 and then -3 - 9 = -12.',
		tool: 'stack-machine'
	},
	{
		id: 'codegen-x86-accumulator-run',
		kind: 'select',
		topic: 'codegen',
		prompt:
			'Take the accumulator variation used for the x86 code generator to be the accumulator code of the slides written in x86-64 assembly (AT&T syntax): `%rax` is the accumulator and the machine stack is the stack. `acc ← i` is `movq $i, %rax`; `push acc` is `pushq %rax`, which lowers `%rsp` by 8 and stores `%rax` there; `acc ← acc + tos` is `addq (%rsp), %rax`; `pop` is `addq $8, %rsp`.\n\nThe code below is the code for `6 + (10 + 4)` by the scheme of the slides, and `%rsp` holds the address S before it runs. Select every statement that is true.',
		code: [
			'1  movq  $6, %rax',
			'2  pushq %rax',
			'3  movq  $10, %rax',
			'4  pushq %rax',
			'5  movq  $4, %rax',
			'6  addq  (%rsp), %rax',
			'7  addq  $8, %rsp',
			'8  addq  (%rsp), %rax',
			'9  addq  $8, %rsp'
		].join('\n'),
		options: [
			{
				text: 'After instruction 6, `%rax` holds 14.',
				correct: true,
				why: 'Instruction 6 adds the top of the stack, 10, to the 4 in `%rax`.'
			},
			{
				text: 'After instruction 6, `%rsp` holds S - 8.',
				correct: false,
				why: 'Two values are still on the stack, so `%rsp` is S - 16; the pop is instruction 7.'
			},
			{
				text: 'When instruction 8 runs, the value it reads at `(%rsp)` is 6.',
				correct: true,
				why: 'After instruction 7 the top of the stack is the saved first operand of the outer `+`.'
			},
			{
				text: 'After instruction 9, `%rax` holds 20 and `%rsp` holds S.',
				correct: true,
				why: 'The result of the expression is in the accumulator, and its evaluation preserves the stack.'
			},
			{
				text: 'Instruction 7 reads the value 10 from the stack.',
				correct: false,
				why: '`addq $8, %rsp` only moves the stack pointer; the 10 was read by instruction 6.'
			},
			{
				text: 'The lowest address `%rsp` holds during the run is S - 24.',
				correct: false,
				why: 'At most two values are on the stack at once, so the lowest address is S - 16.'
			},
			{
				text: 'No register but `%rax` holds a value of the expression; the first operand of each `+` is saved on the machine stack while the second operand is evaluated.',
				correct: true,
				why: 'The code names no register but `%rax` and `%rsp`, and the scheme pushes the accumulator after the first operand: 6 is on the stack during instructions 3 to 7, and 10 during instruction 5.'
			}
		],
		cite: { deck: '18', slide: [50, 52] },
		explanation:
			'The run is the accumulator run with `%rax` for acc: `%rax` goes 6, 6, 10, 10, 4, 14, 14, 20, 20 and `%rsp` goes S, S - 8, S - 8, S - 16, S - 16, S - 16, S - 8, S - 8, S. Each add reads the saved first operand at `(%rsp)`, and each `addq $8, %rsp` drops it without reading it.',
		group: 'codegen-nested-sum-run',
		tool: 'stack-machine'
	},
	{
		id: 'codegen-tac-instruction-forms',
		kind: 'select',
		topic: 'codegen',
		prompt:
			'The slides give the grammar below for an intermediate language, a form of three-address code. Ids are register names, a constant can replace an id on a right-hand side, `op` is an operator such as `+`, `-` or `*`, and the brackets in `return [ id ]` mark an id that may be left out. Select every line that is **one** instruction (one S) of this language.',
		code: [
			'P → P S | ε',
			'',
			'S → id := id op id',
			'  | id := op id',
			'  | id := id',
			'  | id := *id',
			'  | *id := id',
			'  | param id',
			'  | call id',
			'  | return [ id ]',
			'  | if id relop id goto L',
			'  | L:',
			'  | goto L'
		].join('\n'),
		options: [
			{
				text: '`t1 := t2 + t3 * t4`',
				correct: false,
				why: 'An instruction has at most one operator on its right-hand side; this takes two instructions.'
			},
			{
				text: '`t1 := -t2`',
				correct: true,
				why: 'It has the form `id := op id`, with a unary operator.'
			},
			{
				text: '`t1 := *t2`',
				correct: true,
				why: 'It has the form `id := *id`.'
			},
			{
				text: '`*t1 := *t2`',
				correct: false,
				why: 'A read through an address (`id := *id`) and a write through an address (`*id := id`) are separate instructions.'
			},
			{
				text: '`t1 := t2 + 5`',
				correct: true,
				why: 'It has the form `id := id op id`, with a constant in the place of an id on the right-hand side.'
			},
			{
				text: '`t1 := a[t2]`',
				correct: false,
				why: 'The language has no indexing; an element is reached by address arithmetic and `id := *id`.'
			},
			{
				text: '`if t1 < t2 goto L1`',
				correct: true,
				why: 'It has the form `if id relop id goto L`.'
			},
			{
				text: '`if t1 < t2 goto L1 else goto L2`',
				correct: false,
				why: 'The conditional branch names one label; execution continues with the next instruction otherwise.'
			},
			{
				text: '`return`',
				correct: true,
				why: 'It is `return [ id ]` with the id left out.'
			},
			{
				text: '`param t1 + 1`',
				correct: false,
				why: '`param` takes one id, not an expression.'
			}
		],
		cite: { deck: '19', slide: 10 },
		explanation:
			'Each alternative of S is one instruction: at most one operator on a right-hand side, a read or a write through an address but not both, a conditional branch to one label, `param` with one id, and `return` with or without an id. Constants can replace ids on right-hand sides.',
		group: 'codegen-tac-language'
	},
	{
		id: 'codegen-tac-language-points',
		kind: 'select',
		topic: 'codegen',
		prompt:
			'The slides give a grammar for an intermediate language and describe the language in a few points next to it. Select every statement that the slides make about this language.',
		options: [
			{
				text: 'It is a form of three-address code.',
				correct: true,
				why: 'This is the first point: a form of Three Address Code (TAC).'
			},
			{
				text: 'Its ids are register names.',
				correct: true,
				why: 'The slides say that the ids are register names.'
			},
			{
				text: 'A constant can replace the id on the left-hand side of an instruction.',
				correct: false,
				why: 'Constants can replace ids on right-hand sides only; the left-hand side is what the instruction writes.'
			},
			{
				text: '`param`, `call` and `return` are high-level: they refer to the calling conventions on the given machine.',
				correct: true,
				why: 'The slides say this of exactly these three instructions.'
			},
			{
				text: 'The conditional branch and `goto` are high-level: they refer to the calling conventions on the given machine.',
				correct: false,
				why: 'The slides call `param`, `call` and `return` high-level; a branch and a jump have nothing to do with calling conventions.'
			},
			{
				text: 'Every instruction names exactly three ids.',
				correct: false,
				why: 'The slides make no such statement, and the grammar has instructions with fewer: `id := id`, `param id`, `goto L`.'
			}
		],
		cite: { deck: '19', slide: 10 },
		explanation:
			'Next to the grammar the slides note: a form of three-address code; ids are register names; constants can replace ids on right-hand sides; typical operators are +, - and *; `param`, `call` and `return` are high-level and refer to the calling conventions on the given machine.',
		group: 'codegen-tac-language'
	},
	{
		id: 'codegen-igen-binary-fresh',
		kind: 'fill',
		topic: 'codegen',
		prompt: `The slides define \`igen(e, t)\` by the rules below; the rule for \`+\` is used for every binary operator. The translation of \`x - (y + z) * w\` (where \`*\` binds tighter than \`-\`) starts with \`t = new_temp()\` and \`igen(x - (y + z) * w, t)\`. ${NEW_TEMP_ORDER}\n\nIn all, [[1]] instructions are emitted. The first instruction emitted is [[2]]. The three operators appear in the emitted code in the order [[3]] (the three symbols, separated by commas). The last instruction emitted is [[4]].`,
		code: IGEN_RULES,
		blanks: [
			{ label: 'Number of instructions', answer: '7', match: 'number' },
			{
				label: 'First instruction',
				answer: 't2 := x',
				accept: ['t2 = x'],
				match: 'code',
				wide: true
			},
			{ label: 'Operators in order of emission', answer: '+, *, -', match: 'sequence' },
			{
				label: 'Last instruction',
				answer: 't1 := t2 - t3',
				accept: ['t1 = t2 - t3'],
				match: 'code',
				wide: true
			}
		],
		cite: { deck: '19', slide: 12 },
		explanation:
			'The starting call takes `t1`; the rule for `-` takes `t2` and `t3`, the rule for `*` takes `t4` and `t5`, the rule for `+` takes `t6` and `t7`. Each rule emits the code of its left operand, the code of its right operand and then its own instruction: `t2 := x`, `t6 := y`, `t7 := z`, `t4 := t6 + t7`, `t5 := w`, `t3 := t4 * t5`, `t1 := t2 - t3`.',
		group: 'codegen-igen-expression-rules',
		tool: 'igen'
	},
	{
		id: 'codegen-igen-recursive-structure',
		kind: 'select',
		topic: 'codegen',
		prompt:
			'`igen(e, t)` is defined inductively on the AST by the rules of the slides for an integer literal, a variable reference and a binary operator. Select every statement that is true of these rules.',
		options: [
			{
				text: 'The rule for `e1 + e2` calls `igen` once for each of its two operand subtrees.',
				correct: true,
				why: 'It calls `igen(e1, t1)` and `igen(e2, t2)`.'
			},
			{
				text: 'The emitted code follows a postorder traversal of the AST: the code of the left operand, the code of the right operand, then the instruction of the node itself.',
				correct: true,
				why: 'The rule calls `igen(e1, t1)`, then `igen(e2, t2)`, and only then emits `t := t1 + t2`.'
			},
			{
				text: 'Each call of the rule for `e1 + e2` chooses the register for its own result and returns it to its caller.',
				correct: false,
				why: 'The caller chooses the register and passes it down as `t`; the rule chooses registers only for its operands.'
			},
			{
				text: 'An integer literal or a variable reference is a base case: one `emit` and no recursive call.',
				correct: true,
				why: '`igen(c, t) = emit(t := c)` and `igen(x, t) = emit(t := x)`.'
			},
			{
				text: 'The emitted code follows a preorder traversal of the AST: the instruction of the node itself, then the code of its operands.',
				correct: false,
				why: 'The instruction of a node reads `t1` and `t2`, which the code of the operands has to write first.'
			},
			{
				text: 'The rule for `e1 + e2` checks what kind of expression `e1` is before it decides which instruction of its own to emit.',
				correct: false,
				why: 'Its own instruction is always `t := t1 + t2`; what `e1` is matters only inside `igen(e1, t1)`.'
			},
			{
				text: 'Each call of the rule for `e1 + e2` makes exactly two calls of `new_temp()` of its own.',
				correct: true,
				why: 'One new temporary for each operand: `t1` and `t2`.'
			}
		],
		cite: { deck: '19', slide: 12 },
		explanation:
			'`igen(e1 + e2, t)` takes two new temporaries, translates `e1` into the first and `e2` into the second by recursive calls, and then emits `t := t1 + t2`: a postorder traversal in which the caller says where the result goes. Literals and variable references end the recursion with a single emit.',
		group: 'codegen-igen-expression-rules',
		tool: 'igen'
	},
	{
		id: 'codegen-igen-unary-pattern',
		kind: 'fill',
		topic: 'codegen',
		prompt: `The slides give the \`igen\` rules below, and their three-address code also has the form \`id := op id\` for a unary operator.\n\nA rule for unary minus that follows the pattern of the binary rule is: \`igen(-e1, t)\` calls \`t1 = new_temp()\`, then \`igen(e1, t1)\`, then emits one instruction of that form, written with the names \`t\` and \`t1\` of the rule: [[1]].\n\nThe translation of \`-(x + y)\` with this rule starts with \`t = new_temp()\` and \`igen(-(x + y), t)\`. ${NEW_TEMP_ORDER} In all, [[2]] instructions are emitted, and the last one is [[3]].`,
		code: IGEN_RULES,
		blanks: [
			{
				label: 'Instruction the rule emits',
				answer: 't := -t1',
				accept: ['emit(t := -t1)', 't = -t1'],
				match: 'code',
				wide: true
			},
			{ label: 'Number of instructions', answer: '4', match: 'number' },
			{
				label: 'Last instruction',
				answer: 't1 := -t2',
				accept: ['t1 = -t2'],
				match: 'code',
				wide: true
			}
		],
		cite: { deck: '19', slide: [10, 12] },
		explanation:
			'The pattern of the binary rule with one operand: a new temporary, the operand translated into it, then `t := -t1`, which has the form `id := op id`. For `-(x + y)` the starting call takes `t1`, the unary rule takes `t2`, and the rule for `+` takes `t3` and `t4`: `t3 := x`, `t4 := y`, `t2 := t3 + t4`, `t1 := -t2`.',
		group: 'codegen-igen-expression-rules',
		tool: 'igen'
	},
	{
		id: 'codegen-lvalue-single-igen',
		kind: 'open',
		topic: 'codegen',
		prompt:
			'The slides state that a single function `igen` is insufficient for assignments. Using `a[i] := a[i] + 1`, explain why, say what the second compilation function computes, and say how the assignment rule uses the two functions.',
		answer:
			'`igen(e, t)` computes the value of e into t: it treats e as an r-value, a computational value. The `a[i]` on the left of `:=` is an l-value: it denotes a storage location, the place to store to. `igen` on it would load the old value of the element, which says nothing about where to store. The slides therefore add `igen_addr(e, t)`, which computes the memory address denoted by the l-value e into t; for `a[i]` that is the base address plus the index times S, with no load. The assignment rule calls `igen(e2, t_val)` for the right side and `igen_addr(e1, t_addr)` for the left side, and emits the store `*t_addr := t_val`.',
		rubric: [
			'`igen(e, t)` computes a value into t, so on the left `a[i]` it would give the old value of the element, not the place to store to.',
			'`igen_addr(e, t)` computes the memory address denoted by the l-value e into t.',
			'The assignment rule translates the right side with `igen` and the left side with `igen_addr`, and emits `*t_addr := t_val`.'
		],
		cite: { deck: '19', slide: [14, 17] },
		explanation:
			"The slides separate r-values (computational values) from l-values (storage locations) and introduce dual compilation functions: `igen(e, t)` for the value of e and `igen_addr(e, t)` for the memory address an l-value denotes. For `a[i]`, the array read rule of `igen` ends with the load `t := *t4`, which gives the element's current value, while the array write destination rule of `igen_addr` ends with `t := t1 + t3`, the address only. The assignment rule computes `t_val` with `igen`, `t_addr` with `igen_addr`, and emits `*t_addr := t_val`.",
		group: 'codegen-lvalue-rvalue'
	},
	{
		id: 'codegen-array-assignment-code',
		kind: 'select',
		topic: 'codegen',
		prompt:
			'The code below is what the rules of the slides emit for `a[i] := b[j]`: the assignment rule, the array read with `igen`, the array write destination with `igen_addr`, and `igen(x, t) = emit(t := x)` for every variable reference. The whole assignment is translated into `t1`. Select every statement that is true.',
		code: [
			' 1  t4 := b',
			' 2  t5 := j',
			' 3  t6 := t5 * 4',
			' 4  t7 := t4 + t6',
			' 5  t2 := *t7',
			' 6  t8 := a',
			' 7  t9 := i',
			' 8  t10 := t9 * 4',
			' 9  t3 := t8 + t10',
			'10  *t3 := t2',
			'11  t1 := t2'
		].join('\n'),
		options: [
			{
				text: 'Instructions 1 to 5 are emitted during the call of `igen` on the r-value `b[j]`, and instructions 6 to 9 during the call of `igen_addr` on the l-value `a[i]` (the calls each of the two makes included).',
				correct: true,
				why: 'The assignment rule calls `igen(e2, t_val)` and then `igen_addr(e1, t_addr)`; here `t_val` is `t2` and `t_addr` is `t3`.'
			},
			{
				text: 'The element size S is 4.',
				correct: true,
				why: 'Both rules emit `t3 := t2 * S` for the index; the code multiplies by 4.'
			},
			{
				text: '`t2` holds the address of `b[j]`.',
				correct: false,
				why: '`t7` holds that address; `t2` holds the value read from it.'
			},
			{
				text: '`t3` holds the address of `a[i]`.',
				correct: true,
				why: '`igen_addr` ends with the base address plus the scaled index: address only.'
			},
			{
				text: 'Instructions 6 to 9 read the old value of `a[i]` from memory.',
				correct: false,
				why: 'They copy `a` and `i` and compute an address; `igen_addr` emits no instruction of the form `id := *id`.'
			},
			{
				text: 'The index `i` is translated with `igen_addr`, because it stands on the left of `:=`.',
				correct: false,
				why: '`igen_addr(e1[e2], t)` calls `igen(e2, t2)`: the index is an r-value, and instruction 7 copies its value.'
			},
			{
				text: 'Instruction 11 makes the value of the whole assignment the value that was stored.',
				correct: true,
				why: 'The assignment rule ends with `emit(t := t_val)`.'
			},
			{
				text: 'The rule translates the left side of `:=` before the right side.',
				correct: false,
				why: 'It calls `igen(e2, t_val)` first and `igen_addr(e1, t_addr)` second, as the order of the code shows.'
			},
			{
				text: 'Exactly one instruction has the form `id := *id`, and exactly one has the form `*id := id`.',
				correct: true,
				why: 'Instruction 5 reads `b[j]` and instruction 10 writes `a[i]`.'
			}
		],
		cite: { deck: '19', slide: [15, 17] },
		explanation:
			'Assignment: `igen(e2, t_val)`, `igen_addr(e1, t_addr)`, `*t_addr := t_val`, `t := t_val`. The read of `b[j]` computes the effective address in `t7` and loads through it; `igen_addr` for `a[i]` stops at the address in `t3`. Both scale the index by S = 4 and translate the base and the index with `igen`.',
		group: 'codegen-lvalue-rvalue',
		tool: 'igen'
	},
	{
		id: 'codegen-array-effective-address',
		kind: 'fill',
		topic: 'codegen',
		prompt:
			'By the array-read rule of the slides, `igen(e1[e2], t)` first puts the base address in `t1` and the value of the index in `t2`, and then emits `t3 := t2 * S`, `t4 := t1 + t3` and `t := *t4`. The elements of a one-dimensional array are contiguous and each has size S = 8; the base address is 2000 and the index evaluates to 5.\n\nAt run time `t3` holds [[1]], and the last instruction reads memory at address [[2]]. With `igen_addr(e1[e2], t)` on the same array and index, `t` holds [[3]] at the end. With the same base address but S = 4, the element with index 12 is at address [[4]].',
		blanks: [
			{ label: 'Value of t3', answer: '40', match: 'number' },
			{ label: 'Address read by the last instruction', answer: '2040', match: 'number' },
			{ label: 'Value of t after igen_addr', answer: '2040', match: 'number' },
			{ label: 'Address of the element with index 12', answer: '2048', match: 'number' }
		],
		cite: { deck: '19', slide: [16, 17] },
		explanation:
			'`t3` = 5 * 8 = 40, and the effective address is `t4` = 2000 + 40 = 2040; `t := *t4` reads memory there. `igen_addr` ends with `t := t1 + t3` (address only), so its `t` holds 2040. With S = 4 and index 12 the address is 2000 + 12 * 4 = 2048.',
		group: 'codegen-lvalue-rvalue'
	},
	{
		id: 'codegen-if-code-run',
		kind: 'select',
		topic: 'codegen',
		prompt:
			'The rule of the slides for `if e1 then e2 else e3` emits the code below for `if c then x else y`, translated into `t1` (the condition is translated into `t2`, and the two labels are `L1` and `L2`). Select every statement that is true.',
		code: [
			'1    t2 := c',
			'2    if t2 == 0 goto L1',
			'3    t1 := x',
			'4    goto L2',
			'5  L1:',
			'6    t1 := y',
			'7  L2:'
		].join('\n'),
		options: [
			{
				text: 'On a run where `c` holds 0, instructions 3 and 4 are executed.',
				correct: false,
				why: 'Instruction 2 jumps to `L1` when `t2` is 0, past instructions 3 and 4.'
			},
			{
				text: 'On a run where `c` holds 5, the jump of instruction 2 is taken.',
				correct: false,
				why: 'The branch jumps only when `t2` is 0.'
			},
			{
				text: 'On a run where `c` holds 5, `t1` is written twice.',
				correct: false,
				why: 'Instruction 4 jumps over `t1 := y`, so only instruction 3 writes `t1`.'
			},
			{
				text: 'Instruction 4 is executed on every run.',
				correct: false,
				why: 'It is skipped when `c` holds 0.'
			},
			{
				text: 'On every run, exactly one of the two jumps (instructions 2 and 4) is taken.',
				correct: true,
				why: 'With 0 in `c`, instruction 2 jumps and instruction 4 is not reached; otherwise instruction 2 falls through and instruction 4 jumps.'
			},
			{
				text: '`L1` is the label the rule calls `L_end`.',
				correct: false,
				why: '`L1` is the target of the branch on 0 and stands before the else-part: it is `L_false`.'
			},
			{
				text: 'If instruction 4 were left out, a run where `c` holds 0 would end with the value of `x` in `t1`.',
				correct: false,
				why: 'With 0 in `c` the run jumps to `L1` and never reaches instruction 3 or 4; `t1` gets the value of `y`.'
			}
		],
		cite: { deck: '19', slide: 18 },
		explanation:
			'The rule emits the code of e1, `if t1 == 0 goto L_false`, the code of e2, `goto L_end`, `L_false:`, the code of e3, `L_end:`. A condition of 0 takes the branch to the else-part and falls out at `L_end`; any other value runs the then-part and takes `goto L_end`. Either way one jump is taken and `t` is written once.',
		group: 'codegen-if-rule',
		tool: 'igen'
	},
	{
		id: 'codegen-if-nested-labels',
		kind: 'fill',
		topic: 'codegen',
		prompt:
			'The slides give the rule below for a conditional. With `igen(c, t) = emit(t := c)` for an integer literal and `igen(x, t) = emit(t := x)` for a variable reference, it translates `if x then (if y then 1 else 2) else 3`; the translation starts with `t = new_temp()` and `igen` of the whole expression into that `t`. `new_temp()` returns `t1`, `t2`, … and `new_label()` returns `L1`, `L2`, … in the order of their calls; inside a rule, `t1`, `L_false` and `L_end` stand for whatever its own calls returned.\n\nThe emitted code contains [[1]] different labels. For the inner conditional, `L_false` is the label [[2]]. The instruction emitted right after the `L_end:` line of the inner conditional is [[3]], and the last line emitted is [[4]] (both as they stand in the emitted code, with numbered labels). On a run where `x` holds 0, [[5]] jumps are taken; on a run where `x` holds 6 and `y` holds 0, [[6]] jumps are taken (a conditional branch counts only when it jumps).',
		code: IF_RULE,
		blanks: [
			{ label: 'Number of labels', answer: '4', match: 'number' },
			{ label: 'L_false of the inner conditional', answer: 'L3', accept: ['L3:'] },
			{ label: 'Instruction after the inner L_end:', answer: 'goto L2', wide: true },
			{ label: 'Last line emitted', answer: 'L2:', accept: ['L2'] },
			{ label: 'Jumps taken when x holds 0', answer: '1', match: 'number' },
			{ label: 'Jumps taken when x holds 6 and y holds 0', answer: '2', match: 'number' }
		],
		cite: { deck: '19', slide: 18 },
		explanation:
			'The outer call takes `t2`, `L1` as `L_false` and `L2` as `L_end`; the inner call takes `t3`, `L3` and `L4`, and writes into the same `t1`. The code is `t2 := x`, `if t2 == 0 goto L1`, `t3 := y`, `if t3 == 0 goto L3`, `t1 := 1`, `goto L4`, `L3:`, `t1 := 2`, `L4:`, `goto L2`, `L1:`, `t1 := 3`, `L2:`. With 0 in `x` only the branch to `L1` jumps; with 6 in `x` and 0 in `y` the branch to `L3` and `goto L2` jump.',
		group: 'codegen-if-rule',
		tool: 'igen'
	},
	{
		id: 'codegen-loop-branch-counts',
		kind: 'fill',
		topic: 'codegen',
		prompt:
			'A loop `while e1 do e2` is translated in the two ways the slides give; the code each form emits is shown below. On one run, the body e2 is executed exactly 5 times and the loop then ends. Count how often each instruction is **executed**; a conditional branch counts every time it is reached, whether or not it jumps.\n\nNaive top-test: `if t1 == 0 goto L_exit` is executed [[1]] times and `goto L_test` [[2]] times. Loop inversion: `if t1 != 0 goto L_body` is executed [[3]] times and `goto L_test` [[4]] times.',
		code: [
			'Naive top-test                  Loop inversion (bottom-test)',
			'',
			'L_test:                           goto L_test',
			'  (code of e1 into t1)          L_body:',
			'  if t1 == 0 goto L_exit          (code of e2 into t2)',
			'  (code of e2 into t2)          L_test:',
			'  goto L_test                     (code of e1 into t1)',
			'L_exit:                           if t1 != 0 goto L_body',
			'  t := 0                          t := 0'
		].join('\n'),
		blanks: [
			{ label: 'Top-test: conditional branch', answer: '6', match: 'number' },
			{ label: 'Top-test: goto L_test', answer: '5', match: 'number' },
			{ label: 'Loop inversion: conditional branch', answer: '6', match: 'number' },
			{ label: 'Loop inversion: goto L_test', answer: '1', match: 'number' }
		],
		cite: { deck: '19', slide: [19, 20] },
		explanation:
			'The test is evaluated six times in both forms: five times with a value other than 0 and once with 0. In the top-test form every execution of the body is followed by `goto L_test` (5 times): two branches per iteration. In the inverted form `goto L_test` runs once, before the first test, and each iteration executes only the conditional branch.',
		group: 'codegen-loop-forms',
		tool: 'igen'
	},
	{
		id: 'codegen-loop-forms-both',
		kind: 'select',
		topic: 'codegen',
		prompt:
			'The slides translate `while e1 do e2` in two ways: the naive top-test form and the loop inversion (bottom-test) form. Select every statement that is true of **both** forms as the slides give them.',
		options: [
			{
				text: 'The last instruction emitted is `t := 0`.',
				correct: true,
				why: 'Both rules end with `emit(t := 0)`; 0 represents void.'
			},
			{
				text: 'The first thing emitted is a label.',
				correct: false,
				why: 'The top-test form starts with `L_test:`, but the inverted form starts with `goto L_test`.'
			},
			{
				text: 'The conditional branch jumps when the test evaluates to 0.',
				correct: false,
				why: 'That is `if t1 == 0 goto L_exit` of the top-test form; the inverted form has `if t1 != 0 goto L_body`.'
			},
			{
				text: 'The code of the test `e1` is emitted before the code of the body `e2`.',
				correct: false,
				why: 'The inverted form emits the body first, at `L_body`, and the test after it, at `L_test`.'
			},
			{
				text: 'The unconditional `goto L_test` is executed once for every execution of the body.',
				correct: false,
				why: 'Only in the top-test form; the `goto L_test` of the inverted form is executed once, before the first test.'
			},
			{
				text: 'When the test evaluates to 0 the first time it is evaluated, the body is not executed at all.',
				correct: true,
				why: 'The top-test form tests first, and the inverted form starts with `goto L_test`, so it tests first too.'
			}
		],
		cite: { deck: '19', slide: [19, 20] },
		explanation:
			'Top-test: `L_test:`, the test, `if t1 == 0 goto L_exit`, the body, `goto L_test`, `L_exit:`, `t := 0`. Loop inversion: `goto L_test`, `L_body:`, the body, `L_test:`, the test, `if t1 != 0 goto L_body`, `t := 0`. Both test before the first execution of the body and both leave 0 in t; they differ in the order of the code, the sense of the branch and the branches per iteration.',
		group: 'codegen-loop-forms',
		tool: 'igen'
	},
	{
		id: 'codegen-loop-inversion-why',
		kind: 'open',
		topic: 'codegen',
		prompt:
			'The slides label the naive top-test translation of `while e1 do e2` "two branches per iteration" and the loop inversion (bottom-test) translation "one branch". Explain, from the code the two rules emit, which instructions these branches are, and how the inverted form still evaluates the test before the body is executed for the first time.',
		answer:
			'The top-test form emits `L_test:`, the code of the test, `if t1 == 0 goto L_exit`, the code of the body, `goto L_test` and `L_exit:`. Every iteration executes the conditional branch after the test and the unconditional `goto L_test` after the body: two branches. The inverted form emits the body first, at `L_body`, and the test after it, at `L_test`, followed by `if t1 != 0 goto L_body`: an iteration ends with this one conditional branch, which jumps straight back to the body. Because the body now stands before the test, the rule emits `goto L_test` in front of `L_body`; it is executed once, on entry, so the test is still evaluated before the first execution of the body.',
		rubric: [
			'Top-test: every iteration executes `if t1 == 0 goto L_exit` after the test and `goto L_test` after the body.',
			'Loop inversion: the code of the test stands after the code of the body.',
			'Loop inversion: the only branch an iteration executes is `if t1 != 0 goto L_body`, which jumps back to the body.',
			'The inverted form starts with `goto L_test`, executed once, so the test is evaluated before the first execution of the body.'
		],
		cite: { deck: '19', slide: [19, 20] },
		explanation:
			'Top-test: `L_test:`, the test, `if t1 == 0 goto L_exit`, the body, `goto L_test`, `L_exit:`; an iteration passes the conditional branch and the `goto`. Loop inversion: `goto L_test`, `L_body:`, the body, `L_test:`, the test, `if t1 != 0 goto L_body`; an iteration passes only the conditional branch, and the `goto L_test` at the start runs once.',
		group: 'codegen-loop-forms',
		tool: 'igen'
	},
	{
		id: 'codegen-call-translation',
		kind: 'select',
		topic: 'codegen',
		prompt:
			'By the function-call rule of the slides, the call `g(a, b + 1, d)` is translated into `t1`. Every variable reference and every integer literal is copied into a temporary by its own rule, and `b + 1` is translated by the binary rule. Select every statement that is true.',
		options: [
			{
				text: 'The code of all three arguments is emitted before the first `param`.',
				correct: true,
				why: 'The rule calls `igen(e1, t1)` … `igen(en, tn)` first and emits the `param` instructions after them.'
			},
			{
				text: 'The three `param` instructions are consecutive and stand in the order of the arguments.',
				correct: true,
				why: 'The rule emits `param t1` … `param tn` one after the other.'
			},
			{
				text: 'The last instruction is `t1 := call g, 3`.',
				correct: true,
				why: 'The rule ends with `emit(t := call f, n)`, where n is the number of arguments.'
			},
			{
				text: 'Nine instructions are emitted in all.',
				correct: true,
				why: 'One for `a`, three for `b + 1`, one for `d`, three `param` instructions and the call.'
			},
			{
				text: 'Each `param` instruction names a temporary, not an argument expression such as `b + 1`.',
				correct: true,
				why: 'The rule emits `param t1` … `param tn` with the temporaries the arguments were translated into; `b + 1` is computed into its temporary beforehand.'
			}
		],
		cite: { deck: '19', slide: 21 },
		explanation:
			'The rule takes a new temporary per argument, translates the arguments in order, then emits `param t1` … `param tn` and `t := call f, n`. Here: `t2 := a`, `t5 := b`, `t6 := 1`, `t3 := t5 + t6`, `t4 := d`, `param t2`, `param t3`, `param t4`, `t1 := call g, 3`.',
		tool: 'igen'
	},
	{
		id: 'codegen-profligate-registers',
		kind: 'choice',
		topic: 'codegen',
		prompt:
			'The `igen` rules of the slides take a new temporary for almost every subexpression. Which statement is the observation the slides make about this?',
		options: [
			{
				text: 'It is a profligate use of registers, but that does not matter with an intermediate language; the optimization stages are relied on to improve the code.',
				correct: true,
				why: 'These are the three points of the observation that closes the rules.'
			},
			{
				text: 'It is a profligate use of registers, so `igen` has to reuse a temporary as soon as its value has been read.',
				correct: false,
				why: 'The slides leave the rules as they are and rely on the optimization stages.'
			},
			{
				text: 'It does no harm, because a temporary of the intermediate language is always kept in memory and never in a register.',
				correct: false,
				why: 'The ids of the intermediate language are register names; deciding which values reside in registers versus memory is register allocation, in the back end.'
			},
			{
				text: 'It limits `igen` to expressions that need no more temporaries than the target machine has registers.',
				correct: false,
				why: 'Intermediate code generation assumes an infinite pool of virtual registers.'
			}
		],
		cite: { deck: '19', slide: 22 },
		explanation:
			'The slides observe that the examples show profligate use of registers, that this does not matter with an intermediate language, and that the optimization stages are relied on to improve the code. The intermediate language has an unlimited number of registers, which the back end later maps to physical ones.'
	}
];
