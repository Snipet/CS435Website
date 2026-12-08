/**
 * Printer of the source language: one line, operators spaced (`x + y * z`,
 * `a[i] := a[i] + 1`), parentheses only where the reader needs them, so that
 * `parseSource(printExpr(e))` gives `e` back. `if` and `while` without `fi` or
 * `od` take everything to their right, so they are put in parentheses unless
 * nothing follows them.
 */
import { children, type Expr } from './ast';

/** Binding strength: 0 for if and while (open to the right), up to 7 for a primary. */
function strength(e: Expr): number {
	switch (e.kind) {
		case 'assign':
			return 1;
		case 'binary':
			if (e.op === '+' || e.op === '-') return 3;
			if (e.op === '*' || e.op === '/' || e.op === '%') return 4;
			return 2;
		case 'unary':
			return 5;
		case 'int':
			return e.value < 0 ? 5 : 7;
		case 'index':
		case 'call':
			return 6;
		case 'var':
		case 'block':
			return 7;
		case 'if':
			return e.fi ? 7 : 0;
		case 'while':
			return e.od ? 7 : 0;
	}
}

export const ELIDED = '…';

interface Context {
	/** Least strength printed without parentheses. */
	min: number;
	/** Nothing follows in the text: an open if or while needs no parentheses. */
	tail: boolean;
	/** Sub-expressions of more nodes than this print as `…`. */
	limit: number;
}

const sizes = new WeakMap<Expr, number>();

/** Number of nodes of an expression. */
function size(e: Expr): number {
	let n = sizes.get(e);
	if (n === undefined) {
		n = 1 + children(e).reduce((sum, c) => sum + size(c), 0);
		sizes.set(e, n);
	}
	return n;
}

function print(e: Expr, ctx: Context): string {
	const s = strength(e);
	const open = s === 0;
	const wrap = open ? !ctx.tail || ctx.min > 1 : s < ctx.min;
	// Inside parentheses the expression is followed only by the closing one.
	const inner: Context = wrap ? { min: 0, tail: true, limit: ctx.limit } : ctx;
	const text = body(e, inner);
	return wrap ? `(${text})` : text;
}

function body(e: Expr, ctx: Context): string {
	const sub = (x: Expr, min: number, tail: boolean) =>
		size(x) > ctx.limit ? ELIDED : print(x, { min, tail, limit: ctx.limit });
	switch (e.kind) {
		case 'int':
			return String(e.value);
		case 'var':
			return e.name;
		case 'binary': {
			const s = strength(e);
			return `${sub(e.left, s, false)} ${e.op} ${sub(e.right, s + 1, ctx.tail)}`;
		}
		case 'unary':
			return `-${sub(e.arg, 5, ctx.tail)}`;
		case 'index':
			return `${sub(e.array, 6, false)}[${sub(e.index, 0, true)}]`;
		case 'call':
			return `${e.callee}(${e.args.map((a) => sub(a, 0, true)).join(', ')})`;
		case 'assign':
			return `${sub(e.target, 6, false)} := ${sub(e.value, 1, ctx.tail)}`;
		case 'block':
			return `{ ${e.body.map((x) => sub(x, 0, true)).join('; ')} }`;
		case 'if': {
			const closed = e.fi;
			const cond = sub(e.cond, 0, false);
			const then = sub(e.then, 0, closed ? false : e.else ? false : ctx.tail);
			const otherwise = e.else ? ` else ${sub(e.else, 0, closed ? false : ctx.tail)}` : '';
			return `if ${cond} then ${then}${otherwise}${closed ? ' fi' : ''}`;
		}
		case 'while': {
			const closed = e.od;
			const cond = sub(e.cond, 0, false);
			const loop = sub(e.body, 0, closed ? false : ctx.tail);
			return `while ${cond} do ${loop}${closed ? ' od' : ''}`;
		}
	}
}

/** The expression on one line, with as few parentheses as reading it back needs. */
export function printExpr(e: Expr): string {
	return print(e, { min: 0, tail: true, limit: Infinity });
}

/**
 * The expression in at most `maxLength` characters where it can be: the
 * largest sub-expressions are written `…` (`while i < n do …`), as few as
 * that takes. The top operator is always written.
 */
export function printExprShort(e: Expr, maxLength: number): string {
	const at = (limit: number) => print(e, { min: 0, tail: true, limit });
	const whole = at(Infinity);
	if (whole.length <= maxLength) return whole;
	// The text grows with the limit: find the largest limit that fits.
	const limits = [...new Set(children(e).flatMap(subtreeSizes))].sort((a, b) => a - b);
	let lo = 0;
	let hi = limits.length - 1;
	let best = at(0);
	while (lo <= hi) {
		const mid = (lo + hi) >> 1;
		const text = at(limits[mid]);
		if (text.length <= maxLength) {
			best = text;
			lo = mid + 1;
		} else hi = mid - 1;
	}
	return best;
}

function subtreeSizes(e: Expr): number[] {
	return [size(e), ...children(e).flatMap(subtreeSizes)];
}
