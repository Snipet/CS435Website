/**
 * The tool's user-editable state, kept in the URL hash. It accepts the
 * cross-tool link shape `LinkStates['dataflow']` ({ code, live?, analysis? })
 * and its own saved shape, which adds the variable shown, the step and the
 * drawing style.
 */
import type { CfgStyle } from '$lib/components/cfg';
import { GLOBAL_EXAMPLE_2 } from '$lib/theory/tac/samples';
import type { LinkStates } from '$lib/tools/links';

export type Analysis = 'constants' | 'liveness';

export interface DataflowState {
	/** Three-address code. */
	code: string;
	/** Variables live after the code (liveness); null: every variable. */
	live: string[] | null;
	analysis: Analysis;
	/** Variable whose values the graph shows (constants); null: the first one. */
	variable: string | null;
	/** Updates shown (0: the starting values); null: all of them. */
	step: number | null;
	style: CfgStyle;
}

export type DataflowHash = Omit<LinkStates['dataflow'], 'live'> & {
	live?: string[] | null;
} & Partial<Omit<DataflowState, 'code' | 'live'>>;

export const DEFAULT_STATE: DataflowState = {
	code: GLOBAL_EXAMPLE_2,
	live: null,
	analysis: 'constants',
	variable: 'X',
	step: null,
	style: 'slide'
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);
const isStep = (v: unknown) =>
	v === undefined || v === null || (typeof v === 'number' && Number.isInteger(v) && v >= 0);

export function isDataflowHash(value: unknown): value is DataflowHash {
	if (!isRecord(value) || typeof value.code !== 'string') return false;
	const live = value.live;
	if (live !== undefined && live !== null) {
		if (!Array.isArray(live) || !live.every((x) => typeof x === 'string')) return false;
	}
	if (
		value.analysis !== undefined &&
		value.analysis !== 'constants' &&
		value.analysis !== 'liveness'
	) {
		return false;
	}
	if (
		value.variable !== undefined &&
		value.variable !== null &&
		typeof value.variable !== 'string'
	) {
		return false;
	}
	if (value.style !== undefined && value.style !== 'slide' && value.style !== 'code') return false;
	return isStep(value.step);
}

/** The state a hash describes; a link opens on the end of the analysis. */
export function stateFromHash(value: DataflowHash): DataflowState {
	return {
		code: value.code,
		live: value.live ? [...value.live] : null,
		analysis: value.analysis ?? 'constants',
		variable: value.variable ?? null,
		step: typeof value.step === 'number' ? value.step : null,
		style: value.style ?? 'slide'
	};
}
