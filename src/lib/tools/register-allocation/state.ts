/**
 * The tool's user-editable state, kept in the URL hash. A link from another
 * tool carries `LinkStates['register-allocation']`: `{ code, live?, k? }`,
 * where a link without `live` has every variable of the code live at the end.
 * The saved state adds the removal order and spill candidates picked, the view
 * and its options, and the cache settings. Extra fields are ignored.
 */
import type { LinkStates } from '$lib/tools/links';
import { ALLOCATION_EXAMPLE } from '$lib/theory/tac/samples';

export type ViewId = 'liveness' | 'rig' | 'coloring' | 'code' | 'memory';
export const VIEWS: readonly ViewId[] = ['liveness', 'rig', 'coloring', 'code', 'memory'];

/** How the control-flow graph is drawn: as the slides draw it, or with every instruction. */
export type CfgStyleId = 'slide' | 'code';

export interface RegisterAllocationState {
	/** Three-address code. */
	code: string;
	/** Machine registers. */
	k: number;
	/** Variables live at the end of the code; null: every variable of the code. */
	live: string[] | null;
	/** Removal order for the first round (followed where allowed); null: the default rule. */
	order: string[] | null;
	/** Spill candidates for the first round, in the order the graph gets stuck; null: the default rule. */
	spill: string[] | null;
	view: ViewId;
	/** Round of the allocation shown in Liveness, Interference graph and Coloring (from 0). */
	round: number;
	/** Step of the coloring shown (from 0). */
	step: number;
	/** How the control-flow graphs are drawn. */
	cfg: CfgStyleId;
	/** The interference graph shows the registers of the coloring. */
	colors: boolean;
	/** Cache capacity in bytes (Memory and caches). */
	capacity: number;
	/** Cache line size in bytes. */
	lineSize: number;
}

/** What the hash may hold: a link from another tool, or a saved view. */
export type RegisterAllocationHash = Omit<LinkStates['register-allocation'], 'live'> & {
	live?: string[] | null;
} & Partial<Omit<RegisterAllocationState, 'code' | 'k' | 'live'>>;

/** Registers the tool allows. */
export const MAX_K = 16;
export const DEFAULT_K = 4;

/** Cache sizes offered, in bytes. */
export const CAPACITIES = [256, 512, 1024, 2048, 4096, 8192, 16384, 32768, 65536] as const;
export const LINE_SIZES = [4, 8, 16, 32, 64, 128] as const;
export const DEFAULT_CAPACITY = 4096;
export const DEFAULT_LINE_SIZE = 64;

/** The slides' order for k = 4 (Register Allocation, slides 25–31). */
export const SLIDE_ORDER = ['a', 'd', 'c', 'b', 'e', 'f'];

/** The example of slides 13–37 with k = 4, in the slides' removal order. */
export const DEFAULT_STATE: RegisterAllocationState = {
	code: ALLOCATION_EXAMPLE,
	k: DEFAULT_K,
	live: ['b'],
	order: SLIDE_ORDER,
	spill: null,
	view: 'liveness',
	round: 0,
	step: 0,
	cfg: 'slide',
	colors: false,
	capacity: DEFAULT_CAPACITY,
	lineSize: DEFAULT_LINE_SIZE
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);

const isNames = (v: unknown): boolean =>
	v === undefined || v === null || (Array.isArray(v) && v.every((x) => typeof x === 'string'));

const isCount = (v: unknown): boolean =>
	v === undefined || (typeof v === 'number' && Number.isInteger(v) && v >= 0);

const isSize = (v: unknown): boolean =>
	v === undefined || (typeof v === 'number' && Number.isInteger(v) && v > 0);

/**
 * Accepts `{ code, live?, k? }` (a link) and the saved state; `live`, `order`
 * and `spill` may be null. Extra fields are ignored.
 */
export function isRegisterAllocationHash(value: unknown): value is RegisterAllocationHash {
	if (!isRecord(value) || typeof value.code !== 'string') return false;
	if (value.k !== undefined && !(isSize(value.k) && (value.k as number) >= 1)) return false;
	if (!isNames(value.live) || !isNames(value.order) || !isNames(value.spill)) return false;
	if (value.view !== undefined && !(VIEWS as readonly unknown[]).includes(value.view)) return false;
	if (value.cfg !== undefined && value.cfg !== 'slide' && value.cfg !== 'code') return false;
	if (value.colors !== undefined && typeof value.colors !== 'boolean') return false;
	return (
		isCount(value.round) && isCount(value.step) && isSize(value.capacity) && isSize(value.lineSize)
	);
}

const offered = (list: readonly number[], v: number | undefined, fallback: number) =>
	v !== undefined && list.includes(v) ? v : fallback;

/**
 * The state a hash value describes. A link without `live` has every variable
 * live at the end; without `k` it has the slides' 4 registers. k is kept
 * within 1 … MAX_K; cache sizes that are not offered fall back to the defaults.
 */
export function stateFromHash(value: RegisterAllocationHash): RegisterAllocationState {
	return {
		code: value.code,
		k: Math.min(MAX_K, value.k ?? DEFAULT_K),
		live: value.live === undefined ? null : value.live === null ? null : [...value.live],
		order: value.order ? [...value.order] : null,
		spill: value.spill ? [...value.spill] : null,
		view: value.view ?? 'liveness',
		round: value.round ?? 0,
		step: value.step ?? 0,
		cfg: value.cfg ?? 'slide',
		colors: value.colors ?? false,
		capacity: offered(CAPACITIES, value.capacity, DEFAULT_CAPACITY),
		lineSize: offered(LINE_SIZES, value.lineSize, DEFAULT_LINE_SIZE)
	};
}
