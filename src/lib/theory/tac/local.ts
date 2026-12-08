/**
 * Local optimizations (Local Optimizations, slides 10–32): passes that each
 * work on one basic block at a time.
 *
 * - `algebraic`: algebraic simplification (slide 11): x := x + 0 and
 *   x := x * 1 are deleted (y := x + 0 becomes y := x); x * 0 ⇒ 0;
 *   y ** 2 ⇒ y * y; x * 2 ⇒ x + x (the worked example, slide 22); x * 2ᵏ ⇒
 *   x << k; x * (2ᵏ − 1) for k ≥ 3 ⇒ t := x << k; x := t - x (x * 15,
 *   slide 11); x := x is deleted.
 * - `fold`: constant folding (slide 12): operations on constants are
 *   computed; `if` on constants becomes `goto` or is deleted. Division by zero
 *   is left alone (slide 12: cond ? x : (1 / 0)).
 * - `copy`: copy propagation (slides 16–17, 23–24): after w := x (x a
 *   variable or a constant), later uses of w in the block read x instead, until
 *   w or x is assigned again.
 * - `cse`: common subexpression elimination (slide 15): w := y + z where the
 *   block already computed y + z into x (and none of x, y, z changed since)
 *   becomes w := x. `+`, `*`, `==` and `!=` match with their operands swapped.
 * - `dead`: dead code elimination (slides 18, 31–32): an assignment whose
 *   variable is dead right after it is deleted, again until none is left.
 *   Liveness is computed over the whole code with `liveOnExit` live at the
 *   end; a call is never deleted.
 * - `ssa`: single assignment within each block (slide 14): an assignment to a
 *   name that already appeared in the block goes to a fresh name (a ⇒ a1),
 *   and later uses read the fresh name. Where the old name is live at the end
 *   of the block, a copy back (`a := a1`) ends the block (before its jump).
 *
 * Arithmetic is on integers: `/` truncates toward zero, as in C.
 */
import { buildCfg } from './blocks';
import { replaceOperands } from './constprop';
import { deadAssignments, liveness } from './liveness';
import { printRhs } from './parse';
import { defOf, usesOf, variablesOf, type BinaryOp, type TacInstr, type TacOperand } from './types';

export const PASSES = ['algebraic', 'copy', 'fold', 'cse', 'dead', 'ssa'] as const;
export type PassId = (typeof PASSES)[number];

export const PASS_TITLES: Record<PassId, string> = {
	algebraic: 'Algebraic simplification',
	fold: 'Constant folding',
	copy: 'Copy propagation',
	cse: 'Common subexpression elimination',
	dead: 'Dead code elimination',
	ssa: 'Single assignment form'
};

/** One instruction of the input and what took its place (nothing, itself rewritten, or more). */
export interface PassChange {
	/** Index in the input. */
	index: number;
	/** Indices in the output (empty when deleted; copies back from `ssa` have index -1). */
	output: number[];
	note: string;
}

export interface PassResult {
	pass: PassId;
	before: TacInstr[];
	after: TacInstr[];
	changes: PassChange[];
	/** `ssa`: the fresh names, old → newest. */
	renamed?: Record<string, string>;
}

export interface PassOptions {
	/** Variables live after the code; null or absent: every variable. */
	liveOnExit?: readonly string[] | null;
}

const v = (name: string): TacOperand => ({ kind: 'var', name });
const c = (value: number): TacOperand => ({ kind: 'const', value });
const isConst = (o: TacOperand, n?: number) =>
	o.kind === 'const' && (n === undefined || o.value === n);
const opText = (o: TacOperand) => (o.kind === 'const' ? String(o.value) : o.name);

/** log₂ n when n is a power of two above 1, else null. */
function log2(n: number): number | null {
	if (n < 2 || !Number.isInteger(n)) return null;
	let k = 0;
	while (n > 1) {
		if (n % 2) return null;
		n /= 2;
		k++;
	}
	return k;
}

/** The value of `l op r` on integers, or null when it has none (division by zero, too large). */
export function evaluate(op: BinaryOp, l: number, r: number): number | null {
	let x: number;
	switch (op) {
		case '+':
			x = l + r;
			break;
		case '-':
			x = l - r;
			break;
		case '*':
			x = l * r;
			break;
		case '/':
			if (r === 0) return null;
			x = Math.trunc(l / r);
			break;
		case '%':
			if (r === 0) return null;
			x = l % r;
			break;
		case '**':
			if (r < 0) return null;
			x = l ** r;
			break;
		case '<<':
			if (r < 0 || r > 52) return null;
			x = l * 2 ** r;
			break;
		case '>>':
			if (r < 0) return null;
			x = Math.floor(l / 2 ** r);
			break;
		case '<':
			x = +(l < r);
			break;
		case '<=':
			x = +(l <= r);
			break;
		case '>':
			x = +(l > r);
			break;
		case '>=':
			x = +(l >= r);
			break;
		case '==':
			x = +(l === r);
			break;
		case '!=':
			x = +(l !== r);
			break;
	}
	return Number.isSafeInteger(x) ? x + 0 : null;
}

