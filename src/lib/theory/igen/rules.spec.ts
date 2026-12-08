import { describe, expect, it } from 'vitest';
import { generate, type IgenOptions, type IgenResult, type RuleId } from './igen';
import { parseSource } from './parse';
import { callRuleCard, lineText, ruleBindings, ruleCard } from './rules';

function translate(source: string, options: Partial<IgenOptions> = {}): IgenResult {
	const r = parseSource(source);
	expect(r.diagnostics).toEqual([]);
	return generate(r.program!, options);
}

const card = (rule: RuleId, source?: string) => {
	const e = source ? parseSource(source).program!.exprs[0] : null;
	const c = ruleCard(rule, e);
	return [c.header, ...c.lines.map((l) => `    ${l}`)];
};

describe('ruleCard: the rules as the slides write them', () => {
	it('slide 12: literal, variable, binary operator', () => {
		expect(card('int')).toEqual(['igen(c, t) =', '    emit(t := c)']);
		expect(card('var')).toEqual(['igen(x, t) =', '    emit(t := x)']);
		expect(card('binary', 'a + b')).toEqual([
			'igen(e1 + e2, t) =',
			'    t1 = new_temp()',
			'    t2 = new_temp()',
			'    igen(e1, t1)',
			'    igen(e2, t2)',
			'    emit(t := t1 + t2)'
		]);
		expect(card('binary', 'a < b').at(-1)).toBe('    emit(t := t1 < t2)');
		expect(ruleCard('binary', null).slide).toBe(12);
	});

	it('slide 15: assignment', () => {
		expect(card('assign')).toEqual([
			'igen(e1 := e2, t) =',
			'    t_val = new_temp()',
			'    t_addr = new_temp()',
			'    igen(e2, t_val)',
			'    igen_addr(e1, t_addr)',
			'    emit(*t_addr := t_val)',
			'    emit(t := t_val)'
		]);
		const v = ruleCard('assign-var', null);
		expect(v.slide).toBeNull();
		expect(v.note).toContain('slide 15');
	});

	it('slides 16–17: array read and write destination', () => {
		expect(card('index')).toEqual([
			'igen(e1[e2], t) =',
			'    t1 = new_temp(); t2 = new_temp()',
			'    t3 = new_temp(); t4 = new_temp()',
			'    igen(e1, t1)              # base address',
			'    igen(e2, t2)',
			'    emit(t3 := t2 * S)',
			'    emit(t4 := t1 + t3)       # effective address',
			'    emit(t := *t4)'
		]);
		expect(card('addr')).toEqual([
			'igen_addr(e1[e2], t) =',
			'    t1 = new_temp(); t2 = new_temp()',
			'    t3 = new_temp()',
			'    igen(e1, t1)',
			'    igen(e2, t2)',
			'    emit(t3 := t2 * S)',
			'    emit(t := t1 + t3)      # Address only!'
		]);
	});

	it('slide 18: conditionals, and the form without else', () => {
		expect(card('if')).toEqual([
			'igen(if e1 then e2 else e3, t) =',
			'    t1 = new_temp()',
			'    L_false = new_label()',
			'    L_end = new_label()',
			'    igen(e1, t1)',
			'    emit(if t1 == 0 goto L_false)',
			'    igen(e2, t)',
			'    emit(goto L_end)',
			'    emit(L_false:)',
			'    igen(e3, t)',
			'    emit(L_end:)'
		]);
		const short = ruleCard('if', parseSource('if a then b').program!.exprs[0]);
		expect(short.header).toBe('igen(if e1 then e2, t) =');
		expect(short.lines).not.toContain('igen(e3, t)');
		expect(short.note).toBe('Without else: nothing is emitted between L_false: and L_end:.');
	});

	it('slides 19–20: top-test and loop inversion', () => {
		expect(card('while')).toEqual([
			'igen(while e1 do e2, t) =',
			'    t1 = new_temp()',
			'    t2 = new_temp()',
			'    L_test = new_label()',
			'    L_exit = new_label()',
			'    emit(L_test:)',
			'    igen(e1, t1)',
			'    emit(if t1 == 0 goto L_exit)',
			'    igen(e2, t2)',
			'    emit(goto L_test)',
			'    emit(L_exit:)',
			'    emit(t := 0)         # 0 represents void'
		]);
		expect(card('while-inverted')).toEqual([
			'igen(while e1 do e2, t) =',
			'    t1 = new_temp()',
			'    t2 = new_temp()',
			'    L_body = new_label()',
			'    L_test = new_label()',
			'    emit(goto L_test)',
			'    emit(L_body:)',
			'    igen(e2, t2)',
			'    emit(L_test:)',
			'    igen(e1, t1)',
			'    emit(if t1 != 0 goto L_body)',
			'    emit(t := 0)'
		]);
		expect([ruleCard('while', null).slide, ruleCard('while-inverted', null).slide]).toEqual([
			19, 20
		]);
	});

	it('slide 21: calls, written for the number of arguments', () => {
		expect(card('call', 'f(x + 1, y)')).toEqual([
			'igen(call f(e1, e2), t) =',
			'    t1 = new_temp(); t2 = new_temp()',
			'    igen(e1, t1)',
			'    igen(e2, t2)',
			'    emit(param t1)',
			'    emit(param t2)',
			'    emit(t := call f, 2)'
		]);
		expect(card('call', 'g()')).toEqual(['igen(call g(), t) =', '    emit(t := call g, 0)']);
	});

	it('the rules the decks do not give', () => {
		expect(card('unary')).toEqual([
			'igen(-e1, t) =',
			'    t1 = new_temp()',
			'    igen(e1, t1)',
			'    emit(t := -t1)'
		]);
		expect(card('block', '{ a; b; c }')).toEqual([
			'igen({ e1; e2; e3 }, t) =',
			'    t1 = new_temp()',
			'    igen(e1, t1)',
			'    t2 = new_temp()',
			'    igen(e2, t2)',
			'    igen(e3, t)'
		]);
		expect(card('program')).toEqual([
			'for each expression e of the program:',
			'    t = new_temp()',
			'    igen(e, t)'
		]);
		for (const rule of ['unary', 'block', 'program', 'assign-var'] as const) {
			expect(ruleCard(rule, null).slide).toBeNull();
		}
	});
});

