import { describe, expect, it } from 'vitest';
import { matches } from '$lib/components/exam/match';
import type { FillQuestion, SelectQuestion } from '$lib/components/exam/types';
import {
	generate,
	parseSource,
	placeText,
	ruleCard,
	type IgenCall,
	type IgenOptions,
	type IgenResult
} from '$lib/theory/igen';
import {
	compileExpression,
	evaluate,
	formatStack,
	parseExpression,
	type Compiled
} from '$lib/theory/stack-machine';
import { evaluate as applyOperator } from '$lib/theory/tac/local';
import { parseTac, printInstr } from '$lib/theory/tac/parse';
import { defOf, type BinaryOp, type TacInstr, type TacOperand } from '$lib/theory/tac/types';
import { fileProblems, kindCounts } from './check';
import { questions } from './codegen';

describe('practice exam bank: codegen', () => {
	it('has no question with a problem', () => {
		expect(fileProblems(questions, 'codegen')).toEqual([]);
	});

	it('is mostly select-all and fill-in questions, with few multiple choice', () => {
		const counts = kindCounts(questions);
		expect(counts.select).toBeGreaterThanOrEqual(counts.choice * 3);
		expect(counts.select + counts.fill).toBeGreaterThanOrEqual(questions.length * 0.65);
		expect(counts.open).toBeGreaterThanOrEqual(2);
	});
});

function fill(id: string): FillQuestion {
	const q = questions.find((x) => x.id === id);
	if (q?.kind !== 'fill') throw new Error(`no fill-in question ${id}`);
	return q;
}

function select(id: string): SelectQuestion {
	const q = questions.find((x) => x.id === id);
	if (q?.kind !== 'select') throw new Error(`no select-all question ${id}`);
	return q;
}

/** The key of a select-all question: whether each option is correct, in the order of the file. */
const keyOf = (q: SelectQuestion) => q.options.map((o) => o.correct);

/** What the blanks of a fill-in question say about the answers, in order. */
const accepted = (q: FillQuestion, answers: readonly (string | number | bigint)[]) =>
	q.blanks.map((b, i) => matches(b, String(answers[i])));

/** The lines of a question's code without their numbers and indentation. */
function listing(code: string | undefined): string[] {
	return (code ?? '')
		.split('\n')
		.map((line) => line.replace(/^\s*\d+\s+/, '').trim())
		.filter((line) => line !== '');
}

/** The two columns of a listing whose first line holds their titles. */
function columns(code: string | undefined): [string[], string[]] {
	const [titles, ...lines] = (code ?? '').split('\n');
	const gap = /\S\s{2,}(?=\S)/.exec(titles);
	if (!gap) throw new Error('the listing has no second column');
	const second = gap.index + gap[0].length;
	const column = (from: number, to?: number) =>
		lines.map((line) => line.slice(from, to).trim()).filter((line) => line !== '');
	return [column(0, second), column(second)];
}

function compiled(text: string): Compiled {
	const { expr } = parseExpression(text);
	if (!expr) throw new Error(`not an expression: ${text}`);
	return compileExpression(expr);
}

const codeOf = (run: Compiled['runs'][keyof Compiled['runs']]) =>
	run.code.lines.map((line) => line.text);
const numbers = (stack: readonly bigint[]) => stack.map(Number);

function emitted(source: string, options: Partial<IgenOptions> = {}): IgenResult {
	const { program } = parseSource(source);
	if (!program) throw new Error(`not a program: ${source}`);
	return generate(program, options);
}

const textOf = (result: IgenResult) => result.instrs.map(printInstr);

/** The call that translates a node of the program. */
function callFor(result: IgenResult, node: { id: number }): IgenCall {
	const call = result.callOf[node.id];
	if (call === null || call === undefined) throw new Error(`node ${node.id} has no call`);
	return result.calls[call];
}

/** One run of three-address code: the values at the end, and what each instruction did. */
interface TacRun {
	values: Map<string, number>;
	/** How often each instruction was executed, and how often it jumped. */
	executed: number[];
	jumped: number[];
	/** The addresses read by `t := *a` and written by `*a := t`, in order. */
	loads: number[];
	stores: number[];
	memory: Map<number, number>;
}

