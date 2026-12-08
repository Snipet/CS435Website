import { describe, expect, it } from 'vitest';
import { parseTac, printInstr, printTac } from '../tac/parse';
import type { TacInstr } from '../tac/types';
import {
	codeSize,
	generate,
	isInPlace,
	placeText,
	ruleOf,
	type IgenOptions,
	type IgenResult
} from './igen';
import { MAX_NODES, parseSource } from './parse';

function translate(source: string, options: Partial<IgenOptions> = {}): IgenResult {
	const r = parseSource(source);
	expect(r.diagnostics).toEqual([]);
	return generate(r.program!, options);
}

/** The code, one instruction per line, as printTac writes it. */
const code = (source: string, options: Partial<IgenOptions> = {}) =>
	printTac(translate(source, options).instrs);

const rules = (source: string, options: Partial<IgenOptions> = {}) =>
	code(source, { ...options, mode: 'rules' });
const direct = (source: string, options: Partial<IgenOptions> = {}) =>
	code(source, { ...options, mode: 'direct' });

const lines = (...l: string[]) => l.join('\n');

describe('Code Generation, slides 12–13: x + y * z', () => {
	it('gives the code of slide 13 with operands in place', () => {
		expect(direct('x + y * z')).toBe(lines('t1 := y * z', 't2 := x + t1'));
	});

	it('gives the longer code of the rules, numbered in new_temp() order', () => {
		// t1 for the expression, t2 and t3 for x and y * z, t4 and t5 for y and z.
		expect(rules('x + y * z')).toBe(
			lines('t2 := x', 't4 := y', 't5 := z', 't3 := t4 * t5', 't1 := t2 + t3')
		);
	});

	it('emits t := c and t := x (slide 12)', () => {
		expect(rules('5')).toBe('t1 := 5');
		expect(rules('x')).toBe('t1 := x');
		expect(direct('5')).toBe('');
		expect(direct('x')).toBe('');
	});
});

describe('Code Generation, slides 14–15: assignments', () => {
	it('x := x + 1', () => {
		expect(rules('x := x + 1')).toBe(
			lines('t3 := x', 't4 := 1', 't2 := t3 + t4', 'x := t2', 't1 := t2')
		);
		expect(direct('x := x + 1')).toBe('x := x + 1');
	});

	it('an array element: *t_addr := t_val, then t := t_val', () => {
		expect(rules('a[i] := y')).toBe(
			lines(
				't2 := y',
				't4 := a',
				't5 := i',
				't6 := t5 * 4',
				't3 := t4 + t6',
				'*t3 := t2',
				't1 := t2'
			)
		);
		expect(direct('a[i] := y')).toBe(lines('t1 := i * 4', 't2 := a + t1', '*t2 := y'));
	});

	it('evaluates e2 before the address of e1, as the rule orders them', () => {
		const r = translate('a[i] := a[j]');
		const calls = r.calls.map((c) => `${c.fn} ${c.rule}`);
		expect(calls.slice(0, 3)).toEqual(['igen assign', 'igen index', 'igen var']);
		expect(calls).toContain('igen_addr addr');
		expect(calls.indexOf('igen_addr addr')).toBeGreaterThan(calls.indexOf('igen index'));
	});
});

describe('Code Generation, slides 16–17: array elements', () => {
	it('reads an element with t3 := t2 * S, t4 := t1 + t3, t := *t4', () => {
		expect(rules('a[i]')).toBe(
			lines('t2 := a', 't3 := i', 't4 := t3 * 4', 't5 := t2 + t4', 't1 := *t5')
		);
		expect(direct('a[i]')).toBe(lines('t1 := i * 4', 't2 := a + t1', 't3 := *t2'));
	});

	it('uses the element size S that is set', () => {
		expect(direct('a[i]', { size: 8 })).toBe(lines('t1 := i * 8', 't2 := a + t1', 't3 := *t2'));
		expect(rules('a[i] := 0', { size: 1 })).toContain('t6 := t5 * 1');
	});

	it('computes only the address for an element that is written (slide 17)', () => {
		const r = translate('a[i] := a[i] + b[j]', { mode: 'direct' });
		expect(printTac(r.instrs)).toBe(
			lines(
				't1 := i * 4',
				't2 := a + t1',
				't3 := *t2',
				't4 := j * 4',
				't5 := b + t4',
				't6 := *t5',
				't7 := t3 + t6',
				't8 := i * 4',
				't9 := a + t8',
				'*t9 := t7'
			)
		);
		const addr = r.calls.find((c) => c.fn === 'igen_addr')!;
		expect(r.instrs.slice(addr.first, addr.end).map(printInstr)).toEqual([
			't8 := i * 4',
			't9 := a + t8'
		]);
	});
});

