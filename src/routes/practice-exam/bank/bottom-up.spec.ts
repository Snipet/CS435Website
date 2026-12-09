import { describe, expect, it } from 'vitest';
import { fileProblems, kindCounts } from './check';
import { questions } from './bottom-up';

describe('practice exam bank: bottom-up', () => {
	it('has no question with a problem', () => {
		expect(fileProblems(questions, 'bottom-up')).toEqual([]);
	});

	it('is mostly select-all and fill-in questions, with few multiple choice', () => {
		const counts = kindCounts(questions);
		expect(counts.select).toBeGreaterThanOrEqual(counts.choice * 3);
		expect(counts.select + counts.fill).toBeGreaterThanOrEqual(questions.length * 0.65);
		expect(counts.open).toBeGreaterThanOrEqual(2);
	});
});