/**
 * Runs the code the generator emits, by the meaning of each instruction (the
 * engines translate, they do not run three-address code). Variables hold what
 * `variables` gives them, and memory cells what `cells` gives them (else 0).
 */
function runTac(
	instrs: readonly TacInstr[],
	variables: Record<string, number>,
	cells: Record<number, number> = {}
): TacRun {
	const values = new Map(Object.entries(variables));
	const memory = new Map(Object.entries(cells).map(([a, v]) => [Number(a), v]));
	const executed = instrs.map(() => 0);
	const jumped = instrs.map(() => 0);
	const loads: number[] = [];
	const stores: number[] = [];
	const read = (o: TacOperand): number => {
		if (o.kind === 'const') return o.value;
		const value = values.get(o.name);
		if (value === undefined) throw new Error(`${o.name} is read before it is written`);
		return value;
	};
	const apply = (op: BinaryOp, left: number, right: number): number => {
		const value = applyOperator(op, left, right);
		if (value === null) throw new Error(`${left} ${op} ${right} has no value`);
		return value;
	};
	const at = (label: string): number => {
		const index = instrs.findIndex((i) => i.kind === 'label' && i.name === label);
		if (index < 0) throw new Error(`no label ${label}`);
		return index;
	};
	let pc = 0;
	for (let steps = 0; pc < instrs.length; steps++) {
		if (steps > 10_000) throw new Error('the code does not end');
		const i = instrs[pc];
		executed[pc]++;
		let next = pc + 1;
		switch (i.kind) {
			case 'copy':
				values.set(i.dst, read(i.src));
				break;
			case 'unary':
				if (i.op !== '-') throw new Error(`not run here: ${printInstr(i)}`);
				values.set(i.dst, -read(i.arg));
				break;
			case 'binary':
				values.set(i.dst, apply(i.op, read(i.left), read(i.right)));
				break;
			case 'load': {
				const address = read({ kind: 'var', name: i.addr });
				loads.push(address);
				values.set(i.dst, memory.get(address) ?? 0);
				break;
			}
			case 'store': {
				const address = read({ kind: 'var', name: i.addr });
				stores.push(address);
				memory.set(address, read(i.src));
				break;
			}
			case 'branch':
				if (!i.test) throw new Error(`not run here: ${printInstr(i)}`);
				if (apply(i.test.relop, read(i.test.left), read(i.test.right)) !== 0) {
					jumped[pc]++;
					next = at(i.target);
				}
				break;
			case 'goto':
				jumped[pc]++;
				next = at(i.target);
				break;
			case 'label':
				break;
			default:
				throw new Error(`not run here: ${printInstr(i)}`);
		}
		pc = next;
	}
	return { values, executed, jumped, loads, stores, memory };
}

const sum = (counts: readonly number[]) => counts.reduce((a, b) => a + b, 0);

/** How often the instructions of one kind were executed on a run. */
const executions = (instrs: readonly TacInstr[], run: TacRun, kind: TacInstr['kind']) =>
	sum(run.executed.filter((_, k) => instrs[k].kind === kind));

