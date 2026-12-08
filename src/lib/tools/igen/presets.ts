/**
 * Presets from Code Generation: the expression of slide 13, an assignment
 * (slides 14–15), array elements (slides 16–17), if-then-else (slide 18),
 * while in both forms (slides 19–20), a call (slide 21) and a loop over an
 * array that uses most of the rules (slide 22's observation).
 */
import type { Preset } from '$lib/components/ui/types';
import type { Citation } from '$lib/lectures';
import { DEFAULT_STATE, SLIDE_13, type IgenState } from './state';

/** A preset sets the program, and the options it is about; the others stay as they are. */
export type IgenPresetValue = Pick<IgenState, 'source'> &
	Partial<Pick<IgenState, 'mode' | 'size' | 'loop'>>;

/** A question posed on a slide, with its answer. */
export interface SlideQuestion {
	prompt: string;
	answer: string;
	cite: Citation;
}

export interface IgenPreset extends Preset<IgenPresetValue> {
	questions?: readonly SlideQuestion[];
}

const SLIDES = 'Code Generation';
const MORE = 'Programs';

export const WHILE_SOURCE = 'while i < n do i := i + 1';

export const SUM_PROGRAM = [
	'i := 0',
	's := 0',
	'while i < n do {',
	'  s := s + a[i]',
	'  i := i + 1',
	'}',
	'if s > limit then s := limit',
	'print(s)'
].join('\n');

const LOOP_QUESTION: SlideQuestion = {
	prompt: 'How many branches does one iteration take in each form?',
	answer:
		'Naive top-test (slide 19): two, if t1 == 0 goto L_exit and goto L_test. Loop inversion (slide 20): one, if t1 != 0 goto L_body; its goto L_test runs once, before the first test.',
	cite: { deck: '19', slide: [19, 20] }
};

export const presets: readonly IgenPreset[] = [
	{
		id: 'slide-13',
		label: 'x + y * z',
		group: SLIDES,
		description:
			'The expression of slide 13. The rules of slide 12 copy x, y and z into temporaries of their own: five instructions in five temporaries, numbered in new_temp() order. With operands in place the code is that of slide 13: t1 := y * z, t2 := x + t1.',
		cite: { deck: '19', slide: [12, 13] },
		value: { source: SLIDE_13 }
	},
	{
		id: 'slides-14-15',
		label: 'x := x + 1',
		group: SLIDES,
		description:
			'An assignment. The x on the right is an r-value, a value; the x on the left an l-value, a storage location. Slide 15 stores through igen_addr, which slide 17 gives for array elements; a variable is stored to directly with x := t_val. With operands in place, igen(x + 1, x) writes x itself.',
		cite: { deck: '19', slide: [14, 15] },
		value: { source: 'x := x + 1' },
		questions: [
			{
				prompt: 'Why is a single function igen insufficient for assignments like x := x + 1?',
				answer:
					'igen(e, t) computes the value of e into t, but the left side of := denotes a storage location (an l-value), not a value. igen_addr(e, t) computes the memory address an l-value denotes into t.',
				cite: { deck: '19', slide: 14 }
			}
		]
	},
	{
		id: 'slides-16-17',
		label: 'a[i] := a[i] + b[j]',
		group: SLIDES,
		description:
			'Array elements, each of size S. On the right a[i] and b[j] are read with the rule of slide 16: the base address, t3 := t2 * S, the effective address, the load. On the left igen_addr (slide 17) computes only the address, and *t_addr := t_val stores to it (slide 15).',
		cite: { deck: '19', slide: [16, 17] },
		value: { source: 'a[i] := a[i] + b[j]' }
	},
	{
		id: 'slide-18',
		label: 'if a < b then a else b',
		group: SLIDES,
		description:
			'L_false and L_end are new labels (L1 and L2 here). The comparison is 0 or 1; if t1 == 0 goto L_false skips the then-branch, goto L_end the else-branch. Both branches write t.',
		cite: { deck: '19', slide: 18 },
		value: { source: 'if a < b then a else b' }
	},
	{
		id: 'slide-19',
		label: 'while, naive top-test',
		group: SLIDES,
		description:
			'The test at L_test, the branch to L_exit, the body and goto L_test: two branches per iteration. The value of the loop is 0, which represents void.',
		cite: { deck: '19', slide: 19 },
		value: { source: WHILE_SOURCE, loop: 'top-test' },
		questions: [LOOP_QUESTION]
	},
	{
		id: 'slide-20',
		label: 'while, loop inversion',
		group: SLIDES,
		description:
			'goto L_test once, then the body at L_body and the test at L_test with if t1 != 0 goto L_body: one branch per iteration.',
		cite: { deck: '19', slide: 20 },
		value: { source: WHILE_SOURCE, loop: 'inverted' },
		questions: [LOOP_QUESTION]
	},
	{
		id: 'slide-21',
		label: 'f(x + 1, y)',
		group: SLIDES,
		description:
			'Each argument into a temporary of its own, then param t1 … param tn and t := call f, n.',
		cite: { deck: '19', slide: 21 },
		value: { source: 'f(x + 1, y)' }
	},
	{
		id: 'sum',
		label: 'Sum of an array',
		group: MORE,
		description:
			'A loop over the elements of a, a conditional assignment and a call. The counts under the code compare the two modes: slide 22 observes the profligate use of registers of these rules, which the optimization stages improve.',
		cite: { deck: '19', slide: 22 },
		value: { source: SUM_PROGRAM },
		questions: [
			{
				prompt: 'When to perform optimizations: on AST, pros and cons?',
				answer: 'Pro: machine independent. Cons: too high level; implemented per language.',
				cite: { deck: '19', slide: 8 }
			},
			{
				prompt: 'On assembly language: pros and cons?',
				answer:
					'Pro: exposes optimization opportunities. Cons: machine dependent; optimizations must be re-implemented when retargeting.',
				cite: { deck: '19', slide: 8 }
			},
			{
				prompt: 'On an IL: pros and cons?',
				answer:
					'Pros: machine independent; exposes optimization opportunities. Con: one more language to worry about.',
				cite: { deck: '19', slide: 8 }
			}
		]
	}
];

export const DEFAULT_PRESET_ID = 'slide-13';

export function presetById(id: string | null): IgenPreset | null {
	return presets.find((p) => p.id === id) ?? null;
}

/** The state a preset opens: its program and options, the other options as they are, the last step. */
export function presetState(
	p: Preset<IgenPresetValue>,
	current: Pick<IgenState, 'mode' | 'size' | 'loop'> = DEFAULT_STATE
): IgenState {
	return {
		source: p.value.source,
		mode: p.value.mode ?? current.mode,
		size: p.value.size ?? current.size,
		loop: p.value.loop ?? current.loop,
		step: null
	};
}

const sameText = (a: string, b: string) =>
	a.trim().replace(/\s+/g, ' ') === b.trim().replace(/\s+/g, ' ');

/**
 * The preset the state shows: `loaded` while the program and the options the
 * preset sets are still its own, else the first preset that has them.
 */
export function presetFor(
	state: Pick<IgenState, 'source' | 'mode' | 'size' | 'loop'>,
	loaded: string | null = null
): IgenPreset | null {
	const fits = (p: IgenPreset) =>
		sameText(p.value.source, state.source) &&
		(p.value.mode === undefined || p.value.mode === state.mode) &&
		(p.value.size === undefined || p.value.size === state.size) &&
		(p.value.loop === undefined || p.value.loop === state.loop);
	const current = presetById(loaded);
	if (current && fits(current)) return current;
	return presets.find(fits) ?? null;
}
