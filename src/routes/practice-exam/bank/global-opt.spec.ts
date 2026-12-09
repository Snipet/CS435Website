import { describe, expect, it } from 'vitest';
import { itemsOf, sameAnswer } from '$lib/components/exam/match';
import type { Question } from '$lib/components/exam/types';
import {
	BOTTOM,
	TOP,
	applyConstants,
	constPropAt,
	constantPropagation,
	lub,
	transferConst,
	type CpValue
} from '$lib/theory/tac/constprop';
import { deadAssignments, liveness, transferLive } from '$lib/theory/tac/liveness';
import { parseTac, printInstr, printTac, printTest } from '$lib/theory/tac/parse';
import type { TacInstr } from '$lib/theory/tac/types';
import { fileProblems, kindCounts } from './check';
import { questions } from './global-opt';

describe('practice exam bank: global-opt', () => {
	it('has no question with a problem', () => {
		expect(fileProblems(questions, 'global-opt')).toEqual([]);
	});

	it('is mostly select-all and fill-in questions, with few multiple choice', () => {
		const counts = kindCounts(questions);
		expect(counts.select).toBeGreaterThanOrEqual(counts.choice * 3);
		expect(counts.select + counts.fill).toBeGreaterThanOrEqual(questions.length * 0.65);
		expect(counts.open).toBeGreaterThanOrEqual(2);
	});
});

/** The question with this id, which is of this kind. */
function question<K extends Question['kind']>(id: string, kind: K): Extract<Question, { kind: K }> {
	const q = questions.find((q) => q.id === id);
	if (!q || q.kind !== kind) throw new Error(`there is no ${kind} question ${id}`);
	return q as Extract<Question, { kind: K }>;
}

/** The instructions of a question's code. */
function program(text: string | undefined): TacInstr[] {
	const parsed = parseTac(text ?? '');
	if (!parsed.program) throw new Error(`not three-address code:\n${text}`);
	return parsed.program.instrs;
}

/**
 * The position in the flow graph of the statement that a question writes as
 * `text`; a branch is also found by its condition alone (`A < B`), as the
 * slides draw it. The text must name one statement.
 */
function position(instrs: readonly TacInstr[], stmts: readonly number[], text: string): number {
	const found = stmts.flatMap((i, k) => {
		const s = instrs[i];
		const written = [printInstr(s)];
		if (s.kind === 'branch' && s.test) written.push(printTest(s.test));
		return written.includes(text) ? [k] : [];
	});
	if (found.length !== 1) throw new Error(`${found.length} statements are written ${text}`);
	return found[0];
}

/** ⊥, ⊤ or a constant, as a question writes the value. */
function cpValue(text: string): CpValue {
	if (text === TOP || text === BOTTOM) return text;
	const n = Number(text);
	if (!Number.isInteger(n)) throw new Error(`not a value of constant propagation: ${text}`);
	return n;
}

interface Claim {
	x: string;
	stmt: string;
	point: 'in' | 'out';
	value: CpValue;
}

