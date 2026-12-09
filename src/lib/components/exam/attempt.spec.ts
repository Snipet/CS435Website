import { describe, expect, it } from 'vitest';
import {
	clock,
	duration,
	marksOf,
	newAttempt,
	parseAttempt,
	parsePast,
	parseSeen,
	parseSettings,
	pastOf,
	questionsOf,
	secondsLeft,
	seenCount,
	withPast,
	type Attempt
} from './attempt';
import { DEFAULT_SETTINGS, drawExam } from './draw';
import { total } from './grade';
import { bank, byId, topics } from './test-bank';

const START = 1_800_000_000_000;
const exam = drawExam(
	bank,
	topics,
	{ ...DEFAULT_SETTINGS, count: 8, pages: 2, order: 'topics' },
	77
);
const fresh = (): Attempt => newAttempt(exam, START);
const round = (attempt: unknown) => parseAttempt(JSON.stringify(attempt), byId);

describe('an attempt', () => {
	it('starts empty on the first page', () => {
		expect(fresh()).toMatchObject({
			answers: {},
			flagged: [],
			page: 0,
			startedAt: START,
			submittedAt: null
		});
		expect(questionsOf(fresh(), byId).map((q) => q.id)).toEqual(exam.items.map((i) => i.id));
	});

	it('is marked question by question', () => {
		const attempt = fresh();
		const first = questionsOf(attempt, byId).find((q) => q.kind === 'select');
		if (first?.kind !== 'select') throw new Error('no select question');
		attempt.answers[first.id] = {
			kind: 'select',
			picked: first.options.flatMap((o, i) => (o.correct ? [i] : []))
		};
		const marks = marksOf(attempt, byId);
		expect(marks.size).toBe(8);
		expect(marks.get(first.id)?.outcome).toBe('correct');
		expect(total(marks.values()).earned).toBe(4);
	});

	it('knows the time left', () => {
		const attempt = fresh();
		expect(secondsLeft(attempt, START)).toBe(7200);
		expect(secondsLeft(attempt, START + 90_000)).toBe(7110);
		expect(secondsLeft(attempt, START + 7_260_000)).toBe(-60);
		expect(secondsLeft({ ...attempt, submittedAt: START + 60_000 }, START + 999_000)).toBe(7140);
		const untimed = newAttempt({ ...exam, settings: { ...exam.settings, minutes: 0 } }, START);
		expect(secondsLeft(untimed, START)).toBeNull();
	});
});

describe('clock and duration', () => {
	it('write seconds as a clock', () => {
		expect([7170, 3600, 245, 59, 0, -5].map(clock)).toEqual([
			'1:59:30',
			'1:00:00',
			'4:05',
			'0:59',
			'0:00',
			'0:00'
		]);
	});

	it('write a length of time in words', () => {
		expect([4320, 2880, 59, 3600, 7200].map(duration)).toEqual([
			'1 h 12 min',
			'48 min',
			'under a minute',
			'1 h',
			'2 h'
		]);
	});
});

