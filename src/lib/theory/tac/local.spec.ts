import { describe, expect, it } from 'vitest';
import { applyPass, applyPasses, evaluate, freshName, optimizeToFixpoint } from './local';
import { parseTac, printInstr, printTac } from './parse';
import { COPY_EXAMPLE, LOCAL_EXAMPLE, SSA_EXAMPLE } from './samples';

const code = (text: string) => parseTac(text).program!.instrs;
const lines = (text: string) => text.split('\n');
const run = (text: string, pass: Parameters<typeof applyPass>[1], live?: string[]) =>
	applyPass(code(text), pass, { liveOnExit: live }).after.map(printInstr);

describe('the worked example (Local Optimizations, slides 20–32)', () => {
	it('reaches each slide in turn', () => {
		const results = applyPasses(
			code(LOCAL_EXAMPLE),
			['algebraic', 'copy', 'fold', 'cse', 'copy', 'dead'],
			{ liveOnExit: ['g'] }
		);
		const texts = results.map((r) => printTac(r.after));
		expect(texts).toEqual([
			// Slide 22
			'a := x * x\nb := 3\nc := x\nd := c * c\ne := b + b\nf := a + d\ng := e * f',
			// Slide 24
			'a := x * x\nb := 3\nc := x\nd := x * x\ne := 3 + 3\nf := a + d\ng := e * f',
			// Slide 26
			'a := x * x\nb := 3\nc := x\nd := x * x\ne := 6\nf := a + d\ng := e * f',
			// Slide 28
			'a := x * x\nb := 3\nc := x\nd := a\ne := 6\nf := a + d\ng := e * f',
			// Slide 30
			'a := x * x\nb := 3\nc := x\nd := a\ne := 6\nf := a + a\ng := 6 * f',
			// Slide 32
			'a := x * x\nf := a + a\ng := 6 * f'
		]);
		expect(results[0].changes.map((c) => c.note)).toEqual(['x ** 2 = x * x', 'b * 2 = b + b']);
		expect(results[3].changes).toEqual([{ index: 3, output: [3], note: 'a already holds x * x' }]);
		expect(results[5].changes.map((c) => c.index)).toEqual([1, 2, 3, 4]);
	});

	it('gets there on its own as well', () => {
		const results = optimizeToFixpoint(code(LOCAL_EXAMPLE), { liveOnExit: ['g'] });
		expect(printTac(results.at(-1)!.after)).toBe('a := x * x\nf := a + a\ng := 6 * f');
	});
});

describe('algebraic simplification (slide 11)', () => {
	it('deletes and simplifies', () => {
		expect(run('x := x + 0\ny := x * 1\nx := x * 0', 'algebraic')).toEqual(['y := x', 'x := 0']);
		expect(run('y := y ** 2\nx := x * 8', 'algebraic')).toEqual(['y := y * y', 'x := x << 3']);
		expect(run('x := x * 15', 'algebraic')).toEqual(['t := x << 4', 'x := t - x']);
		expect(run('t := 1\nx := x * 15', 'algebraic')).toEqual([
			't := 1',
			't1 := x << 4',
			'x := t1 - x'
		]);
		expect(run('x := 8 * y\nz := z', 'algebraic')).toEqual(['x := y << 3']);
	});
});

describe('constant folding (slide 12)', () => {
	it('computes operations on constants', () => {
		expect(run('x := 2 + 2', 'fold')).toEqual(['x := 4']);
		expect(run('x := 7 / 2\ny := -7 / 2\nz := 3 < 4\nw := -5', 'fold')).toEqual([
			'x := 3',
			'y := -3',
			'z := 1',
			'w := -5'
		]);
	});

	it('settles branches on constants and leaves division by zero', () => {
		expect(run('if 2 < 0 goto L\nx := 1\nL:', 'fold')).toEqual(['x := 1', 'L:']);
		expect(run('if 0 < 2 goto L\nx := 1\nL:', 'fold')).toEqual(['goto L', 'x := 1', 'L:']);
		expect(run('x := 1 / 0', 'fold')).toEqual(['x := 1 / 0']);
	});
});

describe('copy propagation (slide 16)', () => {
	it('replaces later uses of the copy', () => {
		expect(run(COPY_EXAMPLE, 'copy')).toEqual(lines('b := z + y\na := b\nx := 2 * b'));
	});

	it('stops at an assignment to either side, and at the end of the block', () => {
		expect(run('a := b\nb := 1\nc := a', 'copy')).toEqual(['a := b', 'b := 1', 'c := a']);
		expect(run('a := b\nL: c := a', 'copy')).toEqual(['a := b', 'L:', 'c := a']);
		expect(run('a := b\nx := *a\n*a := 1', 'copy')).toEqual(['a := b', 'x := *b', '*b := 1']);
	});
});

describe('common subexpression elimination (slide 15)', () => {
	it('reuses a value still held', () => {
		expect(run('x := y + z\nw := z + y', 'cse')).toEqual(['x := y + z', 'w := x']);
		expect(run('x := y + z\ny := 1\nw := y + z', 'cse')).toEqual([
			'x := y + z',
			'y := 1',
			'w := y + z'
		]);
		expect(run('x := y - z\nw := z - y', 'cse')).toEqual(['x := y - z', 'w := z - y']);
		expect(run('x := x + 1\nw := x + 1', 'cse')).toEqual(['x := x + 1', 'w := x + 1']);
	});
});

describe('dead code elimination (slide 18)', () => {
	it('deletes assignments nobody reads, again and again', () => {
		expect(run('a := 1\nb := a\nc := 2', 'dead', ['c'])).toEqual(['c := 2']);
		expect(run('a := 1\nb := a', 'dead')).toEqual(['a := 1', 'b := a']);
		expect(run('t := call f, 0\nx := 1', 'dead', [])).toEqual(['t := call f, 0']);
	});
});

describe('single assignment form (slide 14)', () => {
	it('renames as the slide does', () => {
		const r = applyPass(code(SSA_EXAMPLE), 'ssa', { liveOnExit: ['b'] });
		expect(r.after.map(printInstr)).toEqual([
			'x := a + y',
			'a1 := x',
			'x1 := a1 * x',
			'b := x1 + a1'
		]);
		expect(r.renamed).toEqual({ a: 'a1', x: 'x1' });
	});

	it('copies back names live at the end of the block', () => {
		const r = applyPass(code('x := 1\nx := x + 1\nif x < 3 goto L\nL: y := x'), 'ssa');
		expect(r.after.map(printInstr)).toEqual([
			'x := 1',
			'x1 := x + 1',
			'x := x1',
			'if x1 < 3 goto L',
			'L:',
			'y := x'
		]);
	});
});

describe('helpers', () => {
	it('evaluates on integers', () => {
		expect(evaluate('**', 2, 10)).toBe(1024);
		expect(evaluate('%', -7, 2)).toBe(-1);
		expect(evaluate('<<', 1, 4)).toBe(16);
		expect(evaluate('/', 1, 0)).toBeNull();
	});

	it('makes fresh names', () => {
		const taken = new Set(['a', 'a1', 't1']);
		expect(freshName('a', taken)).toBe('a2');
		expect(freshName('t1', taken)).toBe('t1_1');
	});
});
