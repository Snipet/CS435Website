import { describe, expect, it } from 'vitest';
import { analyzeProgram } from './analyze';
import { EXAMPLE, EXAMPLE_2, EXAMPLE_2_MARKED, FIBONACCI } from './samples';
import {
	activationLabel,
	currentAt,
	describeStep,
	formatValue,
	liveAt,
	stackAt,
	startedBy,
	treeAt,
	treePath,
	type TreeNode
} from './steps';

function load(text: string) {
	const a = analyzeProgram(text);
	expect(a.diagnostics).toEqual([]);
	return { run: a.run!, sites: a.sites };
}

/** The tree with the slides' labels: `Main(g, f(g))`. */
const tree = (t: TreeNode): string =>
	t.children.length ? `${t.name}(${t.children.map(tree).join(', ')})` : t.name;

/** The stack as slides 26 and 29 draw it, an AR per line: its name, then its fields. */
function stack(text: string, step: number): string[] {
	const { run, sites } = load(text);
	return stackAt(run, sites, step).map((ar) => {
		const fields = ar.fields.map((f) =>
			f.kind === 'control link' ? `→${run.activations[f.target!].name}` : f.text
		);
		const marks = [ar.top && 'top', ar.popped && 'popped', ar.pushed && 'pushed'].filter(Boolean);
		return [ar.name, ...fields].join(' | ') + (marks.length ? ` [${marks.join(', ')}]` : '');
	});
}

describe('the activation tree and the stack of Example (slides 14, 17–20)', () => {
	const { run } = load(EXAMPLE);
	const names = (step: number) => liveAt(run, step).map((id) => run.activations[id].name);

	it('grows the tree and the stack as on slides 17–20', () => {
		// Slide 17: Main.
		expect(tree(treeAt(run, 0))).toBe('Main');
		expect(names(0)).toEqual(['Main']);
		// Slide 18: g is called.
		expect(tree(treeAt(run, 1))).toBe('Main(g)');
		expect(names(1)).toEqual(['Main', 'g']);
		// Slide 19: g has returned, f is called.
		expect(tree(treeAt(run, 3))).toBe('Main(g, f)');
		expect(names(3)).toEqual(['Main', 'f']);
		// Slide 20: f calls g.
		expect(tree(treeAt(run, 4))).toBe('Main(g, f(g))');
		expect(names(4)).toEqual(['Main', 'f', 'g']);
	});

	it('ends with the tree of slide 14 and an empty stack', () => {
		expect(tree(treeAt(run, run.events.length - 1))).toBe('Main(g, f(g))');
		expect(names(run.events.length - 1)).toEqual([]);
		expect(currentAt(run, run.events.length - 1)).toBeNull();
		expect(currentAt(run, 4)).toBe(3);
		expect(startedBy(run, 2)).toBe(2);
	});

	it('finds an activation’s place in the tree', () => {
		expect(treePath(run, 0)).toEqual([]);
		expect(treePath(run, 2)).toEqual([1]);
		expect(treePath(run, 3)).toEqual([1, 0]);
	});
});

describe('Example 2 (slides 15, 25–29)', () => {
	it('has a chain for its activation tree (slide 15’s question)', () => {
		for (const text of [EXAMPLE_2, EXAMPLE_2_MARKED]) {
			const { run } = load(text);
			expect(tree(treeAt(run, run.events.length - 1))).toBe('Main(f(f(f(f(g)))))');
			expect(treeAt(run, run.events.length - 1).children.map((c) => c.label)).toEqual(['f(3)']);
		}
	});

	it('draws the stack after two calls to f as slide 26', () => {
		expect(stack(EXAMPLE_2_MARKED, 2)).toEqual([
			'Main',
			'f | (result) | 3 | →Main | (*)',
			'f | (result) | 2 | →f | (**) [top, pushed]'
		]);
		// Without the markers written, the run numbers them the same.
		expect(stack(EXAMPLE_2, 2)).toEqual(stack(EXAMPLE_2_MARKED, 2));
	});

	it('keeps the result 1 in the second f’s AR once it returns (slide 29)', () => {
		const { run } = load(EXAMPLE_2_MARKED);
		// f(3) f(2) f(1) f(0) g are called, then g, f(0), f(1) and f(2) return.
		const step = run.events.findIndex((e) => e.kind === 'return' && e.activation === 2);
		expect(step).toBe(9);
		expect(stack(EXAMPLE_2_MARKED, step)).toEqual([
			'Main',
			'f | (result) | 3 | →Main | (*) [top]',
			'f | 1 | 2 | →f | (**) [popped]'
		]);
		const popped = stackAt(run, load(EXAMPLE_2_MARKED).sites, step)[2];
		expect(popped.fields[0]).toEqual({ kind: 'result', text: '1', value: 1, fresh: true });
		expect(popped.fields[1]).toEqual({
			kind: 'argument',
			param: 'x',
			text: '2',
			value: 2,
			fresh: false
		});
	});

	it('gives the fields of slide 25 in its order, and none to Main (slide 27)', () => {
		const { run, sites } = load(EXAMPLE_2_MARKED);
		const [main, f] = stackAt(run, sites, 1);
		expect(main.fields).toEqual([]);
		expect(f.fields.map((x) => x.kind)).toEqual([
			'result',
			'argument',
			'control link',
			'return address'
		]);
		expect(f.fields[2]).toMatchObject({ text: 'Main', target: 0 });
	});
});

describe('describeStep', () => {
	it('says what each step does', () => {
		const { run, sites } = load(EXAMPLE_2_MARKED);
		const say = (step: number) => describeStep(run, sites, step);
		expect(say(0)).toBe(
			'The program starts: the OS calls main, and Main’s AR is the only one on the stack.'
		);
		expect(say(2)).toBe(
			'f(3) calls f(2) at (**). The AR of f(2) is pushed: argument 2, a control link to the AR of f(3), return address (**).'
		);
		expect(say(5)).toBe(
			'f(0) calls g() at (***). The AR of g() is pushed: a control link to the AR of f(0), return address (***).'
		);
		expect(say(9)).toBe(
			'f(2) returns 1. Its AR is popped with the result 1 in it, and f(3) resumes at (**).'
		);
		expect(say(11)).toBe('Main returns 1, and the program ends.');
		expect(say(12)).toBe('');
	});

	it('says why a run stops', () => {
		const a = analyzeProgram('f(x : Int) : Int { f(x + 1) };\nmain() : Int { f(0) };', {
			maxDepth: 3
		});
		const last = a.run!.events.length - 1;
		expect(describeStep(a.run!, a.sites, last)).toBe(
			'The run stops: f(1) would call f(x + 1), one AR more than the stack holds here.'
		);
		const b = analyzeProgram('f(x : Int) : Int { f(x + 1) };\nmain() : Int { f(0) };', {
			maxCalls: 2
		});
		expect(describeStep(b.run!, b.sites, b.run!.events.length - 1)).toBe(
			'The run stops: f(1) would call f(x + 1), one call more than the limit.'
		);
	});

	it('labels activations as calls with their arguments', () => {
		const { run } = load(FIBONACCI);
		expect(run.activations.slice(0, 4).map(activationLabel)).toEqual([
			'Main',
			'fib(4)',
			'fib(3)',
			'fib(2)'
		]);
		expect(formatValue(true)).toBe('true');
		expect(formatValue(-3)).toBe('-3');
	});
});
