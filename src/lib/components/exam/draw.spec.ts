import { describe, expect, it } from 'vitest';
import {
	DEFAULT_SETTINGS,
	KIND_SHARE,
	cleanSettings,
	drawExam,
	drawable,
	eligible,
	optionOrder,
	pageOf,
	pageSizes,
	pageStarts,
	pick,
	quotas,
	redraw,
	withSeen,
	type ExamSettings
} from './draw';
import { bank, byId, topics } from './test-bank';
import type { Question } from './types';
import { bankProblems } from './validate';

const settings = (change: Partial<ExamSettings> = {}): ExamSettings => ({
	...DEFAULT_SETTINGS,
	...change
});
const ids = (exam: { items: { id: string }[] }) => exam.items.map((i) => i.id);
const count = <T>(list: readonly T[], key: (x: T) => string) => {
	const out: Record<string, number> = {};
	for (const x of list) out[key(x)] = (out[key(x)] ?? 0) + 1;
	return out;
};

describe('the bank of these specs', () => {
	it('is a well-formed bank', () => {
		const context = { topics: new Set(topics.map((t) => t.id)), tools: new Set<string>() };
		expect(bankProblems(bank, context)).toEqual([]);
		expect(bank).toHaveLength(45);
	});
});

describe('quotas', () => {
	it('shares by weight', () => {
		const weights = new Map([
			['a', 1],
			['b', 1],
			['c', 2]
		]);
		const caps = new Map([
			['a', 99],
			['b', 99],
			['c', 99]
		]);
		expect(Object.fromEntries(quotas(8, weights, caps))).toEqual({ a: 2, b: 2, c: 4 });
		expect(Object.fromEntries(quotas(1, weights, caps))).toEqual({ a: 0, b: 0, c: 1 });
		expect([...quotas(7, weights, caps).values()].reduce((n, v) => n + v, 0)).toBe(7);
	});

	it('keeps to the caps and gives what is over to the others', () => {
		const weights = new Map([
			['a', 1],
			['b', 1],
			['c', 2]
		]);
		expect(
			Object.fromEntries(
				quotas(
					8,
					weights,
					new Map([
						['a', 99],
						['b', 99],
						['c', 1]
					])
				)
			)
		).toEqual({
			a: 4,
			b: 3,
			c: 1
		});
		expect(
			Object.fromEntries(
				quotas(
					8,
					weights,
					new Map([
						['a', 1],
						['b', 1],
						['c', 1]
					])
				)
			)
		).toEqual({
			a: 1,
			b: 1,
			c: 1
		});
		expect(Object.fromEntries(quotas(3, weights, new Map([['a', 2]])))).toEqual({
			a: 2,
			b: 0,
			c: 0
		});
	});
});

describe('pageSizes', () => {
	it('spreads the questions evenly, larger pages first', () => {
		expect(pageSizes(18, 5)).toEqual([4, 4, 4, 3, 3]);
		expect(pageSizes(20, 4)).toEqual([5, 5, 5, 5]);
		expect(pageSizes(3, 5)).toEqual([1, 1, 1]);
		expect(pageSizes(7, 1)).toEqual([7]);
	});
});

describe('cleanSettings', () => {
	it('brings numbers into range and drops topics that do not exist', () => {
		const clean = cleanSettings(
			settings({ count: 500, pages: 0, minutes: -3, topics: ['beta', 'nope'] }),
			topics
		);
		expect(clean).toMatchObject({ count: 40, pages: 1, minutes: 0, topics: ['beta'] });
		expect(cleanSettings(settings({ count: 5, pages: 8 }), topics).pages).toBe(5);
		expect(cleanSettings(settings({ count: NaN }), topics).count).toBe(5);
	});

	it('reads a list of every topic as no restriction', () => {
		expect(cleanSettings(settings({ topics: ['gamma', 'alpha', 'beta'] }), topics).topics).toEqual(
			[]
		);
	});
});

