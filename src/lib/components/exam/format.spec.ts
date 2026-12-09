import { describe, expect, it } from 'vitest';
import {
	blankMarks,
	codeBlankMarks,
	codeSegments,
	aroundCode,
	paragraphs,
	plain,
	segments,
	strayMarks
} from './format';

describe('segments', () => {
	it('splits a text at its marks', () => {
		expect(segments('Is `x := 1` **not** dead? [[2]] then [[1]].')).toEqual([
			{ type: 'text', text: 'Is ' },
			{ type: 'code', text: 'x := 1' },
			{ type: 'text', text: ' ' },
			{ type: 'strong', text: 'not' },
			{ type: 'text', text: ' dead? ' },
			{ type: 'blank', index: 1 },
			{ type: 'text', text: ' then ' },
			{ type: 'blank', index: 0 },
			{ type: 'text', text: '.' }
		]);
	});

	it('keeps a text without marks whole, and stars inside code', () => {
		expect(segments('plain')).toEqual([{ type: 'text', text: 'plain' }]);
		expect(segments('`a ** b`')).toEqual([{ type: 'code', text: 'a ** b' }]);
		expect(segments('')).toEqual([]);
	});
});

describe('codeSegments', () => {
	it('splits a code block at its blanks only', () => {
		expect(codeSegments('t1 := `a` ** [[1]]\nx := [[2]]')).toEqual([
			{ type: 'text', text: 't1 := `a` ** ' },
			{ type: 'blank', index: 0 },
			{ type: 'text', text: '\nx := ' },
			{ type: 'blank', index: 1 }
		]);
		expect(codeBlankMarks('`[[2]]` and [[1]]')).toEqual([1, 0]);
	});
});

describe('the other readings of a text', () => {
	it('puts a code block before the first paragraph that holds a blank', () => {
		expect(aroundCode('Read the block.\n\nLeader: [[1]]\n\nLast: [[2]]')).toEqual([
			'Read the block.',
			'Leader: [[1]]\n\nLast: [[2]]'
		]);
		expect(aroundCode('One.\n\nTwo.\n\nGive [[1]].')).toEqual(['One.\n\nTwo.', 'Give [[1]].']);
	});

	it('keeps the whole prompt before the code otherwise', () => {
		expect(aroundCode('Which lines are leaders?\n\nSelect each.')).toEqual([
			'Which lines are leaders?\n\nSelect each.',
			''
		]);
		expect(aroundCode('The leader is [[1]].\n\nMore.')).toEqual([
			'The leader is [[1]].\n\nMore.',
			''
		]);
	});

	it('gives its paragraphs', () => {
		expect(paragraphs('one\ntwo\n\n three \n \n\nfour')).toEqual(['one\ntwo', 'three', 'four']);
	});

	it('gives the blanks marked, in order', () => {
		expect(blankMarks('[[2]] and [[1]] and [[2]]')).toEqual([1, 0, 1]);
		expect(blankMarks('none')).toEqual([]);
	});

	it('reads without marks', () => {
		expect(plain('Is `x` **not** [[1]]?')).toBe('Is x not ____?');
	});

	it('finds marks that are not closed', () => {
		expect(strayMarks('fine `a` **b** [[1]]')).toEqual([]);
		expect(strayMarks('open `a')).toEqual(['`']);
		expect(strayMarks('open **a')).toEqual(['**']);
		expect(strayMarks('a [[x]] b')).toEqual(['[[', ']]']);
	});

	it('reports a blank inside code or bold text, and a backtick inside bold text', () => {
		expect(strayMarks('pushes `< S, [[3]] >`')).toEqual(['[[3]]']);
		expect(strayMarks('**gives [[1]]**')).toEqual(['[[1]]']);
		expect(strayMarks('**the `x` part**')).toEqual(['`', '`']);
		expect(strayMarks('pushes `< S,` [[3]] `>`')).toEqual([]);
	});
});