describe('codegen: keys the engines compute', () => {
	// Not checked here: `codegen-accumulator-nary-scheme` evaluates op(e₁, e₂, e₃, e₄), and
	// the stack-machine engine compiles binary operators only. Its key is slide 50 with n = 4.

	it('codegen-stack-two-programs: the two runs on the stack machine', () => {
		const q = select('codegen-stack-two-programs');
		const [p, r] = columns(q.code);
		const P = compiled('3 + (7 + 5)').runs.stack;
		const Q = compiled('7 + 5 + 3').runs.stack;
		expect(p).toEqual(codeOf(P));
		expect(r).toEqual(codeOf(Q));
		const firstAdd = p.indexOf('add');
		const lastAdd = (code: string[]) => code.lastIndexOf('add');
		// What an add finds on the stack: the row of the instruction before it.
		const before = (run: typeof P, line: number) => numbers(run.trace.rows[line - 1].stack);
		expect(keyOf(q)).toEqual([
			formatStack(P.trace.rows[firstAdd].stack) === '12, 3, <init>',
			before(P, firstAdd)
				.slice(0, 2)
				.sort((a, b) => a - b)
				.join() === '3,7',
			formatStack(Q.trace.rows[3].stack) === '12, 3, <init>',
			formatStack(P.trace.rows.at(-1)!.stack) !== formatStack(Q.trace.rows.at(-1)!.stack),
			P.trace.totals.maxDepth === Q.trace.totals.maxDepth,
			[before(P, lastAdd(p)), before(Q, lastAdd(r))].every((s) => s[0] === 12 && s[1] === 3)
		]);
		expect([P.trace.totals.maxDepth, Q.trace.totals.maxDepth]).toEqual([3, 2]);
	});

	it('codegen-accumulator-trace-fresh: the run of (2 + 9) + (4 + (1 + 6))', () => {
		const q = fill('codegen-accumulator-trace-fresh');
		const run = compiled('(2 + 9) + (4 + (1 + 6))').runs.accumulator;
		expect(listing(q.code)).toEqual(codeOf(run));
		// Row k - 1 is the machine after instruction k.
		const after = (k: number) => run.trace.rows[k - 1];
		expect(
			accepted(q, [
				after(12).acc!,
				formatStack(after(12).stack),
				after(14).acc!,
				formatStack(after(14).stack),
				after(17).acc!,
				run.trace.totals.maxDepth
			])
		).toEqual([true, true, true, true, true, true]);
		// The stack one instruction later is a different answer.
		expect(matches(q.blanks[1], formatStack(after(13).stack))).toBe(false);
		expect(matches(q.blanks[3], formatStack(after(15).stack))).toBe(false);
	});

	it('codegen-slide-table-run: the table of 3 + (7 + 5)', () => {
		const q = select('codegen-slide-table-run');
		const { runs, nodes } = compiled('3 + (7 + 5)');
		const run = runs.accumulator;
		const code = codeOf(run);
		expect(listing(q.code)).toEqual(code);
		const rows = run.trace.rows;
		const adds = code.flatMap((text, k) => (text === 'acc ← acc + tos' ? [k] : []));
		const pushes = code.flatMap((text, k) => (text === 'push acc' ? [k] : []));
		const pops = code.flatMap((text, k) => (text === 'pop' ? [k] : []));
		const inner = run.checks.find(
			(c) => c.node === nodes.findIndex((n) => n.id > 0 && n.kind === 'binary')
		)!;
		const outerFirstOperand = 3;
		expect(keyOf(q)).toEqual([
			rows[adds[0] - 1].acc === 5n && rows[adds[0] - 1].stack[0] === 7n,
			formatStack(rows[adds[0]].stack) === '3, <init>',
			formatStack(inner.before.stack) === '3, <init>' &&
				formatStack(inner.after!.stack) === '3, <init>',
			rows[adds[1] - 1].stack[0] === inner.value,
			Number(rows[pushes[1]].stack[0]) === outerFirstOperand,
			run.trace.totals.maxDepth <= 2,
			pops.every((k) => rows[k].acc === rows[k - 1].stack[0]),
			rows.at(-1)!.acc === 15n && formatStack(rows.at(-1)!.stack) === '<init>'
		]);
		// The explanation's table.
		expect(rows.map((r) => Number(r.acc))).toEqual([3, 3, 7, 7, 5, 12, 12, 15, 15]);
		expect(rows.map((r) => formatStack(r.stack))).toEqual([
			'<init>',
			'3, <init>',
			'3, <init>',
			'7, 3, <init>',
			'7, 3, <init>',
			'7, 3, <init>',
			'3, <init>',
			'3, <init>',
			'<init>'
		]);
	});

	it('codegen-subtraction-operand-order: 9 - (5 - 2) with acc ← tos - acc', () => {
		const q = fill('codegen-subtraction-operand-order');
		const run = compiled('9 - (5 - 2)').runs.accumulator;
		const code = codeOf(run);
		const second = code.lastIndexOf('acc ← tos - acc');
		expect(code.filter((text) => text === 'acc ← tos - acc')).toHaveLength(2);
		const before = run.trace.rows[second - 1];
		// The engine has no `acc ← acc - tos`. With it every e₁ - e₂ computes e₂ - e₁, which is
		// the value of the expression with the operands of each subtraction exchanged.
		const exchanged = parseExpression('(2 - 5) - 9').expr!;
		expect(
			accepted(q, [before.acc!, before.stack[0], run.trace.rows.at(-1)!.acc!, evaluate(exchanged)])
		).toEqual([true, true, true, true]);
	});

	it('codegen-x86-accumulator-run: 6 + (10 + 4) in x86-64', () => {
		const q = select('codegen-x86-accumulator-run');
		const { nodes, runs } = compiled('6 + (10 + 4)');
		const run = runs.x86;
		const code = codeOf(run);
		expect(listing(q.code).map((line) => line.replace(/\s+/g, ' '))).toEqual(code);
		const rows = run.trace.rows;
		// Row k - 1 is the machine after instruction k; %rsp is S - 8 × (values on the stack).
		const after = (k: number) => rows[k - 1];
		const rsp = (k: number) => -8 * after(k).stack.length;
		const registers = new Set(code.flatMap((text) => text.match(/%\w+/g) ?? []));
		// Each +: its first operand is pushed right before the code of the second, and stays there.
		const savedMeanwhile = nodes.every((node) => {
			if (node.kind !== 'binary') return true;
			const { start, end } = run.code.ranges[node.right.id];
			const saved = rows[start - 1].stack;
			return (
				saved[0] === run.checks[node.left.id].value &&
				rows
					.slice(start, end)
					.every((row) => row.stack.slice(-saved.length).join() === saved.join())
			);
		});
		expect(keyOf(q)).toEqual([
			after(6).acc === 14n,
			rsp(6) === -8,
			after(7).stack[0] === 6n && after(8).reads === 1,
			after(9).acc === 20n && rsp(9) === 0,
			after(7).reads > 0,
			-8 * run.trace.totals.maxDepth === -24,
			[...registers].sort().join() === '%rax,%rsp' && savedMeanwhile
		]);
		expect([rsp(6), -8 * run.trace.totals.maxDepth]).toEqual([-16, -16]);
	});

	it('codegen-tac-instruction-forms: the lines the three-address code parser reads', () => {
		// The parser reads the grammar of slide 10 and a few forms of other decks
		// (`t := call f, n`, `load`, `store`); none of the options is one of those.
		const q = select('codegen-tac-instruction-forms');
		const isInstruction = (text: string) => {
			const line = text.replace(/`/g, '');
			const { program, diagnostics } = parseTac(`${line}\nL1:\nL2:`);
			const errors = diagnostics.filter((d) => d.severity === 'error');
			return errors.length === 0 && program?.instrs.length === 3;
		};
		expect(q.options.map((o) => isInstruction(o.text))).toEqual(keyOf(q));
	});

	it('codegen-igen-binary-fresh: x - (y + z) * w by the rules of slide 12', () => {
		const q = fill('codegen-igen-binary-fresh');
		const code = textOf(emitted('x - (y + z) * w'));
		const operators = code.flatMap((line) => / ([-+*]) /.exec(line)?.[1] ?? []);
		expect(accepted(q, [code.length, code[0], operators.join(', '), code.at(-1)!])).toEqual([
			true,
			true,
			true,
			true
		]);
		expect(matches(q.blanks[2], '-, *, +')).toBe(false);
	});

	it('codegen-igen-unary-pattern: -(x + y)', () => {
		// The slides give no rule for unary minus; the engine's is the one the prompt states.
		const q = fill('codegen-igen-unary-pattern');
		const rule = ruleCard('unary', null).lines;
		expect(rule.slice(0, 2)).toEqual(['t1 = new_temp()', 'igen(e1, t1)']);
		const code = textOf(emitted('-(x + y)'));
		expect(accepted(q, [rule[2], code.length, code.at(-1)!])).toEqual([true, true, true]);
		// The rule's own names and the numbered temporaries are different answers.
		expect(matches(q.blanks[0], code.at(-1)!)).toBe(false);
		expect(matches(q.blanks[2], 't := -t1')).toBe(false);
	});

	it('codegen-array-assignment-code: a[i] := b[j]', () => {
		const q = select('codegen-array-assignment-code');
		const result = emitted('a[i] := b[j]');
		expect(listing(q.code)).toEqual(textOf(result));
		const assignment = result.program.exprs[0];
		if (assignment.kind !== 'assign' || assignment.target.kind !== 'index')
			throw new Error('not an assignment to an array element');
		const right = callFor(result, assignment.value);
		const left = callFor(result, assignment.target);
		// a at 1000, b at 2000, i = 3, j = 5; b[j] holds 77 and a[i] holds 55.
		const S = result.options.size;
		const [addressOfA, addressOfB] = [1000 + 3 * S, 2000 + 5 * S];
		const run = runTac(
			result.instrs,
			{ a: 1000, b: 2000, i: 3, j: 5 },
			{ [addressOfB]: 77, [addressOfA]: 55 }
		);
		const kinds = result.instrs.map((i) => i.kind);
		const count = (kind: TacInstr['kind']) => kinds.filter((k) => k === kind).length;
		expect(keyOf(q)).toEqual([
			right.fn === 'igen' &&
				[right.first, right.end].join() === '0,5' &&
				left.fn === 'igen_addr' &&
				[left.first, left.end].join() === '5,9',
			S === 4 && textOf(result).filter((line) => line.endsWith('* 4')).length === 2,
			run.values.get('t2') === addressOfB,
			run.values.get('t3') === addressOfA,
			kinds.slice(left.first, left.end).includes('load'),
			callFor(result, assignment.target.index).fn === 'igen_addr',
			run.values.get('t1') === 77 && run.memory.get(addressOfA) === 77,
			left.first < right.first,
			count('load') === 1 && count('store') === 1
		]);
		expect([run.loads, run.stores]).toEqual([[addressOfB], [addressOfA]]);
	});

	it('codegen-array-effective-address: the addresses at run time', () => {
		const q = fill('codegen-array-effective-address');
		const read = emitted('a[i]', { size: 8 });
		const product = read.instrs.find((i) => i.kind === 'binary' && i.op === '*')!;
		const readRun = runTac(read.instrs, { a: 2000, i: 5 });
		const write = emitted('a[i] := v', { size: 8 });
		const address = write.calls.find((c) => c.fn === 'igen_addr')!;
		const writeRun = runTac(write.instrs, { a: 2000, i: 5, v: 1 });
		const other = emitted('a[i]', { size: 4 });
		const otherRun = runTac(other.instrs, { a: 2000, i: 12 });
		expect(
			accepted(q, [
				readRun.values.get(defOf(product)!)!,
				readRun.loads[0],
				writeRun.values.get(placeText(write, address.target))!,
				otherRun.loads[0]
			])
		).toEqual([true, true, true, true]);
		expect([readRun.loads, writeRun.loads, writeRun.stores]).toEqual([[2040], [], [2040]]);
	});

	it('codegen-if-code-run: if c then x else y', () => {
		const q = select('codegen-if-code-run');
		const result = emitted('if c then x else y');
		const { instrs } = result;
		expect(listing(q.code)).toEqual(textOf(result));
		const zero = runTac(instrs, { c: 0, x: 11, y: 22 });
		const five = runTac(instrs, { c: 5, x: 11, y: 22 });
		// Line k of the listing is instrs[k - 1].
		const ran = (run: TacRun, k: number) => run.executed[k - 1] > 0;
		const writes = (run: TacRun) => sum(run.executed.filter((_, k) => defOf(instrs[k]) === 't1'));
		const labels = result.calls.find((c) => c.rule === 'if')!.labels;
		const withoutGoto = runTac(
			instrs.filter((_, k) => k !== 3),
			{ c: 0, x: 11, y: 22 }
		);
		expect(instrs[3].kind).toBe('goto');
		expect(keyOf(q)).toEqual([
			ran(zero, 3) && ran(zero, 4),
			five.jumped[1] > 0,
			writes(five) === 2,
			ran(zero, 4) && ran(five, 4),
			[zero, five].every((run) => run.jumped[1] + run.jumped[3] === 1),
			labels.find((l) => l.meta === 'L_end')!.name === 'L1',
			withoutGoto.values.get('t1') === 11
		]);
		expect([zero.values.get('t1'), five.values.get('t1')]).toEqual([22, 11]);
	});

	it('codegen-if-nested-labels: a conditional in the then-part of another', () => {
		const q = fill('codegen-if-nested-labels');
		const source = 'if x then (if y then 1 else 2) else 3';
		const result = emitted(source);
		const code = textOf(result);
		expect(q.prompt).toContain(`\`${source}\``);
		expect(listing(q.code).slice(1)).toEqual(ruleCard('if', result.program.exprs[0]).lines);
		const labels = new Set(result.instrs.flatMap((i) => (i.kind === 'label' ? [i.name] : [])));
		const inner = result.calls.filter((c) => c.rule === 'if')[1].labels;
		const name = (meta: string) => inner.find((l) => l.meta === meta)!.name;
		const jumps = (variables: Record<string, number>) =>
			sum(runTac(result.instrs, variables).jumped);
		expect(
			accepted(q, [
				labels.size,
				name('L_false'),
				code[code.indexOf(`${name('L_end')}:`) + 1],
				code.at(-1)!,
				jumps({ x: 0, y: 4 }),
				jumps({ x: 6, y: 0 })
			])
		).toEqual([true, true, true, true, true, true]);
		expect(code).toEqual([
			't2 := x',
			'if t2 == 0 goto L1',
			't3 := y',
			'if t3 == 0 goto L3',
			't1 := 1',
			'goto L4',
			'L3:',
			't1 := 2',
			'L4:',
			'goto L2',
			'L1:',
			't1 := 3',
			'L2:'
		]);
	});

	it('codegen-loop-branch-counts: a body that is executed 5 times', () => {
		const q = fill('codegen-loop-branch-counts');
		// The question's code is the two rules with e1 and e2 left open; here they are i < n and i := i + 1.
		const source = 'while i < n do i := i + 1';
		const counts = (loop: IgenOptions['loop']) => {
			const { instrs } = emitted(source, { loop });
			const run = runTac(instrs, { i: 0, n: 5 });
			expect(run.values.get('i')).toBe(5);
			return [executions(instrs, run, 'branch'), executions(instrs, run, 'goto')];
		};
		expect(accepted(q, [...counts('top-test'), ...counts('inverted')])).toEqual([
			true,
			true,
			true,
			true
		]);
	});

	it('codegen-loop-forms-both: what the two forms share', () => {
		const q = select('codegen-loop-forms-both');
		const source = 'while i < n do i := i + 1';
		const forms = (['top-test', 'inverted'] as const).map((loop) => {
			const result = emitted(source, { loop });
			const { instrs } = result;
			const loopNode = result.program.exprs[0];
			if (loopNode.kind !== 'while') throw new Error('not a loop');
			const branch = instrs.find((i) => i.kind === 'branch')!;
			if (branch.kind !== 'branch' || !branch.test) throw new Error('no conditional branch');
			const five = runTac(instrs, { i: 0, n: 5 });
			const none = runTac(instrs, { i: 0, n: 0 });
			// The body is executed once for each time its assignment to i runs.
			const bodyRuns = (run: TacRun) =>
				sum(run.executed.filter((_, k) => defOf(instrs[k]) === 'i'));
			return [
				printInstr(instrs.at(-1)!) === 't1 := 0',
				instrs[0].kind === 'label',
				branch.test.relop === '==' && printInstr(branch).includes('== 0 goto'),
				callFor(result, loopNode.cond).first < callFor(result, loopNode.body).first,
				executions(instrs, five, 'goto') === bodyRuns(five) && bodyRuns(five) === 5,
				bodyRuns(none) === 0
			];
		});
		const [top, inverted] = forms;
		expect(top.map((holds, k) => holds && inverted[k])).toEqual(keyOf(q));
	});

	it('codegen-call-translation: g(a, b + 1, d)', () => {
		const q = select('codegen-call-translation');
		const source = 'g(a, b + 1, d)';
		expect(q.prompt).toContain(`\`${source}\``);
		const result = emitted(source);
		const code = textOf(result);
		const call = result.program.exprs[0];
		if (call.kind !== 'call') throw new Error('not a call');
		const args = call.args.map((arg) => callFor(result, arg));
		const params = code.flatMap((line, k) => (line.startsWith('param ') ? [k] : []));
		expect(keyOf(q)).toEqual([
			Math.max(...args.map((arg) => arg.end)) <= params[0],
			params.join() === [params[0], params[0] + 1, params[0] + 2].join() &&
				params.map((k) => code[k]).join() ===
					args.map((arg) => `param ${placeText(result, arg.target)}`).join(),
			code.at(-1) === 't1 := call g, 3',
			code.length === 9,
			params.length === 3 && params.every((k) => /^param t\d+$/.test(code[k]))
		]);
	});
});
