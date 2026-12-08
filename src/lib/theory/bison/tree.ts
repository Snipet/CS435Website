/**
 * A node value (`new Name (args)`) as a tree to draw: the node's name at the
 * top, its arguments below it from left to right, a node argument as its
 * own tree and any other argument as a leaf (strings and characters written
 * without quotes, as the decks draw a tree: `If`, then `E1` and `If`).
 * Nodes shared by several parents are drawn under each; the drawing stops at
 * `maxNodes` nodes and marks what is cut with `…`.
 */
import type { ParseNode } from '../grammar/types';
import { formatValue } from './interpret';
import type { Value } from './types';

export const MAX_TREE_NODES = 400;

/** A leaf's text: the value, strings and characters without their quotes. */
export function leafText(v: Value): string {
	if (v.kind === 'string' || v.kind === 'char') return v.value === '' ? '""' : v.value;
	if (v.kind === 'unset') return '?';
	return formatValue(v);
}

/** The tree of a value, or null when it is not a node. */
export function valueTree(
	v: Value,
	maxNodes: number = MAX_TREE_NODES
): { tree: ParseNode; nodes: number; truncated: boolean } | null {
	if (v.kind !== 'node') return null;
	let count = 0;
	let truncated = false;
	const build = (x: Value): ParseNode => {
		count++;
		if (x.kind !== 'node') return { symbol: leafText(x), terminal: true, children: [] };
		const node: ParseNode = { symbol: x.name, terminal: false, children: [] };
		for (const a of x.args) {
			if (count >= maxNodes) {
				truncated = true;
				node.children.push({ symbol: '…', terminal: true, children: [] });
				break;
			}
			node.children.push(build(a));
		}
		return node;
	};
	const tree = build(v);
	return { tree, nodes: count, truncated };
}

/** The tree as text, for screen readers and specs: `If(E1, If(E2, S1, S2))`. */
export function treeText(tree: ParseNode): string {
	if (tree.children.length === 0) return tree.symbol;
	return `${tree.symbol}(${tree.children.map(treeText).join(', ')})`;
}