describe('drawable', () => {
	it('counts a group once', () => {
		expect(drawable(bank.filter((q) => q.topic === 'alpha'))).toBe(14);
		expect(drawable(bank)).toBe(42);
		expect(drawable([])).toBe(0);
	});
});

describe('pick', () => {
	it('takes as many questions as asked, none twice, one of a group at most', () => {
		for (let seed = 1; seed <= 25; seed++) {
			const picked = pick(bank, topics, settings({ count: 18 }), seed);
			expect(picked).toHaveLength(18);
			expect(new Set(picked.map((q) => q.id)).size).toBe(18);
			const groups = picked.flatMap((q) => q.group ?? []);
			expect(new Set(groups).size).toBe(groups.length);
		}
	});

	it('gives each topic its share by weight, and each kind its share within one question', () => {
		const share = { select: 8, fill: 5, open: 2, choice: 1 };
		const caps = new Map(Object.keys(share).map((k) => [k, 99]));
		expect(Object.fromEntries(quotas(16, new Map(Object.entries(KIND_SHARE)), caps))).toEqual(
			share
		);
		for (let seed = 1; seed <= 25; seed++) {
			const picked = pick(bank, topics, settings({ count: 16 }), seed);
			expect(count(picked, (q) => q.topic)).toEqual({ alpha: 4, beta: 4, gamma: 8 });
			const kinds = count(picked, (q) => q.kind);
			for (const [kind, n] of Object.entries(share)) {
				expect(Math.abs((kinds[kind] ?? 0) - n), `${kind}, seed ${seed}`).toBeLessThanOrEqual(1);
			}
		}
	});

	it('draws from the chosen topics only', () => {
		const chosen = settings({ count: 10, topics: ['beta'] });
		expect(eligible(bank, chosen)).toHaveLength(15);
		const picked = pick(bank, topics, chosen, 7);
		expect(picked).toHaveLength(10);
		expect(picked.every((q) => q.topic === 'beta')).toBe(true);
	});

	it('takes what there is when the bank has fewer questions than asked', () => {
		// 15 questions of the topic, two of them versions of one another.
		expect(pick(bank, topics, settings({ count: 40, topics: ['alpha'] }), 3)).toHaveLength(14);
	});

	it('lets the seed break a tie between topics of equal weight', () => {
		const chosen = settings({ count: 5, topics: ['alpha', 'beta'] });
		const larger = new Set<string>();
		for (let seed = 1; seed <= 40; seed++) {
			const by = count(pick(bank, topics, chosen, seed), (q) => q.topic);
			expect(by.alpha + by.beta).toBe(5);
			larger.add(by.alpha > by.beta ? 'alpha' : 'beta');
		}
		expect([...larger].sort()).toEqual(['alpha', 'beta']);
	});

	it('gives a rarer kind its share before a topic fills with commoner kinds', () => {
		const only = (id: string, kind: 'select' | 'choice', topic: string): Question =>
			({ ...byId.get(`alpha-${kind}-1`)!, id, topic }) as Question;
		const small: Question[] = [
			...[1, 2, 3, 4, 5].map((i) => only(`x-select-${i}`, 'select', 'alpha')),
			only('x-choice', 'choice', 'alpha'),
			...[1, 2, 3, 4, 5].map((i) => only(`y-select-${i}`, 'select', 'beta'))
		];
		for (let seed = 1; seed <= 30; seed++) {
			const picked = pick(small, topics, settings({ count: 8 }), seed);
			expect(
				count(picked, (q) => q.topic),
				`seed ${seed}`
			).toEqual({ alpha: 4, beta: 4 });
			expect(
				picked.map((q) => q.id),
				`seed ${seed}`
			).toContain('x-choice');
		}
	});

	it('gives different exams for different seeds and the same exam for the same seed', () => {
		const a = pick(bank, topics, settings(), 1).map((q) => q.id);
		expect(pick(bank, topics, settings(), 1).map((q) => q.id)).toEqual(a);
		expect(pick(bank, topics, settings(), 2).map((q) => q.id)).not.toEqual(a);
	});

	it('takes questions drawn less often first, when asked to', () => {
		const first = pick(bank, topics, settings({ count: 16 }), 11);
		const seen = Object.fromEntries(first.map((q) => [q.id, 1]));
		const second = pick(bank, topics, settings({ count: 16 }), 12, seen);
		// 29 questions are left unseen; the shares of topics and kinds can all be met from them.
		expect(second.filter((q) => seen[q.id])).toEqual([]);
		const again = pick(bank, topics, settings({ count: 16, preferUnseen: false }), 12, seen);
		expect(again.some((q) => seen[q.id])).toBe(true);
	});
});

