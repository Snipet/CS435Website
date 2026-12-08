import { describe, expect, it } from 'vitest';
import { readBison } from '$lib/theory/bison';
import { FOCUS_CLASS, highlightSpec } from './highlight';

/** Each colored piece of the text with its class. */
const pieces = (
	text: string,
	...args: Parameters<typeof highlightSpec> extends [string, ...infer R] ? R : never
) => highlightSpec(text, ...args).map((t) => [text.slice(t.from, t.to), t.className]);

describe('highlightSpec', () => {
	it('colors the declarations and the rules of a grammar file', () => {
		const text = "%token<value> NUM\n%%\nexp : exp '+' NUM | NUM ; // sum";
		expect(pieces(text)).toEqual([
			['%token', 'hl-keyword'],
			['<value>', 'hl-name'],
			['%%', 'hl-special'],
			[':', 'hl-operator'],
			["'+'", 'hl-string'],
			['|', 'hl-operator'],
			[';', 'hl-punct'],
			['// sum', 'hl-comment']
		]);
	});

	it('colors tokens apart from non-terminals once the file is read', () => {
		const text = "%token NUM\n%%\nexp : exp '+' NUM | NUM ;";
		const spec = readBison(text).spec;
		expect(pieces(text, spec).filter(([, c]) => c === 'hl-literal')).toEqual([
			['NUM', 'hl-literal'],
			['NUM', 'hl-literal'],
			['NUM', 'hl-literal']
		]);
		expect(pieces(text).filter(([, c]) => c === 'hl-literal')).toEqual([]);
	});

	it('colors the C code of actions and the prologue', () => {
		const text = '%{\n#include "x.h"\n%}\n%%\ne : \'x\' { $$ = new X ("a", 2); /* c */ } ;';
		expect(pieces(text)).toEqual([
			['%{', 'hl-punct'],
			['#include', 'hl-keyword'],
			['"x.h"', 'hl-string'],
			['%}', 'hl-punct'],
			['%%', 'hl-special'],
			[':', 'hl-operator'],
			["'x'", 'hl-string'],
			['{', 'hl-punct'],
			['$$', 'hl-special'],
			['new', 'hl-keyword'],
			['"a"', 'hl-string'],
			['2', 'hl-number'],
			['/* c */', 'hl-comment'],
			['}', 'hl-punct'],
			[';', 'hl-punct']
		]);
	});

	it('adds the focus class to the places of the current step', () => {
		const text = "%%\ne : 'x' { $$ = 1; } ;";
		const at = text.indexOf('{');
		const focused = highlightSpec(text, null, [{ start: at, end: at + 11, source: null }]).filter(
			(t) => t.className.includes(FOCUS_CLASS)
		);
		expect(focused.map((t) => text.slice(t.from, t.to)).join('')).toBe('{ $$ = 1; }');
		expect(focused.find((t) => text.slice(t.from, t.to) === '$$')?.className).toBe(
			`hl-special ${FOCUS_CLASS}`
		);
	});

	it('copes with a file that is not closed', () => {
		expect(() => highlightSpec('%%\ne : x { $$ = "a')).not.toThrow();
		expect(() => highlightSpec('%{ /*')).not.toThrow();
	});
});
