/**
 * An attempt at an exam, as the page keeps it in the browser: the exam drawn,
 * the answers so far, the questions flagged, the page shown, when it was
 * started and submitted, and the marks its writer gave after submitting.
 *
 * What is read back from storage is checked piece by piece: text that is not
 * an attempt of this shape, or that names a question the bank no longer has,
 * reads as no attempt.
 */
import {
	COUNT_RANGE,
	DEFAULT_SETTINGS,
	MINUTES_RANGE,
	PAGES_RANGE,
	type Exam,
	type ExamItem,
	type ExamSettings,
	type Order,
	type Scheme,
	type Seen
} from './draw';
import { answerFor, grade, type Answer, type Mark, type SelfMark, type Total } from './grade';
import type { Question } from './types';

export interface Attempt {
	exam: Exam;
	/** Answers by question id; a question without one is unanswered. */
	answers: Record<string, Answer>;
	/** Ids of the questions flagged to come back to. */
	flagged: string[];
	/** The page shown, from 0. */
	page: number;
	/** When the attempt was started, in milliseconds since the epoch. */
	startedAt: number;
	/** When it was submitted; null while it is being taken. */
	submittedAt: number | null;
	/** The marks its writer gave, by question id. */
	self: Record<string, SelfMark>;
}

export function newAttempt(exam: Exam, now: number): Attempt {
	return { exam, answers: {}, flagged: [], page: 0, startedAt: now, submittedAt: null, self: {} };
}

/** The questions of an attempt in exam order; an id the bank does not have is left out. */
export function questionsOf(attempt: Attempt, byId: ReadonlyMap<string, Question>): Question[] {
	return attempt.exam.items.flatMap((item) => byId.get(item.id) ?? []);
}

/** The mark of every question of an attempt, by id. */
export function marksOf(attempt: Attempt, byId: ReadonlyMap<string, Question>): Map<string, Mark> {
	const scheme = attempt.exam.settings.scheme;
	return new Map(
		questionsOf(attempt, byId).map((q) => [
			q.id,
			grade(q, attempt.answers[q.id], scheme, attempt.self[q.id])
		])
	);
}

/** Seconds left of the time limit at `now`: negative once it has run out, null without a limit. */
export function secondsLeft(attempt: Attempt, now: number): number | null {
	const minutes = attempt.exam.settings.minutes;
	if (minutes <= 0) return null;
	const end = attempt.submittedAt ?? now;
	return Math.round(minutes * 60 - (end - attempt.startedAt) / 1000);
}

