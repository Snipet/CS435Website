import { describe, expect, it } from 'vitest';
import { matches } from '$lib/components/exam/match';
import type { Question } from '$lib/components/exam/types';
import {
	SLIDE_BOUNDS,
	accessCount,
	loopAccesses,
	loopText,
	placeArrays,
	runLoop,
	type LoopOrder
} from '$lib/theory/cache/loops';
import { formatLiveSet, liveness } from '$lib/theory/tac/liveness';
import { parseTac, printInstr } from '$lib/theory/tac/parse';
import {
	assignRegisters,
	buildRig,
	chromaticNumber,
	colorRig,
	insertSpillCode,
	isProperColoring,
	neighbors,
	registerName,
	type Rig
} from '$lib/theory/tac/regalloc';
import { ALLOCATION_EXAMPLE, SHARE_ONE_REGISTER } from '$lib/theory/tac/samples';
import type { TacInstr } from '$lib/theory/tac/types';
import { fileProblems, kindCounts } from './check';
import { questions } from './regalloc';

describe('practice exam bank: regalloc', () => {
	it('has no question with a problem', () => {
		expect(fileProblems(questions, 'regalloc')).toEqual([]);
	});

	it('is mostly select-all and fill-in questions, with few multiple choice', () => {
		const counts = kindCounts(questions);
		expect(counts.select).toBeGreaterThanOrEqual(counts.choice * 3);
		expect(counts.select + counts.fill).toBeGreaterThanOrEqual(questions.length * 0.65);
		expect(counts.open).toBeGreaterThanOrEqual(2);
	});
});

type Kind = Question['kind'];
type Options = Extract<Question, { kind: 'select' | 'choice' }>;

/** The question with this id, which is of this kind. */
function question<K extends Kind>(id: string, kind: K): Extract<Question, { kind: K }> {
	const q = questions.find((q) => q.id === id);
	if (!q || q.kind !== kind) throw new Error(`there is no ${kind} question ${id}`);
	return q as Extract<Question, { kind: K }>;
}

/** The instructions of a text of three-address code. */
function program(text: string | undefined): TacInstr[] {
	const parsed = parseTac(text ?? '');
	if (!parsed.program) throw new Error(`not three-address code:\n${text}`);
	return parsed.program.instrs;
}

/**
 * The live sets and the register interference graph of a question's code.
 * `at` gives the sets before (`in`) and after (`out`) the one statement
 * written `text`. buildRig also joins a temporary that is assigned but dead
 * after the assignment to the temporaries live there, a case the slides do not
 * treat. Where that rule adds an edge the graph is not the one the slides
 * define, so the graph is compared here with the edges of the live sets alone.
 */
function analyse(code: string | undefined, liveOnExit: readonly string[]) {
	const instrs = program(code);
	const live = liveness(instrs, { liveOnExit });
	const rig = buildRig(instrs, live);
	const together = new Set<string>();
	for (const set of [...live.in, ...live.out]) {
		set.forEach((x, i) => set.slice(i + 1).forEach((y) => together.add(`${x}-${y}`)));
	}
	expect(edgeNames(rig)).toEqual([...together].sort());
	const at = (text: string) => {
		const found = live.flow.stmts.flatMap((i, k) => (printInstr(instrs[i]) === text ? [k] : []));
		if (found.length !== 1) throw new Error(`${found.length} statements are written ${text}`);
		return { in: live.in[found[0]], out: live.out[found[0]] };
	};
	return { instrs, live, rig, at };
}

/** The graph a question prints as `a-b  a-c …`, alone or after `Nodes:` and `Edges:`. */
function graphOf(code: string | undefined): Rig {
	const text = code ?? '';
	const edges = (text.includes('Edges:') ? text.split('Edges:')[1] : text)
		.trim()
		.split(/\s+/)
		.map((edge) => edge.split('-').sort() as [string, string]);
	const named = /Nodes:(.*)/.exec(text)?.[1].trim().split(/\s+/);
	return { nodes: named ?? [...new Set(edges.flat())].sort(), edges };
}

const edgeNames = (rig: Rig) => rig.edges.map(([a, b]) => `${a}-${b}`).sort();

