/**
 * The tool's user-editable state, kept in the URL hash. A link from another
 * page needs only the program (`SymbolTableLink`); the tool's own saved shape
 * adds the rules, the view, the implementation shown and the steps of the
 * three traces. Extra fields are ignored.
 */
import { LIST_OF_TABLES } from '$lib/theory/scope/deck';
import type { Rules } from '$lib/theory/scope/types';

/** Phase 1 (the symbol table), phase 2 (types), and static against dynamic scoping. */
export type ViewId = 'symbols' | 'types' | 'scoping';
/** Both implementations, or Method 1 (a list of hash tables) or Method 2 (a hash table of lists) alone. */
export type ImplId = 'both' | 'list' | 'hash';

export interface SymbolTableState {
	/** The program. */
	source: string;
	/** C- and C++ (`c`) or Java. */
	rules: Rules;
	view: ViewId;
	impl: ImplId;
	/** Step of phase 1 shown (0-based); null shows the last. */
	step: number | null;
	/** Step of phase 2 shown; null shows the last. */
	typeStep: number | null;
	/** Event of the dynamic-scoping run shown; null shows the last. */
	runStep: number | null;
}

/** The state another page may open the tool on. */
export interface SymbolTableLink {
	source: string;
	rules?: Rules;
	view?: ViewId;
	impl?: ImplId;
}

/** What the hash may hold: a link, or a saved view. */
export type SymbolTableHash = SymbolTableLink & Partial<Omit<SymbolTableState, 'source'>>;

/**
 * Semantic Analysis and Symbol Tables, slide 26: the step after the
 * declarations inside the while loop (declare y), both tables shown.
 */
export const SLIDE_26_STEP = 8;

export const DEFAULT_STATE: SymbolTableState = {
	source: LIST_OF_TABLES,
	rules: 'c',
	view: 'symbols',
	impl: 'both',
	step: SLIDE_26_STEP,
	typeStep: null,
	runStep: null
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);

const isStep = (v: unknown): boolean =>
	v === undefined || v === null || (typeof v === 'number' && Number.isInteger(v) && v >= 0);

const oneOf = (v: unknown, values: readonly string[]): boolean =>
	v === undefined || (typeof v === 'string' && values.includes(v));

/** Accepts `{ source, rules?, view?, impl?, step?, typeStep?, runStep? }`; extra fields are ignored. */
export function isSymbolTableHash(value: unknown): value is SymbolTableHash {
	if (!isRecord(value) || typeof value.source !== 'string') return false;
	return (
		oneOf(value.rules, ['c', 'java']) &&
		oneOf(value.view, ['symbols', 'types', 'scoping']) &&
		oneOf(value.impl, ['both', 'list', 'hash']) &&
		isStep(value.step) &&
		isStep(value.typeStep) &&
		isStep(value.runStep)
	);
}

/** The state a hash value describes; a link opens on the last step of each trace. */
export function stateFromHash(value: SymbolTableHash): SymbolTableState {
	const step = (v: unknown) => (typeof v === 'number' ? v : null);
	return {
		source: value.source,
		rules: value.rules ?? 'c',
		view: value.view ?? 'symbols',
		impl: value.impl ?? 'both',
		step: step(value.step),
		typeStep: step(value.typeStep),
		runStep: step(value.runStep)
	};
}
