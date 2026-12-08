import { describe, expect, it } from 'vitest';
import type { Expr } from './ast';
import { MAX_DEPTH, MAX_NODES, parseSource, preorder, scanSource } from './parse';

/** Structure with every operator parenthesized. */
function bracket(e: Expr): string {
	switch (e.kind) {
		case 'int':
			return String(e.value);
		case 'var':
			return e.name;
		case 'binary':
			return `(${bracket(e.left)} ${e.op} ${bracket(e.right)})`;
		case 'unary':
			return `(-${bracket(e.arg)})`;
		case 'index':
			return `${bracket(e.array)}[${bracket(e.index)}]`;
		case 'assign':
			return `(${bracket(e.target)} := ${bracket(e.value)})`;
		case 'if':
			return `if(${bracket(e.cond)}, ${bracket(e.then)}${e.else ? `, ${bracket(e.else)}` : ''})`;
		case 'while':
			return `while(${bracket(e.cond)}, ${bracket(e.body)})`;
		case 'block':
			return `{${e.body.map(bracket).join('; ')}}`;
		case 'call':
			return `${e.callee}(${e.args.map(bracket).join(', ')})`;
	}
}

function read(text: string): string[] {
	const r = parseSource(text);
	expect(r.diagnostics).toEqual([]);
	return r.program!.exprs.map(bracket);
}

const errors = (text: string) =>
	parseSource(text)
		.diagnostics.filter((d) => d.severity === 'error')
		.map((d) => d.message);

describe('parseSource: precedence and grouping', () => {
	it('binds * / % tighter than + -, and those tighter than comparisons', () => {
		expect(read('x + y * z')).toEqual(['(x + (y * z))']);
		expect(read('a < b + 1')).toEqual(['(a < (b + 1))']);
		expect(read('a % b != c / d')).toEqual(['((a % b) != (c / d))']);
		expect(read('(x + y) * z')).toEqual(['((x + y) * z)']);
	});

	it('groups binary operators to the left and := to the right', () => {
		expect(read('a - b - c')).toEqual(['((a - b) - c)']);
		expect(read('a < b < c')).toEqual(['((a < b) < c)']);
		expect(read('x := y := 3')).toEqual(['(x := (y := 3))']);
		expect(read('x := a + 1')).toEqual(['(x := (a + 1))']);
	});

	it('reads unary minus, and a minus before a number as its sign', () => {
		expect(read('-x * y')).toEqual(['((-x) * y)']);
		expect(read('-3')).toEqual(['-3']);
		expect(read('- 3')).toEqual(['-3']);
		expect(read('x - -3')).toEqual(['(x - -3)']);
		expect(read('--3')).toEqual(['(--3)']);
		expect(read('-(3)')).toEqual(['(-3)']);
		const [e] = parseSource('-0').program!.exprs;
		expect(e).toMatchObject({ kind: 'int', value: 0 });
		expect(Object.is((e as { value: number }).value, -0)).toBe(false);
	});

	it('reads array elements and calls', () => {
		expect(read('a[i]')).toEqual(['a[i]']);
		expect(read('a[i][j + 1]')).toEqual(['a[i][(j + 1)]']);
		expect(read('a[i] := a[i] + b[j]')).toEqual(['(a[i] := (a[i] + b[j]))']);
		expect(read('f(x + 1, y)')).toEqual(['f((x + 1), y)']);
		expect(read('f()')).toEqual(['f()']);
		expect(read('f(g(1))[2]')).toEqual(['f(g(1))[2]']);
	});

	it('lets if and while take everything to their right, up to fi or od', () => {
		expect(read('if a then b else c + 1')).toEqual(['if(a, b, (c + 1))']);
		expect(read('if a then b fi + 1')).toEqual(['(if(a, b) + 1)']);
		expect(read('if a then if b then c else d')).toEqual(['if(a, if(b, c, d))']);
		expect(read('if c then x := 1 else x := 2')).toEqual(['if(c, (x := 1), (x := 2))']);
		expect(read('while c do x := x - 1 od')).toEqual(['while(c, (x := (x - 1)))']);
		expect(read('x := while c do 1')).toEqual(['(x := while(c, 1))']);
		expect(read('1 + if c then 2 else 3 * 4')).toEqual(['(1 + if(c, 2, (3 * 4)))']);
	});

	it('keeps fi and od', () => {
		const [a, b, c] = parseSource('if a then b fi\nwhile c do d od\nif a then b').program!.exprs;
		expect(a).toMatchObject({ kind: 'if', fi: true });
		expect(b).toMatchObject({ kind: 'while', od: true });
		expect(c).toMatchObject({ kind: 'if', fi: false, else: null });
	});

	it('reads blocks, the value of the last expression', () => {
		expect(read('{ x := 1; y }')).toEqual(['{(x := 1); y}']);
		expect(read('{ x; }')).toEqual(['{x}']);
		expect(read('{ x\n  y\n}')).toEqual(['{x; y}']);
	});
});

