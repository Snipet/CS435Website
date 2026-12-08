import { describe, expect, it } from 'vitest';
import {
	INT_MAX,
	INT_MIN,
	MAX_NESTING,
	MAX_OPERATORS,
	applyOp,
	evaluate,
	nodesOf,
	operatorCount,
	parentsOf,
	parseExpression,
	printExpr,
	valuesOf,
	type Expr
} from './expr';

const parse = (text: string): Expr => {
	const r = parseExpression(text);
	expect(r.diagnostics).toEqual([]);
	return r.expr!;
};

/** The tree with explicit parentheses around every operation. */
const shape = (e: Expr): string =>
	e.kind === 'int' ? String(e.value) : `(${shape(e.left)} ${e.op} ${shape(e.right)})`;

/** The first diagnostic: its message and the text it points at. */
const problem = (text: string) => {
	const r = parseExpression(text);
	expect(r.expr).toBeNull();
	expect(r.diagnostics.length).toBe(1);
	const d = r.diagnostics[0];
	expect(d.severity).toBe('error');
	return { message: d.message, at: text.slice(d.span!.start, d.span!.end), span: d.span! };
};

describe('parseExpression', () => {
	it('reads the slides’ expressions', () => {
		expect(shape(parse('7 + 5'))).toBe('(7 + 5)');
		expect(shape(parse('3 + (7 + 5)'))).toBe('(3 + (7 + 5))');
		expect(shape(parse('3+(7+5)'))).toBe('(3 + (7 + 5))');
	});

	it('binds * tighter than + and -, and groups each level to the left', () => {
		expect(shape(parse('1 + 2 * 3'))).toBe('(1 + (2 * 3))');
		expect(shape(parse('1 * 2 + 3'))).toBe('((1 * 2) + 3)');
		expect(shape(parse('10 - 4 - 3'))).toBe('((10 - 4) - 3)');
		expect(shape(parse('2 * 3 * 4'))).toBe('((2 * 3) * 4)');
		expect(shape(parse('(1 + 2) * 3'))).toBe('((1 + 2) * 3)');
		expect(shape(parse('((((7))))'))).toBe('7');
	});

	it('reads a - before an integer as a negative integer', () => {
		expect(shape(parse('-5'))).toBe('-5');
		expect(shape(parse('3 - -2'))).toBe('(3 - -2)');
		expect(shape(parse('3 -2'))).toBe('(3 - 2)');
		expect(shape(parse('2 * - 3'))).toBe('(2 * -3)');
		expect(shape(parse('(-4) * 2'))).toBe('(-4 * 2)');
	});

	it('accepts the minus sign and the multiplication signs', () => {
		expect(shape(parse('8 − 3 × 2 · 1'))).toBe('(8 - ((3 * 2) * 1))');
	});

	it('numbers the nodes in preorder and records their text, parentheses included', () => {
		const text = '3 + (7 + 5)';
		const e = parse(text);
		const nodes = nodesOf(e);
		expect(nodes.map((n) => n.id)).toEqual([0, 1, 2, 3, 4]);
		expect(nodes.map((n) => text.slice(n.range.start, n.range.end))).toEqual([
			'3 + (7 + 5)',
			'3',
			'(7 + 5)',
			'7',
			'5'
		]);
		expect(parentsOf(e)).toEqual([null, 0, 0, 2, 2]);
		expect(operatorCount(e)).toBe(2);
		const neg = '1 - -22';
		expect(nodesOf(parse(neg)).map((n) => neg.slice(n.range.start, n.range.end))).toEqual([
			'1 - -22',
			'1',
			'-22'
		]);
	});

	it('gives no expression and no diagnostics for empty text', () => {
		expect(parseExpression('')).toEqual({ expr: null, diagnostics: [] });
		expect(parseExpression('   ')).toEqual({ expr: null, diagnostics: [] });
	});

	it('reports problems with spans', () => {
		expect(problem('3 + x')).toMatchObject({
			message: 'Unexpected character ‘x’: an expression has integers, + - *, and parentheses.',
			at: 'x'
		});
		expect(problem('3 / 4').at).toBe('/');
		expect(problem('3 +')).toMatchObject({
			message: 'Expected an integer or ( after +, not the end of the expression.',
			span: { start: 3, end: 3 }
		});
		expect(problem('3 + * 4')).toMatchObject({
			message: 'Expected an integer or ( after +, not *.',
			at: '*'
		});
		expect(problem('3 + (7 + 5')).toMatchObject({ message: 'This ( has no matching ).', at: '(' });
		expect(problem('3 + 7)')).toMatchObject({ message: 'This ) has no matching (.', at: ')' });
		expect(problem('()')).toMatchObject({
			message: 'Expected an integer or ( before this ).',
			at: ')'
		});
		expect(problem('3 4')).toMatchObject({ message: 'Expected an operator before 4.', at: '4' });
		expect(problem('(3 4)')).toMatchObject({
			message: 'Expected an operator or ) before 4.',
			at: '4'
		});
		expect(problem('-(1 + 2)')).toMatchObject({ at: '-' });
		expect(problem('-(1 + 2)').message).toMatch(/0 - \( … \)/);
		expect(problem('+3').message).toBe('Expected an integer or (, not +.');
	});

	it('keeps integers to 64 bits', () => {
		expect(evaluate(parse(String(INT_MAX)))).toBe(INT_MAX);
		expect(evaluate(parse(String(INT_MIN)))).toBe(INT_MIN);
		const big = problem(`1 + ${INT_MAX + 1n}`);
		expect(big.at).toBe(String(INT_MAX + 1n));
		expect(big.message).toMatch(/does not fit in 64 bits/);
		expect(problem(`${INT_MIN - 1n}`).at).toBe(String(INT_MIN - 1n));
	});

	it('caps the operators and the nesting', () => {
		const most = Array.from({ length: MAX_OPERATORS + 1 }, (_, i) => i).join(' + ');
		expect(operatorCount(parse(most))).toBe(MAX_OPERATORS);
		const over = problem(`${most} * 2`);
		expect(over.message).toBe(`Expressions have at most ${MAX_OPERATORS} operators.`);
		expect(over.at).toBe('*');
		const deep = (n: number) => '('.repeat(n) + '1' + ')'.repeat(n);
		expect(evaluate(parse(deep(MAX_NESTING)))).toBe(1n);
		expect(problem(deep(MAX_NESTING + 1)).message).toBe(
			`Parentheses nest at most ${MAX_NESTING} deep.`
		);
	});
});

