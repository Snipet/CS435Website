import { describe, expect, it } from 'vitest';
import { childrenOf, parseProgram } from './parse';
import type { Node } from './ast';
import * as deck from './deck';
import { resolve } from './resolve';
import { MAX_STEPS } from './resolve';
import { typecheck } from './typecheck';
import { printType, type Rules } from './types';

function check(src: string, rules: Rules = 'c') {
	const { program, diagnostics } = parseProgram(src);
	expect(diagnostics).toEqual([]);
	const res = resolve(program!, { rules, source: src });
	return { program: program!, res, tc: typecheck(program!, res, src) };
}

const messages = (src: string, rules: Rules = 'c') =>
	check(src, rules).tc.diagnostics.map((d) => `${d.severity}: ${d.message}`);

/** The rule of the step for the expression written `text`. */
function ruleOf(src: string, text: string, rules: Rules = 'c') {
	const { tc } = check(src, rules);
	const step = tc.steps.find((s) => src.slice(s.span.start, s.span.end) === text);
	return step && `${step.rule}${step.type ? ` : ${printType(step.type)}` : ''}`;
}

describe('the semantic errors of slide 4', () => {
	it('finds the type errors with phase 2 (C and C++)', () => {
		expect(messages(deck.SEMANTIC_ERRORS)).toEqual([
			'warning: Index 6 is out of bounds: f has 3 elements (int[3]).',
			'error: foo takes 2 arguments, but the call passes 3.',
			'error: Argument 2 of foo: int cannot convert to char* (parameter s).',
			'error: break is not inside a loop.',
			'error: Member access on a non-record: -> needs a pointer to a class, but i has type int.',
			'error: foo is a function: it is used here as a value.',
			'error: goto town: there is no label town in bar.',
			'warning: bar returns int but can reach its end without a return statement.'
		]);
	});

	it('takes the first declaration of k: j = i + k is int + int', () => {
		expect(ruleOf(deck.SEMANTIC_ERRORS, 'i + k')).toBe('int + int → int : int');
		expect(ruleOf(deck.SEMANTIC_ERRORS, 'j = i + k')).toBe('int = int → int : int');
	});

	it('makes the missing return an error in Java', () => {
		expect(messages(deck.SEMANTIC_ERRORS, 'java').at(-1)).toBe(
			'error: missing return statement: bar returns int but can reach its end without a return statement.'
		);
	});
});

describe('type propagation (slides 38–39)', () => {
	const src = `void f () {
  int n = 2;
  double d = n + 0.5;
  int m = d;
  bool b = n < d;
  String s = "a" + "b";
}`;

	it('types each expression from the leaves up', () => {
		expect(ruleOf(src, 'n + 0.5')).toBe(
			'int + double → double (the narrower operand is converted, slide 39) : double'
		);
		expect(ruleOf(src, '0.5')).toBe('a double literal : double');
		expect(ruleOf(src, 'n < d')).toBe('int < double → bool : bool');
		expect(ruleOf(src, '"a" + "b"')).toBe('String + String → String : String');
		const { program, tc } = check(src);
		const exprs: Node[] = [];
		const visit = (n: Node) => {
			if (n.kind.endsWith('Expr') || n.kind.endsWith('Lit')) exprs.push(n);
			for (const c of childrenOf(n)) visit(c);
		};
		visit(program);
		expect(exprs.every((e) => tc.types.has((e as { id: number }).id))).toBe(true);
	});

	it('assigns a double to an int in C++, not in Java (slide 39)', () => {
		expect(messages(src)).toEqual([]);
		expect(check(src).tc.steps.find((s) => s.rule.startsWith('initializer of m'))?.rule).toBe(
			'initializer of m: double to int (C and C++ allow a double in a int; Java does not)'
		);
		expect(messages(src, 'java')).toEqual([
			'error: m is int: it cannot be initialized with double.'
		]);
	});
});

