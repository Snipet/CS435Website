import { describe, expect, it } from 'vitest';
import * as deck from './deck';
import { parseProgram } from './parse';
import { MAX_STEPS, resolve, type ResolveStep } from './resolve';
import { entryText, itemText, type TableState } from './symtab';
import type { Rules } from './types';

function run(src: string, rules: Rules = 'c') {
	const { program, diagnostics } = parseProgram(src);
	expect(diagnostics).toEqual([]);
	return resolve(program!, { rules, source: src });
}

/** Method 1 as slide 26 draws it: the back (current scope) first, then toward the front. */
const list = (t: TableState) =>
	[...t.list]
		.reverse()
		.map((tb) => `[${tb.map(entryText).join('; ')}]`)
		.join(' → ');
/** Method 2 as slide 33 draws it. */
const hash = (t: TableState) =>
	t.hash.map((r) => `${r.name}: ${r.items.map(itemText).join(' → ')}`);

const label = (s: ResolveStep) =>
	s.kind === 'declare'
		? `declare ${s.decl.name}`
		: s.kind === 'use'
			? `use ${s.use.name}`
			: `${s.kind} ${s.scope.kind}${s.scope.name ? ` ${s.scope.name}` : ''}`;

describe('Method 1 on the example of slides 26–29', () => {
	const r = run(deck.LIST_OF_TABLES);

	it('takes these steps, with these tables after each', () => {
		expect(r.steps.map((s) => [label(s), list(s.table)])).toEqual([
			['enter global', '[]'],
			['declare f', '[f: (int, int) → void, 0]'],
			['enter function f', '[] → [f: (int, int) → void, 0]'],
			['declare a', '[a: int, 1] → [f: (int, int) → void, 0]'],
			['declare b', '[a: int, 1; b: int, 1] → [f: (int, int) → void, 0]'],
			['declare x', '[a: int, 1; b: int, 1; x: double, 1] → [f: (int, int) → void, 0]'],
			['enter block', '[] → [a: int, 1; b: int, 1; x: double, 1] → [f: (int, int) → void, 0]'],
			[
				'declare x',
				'[x: int, 2] → [a: int, 1; b: int, 1; x: double, 1] → [f: (int, int) → void, 0]'
			],
			// Slide 26: after processing the declarations inside the while loop.
			[
				'declare y',
				'[x: int, 2; y: int, 2] → [a: int, 1; b: int, 1; x: double, 1] → [f: (int, int) → void, 0]'
			],
			['exit block', '[a: int, 1; b: int, 1; x: double, 1] → [f: (int, int) → void, 0]'],
			['exit function f', '[f: (int, int) → void, 0]'],
			['declare g', '[f: (int, int) → void, 0; g: () → void, 0]'],
			['enter function g', '[] → [f: (int, int) → void, 0; g: () → void, 0]'],
			['use f', '[] → [f: (int, int) → void, 0; g: () → void, 0]'],
			['exit function g', '[f: (int, int) → void, 0; g: () → void, 0]'],
			['exit global', '']
		]);
		expect(r.diagnostics).toEqual([]);
	});

	it('enters a level per scope and adds a table to the back (slide 27)', () => {
		const enters = r.steps.filter((s) => s.kind === 'enter');
		expect(enters.map((s) => [s.scope.level, s.table.level, s.table.list.length])).toEqual([
			[0, 0, 1],
			[1, 1, 2],
			[2, 2, 3],
			[1, 1, 2]
		]);
		const whileBody = enters[2];
		expect(whileBody.kind === 'enter' && whileBody.scope.owner).toBe('while');
	});

	it('looks a declaration up in the last table only (slide 27)', () => {
		const x2 = r.steps[7];
		expect(x2.kind).toBe('declare');
		if (x2.kind !== 'declare') return;
		expect(x2.outcome).toBe('added');
		expect(x2.inLast).toBeNull();
		// Method 2 sees x's list start with double, 1 (slide 35).
		expect(x2.first && itemText(x2.first)).toBe('double, 1');
	});

	it('finds f in the outermost table when g uses it (slide 29)', () => {
		const use = r.steps[13];
		expect(use.kind).toBe('use');
		if (use.kind !== 'use') return;
		expect(use.probes.map((p) => [p.level, p.found && entryText(p.found)])).toEqual([
			[1, null],
			[0, 'f: (int, int) → void, 0']
		]);
		expect(use.use.nodeClass).toBe('CallExpr');
		expect(r.declById.get(use.use.decl!)?.nodeClass).toBe('FunDecl');
	});

	it('removes the last table on exit (slide 28)', () => {
		const exit = r.steps[9];
		expect(exit.kind === 'exit' && exit.removed.map(entryText)).toEqual(['x: int, 2', 'y: int, 2']);
	});
});

