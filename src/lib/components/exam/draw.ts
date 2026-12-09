/**
 * Drawing an exam from a bank: which questions, in which order, on which
 * pages, with the options of each in which order. Everything random comes
 * from one seed, so the same seed, settings and bank give the same exam.
 */
import { rngOf, seedOf, shuffled } from './rng';
import type { ExamTopic, Question, QuestionKind } from './types';

/** `random`: shuffled. `topics`: in the order of the topics, and of the bank within a topic. */
export type Order = 'random' | 'topics';

/**
 * How a select-all question is scored (the names are those of the quiz tool
 * the exams are given in):
 * - `right-minus-wrong`: each option is worth an equal share; options marked rightly count for, options marked wrongly count against, never below zero
 * - `correct-answers`: an equal share for each option marked rightly
 * - `all-or-nothing`: full points only when every option is marked rightly
 */
export type Scheme = 'right-minus-wrong' | 'correct-answers' | 'all-or-nothing';

export const SCHEME_LABELS: Record<Scheme, string> = {
	'right-minus-wrong': 'Right minus wrong',
	'correct-answers': 'Correct answers',
	'all-or-nothing': 'All or nothing'
};

/** What each scheme does, in a sentence. */
export const SCHEME_NOTES: Record<Scheme, string> = {
	'right-minus-wrong':
		'Each option is worth an equal share of the points. An option marked rightly (a correct one selected, an incorrect one left) adds its share, an option marked wrongly takes one away; a question never scores below zero.',
	'correct-answers':
		'Each option is worth an equal share of the points and adds it when marked rightly (a correct one selected, an incorrect one left). Nothing is taken away.',
	'all-or-nothing': 'A question scores its points only when every option is marked rightly.'
};

export const ORDER_LABELS: Record<Order, string> = { random: 'Random', topics: 'By topic' };

export interface ExamSettings {
	/** Number of questions. */
	count: number;
	/** Number of pages the questions are spread over. */
	pages: number;
	order: Order;
	/** Whether the options of each question are shuffled too. */
	shuffleOptions: boolean;
	/** Ids of the topics to draw from; none means all. */
	topics: string[];
	/** Time limit in minutes; 0 for none. */
	minutes: number;
	/** Whether questions drawn less often before are taken first. */
	preferUnseen: boolean;
	scheme: Scheme;
}

export const DEFAULT_SETTINGS: ExamSettings = {
	count: 18,
	pages: 5,
	order: 'random',
	shuffleOptions: true,
	topics: [],
	minutes: 120,
	preferUnseen: true,
	scheme: 'right-minus-wrong'
};

export const COUNT_RANGE = [5, 40] as const;
export const PAGES_RANGE = [1, 8] as const;
export const MINUTES_RANGE = [0, 240] as const;

/** The share of each kind in an exam, where the bank allows it. */
export const KIND_SHARE: Record<QuestionKind, number> = {
	select: 0.5,
	fill: 0.28,
	open: 0.15,
	choice: 0.07
};

/** One question of an exam: its id, and the order its options are shown in (none for other kinds). */
export interface ExamItem {
	id: string;
	options: number[];
}

export interface Exam {
	seed: number;
	settings: ExamSettings;
	/** The questions in exam order. */
	items: ExamItem[];
	/** How many questions each page holds. */
	pages: number[];
}

/** How often each question has been drawn before, by id. */
export type Seen = Readonly<Record<string, number>>;

const clamp = (n: number, [min, max]: readonly [number, number]) =>
	Math.min(max, Math.max(min, Number.isFinite(n) ? Math.round(n) : min));

/** Settings within their ranges, with only topics that exist; a list naming every topic is the empty one. */
export function cleanSettings(settings: ExamSettings, topics: readonly ExamTopic[]): ExamSettings {
	const known = topics.filter((t) => settings.topics.includes(t.id)).map((t) => t.id);
	const count = clamp(settings.count, COUNT_RANGE);
	return {
		...settings,
		count,
		pages: Math.min(count, clamp(settings.pages, PAGES_RANGE)),
		minutes: clamp(settings.minutes, MINUTES_RANGE),
		topics: known.length === topics.length ? [] : known
	};
}

