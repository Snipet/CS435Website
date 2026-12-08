/**
 * Register allocation by graph coloring (Register Allocation, slides 12–42).
 *
 * Temporaries t1 and t2 can share a register if at any point at most one of
 * them is live (slide 12). The register interference graph (RIG) has a node
 * per temporary and an edge between two temporaries live at the same point
 * (slide 14). The decks are silent on an assignment whose temporary is never
 * read: it still writes a register, so it interferes with the temporaries
 * live just after it.
 *
 * Coloring with k registers (slides 23–24): pick a node with fewer than k
 * neighbors, put it on a stack and remove it from the graph, until the graph
 * is empty; then pop the nodes, giving each the first register (r1, r2, …) no
 * colored neighbor has. When every node left has k or more neighbors
 * (slide 38), one is picked as a candidate for spilling, removed and pushed
 * all the same; when it is popped, if its neighbors use fewer than k colors it
 * gets one (optimistic coloring, slide 41), and otherwise it is spilled
 * (slide 42): it lives in memory at fa, with `f := load fa` before each
 * instruction that reads it and `store f, fa` after each that writes it.
 *
 * Which node to remove when several qualify is a choice; the slides make
 * theirs by hand. `order` replays a given order (a slide's); otherwise the
 * node with the fewest neighbors goes first (ties in `compareVariables`
 * order), and the spill candidate is the one with the most neighbors.
 */
import { liveness, type Liveness } from './liveness';
import { defOf, sortVariables, usesOf, variablesOf, type TacInstr, type TacOperand } from './types';
import { replaceOperands } from './constprop';

export interface Rig {
	nodes: string[];
	/** Each edge once, its ends in node order; edges sorted. */
	edges: [string, string][];
}

const pairKey = (a: string, b: string) => (a < b ? `${a} ${b}` : `${b} ${a}`);

/** The RIG of the code, from its live sets (slides 14–15). */
export function buildRig(instrs: readonly TacInstr[], live: Liveness): Rig {
	const nodes = sortVariables(variablesOf(instrs).filter((v) => !isSlot(instrs, v)));
	const seen = new Set<string>();
	const edges: [string, string][] = [];
	const add = (a: string, b: string) => {
		if (a === b) return;
		const key = pairKey(a, b);
		if (seen.has(key)) return;
		seen.add(key);
		edges.push(sortVariables([a, b]) as [string, string]);
	};
	const clique = (set: readonly string[]) => {
		for (let i = 0; i < set.length; i++)
			for (let j = i + 1; j < set.length; j++) add(set[i], set[j]);
	};
	clique(live.flow.stmts.length ? live.in[0] : []);
	live.flow.stmts.forEach((i, k) => {
		clique(live.out[k]);
		const d = defOf(instrs[i]);
		if (d) for (const v of live.out[k]) add(d, v);
	});
	const order = new Map(nodes.map((n, i) => [n, i]));
	edges.sort((x, y) => order.get(x[0])! - order.get(y[0])! || order.get(x[1])! - order.get(y[1])!);
	return { nodes, edges };
}

/** Names that are only memory locations of spilled temporaries (`fa` in `store f, fa`). */
function isSlot(instrs: readonly TacInstr[], name: string): boolean {
	return instrs.some((i) => (i.kind === 'spill' || i.kind === 'reload') && i.slot === name);
}

export function neighbors(rig: Rig, node: string): string[] {
	return sortVariables(rig.edges.flatMap(([a, b]) => (a === node ? [b] : b === node ? [a] : [])));
}

export const registerName = (n: number) => `r${n}`;

export type SimplifyStep =
	| { kind: 'remove'; node: string; degree: number; stack: string[] }
	| { kind: 'spill-candidate'; node: string; degree: number; stack: string[] }
	| { kind: 'stuck'; remaining: string[] };

export type ColorStep =
	| { kind: 'color'; node: string; register: number; taken: number[]; stack: string[] }
	| { kind: 'spill'; node: string; taken: number[]; stack: string[] };

