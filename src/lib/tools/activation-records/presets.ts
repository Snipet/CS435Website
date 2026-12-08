/**
 * Presets from Run-time Environments: the two examples of slides 14–29 at the
 * steps the slides draw, their lifetimes, a program whose activation tree
 * branches, the memory layout with heap, and the alignment of slides 40–41.
 * Program presets set the program and the view and keep the calculator's
 * data; alignment presets set the data and keep the program.
 */
import type { Citation } from '$lib/lectures';
import type { Preset } from '$lib/components/ui/types';
import { EXAMPLE, EXAMPLE_2_MARKED, FIBONACCI } from '$lib/theory/activation/samples';
import { DEFAULT_STATE, SLIDE_DATA, type ActivationState } from './state';

/** A question posed on a slide, with its answer. */
export interface SlideQuestion {
	prompt: string;
	answer: string;
	cite: Citation;
}

export type ActivationPresetValue =
	| ({ source: string } & Partial<Pick<ActivationState, 'tab' | 'step' | 'args' | 'layout'>>)
	| ({ data: string; word: ActivationState['word'] } & { tab: 'alignment' });

export interface ActivationPreset extends Preset<ActivationPresetValue> {
	questions?: readonly SlideQuestion[];
}

const PROGRAMS = 'Activations';
const DATA = 'Alignment';

export const presets: readonly ActivationPreset[] = [
	{
		id: 'example',
		label: 'Example',
		group: PROGRAMS,
		description:
			'main calls g, then f, and f calls g. Step by step the activation tree grows as on slides 17–20 beside the stack of activations; at the last call it is the tree of slide 14, and the stack holds Main, f and g.',
		cite: { deck: '18', slide: [17, 20] },
		value: { source: EXAMPLE, tab: 'activations', step: 4 },
		questions: [
			{
				prompt:
					'Execution is sequential, and when a procedure is called, control eventually returns to the point immediately after the call. Do these assumptions always hold?',
				answer:
					'No. An exception leaves a procedure without returning to the point after its call: control goes to a handler that may be several activations down the stack. Threads run several sequences of activations at once, each with a stack of its own. Coroutines, generators, call/cc and C’s setjmp/longjmp transfer control in still other ways.',
				cite: { deck: '18', slide: 10 }
			}
		]
	},
	{
		id: 'example-2',
		label: 'Example 2: stack after two calls',
		group: PROGRAMS,
		description:
			'f calls itself until x = 0, then calls g. After two calls to f the stack holds Main and two ARs of f, each with its result (not yet known), its argument, a control link to its caller’s AR, and its return address: (*) in main, (**) in f.',
		cite: { deck: '18', slide: [25, 26] },
		value: { source: EXAMPLE_2_MARKED, tab: 'activations', step: 2 },
		questions: [
			{
				prompt: 'What is the activation tree for this example?',
				answer:
					'A chain: Main calls f(3), which calls f(2), which calls f(1), which calls f(0), which calls g. Every activation makes one call, so every node has one child: Main, f, f, f, f, g. The last step of the run shows it.',
				cite: { deck: '18', slide: 15 }
			},
			{
				prompt: 'What is in G’s AR when F calls G?',
				answer:
					'What is needed to resume F once G completes, and perhaps G’s return value (needed by F), the actual parameters to G (supplied by F) and space for G’s local variables. A typical AR for G holds space for the return value, the actual parameters, a control link to the AR of G’s caller, the machine status before the call (registers and program counter) and the local variables (slide 24); f’s AR here holds result, argument, control link and return address (slide 25).',
				cite: { deck: '18', slide: 23 }
			}
		]
	},
	{
		id: 'slide-29',
		label: 'Example 2: after the second f returns',
		group: PROGRAMS,
		description:
			'The state after the call to the second invocation of f returns: its AR is popped, but the result 1 is in it, where the caller finds it at a fixed offset from its own frame (slide 30).',
		cite: { deck: '18', slide: 29 },
		value: { source: EXAMPLE_2_MARKED, tab: 'activations', step: 9 },
		questions: [
			{
				prompt:
					'Real compilers hold as much of the frame as possible in registers, especially method result and arguments. How does x86-64 do this?',
				answer:
					'In the System V AMD64 calling convention (Linux, macOS, the BSDs) the first six integer or pointer arguments go in rdi, rsi, rdx, rcx, r8 and r9 and the first eight floating-point ones in xmm0–xmm7; only the others go on the stack. The result comes back in rax (rdx too for a second word) or xmm0. The call instruction pushes the return address; a callee that keeps a frame pointer pushes the caller’s rbp and points rbp at it, and that saved rbp is the control link. Windows x64 passes the first four arguments in rcx, rdx, r8 and r9.',
				cite: { deck: '18', slide: 31 }
			}
		]
	},
	{
		id: 'lifetimes',
		label: 'Lifetimes of Example',
		group: PROGRAMS,
		description:
			'The lifetime of each activation, from its call to its return, one row per activation in the order of the calls. The lifetimes are properly nested: g’s second activation lies within f’s, and both within Main’s.',
		cite: { deck: '18', slide: [11, 13] },
		value: { source: EXAMPLE, tab: 'lifetimes', step: null }
	},
	{
		id: 'fibonacci',
		label: 'Fibonacci',
		group: PROGRAMS,
		description:
			'fib(4) calls fib(3) and fib(2), and every activation of fib with n ≥ 2 makes two calls: the activation tree branches. Another argument gives another tree. The calls are left unmarked, so their return addresses are numbered in the order the run reaches them.',
		cite: { deck: '18', slide: 16 },
		value: { source: FIBONACCI, tab: 'activations', step: null, args: true }
	},
	{
		id: 'memory',
		label: 'Memory layout with heap',
		group: PROGRAMS,
		description:
			'Code, static data, stack and heap from low address to high. The stack holds the ARs of Example 2 after two calls to f; stack and heap start at opposite ends and grow toward each other.',
		cite: { deck: '18', slide: [33, 38] },
		value: { source: EXAMPLE_2_MARKED, tab: 'memory', step: 2, layout: 38 },
		questions: [
			{
				prompt: 'How is the heap managed in C?',
				answer:
					'By the program: malloc (or calloc, realloc) asks the C library’s allocator for a block, and free gives it back; there is no garbage collector. The allocator keeps track of the free blocks and gets more memory from the OS when it runs short (brk/sbrk, mmap). A block never freed stays allocated (a leak), and the language does not catch a use of a block after it is freed.',
				cite: { deck: '18', slide: 36 }
			}
		]
	},
	{
		id: 'hello',
		label: '"Hello" on 4-byte words',
		group: DATA,
		description:
			'"Hello" takes five characters, without a terminating \\0. To word align the next datum, 3 padding characters follow it; the padding is not part of the string, just unused memory.',
		cite: { deck: '18', slide: 41 },
		value: { tab: 'alignment', data: SLIDE_DATA, word: 4 }
	},
	{
		id: 'word-8',
		label: 'Data on 8-byte words',
		group: DATA,
		description:
			'On a 64-bit machine, 8 bytes in a word: every datum begins at a word boundary, so each is followed by padding up to the next multiple of 8.',
		cite: { deck: '18', slide: 40 },
		value: { tab: 'alignment', data: '"Hello"\nn : 4\nc : 1\np : 8\n"Hi\\0"', word: 8 }
	}
];