describe('printExpr', () => {
	it('writes the expressions as the slides do', () => {
		expect(printExpr(parse('3+(7+5)'))).toBe('3 + (7 + 5)');
		expect(printExpr(parse('7+5'))).toBe('7 + 5');
	});

	it('writes the parentheses the tree needs, and only those', () => {
		for (const [text, printed] of [
			['((1 + 2)) + 3', '1 + 2 + 3'],
			['1 + (2 + 3)', '1 + (2 + 3)'],
			['(1 + 2) * 3', '(1 + 2) * 3'],
			['1 + (2 * 3)', '1 + 2 * 3'],
			['10 - (4 - 3)', '10 - (4 - 3)'],
			['2 * (3 * 4)', '2 * (3 * 4)'],
			['(2 * 3) - (-1)', '2 * 3 - -1']
		]) {
			expect(printExpr(parse(text)), text).toBe(printed);
			expect(shape(parse(printed)), printed).toBe(shape(parse(text)));
		}
	});
});

describe('values', () => {
	it('evaluates with exact integers', () => {
		expect(evaluate(parse('3 + (7 + 5)'))).toBe(15n);
		expect(evaluate(parse('(10 - 4) * 3 - 2 * (8 - 5)'))).toBe(12n);
		expect(evaluate(parse('10 - 4 - 3'))).toBe(3n);
		expect(evaluate(parse(`${INT_MAX} * ${INT_MAX}`))).toBe(INT_MAX * INT_MAX);
		expect(applyOp('-', 7n, 5n)).toBe(2n);
		expect(applyOp('*', -3n, 4n)).toBe(-12n);
	});

	it('gives the value of every node by id', () => {
		expect(valuesOf(parse('3 + (7 + 5)'))).toEqual([15n, 3n, 12n, 7n, 5n]);
	});
});
