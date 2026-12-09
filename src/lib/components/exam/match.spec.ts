import { describe, expect, it } from 'vitest';
import { codeKey, itemsOf, matches, numberOf, respell, sameAnswer, textKey } from './match';

describe('respell', () => {
	it('writes each symbol one way', () => {
		expect(respell('E -> T')).toBe('E → T');
		expect(respell('E --> T')).toBe('E → T');
		expect(respell('S => aSb')).toBe('S ⇒ aSb');
		expect(respell('a <= b, c >= d, e != f')).toBe('a ≤ b, c ≥ d, e ≠ f');
		expect(respell('A → epsilon')).toBe('A → ε');
		expect(respell('eps')).toBe('ε');
		expect(respell('bottom')).toBe('⊥');
		expect(respell('Top')).toBe('⊤');
		expect(respell('t₁ := t₂ × 2')).toBe('t1 := t2 * 2');
		expect(respell('E → E • + T')).toBe('E → E . + T');
		expect(respell('S′')).toBe("S'");
		expect(respell('∅')).toBe('{}');
	});

	it('leaves words that only contain a spelling alone', () => {
		expect(respell('stop')).toBe('stop');
		expect(respell('bottommost')).toBe('bottommost');
		expect(respell('steps')).toBe('steps');
	});
});

describe('text answers', () => {
	it('ignore case, spacing, hyphens and a leading article', () => {
		expect(textKey('The Stack Pointer')).toBe(textKey('stack-pointer'));
		expect(sameAnswer('text', 'leftmost', 'Left most')).toBe(true);
		expect(sameAnswer('text', 'shift-reduce', 'shift/reduce')).toBe(true);
		expect(sameAnswer('text', 'control link', ' an control  link ')).toBe(true);
		expect(sameAnswer('text', 'stack', '"stack"')).toBe(true);
	});

	it('do not equate different words, and an empty answer is never right', () => {
		expect(sameAnswer('text', 'stack', 'heap')).toBe(false);
		expect(sameAnswer('text', 'stack', 'stacks')).toBe(false);
		expect(sameAnswer('text', 'stack', '   ')).toBe(false);
	});

	it('keep the case of a one-letter symbol, and only of that', () => {
		expect(sameAnswer('text', 'T', 'T')).toBe(true);
		expect(sameAnswer('text', 'T', 't')).toBe(false);
		expect(sameAnswer('text', 'b', 'B')).toBe(false);
		expect(sameAnswer('text', "S'", 'S′')).toBe(true);
		expect(sameAnswer('text', "S'", "s'")).toBe(false);
		expect(sameAnswer('text', 'E3', 'e3')).toBe(true);
		expect(sameAnswer('text', 'r2', 'R2')).toBe(true);
		expect(sameAnswer('text', 'Lexer', 'lexer')).toBe(true);
	});

	it('keep a minus or slash next to a digit', () => {
		expect(sameAnswer('text', '-2', '2')).toBe(false);
		expect(sameAnswer('text', '1/2', '12')).toBe(false);
		expect(sameAnswer('text', 'x-1', 'x1')).toBe(false);
		expect(sameAnswer('text', 'top-down', 'top down')).toBe(true);
	});
});

describe('code answers', () => {
	it('ignore spacing and one closing semicolon, and keep letter case', () => {
		expect(codeKey('t1 := a + b')).toBe('t1:=a+b');
		expect(sameAnswer('code', 'x := 3', 'x:=3;')).toBe(true);
		expect(sameAnswer('code', 'E → E + T •', 'E -> E + T .')).toBe(true);
		expect(sameAnswer('code', 'E → E + T •', 'E -> E + T')).toBe(false);
		expect(sameAnswer('code', 'E → E • + T', 'E -> E + . T')).toBe(false);
		expect(sameAnswer('code', 'X', 'x')).toBe(false);
	});
});

describe('numbers', () => {
	it('reads integers, decimals, fractions, hex and a unit', () => {
		expect(numberOf('12')).toBe(12);
		expect(numberOf(' -0.5 ')).toBe(-0.5);
		expect(numberOf('1,024')).toBe(1024);
		expect(numberOf('3/4')).toBe(0.75);
		expect(numberOf('0x1F')).toBe(31);
		expect(numberOf('8 bytes')).toBe(8);
		expect(numberOf('50%')).toBe(50);
		expect(numberOf('−4')).toBe(-4);
	});

	it('gives null for what is not a number', () => {
		for (const text of ['', 'eight', '1/0', '1 2', 'x8', '1.2.3'])
			expect(numberOf(text), text).toBeNull();
	});

	it('compares by value', () => {
		expect(sameAnswer('number', '16', '16.0')).toBe(true);
		expect(sameAnswer('number', '0.5', '1/2')).toBe(true);
		expect(sameAnswer('number', '16', '0x10')).toBe(true);
		expect(sameAnswer('number', '16', '17')).toBe(false);
		expect(sameAnswer('number', '16', 'sixteen')).toBe(false);
	});
});

describe('lists', () => {
	it('splits at commas, or at spaces when there is no comma', () => {
		expect(itemsOf('{ a, b , c }')).toEqual(['a', 'b', 'c']);
		expect(itemsOf('a b  c')).toEqual(['a', 'b', 'c']);
		expect(itemsOf('[t1; t2]')).toEqual(['t1', 't2']);
		expect(itemsOf('(, id')).toEqual(['(', 'id']);
		expect(itemsOf('{ +, epsilon, $ }')).toEqual(['+', 'ε', '$']);
	});

	it('reads the ways to write an empty list', () => {
		for (const text of ['{}', '{ }', '∅', 'empty', 'None', '[]'])
			expect(itemsOf(text), text).toEqual([]);
	});

	it('compares a set without order or repeats, a sequence with them', () => {
		expect(sameAnswer('set', '{a, b, c}', 'c, a, b')).toBe(true);
		expect(sameAnswer('set', '{a, b, c}', 'c b a a')).toBe(true);
		expect(sameAnswer('set', '{a, b, c}', 'a, b')).toBe(false);
		expect(sameAnswer('set', '{}', 'none')).toBe(true);
		expect(sameAnswer('set', '{}', 'a')).toBe(false);
		expect(sameAnswer('set', '{a}', '{}')).toBe(false);
		expect(sameAnswer('set', '{a, B}', 'A, b')).toBe(false);
		expect(sameAnswer('set', '{Lexer, t1}', 'lexer, T1')).toBe(true);
		expect(sameAnswer('sequence', 'a, b, c', 'a b c')).toBe(true);
		expect(sameAnswer('sequence', 'a, b, c', 'c, b, a')).toBe(false);
		expect(sameAnswer('sequence', 'f, g, g', 'f, g')).toBe(false);
	});
});

describe('matches', () => {
	it('takes the key or any other accepted answer, in the blank’s mode', () => {
		const blank = { answer: 'stack pointer', accept: ['sp', '$sp'] };
		expect(matches(blank, 'Stack Pointer')).toBe(true);
		expect(matches(blank, 'SP')).toBe(true);
		expect(matches(blank, '$sp')).toBe(true);
		expect(matches(blank, 'frame pointer')).toBe(false);
		expect(matches({ answer: '{a, b}', match: 'set' }, 'b, a')).toBe(true);
		expect(matches({ answer: '4', match: 'number' }, '4.0')).toBe(true);
		expect(matches({ answer: '4' }, '')).toBe(false);
	});
});