describe('the trace follows the rules', () => {
	const programs = [
		'x + y * z',
		'x := x + 1',
		'a[i] := a[i] + b[j]',
		'if a < b then a else b',
		'if c then x := 1',
		'while i < n do i := i + 1',
		'f(x + 1, y)',
		'g()',
		'-x + { a; b := 1; c }',
		'x + (x := 5)',
		'i := 0\nwhile i < n do { s := s + a[i]; i := i + 1 }'
	];
	const modes: Partial<IgenOptions>[] = [
		{ mode: 'rules' },
		{ mode: 'direct' },
		{ mode: 'rules', loop: 'inverted' },
		{ mode: 'direct', loop: 'inverted' }
	];

	it.each(programs)('%s: every line is a line of its rule, of the same kind', (source) => {
		for (const options of modes) {
			const r = translate(source, options);
			for (const line of r.lines) {
				const c = callRuleCard(r, line.owner);
				const text = c.lines[line.ruleLine];
				expect(text, `${source} ${lineText(r, line)}`).toBeDefined();
				switch (line.kind) {
					case 'call': {
						const fn = r.calls[line.call].fn;
						expect(text).toMatch(new RegExp(`^${fn}\\(`));
						break;
					}
					case 'temp':
						// Operands in place name a temporary at its first emit.
						expect(text).toMatch(options.mode === 'direct' ? /^emit\(/ : /new_temp\(\)/);
						break;
					case 'label':
						expect(text).toContain(`${line.meta} = new_label()`);
						break;
					case 'emit':
						expect(text).toMatch(/^emit\(/);
						break;
				}
			}
		}
	});

	it('marks every line of a rule in order, each once (rules)', () => {
		const r = translate('a[i] := a[i] + b[j]');
		for (const c of r.calls) {
			const card = callRuleCard(r, c.id);
			const own = r.lines.filter((l) => l.owner === c.id).map((l) => l.ruleLine);
			// Two new_temp() share a line of slides 16 and 17.
			expect([...new Set(own)]).toEqual(card.lines.map((_, i) => i));
			expect(own).toEqual([...own].sort((a, b) => a - b));
		}
	});
});

describe('ruleBindings', () => {
	it('gives the expressions, the temporaries and the labels of a call', () => {
		const r = translate('x + y * z');
		expect(ruleBindings(r, 0)).toEqual([
			{ name: 'e1', value: 'x' },
			{ name: 'e2', value: 'y * z' },
			{ name: 't', value: 't1', inPlace: false },
			{ name: 't1', value: 't2', inPlace: false },
			{ name: 't2', value: 't3', inPlace: false }
		]);
		expect(ruleBindings(r, null, 0)).toEqual([
			{ name: 'e', value: 'x + y * z' },
			{ name: 't', value: 't1', inPlace: false }
		]);
		expect(ruleBindings(r, null)).toEqual([]);
	});

	it('marks temporaries that stand in place for operands', () => {
		const r = translate('x + y * z', { mode: 'direct' });
		expect(ruleBindings(r, 0)).toEqual([
			{ name: 'e1', value: 'x' },
			{ name: 'e2', value: 'y * z' },
			{ name: 't', value: 't2', inPlace: false },
			{ name: 't1', value: 'x', inPlace: true },
			{ name: 't2', value: 't1', inPlace: false }
		]);
		const a = translate('x := x + 1', { mode: 'direct' });
		expect(ruleBindings(a, 0)).toEqual([
			{ name: 'x', value: 'x' },
			{ name: 'e2', value: 'x + 1' },
			{ name: 't', value: 'x', inPlace: true },
			{ name: 't_val', value: 'x', inPlace: false }
		]);
	});

	it('gives S, the labels and the literal of the other rules', () => {
		const r = translate('a[1] := if c then 2 else 3');
		const assign = ruleBindings(r, 0).map((b) => `${b.name}=${b.value}`);
		expect(assign).toEqual(['e1=a[1]', 'e2=if c then 2 else 3', 't=t1', 't_val=t2', 't_addr=t3']);
		const branch = r.calls.find((c) => c.rule === 'if')!;
		expect(ruleBindings(r, branch.id).map((b) => `${b.name}=${b.value}`)).toEqual([
			'e1=c',
			'e2=2',
			'e3=3',
			't=t2',
			't1=t4',
			'L_false=L1',
			'L_end=L2'
		]);
		const addr = r.calls.find((c) => c.fn === 'igen_addr')!;
		expect(ruleBindings(r, addr.id).at(-1)).toEqual({ name: 'S', value: '4' });
		const literal = r.calls.find((c) => c.rule === 'int')!;
		expect(ruleBindings(r, literal.id)[0]).toEqual({ name: 'c', value: '2' });
	});
});

describe('lineText', () => {
	it('writes each line with its values', () => {
		const r = translate('a[i] := 1', { mode: 'rules' });
		expect(r.lines.map((l) => lineText(r, l))).toEqual([
			't1 = new_temp()',
			'igen(a[i] := 1, t1)',
			't2 = new_temp()',
			't3 = new_temp()',
			'igen(1, t2)',
			'emit(t2 := 1)',
			'igen_addr(a[i], t3)',
			't4 = new_temp()',
			't5 = new_temp()',
			't6 = new_temp()',
			'igen(a, t4)',
			'emit(t4 := a)',
			'igen(i, t5)',
			'emit(t5 := i)',
			'emit(t6 := t5 * 4)',
			'emit(t3 := t4 + t6)',
			'emit(*t3 := t2)',
			'emit(t1 := t2)'
		]);
	});

	it('writes labels and in-place targets', () => {
		const r = translate('while c do x', { mode: 'direct' });
		expect(r.lines.map((l) => lineText(r, l))).toEqual([
			'igen(while c do x, 0)',
			'L1 = new_label()',
			'L2 = new_label()',
			'emit(L1:)',
			'igen(c, c)',
			'emit(if c == 0 goto L2)',
			'igen(x, x)',
			'emit(goto L1)',
			'emit(L2:)'
		]);
	});
});
