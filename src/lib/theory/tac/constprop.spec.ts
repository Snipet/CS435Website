import { describe, expect, it } from 'vitest';
import {
	BOTTOM,
	TOP,
	applyConstants,
	constPropAt,
	constantPropagation,
	inRule,
	lub,
	transferConst
} from './constprop';
import { parseTac, printInstr, printTac } from './parse';
import { GLOBAL_EXAMPLE_1, GLOBAL_EXAMPLE_2, GLOBAL_LOOP } from './samples';

const code = (text: string) => parseTac(text).program!.instrs;

/** C(X, s, in) and C(X, s, out) by statement text. */
function valuesOfX(text: string) {
	const instrs = code(text);
	const cp = constantPropagation(instrs);
	return Object.fromEntries(
		cp.flow.stmts.map((i, k) => [printInstr(instrs[i]), [cp.in[k].X, cp.out[k].X]])
	);
}

describe('lub', () => {
	it('orders ⊥ < c < ⊤ with constants incomparable (slides 38–39)', () => {
		expect(lub(BOTTOM, 3)).toBe(3);
		expect(lub(3, 3)).toBe(3);
		expect(lub(3, 4)).toBe(TOP);
		expect(lub(TOP, BOTTOM)).toBe(TOP);
		expect(lub(BOTTOM, BOTTOM)).toBe(BOTTOM);
	});

	it('names rules 1–4', () => {
		expect(inRule([3, TOP])).toBe(1);
		expect(inRule([3, 4])).toBe(2);
		expect(inRule([3, BOTTOM])).toBe(3);
		expect(inRule([BOTTOM, BOTTOM])).toBe(4);
	});

	it('names rules 5–8', () => {
		const [c, f] = code('x := 3\nx := y + 1');
		expect(transferConst(c, 'x', BOTTOM)).toEqual({ value: BOTTOM, rule: 5 });
		expect(transferConst(c, 'x', TOP)).toEqual({ value: 3, rule: 6 });
		expect(transferConst(f, 'x', 3)).toEqual({ value: TOP, rule: 7 });
		expect(transferConst(f, 'y', 3)).toEqual({ value: 3, rule: 8 });
	});
});

describe('constantPropagation', () => {
	it('gives the values of slide 16', () => {
		expect(valuesOfX(GLOBAL_EXAMPLE_2)).toEqual({
			'X := 3': [TOP, 3],
			'if B > 0 goto L1': [3, 3],
			'Y := Z + W': [3, 3],
			'X := 4': [3, 4],
			'goto L2': [4, 4],
			'Y := 0': [3, 3],
			'A := 2 * X': [TOP, TOP]
		});
	});

	it('finds X = 3 at A := 2 * X in Example 1 (slides 4–6)', () => {
		const instrs = code(GLOBAL_EXAMPLE_1);
		const cp = constantPropagation(instrs);
		expect(valuesOfX(GLOBAL_EXAMPLE_1)['A := 2 * X']).toEqual([3, 3]);
		const after = applyConstants(instrs, cp);
		expect(printTac(after.instrs)).toBe(GLOBAL_EXAMPLE_1.replace('2 * X', '2 * 3'));
		expect(after.changed).toEqual([instrs.length - 1]);
	});

	it('breaks the cycle of slides 31–37 with ⊥ and ends at X = 3 everywhere after X := 3', () => {
		const instrs = code(GLOBAL_LOOP);
		const cp = constantPropagation(instrs);
		const final = valuesOfX(GLOBAL_LOOP);
		expect(final).toEqual({
			'X := 3': [TOP, 3],
			'if B > 0 goto L1': [3, 3],
			'Y := Z + W': [3, 3],
			'goto L2': [3, 3],
			'Y := 0': [3, 3],
			'A := 2 * X': [3, 3],
			'if A < B goto L1': [3, 3]
		});
		// Slide 34: Y := 0 sees X = 3 from B > 0 while A < B still says ⊥.
		const yIn = cp.steps.find((s) => s.stmt === 4)!;
		expect(yIn.changes.find((c) => c.var === 'X' && c.point === 'in')).toEqual({
			var: 'X',
			point: 'in',
			from: BOTTOM,
			to: 3,
			rule: 3
		});
		const firstPass = constPropAt(cp, cp.steps.filter((s) => s.pass === 1).length);
		expect(firstPass.out[6].X).toBe(3);
	});

	it('only raises values, at most twice each (slides 40–41)', () => {
		const instrs = code(GLOBAL_EXAMPLE_2);
		const cp = constantPropagation(instrs);
		const rank = (v: unknown) => (v === BOTTOM ? 0 : v === TOP ? 2 : 1);
		const counts = new Map<string, number>();
		for (const s of cp.steps) {
			for (const c of s.changes) {
				expect(rank(c.to)).toBeGreaterThan(rank(c.from));
				const key = `${s.stmt} ${c.var} ${c.point}`;
				counts.set(key, (counts.get(key) ?? 0) + 1);
			}
		}
		expect(Math.max(...counts.values())).toBeLessThanOrEqual(2);
		expect(constPropAt(cp, cp.steps.length)).toEqual({ in: cp.in, out: cp.out });
	});

	it('analyzes the variables asked for', () => {
		const cp = constantPropagation(code(GLOBAL_EXAMPLE_1), { vars: ['Y'] });
		expect(cp.vars).toEqual(['Y']);
		expect(cp.out.at(-1)).toEqual({ Y: TOP });
	});
});