describe('parseAttempt', () => {
	it('reads back what was stored', () => {
		const attempt = fresh();
		const questions = questionsOf(attempt, byId);
		const select = questions.find((q) => q.kind === 'select');
		const fill = questions.find((q) => q.kind === 'fill');
		const open = questions.find((q) => q.kind === 'open');
		if (!select || !fill || !open) throw new Error('the exam lacks a kind');
		attempt.answers[select.id] = { kind: 'select', picked: [0, 2] };
		attempt.answers[fill.id] = { kind: 'fill', values: ['stack', ''] };
		attempt.answers[open.id] = { kind: 'open', text: 'Because of the rule.' };
		attempt.flagged = [fill.id];
		attempt.page = 1;
		attempt.submittedAt = START + 5000;
		attempt.self[open.id] = { rubric: [true, false, true] };
		attempt.self[fill.id] = { blanks: { 1: true } };
		expect(round(attempt)).toEqual(attempt);
	});

	it('reads text that is not an attempt as none', () => {
		for (const text of [
			null,
			'',
			'x',
			'[]',
			'{}',
			'{"exam":{}}',
			JSON.stringify({ exam, startedAt: 'now' })
		]) {
			expect(parseAttempt(text, byId), String(text)).toBeNull();
		}
	});

	it('reads an attempt at questions the bank no longer has as none', () => {
		const attempt = fresh();
		attempt.exam = {
			...exam,
			items: [{ id: 'gone-question', options: [] }, ...exam.items.slice(1)]
		};
		expect(round(attempt)).toBeNull();
	});

	it('wants pages that hold exactly the questions, and option orders that fit them', () => {
		expect(round({ ...fresh(), exam: { ...exam, pages: [4, 3] } })).toBeNull();
		expect(round({ ...fresh(), exam: { ...exam, pages: [8, 0] } })).toBeNull();
		const select = exam.items.find((i) => i.options.length > 0);
		const items = exam.items.map((i) => (i === select ? { ...i, options: [0, 0, 1] } : i));
		expect(round({ ...fresh(), exam: { ...exam, items } })).toBeNull();
		expect(
			round({ ...fresh(), exam: { ...exam, items: [...exam.items, exam.items[0]], pages: [5, 4] } })
		).toBeNull();
	});

	it('drops answers, flags and marks that do not fit, and keeps the rest', () => {
		const attempt = fresh();
		const questions = questionsOf(attempt, byId);
		const select = questions.find((q) => q.kind === 'select');
		const fill = questions.find((q) => q.kind === 'fill');
		if (!select || !fill) throw new Error('the exam lacks a kind');
		const stored = {
			...attempt,
			page: 7,
			answers: {
				[select.id]: { kind: 'select', picked: [9, 1, 1, 'x'] },
				[fill.id]: { kind: 'open', text: 'wrong kind' },
				'not-in-exam': { kind: 'select', picked: [0] }
			},
			flagged: [fill.id, 'not-in-exam', 4],
			self: { [select.id]: { rubric: [true] }, 'not-in-exam': { rubric: [true] } },
			submittedAt: 'later'
		};
		expect(round(stored)).toEqual({
			...attempt,
			answers: { [select.id]: { kind: 'select', picked: [1] } },
			flagged: [fill.id]
		});
	});

	it('brings stored settings into shape', () => {
		const stored = {
			...fresh(),
			exam: { ...exam, settings: { count: 'many', order: 'sideways', minutes: 30 } }
		};
		expect(round(stored)?.exam.settings).toEqual({ ...DEFAULT_SETTINGS, minutes: 30 });
	});
});

describe('parseSettings', () => {
	it('takes each stored setting that fits and the default otherwise', () => {
		expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
		expect(parseSettings('nonsense')).toEqual(DEFAULT_SETTINGS);
		expect(
			parseSettings(
				JSON.stringify({
					count: 20,
					pages: 4,
					order: 'topics',
					shuffleOptions: false,
					topics: ['beta', 3],
					scheme: 'all-or-nothing',
					minutes: 0,
					preferUnseen: false
				})
			)
		).toEqual({
			count: 20,
			pages: 4,
			order: 'topics',
			shuffleOptions: false,
			topics: ['beta'],
			scheme: 'all-or-nothing',
			minutes: 0,
			preferUnseen: false
		});
		expect(parseSettings(JSON.stringify({ count: 4, pages: 99, minutes: 1.5 }))).toEqual(
			DEFAULT_SETTINGS
		);
	});
});

describe('what was drawn before', () => {
	it('is read as counts by id', () => {
		expect(parseSeen(JSON.stringify({ a: 2, b: 0, c: 'x', d: 1.5, e: 1 }))).toEqual({ a: 2, e: 1 });
		expect(parseSeen('[1]')).toEqual({});
		expect(parseSeen(null)).toEqual({});
	});

	it('is counted against the bank', () => {
		expect(seenCount({ [bank[0].id]: 2, [bank[1].id]: 1, gone: 3 }, bank)).toBe(2);
	});
});

describe('earlier attempts', () => {
	const sum = { earned: 30, points: 50, pending: 4, count: 8, unscored: 1 };

	it('are kept once submitted', () => {
		expect(pastOf(fresh(), sum)).toBeNull();
		expect(pastOf({ ...fresh(), submittedAt: START + 600_000 }, sum)).toEqual({
			at: START + 600_000,
			count: 8,
			earned: 30,
			points: 50,
			pending: 4,
			seconds: 600
		});
	});

	it('are listed newest first, an attempt marked again taking the place of itself', () => {
		const a = { at: 1, count: 8, earned: 1, points: 50, pending: 4, seconds: 60 };
		const b = { ...a, at: 2 };
		expect(withPast([a], b)).toEqual([b, a]);
		expect(withPast([b, a], { ...a, earned: 5, pending: 0 })).toEqual([
			b,
			{ ...a, earned: 5, pending: 0 }
		]);
		const many = Array.from({ length: 25 }, (_, i) => ({ ...a, at: i + 10 }));
		expect(many.reduce(withPast, [] as (typeof a)[])).toHaveLength(20);
	});

	it('are read back from stored text', () => {
		const a = { at: 1, count: 8, earned: 1, points: 50, pending: 4, seconds: 60 };
		expect(
			parsePast(JSON.stringify([a, { ...a, at: 5 }, { at: 'x' }, null, { ...a, earned: -1 }]))
		).toEqual([{ ...a, at: 5 }, a]);
		expect(parsePast('{}')).toEqual([]);
	});
});
