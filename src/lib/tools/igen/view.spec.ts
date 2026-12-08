import { describe, expect, it } from 'vitest';
import { generate, parseSource, type IgenOptions, type SourceProgram } from '$lib/theory/igen';
import { rowKey } from './listing';
import {
	DEFAULTS,
	IN_PLACE_CHANGES,
	RULE_TITLES,
	astView,
	callOfNode,
	codeMarks,
	focusOf,
	highlightSource,
	modeSizes,
	nodeLabel,
	parents,
	reachedAt,
	stepCaption
} from './view';

function program(source: string): SourceProgram {
	const { program, diagnostics } = parseSource(source);
	expect(diagnostics).toEqual([]);
	return program!;
}
const run = (source: string, options: Partial<IgenOptions> = {}) =>
	generate(program(source), options);

// x + y * z with the rules: 15 lines, 5 instructions.
//  0 t1 = new_temp()            program
//  1 igen(x + y * z, t1)        call 0, node 0 (+)
//  2 t2 = new_temp()  3 t3 = new_temp()
//  4 igen(x, t2)                call 1, node 1 (x)   5 emit(t2 := x)
//  6 igen(y * z, t3)            call 2, node 2 (*)
//  7 t4 = new_temp()  8 t5 = new_temp()
//  9 igen(y, t4)                call 3              10 emit(t4 := y)
// 11 igen(z, t5)                call 4              12 emit(t5 := z)
// 13 emit(t3 := t4 * t5)        14 emit(t1 := t2 + t3)
const slide13 = run('x + y * z');

describe('the AST', () => {
	it('labels nodes by value, name or operator', () => {
		const p = program('f(a[i], -x, y := 2, if c then { 1 } else 0, while c do c)');
		expect(p.nodes.map(nodeLabel)).toEqual([
			'f( )',
			'[ ]',
			'a',
			'i',
			'-',
			'x',
			':=',
			'y',
			'2',
			'if',
			'c',
			'{ }',
			'1',
			'0',
			'while',
			'c',
			'c'
		]);
	});

	it('draws one expression as its own tree, with the path of each node', () => {
		const view = astView(slide13.program);
		expect(view.tree).toEqual({
			symbol: '+',
			terminal: false,
			children: [
				{ symbol: 'x', terminal: true, children: [] },
				{
					symbol: '*',
					terminal: false,
					children: [
						{ symbol: 'y', terminal: true, children: [] },
						{ symbol: 'z', terminal: true, children: [] }
					]
				}
			]
		});
		expect(view.paths).toEqual([[], [0], [1], [1, 0], [1, 1]]);
		expect(view.ids.get('')).toBe(0);
		expect(view.ids.get('1.0')).toBe(3);
	});

	it('hangs several expressions under a root that is no node', () => {
		const view = astView(program('x := 1\nx'));
		expect(view.tree.symbol).toBe('program');
		expect(view.tree.children.map((c) => c.symbol)).toEqual([':=', 'x']);
		expect(view.paths).toEqual([[0], [0, 0], [0, 1], [1]]);
		expect(view.ids.has('')).toBe(false);
	});

	it('knows the parent of each node', () => {
		expect(parents(slide13.program)).toEqual([null, 0, 0, 2, 2]);
	});
});

describe('calls and steps of nodes', () => {
	it('finds the call of a node, or of the assignment that writes a variable', () => {
		expect([0, 1, 2, 3, 4].map((n) => callOfNode(slide13, n))).toEqual([0, 1, 2, 3, 4]);
		const assign = run('x := 1');
		expect(assign.callOf[1]).toBeNull();
		expect(callOfNode(assign, 1)).toBe(assign.callOf[0]);
	});

	it('reaches each node at the line of its call', () => {
		expect(reachedAt(slide13)).toEqual([1, 4, 6, 9, 11]);
	});
});

describe('focusOf', () => {
	it('puts the call of an emit in focus, at the line of its rule', () => {
		expect(focusOf(slide13, 14, null)).toEqual({
			call: 0,
			card: 0,
			ruleLine: 4,
			top: undefined,
			node: 0,
			instr: null
		});
		expect(focusOf(slide13, 13, null)).toMatchObject({ call: 2, card: 2, ruleLine: 4, node: 2 });
	});

	it('shows the program’s rule for its own lines, with the top-level call they are for', () => {
		expect(focusOf(slide13, 0, null)).toEqual({
			call: null,
			card: null,
			ruleLine: 0,
			top: 0,
			node: null,
			instr: null
		});
		expect(focusOf(slide13, 1, null)).toEqual({
			call: 0,
			card: null,
			ruleLine: 1,
			top: 0,
			node: 0,
			instr: null
		});
	});

	it('a call line marks the call it makes, in the rule of its caller', () => {
		expect(focusOf(slide13, 6, null)).toMatchObject({ call: 2, card: 0, ruleLine: 3, node: 2 });
	});

	it('a selected node puts its call in focus', () => {
		expect(focusOf(slide13, 5, { kind: 'node', id: 2 })).toEqual({
			call: 2,
			card: 2,
			ruleLine: null,
			top: undefined,
			node: 2,
			instr: null
		});
	});

	it('a selected instruction marks the call that emitted it and the line that did', () => {
		expect(focusOf(slide13, 14, { kind: 'instr', index: 3 })).toEqual({
			call: 2,
			card: 2,
			ruleLine: 4,
			top: undefined,
			node: 2,
			instr: 3
		});
		expect(focusOf(slide13, 14, { kind: 'instr', index: 0 })).toMatchObject({
			call: 1,
			ruleLine: 0,
			node: 1
		});
	});

	it('has no focus past the last line', () => {
		expect(focusOf(slide13, 99, null)).toMatchObject({ call: null, card: null, node: null });
	});
});