describe('Code Generation, slide 18: if-then-else', () => {
	it('branches to L_false on 0 and joins at L_end', () => {
		expect(rules('if a < b then a else b')).toBe(
			lines(
				'  t3 := a',
				'  t4 := b',
				'  t2 := t3 < t4',
				'  if t2 == 0 goto L1',
				'  t1 := a',
				'  goto L2',
				'L1:',
				'  t1 := b',
				'L2:'
			)
		);
		expect(direct('if a < b then a else b')).toBe(
			lines(
				'  t1 := a < b',
				'  if t1 == 0 goto L1',
				'  t2 := a',
				'  goto L2',
				'L1:',
				'  t2 := b',
				'L2:'
			)
		);
	});

	it('emits nothing between L_false: and L_end: without else', () => {
		expect(direct('if c then x := 1')).toBe(
			lines('  if c == 0 goto L1', '  x := 1', '  t1 := x', '  goto L2', 'L1:', 'L2:')
		);
	});

	it('numbers the labels in new_label() order: an outer if before the if in its branch', () => {
		const text = direct('if a then (if b then 1 else 2) else 3');
		expect(text.split('\n').filter((l) => l.endsWith(':'))).toEqual(['L3:', 'L4:', 'L1:', 'L2:']);
	});
});

describe('Code Generation, slides 19–20: while', () => {
	const source = 'while i < n do i := i + 1';

	it('naive top-test: two branches per iteration, then t := 0', () => {
		expect(rules(source)).toBe(
			lines(
				'L1:',
				'  t4 := i',
				'  t5 := n',
				'  t2 := t4 < t5',
				'  if t2 == 0 goto L2',
				'  t7 := i',
				'  t8 := 1',
				'  t6 := t7 + t8',
				'  i := t6',
				'  t3 := t6',
				'  goto L1',
				'L2:',
				'  t1 := 0'
			)
		);
		expect(direct(source)).toBe(
			lines('L1:', '  t1 := i < n', '  if t1 == 0 goto L2', '  i := i + 1', '  goto L1', 'L2:')
		);
	});

	it('loop inversion: goto L_test, the body, the test and if t1 != 0 goto L_body', () => {
		expect(rules(source, { loop: 'inverted' })).toBe(
			lines(
				'  goto L2',
				'L1:',
				'  t5 := i',
				'  t6 := 1',
				'  t4 := t5 + t6',
				'  i := t4',
				'  t3 := t4',
				'L2:',
				'  t7 := i',
				'  t8 := n',
				'  t2 := t7 < t8',
				'  if t2 != 0 goto L1',
				'  t1 := 0'
			)
		);
		expect(direct(source, { loop: 'inverted' })).toBe(
			lines('  goto L2', 'L1:', '  i := i + 1', 'L2:', '  t1 := i < n', '  if t1 != 0 goto L1')
		);
	});

	it('takes one branch per iteration when inverted and two in the top-test form', () => {
		const branches = (r: IgenResult, from: string) => {
			// The instructions of one iteration: from the body label to the jump back.
			const instrs = r.instrs;
			const start = instrs.findIndex((i) => i.kind === 'label' && i.name === from);
			return instrs.slice(start).filter((i) => i.kind === 'branch' || i.kind === 'goto');
		};
		const top = translate(source, { mode: 'direct' });
		expect(branches(top, 'L1').map(printInstr)).toEqual(['if t1 == 0 goto L2', 'goto L1']);
		const inverted = translate(source, { mode: 'direct', loop: 'inverted' });
		expect(branches(inverted, 'L1').map(printInstr)).toEqual(['if t1 != 0 goto L1']);
	});
});

