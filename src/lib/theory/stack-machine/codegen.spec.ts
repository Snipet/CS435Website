import { describe, expect, it } from 'vitest';
import {
	accText,
	accumulatorCode,
	codeParts,
	generateAll,
	stackCode,
	stackText,
	x86Code,
	x86Of,
	x86Text,
	type Code
} from './codegen';
import { nodesOf, parseExpression, type Expr } from './expr';

const parse = (text: string): Expr => parseExpression(text).expr!;
const texts = (code: Code) => code.lines.map((l) => l.text);

describe('stackCode', () => {
	it('is the program of Run-time Environments, slide 44, for 7 + 5', () => {
		expect(texts(stackCode(parse('7 + 5')))).toEqual(['push 7', 'push 5', 'add']);
	});

	it('puts the operator after both operands’ code', () => {
		expect(texts(stackCode(parse('3 + (7 + 5)')))).toEqual([
			'push 3',
			'push 7',
			'push 5',
			'add',
			'add'
		]);
		expect(texts(stackCode(parse('(10 - 4) * -3')))).toEqual([
			'push 10',
			'push 4',
			'sub',
			'push -3',
			'mul'
		]);
	});

	it('tags each instruction with its subexpression and gives each its lines', () => {
		const code = stackCode(parse('3 + (7 + 5)'));
		expect(code.lines.map((l) => [l.node, l.role])).toEqual([
			[1, 'value'],
			[3, 'value'],
			[4, 'value'],
			[2, 'apply'],
			[0, 'apply']
		]);
		expect(code.ranges).toEqual([
			{ start: 0, end: 5 },
			{ start: 0, end: 1 },
			{ start: 1, end: 4 },
			{ start: 1, end: 2 },
			{ start: 2, end: 3 }
		]);
	});
});

describe('accumulatorCode', () => {
	it('is the code of slide 51 for 7 + 5', () => {
		expect(texts(accumulatorCode(parse('7 + 5')))).toEqual([
			'acc ← 7',
			'push acc',
			'acc ← 5',
			'acc ← acc + tos',
			'pop'
		]);
	});

	it('is the code of slide 52 for 3 + (7 + 5)', () => {
		expect(texts(accumulatorCode(parse('3 + (7 + 5)')))).toEqual([
			'acc ← 3',
			'push acc',
			'acc ← 7',
			'push acc',
			'acc ← 5',
			'acc ← acc + tos',
			'pop',
			'acc ← acc + tos',
			'pop'
		]);
	});

	it('follows slide 50: e₁, push acc, e₂, op, pop', () => {
		const code = accumulatorCode(parse('3 + (7 + 5)'));
		expect(code.lines.map((l) => [l.node, l.role])).toEqual([
			[1, 'value'],
			[0, 'push'],
			[3, 'value'],
			[2, 'push'],
			[4, 'value'],
			[2, 'apply'],
			[2, 'pop'],
			[0, 'apply'],
			[0, 'pop']
		]);
		expect(code.ranges).toEqual([
			{ start: 0, end: 9 },
			{ start: 0, end: 1 },
			{ start: 2, end: 7 },
			{ start: 2, end: 3 },
			{ start: 4, end: 5 }
		]);
	});

	it('subtracts in the order e₁ - e₂: tos is e₁', () => {
		expect(texts(accumulatorCode(parse('9 - 2 * 3')))).toEqual([
			'acc ← 9',
			'push acc',
			'acc ← 2',
			'push acc',
			'acc ← 3',
			'acc ← acc * tos',
			'pop',
			'acc ← tos - acc',
			'pop'
		]);
	});

	it('has 1 + 4n instructions for n operators (the stack machine 1 + 2n)', () => {
		for (const text of ['1', '1 + 2', '(1 - 2) * (3 + 4 * 5)']) {
			const e = parse(text);
			const ops = nodesOf(e).filter((n) => n.kind === 'binary').length;
			expect(accumulatorCode(e).lines.length).toBe(1 + 4 * ops);
			expect(stackCode(e).lines.length).toBe(1 + 2 * ops);
		}
	});
});

