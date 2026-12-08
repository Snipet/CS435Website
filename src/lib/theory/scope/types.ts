/**
 * Types of the symbol-table language, printed as Semantic Analysis and
 * Symbol Tables prints them in its tables: `int`, `double`, and a function
 * as its parameter types, an arrow and its return type, `(int, int) → void`
 * (slide 26) or, with one parameter, `int → void` (slide 33). A function
 * without parameters is `() → void` (the decks print none).
 */
import type { TypeName } from './syntax';

export type Type =
	| { kind: 'prim'; name: TypeName }
	| { kind: 'pointer'; to: Type }
	| { kind: 'array'; of: Type; size: number | null }
	| { kind: 'function'; params: Type[]; ret: Type; variadic: boolean }
	| { kind: 'class'; name: string }
	/** The type of `...`: unknown, accepted everywhere. */
	| { kind: 'any' }
	/** An expression whose error is already reported: accepted everywhere. */
	| { kind: 'error' };

export const prim = (name: TypeName): Type => ({ kind: 'prim', name });
export const INT = prim('int');
export const DOUBLE = prim('double');
export const FLOAT = prim('float');
export const CHAR = prim('char');
export const BOOL = prim('bool');
export const STRING = prim('String');
export const VOID = prim('void');
export const ANY: Type = { kind: 'any' };
export const ERROR: Type = { kind: 'error' };

/** `int`, `char*`, `int[3]`, `(int, int) → void`, `int → void`, `() → void`, `Test`, `?`, `error`. */
export function printType(t: Type): string {
	switch (t.kind) {
		case 'prim':
			return t.name;
		case 'pointer':
			return `${printType(t.to)}*`;
		case 'array':
			return `${printType(t.of)}[${t.size ?? ''}]`;
		case 'class':
			return t.name;
		case 'any':
			return '?';
		case 'error':
			return 'error';
		case 'function': {
			const parts = t.params.map(printType);
			if (t.variadic) parts.push('...');
			const one = parts.length === 1 && t.params.length === 1 && t.params[0].kind !== 'function';
			const params = one ? parts[0] : `(${parts.join(', ')})`;
			return `${params} → ${printType(t.ret)}`;
		}
	}
}

export function typeEquals(a: Type, b: Type): boolean {
	if (a.kind !== b.kind) return false;
	switch (a.kind) {
		case 'prim':
			return a.name === (b as typeof a).name;
		case 'pointer':
			return typeEquals(a.to, (b as typeof a).to);
		case 'array': {
			const o = b as typeof a;
			return a.size === o.size && typeEquals(a.of, o.of);
		}
		case 'class':
			return a.name === (b as typeof a).name;
		case 'function': {
			const o = b as typeof a;
			return (
				a.variadic === o.variadic &&
				typeEquals(a.ret, o.ret) &&
				a.params.length === o.params.length &&
				a.params.every((p, i) => typeEquals(p, o.params[i]))
			);
		}
		default:
			return true;
	}
}

/** `any` and `error` stand for a type that is not known: every check passes. */
export const isOpen = (t: Type): boolean => t.kind === 'any' || t.kind === 'error';

const RANK: Partial<Record<TypeName, number>> = { char: 1, int: 2, float: 3, double: 4 };

/** int, double, float and char (bool too in C and C++, where it is an integer type). */
export function isNumeric(t: Type, rules: Rules): boolean {
	if (t.kind !== 'prim') return false;
	if (t.name === 'bool') return rules === 'c';
	return RANK[t.name] !== undefined;
}

export const isIntegral = (t: Type, rules: Rules): boolean =>
	t.kind === 'prim' &&
	(t.name === 'int' || t.name === 'char' || (t.name === 'bool' && rules === 'c'));

/** The wider of two numeric types (the usual arithmetic conversions); char and bool become int. */
export function widen(a: Type, b: Type): Type {
	const ra = a.kind === 'prim' ? (RANK[a.name] ?? 2) : 2;
	const rb = b.kind === 'prim' ? (RANK[b.name] ?? 2) : 2;
	const r = Math.max(ra, rb, 2);
	return r === 4 ? DOUBLE : r === 3 ? FLOAT : INT;
}

/**
 * Whose rules the checks follow: `c` is the language of the deck (C-, slide
 * 20) and C++; `java` is Java where the decks set the two apart (slides 9–12,
 * 18 and 39).
 */
export type Rules = 'c' | 'java';

export type Conversion =
	| { ok: true; how: 'same' | 'open' | 'widen' | 'narrow' | 'decay' | 'string' | 'bool' }
	| { ok: false };

/**
 * Can a value of type `from` be assigned to (or passed for, or returned as) a
 * `to`? A numeric value widens (int to double); a double narrows to an int in
 * C and C++ but not in Java (slide 39); bool and the numbers mix only in C
 * and C++; an array decays to a pointer to its elements; a string literal
 * (String) goes to a `char*`.
 */
export function convert(from: Type, to: Type, rules: Rules): Conversion {
	if (isOpen(from) || isOpen(to)) return { ok: true, how: 'open' };
	if (from.kind === 'function' || to.kind === 'function') return { ok: false };
	if (typeEquals(from, to)) {
		if (from.kind === 'prim' && from.name === 'void') return { ok: false };
		if (from.kind === 'array') return { ok: false };
		return { ok: true, how: 'same' };
	}
	if (from.kind === 'prim' && to.kind === 'prim') {
		if (from.name === 'void' || to.name === 'void') return { ok: false };
		const bools = from.name === 'bool' || to.name === 'bool';
		if (bools) {
			if (rules === 'c' && isNumeric(from, rules) && isNumeric(to, rules))
				return { ok: true, how: 'bool' };
			return { ok: false };
		}
		const rf = RANK[from.name];
		const rt = RANK[to.name];
		if (rf === undefined || rt === undefined) return { ok: false };
		if (rf <= rt) return { ok: true, how: 'widen' };
		return rules === 'c' ? { ok: true, how: 'narrow' } : { ok: false };
	}
	if (from.kind === 'array' && to.kind === 'pointer' && typeEquals(from.of, to.to))
		return { ok: true, how: 'decay' };
	const isString = (t: Type) => t.kind === 'prim' && t.name === 'String';
	const isCharPtr = (t: Type) =>
		t.kind === 'pointer' && t.to.kind === 'prim' && t.to.name === 'char';
	if ((isString(from) && isCharPtr(to)) || (isCharPtr(from) && isString(to)))
		return { ok: true, how: 'string' };
	return { ok: false };
}