/** Every `C(x, s, in)` = v that a text states, in order. */
function claims(text: string): Claim[] {
	return [...text.matchAll(/`C\((\w+), ([^`]+), (in|out)\)` = (⊤|⊥|-?\d+)/g)].map((m) => ({
		x: m[1],
		stmt: m[2],
		point: m[3] as 'in' | 'out',
		value: cpValue(m[4])
	}));
}

/** The option whose text has this part. */
function optionWith(q: Extract<Question, { kind: 'select' | 'choice' }>, part: string) {
	const found = q.options.filter((o) => o.text.includes(part));
	if (found.length !== 1) throw new Error(`${found.length} options of ${q.id} say: ${part}`);
	return found[0];
}

const sorted = (names: readonly string[]) => [...names].sort();

describe('global-opt: keys the engines compute', () => {
	it('replace-uses-loop: a use is replaced where C(x, s, in) is that constant', () => {
		const q = question('global-opt-replace-uses-loop', 'select');
		const instrs = program(q.code);
		const cp = constantPropagation(instrs);
		for (const o of q.options) {
			const m = /^In `([^`]+)`, replace `(\w+)` by (-?\d+)\.$/.exec(o.text);
			if (!m) throw new Error(`not a replacement: ${o.text}`);
			const k = position(instrs, cp.flow.stmts, m[1]);
			expect(cp.in[k][m[2]] === Number(m[3]), o.text).toBe(o.correct);
		}
	});

	it('diamond-values: the value at the point each blank names', () => {
		const q = question('global-opt-diamond-values', 'fill');
		const instrs = program(q.code);
		const cp = constantPropagation(instrs);
		q.blanks.forEach((blank, i) => {
			expect(q.prompt).toContain(`\`${blank.label}\` = [[${i + 1}]]`);
			const m = /^C\((\w+), (.+), (in|out)\)$/.exec(blank.label ?? '');
			if (!m) throw new Error(`not a point: ${blank.label}`);
			const k = position(instrs, cp.flow.stmts, m[2]);
			expect(String(cp[m[3] as 'in' | 'out'][k][m[1]]), blank.label).toBe(blank.answer);
		});
	});

	it('example-two-values: the values of slide 16', () => {
		const q = question('global-opt-example-two-values', 'select');
		const instrs = program(q.code);
		const cp = constantPropagation(instrs, { vars: ['X'] });
		for (const o of q.options) {
			const stated = claims(o.text);
			expect(stated, o.text).toHaveLength(1);
			const [c] = stated;
			const k = position(instrs, cp.flow.stmts, c.stmt);
			expect(cp[c.point][k][c.x] === c.value, o.text).toBe(o.correct);
		}
	});

	it('loop-example: the cycle, the initial values, rule 3 and the finished values', () => {
		const q = question('global-opt-loop-example', 'select');
		const instrs = program(q.code);
		const cp = constantPropagation(instrs, { vars: ['X'] });
		const at = (text: string) => position(instrs, cp.flow.stmts, text);
		const holds = (table: Pick<typeof cp, 'in' | 'out'>, c: Claim) =>
			table[c.point][at(c.stmt)][c.x] === c.value;

		// Y := 0 ← A < B ← A := 2 * X ← Y := 0
		expect(cp.flow.pred[at('Y := 0')]).toContain(at('A < B'));
		expect(cp.flow.pred[at('A < B')]).toEqual([at('A := 2 * X')]);
		expect(cp.flow.pred[at('A := 2 * X')]).toContain(at('Y := 0'));
		expect(optionWith(q, 'depends on itself around a cycle').correct).toBe(true);

		let checked = 0;
		for (const o of q.options) {
			const stated = claims(o.text);
			const use = /the use of `(\w+)` in `([^`]+)` can be replaced by (-?\d+)/.exec(o.text);
			let computed: boolean;
			if (o.text.startsWith('Right after the initialization')) {
				computed = holds(cp.initial, stated[0]);
			} else if (o.text.startsWith('With ')) {
				// the values out of the predecessors, then the value the rules are said to give
				const result = stated[stated.length - 1];
				const given = stated.slice(0, -1);
				expect(sorted(given.map((c) => c.stmt))).toEqual(
					sorted(
						cp.flow.pred[at(result.stmt)].map((p) => {
							const s = instrs[cp.flow.stmts[p]];
							return s.kind === 'branch' && s.test ? printTest(s.test) : printInstr(s);
						})
					)
				);
				computed = given.map((c) => c.value).reduce(lub, BOTTOM) === result.value;
			} else if (o.text.startsWith('When the analysis has finished, `C(')) {
				computed = holds(cp, stated[0]);
			} else if (use) {
				computed = cp.in[at(use[2])][use[1]] === Number(use[3]);
			} else {
				continue;
			}
			checked++;
			expect(computed, o.text).toBe(o.correct);
		}
		expect(checked).toBe(q.options.length - 1);
	});

	it('lub-table: the least upper bound of each row', () => {
		const q = question('global-opt-lub-table', 'fill');
		const rows = (q.code ?? '')
			.split('\n')
			.slice(1)
			.map((line) => line.trim().split(/\s+/));
		expect(rows).toHaveLength(q.blanks.length);
		for (const row of rows) {
			const mark = /^\[\[(\d+)\]\]$/.exec(row[row.length - 1]);
			if (!mark) throw new Error(`a row without a blank: ${row.join(' ')}`);
			const value = row.slice(0, -1).map(cpValue).reduce(lub, BOTTOM);
			expect(String(value), row.join(' ')).toBe(q.blanks[Number(mark[1]) - 1].answer);
		}
	});

	it('ordering-lub: the least upper bounds, the order of two constants and their upper bound', () => {
		const q = question('global-opt-ordering-lub', 'select');
		const stated = q.options.flatMap((o) => {
			const m = /^`lub \{ (\S+), (\S+) \}` = (\S+)\.$/.exec(o.text);
			return m ? [{ o, holds: lub(cpValue(m[1]), cpValue(m[2])) === cpValue(m[3]) }] : [];
		});
		expect(stated).toHaveLength(3);
		for (const { o, holds } of stated) expect(holds, o.text).toBe(o.correct);
		// a < b exactly when b is the least upper bound of the two and they differ
		expect(optionWith(q, '0 < 1 in this ordering').correct).toBe(lub(0, 1) === 1);
		// the least upper bound of 2 and 5 is ⊤, which is above both: they have an upper bound
		const upper = lub(2, 5);
		expect(lub(upper, 2) === upper && lub(upper, 5) === upper).toBe(true);
		expect(optionWith(q, 'such as 2 and 5, have no upper bound').correct).toBe(upper !== TOP);
	});

	it('liveness-straight-line: the two live sets and the dead statement', () => {
		const q = question('global-opt-liveness-straight-line', 'fill');
		expect(q.prompt).toContain('Only `e` is live after the last statement.');
		const instrs = program(q.code);
		const l = liveness(instrs, { liveOnExit: ['e'] });
		const [before, after, dead] = q.blanks;
		expect(sorted(itemsOf(before.answer))).toEqual(sorted(l.in[0]));
		expect(q.prompt).toContain('immediately after `b := d - a` is [[2]]');
		expect(sorted(itemsOf(after.answer))).toEqual(
			sorted(l.out[position(instrs, l.flow.stmts, 'b := d - a')])
		);
		const deadCode = deadAssignments(instrs, l).map((i) => printInstr(instrs[i]));
		expect(deadCode).toHaveLength(1);
		expect(sameAnswer('code', dead.answer, deadCode[0]), deadCode[0]).toBe(true);
	});

	it('liveness-loop: the variables live before and after each statement', () => {
		const q = question('global-opt-liveness-loop', 'select');
		expect(q.prompt).toContain('only `r` is live after the last statement');
		const instrs = program(q.code);
		const l = liveness(instrs, { liveOnExit: ['r'] });
		for (const o of q.options) {
			const m = /^`(\w+)` is live immediately (before|after) `([^`]+)`\.$/.exec(o.text);
			if (!m) throw new Error(`not a statement about liveness: ${o.text}`);
			const k = position(instrs, l.flow.stmts, m[3]);
			expect((m[2] === 'before' ? l.in : l.out)[k].includes(m[1]), o.text).toBe(o.correct);
		}
	});

	it('dead-code-as-written: the assignments whose variable is dead after them', () => {
		const q = question('global-opt-dead-code-as-written', 'select');
		expect(q.prompt).toContain('only `z` is live after the last statement');
		const instrs = program(q.code);
		const l = liveness(instrs, { liveOnExit: ['z'] });
		const dead = deadAssignments(instrs, l).map((i) => printInstr(instrs[i]));
		const keyed: string[] = [];
		for (const o of q.options) {
			const m = /^`([^`]+)`$/.exec(o.text);
			if (!m) throw new Error(`not a statement: ${o.text}`);
			position(instrs, l.flow.stmts, m[1]);
			expect(dead.includes(m[1]), o.text).toBe(o.correct);
			if (o.correct) keyed.push(m[1]);
		}
		// no dead statement is missing from the options
		expect(sorted(dead)).toEqual(sorted(keyed));
	});

	it('dead-after-propagation: liveness of Examples 1 and 2 before and after propagation', () => {
		const q = question('global-opt-dead-after-propagation', 'select');
		expect(q.prompt).toContain('`A` and `Y` are the only variables live at the end');
		const liveOnExit = ['A', 'Y'];
		const deadIn = (instrs: readonly TacInstr[]) =>
			deadAssignments(instrs, liveness(instrs, { liveOnExit })).map((i) => printInstr(instrs[i]));
		const propagate = (instrs: readonly TacInstr[]) =>
			applyConstants(instrs, constantPropagation(instrs)).instrs;

		const one = program(q.code);
		const l = liveness(one, { liveOnExit });
		const at = (text: string) => position(one, l.flow.stmts, text);
		expect(optionWith(q, 'In the code as shown, `X := 3` is dead code').correct).toBe(
			deadIn(one).includes('X := 3')
		);
		expect(propagate(one).map(printInstr)).toContain('A := 2 * 3');
		expect(optionWith(q, 'rewritten the last statement to `A := 2 * 3`').correct).toBe(
			deadIn(propagate(one)).includes('X := 3')
		);
		expect(optionWith(q, '`X` is live immediately after `Y := 0`').correct).toBe(
			l.out[at('Y := 0')].includes('X')
		);
		expect(optionWith(q, '`X` is live immediately before `X := 3`').correct).toBe(
			l.in[at('X := 3')].includes('X')
		);
		expect(optionWith(q, '`Y := 0` is dead code').correct).toBe(deadIn(one).includes('Y := 0'));

		// Example 2 is Example 1 with X := 4 after Y := Z + W.
		const two = program((q.code ?? '').replace('Y := Z + W', 'Y := Z + W\n  X := 4'));
		expect(printTac(two)).toBe(
			printTac(program(question('global-opt-example-two-values', 'select').code))
		);
		const neither = [two, propagate(two)].every(
			(code) => !deadIn(code).includes('X := 3') && !deadIn(code).includes('X := 4')
		);
		expect(optionWith(q, 'neither `X := 3` nor `X := 4` would be dead code').correct).toBe(neither);
	});

	it('liveness-rule-cases: rules 2 to 4 across a statement, rule 1 over the successors', () => {
		const q = question('global-opt-liveness-rule-cases', 'select');
		const across = q.options.flatMap((o) => {
			const m =
				/^`L\(x, s, in\)`, where `s` is `([^`]+)` and `L\(x, s, out\)` = (true|false)\.$/.exec(
					o.text
				);
			return m ? [{ o, s: program(m[1])[0], out: m[2] === 'true' }] : [];
		});
		expect(across).toHaveLength(q.options.length - 2);
		for (const { o, s, out } of across) {
			expect(transferLive(s, out ? ['x'] : []).includes('x'), o.text).toBe(o.correct);
		}

		// Rule 1: a statement with two successors, x live before one of them only.
		const fork = program('if a > 0 goto L1\nx := 0\ngoto L2\nL1:\nz := x\nL2:');
		const forked = liveness(fork, { liveOnExit: [] });
		const at = (text: string) => position(fork, forked.flow.stmts, text);
		expect(forked.flow.succ[at('a > 0')]).toEqual([at('x := 0'), at('z := x')]);
		expect(forked.in[at('x := 0')]).not.toContain('x');
		expect(forked.in[at('z := x')]).toContain('x');
		expect(optionWith(q, '`p` has two successors `s1` and `s2`').correct).toBe(
			forked.out[at('a > 0')].includes('x')
		);

		// Rule 1: y := x + 1 with one successor, before which x is not live.
		const line = program('y := x + 1\nx := 0');
		const lined = liveness(line, { liveOnExit: [] });
		expect(lined.flow.succ[0]).toEqual([1]);
		expect(lined.in[1]).not.toContain('x');
		expect(optionWith(q, '`p` is `y := x + 1` and its only successor').correct).toBe(
			lined.out[0].includes('x')
		);
	});

	it('loop-passes-trace: the values after each pass and the number of passes', () => {
		const q = question('global-opt-loop-passes-trace', 'fill');
		const instrs = program(q.code);
		// The engine visits the statements as the prompt says: first to last, in before out,
		// pass after pass, the last pass changing nothing.
		const cp = constantPropagation(instrs, { vars: ['Y'] });
		const after = (pass: number) => constPropAt(cp, cp.steps.filter((s) => s.pass <= pass).length);
		const branch = position(instrs, cp.flow.stmts, 'if Y > N goto L2');
		const add = position(instrs, cp.flow.stmts, 'Y := Y + X');
		expect(q.prompt).toContain(
			'After the first pass, `C(Y, if Y > N goto L2, in)` = [[1]] and `C(Y, Y := Y + X, out)` = [[2]].'
		);
		expect(q.prompt).toContain('After the second pass, `C(Y, if Y > N goto L2, in)` = [[3]].');
		const [first, second, third, passes] = q.blanks;
		expect(String(after(1).in[branch].Y)).toBe(first.answer);
		expect(String(after(1).out[add].Y)).toBe(second.answer);
		expect(String(after(2).in[branch].Y)).toBe(third.answer);
		expect(String(cp.passes)).toBe(passes.answer);
	});

	it('transfer-table: rules 5 to 8 on each row', () => {
		const q = question('global-opt-transfer-table', 'fill');
		const rows = (q.code ?? '').split('\n').slice(1);
		expect(rows).toHaveLength(q.blanks.length);
		for (const row of rows) {
			const m = /^(.+?)\s{2,}(\S+)\s+\[\[(\d+)\]\]$/.exec(row);
			if (!m) throw new Error(`not a row of the table: ${row}`);
			const [s] = program(m[1]);
			const out = transferConst(s, 'x', cpValue(m[2])).value;
			expect(String(out), row).toBe(q.blanks[Number(m[3]) - 1].answer);
		}
	});

	it('using-information: the use that is replaced and the value after the statement', () => {
		const q = question('global-opt-using-information', 'select');
		expect(q.prompt).toContain('`X := X + Y`, it reports `C(X, s, in)` = 3 and `C(Y, s, in)` = ⊤');
		// A program in which the statement has these values before it.
		const instrs = program('X := 3\nX := X + Y');
		const cp = constantPropagation(instrs);
		expect(cp.in[1]).toEqual({ X: 3, Y: TOP });
		const rewritten = printInstr(applyConstants(instrs, cp).instrs[1]);
		expect(optionWith(q, 'can be replaced by 3, which gives `X := 3 + Y`').correct).toBe(
			rewritten === 'X := 3 + Y'
		);
		expect(optionWith(q, '`C(X, s, out)` = 3').correct).toBe(cp.out[1].X === 3);
		expect(optionWith(q, 'The use of `Y` in `s` can be replaced by a constant').correct).toBe(
			typeof cp.in[1].Y === 'number'
		);
	});

	it('live-and-dead: which of the two values of X is live', () => {
		const q = question('global-opt-live-and-dead', 'choice');
		const instrs = program(q.code);
		// The slide names nothing live at the end; Y, the last variable assigned, is taken.
		const l = liveness(instrs, { liveOnExit: ['Y'] });
		// A value is live when its variable is live right after the assignment.
		const live = (stmt: string) => l.out[position(instrs, l.flow.stmts, stmt)].includes('X');
		for (const o of q.options) {
			const both = /^Both values are (live|dead)/.exec(o.text);
			const stated = both
				? ['X := 3', 'X := 4'].map((stmt) => [stmt, both[1]])
				: [...o.text.matchAll(/`(X := \d)` assigns is (live|dead)/g)].map((m) => [m[1], m[2]]);
			expect(stated, o.text).toHaveLength(2);
			const holds = stated.every(([stmt, state]) => live(stmt) === (state === 'live'));
			expect(holds, o.text).toBe(o.correct);
		}
	});
});
