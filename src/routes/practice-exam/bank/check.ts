/**
 * What each file of the bank is checked against in its spec: the rules of
 * `$lib/components/exam/validate` with this site's topics and tools, and the
 * file's own topic.
 */
import { bankProblems, type BankContext } from '$lib/components/exam/validate';
import type { Question } from '$lib/components/exam/types';
import { tools } from '$lib/tools/registry';
import { topicById, topics } from '../topics';

export const context: BankContext = {
	topics: new Set(topics.map((t) => t.id)),
	tools: new Set(tools.map((t) => t.slug))
};

/**
 * The problems of one file of the bank, whose questions are all filed under
 * `topic`, carry its prefix in their id, and cite the topic's decks.
 */
export function fileProblems(questions: readonly Question[], topic: string): string[] {
	const problems = bankProblems(questions, context);
	const decks = topicById.get(topic)?.decks ?? [];
	for (const q of questions) {
		if (q.topic !== topic) problems.push(`${q.id}: topic is ${q.topic}, the file's is ${topic}`);
		if (!q.id.startsWith(`${topic}-`)) problems.push(`${q.id}: id does not start with "${topic}-"`);
		if (!decks.includes(q.cite.deck)) {
			problems.push(
				`${q.id}: cites deck ${q.cite.deck}, the topic's decks are ${decks.join(', ')}`
			);
		}
	}
	return problems;
}

/** How many questions of each kind a file holds. */
export function kindCounts(questions: readonly Question[]): Record<Question['kind'], number> {
	const counts = { select: 0, choice: 0, fill: 0, open: 0 };
	for (const q of questions) counts[q.kind]++;
	return counts;
}
