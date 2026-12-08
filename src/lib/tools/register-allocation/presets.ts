/**
 * Presets from Register Allocation: the example of slides 13–37 with k = 4
 * in the slides' removal order, the same with k = 3 as slides 38–42 color
 * it, the code of slide 11, a loop with more temporaries, and the loop
 * interchange of slides 51–52.
 */
import type { Preset } from '$lib/components/ui/types';
import type { SlideQuestion } from '$lib/components/ui/slide-question';
import { ALLOCATION_EXAMPLE, SHARE_ONE_REGISTER } from '$lib/theory/tac/samples';
import { DEFAULT_STATE, SLIDE_ORDER, type RegisterAllocationState } from './state';

export type RegisterAllocationPresetValue = Pick<RegisterAllocationState, 'code' | 'k' | 'live'> &
	Partial<Omit<RegisterAllocationState, 'code' | 'k' | 'live'>>;

export interface RegisterAllocationPreset extends Preset<RegisterAllocationPresetValue> {
	questions?: readonly SlideQuestion[];
}

/** The slides' order for k = 3 (slides 39–40): a, then f as the spill candidate, then b, d, e, c. */
export const SLIDE_ORDER_3 = ['a', 'b', 'd', 'e', 'c'];

/** A loop adding up the squares of the n words at address x; 8 temporaries. */
export const SQUARES_LOOP = `  s := 0
  i := 0
L1:
  t1 := 4 * i
  t2 := x + t1
  t3 := *t2
  t4 := t3 * t3
  s := s + t4
  i := i + 1
  if i < n goto L1
  return s`;

const SLIDES = 'Worked examples';
const MORE = 'Other programs';
const MEMORY = 'Memory and caches';

export const presets: readonly RegisterAllocationPreset[] = [
	{
		id: 'k4',
		label: 'The example, k = 4',
		group: SLIDES,
		description:
			'The example program with b live at the end: its live sets (slide 13), its RIG (slide 15), and the coloring with k = 4 in the slides’ order: remove a, d, c, b, e, f, then pop f, e, b, c, d, a and give each a register. The code with registers is slide 21.',
		cite: { deck: '22', slide: [13, 37] },
		value: { code: ALLOCATION_EXAMPLE, k: 4, live: ['b'], order: SLIDE_ORDER, view: 'liveness' },
		questions: [
			{
				prompt: 'How do we compute graph colorings?',
				answer:
					'It isn’t easy: the problem is very hard (NP-hard), so heuristics are used; and a coloring might not exist for a given number of registers.',
				cite: { deck: '22', slide: 22 }
			},
			{
				prompt:
					'Eliminate t (fewer than k neighbors) and its edges: if the resulting graph is k-colorable, then so is the original graph. Why?',
				answer:
					'Let c1, …, cn be the colors assigned to the neighbors of t in the reduced graph. Since n < k, some color for t is different from those of its neighbors.',
				cite: { deck: '22', slide: 23 }
			}
		]
	},
	{
		id: 'k3',
		label: 'The example, k = 3',
		group: SLIDES,
		description:
			'The same RIG with k = 3. After a is removed every node has 3 or more neighbors; f is picked as the candidate for spilling, and b, d, e and c follow. When f is popped its neighbors use all 3 registers, so f is spilled: the code loads f from fa before each read and stores it after each write, and the second round colors that code.',
		cite: { deck: '22', slide: [38, 42] },
		value: {
			code: ALLOCATION_EXAMPLE,
			k: 3,
			live: ['b'],
			order: SLIDE_ORDER_3,
			spill: ['f'],
			view: 'coloring'
		},
		questions: [
			{
				prompt: 'What if all nodes have k or more neighbors?',
				answer:
					'Pick a node as a candidate for spilling, remove it and continue the simplification. When it is popped it gets a color if its neighbors use fewer than k colors (optimistic coloring); otherwise it is spilled: it lives in memory at fa, with f := load fa before each operation that reads f and store f, fa after each operation that writes f.',
				cite: { deck: '22', slide: [38, 42] }
			}
		]
	},
	{
		id: 'slide-11',
		label: 'a, e and f in one register',
		group: SLIDES,
		description:
			'a := c + d, e := a + b, f := e - 1 with f live at the end: a and e are dead after use, so no two of a, e and f are live at once and the coloring puts all three in r1.',
		cite: { deck: '22', slide: [11, 12] },
		value: { code: SHARE_ONE_REGISTER, k: 4, live: ['f'], view: 'code' }
	},
	{
		id: 'squares',
		label: 'A loop with 8 temporaries',
		group: MORE,
		description:
			'A loop adding up the squares of the n words at address x, with nothing live at the end. With k = 4 every node starts with 4 or more neighbors, so the heuristic is stuck at once: i is the candidate for spilling and is spilled, and the second round colors the code with i in memory at ia.',
		cite: { deck: '22', slide: [38, 42] },
		value: { code: SQUARES_LOOP, k: 4, live: [], view: 'coloring' }
	},
	{
		id: 'cache',
		label: 'Loop interchange',
		group: MEMORY,
		description:
			'The memory hierarchy of slide 3, and the two loops of slides 51 and 52 run through a fully associative LRU cache: the accesses, misses and miss rate of each order.',
		cite: { deck: '22', slide: [51, 52] },
		value: { code: ALLOCATION_EXAMPLE, k: 4, live: ['b'], order: SLIDE_ORDER, view: 'memory' },
		questions: [
			{
				prompt: 'Power usage limits aspects of CPU, like ?',
				answer: 'The speed of processors, and the size and speed of the register file and caches.',
				cite: { deck: '22', slide: 6 }
			},
			{
				prompt: 'This loop has terrible cache performance. Why?',
				answer:
					'The inner loop walks all of a and b once for each j. When the two arrays do not fit in the cache, each element is brought into the cache again on every pass. The interchanged loop uses a[i] and b[i] for every j while they are in the cache.',
				cite: { deck: '22', slide: [51, 52] }
			}
		]
	}
];

export const DEFAULT_PRESET_ID = 'k4';

/** The state a preset opens: its first round, at the first step of the coloring. */
export function presetState(p: Preset<RegisterAllocationPresetValue>): RegisterAllocationState {
	return {
		...DEFAULT_STATE,
		order: null,
		spill: null,
		...p.value,
		live: p.value.live ? [...p.value.live] : null,
		round: 0,
		step: 0
	};
}

const sameText = (a: string, b: string) =>
	a.trim().replace(/\s+/g, ' ') === b.trim().replace(/\s+/g, ' ');

const sameNames = (a: readonly string[] | null, b: readonly string[] | null) =>
	a === null || b === null
		? a === b
		: a.length === b.length && [...a].sort().every((x, i) => x === [...b].sort()[i]);

/**
 * The preset the state shows: `loaded` while the code, k and the live
 * variables are still the preset's, else the first preset that has them. The
 * cache preset goes with the Memory and caches view, the others with the rest.
 */
export function presetFor(
	state: Pick<RegisterAllocationState, 'code' | 'k' | 'live' | 'view'>,
	loaded: string | null = null
): RegisterAllocationPreset | null {
	const fits = (p: RegisterAllocationPreset) =>
		sameText(p.value.code, state.code) &&
		p.value.k === state.k &&
		sameNames(p.value.live, state.live) &&
		(p.value.view === 'memory') === (state.view === 'memory');
	const current = presets.find((p) => p.id === loaded);
	if (current && fits(current)) return current;
	return presets.find(fits) ?? null;
}
