/**
 * Three-address code (TAC), the intermediate language of Code Generation,
 * slide 10, as the optimization and register allocation decks write it:
 *
 *     S → id := id op id | id := op id | id := id | id := *id | *id := id
 *       | param id | call id | return [ id ] | if id relop id goto L | L: | goto L
 *
 * Id-s are register names (temporaries); a constant can stand where an id is
 * read. Beyond the grammar of that slide the decks write `t := call f, n`
 * (Code Generation, slide 21), `f := load fa` and `store f, fa` (Register
 * Allocation, slide 42), and they draw control-flow graphs whose branches show
 * no condition (Register Allocation, slide 13): such a branch is written
 * `if … goto L`.
 */
import type { Span } from '../regex/ast';

/** Something an instruction reads: a temporary or a constant. */
export type TacOperand = { kind: 'var'; name: string } | { kind: 'const'; value: number };

export const ARITH_OPS = ['+', '-', '*', '/', '%', '**', '<<', '>>'] as const;
export const RELOPS = ['<', '<=', '>', '>=', '==', '!='] as const;
export const UNARY_OPS = ['-', '!'] as const;

export type ArithOp = (typeof ARITH_OPS)[number];
export type Relop = (typeof RELOPS)[number];
export type BinaryOp = ArithOp | Relop;
export type UnaryOp = (typeof UNARY_OPS)[number];

/** The condition of a branch: `left relop right`. */
export interface TacTest {
	left: TacOperand;
	relop: Relop;
	right: TacOperand;
}

interface InstrBase {
	/** Where the instruction is written (offsets into the text). */
	span?: Span;
	/** 1-based line of the text. */
	line?: number;
}

export type TacInstr = InstrBase &
	(
		| { kind: 'binary'; dst: string; op: BinaryOp; left: TacOperand; right: TacOperand }
		| { kind: 'unary'; dst: string; op: UnaryOp; arg: TacOperand }
		| { kind: 'copy'; dst: string; src: TacOperand }
		/** `x := *y`: read the memory cell whose address is in y. */
		| { kind: 'load'; dst: string; addr: string }
		/** `*x := y`: write the memory cell whose address is in x. */
		| { kind: 'store'; addr: string; src: TacOperand }
		| { kind: 'param'; arg: TacOperand }
		/** `call f`, `t := call f, n`. */
		| { kind: 'call'; dst: string | null; callee: string; args: number | null }
		| { kind: 'return'; value: TacOperand | null }
		/** `if x relop y goto L`; `test` is null for `if … goto L`, a branch whose condition is not given. */
		| { kind: 'branch'; test: TacTest | null; target: string }
		| { kind: 'label'; name: string }
		| { kind: 'goto'; target: string }
		/** `f := load fa`: read a spilled temporary back from its memory location. */
		| { kind: 'reload'; dst: string; slot: string }
		/** `store f, fa`: write a spilled temporary to its memory location. */
		| { kind: 'spill'; src: string; slot: string }
	);

export type TacKind = TacInstr['kind'];

export interface TacProgram {
	instrs: TacInstr[];
}

export const variable = (name: string): TacOperand => ({ kind: 'var', name });
export const constant = (value: number): TacOperand => ({ kind: 'const', value });

export const isRelop = (op: string): op is Relop => (RELOPS as readonly string[]).includes(op);
export const isArithOp = (op: string): op is ArithOp =>
	(ARITH_OPS as readonly string[]).includes(op);

/** The temporary an instruction assigns, or null. */
export function defOf(i: TacInstr): string | null {
	switch (i.kind) {
		case 'binary':
		case 'unary':
		case 'copy':
		case 'load':
		case 'reload':
			return i.dst;
		case 'call':
			return i.dst;
		default:
			return null;
	}
}

/** The operands an instruction reads, in the order written. */
export function operandsOf(i: TacInstr): TacOperand[] {
	switch (i.kind) {
		case 'binary':
			return [i.left, i.right];
		case 'unary':
			return [i.arg];
		case 'copy':
			return [i.src];
		case 'load':
			return [variable(i.addr)];
		case 'store':
			return [variable(i.addr), i.src];
		case 'param':
			return [i.arg];
		case 'return':
			return i.value ? [i.value] : [];
		case 'branch':
			return i.test ? [i.test.left, i.test.right] : [];
		case 'spill':
			return [variable(i.src)];
		default:
			return [];
	}
}

/** The temporaries an instruction reads, each once, in the order written. */
export function usesOf(i: TacInstr): string[] {
	const out: string[] = [];
	for (const o of operandsOf(i)) if (o.kind === 'var' && !out.includes(o.name)) out.push(o.name);
	return out;
}

/** Every temporary of the instructions, in order of first appearance (a use before a definition on the same line). */
export function variablesOf(instrs: readonly TacInstr[]): string[] {
	const out: string[] = [];
	const add = (name: string | null) => {
		if (name !== null && !out.includes(name)) out.push(name);
	};
	for (const i of instrs) {
		for (const u of usesOf(i)) add(u);
		add(defOf(i));
	}
	return out;
}

const NAME_PARTS = /^(.*?)(\d*)(['’]*)$/;

/**
 * Order of names in a printed set: by their letters, then by their number, so
 * `t2` comes before `t10`; `{ a, c, f }` (Register Allocation, slide 13).
 */
export function compareVariables(a: string, b: string): number {
	const [, stemA, numA, primeA] = NAME_PARTS.exec(a)!;
	const [, stemB, numB, primeB] = NAME_PARTS.exec(b)!;
	if (stemA !== stemB) return stemA < stemB ? -1 : 1;
	const nA = numA === '' ? -1 : Number(numA);
	const nB = numB === '' ? -1 : Number(numB);
	if (nA !== nB) return nA - nB;
	if (primeA.length !== primeB.length) return primeA.length - primeB.length;
	return a < b ? -1 : a > b ? 1 : 0;
}

/** The names sorted for a printed set, repeats dropped. */
export function sortVariables(names: Iterable<string>): string[] {
	return [...new Set(names)].sort(compareVariables);
}
