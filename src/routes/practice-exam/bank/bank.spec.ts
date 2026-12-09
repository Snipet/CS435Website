import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, drawExam } from '$lib/components/exam/draw';
import { bankProblems } from '$lib/components/exam/validate';
import { topics } from '../topics';
import { context, kindCounts } from './check';
import { bank } from './index';

describe('practice exam bank', () => {
	it('has no question with a problem, and no id twice', () => {
		expect(bankProblems(bank, context)).toEqual([]);
	});

	it('holds several exams’ worth of questions, on every topic', () => {
		// An exam has 16 to 20 questions.
		expect(bank.length).toBeGreaterThanOrEqual(160);
		for (const topic of topics) {
			const own = bank.filter((q) => q.topic === topic.id).length;
			expect(own, topic.id).toBeGreaterThanOrEqual(10);
		}
	});

	it('is mostly select-all and fill-in, with written questions and little multiple choice', () => {
		const counts = kindCounts(bank);
		expect(counts.select / bank.length).toBeGreaterThanOrEqual(0.4);
		expect(counts.fill / bank.length).toBeGreaterThanOrEqual(0.2);
		expect(counts.open / bank.length).toBeGreaterThanOrEqual(0.1);
		expect(counts.choice / bank.length).toBeLessThanOrEqual(0.08);
	});

	it('gives select-all questions from 4 to 10 options, with every number of correct ones in use', () => {
		const selects = bank.flatMap((q) => (q.kind === 'select' ? [q] : []));
		const sizes = new Set(selects.map((q) => q.options.length));
		for (const n of [4, 5, 6, 7, 8]) expect(sizes.has(n), `${n} options`).toBe(true);
		const correct = new Set(selects.map((q) => q.options.filter((o) => o.correct).length));
		for (const n of [1, 2, 3, 4]) expect(correct.has(n), `${n} correct`).toBe(true);
		expect(selects.some((q) => q.options.every((o) => o.correct))).toBe(true);
	});

	it('draws a default exam with every topic in it and a kind mix like the bank’s', () => {
		for (let seed = 1; seed <= 40; seed++) {
			const exam = drawExam(bank, topics, DEFAULT_SETTINGS, seed);
			expect(exam.items).toHaveLength(18);
			expect(exam.pages).toEqual([4, 4, 4, 3, 3]);
			const drawn = exam.items.map((item) => bank.find((q) => q.id === item.id));
			for (const topic of topics) {
				expect(
					drawn.some((q) => q?.topic === topic.id),
					`${topic.id}, seed ${seed}`
				).toBe(true);
			}
			const counts = { select: 0, choice: 0, fill: 0, open: 0 };
			for (const q of drawn) if (q) counts[q.kind]++;
			expect(counts.select).toBeGreaterThanOrEqual(7);
			expect(counts.choice).toBeLessThanOrEqual(2);
			expect(counts.fill).toBeGreaterThanOrEqual(3);
			expect(counts.open).toBeGreaterThanOrEqual(1);
		}
	});

	it('gives eight exams in a row without a question twice, when earlier draws are kept', () => {
		const seen: Record<string, number> = {};
		for (let seed = 1; seed <= 8; seed++) {
			const exam = drawExam(bank, topics, DEFAULT_SETTINGS, seed, seen);
			for (const item of exam.items) {
				expect(seen[item.id], `${item.id} in exam ${seed}`).toBeUndefined();
				seen[item.id] = 1;
			}
		}
	});
});