export interface Coloring {
	k: number;
	/** Removal steps; `stack` is the stack after the step, top first (as slides 25–31 write it). */
	simplify: SimplifyStep[];
	/** Coloring steps, popping the stack; `stack` is what is left on it. */
	color: ColorStep[];
	/** Register number (1-based) per node; spilled nodes have none. */
	registers: Record<string, number>;
	spilled: string[];
	/**
	 * The part of `order` not followed: from the first node that had k or more
	 * neighbors when its turn came (the default choice took over from there).
	 */
	ignored: string[];
}

export interface ColorOptions {
	/** Removal order to follow where it is allowed (a slide's order). */
	order?: readonly string[];
	/** Spill candidates to pick, in order, when the graph gets stuck. */
	spill?: readonly string[];
}

export function colorRig(rig: Rig, k: number, opts: ColorOptions = {}): Coloring {
	const remaining = new Set(rig.nodes);
	const degree = (n: string) => neighbors(rig, n).filter((m) => remaining.has(m)).length;
	const stack: string[] = [];
	const simplify: SimplifyStep[] = [];
	const ignored: string[] = [];
	const order = [...(opts.order ?? [])];
	const spillPicks = [...(opts.spill ?? [])];
	while (remaining.size) {
		const left = sortVariables([...remaining]);
		const ok = left.filter((n) => degree(n) < k);
		let next: string | undefined;
		if (ok.length) {
			// Follow the order given while it names nodes that may go; drop it at the first that may not.
			while (order.length && !remaining.has(order[0])) order.shift();
			if (order.length && ok.includes(order[0])) next = order.shift();
			else if (order.length) ignored.push(...order.splice(0));
			next ??= ok.reduce((a, b) => (degree(b) < degree(a) ? b : a));
		}
		if (next !== undefined) {
			const d = degree(next);
			remaining.delete(next);
			stack.unshift(next);
			simplify.push({ kind: 'remove', node: next, degree: d, stack: [...stack] });
			continue;
		}
		simplify.push({ kind: 'stuck', remaining: left });
		let pick: string | undefined;
		while (spillPicks.length && pick === undefined) {
			const want = spillPicks.shift()!;
			if (remaining.has(want)) pick = want;
		}
		pick ??= left.reduce((a, b) => (degree(b) > degree(a) ? b : a));
		const d = degree(pick);
		remaining.delete(pick);
		stack.unshift(pick);
		simplify.push({ kind: 'spill-candidate', node: pick, degree: d, stack: [...stack] });
	}

	const registers: Record<string, number> = {};
	const spilled: string[] = [];
	const color: ColorStep[] = [];
	const rest = [...stack];
	while (rest.length) {
		const node = rest.shift()!;
		const taken = [
			...new Set(neighbors(rig, node).flatMap((m) => (m in registers ? [registers[m]] : [])))
		].sort((a, b) => a - b);
		let r = 1;
		while (taken.includes(r)) r++;
		if (r <= k) {
			registers[node] = r;
			color.push({ kind: 'color', node, register: r, taken, stack: [...rest] });
		} else {
			spilled.push(node);
			color.push({ kind: 'spill', node, taken, stack: [...rest] });
		}
	}
	return { k, simplify, color, registers, spilled, ignored };
}

/** The memory location of a spilled temporary: f → fa (slide 42). */
export const spillSlot = (name: string, taken: ReadonlySet<string> = new Set()) => {
	let slot = `${name}a`;
	while (taken.has(slot)) slot += 'a';
	return slot;
};

/**
 * The code with `spilled` living in memory (slide 42): `f := load fa` before
 * each instruction that reads f, `store f, fa` after each that writes it.
 * An instruction that ends a block (`if … goto`, `goto`, `return`) cannot be
 * followed by a store; a temporary it would write does not occur (it writes
 * none).
 */
export function insertSpillCode(
	instrs: readonly TacInstr[],
	spilled: readonly string[]
): { instrs: TacInstr[]; slots: Record<string, string>; inserted: number[] } {
	const names = new Set(variablesOf(instrs));
	for (const i of instrs) if (i.kind === 'spill' || i.kind === 'reload') names.add(i.slot);
	const slots: Record<string, string> = {};
	for (const s of spilled) {
		slots[s] = spillSlot(s, names);
		names.add(slots[s]);
	}
	const out: TacInstr[] = [];
	const inserted: number[] = [];
	for (const i of instrs) {
		for (const u of usesOf(i)) {
			if (u in slots) {
				inserted.push(out.length);
				out.push({ kind: 'reload', dst: u, slot: slots[u] });
			}
		}
		out.push(i);
		const d = defOf(i);
		if (d && d in slots) {
			inserted.push(out.length);
			out.push({ kind: 'spill', src: d, slot: slots[d] });
		}
	}
	return { instrs: out, slots, inserted };
}

