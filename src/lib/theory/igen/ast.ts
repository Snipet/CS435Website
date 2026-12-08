/**
 * The source language of intermediate code generation (Code Generation,
 * slides 12–21): the expressions the inductive function igen(e, t)
 * translates. Integer literals, variables, binary operators (arithmetic and
 * comparisons, whose value is 0 or 1), unary minus, array elements `a[e]`,
 * assignments `lvalue := e`, `if e then e else e`, `while e do e`, blocks
 * `{ e; e }` (the value of the last) and calls `f(e1, …, en)`.
 *
 * Every node has an `id`, its position in a preorder walk of the program
 * (children in the order `children` lists them), and its `span` in the text.
 */
import type { Span } from '../regex/ast';

export const ARITH_OPERATORS = ['+', '-', '*', '/', '%'] as const;
export const COMPARISONS = ['<', '<=', '>', '>=', '==', '!='] as const;

export type ArithOperator = (typeof ARITH_OPERATORS)[number];
export type Comparison = (typeof COMPARISONS)[number];
export type SourceOperator = ArithOperator | Comparison;

interface NodeBase {
	/** Preorder position in the program (the first top-level expression is 0). */
	id: number;
	span: Span;
}

export type IntExpr = NodeBase & { kind: 'int'; value: number };
export type VarExpr = NodeBase & { kind: 'var'; name: string };
export type BinaryExpr = NodeBase & {
	kind: 'binary';
	op: SourceOperator;
	left: Expr;
	right: Expr;
};
export type UnaryExpr = NodeBase & { kind: 'unary'; op: '-'; arg: Expr };
/** `array[index]`: an array element (slides 16–17). */
export type IndexExpr = NodeBase & { kind: 'index'; array: Expr; index: Expr };
/** `target := value`; the target is a variable or an array element (slides 14–15). */
export type AssignExpr = NodeBase & { kind: 'assign'; target: VarExpr | IndexExpr; value: Expr };
/** `if cond then then else else`; `else` is null when it is left out; `fi` when it is written. */
export type IfExpr = NodeBase & {
	kind: 'if';
	cond: Expr;
	then: Expr;
	else: Expr | null;
	fi: boolean;
};
/** `while cond do body`; `od` when it is written. */
export type WhileExpr = NodeBase & { kind: 'while'; cond: Expr; body: Expr; od: boolean };
/** `{ e1; …; en }`, n ≥ 1: the value of the last. */
export type BlockExpr = NodeBase & { kind: 'block'; body: Expr[] };
/** `callee(arg1, …, argn)`, n ≥ 0 (slide 21). */
export type CallExpr = NodeBase & { kind: 'call'; callee: string; args: Expr[] };

export type Expr =
	| IntExpr
	| VarExpr
	| BinaryExpr
	| UnaryExpr
	| IndexExpr
	| AssignExpr
	| IfExpr
	| WhileExpr
	| BlockExpr
	| CallExpr;

export type ExprKind = Expr['kind'];

/** A program: expressions separated by `;` or new lines, each translated on its own. */
export interface SourceProgram {
	exprs: Expr[];
	/** Every node, indexed by id (preorder). */
	nodes: Expr[];
}

/** The sub-expressions of a node, in the order igen and the preorder ids take them. */
export function children(e: Expr): Expr[] {
	switch (e.kind) {
		case 'int':
		case 'var':
			return [];
		case 'binary':
			return [e.left, e.right];
		case 'unary':
			return [e.arg];
		case 'index':
			return [e.array, e.index];
		case 'assign':
			return [e.target, e.value];
		case 'if':
			return e.else ? [e.cond, e.then, e.else] : [e.cond, e.then];
		case 'while':
			return [e.cond, e.body];
		case 'block':
			return e.body;
		case 'call':
			return e.args;
	}
}

/** Gives every node its preorder id and lists the nodes. */
export function numberNodes(exprs: readonly Expr[]): Expr[] {
	const nodes: Expr[] = [];
	const visit = (e: Expr) => {
		e.id = nodes.length;
		nodes.push(e);
		for (const c of children(e)) visit(c);
	};
	for (const e of exprs) visit(e);
	return nodes;
}

/** Depth of the deepest node (a leaf is at depth 1). */
export function depthOf(e: Expr): number {
	let max = 0;
	for (const c of children(e)) max = Math.max(max, depthOf(c));
	return max + 1;
}

/**
 * The variables an expression assigns (targets `x := …` anywhere inside it),
 * by node id. Calls are taken not to assign variables.
 */
export function assignedVariables(program: SourceProgram): ReadonlySet<string>[] {
	const out: Set<string>[] = program.nodes.map(() => new Set<string>());
	// Children have larger ids than their parent: fill from the last node back.
	for (let id = program.nodes.length - 1; id >= 0; id--) {
		const e = program.nodes[id];
		const set = out[id];
		if (e.kind === 'assign' && e.target.kind === 'var') set.add(e.target.name);
		for (const c of children(e)) for (const v of out[c.id]) set.add(v);
	}
	return out;
}

/** The path of child indices from the expression's top-level root to each node, by id. */
export function nodePaths(program: SourceProgram): { root: number; path: number[] }[] {
	const out: { root: number; path: number[] }[] = [];
	const visit = (e: Expr, root: number, path: number[]) => {
		out[e.id] = { root, path };
		children(e).forEach((c, i) => visit(c, root, [...path, i]));
	};
	program.exprs.forEach((e, i) => visit(e, i, []));
	return out;
}
