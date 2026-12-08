import { describe, expect, it } from 'vitest';
import { liveness } from './liveness';
import { parseTac, printInstr, printTac } from './parse';
import {
	allocate,
	assignRegisters,
	buildRig,
	chromaticNumber,
	colorRig,
	insertSpillCode,
	isProperColoring,
	neighbors
} from './regalloc';
import { ALLOCATION_EXAMPLE, SHARE_ONE_REGISTER } from './samples';

const code = (text: string) => parseTac(text).program!.instrs;
const example = code(ALLOCATION_EXAMPLE);
const rig = buildRig(example, liveness(example, { liveOnExit: ['b'] }));
const SLIDE_ORDER = ['a', 'd', 'c', 'b', 'e', 'f'];

describe('buildRig', () => {
	it('gives the RIG of Register Allocation slide 15', () => {
		expect(rig.nodes).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
		expect(rig.edges.map((e) => e.join('-'))).toEqual([
			'a-c',
			'a-f',
			'b-c',
			'b-e',
			'b-f',
			'c-d',
			'c-e',
			'c-f',
			'd-e',
			'd-f',
			'e-f'
		]);
		// b and c cannot be in the same register; b and d could.
		expect(neighbors(rig, 'b')).toContain('c');
		expect(neighbors(rig, 'b')).not.toContain('d');
	});

	it('needs 4 colors (slide 19)', () => {
		expect(chromaticNumber(rig)).toBe(4);
	});

	it('lets a, e and f share a register in the code of slide 11', () => {
		const instrs = code(SHARE_ONE_REGISTER);
		const g = buildRig(instrs, liveness(instrs, { liveOnExit: ['f'] }));
		const edges = g.edges.map((e) => e.join('-'));
		expect(edges.filter((e) => /[aef]-[aef]/.test(e))).toEqual([]);
	});

	it('makes an assignment nobody reads interfere with what is live after it', () => {
		const instrs = code('a := 1\nx := 2\ny := a');
		const g = buildRig(instrs, liveness(instrs, { liveOnExit: ['y'] }));
		expect(g.edges).toEqual([['a', 'x']]);
	});
});

describe('colorRig', () => {
	it('colors with k = 4 as slides 25–37 do', () => {
		const c = colorRig(rig, 4, { order: SLIDE_ORDER });
		expect(c.ignored).toEqual([]);
		expect(c.simplify.map((s) => (s.kind === 'remove' ? s.stack.join(', ') : s.kind))).toEqual([
			'a',
			'd, a',
			'c, d, a',
			'b, c, d, a',
			'e, b, c, d, a',
			'f, e, b, c, d, a'
		]);
		expect(c.color.map((s) => (s.kind === 'color' ? `${s.node} r${s.register}` : s.node))).toEqual([
			'f r1',
			'e r2',
			'b r3',
			'c r4',
			'd r3',
			'a r2'
		]);
		expect(c.spilled).toEqual([]);
		expect(isProperColoring(rig, c.registers)).toBe(true);
	});

	it('gets stuck with k = 3 and spills f (slides 38–42)', () => {
		const c = colorRig(rig, 3, { order: ['a', 'b', 'd', 'e', 'c'], spill: ['f'] });
		expect(c.simplify.map((s) => (s.kind === 'stuck' ? 'stuck' : `${s.kind} ${s.node}`))).toEqual([
			'remove a',
			'stuck',
			'spill-candidate f',
			'remove b',
			'remove d',
			'remove e',
			'remove c'
		]);
		expect(c.registers).toEqual({ c: 1, e: 2, d: 3, b: 3, a: 2 });
		expect(c.spilled).toEqual(['f']);
		const f = c.color.find((s) => s.node === 'f')!;
		expect(f).toMatchObject({ kind: 'spill', taken: [1, 2, 3] });
	});

	it('picks on its own when no order is given', () => {
		const c = colorRig(rig, 4);
		expect(c.spilled).toEqual([]);
		expect(isProperColoring(rig, c.registers)).toBe(true);
		const stuck = colorRig(rig, 3);
		expect(stuck.simplify.some((s) => s.kind === 'stuck')).toBe(true);
	});

	it('drops an order at a node that may not go yet', () => {
		const c = colorRig(rig, 4, { order: ['c', 'a'] });
		expect(c.ignored).toEqual(['c', 'a']);
		expect(c.spilled).toEqual([]);
	});
});

describe('spilling and the code after allocation', () => {
	it('writes the code of slide 21', () => {
		const c = colorRig(rig, 4, { order: SLIDE_ORDER });
		const text = assignRegisters(example, c.registers)
			.filter((i) => i.kind !== 'label' && i.kind !== 'branch' && i.kind !== 'goto')
			.map(printInstr);
		expect(text).toEqual([
			'r2 := r3 + r4',
			'r3 := -r2',
			'r2 := r3 + r1',
			'r1 := 2 * r2',
			'r3 := r3 + r2',
			'r2 := r2 - 1',
			'r3 := r1 + r4'
		]);
	});

	it('loads f before each read and stores it after each write (slide 42)', () => {
		const s = insertSpillCode(example, ['f']);
		expect(s.slots).toEqual({ f: 'fa' });
		expect(printTac(s.instrs)).toBe(
			[
				'L1:',
				'  a := b + c',
				'  d := -a',
				'  f := load fa',
				'  e := d + f',
				'  if … goto L2',
				'  f := 2 * e',
				'  store f, fa',
				'  goto L3',
				'L2:',
				'  b := d + e',
				'  e := e - 1',
				'  if … goto L4',
				'L3:',
				'  f := load fa',
				'  b := f + c',
				'  if … goto L1',
				'L4:'
			].join('\n')
		);
		expect(s.inserted).toEqual([3, 7, 14]);
	});

	it('colors the code with f spilled in 3 registers', () => {
		const a = allocate(example, 3, {
			liveOnExit: ['b'],
			order: ['a', 'b', 'd', 'e', 'c'],
			spill: ['f']
		});
		expect(a.rounds).toHaveLength(2);
		expect(a.rounds[0].coloring.spilled).toEqual(['f']);
		const last = a.rounds[1];
		expect(last.coloring.spilled).toEqual([]);
		expect(isProperColoring(last.rig, last.coloring.registers)).toBe(true);
		expect(a.result!.some((i) => i.kind === 'reload' && i.dst.startsWith('r'))).toBe(true);
		expect(a.gaveUp).toBe(false);
	});

	it('gives up after its rounds when k is too small', () => {
		const a = allocate(example, 1, { liveOnExit: ['b'], maxRounds: 2 });
		expect(a.gaveUp).toBe(true);
		expect(a.result).toBeNull();
	});
});