describe('parseSource: new lines and separators', () => {
	it('separates expressions with new lines and semicolons', () => {
		expect(read('x := 1\ny := 2; z')).toEqual(['(x := 1)', '(y := 2)', 'z']);
		expect(read('\n\n;x;;\n')).toEqual(['x']);
	});

	it('goes on to the next line when an expression is not complete', () => {
		expect(read('x := 1 +\n  2')).toEqual(['(x := (1 + 2))']);
		expect(read('x :=\n 2')).toEqual(['(x := 2)']);
		expect(read('if c\nthen x\nelse y')).toEqual(['if(c, x, y)']);
		expect(read('while i < n\ndo\n  i := i + 1\nod')).toEqual(['while((i < n), (i := (i + 1)))']);
	});

	it('ends an expression at a new line where it can end', () => {
		expect(read('if c then x\ny')).toEqual(['if(c, x)', 'y']);
		expect(read('x\n- 1')).toEqual(['x', '-1']);
	});

	it('reads new lines inside parentheses and brackets as spaces', () => {
		expect(read('f(a,\n  b)')).toEqual(['f(a, b)']);
		expect(read('(x\n + y)')).toEqual(['(x + y)']);
		expect(read('a[\ni\n]')).toEqual(['a[i]']);
		expect(read('f({ a\n b })')).toEqual(['f({a; b})']);
	});

	it('reads a multi-line loop', () => {
		const text = 'i := 0\nwhile i < n do {\n  s := s + a[i];\n  i := i + 1\n}';
		expect(read(text)).toEqual(['(i := 0)', 'while((i < n), {(s := (s + a[i])); (i := (i + 1))})']);
	});

	it('skips comments', () => {
		expect(read('x := 1 // one\n# two\ny')).toEqual(['(x := 1)', 'y']);
	});
});

describe('parseSource: ids and spans', () => {
	it('numbers nodes in preorder and keeps their spans', () => {
		const text = 'x + y * z';
		const p = parseSource(text).program!;
		expect(p.nodes.map((n) => n.id)).toEqual([0, 1, 2, 3, 4]);
		expect(p.nodes.map((n) => text.slice(n.span.start, n.span.end))).toEqual([
			'x + y * z',
			'x',
			'y * z',
			'y',
			'z'
		]);
		expect(preorder(p.exprs[0])).toEqual(p.nodes);
	});

	it('spans calls, elements, blocks and keywords whole', () => {
		const text = 'f(a[i]) + { 1 }\nif c then d fi';
		const p = parseSource(text).program!;
		const spans = p.nodes.map((n) => text.slice(n.span.start, n.span.end));
		expect(spans).toEqual([
			'f(a[i]) + { 1 }',
			'f(a[i])',
			'a[i]',
			'a',
			'i',
			'{ 1 }',
			'1',
			'if c then d fi',
			'c',
			'd'
		]);
		expect(p.nodes.map((n) => n.id)).toEqual(spans.map((_, i) => i));
	});
});