/** A fresh name for `base` not in `taken`: a ⇒ a1, a2 …; t1 ⇒ t1_1. */
export function freshName(base: string, taken: Set<string>): string {
	const stem = /\d$/.test(base) ? `${base}_` : base;
	for (let n = 1; ; n++) {
		const name = `${stem}${n}`;
		if (!taken.has(name)) {
			taken.add(name);
			return name;
		}
	}
}

type Rewrite = { out: TacInstr[]; note: string } | null;

function algebraic(s: TacInstr, taken: Set<string>): Rewrite {
	if (s.kind === 'copy' && s.src.kind === 'var' && s.src.name === s.dst) {
		return { out: [], note: `${s.dst} := ${s.dst} does nothing` };
	}
	if (s.kind !== 'binary') return null;
	const { dst, op, left: l, right: r } = s;
	const keep = (o: TacOperand, why: string): Rewrite =>
		o.kind === 'var' && o.name === dst
			? { out: [], note: `${why}: the statement does nothing` }
			: { out: [{ kind: 'copy', dst, src: o }], note: why };
	if (op === '+' && isConst(r, 0)) return keep(l, `${opText(l)} + 0 = ${opText(l)}`);
	if (op === '+' && isConst(l, 0)) return keep(r, `0 + ${opText(r)} = ${opText(r)}`);
	if (op === '-' && isConst(r, 0)) return keep(l, `${opText(l)} - 0 = ${opText(l)}`);
	if ((op === '*' || op === '/') && isConst(r, 1))
		return keep(l, `${opText(l)} ${op} 1 = ${opText(l)}`);
	if (op === '*' && isConst(l, 1)) return keep(r, `1 * ${opText(r)} = ${opText(r)}`);
	if (op === '*' && (isConst(r, 0) || isConst(l, 0)) && !(isConst(l) && isConst(r))) {
		return { out: [{ kind: 'copy', dst, src: c(0) }], note: 'a product with 0 is 0' };
	}
	if (op === '**' && isConst(r, 2) && l.kind === 'var') {
		return {
			out: [{ ...s, op: '*', right: l }],
			note: `${opText(l)} ** 2 = ${opText(l)} * ${opText(l)}`
		};
	}
	if (op === '*' && (r.kind === 'const') !== (l.kind === 'const')) {
		const [x, n] = r.kind === 'const' ? [l, r.value] : [r, (l as { value: number }).value];
		if (n === 2) {
			return {
				out: [{ ...s, op: '+', left: x, right: x }],
				note: `${opText(x)} * 2 = ${opText(x)} + ${opText(x)}`
			};
		}
		const k = log2(n);
		if (k !== null) {
			return {
				out: [{ ...s, op: '<<', left: x, right: c(k) }],
				note: `${opText(x)} * ${n} = ${opText(x)} << ${k}`
			};
		}
		const k1 = log2(n + 1);
		if (k1 !== null && k1 >= 3) {
			const t = taken.has('t') ? freshName('t', taken) : (taken.add('t'), 't');
			return {
				out: [
					{ kind: 'binary', dst: t, op: '<<', left: x, right: c(k1) },
					{ kind: 'binary', dst, op: '-', left: v(t), right: x }
				],
				note: `${opText(x)} * ${n} = (${opText(x)} << ${k1}) - ${opText(x)}`
			};
		}
	}
	return null;
}

function fold(s: TacInstr): Rewrite {
	if (s.kind === 'binary' && s.left.kind === 'const' && s.right.kind === 'const') {
		const x = evaluate(s.op, s.left.value, s.right.value);
		if (x === null) return null;
		return {
			out: [{ kind: 'copy', dst: s.dst, src: c(x) }],
			note: `${s.left.value} ${s.op} ${s.right.value} = ${x}`
		};
	}
	if (s.kind === 'unary' && s.arg.kind === 'const') {
		const x = s.op === '-' ? -s.arg.value + 0 : +(s.arg.value === 0);
		return { out: [{ kind: 'copy', dst: s.dst, src: c(x) }], note: `${s.op}${s.arg.value} = ${x}` };
	}
	if (
		s.kind === 'branch' &&
		s.test &&
		s.test.left.kind === 'const' &&
		s.test.right.kind === 'const'
	) {
		const x = evaluate(s.test.relop, s.test.left.value, s.test.right.value);
		const cond = `${s.test.left.value} ${s.test.relop} ${s.test.right.value}`;
		return x
			? {
					out: [{ kind: 'goto', target: s.target }],
					note: `${cond} is true: the jump is always taken`
				}
			: { out: [], note: `${cond} is false: the jump is never taken` };
	}
	return null;
}

