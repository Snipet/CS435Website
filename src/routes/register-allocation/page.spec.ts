/**
 * The page as the server renders it, opened on a link (linked-page.ts): the
 * result line, each view, and the line that opens the optimization tools.
 */
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { ALLOCATION_EXAMPLE } from '$lib/theory/tac/samples';
import { toolBySlug } from '$lib/tools/registry';
import { presetState, presets } from '$lib/tools/register-allocation/presets';
import {
	DEFAULT_STATE,
	isRegisterAllocationHash,
	stateFromHash,
	type RegisterAllocationState
} from '$lib/tools/register-allocation/state';
import { paragraphs, readText, toolLinks } from '../linked-page';
import Page from './+page.svelte';

const page = vi.hoisted(() => ({ state: null as object | null }));
vi.mock('$lib/url-state', async (real) =>
	(await import('../linked-page')).openingOn(await real(), page)
);

/** The page opened on `value` (null: without a hash), as text and HTML. */
function open(value: unknown = null) {
	if (value !== null) expect(isRegisterAllocationHash(value)).toBe(true);
	page.state = value === null ? null : stateFromHash(value as never);
	const html = render(Page).body;
	return { html, text: readText(html) };
}

const openAt = (state: Partial<RegisterAllocationState>) => open({ ...DEFAULT_STATE, ...state });

describe('the page', () => {
	it('opens on the example with k = 4 and its live sets', () => {
		const { text } = open();
		expect(text).toContain('k = 4: every temporary gets a register. Live at the end: {b}.');
		expect(text).toContain('{a,c,f}');
		expect(text).toContain('{c,d,e,f}');
	});

	it('shows the RIG, the coloring, the code and the caches', () => {
		expect(openAt({ view: 'rig' }).text).toContain('Fewest colors: 4');
		const coloring = openAt({ view: 'coloring', step: 2 }).text;
		expect(coloring).toContain('Stack: {d, a}');
		expect(coloring).toContain('Every node left now has fewer than 4 neighbors.');
		const code = openAt({ view: 'code' }).text;
		expect(code).toContain('The code with registers');
		expect(code).toContain('r2 := r3 + r4');
		const memory = openAt({ view: 'memory' }).text;
		expect(memory).toContain('50k – 200k cycles');
		expect(memory).toContain('for (j = 1; j < 10; j++)');
		expect(memory).toContain('1,134');
	});

	it('shows the spill code and the rounds with k = 3', () => {
		const k3 = presetState(presets.find((p) => p.id === 'k3')!);
		const { text } = open({ ...k3, view: 'code' });
		expect(text).toContain('k = 3: round 1 spills f; in round 2 every temporary gets a register.');
		expect(text).toContain('f := load fa');
		expect(text).toContain('store f, fa');
		const stuck = open({ ...k3, view: 'coloring', step: 2 }).text;
		expect(stuck).toContain('Stuck: every node left has k = 3 or more neighbors.');
		expect(stuck).toContain('Candidate for spilling');
		expect(stuck).toContain('Round 2');
	});

	it('says when a given order is not followed', () => {
		const { text } = openAt({ view: 'coloring', order: ['c', 'a'] });
		expect(text).toContain('The order given is not followed from c');
	});

	it('waits for code without errors', () => {
		const { text } = open({ code: 'a := := b' });
		expect(text).toContain('The allocation runs when the code has no errors.');
		expect(text).not.toContain('every temporary gets a register');
	});

	it('opens a link with every variable live at the end', () => {
		const { text } = open({ code: 'a := 1\nb := a + 1' });
		expect(text).toContain('Live at the end: {a,b}.');
	});
});

describe('the line that opens the optimization tools', () => {
	const tools = (['dataflow', 'local-opt'] as const).filter((s) => toolBySlug(s));

	it('opens them on the code and the variables live at the end', () => {
		const lines = paragraphs(open({ code: ALLOCATION_EXAMPLE, live: ['b'] }).html, 'open-in');
		if (!tools.length) {
			expect(lines).toEqual([]);
			return;
		}
		const links = toolLinks(lines[0]);
		expect(links.map((l) => l.slug)).toEqual(tools);
		for (const l of links) expect(l.state).toMatchObject({ code: ALLOCATION_EXAMPLE, live: ['b'] });
	});

	it('leaves live out when every variable is live, and is not shown for code with errors', () => {
		const lines = paragraphs(open({ code: 'a := 1' }).html, 'open-in');
		for (const l of lines.flatMap(toolLinks)) expect(l.state).not.toHaveProperty('live');
		expect(paragraphs(open({ code: 'a := := 1' }).html, 'open-in')).toEqual([]);
	});
});
