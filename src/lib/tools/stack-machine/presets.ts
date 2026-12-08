/**
 * Presets from Run-time Environments, slides 42–53: the stack machine program
 * for 7 + 5 (slide 44), the same sum with an accumulator (slide 51), the
 * table of 3 + (7 + 5) (slide 52), and expressions run by the scheme of
 * slide 50: one with * and -, a right-nested sum and the same sum grouped to
 * the left, and the accumulator code written in x86-64.
 */
import type { Preset } from '$lib/components/ui/types';
import type { Citation } from '$lib/lectures';
import { DEFAULT_STATE, SLIDE_EXPR, type StackMachineLink, type StackMachineState } from './state';

export type StackMachinePresetValue = Required<StackMachineLink>;

/** A question posed on a slide, with its answer. */
export interface SlideQuestion {
	prompt: string;
	answer: string;
	cite: Citation;
}

export interface StackMachinePreset extends Preset<StackMachinePresetValue> {
	cite: Citation;
	questions?: readonly SlideQuestion[];
}

const SLIDES = 'Worked examples';
const MORE = 'Other expressions';

/** Slides 45–47, as the slides state it. */
const WHY_STACK: SlideQuestion = {
	prompt: 'Why use a stack machine?',
	answer:
		'Each operation takes operands from same place and puts results in same place: a uniform compilation scheme, and therefore a simpler compiler (slide 45). Location of operands is implicit: no need to specify operands explicitly, no need to specify location of result (slide 46). Instruction “add” as opposed to “add r1, r2”: smaller encoding of instructions, more compact programs; one reason why Java Bytecode uses a stack evaluation model (slide 47).',
	cite: { deck: '18', slide: [45, 47] }
};

export const presets: readonly StackMachinePreset[] = [
	{
		id: 'slide-44',
		label: '7 + 5',
		group: SLIDES,
		description:
			'The stack machine program for 7 + 5: push 7, push 5, add. push i places the integer i on top of the stack; add pops two elements, adds them and puts the result back on the stack.',
		cite: { deck: '18', slide: [44, 47] },
		value: { expr: '7 + 5', machine: 'stack' },
		questions: [WHY_STACK]
	},
	{
		id: 'slide-51',
		label: '7 + 5 with an accumulator',
		group: SLIDES,
		description:
			'The top of the stack kept in a register, the accumulator. The add instruction is now acc ← acc + tos, with one memory operation in place of three: acc ← 7, push acc, acc ← 5, acc ← acc + tos, pop.',
		cite: { deck: '18', slide: [48, 51] },
		value: { expr: '7 + 5', machine: 'accumulator' }
	},
	{
		id: 'slide-52',
		label: '3 + (7 + 5)',
		group: SLIDES,
		description:
			'The table of the bigger example: the accumulator and the stack after each instruction. Select 7 + 5 in the tree: the stack before its code and after it is 3, <init>, and when its + is applied the first operand, 7, is on top of the stack.',
		cite: { deck: '18', slide: [52, 53] },
		value: { expr: SLIDE_EXPR, machine: 'accumulator' }
	},
	{
		id: 'mixed',
		label: '(10 - 4) * 3 - 2 * (8 - 5)',
		group: MORE,
		description:
			'Subtraction and multiplication by the same scheme: evaluate e₁, push the accumulator, evaluate e₂, apply op, pop. The saved value tos is e₁, so e₁ - e₂ is acc ← tos - acc; e₁ * e₂ is acc ← acc * tos, as e₁ + e₂ is acc ← acc + tos.',
		cite: { deck: '18', slide: 50 },
		value: { expr: '(10 - 4) * 3 - 2 * (8 - 5)', machine: 'accumulator' }
	},
	{
		id: 'right-nested',
		label: '1 + (2 + (3 + (4 + (5 + 6))))',
		group: MORE,
		description:
			'Each right operand is another sum, so each level pushes its left operand before it evaluates the right one: the stack grows to five values on the accumulator machine and six on the stack machine.',
		cite: { deck: '18', slide: 50 },
		value: { expr: '1 + (2 + (3 + (4 + (5 + 6))))', machine: 'stack' }
	},
	{
		id: 'left-nested',
		label: '1 + 2 + 3 + 4 + 5 + 6',
		group: MORE,
		description:
			'The same sum grouped to the left: each push is popped before the next, so the stack never holds more than one saved value on the accumulator machine, two on the stack machine.',
		cite: { deck: '18', slide: 50 },
		value: { expr: '1 + 2 + 3 + 4 + 5 + 6', machine: 'stack' }
	},
	{
		id: 'x86',
		label: '3 - (7 - 5) in x86-64',
		group: MORE,
		description:
			'The accumulator code written in x86-64 assembly (AT&T syntax): %rax is the accumulator and the machine stack is the stack. acc ← i is movq $i, %rax, push acc is pushq %rax, pop is addq $8, %rsp, and acc ← tos - acc is negq %rax, then addq (%rsp), %rax.',
		cite: { deck: '18', slide: [50, 52] },
		value: { expr: '3 - (7 - 5)', machine: 'x86' }
	}
];

export const DEFAULT_PRESET_ID = 'slide-52';

/** The state a preset opens: the whole run, the whole expression selected. */
export function presetState(p: Preset<StackMachinePresetValue>): StackMachineState {
	return { ...DEFAULT_STATE, ...p.value, step: null, node: null };
}

const sameText = (a: string, b: string) => a.replace(/\s+/g, '') === b.replace(/\s+/g, '');

/**
 * The preset the state shows: `loaded` while the expression and the machine
 * are still the preset's, else the first preset that has them.
 */
export function presetFor(
	state: Pick<StackMachineState, 'expr' | 'machine'>,
	loaded: string | null = null
): StackMachinePreset | null {
	const fits = (p: StackMachinePreset) =>
		sameText(p.value.expr, state.expr) && p.value.machine === state.machine;
	const current = presets.find((p) => p.id === loaded);
	if (current && fits(current)) return current;
	return presets.find(fits) ?? null;
}
