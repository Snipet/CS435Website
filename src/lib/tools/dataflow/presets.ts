/**
 * Presets from Global Optimizations (constant propagation, slides 4–41;
 * liveness, slides 42–53) and the liveness example of Register Allocation,
 * slide 13.
 */
import type { Preset } from '$lib/components/ui/types';
import type { SlideQuestion } from '$lib/components/ui/slide-question';
import {
	ALLOCATION_EXAMPLE,
	GLOBAL_EXAMPLE_1,
	GLOBAL_EXAMPLE_2,
	GLOBAL_LOOP,
	LIVE_AND_DEAD
} from '$lib/theory/tac/samples';
import { DEFAULT_STATE, type DataflowState } from './state';

export type DataflowPresetValue = Pick<DataflowState, 'code' | 'live' | 'analysis'> &
	Partial<DataflowState>;

export interface DataflowPreset extends Preset<DataflowPresetValue> {
	questions?: readonly SlideQuestion[];
}

const CONSTANTS = 'Constant propagation';
const LIVENESS = 'Liveness';

export const presets: readonly DataflowPreset[] = [
	{
		id: 'example-2',
		label: 'X := 4 on one path',
		group: CONSTANTS,
		description:
			'X := 3, then two paths, one of which sets X := 4, meeting at A := 2 * X. X is 3 on one incoming edge and 4 on the other, so it is ⊤ at A := 2 * X: the use cannot be replaced.',
		cite: { deck: '21', slide: [7, 16] },
		value: { code: GLOBAL_EXAMPLE_2, live: null, analysis: 'constants', variable: 'X' },
		questions: [
			{
				prompt: 'How do we know it is OK to globally propagate constants?',
				answer:
					'To replace a use of x by a constant k, on every path to the use of x the last assignment to x must be x := k. Here one path ends with X := 4, so X at A := 2 * X is not a constant.',
				cite: { deck: '21', slide: [7, 8] }
			}
		]
	},
	{
		id: 'example-1',
		label: 'X := 3 on every path',
		group: CONSTANTS,
		description:
			'X := 3, then two paths that leave X alone: X = 3 at A := 2 * X, which becomes A := 2 * 3.',
		cite: { deck: '21', slide: [4, 9] },
		value: { code: GLOBAL_EXAMPLE_1, live: null, analysis: 'constants', variable: 'X' }
	},
	{
		id: 'loop',
		label: 'A loop: why ⊥',
		group: CONSTANTS,
		description:
			'The loop of the slides: Y := 0 has two predecessors, B > 0 and A < B, and A < B depends on Y := 0. Every value but the entry starts at ⊥ ("so far as we know, control never reaches this point"), which breaks the cycle; the values rise to X = 3 everywhere after X := 3.',
		cite: { deck: '21', slide: [31, 37] },
		value: { code: GLOBAL_LOOP, live: null, analysis: 'constants', variable: 'X' }
	},
	{
		id: 'live-dead',
		label: 'Live and dead',
		group: LIVENESS,
		description:
			'X := 3, X := 4, Y := X with Y the result: the first value of X is never used (dead), the second may be (live).',
		cite: { deck: '21', slide: 43 },
		value: { code: LIVE_AND_DEAD, live: ['Y'], analysis: 'liveness' }
	},
	{
		id: 'after-constants',
		label: 'Dead after propagation',
		group: LIVENESS,
		description:
			'Example 1 after constant propagation, A := 2 * 3: X := 3 is dead (assuming X is not used elsewhere). A and Y are the results.',
		cite: { deck: '21', slide: 42 },
		value: {
			code: GLOBAL_EXAMPLE_1.replace('2 * X', '2 * 3'),
			live: ['A', 'Y'],
			analysis: 'liveness'
		}
	},
	{
		id: 'register-allocation',
		label: 'Live variables at each point',
		group: LIVENESS,
		description:
			'The program of Register Allocation, with b live at the exit: the live set at every point, as the slide labels its arrows.',
		cite: { deck: '22', slide: 13 },
		value: { code: ALLOCATION_EXAMPLE, live: ['b'], analysis: 'liveness' }
	}
];

export const DEFAULT_PRESET_ID = 'example-2';

export function presetState(p: Preset<DataflowPresetValue>): DataflowState {
	return {
		...DEFAULT_STATE,
		...p.value,
		live: p.value.live ? [...p.value.live] : null,
		variable: p.value.variable ?? null,
		step: null
	};
}

const sameList = (a: readonly string[] | null, b: readonly string[] | null) =>
	a === b || (!!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]));

export function presetFor(
	state: DataflowState,
	loaded: string | null = null
): DataflowPreset | null {
	const fits = (p: DataflowPreset) =>
		state.code === p.value.code &&
		state.analysis === p.value.analysis &&
		(state.analysis === 'constants' || sameList(state.live, p.value.live));
	const last = presets.find((p) => p.id === loaded);
	if (last && fits(last)) return last;
	return presets.find(fits) ?? null;
}