/** Applies `rewrite` to each instruction of each block, the blocks in order. */
function blockwise(
	instrs: readonly TacInstr[],
	perBlock: (
		block: TacInstr[],
		start: number
	) => { out: TacInstr[][]; notes: (string | null)[]; tail?: TacInstr[] }
): { after: TacInstr[]; changes: PassChange[] } {
	const cfg = buildCfg(instrs);
	const after: TacInstr[] = [];
	const changes: PassChange[] = [];
	const ranges = cfg.blocks.map((b) => [b.start, b.end] as const);
	if (cfg.codeEnd < instrs.length) ranges.push([cfg.codeEnd, instrs.length]);
	for (const [start, end] of ranges) {
		const block = instrs.slice(start, end);
		const r = perBlock(block, start);
		const lastJumps =
			block.length > 0 && ['goto', 'branch', 'return'].includes(block[block.length - 1].kind);
		block.forEach((s, j) => {
			if (r.tail?.length && lastJumps && j === block.length - 1) {
				for (const t of r.tail) {
					changes.push({
						index: -1,
						output: [after.length],
						note: 'copy back at the end of the block'
					});
					after.push(t);
				}
			}
			const out = r.out[j];
			const idx = out.map((_, n) => after.length + n);
			after.push(...out);
			if (r.notes[j] !== null) changes.push({ index: start + j, output: idx, note: r.notes[j]! });
		});
		if (r.tail?.length && !lastJumps) {
			for (const t of r.tail) {
				changes.push({
					index: -1,
					output: [after.length],
					note: 'copy back at the end of the block'
				});
				after.push(t);
			}
		}
	}
	return { after, changes };
}

const exprKey = (op: string, l: TacOperand, r?: TacOperand) => {
	const a = opText(l);
	const b = r ? opText(r) : '';
	const swap = r && ['+', '*', '==', '!='].includes(op) && b < a;
	return swap ? `${op} ${b} ${a}` : `${op} ${a} ${b}`;
};