/**
 * Shares `total` among keys in proportion to their weights, no key getting
 * more than its cap: one at a time, to the key furthest below its share.
 * Less than `total` is given out when the caps do not allow it.
 */
export function quotas<K extends string>(
	total: number,
	weights: ReadonlyMap<K, number>,
	caps: ReadonlyMap<K, number>
): Map<K, number> {
	const out = new Map<K, number>([...weights.keys()].map((k) => [k, 0]));
	const sum = [...weights.values()].reduce((n, w) => n + w, 0) || 1;
	for (let given = 0; given < total; given++) {
		let best: K | null = null;
		let bestGap = -Infinity;
		for (const [k, weight] of weights) {
			const has = out.get(k) ?? 0;
			if (has >= (caps.get(k) ?? 0)) continue;
			const gap = (total * weight) / sum - has;
			if (gap > bestGap + 1e-9) [best, bestGap] = [k, gap];
		}
		if (best === null) break;
		out.set(best, (out.get(best) ?? 0) + 1);
	}
	return out;
}

/** Page sizes for `count` questions on `pages` pages: as even as they come, larger pages first. */
export function pageSizes(count: number, pages: number): number[] {
	const n = Math.max(1, Math.min(pages, count));
	const base = Math.floor(count / n);
	return Array.from({ length: n }, (_, i) => base + (i < count % n ? 1 : 0));
}

/** The order a question's options are shown in: shuffled from the seed and the question's id, or as written. */
export function optionOrder(q: Question, seed: number, shuffle: boolean): number[] {
	if (q.kind !== 'select' && q.kind !== 'choice') return [];
	const order = q.options.map((_, i) => i);
	return shuffle ? shuffled(order, rngOf(seedOf(q.id, seed))) : order;
}

/** How many questions an exam can take from these: a group counts once. */
export function drawable(questions: readonly Question[]): number {
	const groups = new Set(questions.flatMap((q) => (q.group === undefined ? [] : [q.group])));
	return questions.filter((q) => q.group === undefined).length + groups.size;
}

/** The questions the settings allow: those of the chosen topics. */
export function eligible(bank: readonly Question[], settings: ExamSettings): Question[] {
	if (settings.topics.length === 0) return [...bank];
	const chosen = new Set(settings.topics);
	return bank.filter((q) => chosen.has(q.topic));
}

/**
 * Picks the questions of an exam. Topics get their share by weight and kinds
 * theirs by `KIND_SHARE`, as far as the bank goes (a group counts once); a
 * share left over between topics of equal weight goes where the seed sends it.
 * When the settings prefer it, a question drawn less often before goes first;
 * among those, one that fills a topic's share goes before one that fills a
 * kind's, a rarer kind before a commoner one, and chance decides the rest. At
 * most one question of a group is taken.
 */
