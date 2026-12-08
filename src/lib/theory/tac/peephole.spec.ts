import { describe, expect, it } from 'vitest';
import { deadAfter, parseAsm, peephole, printAsm } from './peephole';

const run = (text: string) => {
	const { lines, diagnostics } = parseAsm(text);
	expect(diagnostics).toEqual([]);
	const r = peephole(lines);
	return { code: r.result.map(printAsm), rules: r.steps.map((s) => s.rule) };
};

describe('peephole (Local Optimizations, slides 33–35)', () => {
	it('applies the rules of slide 34', () => {
		expect(run('move $a $b\nmove $b $a')).toEqual({ code: ['move $a $b'], rules: ['move-move'] });
		expect(run('addiu $a $b 4\nlw $c ($a)\nmove $a $c')).toEqual({
			code: ['lw $c 4($b)', 'move $a $c'],
			rules: ['addiu-lw']
		});
	});

	it('keeps the windows the conditions rule out', () => {
		// move $b $a is the target of a jump.
		expect(run('move $a $b\nL: move $b $a').code).toEqual(['move $a $b', 'L:', 'move $b $a']);
		// $a is read after the load.
		expect(run('addiu $a $b 4\nlw $c ($a)\nsw $c 0($a)').rules).toEqual([]);
	});

	it('removes addiu $a $a 0 with the two rules of slide 35', () => {
		expect(run('addiu $a $a 0')).toEqual({ code: [], rules: ['addiu-0', 'move-self'] });
		expect(run('addiu $a $b 0')).toEqual({ code: ['move $a $b'], rules: ['addiu-0'] });
	});

	it('reads commas and offsets, and other instructions as they are', () => {
		expect(run('addiu $t0, $sp, 8\nlw $t1, 4($t0)\naddu $t0 $t1 $t1').code).toEqual([
			'lw $t1 12($sp)',
			'addu $t0 $t1 $t1'
		]);
	});

	it('takes a register as live at a jump or the end', () => {
		const { lines } = parseAsm('addiu $a $b 4\nlw $c ($a)\nj L');
		expect(deadAfter(lines, 1, '$a')).toBe(false);
		const w = parseAsm('lw $c ($a)\nmove $a $c').lines;
		expect(deadAfter(w, 0, '$a')).toBe(true);
	});

	it('reports lines it cannot read', () => {
		expect(parseAsm('move $a').diagnostics[0].message).toBe(
			'move takes two registers: move $a $b.'
		);
		expect(parseAsm('lw $c, $a').diagnostics).toHaveLength(1);
	});
});
