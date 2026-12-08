/**
 * The examples of the notation page's last group (run time, code generation
 * and optimization), and the links that open each section's example in the
 * tool that runs it. Links are built with `toolLink` from `LinkStates` shapes
 * only; the spec checks each against the tool's validator.
 */
import { EXAMPLE_2_MARKED } from '$lib/theory/activation/samples';
import { buildCfg, type Cfg } from '$lib/theory/tac/blocks';
import { parseTac } from '$lib/theory/tac/parse';
import { ALLOCATION_EXAMPLE, CFG_LOOP, GLOBAL_EXAMPLE_2 } from '$lib/theory/tac/samples';
import { toolBySlug } from '$lib/tools/registry';
import { toolLink, type LinkSlug } from '$lib/tools/links';

export type BackendSectionId =
	| 'activation-records'
	| 'stack-code'
	| 'three-address'
	| 'flow-graphs'
	| 'dataflow-values'
	| 'liveness'
	| 'interference';

/** Code Generation, slide 10: the grammar of three-address code. */
export const TAC_GRAMMAR = `P → P S | ε
S → id := id op id
  | id := op id
  | id := id
  | id := *id
  | *id := id
  | param id
  | call id
  | return [ id ]
  | if id relop id goto L
  | L:
  | goto L`;

/** Run-time Environments, slide 25: an AR of f. */
export const AR_FIELDS = [
	{ name: 'result', holds: 'space for the value f returns; (result) while it is not known' },
	{ name: 'argument', holds: 'the actual parameter x' },
	{ name: 'control link', holds: 'the AR of f’s caller' },
	{ name: 'return address', holds: 'where the caller resumes: (*) in main, (**) in f' }
] as const;

/** Run-time Environments, slide 44: 7 + 5 on the stack machine. */
export const STACK_PROGRAM = ['push 7', 'push 5', 'add'] as const;

/** Run-time Environments, slide 52: 3 + (7 + 5) on the stack machine with an accumulator. */
export const ACCUMULATOR_TRACE = [
	{ code: 'acc ← 3', acc: '3', stack: '<init>' },
	{ code: 'push acc', acc: '3', stack: '3, <init>' },
	{ code: 'acc ← 7', acc: '7', stack: '3, <init>' },
	{ code: 'push acc', acc: '7', stack: '7, 3, <init>' },
	{ code: 'acc ← 5', acc: '5', stack: '7, 3, <init>' },
	{ code: 'acc ← acc + tos', acc: '12', stack: '7, 3, <init>' },
	{ code: 'pop', acc: '12', stack: '3, <init>' },
	{ code: 'acc ← acc + tos', acc: '15', stack: '3, <init>' },
	{ code: 'pop', acc: '15', stack: '<init>' }
] as const;

/** Global Optimizations, slide 15: the values of X at a program point. */
export const CONSTANT_VALUES = [
	{ value: '⊥', meaning: 'Unreachable / uninitialized / no info' },
	{ value: 'c', meaning: 'X = constant c' },
	{ value: '⊤', meaning: 'X is not a constant' }
] as const;

/** Global Optimizations, slides 21–29: statement s with predecessors p₁, …, pₙ. */
export const CONSTANT_RULES = [
	'if C(x, pᵢ, out) = ⊤ for any i, then C(x, s, in) = ⊤',
	'if C(x, pᵢ, out) = c & C(x, pⱼ, out) = d & d <> c then C(x, s, in) = ⊤',
	'if C(x, pᵢ, out) = c or ⊥ for all i, then C(x, s, in) = c',
	'if C(x, pᵢ, out) = ⊥ for all i, then C(x, s, in) = ⊥',
	'C(x, s, out) = ⊥ if C(x, s, in) = ⊥',
	'C(x, x := c, out) = c if c is a constant',
	'C(x, x := f(…), out) = ⊤',
	'C(x, y := …, out) = C(x, y := …, in) if x <> y'
] as const;

/** Global Optimizations, slides 47–50. */
export const LIVENESS_RULES = [
	'L(x, p, out) = ∨ { L(x, s, in) | s a successor of p }',
	'L(x, s, in) = true if s refers to x on the RHS',
	'L(x, x := e, in) = false if e does not refer to x',
	'L(x, s, in) = L(x, s, out) if s does not refer to x'
] as const;

/** Register Allocation, slide 21: the code of slide 13 in registers r1–r4. */
export const ALLOCATED_LINES = [
	'r2 := r3 + r4',
	'r3 := -r2',
	'r2 := r3 + r1',
	'r1 := 2 * r2',
	'r3 := r3 + r2',
	'r2 := r2 - 1',
	'r3 := r1 + r4'
] as const;

/** Register Allocation, slide 42: the code around a spilled f. */
export const SPILL_CODE = ['f := load fa', 'store f, fa'] as const;

/** Local Optimizations, slide 6: the CFG of a method body, as the tools draw it. */
export const LOOP_CFG: Cfg = buildCfg(parseTac(CFG_LOOP).program?.instrs ?? []);

/** The program whose values the dataflow section names (Global Optimizations, slide 16). */
export const DATAFLOW_EXAMPLE = GLOBAL_EXAMPLE_2;

interface SectionLink {
	slug: LinkSlug;
	href: string;
	/** What the link opens: "the expression 3 + (7 + 5)". */
	what: string;
	/** The tool's title. */
	title: string;
}

function link<S extends LinkSlug>(
	slug: S,
	state: Parameters<typeof toolLink<S>>[1],
	what: string
): SectionLink | null {
	const href = toolLink(slug, state);
	const meta = toolBySlug(slug);
	return href && meta ? { slug, href, what, title: meta.title } : null;
}

/** The tool that runs each section's example, opened on it. */
export const backendLinks: Record<BackendSectionId, SectionLink | null> = {
	'activation-records': link('activation-records', { source: EXAMPLE_2_MARKED }, 'Example 2'),
	'stack-code': link(
		'stack-machine',
		{ expr: '3 + (7 + 5)', machine: 'accumulator' },
		'3 + (7 + 5)'
	),
	'three-address': link('local-opt', { code: CFG_LOOP }, 'this code'),
	'flow-graphs': link('local-opt', { code: CFG_LOOP }, 'this code'),
	'dataflow-values': link(
		'dataflow',
		{ code: GLOBAL_EXAMPLE_2, analysis: 'constants' },
		'the example of slide 16'
	),
	liveness: link(
		'dataflow',
		{ code: ALLOCATION_EXAMPLE, live: ['b'], analysis: 'liveness' },
		'the program of slide 13'
	),
	interference: link(
		'register-allocation',
		{ code: ALLOCATION_EXAMPLE, live: ['b'], k: 4 },
		'the program of slide 13'
	)
};
