import { describe, expect, it } from 'vitest';
import type { FillQuestion, OpenQuestion, Question, SelectQuestion } from './types';
import { bankProblems, questionProblems, type BankContext } from './validate';

const context: BankContext = {
	topics: new Set(['regalloc']),
	tools: new Set(['register-allocation'])
};

const select: SelectQuestion = {
	id: 'regalloc-edge',
	kind: 'select',
	topic: 'regalloc',
	prompt: 'Which statements about an edge of the graph are true?',
	options: [
		{ text: 'Both are live at some point.', correct: true, why: 'The condition for an edge.' },
		{ text: 'Both are live at every point.', correct: false, why: 'One point is enough.' },
		{ text: 'They cannot share a register.', correct: true, why: 'What an edge means.' },
		{ text: 'One of them is spilled.', correct: false, why: 'An edge forbids sharing only.' }
	],
	cite: { deck: '22', slide: 14 },
	explanation: 'An edge joins two temporaries that are live simultaneously at some point.'
};

const fill: FillQuestion = {
	id: 'regalloc-degree',
	kind: 'fill',
	topic: 'regalloc',
	prompt: 'Pick a node with fewer than [[1]] neighbors and put it on a [[2]].',
	blanks: [{ answer: 'k' }, { answer: 'stack' }, { label: 'Colors', answer: '4', match: 'number' }],
	cite: { deck: '22', slide: [23, 24] },
	explanation: 'The heuristic removes nodes with fewer than k neighbors onto a stack.',
	tool: 'register-allocation'
};

const open: OpenQuestion = {
	id: 'regalloc-why-spill',
	kind: 'open',
	topic: 'regalloc',
	prompt: 'Explain why the heuristic can fail on a graph that is k-colorable.',
	answer: 'Every node may have k or more neighbors although a coloring exists.',
	rubric: ['No node has fewer than k neighbors.', 'A coloring can still exist.'],
	cite: { deck: '22', slide: 38 },
	explanation: 'The heuristic gets stuck when no node has fewer than k neighbors.'
};

const problems = (q: Question) => questionProblems(q, context);

describe('questionProblems', () => {
	it('finds nothing wrong with well-formed questions', () => {
		expect(problems(select)).toEqual([]);
		expect(problems(fill)).toEqual([]);
		expect(problems(open)).toEqual([]);
		expect(problems({ ...select, kind: 'choice', options: select.options.slice(1) })).toEqual([]);
	});

	it('checks ids, topics, tools, points and citations', () => {
		expect(problems({ ...select, id: 'Edge' })).toContain(
			'id is not lowercase words joined by hyphens'
		);
		expect(problems({ ...select, topic: 'lexing' })).toContain(
			"topic is not one of the bank's: lexing"
		);
		expect(problems({ ...select, tool: 'nope' })).toContain('tool is not a tool: nope');
		expect(problems({ ...select, points: 0 })).toContain(
			'points is not a whole number from 1 to 10'
		);
		expect(problems({ ...select, cite: { deck: '99' as '22' } })).toHaveLength(1);
		expect(problems({ ...select, cite: { deck: '22', slide: [9, 3] } })).toHaveLength(1);
		expect(problems({ ...select, cite: { deck: '22', slide: 0 } })).toHaveLength(1);
	});

	it('checks the options of select-all and multiple-choice questions', () => {
		expect(problems({ ...select, options: select.options.slice(0, 3) })).toEqual([
			'has 3 options; a select question has 4 to 10'
		]);
		const none = select.options.map((o) => ({ ...o, correct: false }));
		expect(problems({ ...select, options: none })).toEqual(['has no correct option']);
		expect(problems({ ...select, kind: 'choice' })).toEqual([
			'has 2 correct options; multiple choice has one'
		]);
		const twice = [...select.options.slice(0, 3), { ...select.options[0], correct: false }];
		expect(problems({ ...select, options: twice })).toEqual(['has two options with the same text']);
		const bare = [{ ...select.options[0], why: '' }, ...select.options.slice(1)];
		expect(problems({ ...select, options: bare })).toEqual(['option 1 gives no reason']);
	});

	it('checks the blanks of a fill-in question', () => {
		expect(problems({ ...fill, prompt: 'Fewer than [[1]] and [[1]], on a [[4]].' })).toEqual([
			'marks a blank it does not have',
			'marks a blank twice',
			'blank 2 has neither a mark nor a label'
		]);
		expect(
			problems({ ...fill, blanks: [{ answer: 'k' }, { answer: 'x', match: 'number' }] })
		).toEqual(['blank 2: "x" is not a number', 'blank 2 does not accept its own answer']);
		expect(problems({ ...fill, blanks: [{ answer: 'k' }, { answer: ' ' }] })).toContain(
			'blank 2 has no answer'
		);
		expect(problems({ ...select, prompt: 'Which [[1]] statements are true?' })).toEqual([
			'a blank is marked in a question that has none'
		]);
	});

	it('checks a written question’s answer and rubric', () => {
		expect(problems({ ...open, rubric: ['One point.'] })).toEqual([
			'has 1 rubric points; a written question has 2 to 6'
		]);
		expect(problems({ ...open, answer: 'Short.' })).toEqual(['model answer is too short']);
	});

	it('checks marks and code blocks', () => {
		expect(problems({ ...select, prompt: 'Which statements about `x are true?' })).toEqual([
			'prompt has an unclosed mark: `'
		]);
		expect(problems({ ...select, code: 'a\tb' })).toEqual(['code has a tab']);
		expect(problems({ ...select, code: 'x'.repeat(79) })).toEqual([
			'code has a line over 78 characters'
		]);
		expect(problems({ ...select, code: 'a `b' })).toEqual([]);
	});

	it('holds every text to the site’s copy rules', () => {
		expect(
			problems({ ...select, explanation: 'This helps you see why an edge is drawn here.' })
		).toEqual(['explanation uses wording the site’s copy never uses'.replace('’', "'")]);
		expect(
			problems({ ...open, answer: 'The professor said that every node may have k neighbors.' })
		).toEqual(['answer names a person, a place or a course']);
	});
});

describe('bankProblems', () => {
	it('names the question of each problem, and ids used twice', () => {
		expect(bankProblems([select, fill, open], context)).toEqual([]);
		expect(bankProblems([select, { ...open, id: select.id, answer: 'Short.' }], context)).toEqual([
			'regalloc-edge: id is used twice',
			'regalloc-edge: model answer is too short'
		]);
	});
});
