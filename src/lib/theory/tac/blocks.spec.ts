import { describe, expect, it } from 'vitest';
import {
	blockName,
	blockStatements,
	buildCfg,
	codeEnd,
	flowGraph,
	leaders,
	predecessors,
	successors,
	unreachableBlocks
} from './blocks';
import { parseTac, printInstr } from './parse';
import { ALLOCATION_EXAMPLE, BASIC_BLOCK, CFG_LOOP, GLOBAL_LOOP } from './samples';

const code = (text: string) => parseTac(text).program!.instrs;
const blockTexts = (text: string) => {
	const instrs = code(text);
	return buildCfg(instrs).blocks.map((b) => instrs.slice(b.start, b.end).map(printInstr));
};

describe('leaders and basic blocks', () => {
	it('keeps the block of Local Optimizations slide 4 whole', () => {
		expect(blockTexts(BASIC_BLOCK)).toEqual([
			['L:', 't := 2 * x', 'w := t + x', 'if w > 0 goto L’']
		]);
	});

	it('splits the code of slide 6 at the label', () => {
		const instrs = code(CFG_LOOP);
		expect(leaders(instrs)).toEqual([
			{ index: 0, reason: 'first' },
			{ index: 2, reason: 'label' }
		]);
		expect(blockTexts(CFG_LOOP)).toEqual([
			['x := 1', 'i := 1'],
			['L:', 'x := x * x', 'i := i + 1', 'if i < 10 goto L']
		]);
		const cfg = buildCfg(instrs);
		expect(cfg.edges).toEqual([
			{ from: 'entry', to: 0, kind: 'entry' },
			{ from: 0, to: 1, kind: 'fall' },
			{ from: 1, to: 'exit', kind: 'fall' },
			{ from: 1, to: 1, kind: 'jump' }
		]);
		expect(successors(cfg, 1)).toEqual(['exit', 1]);
		expect(predecessors(cfg, 1)).toEqual([0, 1]);
	});

	it('starts a block after a jump and treats labels at the end as the exit', () => {
		const instrs = code(ALLOCATION_EXAMPLE);
		expect(codeEnd(instrs)).toBe(instrs.length - 1);
		const cfg = buildCfg(instrs);
		expect(cfg.blocks.map((b) => blockName(b.id))).toEqual(['B1', 'B2', 'B3', 'B4']);
		expect(blockTexts(ALLOCATION_EXAMPLE).map((b) => b.filter((t) => !t.endsWith(':')))).toEqual([
			['a := b + c', 'd := -a', 'e := d + f', 'if … goto L2'],
			['f := 2 * e', 'goto L3'],
			['b := d + e', 'e := e - 1', 'if … goto L4'],
			['b := f + c', 'if … goto L1']
		]);
		// The graph of Register Allocation slide 13.
		expect(cfg.edges.map((e) => [e.from, e.to])).toEqual([
			['entry', 0],
			[0, 1],
			[0, 2],
			[1, 3],
			[2, 3],
			[2, 'exit'],
			[3, 'exit'],
			[3, 0]
		]);
	});

	it('finds blocks no path reaches', () => {
		const cfg = buildCfg(code('goto L\nx := 1\nL: y := 2'));
		expect(cfg.blocks).toHaveLength(3);
		expect(unreachableBlocks(cfg)).toEqual([1]);
		expect(unreachableBlocks(buildCfg(code(GLOBAL_LOOP)))).toEqual([]);
	});

	it('ends a block at return and sends it to the exit', () => {
		const cfg = buildCfg(code('x := 1\nreturn x\ny := 2'));
		expect(cfg.edges).toContainEqual({ from: 0, to: 'exit', kind: 'return' });
		expect(cfg.edges).toContainEqual({ from: 1, to: 'exit', kind: 'fall' });
	});

	it('has an empty graph for labels alone', () => {
		const cfg = buildCfg(code('L:'));
		expect(cfg.blocks).toEqual([]);
		expect(cfg.edges).toEqual([{ from: 'entry', to: 'exit', kind: 'entry' }]);
	});
});

describe('flowGraph', () => {
	it('links single statements, labels left out', () => {
		const instrs = code(GLOBAL_LOOP);
		const flow = flowGraph(instrs);
		expect(flow.stmts.map((i) => printInstr(instrs[i]))).toEqual([
			'X := 3',
			'if B > 0 goto L1',
			'Y := Z + W',
			'goto L2',
			'Y := 0',
			'A := 2 * X',
			'if A < B goto L1'
		]);
		expect(flow.succ).toEqual([[1], [2, 4], [3], [5], [5], [6], [7, 4]]);
		expect(flow.pred).toEqual([[-1], [0], [1], [2], [1, 6], [3, 4], [5]]);
		expect(flow.exit).toBe(7);
		expect(blockStatements(buildCfg(instrs), flow)).toEqual([[0, 1], [2, 3], [4], [5, 6]]);
	});

	it('does not list a branch to the next statement twice', () => {
		expect(flowGraph(code('if x < 1 goto L\nL: y := 1')).succ).toEqual([[1], [2]]);
	});
});
