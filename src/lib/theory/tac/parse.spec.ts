import { describe, expect, it } from 'vitest';
import { parseTac, printInstr, printTac, printRhs, sameInstr, scanTac } from './parse';
import type { TacInstr } from './types';

const ok = (text: string): TacInstr[] => {
	const r = parseTac(text);
	expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
	return r.program!.instrs;
};
const errors = (text: string) =>
	parseTac(text)
		.diagnostics.filter((d) => d.severity === 'error')
		.map((d) => d.message);

describe('parseTac', () => {
	it('reads every form of the intermediate language (Code Generation, slide 10)', () => {
		const text = [
			'x := y + z',
			'x := -y',
			'x := y',
			'x := *y',
			'*x := y',
			'param x',
			'call f',
			'return',
			'return x',
			'if x < y goto L',
			'L:',
			'goto L'
		].join('\n');
		expect(ok(text).map((i) => i.kind)).toEqual([
			'binary',
			'unary',
			'copy',
			'load',
			'store',
			'param',
			'call',
			'return',
			'return',
			'branch',
			'label',
			'goto'
		]);
		expect(printTac(ok(text))).toBe(
			[
				'  x := y + z',
				'  x := -y',
				'  x := y',
				'  x := *y',
				'  *x := y',
				'  param x',
				'  call f',
				'  return',
				'  return x',
				'  if x < y goto L',
				'L:',
				'  goto L'
			].join('\n')
		);
	});

	it('reads constants in place of names on right-hand sides', () => {
		const [a, b, c, d] = ok('x := 2 + 2\ne := e - 1\nx := -1\nif 2 < 0 goto L\nL:');
		expect(a).toMatchObject({
			kind: 'binary',
			left: { kind: 'const', value: 2 },
			right: { kind: 'const', value: 2 }
		});
		expect(printInstr(b)).toBe('e := e - 1');
		expect(c).toMatchObject({ kind: 'copy', src: { kind: 'const', value: -1 } });
		expect(printInstr(d)).toBe('if 2 < 0 goto L');
	});

	it('reads the forms of the later decks', () => {
		const instrs = ok(
			[
				't := call f, 2',
				'f := load fa',
				'store f, fa',
				'if … goto L',
				"if ... goto L'",
				'y := y ** 2',
				'x := x << 3',
				'L:',
				"L':"
			].join('\n')
		);
		expect(instrs.map(printInstr)).toEqual([
			't := call f, 2',
			'f := load fa',
			'store f, fa',
			'if … goto L',
			"if … goto L'",
			'y := y ** 2',
			'x := x << 3',
			'L:',
			"L':"
		]);
		expect(printRhs(instrs[0])).toBe('call f, 2');
		expect(printRhs(instrs[2])).toBeNull();
	});

	it('takes labels in front of instructions, semicolons and comments', () => {
		const instrs = ok('L: x := x * x; i := i + 1 // loop\n# done\nif i < 10 goto L');
		expect(instrs.map(printInstr)).toEqual(['L:', 'x := x * x', 'i := i + 1', 'if i < 10 goto L']);
		expect(instrs.map((i) => i.line)).toEqual([1, 1, 1, 3]);
	});

	it('keeps the span of each instruction', () => {
		const text = 'a := b + c\n  d := -a';
		const [, d] = ok(text);
		expect(text.slice(d.span!.start, d.span!.end)).toBe('d := -a');
	});

	it('reads = as := and says so once', () => {
		const r = parseTac('a = 1\nb = a');
		expect(r.program!.instrs.map(printInstr)).toEqual(['a := 1', 'b := a']);
		expect(r.diagnostics).toHaveLength(1);
		expect(r.diagnostics[0].severity).toBe('info');
	});

	it('reports malformed instructions with their place', () => {
		expect(errors('x := y +')).toEqual(['Expected a name or a number.']);
		expect(errors('x := y + z + w')).toEqual([
			'Unexpected +: an instruction has at most one operator.'
		]);
		expect(errors('x y')).toEqual(['Expected := after x, found y.']);
		expect(errors('goto := 1')).toEqual(['Expected a label, found :=.']);
		expect(errors('if x goto L\nL:')).toEqual([
			'Expected a comparison (<, <=, >, >=, ==, !=) after x, found goto.'
		]);
		expect(errors('x := y $ z')).toEqual(['$ is not a symbol of three-address code.']);
		expect(errors('goto M')).toEqual(['There is no label M.']);
		expect(errors('L:\nL:')).toEqual(['The label L is already defined.']);
		expect(errors('if := 1')).toEqual(['Expected a name or a number, found :=.']);
		expect(errors('x := goto')).toEqual(['goto is a reserved word: it cannot name a value.']);
		expect(errors('')).toEqual(['Write at least one instruction.']);
		const r = parseTac('a := 1\nb := c +');
		expect(r.program).toBeNull();
		const span = r.diagnostics[0].span!;
		expect(span.start).toBe('a := 1\nb := c +'.length);
	});

	it('keeps going after an error, so every line is checked', () => {
		expect(errors('x := +\ny := ;\nz := 1')).toHaveLength(2);
	});
});

describe('scanTac', () => {
	it('classifies tokens for highlighting', () => {
		expect(scanTac('L: if x < 1 goto L // c').map((t) => t.kind)).toEqual([
			'name',
			'punct',
			'keyword',
			'name',
			'operator',
			'number',
			'keyword',
			'name',
			'comment'
		]);
	});
});

describe('sameInstr', () => {
	it('compares instructions by their text', () => {
		const [a, b, c] = ok('x := y + 1\nx := y + 1\nx := 1 + y');
		expect(sameInstr(a, b)).toBe(true);
		expect(sameInstr(a, c)).toBe(false);
	});
});