describe('Method 2 on the example of slides 33–37', () => {
	const r = run(deck.TABLE_OF_LISTS);

	it('takes these steps, with these lists after each', () => {
		expect(r.steps.map((s) => [label(s), hash(s.table)])).toEqual([
			['enter global', []],
			['declare f', ['f: int → void, 0']],
			['enter function f', ['f: int → void, 0']],
			['declare a', ['f: int → void, 0', 'a: int, 1']],
			['declare x', ['f: int → void, 0', 'a: int, 1', 'x: double, 1']],
			['enter block', ['f: int → void, 0', 'a: int, 1', 'x: double, 1']],
			['declare x', ['f: int → void, 0', 'a: int, 1', 'x: int, 2 → double, 1']],
			// Slide 33: after processing the declarations inside the while loop.
			['declare y', ['f: int → void, 0', 'a: int, 1', 'x: int, 2 → double, 1', 'y: int, 2']],
			['exit block', ['f: int → void, 0', 'a: int, 1', 'x: double, 1']],
			['declare g', ['f: int → void, 0', 'a: int, 1', 'x: double, 1', 'g: () → void, 1']],
			['enter function g', ['f: int → void, 0', 'a: int, 1', 'x: double, 1', 'g: () → void, 1']],
			['use f', ['f: int → void, 0', 'a: int, 1', 'x: double, 1', 'g: () → void, 1']],
			['exit function g', ['f: int → void, 0', 'a: int, 1', 'x: double, 1', 'g: () → void, 1']],
			['exit function f', ['f: int → void, 0']],
			['exit global', []]
		]);
	});

	it('keeps the level number alone on entry (slide 35)', () => {
		const enter = r.steps[5];
		expect(enter.table.level).toBe(2);
		expect(hash(enter.table)).toEqual(hash(r.steps[4].table));
	});

	it('scans every list on exit and removes the items of the current level (slide 36)', () => {
		const exit = r.steps[8];
		expect(exit.kind).toBe('exit');
		if (exit.kind !== 'exit') return;
		expect(exit.scanned).toBe(4);
		expect(exit.removedItems.map(entryText)).toEqual(['x: int, 2', 'y: int, 2']);
		expect(exit.emptied).toEqual(['y']);
		expect(exit.table.level).toBe(1);
	});

	it('reads the use of f from the first item of its list', () => {
		const use = r.steps[11];
		expect(use.kind === 'use' && use.found && itemText(use.found)).toBe('int → void, 0');
	});
});

describe('scope levels (slides 12–14)', () => {
	it('puts the parameter k and the body’s k in one scope: a multiple declaration', () => {
		const r = run(deck.SCOPE_LEVELS);
		expect(r.scopes.map((s) => [s.kind, s.level])).toEqual([
			['global', 0],
			['function', 1],
			['block', 2]
		]);
		const ks = r.declarations.filter((d) => d.name === 'k');
		expect(ks.map((d) => [d.nodeClass, d.level, d.entered])).toEqual([
			['ParamDecl', 1, true],
			['VarDecl', 1, false],
			['VarDecl', 2, true]
		]);
		expect(r.diagnostics.map((d) => d.message)).toEqual([
			'multiply declared variable k: k is already declared in this scope (level 1, on line 1).'
		]);
		// k != 0 is the parameter.
		expect(r.declById.get(r.uses[0].decl!)?.nodeClass).toBe('ParamDecl');
	});

	it('also refuses the while body’s k in Java: inner scopes cannot define outer variables', () => {
		const r = run(deck.SCOPE_LEVELS, 'java');
		expect(r.diagnostics.map((d) => d.message)).toEqual([
			'multiply declared variable k: k is already declared in this scope (level 1, on line 1).',
			'variable k is already defined in f (Java: an inner scope cannot define a variable of an outer scope).'
		]);
		const step = r.steps.find((s) => s.kind === 'declare' && s.outcome === 'hides');
		expect(step?.kind === 'declare' && step.hidden && entryText(step.hidden)).toBe('k: int, 1');
		expect(step?.kind === 'declare' && step.probes.map((p) => p.level)).toEqual([1]);
	});
});

