/**
 * The tool's user-editable state, kept in the URL hash. It accepts the
 * cross-tool link shape `LinkStates['local-opt']` ({ code, live? }) and its
 * own saved shape, which adds the passes applied, the step shown, the view
 * and the assembly code of the peephole view.
 */
import type { CfgStyle } from '$lib/components/cfg';
import { PASSES, type PassId } from '$lib/theory/tac/local';
import { LOCAL_EXAMPLE } from '$lib/theory/tac/samples';
import type { LinkStates } from '$lib/tools/links';

export type LocalOptView = 'passes' | 'blocks' | 'peephole';

export interface LocalOptState {
	/** Three-address code. */
	code: string;
	/** Variables live after the code; null: every variable. */
	live: string[] | null;
	/** The passes applied, in order. */
	passes: PassId[];
	/** Passes shown applied (0: the code as written); null: all of them. */
	step: number | null;
	view: LocalOptView;
	/** How the blocks are drawn: as the slides draw them, or every instruction. */
	style: CfgStyle;
	/** Assembly code for the peephole view. */
	asm: string;
	/** Rewrites shown applied in the peephole view; null: all of them. */
	asmStep: number | null;
}

export type LocalOptHash = Omit<LinkStates['local-opt'], 'live'> & {
	live?: string[] | null;
} & Partial<Omit<LocalOptState, 'code' | 'live'>>;

/** Local Optimizations, slides 34–35: the four rules, each applying once. */
export const PEEPHOLE_EXAMPLE = `move $a $b
move $b $a
addiu $a $b 4
lw $c ($a)
move $a $c
addiu $a $a 0`;

/** The passes of the worked example, slides 21–32. */
export const SLIDE_PASSES: PassId[] = ['algebraic', 'copy', 'fold', 'cse', 'copy', 'dead'];

export const DEFAULT_STATE: LocalOptState = {
	code: LOCAL_EXAMPLE,
	live: ['g'],
	passes: SLIDE_PASSES,
	step: null,
	view: 'passes',
	style: 'slide',
	asm: PEEPHOLE_EXAMPLE,
	asmStep: null
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);
const isStep = (v: unknown) =>
	v === undefined || v === null || (typeof v === 'number' && Number.isInteger(v) && v >= 0);
const isNames = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === 'string');

export function isLocalOptHash(value: unknown): value is LocalOptHash {
	if (!isRecord(value) || typeof value.code !== 'string') return false;
	if (value.live !== undefined && value.live !== null && !isNames(value.live)) return false;
	if (
		value.passes !== undefined &&
		!(Array.isArray(value.passes) && value.passes.every((p) => PASSES.includes(p as PassId)))
	) {
		return false;
	}
	if (
		value.view !== undefined &&
		!['passes', 'blocks', 'peephole'].includes(value.view as string)
	) {
		return false;
	}
	if (value.style !== undefined && value.style !== 'slide' && value.style !== 'code') return false;
	if (value.asm !== undefined && typeof value.asm !== 'string') return false;
	return isStep(value.step) && isStep(value.asmStep);
}

/** The state a hash describes. A link opens on its code with no passes applied yet. */
export function stateFromHash(value: LocalOptHash): LocalOptState {
	return {
		code: value.code,
		live: value.live ? [...value.live] : null,
		passes: value.passes ? [...value.passes] : [],
		step: typeof value.step === 'number' ? value.step : null,
		view: value.view ?? 'passes',
		style: value.style ?? 'slide',
		asm: value.asm ?? PEEPHOLE_EXAMPLE,
		asmStep: typeof value.asmStep === 'number' ? value.asmStep : null
	};
}

export { readNames, badNames } from '$lib/components/cfg/code';