describe('Code Generation, slide 21: calls', () => {
	it('param t1 … param tn, then t := call f, n', () => {
		expect(rules('f(x + 1, y)')).toBe(
			lines(
				't4 := x',
				't5 := 1',
				't2 := t4 + t5',
				't3 := y',
				'param t2',
				'param t3',
				't1 := call f, 2'
			)
		);
		expect(direct('f(x + 1, y)')).toBe(
			lines('t1 := x + 1', 'param t1', 'param y', 't2 := call f, 2')
		);
	});

	it('calls a function without arguments', () => {
		expect(rules('f()')).toBe('t1 := call f, 0');
		expect(direct('g() + 1')).toBe(lines('t1 := call g, 0', 't2 := t1 + 1'));
	});
});

describe('the rest of the language', () => {
	it('unary minus: t1 = new_temp(); igen(e, t1); emit(t := -t1)', () => {
		expect(rules('-x')).toBe(lines('t2 := x', 't1 := -t2'));
		expect(direct('-(x + 1)')).toBe(lines('t1 := x + 1', 't2 := -t1'));
		// A constant's sign is part of the constant.
		expect(rules('-3')).toBe('t1 := -3');
	});

	it('comparisons and the other operators', () => {
		expect(direct('a % b != c / d')).toBe(lines('t1 := a % b', 't2 := c / d', 't3 := t1 != t2'));
		expect(direct('a - b - c')).toBe(lines('t1 := a - b', 't2 := t1 - c'));
	});

	it('a block: each expression but the last into a new temporary, the last into t', () => {
		expect(rules('{ x := 1; y }')).toBe(lines('t3 := 1', 'x := t3', 't2 := t3', 't1 := y'));
		expect(direct('{ x := 1; y }')).toBe('x := 1');
		expect(direct('y := { x := 1; x + 2 }')).toBe(lines('x := 1', 'y := x + 2'));
	});

	it('translates each expression of the program with igen(e, t) for a new t', () => {
		expect(rules('x := 1\ny := x')).toBe(
			lines('t2 := 1', 'x := t2', 't1 := t2', 't4 := x', 'y := t4', 't3 := t4')
		);
		expect(direct('x := 1; y := x')).toBe(lines('x := 1', 'y := x'));
	});
});

