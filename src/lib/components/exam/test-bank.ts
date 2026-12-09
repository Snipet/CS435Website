/** A small bank for the specs of this folder: three topics, every kind, one group. */
import type { ExamTopic, Question } from './types';

export const topics: ExamTopic[] = [
	{ id: 'alpha', title: 'Alpha', weight: 1 },
	{ id: 'beta', title: 'Beta', weight: 1 },
	{ id: 'gamma', title: 'Gamma', weight: 2 }
];

const cite = { deck: '22', slide: 14 } as const;
const explanation = 'The slide states the rule the key applies.';

function select(id: string, topic: string, correct: boolean[], group?: string): Question {
	return {
		id,
		kind: 'select',
		topic,
		prompt: `Which statements hold for ${id}?`,
		options: correct.map((c, i) => ({
			text: `Statement ${i + 1}`,
			correct: c,
			why: 'By the rule.'
		})),
		cite,
		explanation,
		...(group ? { group } : {})
	};
}

function fill(id: string, topic: string, answers: string[]): Question {
	return {
		id,
		kind: 'fill',
		topic,
		prompt: answers.map((_, i) => `Blank [[${i + 1}]]`).join(' and '),
		blanks: answers.map((answer) => ({ answer })),
		cite,
		explanation
	};
}

function open(id: string, topic: string): Question {
	return {
		id,
		kind: 'open',
		topic,
		prompt: `Explain why ${id} holds.`,
		answer: 'It holds because of the rule on the slide.',
		rubric: ['Names the rule.', 'Applies it.', 'Concludes.'],
		cite,
		explanation
	};
}

function choice(id: string, topic: string, correct: number): Question {
	return {
		id,
		kind: 'choice',
		topic,
		prompt: `Which one is ${id}?`,
		options: [0, 1, 2, 3].map((i) => ({
			text: `Choice ${i + 1}`,
			correct: i === correct,
			why: 'By the rule.'
		})),
		cite,
		explanation
	};
}

export const bank: Question[] = [];
for (const topic of topics) {
	const t = topic.id;
	for (let i = 1; i <= 6; i++)
		bank.push(select(`${t}-select-${i}`, t, [true, false, i % 2 === 0, false, true]));
	bank.push(select(`${t}-version-a`, t, [true, false, false, false], `${t}-versions`));
	bank.push(select(`${t}-version-b`, t, [false, true, false, false], `${t}-versions`));
	for (let i = 1; i <= 4; i++) bank.push(fill(`${t}-fill-${i}`, t, ['stack', String(i)]));
	for (let i = 1; i <= 2; i++) bank.push(open(`${t}-open-${i}`, t));
	bank.push(choice(`${t}-choice-1`, t, 2));
}

export const byId = new Map(bank.map((q) => [q.id, q]));
