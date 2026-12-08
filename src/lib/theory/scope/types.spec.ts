import { describe, expect, it } from 'vitest';
import {
	ANY,
	BOOL,
	CHAR,
	DOUBLE,
	ERROR,
	FLOAT,
	INT,
	STRING,
	VOID,
	convert,
	isIntegral,
	isNumeric,
	isOpen,
	printType,
	typeEquals,
	widen,
	type Type
} from './types';

const fn = (params: Type[], ret: Type, variadic = false): Type => ({
	kind: 'function',
	params,
	ret,
	variadic
});
const ptr = (to: Type): Type => ({ kind: 'pointer', to });
const arr = (of: Type, size: number | null): Type => ({ kind: 'array', of, size });

describe('printType', () => {
	it('prints function types as slides 26 and 33 do', () => {
		expect(printType(fn([INT, INT], VOID))).toBe('(int, int) → void');
		expect(printType(fn([INT], VOID))).toBe('int → void');
		expect(printType(fn([], VOID))).toBe('() → void');
		expect(printType(fn([STRING], INT, true))).toBe('(String, ...) → int');
		expect(printType(fn([fn([INT], INT)], VOID))).toBe('(int → int) → void');
	});

	it('prints the other types', () => {
		expect(printType(ptr(CHAR))).toBe('char*');
		expect(printType(arr(INT, 3))).toBe('int[3]');
		expect(printType(arr(INT, null))).toBe('int[]');
		expect(printType({ kind: 'class', name: 'Test' })).toBe('Test');
		expect([ANY, ERROR, DOUBLE, BOOL].map(printType)).toEqual(['?', 'error', 'double', 'bool']);
	});
});

describe('type rules', () => {
	it('compares types structurally', () => {
		expect(typeEquals(fn([INT], VOID), fn([INT], VOID))).toBe(true);
		expect(typeEquals(fn([INT], VOID), fn([DOUBLE], VOID))).toBe(false);
		expect(typeEquals(arr(INT, 3), arr(INT, 4))).toBe(false);
		expect(typeEquals(ptr(CHAR), ptr(CHAR))).toBe(true);
		expect(isOpen(ANY) && isOpen(ERROR) && !isOpen(INT)).toBe(true);
	});

	it('knows numbers: bool is one only in C and C++', () => {
		expect([INT, DOUBLE, FLOAT, CHAR].every((t) => isNumeric(t, 'java'))).toBe(true);
		expect(isNumeric(BOOL, 'c')).toBe(true);
		expect(isNumeric(BOOL, 'java')).toBe(false);
		expect(isNumeric(STRING, 'c')).toBe(false);
		expect(isIntegral(INT, 'java') && !isIntegral(DOUBLE, 'c')).toBe(true);
	});

	it('widens an int and a double to a double (slide 39)', () => {
		expect(widen(INT, DOUBLE)).toEqual(DOUBLE);
		expect(widen(CHAR, CHAR)).toEqual(INT);
		expect(widen(FLOAT, INT)).toEqual(FLOAT);
	});

	it('assigns a double to an int in C++ but not in Java (slide 39)', () => {
		expect(convert(DOUBLE, INT, 'c')).toEqual({ ok: true, how: 'narrow' });
		expect(convert(DOUBLE, INT, 'java')).toEqual({ ok: false });
		expect(convert(INT, DOUBLE, 'java')).toEqual({ ok: true, how: 'widen' });
	});

	it('converts the rest as C does', () => {
		expect(convert(INT, INT, 'c')).toEqual({ ok: true, how: 'same' });
		expect(convert(INT, ptr(CHAR), 'c')).toEqual({ ok: false });
		expect(convert(STRING, ptr(CHAR), 'c')).toEqual({ ok: true, how: 'string' });
		expect(convert(arr(INT, 3), ptr(INT), 'c')).toEqual({ ok: true, how: 'decay' });
		expect(convert(arr(INT, 3), arr(INT, 3), 'c')).toEqual({ ok: false });
		expect(convert(BOOL, INT, 'c')).toEqual({ ok: true, how: 'bool' });
		expect(convert(BOOL, INT, 'java')).toEqual({ ok: false });
		expect(convert(VOID, VOID, 'c')).toEqual({ ok: false });
		expect(convert(fn([], VOID), fn([], VOID), 'c')).toEqual({ ok: false });
		expect(convert(ERROR, STRING, 'java')).toEqual({ ok: true, how: 'open' });
		expect(convert(STRING, INT, 'c')).toEqual({ ok: false });
		const cls = { kind: 'class', name: 'A' } as const;
		expect(convert(cls, cls, 'c').ok).toBe(true);
		expect(convert(cls, { kind: 'class', name: 'B' }, 'c').ok).toBe(false);
	});
});
