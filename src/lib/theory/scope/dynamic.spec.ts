import { describe, expect, it } from 'vitest';
import * as deck from './deck';
import {
	MAX_DEPTH,
	MAX_EVENTS,
	MAX_LOOP,
	bindingText,
	runDynamic,
	valueText,
	type RunEvent
} from './dynamic';
import { parseProgram } from './parse';
import { resolve } from './resolve';
import { printType } from './types';

function run(src: string) {
	const { program, diagnostics } = parseProgram(src);
	expect(diagnostics).toEqual([]);
	const res = resolve(program!, { source: src });
	return { res, run: runDynamic(program!, res, src) };
}

/** The uses of `name` in the program: each with the declarations it bound to (function, type, values). */
function bindingsOf(src: string, name: string) {
	const { run: r } = run(src);
	return [...r.uses.values()]
		.filter((u) => u.name === name && u.nodeClass === 'VarExpr')
		.map((u) =>
			u.bindings.map((b) => `${b.fn}: ${printType(b.type)} ${name} = ${b.values.join(', ')}`)
		);
}

describe('the dynamic-scoping example of slides 16–17', () => {
	it('prints 10, then hello', () => {
		const { run: r } = run(deck.DYNAMIC_SCOPING);
		expect(r.ran).toBe(true);
		expect(r.output).toBe('10\nhello\n');
		expect(r.notes).toEqual([]);
	});

	it('binds the one use of x in g to two declarations with different types', () => {
		expect(bindingsOf(deck.DYNAMIC_SCOPING, 'x')).toEqual([
			['f1: int x = 10', 'f2: String x = hello']
		]);
	});

	it('has f3’s x no longer active when f2 calls g', () => {
		const { run: r } = run(deck.DYNAMIC_SCOPING);
		const prints = r.events.filter((e) => e.kind === 'print');
		const stacks = (e: RunEvent) =>
			e.stack.map(
				(a) =>
					`${a.fn ?? 'globals'}(${a.bindings
						.filter((b) => b.kind !== 'function')
						.map(bindingText)
						.join(', ')})`
			);
		expect(prints.map(stacks)).toEqual([
			['globals()', 'main()', 'f1(int x = 10)', 'g()'],
			['globals()', 'main()', 'f2(String x = hello)', 'g()']
		]);
		expect(prints[0].stack[0].bindings.map(bindingText)).toEqual([
			'main: () → void',
			'f1: () → void',
			'f2: () → void',
			'f3: () → void',
			'g: () → void'
		]);
		const returned = r.events.find((e) => e.kind === 'return')!;
		expect(returned.stack.map((a) => a.fn)).toEqual([null, 'main', 'f1']);
		const calls = r.events.filter((e) => e.kind === 'call').map((e) => e.kind === 'call' && e.fn);
		expect(calls).toEqual(['main', 'f1', 'g', 'f2', 'f3', 'g']);
	});

	it('finds no declaration of x for g under static scoping (slide 17)', () => {
		const { res } = run(deck.DYNAMIC_SCOPING);
		const x = res.uses.find((u) => u.name === 'x')!;
		expect(x.decl).toBeNull();
	});
});

describe('static and dynamic bindings of one program', () => {
	const src = `int scale = 10;
int scaled (int v) { return v * scale; }
int main () {
  int scale = 2;
  print (scaled (3));
  { double scale = 0.5; print (scaled (4)); }
  print (scaled (5));
  return 0;
}`;

	it('binds scale in scaled to main’s scale, then the block’s, while they are active', () => {
		const { res, run: r } = run(src);
		expect(r.output).toBe('6\n2\n10\n'); // scaled returns an int
		const use = [...r.uses.values()].find((u) => u.name === 'scale')!;
		expect(use.bindings.map((b) => [b.fn, printType(b.type), b.count, b.values])).toEqual([
			['main', 'int', 2, ['2']],
			['main', 'double', 1, ['0.5']]
		]);
		// Statically it is the global.
		const stat = res.uses.find((u) => u.id === use.use)!;
		expect(res.declById.get(stat.decl!)?.level).toBe(0);
	});
});

describe('running statements', () => {
	it('computes values, loops, recursion and printf', () => {
		const src = `int fact (int n) { if (n <= 1) return 1; return n * fact (n - 1); }
void main () {
  int i = 0;
  double sum = 0;
  while (i < 4) { sum = sum + i / 2; i = i + 1; }
  printf ("%d! = %d, sum %.2f, %s %c%%\\n", 5, fact (5), sum, "ok", 'x');
  print (7 / 2, 7.0 / 2, 7 % 3, "a" + 1, i == 4 && !false, -i);
}`;
		const { run: r } = run(src);
		expect(r.output).toBe('5! = 120, sum 2.00, ok x%\n3 3.5 1 a1 true -4\n');
	});

	it('skips an if or a while whose condition has no known value, with a note', () => {
		const src = `void main () {
  int x;
  if (x > 0) print (1);
  while (...) { print (2); }
  print (3);
}`;
		const { run: r } = run(src);
		expect(r.output).toBe('3\n');
		expect(r.notes).toEqual([
			'The if on line 3 is skipped: its condition has no known value.',
			'The while on line 4 is skipped: its condition has no known value.'
		]);
		expect(
			r.events.filter((e) => e.kind === 'skip').map((e) => e.kind === 'skip' && e.what)
		).toEqual(['if', 'while']);
	});

	it('ends a block’s declarations with the block', () => {
		const src = `int x = 1;
void show () { print (x); }
void main () { { int x = 2; show (); } show (); }`;
		expect(run(src).run.output).toBe('2\n1\n');
	});

	it('stops at the caps', () => {
		const deep = run('void f () { f (); }\nvoid main () { f (); }').run;
		expect(deep.notes).toEqual([`The run stops at a call depth of ${MAX_DEPTH}.`]);
		expect(deep.events.at(-1)?.kind).toBe('stop');
		const loop = run('void main () { while (true) { } }').run;
		expect(loop.notes[0]).toBe(
			`The run stops: the while on line 1 turns more than ${MAX_LOOP} times.`
		);
		const busy = run('void main () { int i = 0; while (i < 900) { print (i); i = i + 1; } }').run;
		expect(busy.truncated).toBe(true);
		expect(busy.events).toHaveLength(MAX_EVENTS);
		expect(busy.output.split('\n')).toHaveLength(901);
		expect(busy.notes).toEqual([
			`The trace of the run stops after ${MAX_EVENTS} events; the run goes on to the end without events.`
		]);
	});

	it('needs a main', () => {
		const r = run('void f () { }').run;
		expect(r.ran).toBe(false);
		expect(r.notes).toEqual(['The program has no function main, where the run starts.']);
	});
});

describe('valueText', () => {
	it('writes values as print does', () => {
		expect(valueText({ kind: 'num', type: 'int', v: 10 })).toBe('10');
		expect(valueText({ kind: 'num', type: 'double', v: 30.5 })).toBe('30.5');
		expect(valueText({ kind: 'num', type: 'double', v: 2 })).toBe('2.0');
		expect(valueText({ kind: 'string', v: 'hello' })).toBe('hello');
		expect(valueText({ kind: 'unknown' })).toBe('?');
		expect(
			valueText({ kind: 'array', items: [{ kind: 'bool', v: true }, { kind: 'unknown' }] })
		).toBe('{true, ?}');
	});
});
