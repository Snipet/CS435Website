/**
 * What the page shows of a compiled expression: the tree, the parts of a
 * subexpression's code (slide 50), a sentence for each step, and the
 * comparison of the two machines on the expression.
 */
import type { ParseNode } from '$lib/theory/grammar/types';
import {
	INIT,
	codeParts,
	formatStack,
	printExpr,
	stateAt,
	type AccInstr,
	type CodePart,
	type Compiled,
	type Expr,
	type InstrOf,
	type MachineId,
	type MachineRun,
	type MachineState,
	type StackInstr,
	type X86Instr
} from '$lib/theory/stack-machine';

export const MACHINE_LABEL: Record<MachineId, string> = {
	stack: 'Stack machine',
	accumulator: 'Accumulator',
	x86: 'x86-64'
};

/** Values longer than this many characters are shortened in tables and sentences. */
export const MAX_VALUE_CHARS = 24;

/** An integer as written in the tables; a very long one as its ends and its length. */
export function formatValue(v: bigint): string {
	const s = String(v);
	if (s.length <= MAX_VALUE_CHARS) return s;
	const sign = s.startsWith('-') ? '-' : '';
	const digits = s.slice(sign.length);
	return `${sign}${digits.slice(0, 8)}…${digits.slice(-8)} (${digits.length} digits)`;
}

/** A stack as slide 52 writes it, long values shortened. */
export const stackCell = (stack: readonly bigint[]): string => formatStack(stack, formatValue);

/** `%rsp` with `depth` values pushed, from S, its value before the code: `S`, `S - 16`. */
export const rspText = (depth: number): string => (depth === 0 ? 'S' : `S - ${8 * depth}`);

/** The expression tree as a parse tree for the tree layout, and each node's id by path. */
export function exprTree(expr: Expr): { tree: ParseNode; ids: Map<string, number> } {
	const ids = new Map<string, number>();
	const visit = (e: Expr, path: number[]): ParseNode => {
		ids.set(path.join('.'), e.id);
		if (e.kind === 'int') return { symbol: String(e.value), terminal: true, children: [] };
		return {
			symbol: e.op,
			terminal: false,
			children: [visit(e.left, [...path, 0]), visit(e.right, [...path, 1])]
		};
	};
	return { tree: visit(expr, []), ids };
}

/** How a node of the tree is marked while `focus` is selected. */
export type TreeMark = 'focus' | 'e1' | 'e2' | 'outside';

/** The marks of every node, by id: the focus, its operands' subtrees, and the rest. */
export function treeMarks(compiled: Compiled, focus: number): TreeMark[] {
	const marks: TreeMark[] = compiled.nodes.map(() => 'outside');
	const node = compiled.nodes[focus];
	if (!node) return marks;
	const mark = (e: Expr, m: TreeMark) => {
		marks[e.id] = m;
		if (e.kind === 'binary') {
			mark(e.left, m);
			mark(e.right, m);
		}
	};
	if (node.kind === 'binary') {
		mark(node.left, 'e1');
		mark(node.right, 'e2');
	}
	marks[focus] = 'focus';
	return marks;
}

/** The part of the focused subexpression's code a line is in. */
export interface RowPart {
	kind: CodePart['kind'];
	/** The first and last line of the part. */
	first: boolean;
	last: boolean;
}

/** For each line of the code: its part of the focused subexpression's code, or null. */
export function rowParts(run: MachineRun, compiled: Compiled, focus: number): (RowPart | null)[] {
	const out: (RowPart | null)[] = run.code.lines.map(() => null);
	for (const part of codeParts(run.code, compiled.expr, focus)) {
		for (let i = part.start; i < part.end; i++)
			out[i] = { kind: part.kind, first: i === part.start, last: i === part.end - 1 };
	}
	return out;
}

export const PART_NAME = { e1: 'e₁', e2: 'e₂' } as const;

