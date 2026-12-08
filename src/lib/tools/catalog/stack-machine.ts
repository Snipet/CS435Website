import type { ToolMeta } from '../types';

export const tool: ToolMeta = {
	slug: 'stack-machine',
	title: 'Stack Machines',
	summary:
		'Compile an arithmetic expression for a stack machine, for a stack machine with an accumulator, or for x86-64, and run the code step by step: the accumulator and the stack after each instruction, the code of each subexpression, and the invariants it keeps.',
	stage: 'codegen',
	order: 10,
	cites: [{ deck: '18', slide: [42, 53] }],
	keywords: [
		'stack machine',
		'accumulator',
		'one-register stack machine',
		'push',
		'pop',
		'add',
		'acc ← acc + tos',
		'top of stack',
		'tos',
		'<init>',
		'invariants',
		'code generation',
		'memory operations',
		'stack depth',
		'x86-64',
		'AT&T syntax',
		'%rax',
		'pushq'
	]
};
