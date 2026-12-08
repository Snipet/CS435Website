/**
 * The page as the server renders it, opened on a link (linked-page.ts): the
 * step it opens on, both symbol tables, the phase-2 errors, the dynamic run,
 * and what it shows for a program with syntax errors.
 */
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import * as deck from '$lib/theory/scope/deck';
import {
	isSymbolTableHash,
	stateFromHash,
	type SymbolTableLink
} from '$lib/tools/symbol-table/state';
import { paragraphs, readText } from '../linked-page';
import Page from './+page.svelte';

const page = vi.hoisted(() => ({ state: null as object | null }));
vi.mock('$lib/url-state', async (real) =>
	(await import('../linked-page')).openingOn(await real(), page)
);

/** Text without white space, to compare lists whose items are not spaced. */
const squash = (text: string) => text.replace(/\s+/g, '');

/** The page's HTML, opened on `link` (null: without a hash). */
function open(link: (SymbolTableLink & Record<string, unknown>) | null = null): string {
	if (link) expect(isSymbolTableHash(link)).toBe(true);
	page.state = link && stateFromHash(link as SymbolTableLink);
	return render(Page).body;
}

describe('the symbol-table page', () => {
	it('opens on slide 26: after the declarations inside the while loop, both tables', () => {
		const html = open();
		expect(paragraphs(html, 'title').map(readText)).toEqual([
			'Declare y: VarDecl, variable, at level 2'
		]);
		const text = readText(html);
		// Method 1, back first: [x: int, 2; y: int, 2] → [a: int, 1; …] → [f: (int, int) → void, 0].
		expect(squash(text)).toContain(
			squash(
				'level 2 · back x: int, 2 y: int, 2 → level 1 a: int, 1 b: int, 1 x: double, 1 → level 0 · front f: (int, int) → void, 0'
			)
		);
		// Method 2: x maps to int, 2 → double, 1.
		expect(squash(text)).toContain(squash('x: int, 2 → double, 1 y: int, 2'));
		expect(text).toContain('Semantic Analysis and Symbol Tables · slides 25–30');
		expect(text).toContain('Phase 1: 16 steps, 0 errors; phase 2: 1 step, 1 error.');
	});

	it('shows Method 2 alone when asked', () => {
		const text = readText(open({ source: deck.TABLE_OF_LISTS, impl: 'hash', step: 7 }));
		expect(text).toContain('Method 2: a hash table of lists');
		expect(text).not.toContain('Method 1: a list of hash tables');
		expect(squash(text)).toContain(
			squash('f: int → void, 0 a: int, 1 x: int, 2 → double, 1 y: int, 2')
		);
	});

	it('lists the errors of phase 2 with the steps that find them', () => {
		const html = open({ source: deck.SEMANTIC_ERRORS, view: 'types' });
		const text = readText(html);
		expect(text).toContain('Errors of phase 2');
		expect(text).toContain('foo takes 2 arguments, but the call passes 3.');
		expect(text).toContain('Warning: bar returns int but can reach its end');
	});

	it('runs the dynamic-scoping example of slides 16–17 to its output', () => {
		const text = readText(open({ source: deck.DYNAMIC_SCOPING, view: 'scoping' }));
		expect(text).toContain('main returns: its declarations are no longer active.');
		expect(text).toContain('Output 10 hello');
		expect(text).toContain('1 use binds differently under dynamic scoping.');
		expect(squash(text)).toContain(
			squash('int x in f1 (line 3) = 10 String x in f2 (line 5) = hello')
		);
		expect(text).toContain('Global declarations main: () → void');
	});

	it('waits for a program without syntax errors', () => {
		const text = readText(open({ source: 'int f () { return 1 }' }));
		expect(text).toContain('The analysis runs when the program has no syntax errors.');
		expect(text).toContain('Expected ";" after return but found "}".');
	});
});