/** One part of a subexpression's code, as the scheme of slide 50 lists it. */
export interface SchemeLine {
	kind: CodePart['kind'];
	/** `e₁ = 7`, or the instructions of the subexpression's own part. */
	label: string;
	/** What the part does, in the words of slide 50 where it has them. */
	text: string;
	start: number;
	end: number;
	/** The operand's node for e₁ and e₂. */
	node: number;
}

const OWN_TEXT: Record<MachineId, Record<'push' | 'apply' | 'value', string>> = {
	stack: {
		value: 'place the integer on top of the stack',
		push: '',
		apply: 'pop two elements, apply op and put the result back on the stack'
	},
	accumulator: {
		value: 'put the integer in the accumulator',
		push: 'push the accumulator onto the stack',
		apply: 'apply op, popping the saved value from the stack'
	},
	x86: {
		value: 'put the integer in %rax',
		push: 'push %rax onto the stack',
		apply: 'apply op, popping the saved value from the stack'
	}
};

/** The parts of a subexpression's code, each with what it does. */
export function schemeLines(run: MachineRun, compiled: Compiled, id: number): SchemeLine[] {
	const machine = run.code.machine;
	return codeParts(run.code, compiled.expr, id).map((part) => {
		if (part.kind !== 'own') {
			const text =
				part.kind === 'e1'
					? machine === 'stack'
						? 'evaluate e₁, leaving its value on top of the stack'
						: 'evaluate e₁'
					: machine === 'stack'
						? 'evaluate e₂, leaving its value on top of the stack'
						: 'evaluate e₂ (leaving its result in the accumulator)';
			return {
				kind: part.kind,
				label: `${PART_NAME[part.kind]} = ${printExpr(compiled.nodes[part.node])}`,
				text,
				start: part.start,
				end: part.end,
				node: part.node
			};
		}
		const lines = run.code.lines.slice(part.start, part.end);
		const role = lines[0].role === 'pop' ? 'apply' : lines[0].role;
		const unique = [...new Set(lines.map((l) => l.text))];
		return {
			kind: 'own',
			label: unique.join('; '),
			text: OWN_TEXT[machine][role],
			start: part.start,
			end: part.end,
			node: part.node
		};
	});
}

/** Line numbers as the table shows them (from 1): `row 3`, `rows 3–7`. */
export function rowsText(start: number, end: number): string {
	return end - start <= 1 ? `row ${start + 1}` : `rows ${start + 1}–${end}`;
}

const v = formatValue;

/** The sentence for the machine after `executed` instructions. */
export function describeStep(run: MachineRun, compiled: Compiled, executed: number): string {
	const { code, trace } = run;
	const machine = code.machine;
	if (executed <= 0) {
		if (machine === 'stack') return `Start: nothing is pushed yet; the stack is ${INIT}.`;
		if (machine === 'accumulator') {
			return `Start: the accumulator holds no value yet; the stack is ${INIT}.`;
		}
		return `Start: %rax holds no value yet and %rsp is S; the stack is ${INIT}.`;
	}
	const index = Math.min(executed, trace.rows.length) - 1;
	const row = trace.rows[index];
	if (!row) return trace.fault ? trace.fault.message : '';
	const line = code.lines[row.line];
	const before = stateAt(trace, row.line);
	const text = what(machine, line.instr, line.text, before, row);
	const ended = endOf(run, compiled, row.line, row);
	return ended ? `${text} ${ended}` : text;
}

