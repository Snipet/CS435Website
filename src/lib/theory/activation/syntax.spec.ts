import { describe, expect, it } from 'vitest';
import { EXAMPLE, EXAMPLE_2, EXAMPLE_2_MARKED, FIBONACCI } from './samples';
import { MAX_NESTING, MAX_SOURCE, lex, parseProgram, type Expr } from './syntax';

/** An expression as text, fully parenthesized. */
function show(e: Expr): string {
	switch (e.kind) {
		case 'int':
		case 'bool':
			return String(e.value);
		case 'var':
			return e.name;
		case 'call':
			return `${e.name}(${e.args.map(show).join(', ')})`;
		case 'if':
			return `if ${show(e.cond)} then ${show(e.then)} else ${show(e.else)} fi`;
		case 'block':
			return `{ ${e.body.map((x) => `${show(x)};`).join(' ')} }`;
		case 'binary':
			return `(${show(e.left)} ${e.op} ${show(e.right)})`;
	}
}

const errors = (text: string) =>
	parseProgram(text).diagnostics.filter((d) => d.severity === 'error');

describe('lex', () => {
	it('sets the markers (*) and (**) apart, after the token they follow', () => {
		const { tokens, markers, diagnostics } = lex('f(x - 1)(**)fi };\n{ f(3); (*) }');
		expect(diagnostics).toEqual([]);
		expect(tokens.map((t) => t.text).join(' ')).toBe('f ( x - 1 ) fi } ; { f ( 3 ) ; } ');
		expect(markers.map((m) => [m.stars, tokens[m.after].text])).toEqual([
			[2, ')'],
			[1, ';']
		]);
		expect(markers[0].span).toEqual({ start: 8, end: 12, source: null });
	});

	it('reads Cool comments, nested, and reports one left open', () => {
		const { tokens, diagnostics } = lex('1 -- two\n(* three (* four *) *) 5 (* six');
		expect(tokens.map((t) => t.text)).toEqual(['1', '5', '']);
		expect(diagnostics).toEqual([
			{
				severity: 'error',
				message: 'This comment is not closed: (* needs a matching *).',
				span: { start: 34, end: 36, source: null }
			}
		]);
	});

	it('reads keywords in any case, but true and false only with a small first letter', () => {
		const { tokens } = lex('Class IF Then fi true tRUE False <= <');
		expect(tokens.map((t) => `${t.kind}:${t.text}`)).toEqual([
			'kw:class',
			'kw:if',
			'kw:then',
			'kw:fi',
			'kw:true',
			'kw:true',
			'id:False',
			'punct:<=',
			'punct:<',
			'eof:'
		]);
	});

	it('reports characters outside the notation', () => {
		expect(lex('1 # 2').diagnostics).toEqual([
			{
				severity: 'error',
				message: 'Unexpected character "#".',
				span: { start: 2, end: 3, source: null }
			}
		]);
	});
});