describe('x86Code', () => {
	it('writes the accumulator code of slide 52 in x86-64 (AT&T syntax)', () => {
		const code = x86Code(accumulatorCode(parse('3 + (7 + 5)')));
		expect(texts(code)).toEqual([
			'movq $3, %rax',
			'pushq %rax',
			'movq $7, %rax',
			'pushq %rax',
			'movq $5, %rax',
			'addq (%rsp), %rax',
			'addq $8, %rsp',
			'addq (%rsp), %rax',
			'addq $8, %rsp'
		]);
		expect(code.lines.map((l) => l.source)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
		expect(code.ranges).toEqual(accumulatorCode(parse('3 + (7 + 5)')).ranges);
	});

	it('writes acc ← tos - acc as negq, then addq (%rsp)', () => {
		const acc = accumulatorCode(parse('3 - (7 - 5) * 2'));
		const code = x86Code(acc);
		expect(texts(code)).toEqual([
			'movq $3, %rax',
			'pushq %rax',
			'movq $7, %rax',
			'pushq %rax',
			'movq $5, %rax',
			'negq %rax',
			'addq (%rsp), %rax',
			'addq $8, %rsp',
			'pushq %rax',
			'movq $2, %rax',
			'imulq (%rsp), %rax',
			'addq $8, %rsp',
			'negq %rax',
			'addq (%rsp), %rax',
			'addq $8, %rsp'
		]);
		expect(code.lines.map((l) => l.source)).toEqual([
			0, 1, 2, 3, 4, 5, 5, 6, 7, 8, 9, 10, 11, 11, 12
		]);
		// Each subexpression keeps its code: the lines of its accumulator instructions.
		for (const [id, r] of acc.ranges.entries()) {
			const lines = code.lines.slice(code.ranges[id].start, code.ranges[id].end);
			expect(lines[0].source).toBe(r.start);
			expect(lines[lines.length - 1].source).toBe(r.end - 1);
		}
	});

	it('loads integers outside 32 bits with movabsq', () => {
		expect(x86Text({ kind: 'mov', value: 2147483647n })).toBe('movq $2147483647, %rax');
		expect(x86Text({ kind: 'mov', value: -2147483648n })).toBe('movq $-2147483648, %rax');
		expect(x86Text({ kind: 'mov', value: 2147483648n })).toBe('movabsq $2147483648, %rax');
		expect(x86Text({ kind: 'mov', value: -2147483649n })).toBe('movabsq $-2147483649, %rax');
	});

	it('has one or two instructions for each accumulator instruction', () => {
		expect(x86Of({ kind: 'apply', op: '+' })).toEqual([{ kind: 'add' }]);
		expect(x86Of({ kind: 'apply', op: '*' })).toEqual([{ kind: 'imul' }]);
		expect(x86Of({ kind: 'apply', op: '-' })).toEqual([{ kind: 'neg' }, { kind: 'add' }]);
		expect(x86Of({ kind: 'pop' }).map(x86Text)).toEqual(['addq $8, %rsp']);
		expect(x86Of({ kind: 'push' }).map(x86Text)).toEqual(['pushq %rax']);
	});
});

describe('instruction texts', () => {
	it('writes the instructions as the slides do', () => {
		expect(stackText({ kind: 'push', value: 7n })).toBe('push 7');
		expect(stackText({ kind: 'op', op: '+' })).toBe('add');
		expect(accText({ kind: 'load', value: -4n })).toBe('acc ← -4');
		expect(accText({ kind: 'push' })).toBe('push acc');
		expect(accText({ kind: 'apply', op: '+' })).toBe('acc ← acc + tos');
		expect(accText({ kind: 'pop' })).toBe('pop');
	});
});

describe('codeParts', () => {
	it('splits a subexpression’s code as slide 50 does', () => {
		const e = parse('3 + (7 + 5)');
		const { stack, accumulator, x86 } = generateAll(e);
		expect(codeParts(accumulator, e, 0)).toEqual([
			{ kind: 'e1', start: 0, end: 1, node: 1 },
			{ kind: 'own', start: 1, end: 2, node: 0 },
			{ kind: 'e2', start: 2, end: 7, node: 2 },
			{ kind: 'own', start: 7, end: 9, node: 0 }
		]);
		expect(codeParts(accumulator, e, 2)).toEqual([
			{ kind: 'e1', start: 2, end: 3, node: 3 },
			{ kind: 'own', start: 3, end: 4, node: 2 },
			{ kind: 'e2', start: 4, end: 5, node: 4 },
			{ kind: 'own', start: 5, end: 7, node: 2 }
		]);
		expect(codeParts(stack, e, 0)).toEqual([
			{ kind: 'e1', start: 0, end: 1, node: 1 },
			{ kind: 'e2', start: 1, end: 4, node: 2 },
			{ kind: 'own', start: 4, end: 5, node: 0 }
		]);
		expect(codeParts(x86, e, 3)).toEqual([{ kind: 'own', start: 2, end: 3, node: 3 }]);
		expect(codeParts(x86, e, 99)).toEqual([]);
	});
});