describe('operands in place', () => {
	it('numbers temporaries in the order their instructions are emitted', () => {
		const r = translate('(a + b) * (c + d)', { mode: 'direct' });
		expect(printTac(r.instrs)).toBe(lines('t1 := a + b', 't2 := c + d', 't3 := t1 * t2'));
		// The rules number them in new_temp() order instead.
		expect(rules('(a + b) * (c + d)')).toBe(
			lines(
				't4 := a',
				't5 := b',
				't2 := t4 + t5',
				't6 := c',
				't7 := d',
				't3 := t6 + t7',
				't1 := t2 * t3'
			)
		);
	});

	it('writes the variable of an assignment directly, also in branches', () => {
		expect(direct('x := y')).toBe('x := y');
		expect(direct('x := a[i]')).toBe(lines('t1 := i * 4', 't2 := a + t1', 'x := *t2'));
		expect(direct('m := if a < b then a else b')).toBe(
			lines(
				'  t1 := a < b',
				'  if t1 == 0 goto L1',
				'  m := a',
				'  goto L2',
				'L1:',
				'  m := b',
				'L2:'
			)
		);
		expect(direct('x := f(x)')).toBe(lines('param x', 'x := call f, 1'));
	});

	it('emits no x := x', () => {
		expect(direct('x := x')).toBe('');
		expect(rules('x := x')).toBe(lines('t2 := x', 'x := t2', 't1 := t2'));
	});

	it('copies a variable that a later operand assigns', () => {
		const r = translate('x + (x := 5)', { mode: 'direct' });
		expect(printTac(r.instrs)).toBe(lines('t1 := x', 'x := 5', 't2 := t1 + x'));
		const copy = r.lines.find((l) => l.kind === 'emit' && l.copy);
		expect(copy && copy.kind === 'emit' && printInstr(r.instrs[copy.instr])).toBe('t1 := x');
		expect(direct('f(x, x := 1)')).toBe(
			lines('t1 := x', 'x := 1', 'param t1', 'param x', 't2 := call f, 2')
		);
		// A variable assigned earlier is read as it is.
		expect(direct('(x := 5) + x')).toBe(lines('x := 5', 't1 := x + x'));
		expect(direct('x + (y := 5)')).toBe(lines('y := 5', 't1 := x + y'));
	});

	it('uses fewer temporaries and instructions than the rules (slide 22)', () => {
		const program = 'i := 0\nwhile i < n do { s := s + a[i]; i := i + 1 }';
		const a = codeSize(translate(program, { mode: 'rules' }));
		const b = codeSize(translate(program, { mode: 'direct' }));
		expect(b.temps).toBeLessThan(a.temps);
		expect(b.instrs).toBeLessThan(a.instrs);
		expect(a.labels).toBe(b.labels);
	});
});

