/**
 * The page as the server renders it, opened on a link (linked-page.ts): the
 * grammar file, the input, the view and the step the link's state names, and
 * the links to the parsing tools.
 */
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { toolBySlug } from '$lib/tools/registry';
import { DANGLING_ELSE_SPEC, presetState, presets } from '$lib/tools/sdt/presets';
import { CALCULATOR_SPEC, isSdtHash, stateFromHash } from '$lib/tools/sdt/state';
import { paragraphs, readText, toolLinks } from '../linked-page';
import Page from './+page.svelte';

const page = vi.hoisted(() => ({ state: null as object | null }));
vi.mock('$lib/url-state', async (real) =>
	(await import('../linked-page')).openingOn(await real(), page)
);

/** The page's HTML opened on `value` (null: without a hash). */
function html(value: unknown = null): string {
	if (value !== null) expect(isSdtHash(value)).toBe(true);
	page.state = value === null ? null : stateFromHash(value as never);
	return render(Page).body;
}

/** The page opened on `value`, as text: a space between elements, visually hidden text left out. */
function open(value: unknown = null): string {
	const body = html(value).replace(/<span class="visually-hidden[^"]*">[^<]*<\/span>/g, '');
	return readText(body.replace(/</g, ' <'));
}

const preset = (id: string) => presetState(presets.find((p) => p.id === id)!);

describe('the page', () => {
	it('opens on Calculator.yy at its last step (slides 10–11)', () => {
		const t = open();
		expect(t).toContain('Accepted: exp = 11 (9 tokens, 32 LR(1) states).');
		expect(t).toContain('Accept: the input is an exp, and its value is 11.');
		expect(t).toContain('Parsing with Bison · slides 10–11');
	});

	it('opens on a link with only a grammar file and an input, with no preset note', () => {
		const t = open({ spec: CALCULATOR_SPEC, input: '1 + 2 * 3' });
		expect(t).toContain('Accepted: exp = 7 (5 tokens, 32 LR(1) states).');
		expect(t).not.toContain('Parsing with Bison · slides 10–11');
	});

	it('opens on the step the link names', () => {
		const t = open({ ...preset('calculator'), step: 0 });
		expect(t).toContain('Shift ID, with yylval = "x": action[0, ID] = shift 2.');
		expect(t).not.toContain('Accept: the input is an exp');
	});

	it('opens on the result: the tree of slide 14, else with the inner if', () => {
		const t = open({ ...preset('dangling-else'), view: 'result' });
		expect(t).toContain('warning: 1 shift/reduce conflict [-Wconflicts-sr]');
		expect(t).toContain('a shift/reduce conflict is settled with the shift');
		expect(t).toContain('Bottom-up Parsing III · slide 17');
	});

	it('opens on the rules, with rule 0 as bison adds it', () => {
		const t = open({ ...preset('mid-rule'), view: 'rules' });
		expect(t).toContain('$accept: A $end');
		expect(t).toContain('The action in the middle of rule 2, its $2.');
	});

	it('opens on the scanner, with the tokens of the input', () => {
		const t = open({ ...preset('calculator'), view: 'scanner' });
		expect(t).toContain('yylval.value = atoi (yytext); return NUM;');
		expect(t).toContain('yylval.symbol = strdup (yytext); return ID;');
	});

	it('says where the input does not scan, and where the grammar file has errors', () => {
		expect(open({ spec: CALCULATOR_SPEC, input: '1 # 2' })).toContain(
			'The input has characters no token matches'
		);
		expect(open({ spec: '%%\ne : f ;', input: '' })).toContain('The grammar file has errors');
	});

	it('rejects an input that does not parse', () => {
		expect(open({ spec: CALCULATOR_SPEC, input: 'x +', symbols: 'x = 3' })).toContain(
			'Rejected: syntax error (2 tokens, 32 LR(1) states).'
		);
	});
});

describe('links to the parsing tools', () => {
	it('opens the grammar, its tokens and its precedence lines in LR(1) and Conflicts', () => {
		const body = html({ spec: DANGLING_ELSE_SPEC, input: 'if (E1) S1' });
		const [line] = paragraphs(body, 'open-in');
		expect(readText(line)).toBe(
			`Open the grammar in ${toolBySlug('lr1')!.title} or ${toolBySlug('conflicts')!.title}`
		);
		const links = toolLinks(line);
		expect(links.map((l) => l.slug)).toEqual(['lr1', 'conflicts']);
		const grammar = 'S → IF ( E ) S | IF ( E ) S ELSE S | ID\nE → ID';
		expect(links[0].state).toEqual({ grammar, input: 'IF ( ID ) ID' });
		expect(links[1].state).toEqual({ grammar, input: 'IF ( ID ) ID' });
		// The callout on the conflict bison settles by default links to the same state.
		expect(toolLinks(body).filter((l) => l.slug === 'conflicts')).toEqual([
			links[1],
			{ ...links[1], text: `Open the grammar in ${toolBySlug('conflicts')!.title}` }
		]);
	});

	it('brings the precedence lines, and no input when the input does not scan', () => {
		const p = preset('precedence');
		const [line] = paragraphs(html({ ...p, input: '2 #' }), 'open-in');
		const [lr1, conflicts] = toolLinks(line);
		expect(lr1.state).not.toHaveProperty('input');
		expect(conflicts.state).toMatchObject({
			precedence: '%left PLUS_TOKEN MINUS_TOKEN\n%right EXPONENT_TOKEN'
		});
		expect(conflicts.state).not.toHaveProperty('input');
	});

	it('has no line when the grammar file has errors', () => {
		expect(paragraphs(html({ spec: '%%\ne : f ;', input: '' }), 'open-in')).toEqual([]);
	});
});
