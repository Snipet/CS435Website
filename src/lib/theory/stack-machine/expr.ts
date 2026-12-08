/**
 * Arithmetic expressions for the stack machines of Run-time Environments,
 * slides 42–53: integer literals, `+`, `-`, `*` and parentheses. `*` binds
 * tighter than `+` and `-`, and operators of one level group to the left.
 * A `-` directly before an integer makes a negative literal (`-5`); the
 * negation of anything else is written `0 - ( … )`, so the code schemes need
 * no instruction beyond the binary operators.
 */
import type { Diagnostic } from '../diagnostics';

export type BinaryOp = '+' | '-' | '*';

/** Characters `[start, end)` of the source text. */
export interface SourceRange {
	start: number;
	end: number;
}

interface NodeBase {
	/** Preorder number, 0 for the whole expression: an index into `nodesOf`. */
	id: number;
	/** The subexpression's text, with the parentheses written around it. */
	range: SourceRange;
}

export interface IntNode extends NodeBase {
	kind: 'int';
	value: bigint;
}

export interface BinaryNode extends NodeBase {
	kind: 'binary';
	op: BinaryOp;
	left: Expr;
	right: Expr;
}

export type Expr = IntNode | BinaryNode;

/** At most this many operators, so the code and its runs stay small. */
export const MAX_OPERATORS = 100;
/** Parentheses nest at most this deep. */
export const MAX_NESTING = 50;
/** Integer literals are 64-bit signed integers. */
export const INT_MIN = -(2n ** 63n);
export const INT_MAX = 2n ** 63n - 1n;

export interface ParseResult {
	/** Null when the text is empty or has errors. */
	expr: Expr | null;
	diagnostics: Diagnostic[];
}

type TokenKind = 'int' | '+' | '-' | '*' | '(' | ')' | 'end';

interface Token {
	kind: TokenKind;
	start: number;
	end: number;
	/** The digits of an integer. */
	digits?: string;
}

/** `−` (minus sign) reads as `-`, `×` and `·` as `*`. */
const ALIASES: Record<string, TokenKind> = {
	'+': '+',
	'-': '-',
	'−': '-',
	'*': '*',
	'×': '*',
	'·': '*',
	'(': '(',
	')': ')'
};

const span = (start: number, end: number) => ({ start, end, source: null });

function tokenize(text: string, diagnostics: Diagnostic[]): Token[] | null {
	const tokens: Token[] = [];
	let i = 0;
	while (i < text.length) {
		const c = text[i];
		if (/\s/.test(c)) {
			i++;
		} else if (c >= '0' && c <= '9') {
			let j = i;
			while (j < text.length && text[j] >= '0' && text[j] <= '9') j++;
			tokens.push({ kind: 'int', start: i, end: j, digits: text.slice(i, j) });
			i = j;
		} else if (Object.hasOwn(ALIASES, c)) {
			tokens.push({ kind: ALIASES[c], start: i, end: i + 1 });
			i++;
		} else {
			const ch = String.fromCodePoint(text.codePointAt(i)!);
			diagnostics.push({
				severity: 'error',
				message: `Unexpected character ‘${ch}’: an expression has integers, + - *, and parentheses.`,
				span: span(i, i + ch.length)
			});
			return null;
		}
	}
	tokens.push({ kind: 'end', start: text.length, end: text.length });
	return tokens;
}

/** What a token is called in a message. */
function describeToken(t: Token): string {
	if (t.kind === 'end') return 'the end of the expression';
	if (t.kind === 'int') return t.digits!;
	return t.kind;
}

interface Raw {
	kind: 'int' | 'binary';
	value?: bigint;
	op?: BinaryOp;
	left?: Raw;
	right?: Raw;
	start: number;
	end: number;
}

/**
 * Reads an expression. Problems are diagnostics with spans into `text`; the
 * first syntax error ends the reading. Empty text gives no expression and no
 * diagnostics.
 */
