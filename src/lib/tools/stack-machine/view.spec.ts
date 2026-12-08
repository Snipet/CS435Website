import { describe, expect, it } from 'vitest';
import { compileExpression, parseExpression, type Compiled } from '$lib/theory/stack-machine';
import {
	comparisonRows,
	describeStep,
	exprTree,
	formatValue,
	invariantCount,
	rowParts,
	rowsText,
	rspText,
	schemeLines,
	stackCell,
	treeMarks
} from './view';

const compile = (text: string): Compiled => compileExpression(parseExpression(text).expr!);
const slide52 = compile('3 + (7 + 5)');

describe('values and registers', () => {
	it('writes integers in full up to a length, then their ends', () => {
		expect(formatValue(-15n)).toBe('-15');
		expect(formatValue(10n ** 23n)).toBe('100000000000000000000000');
		expect(formatValue(10n ** 30n + 7n)).toBe('10000000…00000007 (31 digits)');
		expect(formatValue(-(10n ** 30n))).toBe('-10000000…00000000 (31 digits)');
		expect(stackCell([7n, 3n])).toBe('7, 3, <init>');
	});

	it('writes %rsp from S, its value before the code', () => {
		expect([0, 1, 2].map(rspText)).toEqual(['S', 'S - 8', 'S - 16']);
	});

	it('numbers rows from 1', () => {
		expect(rowsText(2, 3)).toBe('row 3');
		expect(rowsText(2, 7)).toBe('rows 3–7');
	});
});

describe('the tree', () => {
	it('is the expression’s tree, with node ids by path', () => {
		const { tree, ids } = exprTree(slide52.expr);
		expect(tree.symbol).toBe('+');
		expect(tree.children.map((c) => c.symbol)).toEqual(['3', '+']);
		expect(tree.children[1].children.map((c) => c.symbol)).toEqual(['7', '5']);
		expect([...ids]).toEqual([
			['', 0],
			['0', 1],
			['1', 2],
			['1.0', 3],
			['1.1', 4]
		]);
	});

	it('marks the selected node and its operands’ subtrees', () => {
		expect(treeMarks(slide52, 0)).toEqual(['focus', 'e1', 'e2', 'e2', 'e2']);
		expect(treeMarks(slide52, 2)).toEqual(['outside', 'outside', 'focus', 'e1', 'e2']);
		expect(treeMarks(slide52, 4)).toEqual(['outside', 'outside', 'outside', 'outside', 'focus']);
	});
});

describe('the code of a subexpression', () => {
	it('marks the lines of e₁, e₂ and the subexpression’s own', () => {
		const parts = rowParts(slide52.runs.accumulator, slide52, 2);
		expect(parts.map((p) => (p ? p.kind : null))).toEqual([
			null,
			null,
			'e1',
			'own',
			'e2',
			'own',
			'own',
			null,
			null
		]);
		expect(parts[5]).toEqual({ kind: 'own', first: true, last: false });
		expect(parts[6]).toEqual({ kind: 'own', first: false, last: true });
	});

	it('lists the parts as the scheme of slide 50 does', () => {
		expect(schemeLines(slide52.runs.accumulator, slide52, 0)).toEqual([
			{ kind: 'e1', label: 'e₁ = 3', text: 'evaluate e₁', start: 0, end: 1, node: 1 },
			{
				kind: 'own',
				label: 'push acc',
				text: 'push the accumulator onto the stack',
				start: 1,
				end: 2,
				node: 0
			},
			{
				kind: 'e2',
				label: 'e₂ = 7 + 5',
				text: 'evaluate e₂ (leaving its result in the accumulator)',
				start: 2,
				end: 7,
				node: 2
			},
			{
				kind: 'own',
				label: 'acc ← acc + tos; pop',
				text: 'apply op, popping the saved value from the stack',
				start: 7,
				end: 9,
				node: 0
			}
		]);
		expect(schemeLines(slide52.runs.stack, slide52, 0).map((l) => l.label)).toEqual([
			'e₁ = 3',
			'e₂ = 7 + 5',
			'add'
		]);
		const sub = compile('3 - (7 - 5)');
		expect(schemeLines(sub.runs.x86, sub, 0).map((l) => l.label)).toEqual([
			'e₁ = 3',
			'pushq %rax',
			'e₂ = 7 - 5',
			'negq %rax; addq (%rsp), %rax; addq $8, %rsp'
		]);
		expect(schemeLines(slide52.runs.accumulator, slide52, 3)).toEqual([
			{
				kind: 'own',
				label: 'acc ← 7',
				text: 'put the integer in the accumulator',
				start: 2,
				end: 3,
				node: 3
			}
		]);
	});
});

