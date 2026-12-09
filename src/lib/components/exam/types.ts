/**
 * Questions of an exam and the bank they are drawn from.
 *
 * A question's texts (`prompt`, an option's `text` and `why`, `explanation`,
 * an open question's `answer` and `rubric`) are plain text with three marks
 * (see `format.ts`): `` `code` `` for symbols, code and input, `**words**`
 * for words the question turns on, and, in the prompt or code block of a
 * fill-in question, `[[1]]`, `[[2]]`, … where the blanks stand. A blank line
 * separates paragraphs. `code` is shown as it is typed, in a fixed-width
 * block under the prompt.
 */
import type { Citation } from '$lib/lectures';

/** One answer option of a select-all or multiple-choice question. */
export interface Option {
	text: string;
	correct: boolean;
	/** Why the option is or is not correct; shown with the key. */
	why: string;
}

/**
 * How a typed answer is compared with a blank's key (see `match.ts`):
 * - `text`: words; letter case, spacing, hyphens and a leading article do not count
 * - `number`: a number, written as an integer, decimal, fraction or 0x… hex
 * - `set`: a list in any order, separated by commas (or by spaces when it has no comma)
 * - `sequence`: a list in order, separated the same way
 * - `code`: code or symbols; spacing does not count, letter case does
 */
export type MatchMode = 'text' | 'number' | 'set' | 'sequence' | 'code';

export interface Blank {
	/**
	 * What the blank asks for ("First(A)"). Names the field for screen readers;
	 * a blank that has no `[[n]]` mark stands under the prompt with this label.
	 */
	label?: string;
	/** The key, as the answer is shown. */
	answer: string;
	/** Other answers that count as correct. */
	accept?: readonly string[];
	/** Default `text`. */
	match?: MatchMode;
	/** A longer field, for a production, an instruction or a phrase. */
	wide?: boolean;
}

interface QuestionBase {
	/** Unique in the bank, lowercase words joined by hyphens: "regalloc-spill-choice". */
	id: string;
	/** A topic of the bank (the page lists them). */
	topic: string;
	prompt: string;
	/** A grammar, a program, a table: shown under the prompt in a fixed-width block. */
	code?: string;
	/** The slide the key rests on. */
	cite: Citation;
	/** Why the key is the key; shown after the exam is submitted. */
	explanation: string;
	/** What the question is worth; by default it depends on its kind (`pointsOf`). */
	points?: number;
	/** Questions with the same group are versions of one another: an exam holds at most one of them. */
	group?: string;
	/** Slug of a tool of this site that works such a problem. */
	tool?: string;
}

/** Select all that apply: 4 to 10 options, one or more of them correct. */
export interface SelectQuestion extends QuestionBase {
	kind: 'select';
	options: readonly Option[];
}

/** Multiple choice: 3 to 6 options, exactly one of them correct. */
export interface ChoiceQuestion extends QuestionBase {
	kind: 'choice';
	options: readonly Option[];
}

/** Fill in the blank: one to eight blanks, each compared with its key. */
export interface FillQuestion extends QuestionBase {
	kind: 'fill';
	blanks: readonly Blank[];
}

/** A written answer with reasoning, scored by its writer against the rubric. */
export interface OpenQuestion extends QuestionBase {
	kind: 'open';
	/** A model answer. */
	answer: string;
	/** The points a full answer makes, two to six; each is worth the same. */
	rubric: readonly string[];
}

export type Question = SelectQuestion | ChoiceQuestion | FillQuestion | OpenQuestion;
export type QuestionKind = Question['kind'];

export const KINDS: readonly QuestionKind[] = ['select', 'fill', 'open', 'choice'];

export const KIND_LABELS: Record<QuestionKind, string> = {
	select: 'Select all that apply',
	choice: 'Multiple choice',
	fill: 'Fill in the blank',
	open: 'Written answer'
};

/** A topic of a bank: what its questions are filed under. */
export interface ExamTopic {
	id: string;
	title: string;
	/** Share of an exam's questions, relative to the other topics. */
	weight: number;
}

/** What a question is worth: its own `points`, or 2 per blank (at most 6), 4 for select-all and written answers, 2 for multiple choice. */
export function pointsOf(q: Question): number {
	if (q.points !== undefined) return q.points;
	switch (q.kind) {
		case 'choice':
			return 2;
		case 'fill':
			return Math.min(6, 2 * q.blanks.length);
		default:
			return 4;
	}
}
