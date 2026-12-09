import { describe, expect, it } from 'vitest';
import {
	answerFor,
	emptyAnswer,
	formatPoints,
	grade,
	percent,
	progress,
	total,
	type Answer
} from './grade';
import { byId } from './test-bank';
import type { Question } from './types';

const q = (id: string): Question => {
	const found = byId.get(id);
	if (!found) throw new Error(id);
	return found;
};
// Options: correct, wrong, wrong, wrong, correct (4 points).
const select = q('alpha-select-1');
// Blanks: "stack" and "1" (4 points).
const fill = q('alpha-fill-1');
// Three rubric points (4 points).
const open = q('alpha-open-1');
// The third of four options is correct (2 points).
const choice = q('alpha-choice-1');

const picked = (...list: number[]): Answer => ({ kind: 'select', picked: list });

describe('emptyAnswer, answerFor and progress', () => {
	it('gives each kind its empty answer', () => {
		expect(emptyAnswer(select)).toEqual({ kind: 'select', picked: [] });
		expect(emptyAnswer(choice)).toEqual({ kind: 'choice', picked: null });
		expect(emptyAnswer(fill)).toEqual({ kind: 'fill', values: ['', ''] });
		expect(emptyAnswer(open)).toEqual({ kind: 'open', text: '' });
	});

	it('reads an answer of another kind, or none, as empty', () => {
		expect(answerFor(select, { kind: 'open', text: 'x' })).toEqual(emptyAnswer(select));
		expect(answerFor(fill, undefined)).toEqual(emptyAnswer(fill));
		expect(answerFor(fill, { kind: 'fill', values: ['a'] })).toEqual({
			kind: 'fill',
			values: ['a', '']
		});
	});

	it('tells how far a question is answered', () => {
		expect(progress(select, undefined)).toBe('none');
		expect(progress(select, picked(1))).toBe('done');
		expect(progress(choice, { kind: 'choice', picked: 0 })).toBe('done');
		expect(progress(open, { kind: 'open', text: '  ' })).toBe('none');
		expect(progress(open, { kind: 'open', text: 'Because.' })).toBe('done');
		expect(progress(fill, { kind: 'fill', values: ['stack', ' '] })).toBe('part');
		expect(progress(fill, { kind: 'fill', values: ['stack', '1'] })).toBe('done');
	});
});

describe('select-all questions', () => {
	it('earn full points when every option is marked rightly, under every scheme', () => {
		for (const scheme of ['right-minus-wrong', 'correct-answers', 'all-or-nothing'] as const) {
			expect(grade(select, picked(0, 4), scheme)).toEqual({
				points: 4,
				earned: 4,
				outcome: 'correct',
				parts: [true, true, true, true, true]
			});
		}
	});

	it('count right minus wrong over the options, never below zero', () => {
		// One of the two correct options picked: 4 right, 1 wrong → 3/5.
		expect(grade(select, picked(0), 'right-minus-wrong').earned).toBeCloseTo(2.4);
		// Both correct and one wrong picked: 4 right, 1 wrong.
		expect(grade(select, picked(0, 1, 4), 'right-minus-wrong').earned).toBeCloseTo(2.4);
		// Only wrong options picked: 0 right, 5 wrong.
		const worst = grade(select, picked(1, 2, 3), 'right-minus-wrong');
		expect(worst).toMatchObject({
			earned: 0,
			outcome: 'incorrect',
			parts: [false, false, false, false, false]
		});
		// Everything picked: 2 right, 3 wrong.
		expect(grade(select, picked(0, 1, 2, 3, 4), 'right-minus-wrong').earned).toBe(0);
	});

	it('count the rightly marked options, or all or nothing', () => {
		expect(grade(select, picked(0), 'correct-answers').earned).toBeCloseTo(3.2);
		expect(grade(select, picked(0), 'correct-answers').outcome).toBe('partial');
		expect(grade(select, picked(0), 'all-or-nothing')).toMatchObject({
			earned: 0,
			outcome: 'incorrect'
		});
	});

	it('earn nothing when nothing is picked, whatever the scheme would give the options left alone', () => {
		for (const scheme of ['right-minus-wrong', 'correct-answers', 'all-or-nothing'] as const) {
			expect(grade(select, undefined, scheme)).toMatchObject({ earned: 0, outcome: 'blank' });
		}
	});
});

