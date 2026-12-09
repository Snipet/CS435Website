import { describe, expect, it } from 'vitest';
import { sameAnswer } from '$lib/components/exam/match';
import type { Question } from '$lib/components/exam/types';
import {
	analyzeProgram,
	layoutData,
	liveAt,
	parseData,
	stackAt,
	treeAt,
	type ArView,
	type FieldKind,
	type Run,
	type TreeNode
} from '$lib/theory/activation';
import { fileProblems, kindCounts } from './check';
import { questions } from './runtime';

describe('practice exam bank: runtime', () => {
	it('has no question with a problem', () => {
		expect(fileProblems(questions, 'runtime')).toEqual([]);
	});

	it('is mostly select-all and fill-in questions, with few multiple choice', () => {
		const counts = kindCounts(questions);
		expect(counts.select).toBeGreaterThanOrEqual(counts.choice * 3);
		expect(counts.select + counts.fill).toBeGreaterThanOrEqual(questions.length * 0.65);
		expect(counts.open).toBeGreaterThanOrEqual(2);
	});
});

/** The question with this id, which must be of this kind. */
function question<K extends Question['kind']>(id: string, kind: K): Extract<Question, { kind: K }> {
	const q = questions.find((x) => x.id === id);
	if (!q || q.kind !== kind) throw new Error(`the bank has no ${kind} question ${id}`);
	return q as Extract<Question, { kind: K }>;
}

/** The run of a question's program, which the engine must read without a diagnostic. */
function load(text: string | undefined) {
	const a = analyzeProgram(text ?? '');
	expect(a.diagnostics).toEqual([]);
	return { run: a.run!, sites: a.sites };
}

/**
 * The key of each option against what the engine finds. Every option must be
 * listed, or named in `stated`: an option that repeats or alters a statement
 * of the slides, with nothing to compute.
 */
function expectOptions(id: string, found: Record<string, boolean>, stated: string[] = []) {
	const q = question(id, 'select');
	const texts = q.options.map((o) => o.text);
	expect([...texts].sort()).toEqual([...Object.keys(found), ...stated].sort());
	for (const o of q.options) {
		if (!stated.includes(o.text)) expect(o.correct, o.text).toBe(found[o.text]);
	}
}

/** The key of each blank against what the engine finds, compared the way the blank compares. */
function expectBlanks(id: string, found: readonly (string | number)[]) {
	const q = question(id, 'fill');
	expect(q.blanks.length).toBe(found.length);
	q.blanks.forEach((b, i) => {
		const same = sameAnswer(b.match ?? 'text', b.answer, String(found[i]));
		expect(same, `blank ${i + 1}: key ${b.answer}, engine ${found[i]}`).toBe(true);
	});
}

const nameOf = (run: Run, id: number) => run.activations[id].name;

/** The stack after every step of the run, as names, Main first. */
const stacksOf = (run: Run): string[][] =>
	run.events.map((_, step) => liveAt(run, step).map((id) => nameOf(run, id)));

/** Every node of the finished activation tree. */
function nodesOf(run: Run): TreeNode[] {
	const walk = (n: TreeNode): TreeNode[] => [n, ...n.children.flatMap(walk)];
	return walk(treeAt(run, run.events.length - 1));
}

/** The step at which the nth activation (1 for the first) of a method is called or returns. */
function stepOf(run: Run, kind: 'call' | 'return', method: string, nth = 1): number {
	const activation = run.activations.filter((a) => a.name === method)[nth - 1];
	return kind === 'call' ? activation.start : activation.end!;
}

const field = (ar: ArView, kind: FieldKind) => ar.fields.find((f) => f.kind === kind);
const argument = (ar: ArView) => field(ar, 'argument')?.value ?? null;
const result = (ar: ArView) => field(ar, 'result')?.value ?? null;
const returnAddress = (ar: ArView) => field(ar, 'return address')?.text ?? null;
/** The name of the activation whose record the control link points to. */
const linkedTo = (run: Run, ar: ArView) => {
	const target = field(ar, 'control link')?.target;
	return target === undefined ? null : nameOf(run, target);
};

