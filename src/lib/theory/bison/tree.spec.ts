import { describe, expect, it } from 'vitest';
import { leafText, treeText, valueTree } from './tree';
import { UNSET, type Value } from './types';

const node = (id: number, name: string, ...args: Value[]): Value => ({
	kind: 'node',
	id,
	name,
	args
});
const str = (value: string): Value => ({ kind: 'string', value });

describe('valueTree', () => {
	it('draws a node with its arguments as children, as slide 14 draws the if', () => {
		const inner = node(2, 'If', str('E2'), str('S1'), str('S2'));
		const v = node(3, 'If', str('E1'), inner);
		const drawn = valueTree(v)!;
		expect(treeText(drawn.tree)).toBe('If(E1, If(E2, S1, S2))');
		expect(drawn.nodes).toBe(6);
		expect(drawn.truncated).toBe(false);
		expect(drawn.tree.children[0]).toEqual({ symbol: 'E1', terminal: true, children: [] });
	});

	it('writes leaves without quotes', () => {
		expect(leafText(str('x'))).toBe('x');
		expect(leafText({ kind: 'char', value: '+' })).toBe('+');
		expect(leafText(str(''))).toBe('""');
		expect(leafText({ kind: 'int', value: 4 })).toBe('4');
		expect(leafText({ kind: 'symbolic', text: 'StmtK', prec: 15 })).toBe('StmtK');
		expect(leafText(UNSET)).toBe('?');
	});

	it('draws a shared node under each parent', () => {
		const x = node(1, 'X');
		expect(treeText(valueTree(node(2, 'Plus', x, x))!.tree)).toBe('Plus(X, X)');
	});

	it('gives no tree for a value that is not a node', () => {
		expect(valueTree({ kind: 'int', value: 3 })).toBeNull();
	});

	it('stops at the node limit and marks the cut', () => {
		let v: Value = node(0, 'X');
		for (let i = 1; i <= 10; i++) v = node(i, 'Plus', v, node(100 + i, 'X'));
		const drawn = valueTree(v, 5)!;
		expect(drawn.truncated).toBe(true);
		expect(drawn.nodes).toBeLessThanOrEqual(5);
		expect(treeText(drawn.tree)).toContain('…');
	});
});