/**
 * The run that coloring-trace and optimistic-cycle describe: of the nodes with
 * fewer than k neighbors the alphabetically first is removed, and when there
 * is none the alphabetically first node left is the candidate for spilling.
 * colorRig's own choice is another one (fewest neighbors first, the candidate
 * with the most neighbors), so the removals are chosen here, from the engine's
 * neighbor sets; colorRig then replays them, which fails if one of them is not
 * allowed, and assigns the registers (the lowest-numbered one that is free, as
 * in both questions).
 */
function alphabeticalRun(rig: Rig, k: number) {
	const left = new Set(rig.nodes);
	const degree = (n: string) => neighbors(rig, n).filter((m) => left.has(m)).length;
	const removed: string[] = [];
	const order: string[] = [];
	const candidates: string[] = [];
	while (left.size) {
		const names = [...left].sort();
		const allowed = names.filter((n) => degree(n) < k);
		const pick = allowed[0] ?? names[0];
		(allowed.length ? order : candidates).push(pick);
		removed.push(pick);
		left.delete(pick);
	}
	const coloring = colorRig(rig, k, { order, spill: candidates });
	expect(coloring.ignored).toEqual([]);
	expect(coloring.simplify.flatMap((s) => (s.kind === 'stuck' ? [] : [s.node]))).toEqual(removed);
	expect(coloring.simplify.flatMap((s) => (s.kind === 'spill-candidate' ? [s.node] : []))).toEqual(
		candidates
	);
	return { removed, candidates, coloring };
}

/** The option whose text has this part. */
function optionWith(q: Options, part: string) {
	const found = q.options.filter((o) => o.text.includes(part));
	if (found.length !== 1) throw new Error(`${found.length} options of ${q.id} say: ${part}`);
	return found[0];
}

/** Compares the options that have these parts with what was computed for each. */
function expectOptions(q: Options, facts: readonly (readonly [part: string, holds: boolean])[]) {
	for (const [part, holds] of facts) expect(optionWith(q, part).correct, part).toBe(holds);
}

