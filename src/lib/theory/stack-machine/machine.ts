/**
 * The three machines, run on their code one instruction at a time. A trace
 * has one row per instruction with the machine after it, as the table of
 * Run-time Environments, slide 52 (Code | Acc | Stack). The stack holds the
 * values pushed above `<init>`, whatever was on the stack before the code
 * ran; it is written top first, `7, 3, <init>`.
 *
 * The stack machine and the accumulator machine compute with exact integers;
 * x86-64 wraps around at 64 bits (two's complement), as its registers do.
 *
 * Memory operations are reads and writes of stack cells: `push i` writes one;
 * `add` reads two and writes one (slide 48); `push acc` writes one;
 * `acc ← acc + tos` reads one (slide 49); `pop` moves the top of the stack
 * and reads or writes nothing; `acc ← i` uses no memory. The x86-64
 * instructions count the same way (`addq (%rsp), %rax` reads one cell,
 * `pushq %rax` writes one, `addq $8, %rsp` pops without reading).
 */
import { applyOp } from './expr';
import type { AccInstr, Code, InstrOf, MachineId, StackInstr, X86Instr } from './codegen';

export interface MachineState {
	/** The accumulator (`%rax`); null before it is first set, and on the stack machine. */
	acc: bigint | null;
	/** The values above `<init>`, top first. */
	stack: readonly bigint[];
}

export interface TraceRow extends MachineState {
	/** The instruction executed (line index). */
	line: number;
	/** Stack cells it read and wrote. */
	reads: number;
	writes: number;
	/** Values it pushed and popped. */
	pushes: number;
	pops: number;
}

export interface Totals {
	instructions: number;
	reads: number;
	writes: number;
	pushes: number;
	pops: number;
	/** The most values above `<init>` at any time. */
	maxDepth: number;
}

export interface Trace {
	machine: MachineId;
	/** Before the first instruction: no accumulator value, nothing above `<init>`. */
	initial: MachineState;
	rows: TraceRow[];
	/** An instruction the machine could not execute; the run stops before it. */
	fault: { line: number; message: string } | null;
	totals: Totals;
}

/** What is on the stack before the code runs (slide 52). */
export const INIT = '<init>';

/**
 * A stack as slide 52 writes it: top first, `<init>` at the bottom
 * (`7, 3, <init>`). `format` writes each value (default: in full).
 */
export function formatStack(
	stack: readonly bigint[],
	format: (v: bigint) => string = String
): string {
	return [...stack.map(format), INIT].join(', ');
}

/** Wraps an integer to a signed 64-bit value. */
export const wrap64 = (v: bigint): bigint => BigInt.asIntN(64, v);

interface Effect {
	acc?: bigint | null;
	/** Values popped (from the top) before `push` is pushed. */
	pop?: number;
	push?: bigint;
	reads?: number;
	writes?: number;
}

/** One instruction on a machine: its effect, or why it cannot run. */
type Step<I> = (instr: I, state: MachineState) => Effect | string;

function runWith<I>(machine: MachineId, instrs: readonly I[], step: Step<I>): Trace {
	let state: MachineState = { acc: null, stack: [] };
	const initial = state;
	const rows: TraceRow[] = [];
	const totals: Totals = {
		instructions: 0,
		reads: 0,
		writes: 0,
		pushes: 0,
		pops: 0,
		maxDepth: 0
	};
	let fault: Trace['fault'] = null;
	for (let line = 0; line < instrs.length; line++) {
		const effect = step(instrs[line], state);
		if (typeof effect === 'string') {
			fault = { line, message: effect };
			break;
		}
		const pops = effect.pop ?? 0;
		let stack = state.stack.slice(pops);
		if (effect.push !== undefined) stack = [effect.push, ...stack];
		const pushes = effect.push !== undefined ? 1 : 0;
		state = { acc: effect.acc === undefined ? state.acc : effect.acc, stack };
		const row: TraceRow = {
			...state,
			line,
			reads: effect.reads ?? 0,
			writes: effect.writes ?? 0,
			pushes,
			pops
		};
		rows.push(row);
		totals.instructions++;
		totals.reads += row.reads;
		totals.writes += row.writes;
		totals.pushes += pushes;
		totals.pops += pops;
		totals.maxDepth = Math.max(totals.maxDepth, stack.length);
	}
	return { machine, initial, rows, fault, totals };
}

const stackStep: Step<StackInstr> = (i, s) => {
	if (i.kind === 'push') return { push: i.value, writes: 1 };
	const name = i.op === '+' ? 'add' : i.op === '-' ? 'sub' : 'mul';
	if (s.stack.length < 2) {
		return `${name} pops two elements, and the stack has ${s.stack.length === 1 ? 'one' : 'none'} above ${INIT}.`;
	}
	// The top is the right operand; the element under it, pushed first, the left.
	const [b, a] = s.stack;
	return { pop: 2, push: applyOp(i.op, a, b), reads: 2, writes: 1 };
};

const accStep: Step<AccInstr> = (i, s) => {
	switch (i.kind) {
		case 'load':
			return { acc: i.value };
		case 'push':
			if (s.acc === null) return 'push acc: the accumulator holds no value yet.';
			return { push: s.acc, writes: 1 };
		case 'apply': {
			if (s.acc === null) return 'The accumulator holds no value yet.';
			if (s.stack.length === 0) return `There is no value above ${INIT} to use as tos.`;
			// tos is e₁, the accumulator e₂.
			return { acc: applyOp(i.op, s.stack[0], s.acc), reads: 1 };
		}
		case 'pop':
			if (s.stack.length === 0) return `pop: there is no value above ${INIT}.`;
			return { pop: 1 };
	}
};

const x86Step: Step<X86Instr> = (i, s) => {
	const rax = s.acc;
	switch (i.kind) {
		case 'mov':
			return { acc: wrap64(i.value) };
		case 'push':
			if (rax === null) return 'pushq %rax: %rax holds no value yet.';
			return { push: rax, writes: 1 };
		case 'add':
		case 'imul':
			if (rax === null) return '%rax holds no value yet.';
			if (s.stack.length === 0) return `There is no value above ${INIT} at (%rsp).`;
			return {
				acc: wrap64(i.kind === 'add' ? rax + s.stack[0] : rax * s.stack[0]),
				reads: 1
			};
		case 'neg':
			if (rax === null) return 'negq %rax: %rax holds no value yet.';
			return { acc: wrap64(-rax) };
		case 'pop':
			if (s.stack.length === 0) return `addq $8, %rsp: there is no value above ${INIT}.`;
			return { pop: 1 };
	}
};

export const runStack = (instrs: readonly StackInstr[]): Trace =>
	runWith('stack', instrs, stackStep);

export const runAccumulator = (instrs: readonly AccInstr[]): Trace =>
	runWith('accumulator', instrs, accStep);

export const runX86 = (instrs: readonly X86Instr[]): Trace => runWith('x86', instrs, x86Step);

/** Runs a machine's code. */
export function run(code: Code): Trace {
	const instrs = code.lines.map((l) => l.instr);
	switch (code.machine) {
		case 'stack':
			return runStack(instrs as InstrOf['stack'][]);
		case 'accumulator':
			return runAccumulator(instrs as InstrOf['accumulator'][]);
		case 'x86':
			return runX86(instrs as InstrOf['x86'][]);
	}
}

/** The machine after `executed` instructions (0: before the first). */
export function stateAt(trace: Trace, executed: number): MachineState {
	if (executed <= 0) return trace.initial;
	return trace.rows[Math.min(executed, trace.rows.length) - 1] ?? trace.initial;
}
