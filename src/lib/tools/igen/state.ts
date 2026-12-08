/**
 * The tool's user-editable state, kept in the URL hash: the source program,
 * the view options (mode, S, the form of while) and the step shown. A link
 * from another tool needs only `{ source }`; the rest falls back to the
 * defaults.
 */
import { DEFAULT_OPTIONS, type IgenMode, type LoopForm } from '$lib/theory/igen';

export interface IgenState {
	/** The source program: expressions separated by `;` or new lines. */
	source: string;
	/** `rules`: the rules of the slides; `direct`: operands in place (slide 13). */
	mode: IgenMode;
	/** S, the size of an array element (slides 16–17). */
	size: number;
	/** The form of while: slide 19 (top-test) or slide 20 (loop inversion). */
	loop: LoopForm;
	/** Step shown (0-based line of the trace); null shows the last. */
	step: number | null;
}

/** What the hash may hold: `{ source }` and any of the options. */
export type IgenHash = { source: string } & Partial<Omit<IgenState, 'source'>>;

/** Largest element size the page takes. */
export const MAX_SIZE = 1024;

/** Code Generation, slide 13. */
export const SLIDE_13 = 'x + y * z';

export const DEFAULT_STATE: IgenState = {
	source: SLIDE_13,
	mode: DEFAULT_OPTIONS.mode,
	size: DEFAULT_OPTIONS.size,
	loop: DEFAULT_OPTIONS.loop,
	step: null
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);

export const isSize = (v: unknown): v is number =>
	typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_SIZE;

/** Accepts `{ source, mode?, size?, loop?, step? }`; extra fields are ignored. */
export function isIgenHash(value: unknown): value is IgenHash {
	if (!isRecord(value) || typeof value.source !== 'string') return false;
	const { mode, size, loop, step } = value;
	if (mode !== undefined && mode !== 'rules' && mode !== 'direct') return false;
	if (size !== undefined && !isSize(size)) return false;
	if (loop !== undefined && loop !== 'top-test' && loop !== 'inverted') return false;
	if (step !== undefined && step !== null) {
		if (typeof step !== 'number' || !Number.isInteger(step) || step < 0) return false;
	}
	return true;
}

/** The state a hash value describes; a link with only a source opens the whole translation. */
export function stateFromHash(value: IgenHash): IgenState {
	return {
		source: value.source,
		mode: value.mode ?? DEFAULT_STATE.mode,
		size: value.size ?? DEFAULT_STATE.size,
		loop: value.loop ?? DEFAULT_STATE.loop,
		step: typeof value.step === 'number' ? value.step : null
	};
}