describe('multiple choice', () => {
	it('is right or wrong', () => {
		expect(grade(choice, { kind: 'choice', picked: 2 }, 'right-minus-wrong')).toMatchObject({
			points: 2,
			earned: 2,
			outcome: 'correct'
		});
		expect(grade(choice, { kind: 'choice', picked: 0 }, 'right-minus-wrong')).toMatchObject({
			earned: 0,
			outcome: 'incorrect',
			parts: [false, true, false, true]
		});
		expect(grade(choice, undefined, 'right-minus-wrong').outcome).toBe('blank');
	});
});

describe('fill-in questions', () => {
	it('give each blank an equal share', () => {
		expect(grade(fill, { kind: 'fill', values: ['Stack', '1'] }, 'all-or-nothing')).toMatchObject({
			earned: 4,
			outcome: 'correct',
			parts: [true, true]
		});
		expect(grade(fill, { kind: 'fill', values: ['heap', '1'] }, 'all-or-nothing')).toMatchObject({
			earned: 2,
			outcome: 'partial',
			parts: [false, true]
		});
		expect(grade(fill, { kind: 'fill', values: ['heap', ''] }, 'all-or-nothing').outcome).toBe(
			'incorrect'
		);
		expect(grade(fill, undefined, 'all-or-nothing')).toMatchObject({ earned: 0, outcome: 'blank' });
	});

	it('let the writer overrule the mark of a blank, either way', () => {
		const answer: Answer = { kind: 'fill', values: ['the run-time stack', '1'] };
		expect(grade(fill, answer, 'all-or-nothing').parts).toEqual([false, true]);
		expect(grade(fill, answer, 'all-or-nothing', { blanks: { 0: true } })).toMatchObject({
			earned: 4,
			parts: [true, true]
		});
		expect(grade(fill, answer, 'all-or-nothing', { blanks: { 1: false } }).earned).toBe(0);
	});
});

describe('written answers', () => {
	const answer: Answer = { kind: 'open', text: 'It follows from the rule.' };

	it('wait for their writer to mark them', () => {
		expect(grade(open, answer, 'right-minus-wrong')).toEqual({
			points: 4,
			earned: null,
			outcome: 'unscored',
			parts: []
		});
	});

	it('earn a share for each rubric point ticked', () => {
		expect(grade(open, answer, 'right-minus-wrong', { rubric: [true, false, true] })).toMatchObject(
			{
				outcome: 'partial',
				parts: [true, false, true]
			}
		);
		expect(
			grade(open, answer, 'right-minus-wrong', { rubric: [true, false, true] }).earned
		).toBeCloseTo(8 / 3);
		expect(grade(open, answer, 'right-minus-wrong', { rubric: [true, true, true] }).outcome).toBe(
			'correct'
		);
		expect(grade(open, answer, 'right-minus-wrong', { rubric: [] }).outcome).toBe('incorrect');
	});

	it('earn nothing when nothing is written, without being marked', () => {
		expect(grade(open, undefined, 'right-minus-wrong')).toMatchObject({
			earned: 0,
			outcome: 'blank'
		});
	});
});

describe('totals', () => {
	it('add up, keeping written answers that are not marked apart', () => {
		const marks = [
			grade(select, picked(0, 4), 'right-minus-wrong'),
			grade(fill, { kind: 'fill', values: ['heap', '1'] }, 'right-minus-wrong'),
			grade(open, { kind: 'open', text: 'Because.' }, 'right-minus-wrong'),
			grade(choice, undefined, 'right-minus-wrong')
		];
		const sum = total(marks);
		expect(sum).toEqual({ earned: 6, points: 14, pending: 4, count: 4, unscored: 1 });
		expect(percent(sum)).toBe(60);
		expect(percent(total([]))).toBeNull();
	});

	it('shows points with at most two decimals', () => {
		expect([3, 2.5, 8 / 3, 2.4000000001].map(formatPoints)).toEqual(['3', '2.5', '2.67', '2.4']);
	});
});
