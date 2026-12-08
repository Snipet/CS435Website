import { describe, expect, it } from 'vitest';
import { generateAll, type Code } from './codegen';
import { INT_MAX, parseExpression, printExpr, type Expr } from './expr';
import { checkSubexpressions } from './invariants';
import { formatStack, run, type Trace } from './machine';
import { compileExpression } from './index';

const parse = (text: string): Expr => parseExpression(text).expr!;

describe('checkSubexpressions', () => {
	it('finds the stack before and after 7 + 5 to be 3, <init> (slide 53)', () => {
		const e = parse('3 + (7 + 5)');
		const code = generateAll(e).accumulator;
		const checks = checkSubexpressions(e, code, run(code));
		const sum = checks[2];
		expect(sum).toMatchObject({ node: 2, start: 2, end: 7, value: 12n });
		expect(formatStack(sum.before.stack)).toBe('3, <init>');
		expect(formatStack(sum.after!.stack)).toBe('3, <init>');
		expect(sum.after!.acc).toBe(12n);
		expect(sum.result && sum.preserved).toBe(true);
		// First operand is on top of stack when op is applied.
		expect(run(code).rows[4].stack[0]).toBe(7n);
	});

	it('holds at every subexpression on every machine (slide 50)', () => {
		for (const text of [
			'7 + 5',
			'3 + (7 + 5)',
			'(10 - 4) * 3 - 2 * (8 - 5)',
			'1 + (2 + (3 + (4 + (5 + 6))))',
			'-3 * (2 - -8)',
			`${INT_MAX} * ${INT_MAX} - 1`
		]) {
			const c = compileExpression(parse(text));
			for (const [machine, r] of Object.entries(c.runs)) {
				expect(r.checks.length, text).toBe(c.nodes.length);
				for (const check of r.checks) {
					expect(check.result && check.preserved, `${machine}: ${text}`).toBe(true);
				}
			}
		}
	});

	it('wraps the values for x86-64 and keeps them exact for the others', () => {
		const c = compileExpression(parse(`${INT_MAX} + 1`));
		expect(c.value).toBe(INT_MAX + 1n);
		expect(c.runs.accumulator.checks[0].value).toBe(INT_MAX + 1n);
		expect(c.runs.x86.checks[0].value).toBe(-(2n ** 63n));
		expect(c.runs.x86.checks[0].result).toBe(true);
	});

	it('puts the result on top of the stack machine’s stack', () => {
		const c = compileExpression(parse('3 + (7 + 5)'));
		const check = c.runs.stack.checks[2];
		expect(formatStack(check.before.stack)).toBe('3, <init>');
		expect(formatStack(check.after!.stack)).toBe('12, 3, <init>');
		expect(check.after!.acc).toBeNull();
	});

	it('fails a check that the run does not bear out', () => {
		const e = parse('7 + 5');
		const code = generateAll(e).accumulator;
		// Code that leaves 7 on the stack: drop the pop.
		const broken: Code = { ...code, lines: code.lines.slice(0, 4) };
		const trace: Trace = run(broken);
		const checks = checkSubexpressions(e, broken, trace);
		expect(checks[0].after).toBeNull();
		expect(checks[0].result).toBe(false);
		const kept: Code = { ...code, ranges: [{ start: 0, end: 4 }, ...code.ranges.slice(1)] };
		const short = checkSubexpressions(e, kept, run(kept));
		expect(short[0]).toMatchObject({ result: true, preserved: false });
		expect(printExpr(e)).toBe('7 + 5');
	});
});

describe('compileExpression', () => {
	it('compiles and runs the expression on the three machines', () => {
		const c = compileExpression(parse('3 + (7 + 5)'));
		expect(c.value).toBe(15n);
		expect(c.nodes.map(printExpr)).toEqual(['3 + (7 + 5)', '3', '7 + 5', '7', '5']);
		expect(c.runs.stack.code.lines.length).toBe(5);
		expect(c.runs.accumulator.trace.rows.length).toBe(9);
		expect(c.runs.x86.trace.rows.at(-1)!.acc).toBe(15n);
		expect(c.runs.stack.trace.totals.maxDepth).toBe(3);
		expect(c.runs.accumulator.trace.totals.maxDepth).toBe(2);
	});
});
