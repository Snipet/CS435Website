import { describe, expect, it } from 'vitest';
import { checkProgram, markerText, numberSites, readProgram } from './check';
import { EXAMPLE, EXAMPLE_2, EXAMPLE_2_MARKED, FIBONACCI } from './samples';
import { parseProgram } from './syntax';

/** The error messages of a program, with the text each one points at. */
function problems(text: string) {
	return readProgram(text).diagnostics.map((d) => [
		d.severity,
		d.message,
		d.span ? text.slice(d.span.start, d.span.end) : null
	]);
}

const sitesOf = (text: string) =>
	readProgram(text).sites.map(
		(s) => `${s.marker} ${s.text} in ${s.method}${s.written ? ' (written)' : ''}`
	);

describe('checkProgram', () => {
	it('accepts the examples of the slides', () => {
		for (const text of [EXAMPLE, EXAMPLE_2, EXAMPLE_2_MARKED, FIBONACCI])
			expect(checkProgram(parseProgram(text).program!)).toEqual([]);
	});

	it('reports unknown methods and wrong numbers of arguments', () => {
		const text = 'Class Main {\n  f(x : Int) : Int { h(x) };\n  main() : Int { f(1, 2) };\n}';
		expect(problems(text)).toEqual([
			['error', 'Unknown method h: the class defines f and main.', 'h'],
			['error', 'f takes 1 argument; this call passes 2.', 'f(1, 2)']
		]);
		expect(problems('g() : Int { 1 };\nmain() : Int { g(5) };')).toEqual([
			['error', 'g takes 0 arguments; this call passes 1.', 'g(5)']
		]);
	});

	it('needs a main without parameters', () => {
		expect(problems('f() : Int { 1 };')).toEqual([
			['error', 'There is no method main: the program starts by calling main.', null]
		]);
		expect(problems('main(x : Int) : Int { x };')).toEqual([
			['error', 'main takes no arguments.', 'x']
		]);
	});

	it('reports names defined twice and names that are not parameters', () => {
		expect(
			problems('f(x : Int, x : Int) : Int { y };\nf() : Int { 1 };\nmain() : Int { 1 };')
		).toEqual([
			['error', 'Parameter x of f is declared twice.', 'x'],
			['error', 'Unknown name y: the parameters of f are x.', 'y'],
			['error', 'Method f is defined twice.', 'f']
		]);
		expect(problems('main() : Int { z };')).toEqual([
			['error', 'Unknown name z: main has no parameters.', 'z']
		]);
	});

	it('checks the types Int and Bool', () => {
		const text = [
			'f(b : Bool, s : String) : Int { if 1 then b else 2 fi };',
			'g(x : Int) : Bool { x + true };',
			'h() : Int { f(3, 4) = true };',
			'main() : Int { 1 < 2 };'
		].join('\n');
		// In source order of where each problem starts.
		expect(problems(text)).toEqual([
			['error', 'Unknown type String: the types are Int and Bool.', 'String'],
			[
				'error',
				'The branches of if are Bool and Int; they must have one type.',
				'if 1 then b else 2 fi'
			],
			['error', 'The condition of if is Int; it must be Bool.', '1'],
			['error', 'g returns Bool, but its body is Int.', 'x + true'],
			['error', '+ takes Int operands; the right one is Bool.', 'true'],
			['error', '= compares two values of one type; these are Int and Bool.', 'f(3, 4) = true'],
			['error', 'h returns Int, but its body is Bool.', 'f(3, 4) = true'],
			['error', 'Argument 1 of f is Int; the parameter b is Bool.', '3'],
			['error', 'main returns Int, but its body is Bool.', '1 < 2']
		]);
	});
});

describe('call sites', () => {
	it('keeps the markers of slide 25 where they are written', () => {
		expect(sitesOf(EXAMPLE_2_MARKED)).toEqual([
			'(***) g() in f',
			'(**) f(x - 1) in f (written)',
			'(*) f(3) in main (written)'
		]);
		const [, rec, main] = readProgram(EXAMPLE_2_MARKED).sites;
		expect(EXAMPLE_2_MARKED.slice(rec.markerSpan!.start, rec.markerSpan!.end)).toBe('(**)');
		expect(EXAMPLE_2_MARKED.slice(main.markerSpan!.start, main.markerSpan!.end)).toBe('(*)');
	});

	it('gives unmarked calls the smallest free markers, main’s first, then in source order', () => {
		expect(sitesOf(EXAMPLE)).toEqual(['(***) g() in f', '(*) g() in main', '(**) f() in main']);
		expect(sitesOf(EXAMPLE_2)).toEqual([
			'(**) g() in f',
			'(***) f(x - 1) in f',
			'(*) f(3) in main'
		]);
		expect(sitesOf('f() : Int { 1 };\nmain() : Int { f()(**) + f() };')).toEqual([
			'(**) f() in main (written)',
			'(*) f() in main'
		]);
	});

	it('marks the call before a marker, after its ) or after the ; that follows it', () => {
		expect(sitesOf('f(x : Int) : Int { x };\nmain() : Int { f(f(1)(**))(*) };')).toEqual([
			'(**) f(1) in main (written)',
			'(*) f(f(1)) in main (written)'
		]);
		expect(problems('main() : Int { 1 (*) };')).toEqual([
			['warning', '(*) does not follow a call, so it marks nothing.', '(*)']
		]);
		expect(problems('f() : Int { 1 };\nmain() : Int { (f())(*) };')).toEqual([
			['warning', '(*) does not follow a call, so it marks nothing.', '(*)']
		]);
		expect(problems('f() : Int { 1 };\nmain() : Int { f()(*)(**) };')).toEqual([
			['warning', 'The call f() is already marked (*); (**) is left out.', '(**)']
		]);
	});

	it('refuses one marker on two call sites', () => {
		expect(problems('f() : Int { 1 };\nmain() : Int { { f()(*); f()(*); } };')).toEqual([
			[
				'error',
				'(*) already marks the call f(): every call site has its own return address.',
				'(*)'
			]
		]);
	});

	it('numbers unmarked calls in a given order, around the markers written', () => {
		const sites = readProgram(EXAMPLE_2).sites;
		// The order a run of Example 2 reaches them: f(3), f(x - 1), g().
		expect(numberSites(sites, [2, 1, 0]).map((s) => s.marker)).toEqual(['(***)', '(**)', '(*)']);
		// Calls never reached come after, in their earlier order.
		expect(numberSites(sites, [1]).map((s) => s.marker)).toEqual(['(***)', '(*)', '(**)']);
		const marked = readProgram(EXAMPLE_2_MARKED).sites;
		expect(numberSites(marked, [0]).map((s) => s.marker)).toEqual(['(***)', '(**)', '(*)']);
		expect(markerText(4)).toBe('(****)');
	});
});