export const DEFAULT_PRESET_ID = 'example';

export const isProgramPreset = (p: ActivationPreset): boolean => 'source' in p.value;

/**
 * The state a preset opens on `current` (the default state when omitted): a
 * program preset sets the program, view and step (the last step unless it
 * names one) and keeps the alignment data; an alignment preset sets the data,
 * the word size and the view and keeps the rest.
 */
export function presetState(
	p: Preset<ActivationPresetValue>,
	current: ActivationState = DEFAULT_STATE
): ActivationState {
	const v = p.value;
	if ('source' in v)
		return {
			...current,
			source: v.source,
			tab: v.tab ?? 'activations',
			step: v.step ?? null,
			args: v.args ?? false,
			layout: v.layout ?? current.layout
		};
	return { ...current, tab: 'alignment', data: v.data, word: v.word };
}

const sameText = (a: string, b: string) =>
	a.trim().replace(/\s+/g, ' ') === b.trim().replace(/\s+/g, ' ');

/** The program preset the state shows: `loaded` while the program is its, else the first with it. */
export function programPreset(
	state: Pick<ActivationState, 'source'>,
	loaded: string | null = null
): ActivationPreset | null {
	const fits = (p: ActivationPreset) =>
		'source' in p.value && sameText(p.value.source, state.source);
	const current = presets.find((p) => p.id === loaded);
	if (current && fits(current)) return current;
	return presets.find(fits) ?? null;
}

/** The alignment preset the state shows: `loaded` while the data and word size are its, else the first. */
export function alignmentPreset(
	state: Pick<ActivationState, 'data' | 'word'>,
	loaded: string | null = null
): ActivationPreset | null {
	const fits = (p: ActivationPreset) =>
		'data' in p.value && sameText(p.value.data, state.data) && p.value.word === state.word;
	const current = presets.find((p) => p.id === loaded);
	if (current && fits(current)) return current;
	return presets.find(fits) ?? null;
}
