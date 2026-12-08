import { describe, expect, it } from 'vitest';
import { readProgram } from './check';
import { MAX_CALLS, MAX_DEPTH, runProgram, type RunOptions } from './run';
import { EXAMPLE, EXAMPLE_2_MARKED, FIBONACCI } from './samples';

function run(text: string, opts?: RunOptions) {
	const read = readProgram(text);
	expect(read.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
	return runProgram(read.program!, read.sites, opts);
}

/** The events as text: `call 0→1 @2`, `return 1 = 1`. */
const events = (text: string) =>
	run(text).events.map((e) => {
		switch (e.kind) {
			case 'start':
				return 'start';
			case 'call':
				return `call ${e.caller}→${e.activation} @${e.site}`;
			case 'return':
				return `return ${e.activation} = ${e.value}`;
			case 'stop':
				return `stop ${e.reason}`;
		}
	});

describe('runProgram', () => {
	it('records a call and a return per activation (slides 14, 17–20)', () => {
		expect(events(EXAMPLE)).toEqual([
			'start',
			'call 0→1 @1',
			'return 1 = 1',
			'call 0→2 @2',
			'call 2→3 @0',
			'return 3 = 1',
			'return 2 = 1',
			'return 0 = 1'
		]);
		const r = run(EXAMPLE);
		expect(r.outcome).toBe('returned');
		expect(r.value).toBe(1);
		expect(r.diagnostics).toEqual([]);
		expect(
			r.activations.map((a) => [
				a.id,
				a.name,
				a.caller,
				a.site,
				a.depth,
				a.children,
				a.start,
				a.end
			])
		).toEqual([
			[0, 'Main', null, null, 0, [1, 2], 0, 7],
			[1, 'g', 0, 1, 1, [], 1, 2],
			[2, 'f', 0, 2, 1, [3], 3, 6],
			[3, 'g', 2, 0, 2, [], 4, 5]
		]);
	});

	it('passes the arguments and keeps each activation’s result (slides 25–29)', () => {
		const r = run(EXAMPLE_2_MARKED);
		expect(r.activations.map((a) => [a.name, a.args, a.result])).toEqual([
			['Main', [], 1],
			['f', [3], 1],
			['f', [2], 1],
			['f', [1], 1],
			['f', [0], 1],
			['g', [], 1]
		]);
		expect(r.activations[2].params).toEqual(['x']);
	});

	it('evaluates arguments left to right before the call', () => {
		const text =
			'id(x : Int) : Int { x };\nadd(a : Int, b : Int) : Int { a + b };\nmain() : Int { add(id(1), id(2)) };';
		const r = run(text);
		expect(r.activations.map((a) => `${a.name}(${a.args})`)).toEqual([
			'Main()',
			'id(1)',
			'id(2)',
			'add(1,2)'
		]);
		expect(r.value).toBe(3);
	});

	it('computes Fibonacci numbers with a branching tree', () => {
		const r = run(FIBONACCI);
		expect(r.value).toBe(3);
		expect(r.activations).toHaveLength(10);
		expect(r.activations[1].children).toEqual([2, 7]);
	});

	it('wraps Ints around at 32 bits and compares Bools', () => {
		expect(run('main() : Int { 2147483647 + 1 };').value).toBe(-2147483648);
		expect(run('main() : Int { 65536 * 65536 + 0 - 1 };').value).toBe(-1);
		expect(run('main() : Bool { (1 < 2) = (2 <= 2) };').value).toBe(true);
		expect(run('main() : Bool { if false then true else 3 < 3 fi };').value).toBe(false);
	});

	it('stops at the call limit and at the depth limit, with a warning', () => {
		expect(MAX_CALLS).toBe(1000);
		expect(MAX_DEPTH).toBe(100);
		const loop = 'f(x : Int) : Int { f(x + 1) };\nmain() : Int { f(0) };';
		const deep = run(loop);
		expect(deep.outcome).toBe('stopped');
		expect(deep.value).toBeNull();
		expect(deep.activations).toHaveLength(MAX_DEPTH);
		expect(deep.events.at(-1)).toEqual({ kind: 'stop', reason: 'depth', activation: 99, site: 0 });
		expect(deep.diagnostics.map((d) => d.message)).toEqual([
			'The run stops with 100 activations on the stack, the limit: f(x + 1) would add one more.'
		]);
		expect(deep.activations.every((a) => a.end === null)).toBe(true);

		const wide = run(
			'g() : Int { 1 };\nf(n : Int) : Int { if n = 0 then 0 else g() + f(n - 1) fi };\nmain() : Int { f(10) };',
			{
				maxCalls: 5
			}
		);
		expect(wide.events.filter((e) => e.kind === 'call')).toHaveLength(5);
		expect(wide.events.at(-1)).toMatchObject({ kind: 'stop', reason: 'calls' });
		expect(wide.diagnostics.map((d) => d.message)).toEqual([
			'The run stops after 5 calls, the limit.'
		]);
	});
});
