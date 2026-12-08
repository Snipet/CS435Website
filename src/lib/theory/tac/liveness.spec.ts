import { describe, expect, it } from 'vitest';
import {
	deadAssignments,
	formatLiveSet,
	liveInRule,
	liveness,
	livenessAt,
	transferLive
} from './liveness';
import { parseTac, printInstr } from './parse';
import { ALLOCATION_EXAMPLE, GLOBAL_EXAMPLE_1, LIVE_AND_DEAD } from './samples';

const code = (text: string) => parseTac(text).program!.instrs;

describe('liveness', () => {
	it('gives the live sets of Register Allocation slide 13', () => {
		const instrs = code(ALLOCATION_EXAMPLE);
		const l = liveness(instrs, { liveOnExit: ['b'] });
		const at = (text: string) => {
			const k = l.flow.stmts.findIndex((i) => printInstr(instrs[i]) === text);
			return { in: formatLiveSet(l.in[k]), out: formatLiveSet(l.out[k]) };
		};
		expect(at('a := b + c')).toEqual({ in: '{b,c,f}', out: '{a,c,f}' });
		expect(at('d := -a')).toEqual({ in: '{a,c,f}', out: '{c,d,f}' });
		expect(at('e := d + f')).toEqual({ in: '{c,d,f}', out: '{c,d,e,f}' });
		expect(at('f := 2 * e')).toEqual({ in: '{c,e}', out: '{c,f}' });
		expect(at('b := d + e')).toEqual({ in: '{c,d,e,f}', out: '{b,c,e,f}' });
		expect(at('e := e - 1')).toEqual({ in: '{b,c,e,f}', out: '{b,c,f}' });
		// Out of b := f + c: {b} to the exit, {b,c,f} back to the top.
		expect(at('b := f + c')).toEqual({ in: '{c,f}', out: '{b,c,f}' });
		expect(l.vars).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
	});

	it('finds the first X of Global Optimizations slide 43 dead', () => {
		const instrs = code(LIVE_AND_DEAD);
		const l = liveness(instrs);
		expect(l.out.map(formatLiveSet)).toEqual(['{}', '{X}', '{}']);
		expect(deadAssignments(instrs, l)).toEqual([0, 2]);
		expect(deadAssignments(instrs, liveness(instrs, { liveOnExit: ['Y'] }))).toEqual([0]);
	});

	it('finds X := 3 dead once 2 * X is 2 * 3 (slide 42)', () => {
		const before = code(GLOBAL_EXAMPLE_1);
		const after = code(GLOBAL_EXAMPLE_1.replace('2 * X', '2 * 3'));
		const live = ['A', 'Y'];
		expect(deadAssignments(before, liveness(before, { liveOnExit: live }))).toEqual([]);
		expect(deadAssignments(after, liveness(after, { liveOnExit: live }))).toEqual([0]);
	});

	it('only adds variables, one statement at a time, until the rules hold', () => {
		const l = liveness(code(ALLOCATION_EXAMPLE), { liveOnExit: ['b'] });
		for (const s of l.steps) {
			expect(s.before.in.every((v) => s.in.includes(v))).toBe(true);
			expect(s.before.out.every((v) => s.out.includes(v))).toBe(true);
		}
		expect(l.passes).toBeGreaterThan(1);
		const end = livenessAt(l, l.steps.length);
		expect(end).toEqual({ in: l.in, out: l.out });
		expect(livenessAt(l, 0).in.every((s) => s.length === 0)).toBe(true);
	});

	it('reads the operands of every kind of instruction', () => {
		const [store, load, spill, reload, call, param] = code(
			'*p := y\nx := *q\nstore f, fa\nf := load fa\nt := call g, 1\nparam z'
		);
		expect(transferLive(store, [])).toEqual(['p', 'y']);
		expect(transferLive(load, ['x'])).toEqual(['q']);
		expect(transferLive(spill, [])).toEqual(['f']);
		expect(transferLive(reload, ['f'])).toEqual([]);
		expect(transferLive(call, ['t'])).toEqual([]);
		expect(transferLive(param, [])).toEqual(['z']);
	});

	it('names the rule for L(x, s, in)', () => {
		const [s] = code('x := x + y');
		const [t] = code('x := y');
		expect(liveInRule(s, 'x')).toBe(2);
		expect(liveInRule(t, 'x')).toBe(3);
		expect(liveInRule(t, 'z')).toBe(4);
	});
});
