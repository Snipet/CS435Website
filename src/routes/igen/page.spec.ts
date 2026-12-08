/**
 * The page as the server renders it, opened on a link (linked-page.ts): the
 * step, the code and the options the link's state names.
 */
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { isDataflowHash } from '$lib/tools/dataflow/state';
import { generatedCode, generatedTac } from '$lib/tools/igen/output';
import { isLocalOptHash } from '$lib/tools/local-opt/state';
import { isRegisterAllocationHash } from '$lib/tools/register-allocation/state';
import { WHILE_SOURCE } from '$lib/tools/igen/presets';
import { isIgenHash, stateFromHash } from '$lib/tools/igen/state';
import { readText, toolLinks } from '../linked-page';
import Page from './+page.svelte';

const page = vi.hoisted(() => ({ state: null as object | null }));
vi.mock('$lib/url-state', async (real) =>
	(await import('../linked-page')).openingOn(await real(), page)
);

/** The page opened on `value` (null: without a hash), as HTML. */
function html(value: unknown = null): string {
	if (value !== null) expect(isIgenHash(value)).toBe(true);
	page.state = value === null ? null : stateFromHash(value as never);
	return render(Page).body;
}

/** The page as text: a space between elements, visually hidden text left out. */
function open(value: unknown = null): string {
	const body = html(value).replace(/<span class="visually-hidden[^"]*">[^<]*<\/span>/g, '');
	return readText(body.replace(/</g, ' <'));
}

/** The code listing as the page reads: `1 t2 := x 2 …`. */
const listing = (code: string) =>
	code
		.split('\n')
		.map((line, i) => `${i + 1} ${line.trim()}`)
		.join(' ');

describe('the page', () => {
	it('opens on x + y * z (slide 13), translated with the rules, at the last step', () => {
		const t = open();
		expect(t).toContain('Step 15 of 15');
		expect(t).toContain('emit(t1 := t2 + t3) Instruction 5.');
		expect(t).toContain('5 of 5 lines emitted');
		expect(t).toContain(listing('t2 := x\nt4 := y\nt5 := z\nt3 := t4 * t5\nt1 := t2 + t3'));
		expect(t).toContain('Temporaries 5 2 Instructions 5 2');
		expect(t).toContain('Code Generation · slides 12–13');
		expect(t).toContain('Binary operator Code Generation · slide 12');
		expect(t).toContain('emit(t := t1 + t2)');
	});

	it('gives the code of slide 13 with operands in place', () => {
		const t = open({ source: 'x + y * z', mode: 'direct' });
		expect(t).toContain(listing('t1 := y * z\nt2 := x + t1'));
		expect(t).toContain('2 of 2 lines emitted');
		expect(t).toContain('Operands in place: variables and constants are used where they stand');
		expect(t).toContain('Code Generation · slides 12–13');
	});

	it('opens at the step a link names, with the code emitted so far', () => {
		const t = open({ source: 'x + y * z', step: 5 });
		expect(t).toContain('Step 6 of 15');
		expect(t).toContain('emit(t2 := x) Instruction 1.');
		expect(t).toContain('1 of 5 lines emitted');
		expect(t).toContain('Variable reference');
	});

	it('opens a link with only a program, with no preset note', () => {
		const t = open({ source: 'y := x * 2' });
		expect(t).toContain(listing(generatedTac({ source: 'y := x * 2' })!));
		expect(t).not.toContain('Code Generation · slides 12–13');
		expect(t).toContain('Assignment to a variable');
	});

	it('translates while by loop inversion (slide 20) when the link asks for it', () => {
		const state = { source: WHILE_SOURCE, loop: 'inverted' } as const;
		const t = open(state);
		expect(t).toContain(listing(generatedTac(state)!));
		expect(t).toContain('Loop inversion / bottom-test Code Generation · slide 20');
		expect(t).toContain('How many branches does one iteration take in each form?');
		expect(open({ source: WHILE_SOURCE })).toContain('Naive top-test Code Generation · slide 19');
	});

	it('multiplies by the element size S', () => {
		const t = open({ source: 'a[i]', size: 8 });
		expect(t).toContain('t4 := t3 * 8');
		expect(t).toContain('S 8');
	});

	it('shows the problems of a program with errors, and no translation', () => {
		const t = open({ source: 'x + (' });
		expect(t).toContain('Expected an expression at the end.');
		expect(t).not.toContain('Step ');
	});

	it('opens the whole translation in the optimization tools', () => {
		const state = { source: 'x := x + 1\ny := x * z', mode: 'direct' as const, step: 0 };
		const links = toolLinks(html(state));
		expect(links.map((l) => l.slug)).toEqual(['local-opt', 'dataflow', 'register-allocation']);
		const code = { code: 'x := x + 1\ny := x * z', live: ['x', 'y', 'z'] };
		expect(generatedCode(state)).toEqual(code);
		for (const l of links) expect(l.state, l.slug).toEqual(code);
		expect(isLocalOptHash(code) && isDataflowHash(code) && isRegisterAllocationHash(code)).toBe(
			true
		);
	});

	it('keeps the temporary that holds the value of the last expression live', () => {
		expect(generatedCode({ source: 'x + y * z', mode: 'direct' })).toEqual({
			code: 't1 := y * z\nt2 := x + t1',
			live: ['x', 'y', 'z', 't2']
		});
	});

	it('links to no other tool while the program has errors', () => {
		expect(toolLinks(html({ source: 'f(x + 1, y' }))).toEqual([]);
	});
});