describe('kinds of names (slides 9–10)', () => {
	it('lets a class, a field, a method and a local share a name in Java', () => {
		const r = run(deck.SCOPING_EXAMPLE, 'java');
		expect(r.diagnostics).toEqual([]);
		expect(r.declarations.map((d) => [d.kind, d.nodeClass, d.level])).toEqual([
			['class', 'ClassDecl', 0],
			['field', 'VarDecl', 1],
			['method', 'FunDecl', 1],
			['variable', 'VarDecl', 2]
		]);
	});

	it('refuses two kinds of one name in one scope in C- (slide 20)', () => {
		const r = run(deck.SCOPING_EXAMPLE);
		expect(r.diagnostics.map((d) => d.message)).toEqual([
			'multiply declared method Test: Test is already declared in this scope (level 1, on line 2).'
		]);
	});
});

describe('use before declaration (slides 18–20)', () => {
	it('lets f use the class members val_ and g, but not the local x (slide 19)', () => {
		for (const rules of ['c', 'java'] as const) {
			const r = run(deck.USE_BEFORE_DECLARED, rules);
			const bound = r.uses.map((u) => [
				u.name,
				u.nodeClass,
				u.decl && r.declById.get(u.decl)?.kind
			]);
			expect(bound).toEqual([
				['val_', 'VarExpr', 'field'],
				['g', 'CallExpr', 'method'],
				['x', 'VarExpr', null]
			]);
			expect(r.diagnostics.map((d) => d.message)).toEqual([
				'undeclared variable x: it is used before its declaration, on line 6.'
			]);
			// Entered with the class, before the bodies (under Java, the class too: the top level).
			const members = r.declarations.filter((d) => d.ahead && d.kind !== 'class');
			expect(members.map((d) => d.name)).toEqual(['f', 'g', 'val_']);
		}
	});

	it('needs a function declared before a call in C-, not in Java', () => {
		const c = run(deck.DYNAMIC_SCOPING);
		expect(c.diagnostics.map((d) => d.message)).toEqual([
			'undeclared function f1: it is used before its declaration, on line 3.',
			'undeclared function f2: it is used before its declaration, on line 5.',
			'undeclared function g: it is used before its declaration, on line 9.',
			'undeclared function f3: it is used before its declaration, on line 7.',
			'undeclared function g: it is used before its declaration, on line 9.',
			'undeclared variable x.'
		]);
		const java = run(deck.DYNAMIC_SCOPING, 'java');
		expect(java.diagnostics.map((d) => d.message)).toEqual(['undeclared variable x.']);
	});
});

describe('the semantic errors of slide 4 found by phase 1', () => {
	it('reports k declared twice and q undeclared', () => {
		const r = run(deck.SEMANTIC_ERRORS);
		expect(r.diagnostics.map((d) => d.message)).toEqual([
			'multiply declared variable k: k is already declared in this scope (level 1, on line 5).',
			'undeclared variable q.'
		]);
		// printf is a library function; foo binds to its FunDecl.
		const printf = r.uses.find((u) => u.name === 'printf')!;
		expect(printf.builtin?.name).toBe('printf');
		const foo = r.uses.filter((u) => u.name === 'foo');
		expect(foo.map((u) => [u.nodeClass, r.declById.get(u.decl!)?.nodeClass])).toEqual([
			['CallExpr', 'FunDecl'],
			['VarExpr', 'FunDecl']
		]);
	});
});

describe('the trace', () => {
	it('links each use to its step and keeps the class members', () => {
		const r = run('class A { int n; int get () { return n; } }');
		const use = r.uses[0];
		expect(r.steps[use.step].kind).toBe('use');
		expect(r.classes.get('A')?.members.get('n')?.[0].kind).toBe('field');
	});

	it('records at most MAX_STEPS steps and still binds every use', () => {
		const body = Array.from({ length: MAX_STEPS / 2 + 10 }, () => 'x = x;').join('\n');
		const r = run(`void f () { int x;\n${body}\n}`);
		expect(r.truncated).toBe(true);
		expect(r.steps).toHaveLength(MAX_STEPS);
		expect(r.uses.every((u) => u.decl !== null)).toBe(true);
		expect(r.diagnostics.at(-1)).toEqual({
			severity: 'info',
			message: `The trace of phase 1 stops after ${MAX_STEPS} steps; the rest of the program is analyzed without steps.`
		});
	});
});