describe('parseProgram', () => {
	it('reads the examples of slides 14, 15 and 25 as written', () => {
		for (const text of [EXAMPLE, EXAMPLE_2, EXAMPLE_2_MARKED, FIBONACCI]) {
			expect(parseProgram(text).diagnostics).toEqual([]);
		}
		const p = parseProgram(EXAMPLE_2_MARKED).program!;
		expect(p.className).toBe('Main');
		expect(
			p.methods.map(
				(m) =>
					`${m.name}(${m.params.map((x) => `${x.name} : ${x.type}`)}) : ${m.returnType} { ${show(m.body)} }`
			)
		).toEqual([
			'g() : Int { 1 }',
			'f(x : Int) : Int { if (x = 0) then g() else f((x - 1)) fi }',
			'main() : Int { { f(3); } }'
		]);
	});

	it('numbers the calls in source order and keeps the token of each closing parenthesis', () => {
		const r = parseProgram(EXAMPLE);
		expect(r.calls.map((c) => [c.name, c.site])).toEqual([
			['g', 0],
			['g', 1],
			['f', 2]
		]);
		expect(r.callEnds.map((i) => r.tokens[i].text)).toEqual([')', ')', ')']);
		expect(r.calls[0].span).toEqual({ start: 46, end: 49, source: null });
	});

	it('binds * tighter than + and -, and those tighter than = < <=', () => {
		const p = parseProgram('main() : Bool { 1 + 2 * 3 - 4 < 5 * (6 - 7) };').program!;
		expect(show(p.methods[0].body)).toBe('(((1 + (2 * 3)) - 4) < (5 * (6 - 7)))');
	});

	it('reads methods without a class around them', () => {
		const r = parseProgram('main() : Int { 1 };');
		expect(r.diagnostics).toEqual([]);
		expect(r.program).toEqual({
			className: null,
			methods: [expect.objectContaining({ name: 'main' })]
		});
	});

	it('warns about a missing ; after a method and after the last expression of a block', () => {
		const r = parseProgram('Class Main { main() : Int { { 1 } } };');
		expect(r.program).not.toBeNull();
		expect(r.diagnostics.map((d) => [d.severity, d.message])).toEqual([
			['warning', 'In Cool each expression of a block ends with ;.'],
			['warning', 'In Cool each method ends with ; (after the } of main).']
		]);
	});

	it('reports syntax errors with their spans and goes on with the next method', () => {
		const text =
			'Class Main {\n  f() : Int { 1 + };\n  g(x Int) : Int { x };\n  main() : Int { 2 };\n}';
		const r = parseProgram(text);
		expect(r.program).toBeNull();
		expect(r.diagnostics.map((d) => [d.message, text.slice(d.span!.start, d.span!.end)])).toEqual([
			['Expected an expression but found }.', '}'],
			['Expected : and the type of x but found Int.', 'Int']
		]);
	});

	it('names the Cool syntax it does not run', () => {
		expect(errors('main() : Int { let x : Int <- 1 in x };').map((d) => d.message)).toEqual([
			'let is Cool syntax this tool does not run; it runs integers, parameters, calls, if, blocks and + - * = < <=.'
		]);
		expect(errors('main() : Int { x <- 1 };')[0].message).toMatch(/^<- is Cool syntax/);
		expect(errors('main() : Int { 4 / 2 };')[0].message).toMatch(/^\/ is Cool syntax/);
	});

	it('reports chained comparisons, empty blocks, big literals and a stray end', () => {
		expect(errors('main() : Bool { 1 < 2 < 3 };')[0].message).toBe(
			'Comparisons do not chain: put parentheses around one comparison.'
		);
		expect(errors('main() : Int { {} };')[0].message).toBe(
			'A block holds at least one expression.'
		);
		expect(errors('main() : Int { 2147483648 };')[0].message).toBe(
			'2147483648 does not fit in an Int (at most 2147483647).'
		);
		expect(errors('main() : Int { 2147483647 };')).toEqual([]);
		expect(errors('Class Main { main() : Int { 1 }; } x')[0].message).toBe(
			'Only one class: nothing may follow its closing }.'
		);
		expect(errors('Class Main { main() : Int { 1 };')[0].message).toBe(
			'Expected } at the end of the class.'
		);
	});

	it('stops at the nesting and length limits', () => {
		const deep = `main() : Int { ${'('.repeat(MAX_NESTING + 2)}1${')'.repeat(MAX_NESTING + 2)} };`;
		expect(errors(deep)[0].message).toBe(
			`The expression nests more than ${MAX_NESTING} levels deep.`
		);
		const ok = `main() : Int { ${'('.repeat(MAX_NESTING - 2)}1${')'.repeat(MAX_NESTING - 2)} };`;
		expect(errors(ok)).toEqual([]);
		expect(errors(' '.repeat(MAX_SOURCE + 1))[0].message).toBe(
			'The program is longer than 20,000 characters.'
		);
	});
});