describe('codeMarks', () => {
	it('marks the instructions of a call, and those of the calls under it', () => {
		expect(codeMarks(slide13, 2, 5)).toEqual([null, 'range', 'range', 'own', null]);
		expect(codeMarks(slide13, 0, 5)).toEqual(['range', 'range', 'range', 'range', 'own']);
		expect(codeMarks(slide13, 2, 2)).toEqual([null, 'range']);
		expect(codeMarks(slide13, null, 3)).toEqual([null, null, null]);
	});
});

describe('stepCaption', () => {
	it('names the rule a call follows, and what each line does', () => {
		expect(stepCaption(slide13, 0)).toEqual({ text: 't1 = new_temp()', note: 'A new temporary.' });
		expect(stepCaption(slide13, 1)).toEqual({
			text: 'igen(x + y * z, t1)',
			note: 'Binary operator.'
		});
		expect(stepCaption(slide13, 14)).toEqual({
			text: 'emit(t1 := t2 + t3)',
			note: 'Instruction 5.'
		});
		expect(stepCaption(slide13, 99)).toEqual({ text: '', note: '' });
	});

	it('names the labels by the rule’s names', () => {
		const r = run('if a < b then a else b');
		const i = r.lines.findIndex((l) => l.kind === 'label');
		expect(stepCaption(r, i)).toEqual({
			text: 'L1 = new_label()',
			note: 'A new label: L_false is L1.'
		});
	});

	it('says what stands in place of t, with operands in place', () => {
		const r = run('x + y * z', { mode: 'direct' });
		const i = r.lines.findIndex(
			(l) => l.kind === 'call' && r.calls[l.call].node === 1 && r.calls[l.call].parent !== null
		);
		expect(stepCaption(r, i)).toEqual({
			text: 'igen(x, x)',
			note: 'Variable reference; x is used in place of t.'
		});
		const temp = r.lines.findIndex((l) => l.kind === 'temp');
		expect(stepCaption(r, temp).note).toBe(
			'A new temporary, numbered at the first instruction that writes it.'
		);
	});

	it('says why a variable is copied', () => {
		const r = run('x + (x := 1)', { mode: 'direct' });
		const i = r.lines.findIndex((l) => l.kind === 'emit' && l.copy);
		expect(i).toBeGreaterThan(0);
		expect(stepCaption(r, i).note).toMatch(
			/^Instruction \d+: x is copied, as an operand evaluated later assigns it\.$/
		);
	});
});

describe('modeSizes', () => {
	it('counts temporaries and instructions in both modes (slide 22)', () => {
		expect(modeSizes(slide13.program, { size: 4, loop: 'top-test' })).toEqual({
			rules: { temps: 5, instrs: 5, labels: 0 },
			direct: { temps: 2, instrs: 2, labels: 0 }
		});
		const loop = modeSizes(program('while i < n do i := i + 1'), { size: 4, loop: 'inverted' });
		expect(loop.rules.labels).toBe(2);
		expect(loop.direct.labels).toBe(2);
		expect(loop.direct.instrs).toBeLessThan(loop.rules.instrs);
	});
});

describe('highlightSource', () => {
	it('colors names, numbers, operators, keywords and comments', () => {
		expect(highlightSource('if x then a[1] := 2 // c')).toEqual([
			{ from: 0, to: 2, className: 'hl-keyword' },
			{ from: 3, to: 4, className: 'hl-name' },
			{ from: 5, to: 9, className: 'hl-keyword' },
			{ from: 10, to: 11, className: 'hl-name' },
			{ from: 11, to: 12, className: 'hl-paren' },
			{ from: 12, to: 13, className: 'hl-number' },
			{ from: 13, to: 14, className: 'hl-paren' },
			{ from: 15, to: 17, className: 'hl-operator' },
			{ from: 18, to: 19, className: 'hl-number' },
			{ from: 20, to: 24, className: 'hl-comment' }
		]);
	});
});

describe('texts', () => {
	it('titles every rule, and states the defaults and the changes of operands in place', () => {
		expect(Object.keys(RULE_TITLES)).toHaveLength(14);
		expect(RULE_TITLES['while-inverted']).toBe('Loop inversion / bottom-test');
		expect(DEFAULTS.join(' ')).toContain('x := t_val');
		expect(DEFAULTS.join(' ')).toContain('without else: nothing is emitted');
		expect(IN_PLACE_CHANGES.join(' ')).toContain('x := x');
	});
});

describe('rowKey', () => {
	it('moves by one, ten, or to either end, within the rows', () => {
		expect(rowKey('ArrowDown', 0, 5)).toBe(1);
		expect(rowKey('ArrowDown', 4, 5)).toBe(4);
		expect(rowKey('ArrowUp', 0, 5)).toBe(0);
		expect(rowKey('ArrowUp', 3, 5)).toBe(2);
		expect(rowKey('Home', 3, 5)).toBe(0);
		expect(rowKey('End', 0, 5)).toBe(4);
		expect(rowKey('PageDown', 2, 30)).toBe(12);
		expect(rowKey('PageDown', 25, 30)).toBe(29);
		expect(rowKey('PageUp', 5, 30)).toBe(0);
		expect(rowKey('Enter', 0, 5)).toBeNull();
		expect(rowKey('ArrowDown', 0, 0)).toBeNull();
	});
});
