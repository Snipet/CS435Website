/**
 * Answers to the questions of an exam and their marks.
 *
 * Multiple choice, select-all and fill-in answers are marked from the key. A
 * written answer is marked by its writer, who ticks the rubric points the
 * answer makes; the writer can also overrule the mark of a blank, for an
 * answer that says the key in other words.
 */
import type { Scheme } from './draw';
import { matches } from './match';
import { pointsOf, type Question } from './types';

/** Option indexes are those of the question's `options`, whatever order they were shown in. */
export type Answer =
	| { kind: 'select'; picked: number[] }
	| { kind: 'choice'; picked: number | null }
	| { kind: 'fill'; values: string[] }
	| { kind: 'open'; text: string };

/** The marks a person gives their own answer after submitting. */
export interface SelfMark {
	/** Written answer: for each rubric point, whether the answer makes it. */
	rubric?: boolean[];
	/** Fill-in: blanks whose mark is overruled, by index → counts as right or not. */
	blanks?: Record<number, boolean>;
}

export type Outcome = 'correct' | 'partial' | 'incorrect' | 'blank' | 'unscored';

export interface Mark {
	/** What the question is worth. */
	points: number;
	/** What the answer earned; null for a written answer its writer has not marked yet. */
	earned: number | null;
	outcome: Outcome;
	/**
	 * Per option, whether it is marked rightly (picked when correct, left when
	 * not); per blank, whether its answer counts; per rubric point, whether it
	 * is ticked.
	 */
	parts: boolean[];
}

export function emptyAnswer(q: Question): Answer {
	switch (q.kind) {
		case 'select':
			return { kind: 'select', picked: [] };
		case 'choice':
			return { kind: 'choice', picked: null };
		case 'fill':
			return { kind: 'fill', values: q.blanks.map(() => '') };
		case 'open':
			return { kind: 'open', text: '' };
	}
}

/** The answer if it is one to this question's kind, an empty answer otherwise. */
export function answerFor(q: Question, answer: Answer | undefined): Answer {
	if (!answer || answer.kind !== q.kind) return emptyAnswer(q);
	if (answer.kind === 'fill' && q.kind === 'fill') {
		return { kind: 'fill', values: q.blanks.map((_, i) => answer.values[i] ?? '') };
	}
	return answer;
}

/** How far a question is answered: `part` is a fill-in question with some blanks still empty. */
export function progress(q: Question, answer: Answer | undefined): 'none' | 'part' | 'done' {
	const a = answerFor(q, answer);
	switch (a.kind) {
		case 'select':
			return a.picked.length > 0 ? 'done' : 'none';
		case 'choice':
			return a.picked !== null ? 'done' : 'none';
		case 'open':
			return a.text.trim() !== '' ? 'done' : 'none';
		case 'fill': {
			const filled = a.values.filter((v) => v.trim() !== '').length;
			return filled === 0 ? 'none' : filled === a.values.length ? 'done' : 'part';
		}
	}
}

function outcomeOf(earned: number, points: number): Outcome {
	if (earned >= points - 1e-9) return 'correct';
	return earned > 1e-9 ? 'partial' : 'incorrect';
}

/** The mark of an answer. An unanswered question earns nothing under every scheme. */
export function grade(
	q: Question,
	answer: Answer | undefined,
	scheme: Scheme,
	self: SelfMark = {}
): Mark {
	const points = pointsOf(q);
	const a = answerFor(q, answer);
	const blank = progress(q, a) === 'none';

	if (q.kind === 'select' && a.kind === 'select') {
		const picked = new Set(a.picked);
		const parts = q.options.map((o, i) => picked.has(i) === o.correct);
		if (blank) return { points, earned: 0, outcome: 'blank', parts };
		const n = parts.length;
		const right = parts.filter(Boolean).length;
		const share =
			scheme === 'all-or-nothing'
				? right === n
					? 1
					: 0
				: scheme === 'correct-answers'
					? right / n
					: Math.max(0, (right - (n - right)) / n);
		const earned = points * share;
		return { points, earned, outcome: outcomeOf(earned, points), parts };
	}
	if (q.kind === 'choice' && a.kind === 'choice') {
		const parts = q.options.map((o, i) => (a.picked === i) === o.correct);
		if (blank) return { points, earned: 0, outcome: 'blank', parts };
		const earned = a.picked !== null && q.options[a.picked]?.correct ? points : 0;
		return { points, earned, outcome: outcomeOf(earned, points), parts };
	}
	if (q.kind === 'fill' && a.kind === 'fill') {
		const parts = q.blanks.map((b, i) => self.blanks?.[i] ?? matches(b, a.values[i] ?? ''));
		const earned = (points * parts.filter(Boolean).length) / parts.length;
		if (blank && earned === 0) return { points, earned: 0, outcome: 'blank', parts };
		return { points, earned, outcome: outcomeOf(earned, points), parts };
	}
	if (q.kind === 'open' && a.kind === 'open') {
		if (blank) return { points, earned: 0, outcome: 'blank', parts: q.rubric.map(() => false) };
		if (!self.rubric) return { points, earned: null, outcome: 'unscored', parts: [] };
		const parts = q.rubric.map((_, i) => self.rubric?.[i] ?? false);
		const earned = (points * parts.filter(Boolean).length) / parts.length;
		return { points, earned, outcome: outcomeOf(earned, points), parts };
	}
	return { points, earned: 0, outcome: 'blank', parts: [] };
}

export interface Total {
	/** Points earned on the marked questions. */
	earned: number;
	/** Points of all questions. */
	points: number;
	/** Points of the written answers not marked yet. */
	pending: number;
	/** Number of questions. */
	count: number;
	/** Number of written answers not marked yet. */
	unscored: number;
}

export function total(marks: Iterable<Mark>): Total {
	const out: Total = { earned: 0, points: 0, pending: 0, count: 0, unscored: 0 };
	for (const m of marks) {
		out.count++;
		out.points += m.points;
		if (m.earned === null) {
			out.pending += m.points;
			out.unscored++;
		} else out.earned += m.earned;
	}
	return out;
}

/** Points as they are shown: whole, or with up to two decimals ("3", "2.5", "1.33"). */
export function formatPoints(n: number): string {
	return String(Math.round(n * 100) / 100);
}

/** Earned points as a percentage of the points marked so far, rounded; null when nothing is marked. */
export function percent(t: Total): number | null {
	const marked = t.points - t.pending;
	return marked > 0 ? Math.round((100 * t.earned) / marked) : null;
}
