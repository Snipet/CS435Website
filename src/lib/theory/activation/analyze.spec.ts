import { describe, expect, it } from 'vitest';
import { analyzeProgram } from './analyze';
import { EXAMPLE, EXAMPLE_2, FIBONACCI } from './samples';

const markers = (text: string) =>
	analyzeProgram(text).sites.map((s) => `${s.marker} ${s.text} in ${s.method}`);

describe('analyzeProgram', () => {
	it('numbers unmarked calls in the order the run reaches them (slide 25)', () => {
		expect(markers(EXAMPLE_2)).toEqual([
			'(***) g() in f',
			'(**) f(x - 1) in f',
			'(*) f(3) in main'
		]);
		expect(markers(EXAMPLE)).toEqual(['(***) g() in f', '(*) g() in main', '(**) f() in main']);
		expect(markers(FIBONACCI)).toEqual([
			'(**) fib(n - 1) in fib',
			'(***) fib(n - 2) in fib',
			'(*) fib(4) in main'
		]);
		// A call the run never reaches comes last.
		expect(
			markers('f() : Int { 1 };\ng() : Int { f() };\nmain() : Int { if true then 1 else g() fi };')
		).toEqual(['(**) f() in g', '(*) g() in main']);
	});

	it('does not run a program with errors', () => {
		const a = analyzeProgram('main() : Int { h() };');
		expect(a.program).toBeNull();
		expect(a.run).toBeNull();
		expect(a.sites).toEqual([]);
		expect(a.diagnostics.map((d) => d.message)).toEqual([
			'Unknown method h: the class defines main.'
		]);
	});

	it('adds the run’s warning when it stops', () => {
		const a = analyzeProgram('f() : Int { f() };\nmain() : Int { f() };', { maxDepth: 4 });
		expect(a.run!.outcome).toBe('stopped');
		expect(a.diagnostics.map((d) => [d.severity, d.message])).toEqual([
			[
				'warning',
				'The run stops with 4 activations on the stack, the limit: f() would add one more.'
			]
		]);
	});
});