describe('parseSource: errors', () => {
	it('reports malformed expressions with their place', () => {
		expect(errors('x +')).toEqual(['Expected an expression at the end.']);
		expect(errors('1 := 2')).toEqual([
			'Only a variable or an array element can be assigned (the left side of :=).'
		]);
		expect(errors('f(x) := 2')).toHaveLength(1);
		expect(errors('x = 1')).toEqual(['= is not an operator: write := to assign or == to compare.']);
		expect(errors('x ! y')).toEqual(['! is not an operator: write != to compare.']);
		expect(errors('x : 1')).toEqual(['Write := to assign.']);
		expect(errors('x $ 1')).toEqual(['$ is not a symbol of the source language.']);
		expect(errors('(x + 1')).toEqual([
			'Expected ) after the expression in parentheses at the end.'
		]);
		expect(errors('a[1')).toEqual(['Expected ] after the index at the end.']);
		expect(errors('f(1, 2')).toEqual(['Expected ) after the arguments of f at the end.']);
		expect(errors('{ }')).toEqual(['A block holds at least one expression.']);
		expect(errors('{ x y }')).toEqual([
			'Expected ; or } after an expression of the block, found y.'
		]);
		expect(errors('if c x')).toEqual(['Expected then after the condition of if, found x.']);
		expect(errors('while c x')).toEqual(['Expected do after the condition of while, found x.']);
		expect(errors('x y')).toEqual(['Expected a new line or ; after the expression, found y.']);
		expect(errors('then')).toEqual(['Expected an expression, found then.']);
		expect(errors('x := (1\n')).toEqual([
			'Expected ) after the expression in parentheses at the end.'
		]);
		expect(errors('')).toEqual(['Write at least one expression.']);
		expect(errors('// nothing')).toEqual(['Write at least one expression.']);
	});

	it('points at the token', () => {
		const text = 'x := 1\ny := (2 +)';
		const [d] = parseSource(text).diagnostics;
		expect(text.slice(d.span!.start, d.span!.end)).toBe(')');
		const end = parseSource('x +').diagnostics[0].span!;
		expect(end).toEqual({ start: 3, end: 3, source: null });
	});

	it('goes on after an error, one report per expression', () => {
		expect(errors('x + * 2\ny := 3\nz = 1')).toHaveLength(2);
		// A block that spans lines is skipped whole.
		expect(errors('while c do {\n  x := +\n  y := 1\n}\nz')).toHaveLength(1);
		expect(parseSource('x + )\ny').program).toBeNull();
	});

	it('rejects names of temporaries and reserved words of three-address code', () => {
		expect(errors('t1 + 1')).toEqual([
			't1 is a name the generator gives its temporaries (t1, t2, …); give the variable another name.'
		]);
		expect(errors('goto := 1')).toEqual([
			'goto is a reserved word of three-address code; give the variable another name.'
		]);
		expect(errors('call(1)')).toHaveLength(1);
		// t, t_val and T1 are not temporaries' names.
		expect(errors('t := t_val + T1 + temp')).toEqual([]);
		const text = 'x := t12';
		const [d] = parseSource(text).diagnostics;
		expect(text.slice(d.span!.start, d.span!.end)).toBe('t12');
	});

	it('rejects numbers too large to be exact', () => {
		expect(errors('99999999999999999999')).toEqual([
			'99999999999999999999 is too large for an integer.'
		]);
		expect(errors(String(Number.MAX_SAFE_INTEGER))).toEqual([]);
	});

	it('caps the size and the depth of a program', () => {
		const wide = Array.from({ length: MAX_NODES + 1 }, (_, i) => `x${i}`).join('\n');
		expect(errors(wide)).toEqual([
			`The program has ${MAX_NODES + 1} nodes; programs of up to ${MAX_NODES} are translated.`
		]);
		const nested = '('.repeat(120) + '1' + ')'.repeat(120);
		expect(errors(nested)).toEqual(['The expression nests more than 100 levels deep.']);
		const deep = Array.from({ length: MAX_DEPTH + 1 }, () => 'x').join(' + ');
		expect(errors(deep)).toEqual([`This expression nests more than ${MAX_DEPTH} levels deep.`]);
		expect(errors('-'.repeat(150) + 'x')).toEqual([
			'The expression nests more than 100 levels deep.'
		]);
	});
});

describe('scanSource', () => {
	it('classifies tokens for highlighting', () => {
		expect(scanSource('if x[1] := -2 then f(y) // c\n').map((t) => t.kind)).toEqual([
			'keyword',
			'name',
			'bracket',
			'number',
			'bracket',
			'assign',
			'operator',
			'number',
			'keyword',
			'name',
			'bracket',
			'name',
			'bracket',
			'comment',
			'newline'
		]);
		expect(scanSource('a <= b; c').map((t) => t.text)).toEqual(['a', '<=', 'b', ';', 'c']);
		expect(scanSource('😀').map((t) => t.text)).toEqual(['😀']);
	});
});
