/**
 * The tool's user-editable state, kept in the URL hash. A link from another
 * tool needs only `source` (`ActivationLink`); the tool's own saved shape adds
 * the view, the step, the memory picture and the alignment calculator's input.
 * Extra fields are ignored.
 */
import { WORD_SIZES, type WordSize } from '$lib/theory/activation/alignment';
import { EXAMPLE } from '$lib/theory/activation/samples';

export type TabId = 'activations' | 'lifetimes' | 'memory' | 'alignment';
export const TAB_IDS: readonly TabId[] = ['activations', 'lifetimes', 'memory', 'alignment'];

/**
 * The deck's memory pictures, by slide: Memory Layout (6), Revised Memory
 * Layout (21), Memory Layout with Static Data (33), Memory Layout with Heap (38).
 */
export type LayoutId = 6 | 21 | 33 | 38;
export const LAYOUT_IDS: readonly LayoutId[] = [6, 21, 33, 38];

export interface ActivationState {
	/** The program, in the notation of slides 14, 15 and 25. */
	source: string;
	tab: TabId;
	/** Step of the run shown (0 = the start); null shows the last. */
	step: number | null;
	/** Label the activation tree's nodes with their arguments, `f(3)`, rather than `f`. */
	args: boolean;
	/** The memory picture of the Memory layout view. */
	layout: LayoutId;
	/** The alignment calculator's data, one per line. */
	data: string;
	word: WordSize;
}

/** The shape other tools may open this one on: `LinkStates['activation-records']`. */
export interface ActivationLink {
	source: string;
	tab?: TabId;
	data?: string;
	word?: WordSize;
}

/** What the hash may hold: a link, or a saved view. */
export type ActivationHash = ActivationLink & Partial<Omit<ActivationState, 'source'>>;

/** Slide 41: "Hello" takes five characters and 3 of padding. */
export const SLIDE_DATA = '"Hello"';

/** Example (slides 14, 17–20) at step 4, the picture of slide 20. */
export const DEFAULT_STATE: ActivationState = {
	source: EXAMPLE,
	tab: 'activations',
	step: 4,
	args: false,
	layout: 38,
	data: SLIDE_DATA,
	word: 4
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);

const isStep = (v: unknown): boolean =>
	v === undefined || v === null || (typeof v === 'number' && Number.isInteger(v) && v >= 0);

/**
 * Accepts `{ source, tab?, step?, args?, layout?, data?, word? }`; extra
 * fields are ignored.
 */
export function isActivationHash(value: unknown): value is ActivationHash {
	if (!isRecord(value) || typeof value.source !== 'string') return false;
	if (value.tab !== undefined && !TAB_IDS.includes(value.tab as TabId)) return false;
	if (!isStep(value.step)) return false;
	if (value.args !== undefined && typeof value.args !== 'boolean') return false;
	if (value.layout !== undefined && !LAYOUT_IDS.includes(value.layout as LayoutId)) return false;
	if (value.data !== undefined && typeof value.data !== 'string') return false;
	if (value.word !== undefined && !WORD_SIZES.includes(value.word as WordSize)) return false;
	return true;
}

/**
 * The state a hash value describes. A link with only a program opens the
 * Activations view at the last step (the whole activation tree), with the
 * calculator on slide 41's "Hello".
 */
export function stateFromHash(value: ActivationHash): ActivationState {
	return {
		source: value.source,
		tab: value.tab ?? 'activations',
		step: typeof value.step === 'number' ? value.step : null,
		args: value.args ?? false,
		layout: value.layout ?? DEFAULT_STATE.layout,
		data: value.data ?? SLIDE_DATA,
		word: value.word ?? DEFAULT_STATE.word
	};
}
