import { describe, expect, it } from 'vitest';
import { assignedVariables, children, depthOf, nodePaths, numberNodes } from './ast';
import { parseSource } from './parse';

const program = (text: string) => {
	const r = parseSource(text);
	expect(r.diagnostics).toEqual([]);
	return r.program!;
};

describe('children and numberNodes', () => {
	it('lists sub-expressions in evaluation order and numbers nodes in preorder', () => {
		const p = program('a[i] := if c then f(x, 1) else { y; -z }\nwhile d do e');
		const kinds = (id: number) => children(p.nodes[id]).map((c) => c.kind);
		expect(kinds(0)).toEqual(['index', 'if']);
		expect(kinds(4)).toEqual(['var', 'call', 'block']);
		expect(p.nodes.map((n) => n.kind)).toEqual([
			'assign',
			'index',
			'var',
			'var',
			'if',
			'var',
			'call',
			'var',
			'int',
			'block',
			'var',
			'unary',
			'var',
			'while',
			'var',
			'var'
		]);
		// Numbering again gives the same ids.
		expect(numberNodes(p.exprs).map((n) => n.id)).toEqual(p.nodes.map((_, i) => i));
	});

	it('leaves out a missing else', () => {
		const p = program('if a then b');
		expect(children(p.exprs[0])).toHaveLength(2);
	});
});

describe('depthOf', () => {
	it('counts the nodes on the longest way down', () => {
		expect(depthOf(program('x').exprs[0])).toBe(1);
		expect(depthOf(program('x + y * z').exprs[0])).toBe(3);
		expect(depthOf(program('a - b - c - d').exprs[0])).toBe(4);
	});
});

describe('assignedVariables', () => {
	it('lists the variables each expression assigns', () => {
		const p = program('x + (y := 1) * f(z := 2, a[i] := 3)');
		const sets = assignedVariables(p).map((s) => [...s].sort());
		expect(sets[0]).toEqual(['y', 'z']);
		expect(sets[1]).toEqual([]);
		// An array element is not a variable.
		const store = p.nodes.findIndex((n) => n.kind === 'assign' && n.target.kind === 'index');
		expect(sets[store]).toEqual([]);
	});
});

describe('nodePaths', () => {
	it('gives each node its top-level expression and path', () => {
		const p = program('x + y * z\nf(a)');
		expect(nodePaths(p)).toEqual([
			{ root: 0, path: [] },
			{ root: 0, path: [0] },
			{ root: 0, path: [1] },
			{ root: 0, path: [1, 0] },
			{ root: 0, path: [1, 1] },
			{ root: 1, path: [] },
			{ root: 1, path: [0] }
		]);
	});
});
