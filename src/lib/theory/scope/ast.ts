/**
 * The abstract syntax tree of the symbol-table language. The declaration
 * nodes and the use nodes carry the names Semantic Analysis and Symbol
 * Tables gives them on slides 6–7: `VarDecl`, `FunDecl`, `ParamDecl`
 * (declarations) and `VarExpr`, `CallExpr` (uses). A class is a `ClassDecl`.
 *
 * Every node has an `id`, unique in its program and increasing in source
 * order, and a `span` in the source text.
 */
import type { Span } from '../regex/ast';

/** A type as written: a type name or a class name, and the number of `*` after it. */
export interface TypeRef {
	name: string;
	pointer: number;
	span: Span;
}

interface NodeBase {
	id: number;
	span: Span;
}

export interface Program {
	kind: 'Program';
	decls: TopDecl[];
	span: Span;
	/** Number of node ids handed out (ids are 0 … nodeCount − 1). */
	nodeCount: number;
}

export type TopDecl = ClassDecl | FunDecl | VarDeclList;

export interface ClassDecl extends NodeBase {
	kind: 'ClassDecl';
	name: string;
	nameSpan: Span;
	members: (FunDecl | VarDeclList)[];
}

export interface FunDecl extends NodeBase {
	kind: 'FunDecl';
	returnType: TypeRef;
	name: string;
	nameSpan: Span;
	params: ParamDecl[];
	body: Block;
}

export interface ParamDecl extends NodeBase {
	kind: 'ParamDecl';
	type: TypeRef;
	name: string;
	nameSpan: Span;
	/** Written `int a[]`. */
	array: boolean;
}

/** One declaration statement, `int i, j, k;`: a VarDecl per name. */
export interface VarDeclList extends NodeBase {
	kind: 'VarDeclList';
	type: TypeRef;
	decls: VarDecl[];
}

export interface VarDecl extends NodeBase {
	kind: 'VarDecl';
	type: TypeRef;
	name: string;
	nameSpan: Span;
	/** `int f[3]`: the array size (null when not an array, or `[]`). */
	size: number | null;
	array: boolean;
	init: Expr | null;
}

export type Stmt =
	| Block
	| VarDeclList
	| FunDecl
	| IfStmt
	| WhileStmt
	| ReturnStmt
	| BreakStmt
	| ContinueStmt
	| GotoStmt
	| LabeledStmt
	| ExprStmt
	| SkipStmt
	| EmptyStmt;

export interface Block extends NodeBase {
	kind: 'Block';
	stmts: Stmt[];
}

export interface IfStmt extends NodeBase {
	kind: 'IfStmt';
	cond: Expr;
	then: Stmt;
	else: Stmt | null;
}

export interface WhileStmt extends NodeBase {
	kind: 'WhileStmt';
	cond: Expr;
	body: Stmt;
}

export interface ReturnStmt extends NodeBase {
	kind: 'ReturnStmt';
	value: Expr | null;
}

export interface BreakStmt extends NodeBase {
	kind: 'BreakStmt';
}

export interface ContinueStmt extends NodeBase {
	kind: 'ContinueStmt';
}

export interface GotoStmt extends NodeBase {
	kind: 'GotoStmt';
	label: string;
	labelSpan: Span;
}

export interface LabeledStmt extends NodeBase {
	kind: 'LabeledStmt';
	label: string;
	labelSpan: Span;
	stmt: Stmt;
}

export interface ExprStmt extends NodeBase {
	kind: 'ExprStmt';
	expr: Expr;
}

/** `...` written as a statement: statements left out. */
export interface SkipStmt extends NodeBase {
	kind: 'SkipStmt';
}

/** `;` alone. */
export interface EmptyStmt extends NodeBase {
	kind: 'EmptyStmt';
}

export type BinaryOp =
	'+' | '-' | '*' | '/' | '%' | '<' | '<=' | '>' | '>=' | '==' | '!=' | '&&' | '||';
export type UnaryOp = '-' | '+' | '!';

export type Expr =
	| IntLit
	| DoubleLit
	| StringLit
	| CharLit
	| BoolLit
	| VarExpr
	| CallExpr
	| BinaryExpr
	| UnaryExpr
	| AssignExpr
	| IndexExpr
	| MemberExpr
	| SkipExpr;

export interface IntLit extends NodeBase {
	kind: 'IntLit';
	value: number;
	text: string;
}

export interface DoubleLit extends NodeBase {
	kind: 'DoubleLit';
	value: number;
	text: string;
}

export interface StringLit extends NodeBase {
	kind: 'StringLit';
	value: string;
	text: string;
}

export interface CharLit extends NodeBase {
	kind: 'CharLit';
	value: string;
	text: string;
}

export interface BoolLit extends NodeBase {
	kind: 'BoolLit';
	value: boolean;
}

/** A use of a name as a value: `x`. */
export interface VarExpr extends NodeBase {
	kind: 'VarExpr';
	name: string;
}

/** A use of a name in a call: `f (a, b)`; `nameSpan` is the name's. */
export interface CallExpr extends NodeBase {
	kind: 'CallExpr';
	name: string;
	nameSpan: Span;
	args: Expr[];
}

export interface BinaryExpr extends NodeBase {
	kind: 'BinaryExpr';
	op: BinaryOp;
	opSpan: Span;
	left: Expr;
	right: Expr;
}

export interface UnaryExpr extends NodeBase {
	kind: 'UnaryExpr';
	op: UnaryOp;
	opSpan: Span;
	operand: Expr;
}

export interface AssignExpr extends NodeBase {
	kind: 'AssignExpr';
	opSpan: Span;
	target: Expr;
	value: Expr;
}

export interface IndexExpr extends NodeBase {
	kind: 'IndexExpr';
	array: Expr;
	index: Expr;
}

/** `obj.field` or `ptr->field`. */
export interface MemberExpr extends NodeBase {
	kind: 'MemberExpr';
	object: Expr;
	field: string;
	fieldSpan: Span;
	arrow: boolean;
}

/** `...` written as an expression, e.g. the condition of `while (...)`. */
export interface SkipExpr extends NodeBase {
	kind: 'SkipExpr';
}

export type Node = Program | TopDecl | Stmt | Expr | ParamDecl | VarDecl;

/** The source text of a node. */
export const nodeText = (source: string, node: { span: Span }): string =>
	source.slice(node.span.start, node.span.end);