export function applyPass(
	instrs: readonly TacInstr[],
	pass: PassId,
	opts: PassOptions = {}
): PassResult {
	const before = [...instrs];
	const liveOnExit = opts.liveOnExit ?? variablesOf(instrs);
	const taken = new Set(variablesOf(instrs));

	if (pass === 'dead') {
		let code: TacInstr[] = before.map((s) => s);
		const origin = before.map((_, i) => i);
		const removed: number[] = [];
		for (;;) {
			const dead = deadAssignments(code, liveness(code, { liveOnExit }));
			if (!dead.length) break;
			const gone = new Set(dead);
			removed.push(...dead.map((i) => origin[i]));
			code = code.filter((_, i) => !gone.has(i));
			for (let i = origin.length - 1; i >= 0; i--) if (gone.has(i)) origin.splice(i, 1);
		}
		const changes = removed
			.sort((a, b) => a - b)
			.map((index) => ({
				index,
				output: [],
				note: `${defOf(before[index])} is dead after the assignment`
			}));
		return { pass, before, after: code, changes };
	}

	if (pass === 'algebraic' || pass === 'fold') {
		const { after, changes } = blockwise(before, (block) => {
			const out: TacInstr[][] = [];
			const notes: (string | null)[] = [];
			for (const s of block) {
				const r = pass === 'algebraic' ? algebraic(s, taken) : fold(s);
				out.push(r ? r.out : [s]);
				notes.push(r ? r.note : null);
			}
			return { out, notes };
		});
		return { pass, before, after, changes };
	}

	if (pass === 'copy') {
		const { after, changes } = blockwise(before, (block) => {
			const copies = new Map<string, TacOperand>();
			const out: TacInstr[][] = [];
			const notes: (string | null)[] = [];
			for (const s of block) {
				const used: string[] = [];
				let next = replaceOperands(s, (o) => {
					const to = o.kind === 'var' ? copies.get(o.name) : undefined;
					if (to && o.kind === 'var') used.push(`${o.name} by ${opText(to)}`);
					return to ?? o;
				});
				const addr = (name: string) => {
					const to = copies.get(name);
					if (to?.kind === 'var') {
						used.push(`${name} by ${to.name}`);
						return to.name;
					}
					return name;
				};
				if (next.kind === 'load') next = { ...next, addr: addr(next.addr) };
				if (next.kind === 'store') next = { ...next, addr: addr(next.addr) };
				out.push([next]);
				notes.push(used.length ? `replace ${[...new Set(used)].join(', ')}` : null);
				const d = defOf(next);
				if (d) {
					copies.delete(d);
					for (const [w, x] of copies) if (x.kind === 'var' && x.name === d) copies.delete(w);
					if (next.kind === 'copy' && !(next.src.kind === 'var' && next.src.name === d)) {
						copies.set(d, next.src);
					}
				}
			}
			return { out, notes };
		});
		return { pass, before, after, changes };
	}

	if (pass === 'cse') {
		const { after, changes } = blockwise(before, (block) => {
			const avail = new Map<string, string>();
			const out: TacInstr[][] = [];
			const notes: (string | null)[] = [];
			for (const s of block) {
				let next: TacInstr = s;
				let key: string | null = null;
				if (s.kind === 'binary') key = exprKey(s.op, s.left, s.right);
				if (s.kind === 'unary') key = exprKey(s.op, s.arg);
				const holder = key ? avail.get(key) : undefined;
				if (holder && holder !== defOf(s)) {
					next = { kind: 'copy', dst: defOf(s)!, src: v(holder), span: s.span, line: s.line };
					notes.push(`${holder} already holds ${printRhs(s)}`);
				} else notes.push(null);
				out.push([next]);
				const d = defOf(next);
				if (d) {
					for (const [k2, h] of avail) {
						if (h === d || k2.split(' ').slice(1).includes(d)) avail.delete(k2);
					}
					if (key && next === s && !usesOf(s).includes(d)) avail.set(key, d);
				}
			}
			return { out, notes };
		});
		return { pass, before, after, changes };
	}

	// ssa
	const cfg = buildCfg(before);
	const live = liveness(before, { liveOnExit });
	const renamedAll: Record<string, string> = {};
	const { after, changes } = blockwise(before, (block, start) => {
		const seen = new Set<string>();
		const current = new Map<string, string>();
		const out: TacInstr[][] = [];
		const notes: (string | null)[] = [];
		for (const s of block) {
			let next = replaceOperands(s, (o) =>
				o.kind === 'var' && current.has(o.name) ? v(current.get(o.name)!) : o
			);
			const rn = (name: string) => current.get(name) ?? name;
			if (next.kind === 'load') next = { ...next, addr: rn(next.addr) };
			if (next.kind === 'store') next = { ...next, addr: rn(next.addr) };
			if (next.kind === 'spill') next = { ...next, src: rn(next.src) };
			for (const u of usesOf(s)) seen.add(u);
			const d = defOf(s);
			let note: string | null = next === s ? null : 'reads the fresh names';
			if (d) {
				if (seen.has(d)) {
					const fresh = freshName(d, taken);
					current.set(d, fresh);
					renamedAll[d] = fresh;
					next = { ...next, dst: fresh } as TacInstr;
					note = `${d} already appeared in the block: assign ${fresh}`;
				} else current.delete(d);
				seen.add(d);
			}
			out.push([next]);
			notes.push(note);
		}
		// Copy back the names live at the end of the block.
		const b = cfg.blocks.find((x) => x.start === start);
		const tail: TacInstr[] = [];
		if (b) {
			const stmts = live.flow.stmts
				.map((i, k) => [i, k] as const)
				.filter(([i]) => i >= b.start && i < b.end);
			const lastK = stmts.length ? stmts[stmts.length - 1][1] : -1;
			const liveOut = lastK >= 0 ? live.out[lastK] : [];
			for (const [old, fresh] of current) {
				if (liveOut.includes(old)) tail.push({ kind: 'copy', dst: old, src: v(fresh) });
			}
		}
		return { out, notes, tail };
	});
	return { pass, before, after, changes, renamed: renamedAll };
}

/** Applies the passes in order, each to the result of the one before. */
export function applyPasses(
	instrs: readonly TacInstr[],
	passes: readonly PassId[],
	opts: PassOptions = {}
): PassResult[] {
	const results: PassResult[] = [];
	let code = [...instrs];
	let live = opts.liveOnExit ?? null;
	for (const p of passes) {
		const r = applyPass(code, p, { liveOnExit: live });
		if (r.renamed && live) live = live.map((x) => r.renamed![x] ?? x);
		results.push(r);
		code = r.after;
	}
	return results;
}

/**
 * Applies algebraic simplification, copy propagation, constant folding,
 * common subexpression elimination and dead code elimination over and over
 * until none changes the code (slide 19), at most `maxRounds` times.
 */
export function optimizeToFixpoint(
	instrs: readonly TacInstr[],
	opts: PassOptions & { maxRounds?: number } = {}
): PassResult[] {
	const order: PassId[] = ['algebraic', 'copy', 'fold', 'cse', 'dead'];
	const results: PassResult[] = [];
	let code = [...instrs];
	for (let round = 0; round < (opts.maxRounds ?? 10); round++) {
		let changed = false;
		for (const p of order) {
			const r = applyPass(code, p, opts);
			if (r.changes.length) {
				results.push(r);
				code = r.after;
				changed = true;
			}
		}
		if (!changed) break;
	}
	return results;
}
