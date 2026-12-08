/**
 * Code for an expression on three machines, each instruction tagged with the
 * subexpression it belongs to:
 *
 * - the stack machine of Run-time Environments, slides 42–47: `push i`, and
 *   `add` ("pop two elements, add them and put result back on the stack",
 *   slide 44); `sub` and `mul` do the same with `-` and `*`, the element under
 *   the top being the left operand;
 * - the stack machine with an accumulator, slides 48–53: `acc ← i`,
 *   `push acc`, `acc ← acc + tos`, `pop`, by the scheme of slide 50 (evaluate
 *   e₁, push the accumulator, evaluate e₂, apply op, pop the saved value). The
 *   saved value tos is e₁, so `-` is `acc ← tos - acc`; `*` is
 *   `acc ← acc * tos`, as `+` is;
 * - that accumulator code written in x86-64 assembly (AT&T syntax): `%rax` is
 *   the accumulator and the machine stack the stack. `acc ← i` is
 *   `movq $i, %rax` (`movabsq` for an integer outside 32 bits), `push acc` is
 *   `pushq %rax`, `acc ← acc + tos` is `addq (%rsp), %rax`, `acc ← acc * tos`
 *   is `imulq (%rsp), %rax`, `acc ← tos - acc` is `negq %rax` then
 *   `addq (%rsp), %rax`, and `pop` is `addq $8, %rsp`.
 */
import { nodesOf, type BinaryOp, type Expr } from './expr';

export type MachineId = 'stack' | 'accumulator' | 'x86';

export type StackInstr = { kind: 'push'; value: bigint } | { kind: 'op'; op: BinaryOp };

export type AccInstr =
	| { kind: 'load'; value: bigint }
	| { kind: 'push' }
	| { kind: 'apply'; op: BinaryOp }
	| { kind: 'pop' };

export type X86Instr =
	| { kind: 'mov'; value: bigint }
	| { kind: 'push' }
	| { kind: 'add' }
	| { kind: 'imul' }
	| { kind: 'neg' }
	| { kind: 'pop' };

export interface InstrOf {
	stack: StackInstr;
	accumulator: AccInstr;
	x86: X86Instr;
}

/**
 * What an instruction does for its own subexpression (slide 50): `value` is
 * the code of an integer; `push` saves e₁'s value; `apply` applies op; `pop`
 * pops the saved value.
 */
export type Role = 'value' | 'push' | 'apply' | 'pop';

export interface CodeLine<I> {
	instr: I;
	/** The instruction as written: `push 7`, `acc ← acc + tos`, `addq (%rsp), %rax`. */
	text: string;
	/** The subexpression (node id) whose own instruction this is. */
	node: number;
	role: Role;
	/** x86-64: the accumulator instruction (line index) this one is part of. */
	source?: number;
}

export interface Code<M extends MachineId = MachineId> {
	machine: M;
	lines: CodeLine<InstrOf[M]>[];
	/** The code of each subexpression, by node id: lines `[start, end)`. */
	ranges: { start: number; end: number }[];
}

/** The stack machine's name for an operator (slide 44 names `add`). */
export const STACK_OP: Record<BinaryOp, string> = { '+': 'add', '-': 'sub', '*': 'mul' };

/** `acc ← acc op tos`, with the operands of `-` in the order e₁ - e₂ (tos is e₁). */
export const ACC_APPLY: Record<BinaryOp, string> = {
	'+': 'acc ← acc + tos',
	'-': 'acc ← tos - acc',
	'*': 'acc ← acc * tos'
};

/** The text of a stack machine instruction. */
export function stackText(i: StackInstr): string {
	return i.kind === 'push' ? `push ${i.value}` : STACK_OP[i.op];
}

/** The text of an accumulator instruction, as slides 51–52 write it. */
export function accText(i: AccInstr): string {
	switch (i.kind) {
		case 'load':
			return `acc ← ${i.value}`;
		case 'push':
			return 'push acc';
		case 'apply':
			return ACC_APPLY[i.op];
		case 'pop':
			return 'pop';
	}
}

const IMM32_MIN = -(2n ** 31n);
const IMM32_MAX = 2n ** 31n - 1n;

/** The text of an x86-64 instruction in AT&T syntax. */
export function x86Text(i: X86Instr): string {
	switch (i.kind) {
		case 'mov':
			return i.value >= IMM32_MIN && i.value <= IMM32_MAX
				? `movq $${i.value}, %rax`
				: `movabsq $${i.value}, %rax`;
		case 'push':
			return 'pushq %rax';
		case 'add':
			return 'addq (%rsp), %rax';
		case 'imul':
			return 'imulq (%rsp), %rax';
		case 'neg':
			return 'negq %rax';
		case 'pop':
			return 'addq $8, %rsp';
	}
}