/** The code with each temporary replaced by its register (slide 21). Spilled ones stay. */
export function assignRegisters(
	instrs: readonly TacInstr[],
	registers: Record<string, number>
): TacInstr[] {
	const reg = (name: string) => (name in registers ? registerName(registers[name]) : name);
	const op = (o: TacOperand): TacOperand =>
		o.kind === 'var' ? { kind: 'var', name: reg(o.name) } : o;
	return instrs.map((i) => {
		const s = replaceOperands(i, op);
		switch (s.kind) {
			case 'binary':
			case 'unary':
			case 'copy':
			case 'reload':
				return { ...s, dst: reg(s.dst) };
			case 'load':
				return { ...s, dst: reg(s.dst), addr: reg(s.addr) };
			case 'store':
				return { ...s, addr: reg(s.addr) };
			case 'call':
				return s.dst === null ? s : { ...s, dst: reg(s.dst) };
			case 'spill':
				return { ...s, src: reg(s.src) };
			default:
				return s;
		}
	});
}

/** One round: liveness, the RIG, and its coloring. */
export interface AllocationRound {
	instrs: TacInstr[];
	live: Liveness;
	rig: Rig;
	coloring: Coloring;
}

export interface Allocation {
	rounds: AllocationRound[];
	/** The code with registers, when the last round colored every temporary. */
	result: TacInstr[] | null;
	/** Rounds stopped at `maxRounds` with temporaries still spilled. */
	gaveUp: boolean;
}

export interface AllocateOptions extends ColorOptions {
	liveOnExit?: readonly string[];
	/** Default 4. */
	maxRounds?: number;
}

/**
 * Allocates k registers, spilling and starting again until every temporary
 * gets a register. `order` and `spill` apply to the first round only.
 */
export function allocate(
	instrs: readonly TacInstr[],
	k: number,
	opts: AllocateOptions = {}
): Allocation {
	const rounds: AllocationRound[] = [];
	let code = [...instrs];
	const max = opts.maxRounds ?? 4;
	for (let n = 0; n < max; n++) {
		const live = liveness(code, { liveOnExit: opts.liveOnExit });
		const rig = buildRig(code, live);
		const coloring = colorRig(rig, k, n === 0 ? opts : {});
		rounds.push({ instrs: code, live, rig, coloring });
		if (!coloring.spilled.length) {
			return { rounds, result: assignRegisters(code, coloring.registers), gaveUp: false };
		}
		code = insertSpillCode(code, coloring.spilled).instrs;
	}
	return { rounds, result: null, gaveUp: true };
}

/** Whether `registers` is a coloring of the RIG: no edge has one register at both ends. */
export function isProperColoring(rig: Rig, registers: Record<string, number>): boolean {
	return rig.edges.every(
		([a, b]) => !(a in registers && b in registers && registers[a] === registers[b])
	);
}

/** The fewest colors the RIG needs (exhaustive; for small graphs, at most `limit` nodes). */
export function chromaticNumber(rig: Rig, limit = 12): number | null {
	if (rig.nodes.length > limit) return null;
	const adj = new Map(rig.nodes.map((n) => [n, neighbors(rig, n)]));
	for (let k = rig.nodes.length ? 1 : 0; k <= rig.nodes.length; k++) {
		const regs: Record<string, number> = {};
		const go = (i: number): boolean => {
			if (i === rig.nodes.length) return true;
			const n = rig.nodes[i];
			for (let c = 1; c <= k; c++) {
				if (adj.get(n)!.some((m) => regs[m] === c)) continue;
				regs[n] = c;
				if (go(i + 1)) return true;
				delete regs[n];
			}
			return false;
		};
		if (go(0)) return k;
	}
	return rig.nodes.length;
}
