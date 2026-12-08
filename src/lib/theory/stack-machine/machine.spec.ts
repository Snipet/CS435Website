import { describe, expect, it } from 'vitest';
import { accumulatorCode, generateAll, stackCode, x86Code } from './codegen';
import { INT_MAX, INT_MIN, parseExpression, type Expr } from './expr';
import {
	INIT,
	formatStack,
	run,
	runAccumulator,
	runStack,
	runX86,
	stateAt,
	wrap64,
	type Trace
} from './machine';

const parse = (text: string): Expr => parseExpression(text).expr!;

/** The table of slide 52: Code | Acc | Stack. */
const table = (code: { lines: { text: string }[] }, trace: Trace) =>
	trace.rows.map((r) => [
		code.lines[r.line].text,
		r.acc === null ? '' : String(r.acc),
		formatStack(r.stack)
	]);

describe('formatStack', () => {
	it('writes the stack top first, <init> at the bottom', () => {
		expect(INIT).toBe('<init>');
		expect(formatStack([])).toBe('<init>');
		expect(formatStack([7n, 3n])).toBe('7, 3, <init>');
		expect(formatStack([-2n], (v) => `[${v}]`)).toBe('[-2], <init>');
	});
});

describe('the stack machine', () => {
	it('runs the program of slides 43–44: push 7, push 5, add', () => {
		const code = stackCode(parse('7 + 5'));
		const trace = runStack(code.lines.map((l) => l.instr));
		expect(table(code, trace)).toEqual([
			['push 7', '', '7, <init>'],
			['push 5', '', '5, 7, <init>'],
			['add', '', '12, <init>']
		]);
		expect(trace.fault).toBeNull();
		// add: two reads and one write to the stack (slide 48).
		expect(trace.rows.map((r) => [r.reads, r.writes, r.pushes, r.pops])).toEqual([
			[0, 1, 1, 0],
			[0, 1, 1, 0],
			[2, 1, 1, 2]
		]);
		expect(trace.totals).toEqual({
			instructions: 3,
			reads: 2,
			writes: 3,
			pushes: 3,
			pops: 2,
			maxDepth: 2
		});
	});

	it('subtracts the top from the element under it', () => {
		const trace = runStack(stackCode(parse('7 - 5')).lines.map((l) => l.instr));
		expect(formatStack(trace.rows[2].stack)).toBe('2, <init>');
	});

	it('stops at an instruction without its operands', () => {
		const trace = runStack([
			{ kind: 'push', value: 1n },
			{ kind: 'op', op: '+' }
		]);
		expect(trace.rows.length).toBe(1);
		expect(trace.fault).toEqual({
			line: 1,
			message: 'add pops two elements, and the stack has one above <init>.'
		});
		expect(runStack([{ kind: 'op', op: '*' }]).fault?.message).toBe(
			'mul pops two elements, and the stack has none above <init>.'
		);
	});
});