describe('describeStep', () => {
	const steps = (c: Compiled, machine: keyof Compiled['runs']) =>
		Array.from({ length: c.runs[machine].trace.rows.length + 1 }, (_, k) =>
			describeStep(c.runs[machine], c, k)
		);

	it('tells what each accumulator instruction does, and where a subexpression’s code ends', () => {
		expect(steps(slide52, 'accumulator')).toEqual([
			'Start: the accumulator holds no value yet; the stack is <init>.',
			'acc ← 3: the accumulator is 3.',
			'push acc: the accumulator, 3, is pushed onto the stack.',
			'acc ← 7: the accumulator is 7.',
			'push acc: the accumulator, 7, is pushed onto the stack.',
			'acc ← 5: the accumulator is 5.',
			'acc ← acc + tos: 5 + 7 = 12 in the accumulator; the stack is unchanged.',
			'pop: 7 is popped; the stack is 3, <init>. That ends the code of 7 + 5: the accumulator holds its value, 12, and the stack is 3, <init>, as before it.',
			'acc ← acc + tos: 12 + 3 = 15 in the accumulator; the stack is unchanged.',
			'pop: 3 is popped; the stack is <init>. That ends the code of 3 + (7 + 5): the accumulator holds its value, 15, and the stack is <init>, as before it.'
		]);
	});

	it('writes subtraction as tos - acc', () => {
		const c = compile('7 - 5');
		expect(describeStep(c.runs.accumulator, c, 4)).toBe(
			'acc ← tos - acc: 7 - 5 = 2 in the accumulator; the stack is unchanged.'
		);
		expect(describeStep(c.runs.stack, c, 3)).toBe(
			'sub pops 5 and 7 and puts 7 - 5 = 2 back on the stack. That ends the code of 7 - 5: its value, 2, is on top of the stack, over the stack as it was before.'
		);
	});

	it('tells what each stack machine instruction does', () => {
		const c = compile('7 + 5');
		expect(steps(c, 'stack')).toEqual([
			'Start: nothing is pushed yet; the stack is <init>.',
			'push 7 places 7 on top of the stack.',
			'push 5 places 5 on top of the stack.',
			'add pops 5 and 7, adds them and puts the result, 12, back on the stack. That ends the code of 7 + 5: its value, 12, is on top of the stack, over the stack as it was before.'
		]);
	});

	it('tells what each x86-64 instruction does', () => {
		const c = compile('3 - 2 * 5');
		expect(steps(c, 'x86')).toEqual([
			'Start: %rax holds no value yet and %rsp is S; the stack is <init>.',
			'movq $3, %rax: %rax is 3.',
			'pushq %rax: %rsp goes down 8 bytes, to S - 8, and %rax, 3, is stored at (%rsp).',
			'movq $2, %rax: %rax is 2.',
			'pushq %rax: %rsp goes down 8 bytes, to S - 16, and %rax, 2, is stored at (%rsp).',
			'movq $5, %rax: %rax is 5.',
			'imulq (%rsp), %rax: %rax * (%rsp) = 5 * 2 = 10.',
			'addq $8, %rsp: %rsp goes up 8 bytes, to S - 8, and 2 is no longer on the stack. That ends the code of 2 * 5: %rax holds its value, 10, and the stack is 3, <init>, as before it.',
			'negq %rax: %rax is -10; with the addq after it, %rax becomes tos - acc.',
			'addq (%rsp), %rax: %rax + (%rsp) = -10 + 3 = -7.',
			'addq $8, %rsp: %rsp goes up 8 bytes, to S, and 3 is no longer on the stack. That ends the code of 3 - 2 * 5: %rax holds its value, -7, and the stack is <init>, as before it.'
		]);
	});
});

describe('comparisonRows', () => {
	it('measures both machines on the expression', () => {
		expect(comparisonRows(slide52)).toEqual([
			{ label: 'Instructions', stack: '5', accumulator: '9' },
			{
				label: 'Memory operations',
				stack: '9 (4 reads, 5 writes)',
				accumulator: '4 (2 reads, 2 writes)'
			},
			{ label: 'Pushes, pops', stack: '5, 4', accumulator: '2, 2' },
			{ label: 'Most values above <init>', stack: '3', accumulator: '2' }
		]);
		const one = comparisonRows(compile('7'));
		expect(one[1]).toEqual({
			label: 'Memory operations',
			stack: '1 (0 reads, 1 write)',
			accumulator: '0 (0 reads, 0 writes)'
		});
	});

	it('counts the subexpressions whose invariants hold', () => {
		expect(invariantCount(slide52.runs.accumulator)).toEqual({ hold: 5, total: 5 });
	});
});