/** Seconds as a clock: "1:59:30", "4:05", and "0:00" for anything below zero. */
export function clock(seconds: number): string {
	const s = Math.max(0, Math.floor(seconds));
	const two = (n: number) => String(n).padStart(2, '0');
	const h = Math.floor(s / 3600);
	const m = Math.floor((s % 3600) / 60);
	return h > 0 ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/** A length of time in words: "1 h 12 min", "2 h", "48 min", "under a minute". */
export function duration(seconds: number): string {
	const minutes = Math.floor(Math.max(0, seconds) / 60);
	if (minutes < 1) return 'under a minute';
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	if (h === 0) return `${m} min`;
	return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

// ---------------------------------------------------------------------------
// Reading stored text
// ---------------------------------------------------------------------------

const isObject = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const within = (v: unknown, [min, max]: readonly [number, number]): v is number =>
	isInt(v) && v >= min && v <= max;

const ORDERS: readonly Order[] = ['random', 'topics'];
const SCHEMES: readonly Scheme[] = ['right-minus-wrong', 'correct-answers', 'all-or-nothing'];

function json(text: string | null): unknown {
	if (text === null) return null;
	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
}

/** Settings from a stored value: each one that is of the right kind and in range, the default otherwise. */
export function settingsOf(value: unknown): ExamSettings {
	const out: ExamSettings = { ...DEFAULT_SETTINGS, topics: [] };
	if (!isObject(value)) return out;
	if (within(value.count, COUNT_RANGE)) out.count = value.count;
	if (within(value.pages, PAGES_RANGE)) out.pages = value.pages;
	if (within(value.minutes, MINUTES_RANGE)) out.minutes = value.minutes;
	if (ORDERS.includes(value.order as Order)) out.order = value.order as Order;
	if (SCHEMES.includes(value.scheme as Scheme)) out.scheme = value.scheme as Scheme;
	if (typeof value.shuffleOptions === 'boolean') out.shuffleOptions = value.shuffleOptions;
	if (typeof value.preferUnseen === 'boolean') out.preferUnseen = value.preferUnseen;
	if (Array.isArray(value.topics)) {
		out.topics = value.topics.filter((t): t is string => typeof t === 'string');
	}
	return out;
}

export function parseSettings(text: string | null): ExamSettings {
	return settingsOf(json(text));
}

/** An item whose question is in the bank and whose option order is a permutation of the question's options. */
function itemOf(value: unknown, byId: ReadonlyMap<string, Question>): ExamItem | null {
	if (!isObject(value) || typeof value.id !== 'string' || !Array.isArray(value.options))
		return null;
	const q = byId.get(value.id);
	if (!q) return null;
	const n = q.kind === 'select' || q.kind === 'choice' ? q.options.length : 0;
	const order = value.options.filter(isInt);
	const sorted = [...order].sort((a, b) => a - b);
	if (order.length !== n || sorted.some((v, i) => v !== i)) return null;
	return { id: value.id, options: order };
}

function answerOf(value: unknown, q: Question): Answer | null {
	if (!isObject(value) || value.kind !== q.kind) return null;
	if (q.kind === 'select') {
		if (!Array.isArray(value.picked)) return null;
		const picked = value.picked.filter(
			(i): i is number => isInt(i) && i >= 0 && i < q.options.length
		);
		return { kind: 'select', picked: [...new Set(picked)].sort((a, b) => a - b) };
	}
	if (q.kind === 'choice') {
		const p = value.picked;
		return { kind: 'choice', picked: isInt(p) && p >= 0 && p < q.options.length ? p : null };
	}
	if (q.kind === 'fill') {
		if (!Array.isArray(value.values)) return null;
		const values = value.values;
		return {
			kind: 'fill',
			values: q.blanks.map((_, i) => (typeof values[i] === 'string' ? values[i] : ''))
		};
	}
	return typeof value.text === 'string' ? { kind: 'open', text: value.text } : null;
}

function selfOf(value: unknown, q: Question): SelfMark | null {
	if (!isObject(value)) return null;
	const out: SelfMark = {};
	if (q.kind === 'open' && Array.isArray(value.rubric)) {
		const rubric = value.rubric;
		out.rubric = q.rubric.map((_, i) => rubric[i] === true);
	}
	if (q.kind === 'fill' && isObject(value.blanks)) {
		out.blanks = {};
		for (const [key, on] of Object.entries(value.blanks)) {
			const i = Number(key);
			if (isInt(i) && i >= 0 && i < q.blanks.length && typeof on === 'boolean') out.blanks[i] = on;
		}
	}
	return out.rubric || out.blanks ? out : null;
}

/** The attempt in stored text, or null when the text holds none that fits the bank. */
export function parseAttempt(
	text: string | null,
	byId: ReadonlyMap<string, Question>
): Attempt | null {
	const value = json(text);
	if (!isObject(value) || !isObject(value.exam)) return null;
	const exam = value.exam;
	if (!isInt(exam.seed) || !Array.isArray(exam.items) || !Array.isArray(exam.pages)) return null;
	const items = exam.items.map((item) => itemOf(item, byId));
	if (items.length === 0 || items.some((item) => item === null)) return null;
	if (new Set(items.map((item) => item?.id)).size !== items.length) return null;
	const pages = exam.pages.filter((n): n is number => isInt(n) && n > 0);
	if (pages.length !== exam.pages.length || pages.reduce((n, p) => n + p, 0) !== items.length)
		return null;
	if (!isInt(value.startedAt)) return null;

	const out: Attempt = {
		exam: {
			seed: exam.seed,
			settings: settingsOf(exam.settings),
			items: items as ExamItem[],
			pages
		},
		answers: {},
		flagged: [],
		page: within(value.page, [0, pages.length - 1]) ? value.page : 0,
		startedAt: value.startedAt,
		submittedAt: isInt(value.submittedAt) ? value.submittedAt : null,
		self: {}
	};
	const ids = new Set(out.exam.items.map((item) => item.id));
	if (isObject(value.answers)) {
		for (const [id, stored] of Object.entries(value.answers)) {
			const q = ids.has(id) ? byId.get(id) : undefined;
			const answer = q ? answerOf(stored, q) : null;
			if (q && answer) out.answers[id] = answerFor(q, answer);
		}
	}
	if (isObject(value.self)) {
		for (const [id, stored] of Object.entries(value.self)) {
			const q = ids.has(id) ? byId.get(id) : undefined;
			const self = q ? selfOf(stored, q) : null;
			if (self) out.self[id] = self;
		}
	}
	if (Array.isArray(value.flagged)) {
		out.flagged = value.flagged.filter((id): id is string => typeof id === 'string' && ids.has(id));
	}
	return out;
}

/** How often each question was drawn, from stored text: an object of positive whole numbers by id. */
export function parseSeen(text: string | null): Record<string, number> {
	const value = json(text);
	const out: Record<string, number> = {};
	if (!isObject(value)) return out;
	for (const [id, n] of Object.entries(value)) if (isInt(n) && n > 0) out[id] = n;
	return out;
}

/** How many questions of a bank have been drawn at least once. */
export function seenCount(seen: Seen, bank: readonly Question[]): number {
	return bank.filter((q) => (seen[q.id] ?? 0) > 0).length;
}

/** A submitted attempt, as the list of earlier attempts keeps it. */
export interface PastAttempt {
	/** When it was submitted, in milliseconds since the epoch. */
	at: number;
	count: number;
	earned: number;
	points: number;
	/** Points of written answers that were not marked. */
	pending: number;
	/** Seconds from start to submitting. */
	seconds: number;
}

export const PAST_LIMIT = 20;

export function pastOf(attempt: Attempt, sum: Total): PastAttempt | null {
	if (attempt.submittedAt === null) return null;
	return {
		at: attempt.submittedAt,
		count: sum.count,
		earned: sum.earned,
		points: sum.points,
		pending: sum.pending,
		seconds: Math.max(0, Math.round((attempt.submittedAt - attempt.startedAt) / 1000))
	};
}

/** The earlier attempts in stored text, newest first; entries that are not one are skipped. */
export function parsePast(text: string | null): PastAttempt[] {
	const value = json(text);
	if (!Array.isArray(value)) return [];
	const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
	return value
		.filter(
			(v): v is PastAttempt =>
				isObject(v) &&
				isInt(v.at) &&
				isInt(v.count) &&
				num(v.earned) &&
				num(v.points) &&
				num(v.pending) &&
				num(v.seconds)
		)
		.map(({ at, count, earned, points, pending, seconds }) => ({
			at,
			count,
			earned,
			points,
			pending,
			seconds
		}))
		.sort((a, b) => b.at - a.at)
		.slice(0, PAST_LIMIT);
}

/** The list with one attempt put in: an entry submitted at the same moment is replaced (its marks changed). */
export function withPast(list: readonly PastAttempt[], entry: PastAttempt): PastAttempt[] {
	return [entry, ...list.filter((p) => p.at !== entry.at)]
		.sort((a, b) => b.at - a.at)
		.slice(0, PAST_LIMIT);
}
