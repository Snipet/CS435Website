/**
 * The tool's user-editable state, kept in the URL hash. A link from another
 * page needs only the expression (`{ expr }`), and may name the machine; the
 * saved state adds the step shown and the selected subexpression. Extra
 * fields are ignored.
 */
import type { MachineId } from '$lib/theory/stack-machine';

export type { MachineId };

export const MACHINES: readonly MachineId[] = ['stack', 'accumulator', 'x86'];

export interface StackMachineState {
	/** The expression: integers, + - *, parentheses. */
	expr: string;
	/** The machine whose code is shown and run. */
	machine: MachineId;
	/** Instructions executed (0: none yet); null shows the whole run. */
	step: number | null;
	/** The selected subexpression, by preorder number (0: the whole expression); null: the whole. */
	node: number | null;
}

/** What a link to the tool carries; its own saved state adds `step` and `node`. */
export interface StackMachineLink {
	expr: string;
	machine?: MachineId;
}

export type StackMachineHash = StackMachineLink & Partial<Pick<StackMachineState, 'step' | 'node'>>;

/** Run-time Environments, slide 52. */
export const SLIDE_EXPR = '3 + (7 + 5)';

/** The table of slide 52, complete. */
export const DEFAULT_STATE: StackMachineState = {
	expr: SLIDE_EXPR,
	machine: 'accumulator',
	step: null,
	node: null
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);

const isIndex = (v: unknown): boolean =>
	v === undefined || v === null || (typeof v === 'number' && Number.isInteger(v) && v >= 0);

export const isMachine = (v: unknown): v is MachineId =>
	typeof v === 'string' && (MACHINES as readonly string[]).includes(v);

/** Accepts `{ expr, machine?, step?, node? }`; extra fields are ignored. */
export function isStackMachineHash(value: unknown): value is StackMachineHash {
	if (!isRecord(value)) return false;
	if (typeof value.expr !== 'string') return false;
	if (value.machine !== undefined && !isMachine(value.machine)) return false;
	return isIndex(value.step) && isIndex(value.node);
}

/** The state a hash value describes: a link opens on the whole run on the accumulator machine. */
export function stateFromHash(value: StackMachineHash): StackMachineState {
	return {
		expr: value.expr,
		machine: value.machine ?? 'accumulator',
		step: typeof value.step === 'number' ? value.step : null,
		node: typeof value.node === 'number' ? value.node : null
	};
}
