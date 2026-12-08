import { describe, expect, it } from 'vitest';
import { analyzeProgram } from '$lib/theory/activation/analyze';
import { EXAMPLE, EXAMPLE_2_MARKED, FIBONACCI } from '$lib/theory/activation/samples';
import { stackAt } from '$lib/theory/activation/steps';
import {
	SITE_CLASS,
	arText,
	highlightSource,
	outcomeLine,
	siteAt,
	siteList,
	treeView
} from './view';

function load(text: string) {
	const a = analyzeProgram(text);
	expect(a.diagnostics).toEqual([]);
	return { run: a.run!, sites: a.sites };
}

/** The highlighted pieces of `text`: `[piece, classes]`. */
const pieces = (text: string, mark: { start: number; end: number } | null = null) =>
	highlightSource(text, mark).map((t) => [text.slice(t.from, t.to), t.className]);

describe('highlightSource', () => {
	it('colors keywords, types, numbers, operators and markers', () => {
		expect(pieces('f(x : Int) : Int { if x < 2 then 1 else f(x - 1) (**) fi }')).toEqual([
			['(', 'hl-punct'],
			[':', 'hl-punct'],
			['Int', 'hl-name'],
			[')', 'hl-punct'],
			[':', 'hl-punct'],
			['Int', 'hl-name'],
			['{', 'hl-punct'],
			['if', 'hl-keyword'],
			['<', 'hl-operator'],
			['2', 'hl-number'],
			['then', 'hl-keyword'],
			['1', 'hl-number'],
			['else', 'hl-keyword'],
			['(', 'hl-punct'],
			['-', 'hl-operator'],
			['1', 'hl-number'],
			[')', 'hl-punct'],
			['(**)', 'hl-special'],
			['fi', 'hl-keyword'],
			['}', 'hl-punct']
		]);
	});

	it('colors comments, nested ones too, but not markers', () => {
		expect(pieces('1 -- one\n(* a (* b *) c *) (*) (* open')).toEqual([
			['1', 'hl-number'],
			['-- one', 'hl-comment'],
			['(* a (* b *) c *)', 'hl-comment'],
			['(*)', 'hl-special'],
			['(* open', 'hl-comment']
		]);
	});

	it('marks the call site of the step shown', () => {
		expect(pieces('f(3) (*)', { start: 0, end: 4 })).toEqual([
			['f', SITE_CLASS],
			['(', `hl-punct ${SITE_CLASS}`],
			['3', `hl-number ${SITE_CLASS}`],
			[')', `hl-punct ${SITE_CLASS}`],
			['(*)', 'hl-special']
		]);
	});
});

describe('the run as the page shows it', () => {
	it('names the call site of each step', () => {
		const { run, sites } = load(EXAMPLE);
		expect(run.events.map((_, i) => siteAt(run, i))).toEqual([null, 1, 1, 2, 0, 0, 2, null]);
		expect(siteAt(run, 99)).toBeNull();
		expect(siteList(sites).map((s) => `${s.marker} ${s.text} in ${s.method}`)).toEqual([
			'(*) g() in main',
			'(**) f() in main',
			'(***) g() in f'
		]);
	});

	it('draws the activation tree of slide 20 with the running activation marked', () => {
		const { run } = load(EXAMPLE);
		const v = treeView(run, 4, false);
		const labels = (n: typeof v.tree): string =>
			n.children.length ? `${n.symbol}(${n.children.map(labels).join(', ')})` : n.symbol;
		expect(labels(v.tree)).toBe('Main(g, f(g))');
		expect(v.highlight).toEqual({ current: [[1, 0]], matched: [], dim: [[0]] });
		expect(v.reveal).toEqual([1, 0]);
		expect([...v.ids]).toEqual([
			['', 0],
			['0', 1],
			['1', 2],
			['1.0', 3]
		]);
		// The return of g: f runs again, and g has just returned.
		const r = treeView(run, 5, true);
		expect(labels(r.tree)).toBe('Main(g(), f()(g()))');
		expect(r.highlight).toEqual({ current: [[1]], matched: [[1, 0]], dim: [[0]] });
		expect(r.reveal).toEqual([1]);
	});

	it('says how the run ends', () => {
		expect(outcomeLine(load(EXAMPLE).run)).toBe(
			'main returns 1: 3 calls, at most 3 ARs on the stack.'
		);
		expect(outcomeLine(load(FIBONACCI).run)).toBe(
			'main returns 3: 9 calls, at most 5 ARs on the stack.'
		);
		const loop = analyzeProgram('f(x : Int) : Int { f(x + 1) };\nmain() : Int { f(0) };');
		expect(outcomeLine(loop.run!)).toBe('Stopped: 99 calls, at most 100 ARs on the stack.');
		expect(outcomeLine(load('main() : Int { 7 };').run)).toBe(
			'main returns 7: 0 calls, at most 1 AR on the stack.'
		);
	});

	it('reads an AR out for screen readers', () => {
		const { run, sites } = load(EXAMPLE_2_MARKED);
		const [main, f3, f2] = stackAt(run, sites, 2);
		expect(arText(run, main)).toBe('Main');
		expect(arText(run, f3)).toBe(
			'f(3): result not yet known, argument x = 3, control link to Main, return address (*)'
		);
		expect(arText(run, f2)).toBe(
			'f(2): result not yet known, argument x = 2, control link to f(3), return address (**)'
		);
		const popped = stackAt(run, sites, 9)[2];
		expect(arText(run, popped)).toBe(
			'f(2): result 1, argument x = 2, control link to f(3), return address (**)'
		);
	});
});