describe('runtime: keys the engines compute', () => {
	it('runtime-example-stack-states: the stacks of the first example', () => {
		const q = question('runtime-example-stack-states', 'select');
		const { run } = load(q.code);
		const occurring = new Set(stacksOf(run).map((s) => s.join(', ')));
		for (const o of q.options)
			expect(o.correct, o.text).toBe(occurring.has(o.text.replaceAll('`', '')));
	});

	it('runtime-lifetime-events: calls and returns numbered from 1', () => {
		const { run } = load(question('runtime-lifetime-events', 'fill').code);
		// Step 0 is the start of the program, so step n is the nth call or return.
		const b = run.activations.find((a) => a.name === 'b')!;
		const c = run.activations.find((a) => a.name === 'c')!;
		const inside = run.activations.filter((a) => a.start > b.start && a.end! < b.end!);
		const four = stacksOf(run).flatMap((s, step) => (s.length === 4 ? [step] : []));
		expect(Math.max(...stacksOf(run).map((s) => s.length))).toBe(4);
		expect(four.length).toBe(2);
		expectBlanks('runtime-lifetime-events', [
			b.start,
			b.end!,
			inside.length,
			c.end!,
			four[0],
			four[1]
		]);
	});

	it('runtime-tree-two-procedures: the tree and the stacks', () => {
		const { run } = load(question('runtime-tree-two-procedures', 'select').code);
		const nodes = nodesOf(run);
		const stacks = stacksOf(run);
		const named = (name: string) => nodes.filter((n) => n.name === name);
		expectOptions('runtime-tree-two-procedures', {
			'The tree has 6 nodes.': nodes.length === 6,
			'Every node labelled `h` is a leaf.': named('h').every((n) => n.children.length === 0),
			'Every node labelled `g` has two children.': named('g').every((n) => n.children.length === 2),
			'At some moment the stack holds two activations of `h`.': stacks.some(
				(s) => s.filter((name) => name === 'h').length >= 2
			),
			'The stack never holds more than three activations, counting the one of `Main`.':
				stacks.every((s) => s.length <= 3),
			'The root has three children.': nodes[0].children.length === 3,
			'The last activation to begin is an activation of `h`.': run.activations.at(-1)!.name === 'h'
		});
	});

	it('runtime-branching-tree-counts: nodes, leaves and the deepest stack', () => {
		const q = question('runtime-branching-tree-counts', 'fill');
		const { run } = load(q.code);
		const nodes = nodesOf(run);
		expect(q.code).toContain('t(3)');
		const larger = load(q.code!.replace('t(3)', 't(4)')).run;
		expectBlanks('runtime-branching-tree-counts', [
			nodes.length,
			nodes.filter((n) => n.children.length === 0).length,
			Math.max(...stacksOf(run).map((s) => s.length)),
			nodesOf(larger).length
		]);
	});

	it('runtime-ar-field-order: the fields of an AR of f in Example 2', () => {
		const { run, sites } = load(question('runtime-example-2-two-calls', 'select').code);
		const f = stackAt(run, sites, stepOf(run, 'call', 'f')).at(-1)!;
		expect(f.name).toBe('f');
		expectBlanks(
			'runtime-ar-field-order',
			f.fields.map((x) => x.kind)
		);
	});

	it('runtime-example-2-two-calls: the stack after two calls to f', () => {
		const { run, sites } = load(question('runtime-example-2-two-calls', 'select').code);
		const [main, first, second, ...rest] = stackAt(run, sites, stepOf(run, 'call', 'f', 2));
		expect([main.name, first.name, second.name, rest.length]).toEqual(['Main', 'f', 'f', 0]);
		expectOptions('runtime-example-2-two-calls', {
			'The record of the second activation of `f` holds the argument 2.': argument(second) === 2,
			'The return address in the record of the first activation of `f` is `(*)`.':
				returnAddress(first) === '(*)',
			'The return address in the record of the second activation of `f` is `(*)`.':
				returnAddress(second) === '(*)',
			'The control link in the record of the second activation of `f` points to the record of `Main`.':
				linkedTo(run, second) === 'Main',
			'The result field in the record of the first activation of `f` holds 3.': result(first) === 3,
			'The argument 3 is held in the record of `Main`, the caller that supplies it.':
				argument(main) === 3
		});
	});

	it('runtime-example-2-after-return: the state after the second f returns', () => {
		const { run, sites } = load(question('runtime-example-2-after-return', 'fill').code);
		const step = stepOf(run, 'return', 'f', 2);
		const stack = stackAt(run, sites, step);
		const popped = stack.find((ar) => ar.popped)!;
		const resumes = stack.find((ar) => ar.top)!;
		const returned = run.activations.filter((a) => a.name === 'f' && a.end! <= step);
		expect(argument(popped)).toBe(2);
		expectBlanks('runtime-example-2-after-return', [
			String(result(popped)),
			returnAddress(popped)!,
			String(argument(resumes)),
			returned.length
		]);
	});

	it('runtime-fresh-stack-fields: the stack when h begins', () => {
		const { run, sites } = load(question('runtime-fresh-stack-fields', 'fill').code);
		const stack = stackAt(run, sites, stepOf(run, 'call', 'h'));
		const newest = stack.at(-1)!;
		const before = stack.at(-2)!;
		expectBlanks('runtime-fresh-stack-fields', [
			stack.length,
			String(argument(newest)),
			returnAddress(newest)!,
			String(argument(before)),
			returnAddress(before)!
		]);
	});

	it('runtime-fresh-after-return: the state after h returns', () => {
		const { run, sites } = load(question('runtime-fresh-after-return', 'select').code);
		const step = stepOf(run, 'return', 'h');
		const stack = stackAt(run, sites, step);
		const h = stack.find((ar) => ar.popped)!;
		const resumes = stack.find((ar) => ar.top)!;
		const f0 = stack.find((ar) => ar.name === 'f' && argument(ar) === 0)!;
		expect(h.name).toBe('h');
		expectOptions('runtime-fresh-after-return', {
			'The result field of the record that `h` used holds 6.': result(h) === 6,
			'The result field in the record of the activation of `f` with argument 0 holds 6.':
				result(f0) === 6,
			'Execution resumes at `(**)`.': returnAddress(h) === '(**)',
			'Execution resumes in the activation of `f` whose argument is 1.': argument(resumes) === 1,
			'The control link in the record that `h` used points to the record of `Main`.':
				linkedTo(run, h) === 'Main',
			'Counting the one of `Main`, four activations are still active.':
				liveAt(run, step).length === 4
		});
	});

	it('runtime-two-call-sites: the stack when the second g begins', () => {
		const { run, sites } = load(question('runtime-two-call-sites', 'select').code);
		const firstG = stackAt(run, sites, stepOf(run, 'call', 'g', 1)).at(-1)!;
		const stack = stackAt(run, sites, stepOf(run, 'call', 'g', 2));
		const g = stack.at(-1)!;
		const f = stack.find((ar) => ar.name === 'f')!;
		const target = (ar: ArView) => field(ar, 'control link')!.target;
		expect([firstG.name, g.name, g.pushed]).toEqual(['g', 'g', true]);
		expectOptions('runtime-two-call-sites', {
			'The record of the second activation of `g` holds the argument 5.': argument(g) === 5,
			'The return address in the record of the second activation of `g` is `(**)`.':
				returnAddress(g) === '(**)',
			'The control link in the record of the second activation of `g` points to the record of the activation of `f`.':
				target(g) === f.activation,
			'The control link in the record of the second activation of `g` points to the record of the first activation of `g`.':
				target(g) === firstG.activation,
			'The record of the first activation of `g` held the same return address as the record of the second.':
				returnAddress(firstG) === returnAddress(g),
			'The record of the first activation of `g` held a control link to the same record as the record of the second does.':
				target(firstG) === target(g),
			'Counting the one of `Main`, four activations are active.': stack.length === 4,
			'The result field in the record of `f` holds 8.': result(f) === 8
		});
	});

	it('runtime-alignment-offsets: three strings on 8-byte words', () => {
		const read = parseData(question('runtime-alignment-offsets', 'fill').code ?? '');
		expect(read.diagnostics).toEqual([]);
		const [hello, activation, ar] = layoutData(read.data, 8).items;
		expect(hello.offset).toBe(0);
		expectBlanks('runtime-alignment-offsets', [
			hello.padding,
			activation.offset,
			activation.padding,
			ar.offset
		]);
	});

	it('runtime-alignment-padding-counts: the paddings its statements count', () => {
		const first = (text: string, word: number) => {
			const read = parseData(text);
			expect(read.diagnostics).toEqual([]);
			return layoutData(read.data, word).items[0];
		};
		const padding = (text: string, word: number) => first(text, word).padding;
		// Slide 41: "Hello" takes five characters and 3 padding characters, on either word size.
		expect([padding('"Hello"', 4), padding('"Hello"', 8)]).toEqual([3, 3]);
		expectOptions(
			'runtime-alignment-padding-counts',
			{
				'Stored with a terminating `\\0`, "Hello" would need 2 padding characters, on 4-byte words and on 8-byte words alike.':
					padding('"Hello\\0"', 4) === 2 && padding('"Hello\\0"', 8) === 2,
				'A string of 8 characters needs 8 padding characters on 8-byte words.':
					padding('"abcdefgh"', 8) === 8,
				'A string of 9 characters needs the same number of padding characters on 4-byte words as on 8-byte words.':
					padding('"abcdefghi"', 4) === padding('"abcdefghi"', 8),
				'With its 3 padding characters, "Hello" is a string of eight characters.':
					first('"Hello"', 8).size === 8
			},
			// The definition of word aligned, altered.
			['Data is word aligned if its size is a whole number of words.']
		);
	});
});