function what(
	machine: MachineId,
	instr: InstrOf[MachineId],
	text: string,
	before: MachineState,
	after: MachineState
): string {
	const [top, under] = before.stack;
	if (machine === 'stack') {
		const i = instr as StackInstr;
		if (i.kind === 'push') return `${text} places ${v(i.value)} on top of the stack.`;
		const result = v(after.stack[0]);
		if (i.op === '+') {
			return `add pops ${v(top)} and ${v(under)}, adds them and puts the result, ${result}, back on the stack.`;
		}
		return `${text} pops ${v(top)} and ${v(under)} and puts ${v(under)} ${i.op} ${v(top)} = ${result} back on the stack.`;
	}
	if (machine === 'accumulator') {
		const i = instr as AccInstr;
		switch (i.kind) {
			case 'load':
				return `${text}: the accumulator is ${v(i.value)}.`;
			case 'push':
				return `push acc: the accumulator, ${v(before.acc!)}, is pushed onto the stack.`;
			case 'apply': {
				const [a, b] = i.op === '-' ? [top, before.acc!] : [before.acc!, top];
				return `${text}: ${v(a)} ${i.op} ${v(b)} = ${v(after.acc!)} in the accumulator; the stack is unchanged.`;
			}
			case 'pop':
				return `pop: ${v(top)} is popped; the stack is ${stackCell(after.stack)}.`;
		}
	}
	const i = instr as X86Instr;
	switch (i.kind) {
		case 'mov':
			return `${text}: %rax is ${v(after.acc!)}.`;
		case 'push':
			return `${text}: %rsp goes down 8 bytes, to ${rspText(after.stack.length)}, and %rax, ${v(before.acc!)}, is stored at (%rsp).`;
		case 'add':
			return `${text}: %rax + (%rsp) = ${v(before.acc!)} + ${v(top)} = ${v(after.acc!)}.`;
		case 'imul':
			return `${text}: %rax * (%rsp) = ${v(before.acc!)} * ${v(top)} = ${v(after.acc!)}.`;
		case 'neg':
			return `${text}: %rax is ${v(after.acc!)}; with the addq after it, %rax becomes tos - acc.`;
		case 'pop':
			return `${text}: %rsp goes up 8 bytes, to ${rspText(after.stack.length)}, and ${v(top)} is no longer on the stack.`;
	}
}

/** The sentence for the end of an operation's code at `line`, or null. */
function endOf(
	run: MachineRun,
	compiled: Compiled,
	line: number,
	after: MachineState
): string | null {
	const id = run.code.ranges.findIndex((r) => r.end === line + 1 && r.end - r.start > 1);
	if (id < 0) return null;
	const check = run.checks[id];
	const name = printExpr(compiled.nodes[id]);
	const value = v(check.value);
	if (run.code.machine === 'stack') {
		const holds = check.result && check.preserved;
		return holds
			? `That ends the code of ${name}: its value, ${value}, is on top of the stack, over the stack as it was before.`
			: `That ends the code of ${name}, and the stack is not its value over the stack as it was before.`;
	}
	const register = run.code.machine === 'x86' ? '%rax' : 'the accumulator';
	const result = check.result
		? `${register} holds its value, ${value}`
		: `${register} does not hold its value, ${value}`;
	const stack = check.preserved
		? `the stack is ${stackCell(after.stack)}, as before it`
		: `the stack is not as before it`;
	return `That ends the code of ${name}: ${result}, and ${stack}.`;
}

/** The subexpressions whose invariants hold, out of all of them. */
export function invariantCount(run: MachineRun): { hold: number; total: number } {
	return {
		hold: run.checks.filter((c) => c.result && c.preserved).length,
		total: run.checks.length
	};
}

export interface ComparisonRow {
	label: string;
	stack: string;
	accumulator: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The two machines on the expression, measured on their runs. */
export function comparisonRows(compiled: Compiled): ComparisonRow[] {
	const s = compiled.runs.stack.trace.totals;
	const a = compiled.runs.accumulator.trace.totals;
	const memory = (t: typeof s) =>
		`${t.reads + t.writes} (${plural(t.reads, 'read')}, ${plural(t.writes, 'write')})`;
	return [
		{ label: 'Instructions', stack: String(s.instructions), accumulator: String(a.instructions) },
		{ label: 'Memory operations', stack: memory(s), accumulator: memory(a) },
		{
			label: 'Pushes, pops',
			stack: `${s.pushes}, ${s.pops}`,
			accumulator: `${a.pushes}, ${a.pops}`
		},
		{
			label: `Most values above ${INIT}`,
			stack: String(s.maxDepth),
			accumulator: String(a.maxDepth)
		}
	];
}