/** Code for the stack machine: e₁'s code, e₂'s code, then the operator. */
export function stackCode(expr: Expr): Code<'stack'> {
	const lines: CodeLine<StackInstr>[] = [];
	const ranges: Code['ranges'] = [];
	const emit = (instr: StackInstr, node: number, role: Role) =>
		lines.push({ instr, text: stackText(instr), node, role });
	const gen = (e: Expr) => {
		const start = lines.length;
		if (e.kind === 'int') {
			emit({ kind: 'push', value: e.value }, e.id, 'value');
		} else {
			gen(e.left);
			gen(e.right);
			emit({ kind: 'op', op: e.op }, e.id, 'apply');
		}
		ranges[e.id] = { start, end: lines.length };
	};
	gen(expr);
	return { machine: 'stack', lines, ranges };
}

/**
 * Code for the stack machine with an accumulator (slide 50): for op(e₁, e₂),
 * e₁'s code, `push acc`, e₂'s code, `acc ← acc op tos`, `pop`.
 */
export function accumulatorCode(expr: Expr): Code<'accumulator'> {
	const lines: CodeLine<AccInstr>[] = [];
	const ranges: Code['ranges'] = [];
	const emit = (instr: AccInstr, node: number, role: Role) =>
		lines.push({ instr, text: accText(instr), node, role });
	const gen = (e: Expr) => {
		const start = lines.length;
		if (e.kind === 'int') {
			emit({ kind: 'load', value: e.value }, e.id, 'value');
		} else {
			gen(e.left);
			emit({ kind: 'push' }, e.id, 'push');
			gen(e.right);
			emit({ kind: 'apply', op: e.op }, e.id, 'apply');
			emit({ kind: 'pop' }, e.id, 'pop');
		}
		ranges[e.id] = { start, end: lines.length };
	};
	gen(expr);
	return { machine: 'accumulator', lines, ranges };
}

/** The x86-64 instructions of one accumulator instruction. */
export function x86Of(i: AccInstr): X86Instr[] {
	switch (i.kind) {
		case 'load':
			return [{ kind: 'mov', value: i.value }];
		case 'push':
			return [{ kind: 'push' }];
		case 'apply':
			if (i.op === '+') return [{ kind: 'add' }];
			if (i.op === '*') return [{ kind: 'imul' }];
			return [{ kind: 'neg' }, { kind: 'add' }];
		case 'pop':
			return [{ kind: 'pop' }];
	}
}

/** The accumulator code written in x86-64 (AT&T syntax), line by line. */
export function x86Code(acc: Code<'accumulator'>): Code<'x86'> {
	const lines: CodeLine<X86Instr>[] = [];
	/** `first[k]`: the first x86 line of accumulator line k (and the end, at k = length). */
	const first: number[] = [];
	acc.lines.forEach((line, k) => {
		first.push(lines.length);
		for (const instr of x86Of(line.instr))
			lines.push({ instr, text: x86Text(instr), node: line.node, role: line.role, source: k });
	});
	first.push(lines.length);
	const ranges = acc.ranges.map((r) => ({ start: first[r.start], end: first[r.end] }));
	return { machine: 'x86', lines, ranges };
}

/** The code of an expression on each machine. */
export function generateAll(expr: Expr): { [M in MachineId]: Code<M> } {
	const accumulator = accumulatorCode(expr);
	return { stack: stackCode(expr), accumulator, x86: x86Code(accumulator) };
}

/** A part of a subexpression's code: its operands' code, or its own instructions. */
export interface CodePart {
	kind: 'e1' | 'e2' | 'own';
	/** Lines `[start, end)`. */
	start: number;
	end: number;
	/** The operand's node for `e1` and `e2`; the subexpression itself for `own`. */
	node: number;
}

/**
 * The parts of a subexpression's code in order, as slide 50 lists them:
 * e₁'s code, the push, e₂'s code, and op with its pop (the stack machine has
 * no push or pop of its own). An integer's code is one part of its own.
 */
export function codeParts(code: Code, expr: Expr, id: number): CodePart[] {
	const node = nodesOf(expr)[id];
	if (!node) return [];
	const { start, end } = code.ranges[id];
	if (node.kind === 'int') return [{ kind: 'own', start, end, node: id }];
	const r1 = code.ranges[node.left.id];
	const r2 = code.ranges[node.right.id];
	const parts: CodePart[] = [];
	for (let i = start; i < end; i++) {
		const kind = i >= r1.start && i < r1.end ? 'e1' : i >= r2.start && i < r2.end ? 'e2' : 'own';
		const last = parts[parts.length - 1];
		if (last && last.kind === kind) last.end = i + 1;
		else {
			const of = kind === 'e1' ? node.left.id : kind === 'e2' ? node.right.id : id;
			parts.push({ kind, start: i, end: i + 1, node: of });
		}
	}
	return parts;
}
