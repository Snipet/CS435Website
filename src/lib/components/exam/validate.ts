/**
 * Checks on the questions of a bank: the shape each kind must have, marks
 * that are well formed, keys that their own blanks accept, citations of decks
 * that exist, and copy that keeps to the site's rules. A bank's spec runs
 * them; a question with a problem is not shown to anyone.
 */
import { decks, type Citation } from '$lib/lectures';
import { blankMarks, codeBlankMarks, strayMarks } from './format';
import { itemsOf, matches, numberOf } from './match';
import type { Question } from './types';

export interface BankContext {
	/** Ids of the bank's topics. */
	topics: ReadonlySet<string>;
	/** Slugs of the site's tools. */
	tools: ReadonlySet<string>;
}

/** Wording the site's copy never uses (CLAUDE.md), and names it never gives. */
export const FORBIDDEN_COPY =
	/helps? you|\blearn|study (?:aid|guide)|intuition|explor(?:e|ing)|discover|common mistake|misconception|understand/i;
export const FORBIDDEN_NAMES = /universit|professor|instructor|\bDr\.|\b(?:CMSC|CS) ?\d{3}\b/i;

const ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/;

function citationProblems(cite: Citation): string[] {
	if (!(cite.deck in decks)) return [`cites a deck that is not in the catalog: ${cite.deck}`];
	const slides = cite.slide === undefined ? [] : [cite.slide].flat();
	if (slides.some((n) => !Number.isInteger(n) || n < 1))
		return ['cites a slide that is not a number'];
	if (slides.length === 2 && slides[0] >= slides[1])
		return ['cites a slide range that does not ascend'];
	return [];
}

/** Every text of a question a reader sees, with what it is. */
export function textsOf(q: Question): { where: string; text: string }[] {
	const out = [
		{ where: 'prompt', text: q.prompt },
		{ where: 'explanation', text: q.explanation }
	];
	if (q.code !== undefined) out.push({ where: 'code', text: q.code });
	if (q.kind === 'select' || q.kind === 'choice') {
		q.options.forEach((o, i) => {
			out.push({ where: `option ${i + 1}`, text: o.text });
			out.push({ where: `option ${i + 1} why`, text: o.why });
		});
	} else if (q.kind === 'fill') {
		q.blanks.forEach((b, i) => {
			if (b.label !== undefined) out.push({ where: `blank ${i + 1} label`, text: b.label });
		});
	} else {
		out.push({ where: 'answer', text: q.answer });
		q.rubric.forEach((r, i) => out.push({ where: `rubric ${i + 1}`, text: r }));
	}
	return out;
}

/** The problems of one question; none for a question that can go in an exam. */
export function questionProblems(q: Question, context: BankContext): string[] {
	const problems: string[] = [];
	const say = (text: string) => problems.push(text);

	if (!ID.test(q.id)) say('id is not lowercase words joined by hyphens');
	if (!context.topics.has(q.topic)) say(`topic is not one of the bank's: ${q.topic}`);
	if (q.tool !== undefined && !context.tools.has(q.tool)) say(`tool is not a tool: ${q.tool}`);
	if (q.points !== undefined && (!Number.isInteger(q.points) || q.points < 1 || q.points > 10)) {
		say('points is not a whole number from 1 to 10');
	}
	if (q.group !== undefined && !ID.test(q.group))
		say('group is not lowercase words joined by hyphens');
	problems.push(...citationProblems(q.cite));
	if (q.prompt.trim().length < 12) say('prompt is too short');
	if (q.explanation.trim().length < 20) say('explanation is too short');
	if (q.code !== undefined) {
		if (q.code.trim() === '') say('code is empty');
		if (q.code.includes('\t')) say('code has a tab');
		if (q.code.split('\n').some((l) => l.length > 78)) say('code has a line over 78 characters');
	}

	for (const { where, text } of textsOf(q)) {
		if (text !== text.trim() && where !== 'code') say(`${where} has outer spaces`);
		if (FORBIDDEN_COPY.test(text)) say(`${where} uses wording the site's copy never uses`);
		if (FORBIDDEN_NAMES.test(text)) say(`${where} names a person, a place or a course`);
		if (where === 'code') continue;
		const stray = strayMarks(text);
		if (stray.length) say(`${where} has an unclosed mark: ${stray.join(' ')}`);
	}

	const marked = [...blankMarks(q.prompt), ...codeBlankMarks(q.code ?? '')];
	if (q.kind !== 'fill' && marked.length) say('a blank is marked in a question that has none');
	for (const { where, text } of textsOf(q)) {
		if (where === 'prompt' || where === 'code') continue;
		if (blankMarks(text).length) say(`${where} marks a blank`);
	}

	if (q.kind === 'select' || q.kind === 'choice') {
		const [min, max] = q.kind === 'select' ? [4, 10] : [3, 6];
		const n = q.options.length;
		if (n < min || n > max) say(`has ${n} options; a ${q.kind} question has ${min} to ${max}`);
		const correct = q.options.filter((o) => o.correct).length;
		if (q.kind === 'choice' && correct !== 1)
			say(`has ${correct} correct options; multiple choice has one`);
		if (q.kind === 'select' && correct < 1) say('has no correct option');
		const texts = q.options.map((o) => o.text.trim().toLowerCase());
		if (new Set(texts).size !== texts.length) say('has two options with the same text');
		q.options.forEach((o, i) => {
			if (o.text.trim() === '') say(`option ${i + 1} is empty`);
			if (o.why.trim().length < 8) say(`option ${i + 1} gives no reason`);
		});
	} else if (q.kind === 'fill') {
		const n = q.blanks.length;
		if (n < 1 || n > 8) say(`has ${n} blanks; a fill-in question has 1 to 8`);
		if (marked.some((i) => i < 0 || i >= n)) say('marks a blank it does not have');
		if (new Set(marked).size !== marked.length) say('marks a blank twice');
		q.blanks.forEach((b, i) => {
			const name = `blank ${i + 1}`;
			if (!marked.includes(i) && !b.label?.trim()) say(`${name} has neither a mark nor a label`);
			if (b.answer.trim() === '') say(`${name} has no answer`);
			const mode = b.match ?? 'text';
			for (const key of [b.answer, ...(b.accept ?? [])]) {
				if (FORBIDDEN_NAMES.test(key)) say(`${name} names a person, a place or a course`);
				if (mode === 'number' && numberOf(key) === null) say(`${name}: "${key}" is not a number`);
				if (mode === 'sequence' && itemsOf(key).length === 0)
					say(`${name}: "${key}" lists nothing`);
			}
			if (!matches({ ...b, accept: [] }, b.answer)) say(`${name} does not accept its own answer`);
			const others = b.accept ?? [];
			if (new Set(others).size !== others.length) say(`${name} lists an accepted answer twice`);
		});
	} else {
		if (q.answer.trim().length < 20) say('model answer is too short');
		const n = q.rubric.length;
		if (n < 2 || n > 6) say(`has ${n} rubric points; a written question has 2 to 6`);
		if (q.rubric.some((r) => r.trim() === '')) say('has an empty rubric point');
	}
	return problems;
}

/** The problems of a bank: each question's, by id, and ids used twice. */
export function bankProblems(questions: readonly Question[], context: BankContext): string[] {
	const problems: string[] = [];
	const seen = new Set<string>();
	for (const q of questions) {
		if (seen.has(q.id)) problems.push(`${q.id}: id is used twice`);
		seen.add(q.id);
		for (const p of questionProblems(q, context)) problems.push(`${q.id}: ${p}`);
	}
	return problems;
}