describe('drawExam', () => {
	it('lays the questions out on pages', () => {
		const exam = drawExam(bank, topics, settings(), 42);
		expect(exam.items).toHaveLength(18);
		expect(exam.pages).toEqual([4, 4, 4, 3, 3]);
		expect(pageStarts(exam)).toEqual([0, 4, 8, 12, 15]);
		expect([0, 3, 4, 11, 12, 14, 15, 17].map((i) => pageOf(exam, i))).toEqual([
			0, 0, 1, 2, 3, 3, 4, 4
		]);
		expect(exam.seed).toBe(42);
	});

	it('orders by topic and bank position when asked to', () => {
		const exam = drawExam(bank, topics, settings({ order: 'topics' }), 42);
		const at = ids(exam).map((id) => bank.findIndex((q) => q.id === id));
		expect(at).toEqual([...at].sort((a, b) => a - b));
		const random = drawExam(bank, topics, settings({ order: 'random' }), 42);
		expect([...ids(random)].sort()).toEqual([...ids(exam)].sort());
		expect(ids(random)).not.toEqual(ids(exam));
	});

	it('shuffles options per question, or leaves them as written', () => {
		const shuffledExam = drawExam(bank, topics, settings(), 5);
		const plainExam = drawExam(bank, topics, settings({ shuffleOptions: false }), 5);
		let moved = 0;
		for (const item of shuffledExam.items) {
			const q = byId.get(item.id);
			const n = q?.kind === 'select' || q?.kind === 'choice' ? q.options.length : 0;
			expect([...item.options].sort()).toEqual(Array.from({ length: n }, (_, i) => i));
			if (item.options.some((v, i) => v !== i)) moved++;
		}
		expect(moved).toBeGreaterThan(3);
		for (const item of plainExam.items) expect(item.options).toEqual(item.options.map((_, i) => i));
		const q = bank[0];
		expect(optionOrder(q, 5, true)).toEqual(optionOrder(q, 5, true));
		expect(optionOrder(bank.find((b) => b.kind === 'fill') ?? q, 5, true)).toEqual([]);
	});

	it('stores the settings it used', () => {
		const exam = drawExam(
			bank,
			topics,
			settings({ count: 99, topics: ['alpha', 'beta', 'gamma'] }),
			1
		);
		expect(exam.settings.count).toBe(40);
		expect(exam.settings.topics).toEqual([]);
	});
});

describe('redraw and withSeen', () => {
	it('sets the same questions out again', () => {
		const exam = drawExam(bank, topics, settings(), 9);
		const again = redraw(exam, bank, topics, 10);
		expect([...ids(again)].sort()).toEqual([...ids(exam)].sort());
		expect(ids(again)).not.toEqual(ids(exam));
		expect(again.pages).toEqual(exam.pages);
		expect(again.seed).toBe(10);
	});

	it('counts the questions of an exam as drawn once more', () => {
		const exam = drawExam(bank, topics, settings({ count: 5 }), 9);
		const once = withSeen({}, exam);
		expect(Object.keys(once).sort()).toEqual([...ids(exam)].sort());
		expect(Object.values(withSeen(once, exam))).toEqual([2, 2, 2, 2, 2]);
	});
});