describe('the code is three-address code', () => {
	const programs = [
		'x + y * z',
		'x := x + 1',
		'a[i] := a[i] + b[j]',
		'if a < b then a else b',
		'while i < n do i := i + 1',
		'f(x + 1, y)',
		'i := 0\nwhile i < n do { s := s + a[i]; i := i + 1 }\nif s > 100 then s := 100\nprint(s, -s)',
		'x + (x := 5)',
		'a[a[i]] := -a[j] * (b := f(1, g()))'
	];

	it.each(programs.flatMap((p) => [[p, 'rules'] as const, [p, 'direct'] as const]))(
		'%s (%s) prints and reads back',
		(source, mode) => {
			for (const loop of ['top-test', 'inverted'] as const) {
				const r = translate(source, { mode, loop });
				if (r.instrs.length === 0) continue;
				const text = printTac(r.instrs);
				const back = parseTac(text);
				expect(back.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
				expect(back.program!.instrs.map(printInstr)).toEqual(r.instrs.map(printInstr));
			}
		}
	);

	it('emits each instruction from one call, the calls covering ranges of the code', () => {
		for (const source of programs) {
			for (const mode of ['rules', 'direct'] as const) {
				const r = translate(source, { mode });
				expect(r.emitter).toHaveLength(r.instrs.length);
				r.emitter.forEach((c, i) => expect(r.calls[c].emits).toContain(i));
				for (const c of r.calls) {
					for (const i of c.emits) expect(i >= c.first && i < c.end).toBe(true);
					if (c.parent !== null) {
						const p = r.calls[c.parent];
						expect(c.first >= p.first && c.end <= p.end).toBe(true);
						expect(c.depth).toBe(p.depth + 1);
					} else expect(c.depth).toBe(0);
				}
			}
		}
	});
});

describe('the trace', () => {
	it('has one line per step of a rule, in order, for slide 13', () => {
		const r = translate('x + y * z');
		const text = r.lines.map((l) => {
			const pad = '  '.repeat(l.depth);
			switch (l.kind) {
				case 'call': {
					const c = r.calls[l.call];
					return `${pad}${c.fn}(${c.rule}, ${placeText(r, c.target)})`;
				}
				case 'temp':
					return `${pad}${r.temps[l.temp].name} = new_temp()`;
				case 'label':
					return `${pad}${l.name} = new_label()`;
				case 'emit':
					return `${pad}emit(${printInstr(r.instrs[l.instr])})`;
			}
		});
		expect(text).toEqual([
			't1 = new_temp()',
			'igen(binary, t1)',
			'  t2 = new_temp()',
			'  t3 = new_temp()',
			'  igen(var, t2)',
			'    emit(t2 := x)',
			'  igen(binary, t3)',
			'    t4 = new_temp()',
			'    t5 = new_temp()',
			'    igen(var, t4)',
			'      emit(t4 := y)',
			'    igen(var, t5)',
			'      emit(t5 := z)',
			'    emit(t3 := t4 * t5)',
			'  emit(t1 := t2 + t3)'
		]);
		// Cumulative counts: the code grows one instruction per emit.
		expect(r.lines.map((l) => l.emitted)).toEqual([0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 3, 4, 5]);
		expect(r.lines.at(-1)!.started).toBe(r.calls.length);
	});

	it('names a temporary right before its first instruction with operands in place', () => {
		const r = translate('x + y * z', { mode: 'direct' });
		const kinds = r.lines.map((l) => (l.kind === 'temp' ? `temp ${r.temps[l.temp].name}` : l.kind));
		expect(kinds).toEqual([
			'call',
			'call',
			'call',
			'call',
			'call',
			'temp t1',
			'emit',
			'temp t2',
			'emit'
		]);
		const inPlace = r.calls.filter((c) => isInPlace(r, c.target));
		expect(inPlace.map((c) => placeText(r, c.target))).toEqual(['x', 'y', 'z']);
		expect(r.tempCount).toBe(2);
		expect(r.temps.filter((t) => t.name === null).map((t) => t.meta)).toEqual(['t1', 't1', 't2']);
	});

	it('marks the line of the rule each step is on', () => {
		const r = translate('while i < n do i := i + 1');
		const w = r.calls[0];
		expect(w.rule).toBe('while');
		const own = r.lines.filter((l) => l.owner === w.id).map((l) => l.ruleLine);
		expect(own).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
		expect(w.labels).toEqual([
			{ meta: 'L_test', name: 'L1' },
			{ meta: 'L_exit', name: 'L2' }
		]);
	});

	it('records the call that translates each node', () => {
		const r = translate('x := a[i]');
		const nodes = r.program.nodes.map((n) => n.kind);
		expect(nodes).toEqual(['assign', 'var', 'index', 'var', 'var']);
		// The variable assigned is written by the assignment's rule, not translated on its own.
		expect(r.callOf[1]).toBeNull();
		for (const id of [0, 2, 3, 4]) expect(r.calls[r.callOf[id]!].node).toBe(id);
	});
});

describe('generate', () => {
	it('falls back to S = 4 for a size that is not a positive integer', () => {
		const r = translate('a[i]', { size: 0 });
		expect(r.options.size).toBe(4);
		// Options left undefined take their defaults.
		const d = translate('a[i]', { mode: undefined, size: undefined, loop: undefined });
		expect(d.options).toEqual({ mode: 'rules', size: 4, loop: 'top-test' });
	});

	it('picks the rule of each expression', () => {
		const p = parseSource('a[i] := x := while c do -f(1)').program!;
		expect(p.nodes.map((n) => ruleOf(n, { loop: 'inverted' }))).toEqual([
			'assign',
			'index',
			'var',
			'var',
			'assign-var',
			'var',
			'while-inverted',
			'var',
			'unary',
			'call',
			'int'
		]);
	});

	it('handles the largest programs the parser takes', () => {
		// 11 nodes a line: 495 nodes, under MAX_NODES.
		const source = Array.from({ length: 45 }, (_, i) => `a[${i}] := b[${i}] + c * d`).join('\n');
		expect(parseSource(source).program!.nodes.length).toBeLessThanOrEqual(MAX_NODES);
		const r = translate(source);
		expect(r.instrs.length).toBeGreaterThan(600);
		expect(r.lines.length).toBeLessThan(3000);
		// t1 for the line, t_val and t_addr, t4 and t5 for the operands of +, t6 for b.
		const asText = (i: TacInstr) => printInstr(i);
		expect(asText(r.instrs[0])).toBe('t6 := b');
	});
});
