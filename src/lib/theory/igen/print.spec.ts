import { describe, expect, it } from 'vitest';
import type { Expr } from './ast';
import { parseSource } from './parse';
import { ELIDED, printExpr, printExprShort } from './print';

const one = (text: string): Expr => {
	const r = parseSource(text);
	expect(r.diagnostics).toEqual([]);
	return r.program!.exprs[0];
};

/** The node kinds and values, without ids and spans, to compare trees. */
function shape(e: Expr): unknown {
	const { id: _id, span: _span, ...rest } = e;
	void _id;
	void _span;
	return Object.fromEntries(
		Object.entries(rest).map(([k, v]) => [
			k,
			Array.isArray(v) ? v.map(shape) : v && typeof v === 'object' ? shape(v as Expr) : v
		])
	);
}

describe('printExpr', () => {
	it('writes expressions on one line, operators spaced', () => {
		expect(printExpr(one('x+y*z'))).toBe('x + y * z');
		expect(printExpr(one('a[i]:=a[i]+b[j]'))).toBe('a[i] := a[i] + b[j]');
		expect(printExpr(one('f( x+1 ,y )'))).toBe('f(x + 1, y)');
		expect(printExpr(one('{x:=1\ny}'))).toBe('{ x := 1; y }');
		expect(printExpr(one('while i<n do i:=i+1'))).toBe('while i < n do i := i + 1');
		expect(printExpr(one('if c then x fi'))).toBe('if c then x fi');
		expect(printExpr(one('-3'))).toBe('-3');
	});

	it('writes the parentheses reading it back needs, and no others', () => {
		expect(printExpr(one('(x + y) * z'))).toBe('(x + y) * z');
		expect(printExpr(one('(x * y) + z'))).toBe('x * y + z');
		expect(printExpr(one('a - (b - c)'))).toBe('a - (b - c)');
		expect(printExpr(one('(a - b) - c'))).toBe('a - b - c');
		expect(printExpr(one('-(x + 1)'))).toBe('-(x + 1)');
		expect(printExpr(one('(-3)[i]'))).toBe('(-3)[i]');
		expect(printExpr(one('(x := 1) + 2'))).toBe('(x := 1) + 2');
		expect(printExpr(one('x := (y := 2)'))).toBe('x := y := 2');
		expect(printExpr(one('x := (if c then 1 else 2)'))).toBe('x := if c then 1 else 2');
		expect(printExpr(one('1 + (if c then 1 else 2)'))).toBe('1 + (if c then 1 else 2)');
		expect(printExpr(one('(if c then 1 else 2) + 1'))).toBe('(if c then 1 else 2) + 1');
		expect(printExpr(one('if a then (if b then c) else d'))).toBe('if a then (if b then c) else d');
		expect(printExpr(one('if (while c do x) then y'))).toBe('if (while c do x) then y');
		expect(printExpr(one('f(if c then 1 else 2, 3)'))).toBe('f(if c then 1 else 2, 3)');
	});

	it('gives back the tree it is read from', () => {
		const sources = [
			'x + y * z',
			'(x + y) * (z - -w)',
			'a[i][j] := -a[j] * (b := f(1, g()))',
			'if a then (if b then c) else d',
			'if a then if b then c else d else e',
			'x := while c do { a; if b then c else d }',
			'(while c do x) + 1',
			'if c then x fi + (while d do y od)',
			'--3 - -x',
			'{ if a then b; c }',
			'a < b == (c < d)'
		];
		for (const text of sources) {
			const e = one(text);
			const printed = printExpr(e);
			expect(shape(one(printed)), `${text} → ${printed}`).toEqual(shape(e));
		}
	});
});

describe('printExprShort', () => {
	it('writes a short expression whole', () => {
		expect(printExprShort(one('x + y * z'), 20)).toBe('x + y * z');
	});

	it('writes the largest parts of a long one as …', () => {
		const e = one('while i < n do { s := s + a[i]; i := i + 1 }');
		expect(printExprShort(e, 30)).toBe(`while i < n do ${ELIDED}`);
		expect(printExprShort(e, 16)).toBe(`while i < n do ${ELIDED}`);
		expect(printExprShort(e, 12)).toBe(`while ${ELIDED} do ${ELIDED}`);
		expect(printExprShort(e, 5)).toBe(`while ${ELIDED} do ${ELIDED}`);
		const f = one('x := a[i] + b[j] * c[k] - d');
		expect(printExprShort(f, 20)).toBe(`x := ${ELIDED}`);
		expect(printExprShort(f, 26)).toBe(`x := ${ELIDED}`);
		expect(printExprShort(f, 27)).toBe('x := a[i] + b[j] * c[k] - d');
		expect(printExprShort(one('f(a[i], b, c * d + e)'), 18)).toBe(`f(a[i], b, ${ELIDED})`);
	});
});