describe('expression contexts (slides 40–41)', () => {
	it('needs a bool condition (C and C++ also take a number)', () => {
		const src = 'void f (int n, String s) { while (n) { } if (s) { } if (n > 0) { } }';
		expect(messages(src)).toEqual(['error: The condition of if must be bool, not String.']);
		expect(messages(src, 'java')).toEqual([
			'error: The condition of while must be bool, not int.',
			'error: The condition of if must be bool, not String.'
		]);
	});

	it('allows break and continue only in a loop, and goto only to a label of its function', () => {
		const src = 'void f () { while (true) { break; continue; } again: goto again; continue; }';
		expect(messages(src)).toEqual(['error: continue is not inside a loop.']);
	});

	it('matches return statements with the declared return type', () => {
		const src = `void v () { return 1; }
int i () { return; }
int s () { return "x"; }
double d () { return 1; }
int ok (bool b) { if (b) return 1; else return 2; }`;
		expect(messages(src)).toEqual([
			'error: v returns void: this return cannot have a value.',
			'error: i returns int: this return needs a value.',
			'error: s returns int: it cannot return String.'
		]);
	});

	it('checks calls: callable, number, order and type of the arguments', () => {
		const src = `void f (int a, String s) { }
void g () {
  int x;
  f ("x", 1);
  f (1);
  f (1, "s");
  x ();
}`;
		expect(messages(src)).toEqual([
			'error: Argument 1 of f: String cannot convert to int (parameter a).',
			'error: Argument 2 of f: int cannot convert to String (parameter s).',
			'error: f takes 2 arguments, but the call passes 1.',
			'error: x is not a function: its type is int, and it cannot be called.'
		]);
		expect(ruleOf(src, 'f (1, "s")')).toBe(
			'f: (int, String) → void applied to (int, String) → void : void'
		);
	});

	it('checks operands of unary and binary operators', () => {
		const src = 'void f (int n, String s, bool b) { n = s - 1; b = !n; n = b + 1; n = 7 % 2.0; }';
		expect(messages(src)).toEqual([
			'error: Operand type mismatch: String - int: - takes two numbers.',
			'error: Operand type mismatch: int % double: % takes two integers.'
		]);
		expect(messages(src, 'java')).toEqual([
			'error: Operand type mismatch: String - int: - takes two numbers.',
			'error: Operand type mismatch: ! takes a bool, not int.',
			'error: Operand type mismatch: bool + int: + takes two numbers.',
			'error: Operand type mismatch: int % double: % takes two integers.'
		]);
		expect(ruleOf('void f (String s) { s = s + 1; }', 's + 1', 'java')).toBe(
			'String + int → String (Java joins a String and any value) : String'
		);
	});

	it('needs an l-value on the left of = and a value of a type that converts', () => {
		const src = 'int g () { return 1; }\nvoid f (int n) { g = 1; 1 = n; n = "s"; }';
		expect(messages(src)).toEqual([
			'error: Invalid l-value: g cannot be assigned to.',
			'error: Invalid l-value: 1 cannot be assigned to.',
			'error: Type mismatch: a String cannot be assigned to n (int).'
		]);
	});

	it('checks member access on records and its fields', () => {
		const src = `class P { int x; P* next; }
void f (P p, P* q, int i) {
  i = p.x + q->x + q->next->x;
  i = p.y;
  i = p->x;
  i = q.x;
}`;
		expect(messages(src)).toEqual([
			'error: Undefined field: P has no field y.',
			'error: Member access on a non-record: -> needs a pointer to a class, but p has type P.',
			'error: Member access on a non-record: . needs a class, but q has type P*.'
		]);
		expect(ruleOf(src, 'q->next')).toBe('field next of P: P* : P*');
	});

	it('checks indexes and void declarations', () => {
		const src = 'void f () { int a[2]; double d; void v; a[1] = a[d] + a[2]; d[0] = 1; }';
		expect(messages(src)).toEqual([
			'error: variable v cannot have type void.',
			'error: An index is an int, not double.',
			'warning: Index 2 is out of bounds: a has 2 elements (int[2]).',
			'error: d is not an array: its type is double.'
		]);
	});

	it('records at most MAX_STEPS steps and says so', () => {
		const body = Array.from({ length: MAX_STEPS / 2 }, () => 'x = x;').join('\n');
		const { tc } = check(`void f () { int x;\n${body}\n}`);
		expect(tc.truncated).toBe(true);
		expect(tc.steps).toHaveLength(MAX_STEPS);
		expect(tc.diagnostics).toEqual([
			{
				severity: 'info',
				message: `The trace of phase 2 stops after ${MAX_STEPS} steps; the rest of the program is checked without steps.`
			}
		]);
	});

	it('passes the placeholder ... everywhere', () => {
		expect(messages('int f () { int x = ...; while (...) { ... } x = ... + 1; ... }')).toEqual([]);
	});
});