export function pick(
	bank: readonly Question[],
	topics: readonly ExamTopic[],
	settings: ExamSettings,
	seed: number,
	seen: Seen = {}
): Question[] {
	// Stable sort: chance still orders the questions of one kind.
	const pool = shuffled(eligible(bank, settings), rngOf(seed)).sort(
		(a, b) => KIND_SHARE[a.kind] - KIND_SHARE[b.kind]
	);
	const count = Math.min(settings.count, drawable(pool));
	const tally = <K extends string>(key: (q: Question) => K) => {
		const by = new Map<K, Question[]>();
		for (const q of pool) by.set(key(q), [...(by.get(key(q)) ?? []), q]);
		return new Map([...by].map(([k, qs]) => [k, drawable(qs)]));
	};
	// The topics in an order of the seed's, so that a tie between equal weights is the seed's to break.
	const topicLeft = quotas(
		count,
		new Map(shuffled(topics, rngOf(seedOf('topics', seed))).map((t) => [t.id, t.weight])),
		tally((q) => q.topic)
	);
	const kindLeft = quotas(
		count,
		new Map(Object.entries(KIND_SHARE) as [QuestionKind, number][]),
		tally((q) => q.kind)
	);
	const times = (q: Question) => (settings.preferUnseen ? (seen[q.id] ?? 0) : 0);

	const picked: Question[] = [];
	const taken = new Set<string>();
	const groups = new Set<string>();
	while (picked.length < count) {
		let best: Question | null = null;
		let bestScore = -1;
		for (const q of pool) {
			if (taken.has(q.id) || (q.group !== undefined && groups.has(q.group))) continue;
			const score =
				((topicLeft.get(q.topic) ?? 0) > 0 ? 2 : 0) + ((kindLeft.get(q.kind) ?? 0) > 0 ? 1 : 0);
			const fewer = best ? times(q) - times(best) : -1;
			if (fewer < 0 || (fewer === 0 && score > bestScore)) {
				best = q;
				bestScore = score;
			}
		}
		if (!best) break;
		picked.push(best);
		taken.add(best.id);
		if (best.group !== undefined) groups.add(best.group);
		topicLeft.set(best.topic, (topicLeft.get(best.topic) ?? 0) - 1);
		kindLeft.set(best.kind, (kindLeft.get(best.kind) ?? 0) - 1);
	}
	return picked;
}

/** The questions in exam order. */
function ordered(
	picked: readonly Question[],
	bank: readonly Question[],
	topics: readonly ExamTopic[],
	order: Order,
	seed: number
): Question[] {
	if (order === 'random') return shuffled(picked, rngOf(seedOf('order', seed)));
	const topicAt = new Map(topics.map((t, i) => [t.id, i]));
	const bankAt = new Map(bank.map((q, i) => [q.id, i]));
	const at = (q: Question) => [topicAt.get(q.topic) ?? topics.length, bankAt.get(q.id) ?? 0];
	return [...picked].sort((a, b) => at(a)[0] - at(b)[0] || at(a)[1] - at(b)[1]);
}

function examOf(questions: readonly Question[], settings: ExamSettings, seed: number): Exam {
	return {
		seed,
		settings,
		items: questions.map((q) => ({
			id: q.id,
			options: optionOrder(q, seed, settings.shuffleOptions)
		})),
		pages: pageSizes(questions.length, settings.pages)
	};
}

/** An exam drawn from the bank. */
export function drawExam(
	bank: readonly Question[],
	topics: readonly ExamTopic[],
	settings: ExamSettings,
	seed: number,
	seen: Seen = {}
): Exam {
	const clean = cleanSettings(settings, topics);
	const picked = pick(bank, topics, clean, seed, seen);
	return examOf(ordered(picked, bank, topics, clean.order, seed), clean, seed);
}

/** The same questions as another exam, set out again from a new seed (order, pages, options). */
export function redraw(
	exam: Exam,
	bank: readonly Question[],
	topics: readonly ExamTopic[],
	seed: number
): Exam {
	const byId = new Map(bank.map((q) => [q.id, q]));
	const questions = exam.items.flatMap((item) => byId.get(item.id) ?? []);
	return examOf(ordered(questions, bank, topics, exam.settings.order, seed), exam.settings, seed);
}

/** The first question of each page, as an index into the exam's items. */
export function pageStarts(exam: Exam): number[] {
	const starts: number[] = [];
	let at = 0;
	for (const size of exam.pages) {
		starts.push(at);
		at += size;
	}
	return starts;
}

/** The page (from 0) that holds the item at `index`. */
export function pageOf(exam: Exam, index: number): number {
	const starts = pageStarts(exam);
	let page = 0;
	for (let i = 0; i < starts.length; i++) if (starts[i] <= index) page = i;
	return page;
}

/** The counts of earlier draws with the questions of one more exam added. */
export function withSeen(seen: Seen, exam: Exam): Record<string, number> {
	const out = { ...seen };
	for (const item of exam.items) out[item.id] = (out[item.id] ?? 0) + 1;
	return out;
}
