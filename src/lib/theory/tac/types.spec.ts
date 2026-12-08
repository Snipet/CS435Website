import { describe, expect, it } from 'vitest';
import { parseTac } from './parse';
import {
	compareVariables,
	defOf,
	isArithOp,
	isRelop,
	operandsOf,
	sortVariables,
	usesOf,
	variablesOf
} from './types';

const code = (text: string) => parseTac(text).program!.instrs;

describe('defs and uses', () => {
	it('reads what each instruction defines and uses', () => {
		const [bin, store, load, call, branch, ret] = code(
			'x := y + y\n*p := q\nr := *s\nt := call f, 1\nif a < 3 goto L\nreturn b\nL:'
		);
		expect([defOf(bin), usesOf(bin)]).toEqual(['x', ['y']]);
		expect(operandsOf(bin)).toHaveLength(2);
		expect([defOf(store), usesOf(store)]).toEqual([null, ['p', 'q']]);
		expect([defOf(load), usesOf(load)]).toEqual(['r', ['s']]);
		expect([defOf(call), usesOf(call)]).toEqual(['t', []]);
		expect([defOf(branch), usesOf(branch)]).toEqual([null, ['a']]);
		expect([defOf(ret), usesOf(ret)]).toEqual([null, ['b']]);
	});

	it('lists variables in order of appearance, uses before the definition', () => {
		expect(variablesOf(code('a := b + c\nd := -a'))).toEqual(['b', 'c', 'a', 'd']);
	});
});

describe('variable order', () => {
	it('orders by stem, then number, then primes', () => {
		expect(sortVariables(['t10', 't2', 'a', "t2'", 'b1', 'b'])).toEqual([
			'a',
			'b',
			'b1',
			't2',
			"t2'",
			't10'
		]);
		expect(compareVariables('x', 'x')).toBe(0);
	});

	it('knows its operators', () => {
		expect(isRelop('<=')).toBe(true);
		expect(isRelop('+')).toBe(false);
		expect(isArithOp('<<')).toBe(true);
	});
});