const unquoted = (text: string) => text.replace(/`/g, '');

describe('regalloc: keys the engines compute', () => {
	it('fewest-registers: the fewest colors of the RIG of the slide-11 program', () => {
		const q = question('regalloc-fewest-registers', 'choice');
		expect(q.code).toBe(SHARE_ONE_REGISTER);
		const { rig } = analyse(q.code, ['f']);
		const key = q.options.filter((o) => o.correct).map((o) => o.text);
		expect(key).toEqual([String(chromaticNumber(rig))]);
	});

	it('share-with-q: the temporaries with no edge to q', () => {
		const q = question('regalloc-share-with-q', 'select');
		const { rig } = analyse(q.code, ['u']);
		const others = q.options.map((o) => unquoted(o.text));
		expect([...others].sort()).toEqual(rig.nodes.filter((n) => n !== 'q'));
		q.options.forEach((o, i) => {
			expect(!neighbors(rig, 'q').includes(others[i]), o.text).toBe(o.correct);
		});
	});

	it('liveness-loop: the live set at the point each blank stands at', () => {
		const q = question('regalloc-liveness-loop', 'fill');
		const { at } = analyse(q.code, ['c']);
		const points = [
			...q.prompt.matchAll(/(Immediately before|Between) `([^`]+)`[^\n]*: \[\[(\d)\]\]/g)
		];
		expect(points.map((m) => Number(m[3]))).toEqual(q.blanks.map((_, i) => i + 1));
		for (const [, where, statement, n] of points) {
			// "Between s and the branch that follows it" is the point after s.
			const live = at(statement)[where === 'Between' ? 'out' : 'in'];
			expect(matches(q.blanks[Number(n) - 1], formatLiveSet(live)), statement).toBe(true);
		}
	});

	it('four-live-at-once: the live sets of four temporaries, and 4 colors', () => {
		const q = question('regalloc-four-live-at-once', 'open');
		expect(q.code).toBe(ALLOCATION_EXAMPLE);
		const { live, rig, at } = analyse(q.code, ['b']);
		expect(live.liveOnExit).toEqual(['b']);
		const sets = [...live.in, ...live.out];
		expect(Math.max(...sets.map((s) => s.length))).toBe(4);
		const four = [...new Set(sets.filter((s) => s.length === 4).map(formatLiveSet))].sort();
		expect(four).toEqual(['{b,c,e,f}', '{c,d,e,f}']);
		expect(formatLiveSet(at('e := d + f').out)).toBe('{c,d,e,f}');
		expect(formatLiveSet(at('b := d + e').in)).toBe('{c,d,e,f}');
		expect(formatLiveSet(at('b := d + e').out)).toBe('{b,c,e,f}');
		expect(formatLiveSet(at('e := e - 1').in)).toBe('{b,c,e,f}');
		for (const set of four) {
			expect(q.answer).toContain(set);
			expect(q.rubric[0]).toContain(set);
		}
		expect(chromaticNumber(rig)).toBe(4);
	});

	it('rig-diamond: neighbors, edges and fewest colors of the RIG', () => {
		const q = question('regalloc-rig-diamond', 'fill');
		const { rig } = analyse(q.code, ['d']);
		expect(rig.nodes).toEqual(['a', 'b', 'c', 'd', 'p', 'q']);
		const computed = [
			formatLiveSet(neighbors(rig, 'a')),
			neighbors(rig, 'd').length,
			rig.edges.length,
			chromaticNumber(rig)
		];
		expect(computed).toHaveLength(q.blanks.length);
		computed.forEach((value, i) => {
			expect(matches(q.blanks[i], String(value)), q.blanks[i].label).toBe(true);
		});
	});

	it('coloring-valid: the assignments with no edge inside one register', () => {
		const q = question('regalloc-coloring-valid', 'select');
		const rig = graphOf(q.code);
		expect(rig.edges).toHaveLength(6);
		for (const o of q.options) {
			const registers = Object.fromEntries(
				o.text.split(', ').map((part) => {
					const m = /^(\w) r(\d)$/.exec(part);
					if (!m) throw new Error(`not a node and its register: ${part}`);
					return [m[1], Number(m[2])];
				})
			);
			expect(Object.keys(registers).sort()).toEqual(rig.nodes);
			expect(isProperColoring(rig, registers), o.text).toBe(o.correct);
		}
	});

	it('first-removal: the nodes with fewer than 3 neighbors', () => {
		const q = question('regalloc-first-removal', 'select');
		const rig = graphOf(q.code);
		expect(rig.edges).toHaveLength(9);
		expect(q.options.map((o) => unquoted(o.text))).toEqual(rig.nodes);
		for (const o of q.options) {
			const degree = neighbors(rig, unquoted(o.text)).length;
			expect(degree < 3, o.text).toBe(o.correct);
			expect(o.why, o.text).toMatch(new RegExp(`has ${degree} neighbors? `));
		}
		// What colorRig removes first by its own rule is one of the nodes the key allows.
		const first = colorRig(rig, 3).simplify[0];
		expect(first.kind === 'remove' && optionWith(q, first.node).correct).toBe(true);
	});

	it('coloring-trace: the removals in alphabetical order and the registers', () => {
		const q = question('regalloc-coloring-trace', 'fill');
		const rig = graphOf(q.code);
		expect(rig.edges).toHaveLength(8);
		const { removed, candidates, coloring } = alphabeticalRun(rig, 3);
		expect(candidates).toEqual([]);
		expect(coloring.spilled).toEqual([]);
		const computed = [
			removed.join(', '),
			coloring.color[0].node,
			registerName(coloring.registers.d),
			registerName(coloring.registers.a)
		];
		expect(computed).toHaveLength(q.blanks.length);
		computed.forEach((value, i) => {
			expect(matches(q.blanks[i], value), q.blanks[i].label).toBe(true);
		});
	});

	it('example-k4: the slides’ run with k = 4 on the RIG of the example program', () => {
		const q = question('regalloc-example-k4', 'fill');
		const { instrs, rig } = analyse(ALLOCATION_EXAMPLE, ['b']);
		expect(edgeNames(graphOf(q.code))).toEqual(edgeNames(rig));
		const order = ['a', 'd', 'c', 'b', 'e', 'f'];
		expect(q.prompt).toContain(`in the order ${order.join(', ')}.`);
		const coloring = colorRig(rig, 4, { order });
		expect(coloring.ignored).toEqual([]);
		expect(coloring.spilled).toEqual([]);
		// The lowest-numbered free register gives the registers of slides 32–37.
		expect(coloring.registers).toEqual({ a: 2, b: 3, c: 4, d: 3, e: 2, f: 1 });

		const mayGo = (gone: readonly string[]) =>
			rig.nodes.filter(
				(n) => !gone.includes(n) && neighbors(rig, n).filter((m) => !gone.includes(m)).length < 4
			);
		const popped = coloring.color.map((s) => s.node);
		const before = (node: string) => popped.slice(0, popped.indexOf(node));
		const popA = coloring.color[popped.indexOf('a')];
		const free = [1, 2, 3, 4].filter((r) => !popA.taken.includes(r)).map(registerName);
		const statement = instrs.find((s) => printInstr(s) === 'e := d + f');
		if (!statement) throw new Error('the example program has no e := d + f');
		const computed = [
			formatLiveSet(mayGo([])),
			formatLiveSet(mayGo(['a', 'd'])),
			String(neighbors(rig, 'c').filter((n) => before('c').includes(n)).length),
			formatLiveSet(free),
			printInstr(assignRegisters([statement], coloring.registers)[0])
		];
		expect(computed).toHaveLength(q.blanks.length);
		computed.forEach((value, i) => {
			expect(matches(q.blanks[i], value), q.blanks[i].label).toBe(true);
		});
	});

	it('optimistic-cycle: stuck after e, and a colored all the same', () => {
		const q = question('regalloc-optimistic-cycle', 'select');
		const rig = graphOf(q.code);
		expect(rig.edges).toHaveLength(5);
		const { candidates, coloring } = alphabeticalRun(rig, 2);
		expect(candidates).toEqual(['a']);
		const [first, second] = coloring.simplify;
		const popA = coloring.color.find((s) => s.node === 'a');
		const last = coloring.color[coloring.color.length - 1];
		const { registers } = coloring;
		expectOptions(q, [
			[
				'After `e` is removed, the heuristic is stuck',
				first.kind === 'remove' && first.node === 'e' && second.kind === 'stuck'
			],
			['ends up in memory', coloring.spilled.includes('a')],
			['hold only one register', popA?.taken.length === 1],
			['`a` receives r2', registers.a === 2],
			['`e` is the last node to receive a register', last.kind === 'color' && last.node === 'e'],
			['is not 2-colorable', chromaticNumber(rig) !== 2],
			['`a` and `c` receive different registers', registers.a !== registers.c]
		]);
		expect(q.options).toHaveLength(7);
	});

	it('example-k3: the slides’ run with k = 3, in which f is spilled', () => {
		const q = question('regalloc-example-k3', 'select');
		const { rig } = analyse(ALLOCATION_EXAMPLE, ['b']);
		expect(edgeNames(graphOf(q.code))).toEqual(edgeNames(rig));
		const coloring = colorRig(rig, 3, { order: ['a', 'b', 'd', 'e', 'c'], spill: ['f'] });
		expect(coloring.ignored).toEqual([]);
		// The run of the prompt: a, stuck, f as the candidate, then b, d, e, c.
		expect(coloring.simplify.map((s) => (s.kind === 'stuck' ? 'stuck' : s.node))).toEqual([
			'a',
			'stuck',
			'f',
			'b',
			'd',
			'e',
			'c'
		]);
		expect(coloring.simplify[2].kind).toBe('spill-candidate');
		const popped = coloring.color.map((s) => s.node);
		expect(popped).toEqual(['c', 'e', 'd', 'b', 'f', 'a']);
		const { registers } = coloring;
		const given = ['c', 'e', 'd', 'b'].map((n) => `${n} ${registerName(registers[n])}`);
		expect(q.prompt).toContain(`Popping the stack gives ${given.join(', ')}, and then`);

		const popF = coloring.color[popped.indexOf('f')];
		const coloredBefore = neighbors(rig, 'f').filter(
			(n) => popped.indexOf(n) < popped.indexOf('f')
		);
		expectOptions(q, [
			[
				'four of its five neighbors',
				neighbors(rig, 'f').length === 5 && coloredBefore.length === 4
			],
			['hold all three registers', popF.taken.join() === '1,2,3'],
			['`f` receives r1', registers.f === 1],
			['so `f` is spilled', popF.kind === 'spill' && coloring.spilled.includes('f')],
			// Spilled when picked: the engine would then have no step that pops f.
			['at the moment it was picked', !popped.includes('f')],
			// A popped node gets a register exactly when its neighbors hold fewer than k of them.
			[
				'fewer than 3 different registers',
				coloring.color.every((s) => (s.kind === 'color') === s.taken.length < 3)
			],
			[
				'`b` and `d` hold the same register',
				registers.b === registers.d && !neighbors(rig, 'b').includes('d')
			]
		]);
		expect(q.options).toHaveLength(7);
	});

	it('spill-code: the loads and stores inserted for f', () => {
		const q = question('regalloc-spill-code', 'fill');
		const { instrs, slots } = insertSpillCode(program(q.code), ['f']);
		expect(slots).toEqual({ f: 'fa' });
		const lines = instrs.map(printInstr);
		const at = lines.indexOf('f := f - c');
		expect(lines.lastIndexOf('f := f - c')).toBe(at);
		const computed = [
			String(instrs.filter((s) => s.kind === 'reload').length),
			String(instrs.filter((s) => s.kind === 'spill').length),
			lines[at - 1],
			lines[at + 1]
		];
		expect(computed).toHaveLength(q.blanks.length);
		computed.forEach((value, i) => {
			expect(matches(q.blanks[i], value), q.blanks[i].label).toBe(true);
		});
		expect(matches(q.blanks[2], computed[3])).toBe(false);
		expect(matches(q.blanks[3], computed[2])).toBe(false);
	});

	it('interchange-loops: what the two loops execute, and their misses', () => {
		const q = question('regalloc-interchange-loops', 'select');
		const shown = (order: LoopOrder) => loopText(order).replace(/^/gm, '   ');
		expect(q.code).toBe(`Loop 1:\n${shown('j-outer')}\n\nLoop 2:\n${shown('i-outer')}`);

		// One execution of `a[i] *= b[i]` writes a[i] once: the values of i, in order.
		const arrays = placeArrays(SLIDE_BOUNDS, 64);
		const executions = (order: LoopOrder) =>
			[...loopAccesses(order, SLIDE_BOUNDS, arrays)].filter((x) => x.write).map((x) => x.index);
		const loop1 = executions('j-outer');
		const loop2 = executions('i-outer');
		const where = (run: readonly number[]) => run.flatMap((i, at) => (i === 5 ? [at] : []));
		const between = where(loop1)
			.slice(1)
			.map((at, n) => loop1.slice(where(loop1)[n] + 1, at));
		// The slides give no cache; this one (4 KB in lines of 64 bytes, the tool's default)
		// is smaller than the two arrays of 4,000 bytes each.
		const cache = { capacity: 4096, lineSize: 64 };
		const misses = (order: LoopOrder) => runLoop(order, cache).misses;
		const sorted = (run: readonly number[]) => [...run].sort((x, y) => x - y);

		expectOptions(q, [
			[
				'8,991 times',
				loop1.length === 8991 && loop2.length === 8991 && accessCount(SLIDE_BOUNDS) === 3 * 8991
			],
			['10 times for each value', where(loop2).length === 10],
			[
				'the other 998 values',
				between.length === 8 &&
					between.every((run) => run.length === 998 && new Set(run).size === 998)
			],
			['follow one another', where(loop2).every((at, n, all) => n === 0 || at === all[n - 1] + 1)],
			['Loop 1 has the better cache behavior', misses('j-outer') < misses('i-outer')],
			['computes the same thing', sorted(loop1).join() === sorted(loop2).join()]
		]);
		expect(misses('i-outer')).toBeLessThan(misses('j-outer'));
	});
});
