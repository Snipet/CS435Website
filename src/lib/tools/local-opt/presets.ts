/**
 * Presets from Local Optimizations: the worked example (slides 20–32), each
 * optimization's own example (slides 11–18), basic blocks and the CFG
 * (slides 4–6), and peephole rules (slides 33–35).
 */
import type { Preset } from '$lib/components/ui/types';
import type { SlideQuestion } from '$lib/components/ui/slide-question';
import {
	BASIC_BLOCK,
	CFG_LOOP,
	COPY_EXAMPLE,
	LOCAL_EXAMPLE,
	SSA_EXAMPLE
} from '$lib/theory/tac/samples';
import { DEFAULT_STATE, PEEPHOLE_EXAMPLE, SLIDE_PASSES, type LocalOptState } from './state';

export type LocalOptPresetValue = Pick<LocalOptState, 'code' | 'live' | 'passes' | 'view'> &
	Partial<LocalOptState>;

export interface LocalOptPreset extends Preset<LocalOptPresetValue> {
	questions?: readonly SlideQuestion[];
}

const PASS_GROUP = 'Optimizations';
const BLOCK_GROUP = 'Basic blocks';
const PEEPHOLE_GROUP = 'Peephole';

export const presets: readonly LocalOptPreset[] = [
	{
		id: 'worked-example',
		label: 'The worked example',
		group: PASS_GROUP,
		description:
			'a := x ** 2 … g := e * f, with g the result: algebraic simplification, copy propagation, constant folding, common subexpression elimination, copy propagation again and dead code elimination, one slide each, down to three statements.',
		cite: { deck: '20', slide: [20, 32] },
		value: { code: LOCAL_EXAMPLE, live: ['g'], passes: SLIDE_PASSES, view: 'passes' }
	},
	{
		id: 'algebraic',
		label: 'Algebraic simplification',
		group: PASS_GROUP,
		description:
			'The statements of the slide, each on its own line: some are deleted, some become cheaper operations.',
		cite: { deck: '20', slide: 11 },
		value: {
			code: 'x := x + 0\nx := x * 1\nx := x * 0\ny := y ** 2\nx := x * 8\nx := x * 15',
			live: null,
			passes: ['algebraic'],
			view: 'passes'
		},
		questions: [
			{
				prompt: 'Some statements can be deleted, like ?',
				answer: 'x := x + 0 and x := x * 1: they leave x as it was.',
				cite: { deck: '20', slide: 11 }
			}
		]
	},
	{
		id: 'folding',
		label: 'Constant folding',
		group: PASS_GROUP,
		description: 'x := 2 + 2 and a jump on 2 < 0, computed at compile time.',
		cite: { deck: '20', slide: 12 },
		value: {
			code: 'x := 2 + 2\nif 2 < 0 goto L\ny := x\nL:',
			live: null,
			passes: ['fold'],
			view: 'passes'
		},
		questions: [
			{
				prompt: 'if 2 < 0 jump L (what to do?)',
				answer:
					'2 < 0 is false, so the jump is never taken: the statement is deleted. (A condition that is always true would make it an unconditional jump.)',
				cite: { deck: '20', slide: 12 }
			},
			{
				prompt: 'When might constant folding be dangerous?',
				answer:
					'cond ? x : (1 / 0): folding 1 / 0 at compile time fails, although the program may never evaluate it. This tool leaves a division by zero unfolded.',
				cite: { deck: '20', slide: 12 }
			}
		]
	},
	{
		id: 'ssa',
		label: 'Single assignment form',
		group: PASS_GROUP,
		description:
			'Each assignment to a name that has already appeared in the block goes to a fresh temporary (x1 and a1), and the later uses read it. b is the result.',
		cite: { deck: '20', slide: 14 },
		value: { code: SSA_EXAMPLE, live: ['b'], passes: ['ssa'], view: 'passes' }
	},
	{
		id: 'cse',
		label: 'Common subexpressions',
		group: PASS_GROUP,
		description: 'w := y + z after x := y + z, with nothing in between assigning x, y or z.',
		cite: { deck: '20', slide: 15 },
		value: {
			code: 'x := y + z\nv := x * 2\nw := y + z',
			live: null,
			passes: ['cse'],
			view: 'passes'
		},
		questions: [
			{
				prompt: 'Why is single assignment important here?',
				answer:
					'In single assignment form no name is assigned twice, so x still holds y + z wherever w := y + z appears. Otherwise an assignment to x, y or z in between would make w := x wrong; without that form, the pass has to check for such assignments.',
				cite: { deck: '20', slide: 15 }
			}
		]
	},
	{
		id: 'copy',
		label: 'Copy propagation',
		group: PASS_GROUP,
		description: 'After a := b, the use of a in x := 2 * a reads b instead.',
		cite: { deck: '20', slide: 16 },
		value: { code: COPY_EXAMPLE, live: ['x'], passes: ['copy'], view: 'passes' }
	},
	{
		id: 'dead',
		label: 'Dead code',
		group: PASS_GROUP,
		description:
			'The block of the slide in single assignment form: copy propagation makes a := x1 dead, and dead code elimination deletes it. x2 is the result.',
		cite: { deck: '20', slide: 18 },
		value: {
			code: 'x1 := z + y\na := x1\nx2 := 2 * a',
			live: ['x2'],
			passes: ['copy', 'dead'],
			view: 'passes'
		}
	},
	{
		id: 'basic-block',
		label: 'A basic block',
		group: BLOCK_GROUP,
		description: 'L:, t := 2 * x, w := t + x, if w > 0 goto L’: one basic block.',
		cite: { deck: '20', slide: 4 },
		value: { code: BASIC_BLOCK, live: null, passes: [], view: 'blocks' },
		questions: [
			{
				prompt: 'No way for (3) to be executed without (2) having been executed right before, so ?',
				answer: 'We can change (3) to w := 3 * x.',
				cite: { deck: '20', slide: 4 }
			},
			{
				prompt: 'Can we eliminate (2) as well?',
				answer:
					'Only if t is not used anywhere else: then t := 2 * x is dead code (slide 18). Nothing in the block itself needs t once (3) reads x.',
				cite: { deck: '20', slide: 18 }
			}
		]
	},
	{
		id: 'cfg',
		label: 'A control-flow graph',
		group: BLOCK_GROUP,
		description:
			'x := 1, i := 1, then a loop at L: two basic blocks, the loop with an edge back to itself.',
		cite: { deck: '20', slide: 6 },
		value: { code: CFG_LOOP, live: null, passes: [], view: 'blocks' }
	},
	{
		id: 'peephole',
		label: 'Peephole rules',
		group: PEEPHOLE_GROUP,
		description:
			'MIPS code on which each rule of the slides applies once: two moves become one, addiu and lw become one lw, addiu $a $a 0 becomes move $a $a, which is deleted.',
		cite: { deck: '20', slide: [33, 35] },
		value: {
			code: DEFAULT_STATE.code,
			live: DEFAULT_STATE.live,
			passes: DEFAULT_STATE.passes,
			view: 'peephole',
			asm: PEEPHOLE_EXAMPLE
		}
	}
];

export const DEFAULT_PRESET_ID = 'worked-example';

export function presetState(p: Preset<LocalOptPresetValue>): LocalOptState {
	return {
		...DEFAULT_STATE,
		...p.value,
		live: p.value.live ? [...p.value.live] : null,
		passes: [...p.value.passes],
		step: p.value.step ?? null,
		asmStep: null
	};
}

const sameList = (a: readonly string[] | null, b: readonly string[] | null) =>
	a === b || (!!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]));

/** The preset the state shows: the one loaded last while its code is on the page, or one that matches. */
export function presetFor(
	state: LocalOptState,
	loaded: string | null = null
): LocalOptPreset | null {
	const fits = (p: LocalOptPreset) =>
		p.value.view === 'peephole'
			? state.view === 'peephole' && state.asm === p.value.asm
			: state.view !== 'peephole' &&
				state.code === p.value.code &&
				sameList(state.live, p.value.live);
	const last = presets.find((p) => p.id === loaded);
	if (last && fits(last)) return last;
	return presets.find((p) => fits(p) && sameList(state.passes, p.value.passes)) ?? null;
}
