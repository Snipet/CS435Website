import { describe, expect, it } from 'vitest';
import { isTypeName, lineOf, scan } from './syntax';

const kinds = (src: string) => scan(src).tokens.map((t) => `${t.kind}:${t.text}`);

describe('scan', () => {
	it('reads the tokens of slide 4', () => {
		expect(kinds('void foo (int a, char* s) { ... }')).toEqual([
			'keyword:void',
			'id:foo',
			'punct:(',
			'keyword:int',
			'id:a',
			'punct:,',
			'keyword:char',
			'punct:*',
			'id:s',
			'punct:)',
			'punct:{',
			'ellipsis:...',
			'punct:}',
			'eof:'
		]);
		expect(kinds('i->val = foo;')).toEqual([
			'id:i',
			'punct:->',
			'id:val',
			'punct:=',
			'id:foo',
			'punct:;',
			'eof:'
		]);
	});

	it('reads numbers, strings, characters and operators', () => {
		const { tokens, diagnostics } = scan(
			'x = 30.5 + 10 * 2e3; s = "a\\n\\"b"; c = \'q\'; k != 0 && !b || a <= b'
		);
		expect(diagnostics).toEqual([]);
		const lit = tokens.filter((t) => ['int', 'double', 'string', 'char'].includes(t.kind));
		expect(lit.map((t) => [t.kind, t.value])).toEqual([
			['double', 30.5],
			['int', 10],
			['double', 2000],
			['string', 'a\n"b'],
			['char', 'q'],
			['int', 0]
		]);
		expect(tokens.filter((t) => t.kind === 'punct').map((t) => t.text)).toContain('!=');
		expect(tokens.filter((t) => t.kind === 'punct').map((t) => t.text)).toContain('<=');
	});

	it('takes … as the placeholder too', () => {
		expect(kinds('while (…) {}')).toContain('ellipsis:…');
	});

	it('skips comments and lists them', () => {
		const src = '// one\nint x; /* two\nlines */ int y;';
		const { tokens, comments } = scan(src);
		expect(tokens.map((t) => t.text)).toEqual(['int', 'x', ';', 'int', 'y', ';', '']);
		expect(comments.map((c) => src.slice(c.start, c.end))).toEqual(['// one', '/* two\nlines */']);
	});

	it('reports characters and literals it cannot read', () => {
		const a = scan('int x = 3 @ 4;');
		expect(a.diagnostics).toEqual([
			expect.objectContaining({ severity: 'error', span: { start: 10, end: 11, source: null } })
		]);
		expect(scan('s = "open').diagnostics[0].message).toMatch(/not closed/);
		expect(scan('/* open').diagnostics[0].message).toMatch(/not closed/);
		expect(scan("c = 'ab';").diagnostics[0].message).toMatch(/one character/);
		expect(scan('x = 3abc;').diagnostics[0].message).toBe('3abc is not a number or a name.');
	});

	it('knows the type names and counts lines', () => {
		expect(['int', 'double', 'float', 'char', 'bool', 'String', 'void'].every(isTypeName)).toBe(
			true
		);
		expect(isTypeName('string')).toBe(false);
		expect(lineOf('a\nb\nc', 0)).toBe(1);
		expect(lineOf('a\nb\nc', 2)).toBe(2);
		expect(lineOf('a\nb\nc', 99)).toBe(3);
	});
});