describe('the stack machine with an accumulator', () => {
	it('runs 7 + 5 as on slide 51', () => {
		const code = accumulatorCode(parse('7 + 5'));
		expect(table(code, run(code))).toEqual([
			['acc ← 7', '7', '<init>'],
			['push acc', '7', '7, <init>'],
			['acc ← 5', '5', '7, <init>'],
			['acc ← acc + tos', '12', '7, <init>'],
			['pop', '12', '<init>']
		]);
	});

	it('reproduces the table of slide 52 for 3 + (7 + 5)', () => {
		const code = accumulatorCode(parse('3 + (7 + 5)'));
		const trace = run(code);
		expect(table(code, trace)).toEqual([
			['acc ← 3', '3', '<init>'],
			['push acc', '3', '3, <init>'],
			['acc ← 7', '7', '3, <init>'],
			['push acc', '7', '7, 3, <init>'],
			['acc ← 5', '5', '7, 3, <init>'],
			['acc ← acc + tos', '12', '7, 3, <init>'],
			['pop', '12', '3, <init>'],
			['acc ← acc + tos', '15', '3, <init>'],
			['pop', '15', '<init>']
		]);
		// acc ← acc + tos: only one memory operation (slide 49).
		expect(trace.rows.filter((r) => r.reads + r.writes > 0).map((r) => r.line)).toEqual([
			1, 3, 5, 7
		]);
		expect(trace.totals).toEqual({
			instructions: 9,
			reads: 2,
			writes: 2,
			pushes: 2,
			pops: 2,
			maxDepth: 2
		});
		expect(trace.initial).toEqual({ acc: null, stack: [] });
	});

	it('computes tos - acc for a subtraction', () => {
		const code = accumulatorCode(parse('3 - (7 - 5)'));
		expect(run(code).rows.map((r) => r.acc)).toEqual([3n, 3n, 7n, 7n, 5n, 2n, 2n, 1n, 1n]);
	});

	it('stops at an instruction it cannot execute', () => {
		expect(runAccumulator([{ kind: 'push' }]).fault).toEqual({
			line: 0,
			message: 'push acc: the accumulator holds no value yet.'
		});
		expect(
			runAccumulator([
				{ kind: 'load', value: 1n },
				{ kind: 'apply', op: '+' }
			]).fault?.message
		).toBe('There is no value above <init> to use as tos.');
		expect(runAccumulator([{ kind: 'pop' }]).fault?.message).toBe(
			'pop: there is no value above <init>.'
		);
		expect(runAccumulator([{ kind: 'apply', op: '-' }]).fault?.line).toBe(0);
	});
});

describe('x86-64', () => {
	it('runs like the accumulator code, %rax as the accumulator', () => {
		const e = parse('3 - (7 - 5) * 2');
		const acc = accumulatorCode(e);
		const x86 = x86Code(acc);
		const a = run(acc);
		const x = run(x86);
		expect(x.fault).toBeNull();
		// After each accumulator instruction, the x86-64 code is in the same state.
		x.rows.forEach((row, i) => {
			const next = x86.lines[i + 1];
			if (next && next.source === x86.lines[i].source) return;
			const k = x86.lines[i].source!;
			expect({ acc: row.acc, stack: row.stack }).toEqual({
				acc: a.rows[k].acc,
				stack: a.rows[k].stack
			});
		});
		expect(x.rows[x.rows.length - 1].acc).toBe(-1n);
		expect(x.totals).toMatchObject({ reads: 3, writes: 3, pushes: 3, pops: 3, maxDepth: 2 });
	});

	it('wraps around at 64 bits', () => {
		expect(wrap64(INT_MAX + 1n)).toBe(INT_MIN);
		const code = generateAll(parse(`${INT_MAX} + 1`));
		expect(run(code.x86).rows.at(-1)!.acc).toBe(INT_MIN);
		expect(run(code.accumulator).rows.at(-1)!.acc).toBe(INT_MAX + 1n);
		expect(run(generateAll(parse(`0 - ${INT_MIN}`)).x86).rows.at(-1)!.acc).toBe(INT_MIN);
	});

	it('stops at an instruction it cannot execute', () => {
		expect(runX86([{ kind: 'push' }]).fault?.message).toBe('pushq %rax: %rax holds no value yet.');
		expect(runX86([{ kind: 'neg' }]).fault?.message).toBe('negq %rax: %rax holds no value yet.');
		expect(runX86([{ kind: 'mov', value: 1n }, { kind: 'imul' }]).fault?.message).toBe(
			'There is no value above <init> at (%rsp).'
		);
		expect(runX86([{ kind: 'pop' }]).fault?.message).toBe(
			'addq $8, %rsp: there is no value above <init>.'
		);
		expect(runX86([{ kind: 'add' }]).fault?.message).toBe('%rax holds no value yet.');
	});
});

describe('stateAt', () => {
	it('gives the machine after so many instructions', () => {
		const trace = run(accumulatorCode(parse('3 + (7 + 5)')));
		expect(stateAt(trace, 0)).toEqual({ acc: null, stack: [] });
		expect(stateAt(trace, 4)).toMatchObject({ acc: 7n, stack: [7n, 3n] });
		expect(stateAt(trace, 9)).toMatchObject({ acc: 15n, stack: [] });
		expect(stateAt(trace, 99)).toMatchObject({ acc: 15n, stack: [] });
	});
});