export function parseExpression(text: string): ParseResult {
	const diagnostics: Diagnostic[] = [];
	const read = tokenize(text, diagnostics);
	if (!read) return { expr: null, diagnostics };
	if (read.length === 1) return { expr: null, diagnostics };
	const tokens: Token[] = read;

	let pos = 0;
	let operators = 0;
	const peek = () => tokens[pos];
	const fail = (message: string, start: number, end: number): null => {
		diagnostics.push({ severity: 'error', message, span: span(start, end) });
		return null;
	};

	const operator = (t: Token): boolean => {
		operators++;
		if (operators <= MAX_OPERATORS) return true;
		fail(`Expressions have at most ${MAX_OPERATORS} operators.`, t.start, t.end);
		return false;
	};

	function factor(depth: number): Raw | null {
		const t = peek();
		if (t.kind === 'int') {
			pos++;
			return literal(BigInt(t.digits!), t.start, t.end);
		}
		if (t.kind === '-') {
			const next = tokens[pos + 1];
			if (next.kind === 'int') {
				pos += 2;
				return literal(-BigInt(next.digits!), t.start, next.end);
			}
			return fail(
				'A - before an operand belongs to a negative integer, as in -5. Write 0 - ( … ) to subtract an expression from 0.',
				t.start,
				t.end
			);
		}
		if (t.kind === '(') {
			if (depth >= MAX_NESTING) {
				return fail(`Parentheses nest at most ${MAX_NESTING} deep.`, t.start, t.end);
			}
			pos++;
			const inner = expression(depth + 1);
			if (!inner) return null;
			const close = peek();
			if (close.kind !== ')') {
				if (close.kind === 'end') return fail('This ( has no matching ).', t.start, t.end);
				return fail(
					`Expected an operator or ) before ${describeToken(close)}.`,
					close.start,
					close.end
				);
			}
			pos++;
			return { ...inner, start: t.start, end: close.end };
		}
		if (t.kind === ')') {
			return fail('Expected an integer or ( before this ).', t.start, t.end);
		}
		const before = tokens[pos - 1];
		const after = before ? ` after ${before.kind === 'int' ? before.digits : before.kind}` : '';
		return fail(
			`Expected an integer or (${after}, not ${describeToken(t)}.`,
			t.start,
			Math.max(t.end, t.start)
		);
	}

	function literal(value: bigint, start: number, end: number): Raw | null {
		if (value < INT_MIN || value > INT_MAX) {
			return fail(
				`This integer does not fit in 64 bits: integers go from ${INT_MIN} to ${INT_MAX}.`,
				start,
				end
			);
		}
		return { kind: 'int', value, start, end };
	}

	function term(depth: number): Raw | null {
		let left = factor(depth);
		while (left && peek().kind === '*') {
			const op = peek();
			if (!operator(op)) return null;
			pos++;
			const right = factor(depth);
			if (!right) return null;
			left = { kind: 'binary', op: '*', left, right, start: left.start, end: right.end };
		}
		return left;
	}

	function expression(depth: number): Raw | null {
		let left = term(depth);
		while (left && (peek().kind === '+' || peek().kind === '-')) {
			const op = peek();
			if (!operator(op)) return null;
			pos++;
			const right = term(depth);
			if (!right) return null;
			left = {
				kind: 'binary',
				op: op.kind as BinaryOp,
				left,
				right,
				start: left.start,
				end: right.end
			};
		}
		return left;
	}

	const raw = expression(0);
	if (!raw) return { expr: null, diagnostics };
	const rest = peek();
	if (rest.kind !== 'end') {
		if (rest.kind === ')') fail('This ) has no matching (.', rest.start, rest.end);
		else fail(`Expected an operator before ${describeToken(rest)}.`, rest.start, rest.end);
		return { expr: null, diagnostics };
	}
	return { expr: number(raw), diagnostics };
}

/** The tree with preorder ids. */
function number(raw: Raw): Expr {
	let next = 0;
	const visit = (r: Raw): Expr => {
		const id = next++;
		const range = { start: r.start, end: r.end };
		if (r.kind === 'int') return { kind: 'int', id, value: r.value!, range };
		const left = visit(r.left!);
		const right = visit(r.right!);
		return { kind: 'binary', id, op: r.op!, left, right, range };
	};
	return visit(raw);
}

/** Every node in preorder: `nodesOf(e)[n.id] === n`. */
export function nodesOf(expr: Expr): Expr[] {
	const out: Expr[] = [];
	const visit = (e: Expr) => {
		out.push(e);
		if (e.kind === 'binary') {
			visit(e.left);
			visit(e.right);
		}
	};
	visit(expr);
	return out;
}

/** The node's parent's id for every node (null for the root), by id. */
export function parentsOf(expr: Expr): (number | null)[] {
	const out: (number | null)[] = [];
	const visit = (e: Expr, parent: number | null) => {
		out[e.id] = parent;
		if (e.kind === 'binary') {
			visit(e.left, e.id);
			visit(e.right, e.id);
		}
	};
	visit(expr, null);
	return out;
}

/** Number of operators in the expression. */
export function operatorCount(expr: Expr): number {
	return expr.kind === 'int' ? 0 : 1 + operatorCount(expr.left) + operatorCount(expr.right);
}

const PRECEDENCE: Record<BinaryOp, number> = { '+': 1, '-': 1, '*': 2 };

/**
 * The expression as the slides write one: spaces around the operators and
 * parentheses only where the tree needs them (`3 + (7 + 5)`).
 */
export function printExpr(expr: Expr): string {
	if (expr.kind === 'int') return String(expr.value);
	const p = PRECEDENCE[expr.op];
	const side = (e: Expr, right: boolean) => {
		const text = printExpr(e);
		if (e.kind === 'int') return text;
		const q = PRECEDENCE[e.op];
		return q < p || (right && q === p) ? `(${text})` : text;
	};
	return `${side(expr.left, false)} ${expr.op} ${side(expr.right, true)}`;
}

/** Applies an operator to two integers. */
export function applyOp(op: BinaryOp, a: bigint, b: bigint): bigint {
	return op === '+' ? a + b : op === '-' ? a - b : a * b;
}

/** The value of the expression, in exact integer arithmetic. */
export function evaluate(expr: Expr): bigint {
	if (expr.kind === 'int') return expr.value;
	return applyOp(expr.op, evaluate(expr.left), evaluate(expr.right));
}

/** The value of every node, by id. */
export function valuesOf(expr: Expr): bigint[] {
	const out: bigint[] = [];
	const visit = (e: Expr): bigint => {
		const v = e.kind === 'int' ? e.value : applyOp(e.op, visit(e.left), visit(e.right));
		out[e.id] = v;
		return v;
	};
	visit(expr);
	return out;
}
