/**
 * The page as the server renders it, opened on a link (linked-page.ts): the
 * view, the step and the data the link's state names.
 */
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { EXAMPLE_2, EXAMPLE_2_MARKED } from '$lib/theory/activation/samples';
import { isActivationHash, stateFromHash } from '$lib/tools/activation-records/state';
import { readText } from '../linked-page';
import Page from './+page.svelte';

const page = vi.hoisted(() => ({ state: null as object | null }));
vi.mock('$lib/url-state', async (real) =>
	(await import('../linked-page')).openingOn(await real(), page)
);

/**
 * The page opened on `value` (null: without a hash), as text: a space between
 * elements, visually hidden text left out.
 */
function open(value: unknown = null): string {
	if (value !== null) expect(isActivationHash(value)).toBe(true);
	page.state = value === null ? null : stateFromHash(value as never);
	const html = render(Page).body.replace(/<span class="visually-hidden[^"]*">[^<]*<\/span>/g, '');
	return readText(html.replace(/</g, ' <'));
}

describe('the page', () => {
	it('opens on Example at the picture of slide 20', () => {
		const t = open();
		expect(t).toContain('main returns 1: 3 calls, at most 3 ARs on the stack.');
		expect(t).toContain('Step 4 of 7');
		expect(t).toContain(
			'f() calls g() at (***). The AR of g() is pushed: a control link to the AR of f(), return address (***).'
		);
		expect(t).toContain('Run-time Environments · slides 17–20');
		expect(t).toContain('Do these assumptions always hold?');
		expect(t).toContain('(***) g() in f');
	});

	it('opens on a link with only a program at its last step, with no preset note', () => {
		const t = open({ source: EXAMPLE_2 });
		expect(t).toContain('Step 11 of 11');
		expect(t).toContain('Main returns 1, and the program ends.');
		expect(t).not.toContain('Run-time Environments · slides 25–26');
	});

	it('opens on the stack after two calls (slide 26)', () => {
		const t = open({ source: EXAMPLE_2_MARKED, step: 2 });
		expect(t).toContain('Step 2 of 11');
		expect(t).toContain('f(3) calls f(2) at (**).');
		expect(t).toContain('Run-time Environments · slides 25–26');
		expect(t).toContain('What is the activation tree for this example?');
	});

	it('opens on the memory layout with heap', () => {
		const t = open({ source: EXAMPLE_2_MARKED, tab: 'memory', step: 2, layout: 38 });
		expect(t).toContain('Memory Layout with Heap');
		expect(t).toContain('.rodata');
		expect(t).toContain('.bss');
	});

	it('opens the alignment calculator on "Hello" (slide 41)', () => {
		const t = open({ source: '', tab: 'alignment', data: '"Hello"', word: 4 });
		expect(t).toContain('8 bytes in 2 words: 5 of data, 3 of padding.');
		expect(t).toContain('Run-time Environments · slide 41');
		const wide = open({ source: '', tab: 'alignment', data: '"Hello"', word: 8 });
		expect(wide).toContain('8 bytes in 1 word: 5 of data, 3 of padding.');
		expect(wide).not.toContain('Run-time Environments · slide 41');
	});

	it('shows the problems of a program with errors', () => {
		const t = open({ source: 'main() : Int { h() };' });
		expect(t).toContain('Unknown method h: the class defines main.');
		expect(t).toContain('The program runs once it has no errors.');
	});
});
