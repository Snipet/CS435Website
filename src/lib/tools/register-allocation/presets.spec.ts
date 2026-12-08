import { describe, expect, it } from 'vitest';
import { formatCitation } from '$lib/lectures';
import { tool } from '$lib/tools/catalog/register-allocation';
import { printInstr } from '$lib/theory/tac/parse';
import { isProperColoring } from '$lib/theory/tac/regalloc';
import { computeAllocation } from './model';
import { DEFAULT_PRESET_ID, presetFor, presetState, presets } from './presets';
import { DEFAULT_STATE, isRegisterAllocationHash } from './state';
import { removalOrder, summaryText } from './view';

const preset = (id: string) => presets.find((p) => p.id === id)!;
const run = (id: string) => {
	const s = presetState(preset(id));
	return computeAllocation({ code: s.code, k: s.k, live: s.live, order: s.order, spill: s.spill });
};

/** Copy that describes the site's purpose instead of what a tool does. */
const TEACHING =
	/helps? you|\blearn|intuition|explor(e|ing)|discover|common mistake|misconception|understand/i;

describe('every preset', () => {
	it.each(presets.map((p) => [p.id] as const))('%s reads, allocates and fits its state', (id) => {
		const m = run(id);
		expect(m.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
		expect(m.unknownLive).toEqual([]);
		const a = m.allocation!;
		expect(a.gaveUp).toBe(false);
		for (const r of a.rounds) expect(isProperColoring(r.rig, r.coloring.registers)).toBe(true);
		expect(a.rounds[0].coloring.ignored).toEqual([]);
		const state = presetState(preset(id));
		expect(isRegisterAllocationHash(state)).toBe(true);
		expect(presetFor(state, id)?.id).toBe(id);
		expect(presetFor(state)?.id).toBe(id);
	});

	it('has a unique id, a group, a description, a valid citation and plain copy', () => {
		expect(new Set(presets.map((p) => p.id)).size).toBe(presets.length);
		for (const p of presets) {
			expect(p.group).toBeTruthy();
			expect(p.description!.length).toBeGreaterThan(40);
			expect(formatCitation(p.cite!)).toMatch(/^Register Allocation · slides? \d/);
			expect(p.description).not.toMatch(TEACHING);
			for (const q of p.questions ?? []) {
				expect(formatCitation(q.cite)).toMatch(/^Register Allocation · slides? \d/);
				expect(q.answer).not.toMatch(TEACHING);
			}
		}
		expect(tool.summary).not.toMatch(TEACHING);
	});

	it('opens on the default state with the k = 4 example', () => {
		expect(DEFAULT_PRESET_ID).toBe('k4');
		expect(presetState(preset('k4'))).toEqual(DEFAULT_STATE);
		expect(presetFor(DEFAULT_STATE)?.id).toBe('k4');
		expect(presetFor({ ...DEFAULT_STATE, view: 'memory' })?.id).toBe('cache');
		expect(presetFor({ ...DEFAULT_STATE, k: 5 })).toBeNull();
		expect(presetFor({ ...DEFAULT_STATE, live: null })).toBeNull();
	});
});

describe('the presets give the slides’ results', () => {
	it('k = 4: the order of slides 25–31 and the code of slide 21', () => {
		const a = run('k4').allocation!;
		expect(a.rounds).toHaveLength(1);
		expect(removalOrder(a.rounds[0].coloring)).toEqual(['a', 'd', 'c', 'b', 'e', 'f']);
		expect(
			a
				.result!.filter((i) => i.kind !== 'label' && i.kind !== 'branch' && i.kind !== 'goto')
				.map(printInstr)
		).toEqual([
			'r2 := r3 + r4',
			'r3 := -r2',
			'r2 := r3 + r1',
			'r1 := 2 * r2',
			'r3 := r3 + r2',
			'r2 := r2 - 1',
			'r3 := r1 + r4'
		]);
	});

	it('k = 3: a, then f as the spill candidate, then b, d, e, c; f spilled (slides 38–42)', () => {
		const a = run('k3').allocation!;
		expect(removalOrder(a.rounds[0].coloring)).toEqual(['a', 'f', 'b', 'd', 'e', 'c']);
		expect(a.rounds[0].coloring.spilled).toEqual(['f']);
		expect(summaryText(a, 3)).toBe(
			'k = 3: round 1 spills f; in round 2 every temporary gets a register.'
		);
	});

	it('slide 11: a, e and f in one register', () => {
		const a = run('slide-11').allocation!;
		const regs = a.rounds[0].coloring.registers;
		expect(regs.a).toBe(1);
		expect(regs.e).toBe(1);
		expect(regs.f).toBe(1);
	});

	it('the loop spills i once with k = 4', () => {
		const a = run('squares').allocation!;
		expect(a.rounds[0].rig.nodes).toHaveLength(8);
		expect(a.rounds[0].coloring.simplify[0].kind).toBe('stuck');
		expect(a.rounds.map((r) => r.coloring.spilled)).toEqual([['i'], []]);
	});
});
