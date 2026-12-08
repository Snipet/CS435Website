import { describe, expect, it } from 'vitest';
import { MAX_INSTRUCTIONS } from '$lib/components/cfg/code';
import { buildRig } from '$lib/theory/tac/regalloc';
import { liveness } from '$lib/theory/tac/liveness';
import { parseTac } from '$lib/theory/tac/parse';
import { ALLOCATION_EXAMPLE } from '$lib/theory/tac/samples';
import {
	CHROMATIC_LIMIT,
	MAX_TEMPS,
	computeAllocation,
	fewestColors,
	liveText,
	parseLiveText
} from './model';

const request = (code: string, more: Partial<Parameters<typeof computeAllocation>[0]> = {}) =>
	computeAllocation({ code, k: 4, live: null, order: null, spill: null, ...more });

describe('the live-at-the-end field', () => {
	it('reads names separated by spaces or commas', () => {
		expect(parseLiveText(' b, c  d,,e ')).toEqual({ names: ['b', 'c', 'd', 'e'], bad: [] });
		expect(parseLiveText('b 1x b')).toEqual({ names: ['b'], bad: ['1x'] });
		expect(parseLiveText('')).toEqual({ names: [], bad: [] });
		expect(liveText(['b', 'c'])).toBe('b c');
	});
});

describe('computeAllocation', () => {
	it('allocates with the variables given live at the end', () => {
		const m = request(ALLOCATION_EXAMPLE, { live: ['b'] });
		expect(m.vars).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
		expect(m.liveOnExit).toEqual(['b']);
		expect(m.allocation!.rounds[0].rig.edges).toHaveLength(11);
	});

	it('takes every variable as live at the end without a list', () => {
		const m = request('a := 1\nb := a');
		expect(m.liveOnExit).toEqual(['a', 'b']);
		expect(m.allocation!.rounds[0].rig.edges).toEqual([['a', 'b']]);
	});

	it('leaves out names the code does not have', () => {
		const m = request('a := 1', { live: ['a', 'zz'] });
		expect(m.liveOnExit).toEqual(['a']);
		expect(m.unknownLive).toEqual(['zz']);
	});

	it('stops at errors and limits', () => {
		const broken = request('a := := 1');
		expect(broken.allocation).toBeNull();
		expect(broken.limit).toBeNull();
		expect(broken.diagnostics.some((d) => d.severity === 'error')).toBe(true);
		const wide = request(
			Array.from({ length: MAX_TEMPS + 1 }, (_, i) => `t${i} := ${i}`).join('\n')
		);
		expect(wide.allocation).toBeNull();
		expect(wide.limit).toContain(`up to ${MAX_TEMPS}`);
		const long = request(Array.from({ length: MAX_INSTRUCTIONS + 1 }, () => 'a := 1').join('\n'));
		expect(long.allocation).toBeNull();
		expect(long.limit).toContain(String(MAX_INSTRUCTIONS));
	});

	it('keeps k within 1 … 16', () => {
		expect(request('a := 1', { k: 0 }).allocation!.rounds[0].coloring.k).toBe(1);
		expect(request('a := 1', { k: 40 }).allocation!.rounds[0].coloring.k).toBe(16);
	});
});

describe('fewestColors', () => {
	it('needs 4 colors for the RIG of slide 15 (slide 19)', () => {
		const instrs = parseTac(ALLOCATION_EXAMPLE).program!.instrs;
		const rig = buildRig(instrs, liveness(instrs, { liveOnExit: ['b'] }));
		expect(fewestColors(rig)).toBe(4);
		expect(fewestColors(rig)).toBe(4); // from the cache
	});

	it('is not computed for bigger graphs', () => {
		const nodes = Array.from({ length: CHROMATIC_LIMIT + 1 }, (_, i) => `t${i}`);
		expect(fewestColors({ nodes, edges: [] })).toBeNull();
	});
});
