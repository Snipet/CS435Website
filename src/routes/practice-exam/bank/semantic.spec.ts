import { describe, expect, it } from 'vitest';
import type { Question } from '$lib/components/exam/types';
import { hasErrors } from '$lib/theory/diagnostics';
import { analyze } from '$lib/theory/scope/analyze';
import { runDynamic } from '$lib/theory/scope/dynamic';
import type { ExitStep } from '$lib/theory/scope/resolve';
import { lineOf, scan } from '$lib/theory/scope/syntax';
import { printType, type Rules } from '$lib/theory/scope/types';
import { fileProblems, kindCounts } from './check';
import { questions } from './semantic';

describe('practice exam bank: semantic', () => {
	it('has no question with a problem', () => {
		expect(fileProblems(questions, 'semantic')).toEqual([]);
	});

	it('is mostly select-all and fill-in questions, with few multiple choice', () => {
		const counts = kindCounts(questions);
		expect(counts.select).toBeGreaterThanOrEqual(counts.choice * 3);
		expect(counts.select + counts.fill).toBeGreaterThanOrEqual(questions.length * 0.65);
		expect(counts.open).toBeGreaterThanOrEqual(2);
	});
});

/** The question `id`, which must be of kind `kind`. */
function question<K extends Question['kind']>(id: string, kind: K): Extract<Question, { kind: K }> {
	const q = questions.find((x) => x.id === id);
	if (!q || q.kind !== kind) throw new Error(`no ${kind} question ${id}`);
	return q as Extract<Question, { kind: K }>;
}

/** The key of a select-all or multiple-choice question: each option's text with whether it is correct. */
const keyOf = (q: Extract<Question, { kind: 'select' | 'choice' }>): Record<string, boolean> =>
	Object.fromEntries(q.options.map((o) => [o.text, o.correct]));

/** The key of a fill-in question: the answer of each blank, by its label. */
const answersOf = (q: Extract<Question, { kind: 'fill' }>): Record<string, string> =>
	Object.fromEntries(q.blanks.map((b) => [b.label ?? '', b.answer]));

/** The code of a question as the engine reads it. */
const codeOf = (q: Question): string => `${q.code ?? ''}\n`;

/** Both phases on a program that must be free of syntax errors. */
function analyzed(src: string, rules: Rules = 'c') {
	const a = analyze(src, { rules });
	if (!a.program || !a.resolution || !a.types) throw new Error(`syntax error in:\n${src}`);
	return { ...a, program: a.program, resolution: a.resolution, types: a.types };
}

/** The text in the one pair of backticks at the start of an option. */
const quoted = (text: string): string => /^`([^`]*)`/.exec(text)?.[1] ?? '';

describe('semantic: keys the engines compute', () => {
	it('semantic-phase-of-error: the phase that reports each input', () => {
		const q = question('semantic-phase-of-error', 'select');
		// Each option's input, completed to a whole program where the option describes its context.
		const inputs: Record<string, string> = {
			'`int main# 3.14.15`': 'int main# 3.14.15',
			'`int k; float k;` with both declarations in one scope': 'int k; float k;',
			'`int x 3 ;`': 'int x 3 ;',
			'`j = i + q;` where `i` and `j` are declared `int` and `q` has no declaration':
				'int i; int j; void f () { j = i + q; }',
			'`int main { ; }`': 'int main { ; }',
			'`foo (1, 2, 3);` where `foo` is declared with two parameters':
				'void foo (int a, int b) { } void f () { foo (1, 2, 3); }',
			'`break;` in a function body, outside every loop and switch': 'void f () { break; }'
		};
		const phaseOf = (src: string) => {
			if (hasErrors(scan(src).diagnostics)) return 'lexical';
			const a = analyze(src);
			if (!a.program) return 'parsing';
			return hasErrors(a.diagnostics) ? 'semantic' : 'none';
		};
		const phases = Object.fromEntries(
			Object.entries(inputs).map(([text, src]) => [text, phaseOf(src)])
		);
		expect(Object.values(phases).sort()).toEqual([
			'lexical',
			'parsing',
			'parsing',
			'semantic',
			'semantic',
			'semantic',
			'semantic'
		]);
		expect(
			Object.fromEntries(Object.entries(phases).map(([text, p]) => [text, p === 'semantic']))
		).toEqual(keyOf(q));
	});

	it('semantic-two-phase-work: the phase that reports each kind of error', () => {
		const q = question('semantic-two-phase-work', 'select');
		const src = `int k;
int k;
void foo (int a) { }
void run () { q = 1; foo (1, 2); }
`;
		const a = analyzed(src);
		const phase1 = a.resolution.diagnostics.map((d) => d.message).join('\n');
		const phase2 = a.types.diagnostics.map((d) => d.message).join('\n');
		const option = (words: RegExp) => {
			const found = q.options.filter((o) => words.test(o.text));
			expect(found).toHaveLength(1);
			return found[0].correct;
		};
		expect(option(/multiply declared/)).toBe(/multiply declared variable k/.test(phase1));
		expect(option(/undeclared variables/)).toBe(/undeclared variable q/.test(phase1));
		expect(option(/type errors/)).toBe(/foo takes 1 argument/.test(phase1));
		expect(phase2).toMatch(/foo takes 1 argument/);
		// The use nodes are linked in phase 1: the call of foo points to its FunDecl.
		const call = a.resolution.uses.find((u) => u.name === 'foo');
		expect(option(/point to the appropriate/)).toBe(
			a.resolution.declById.get(call?.decl ?? -1)?.nodeClass === 'FunDecl'
		);
		// Phase 1 takes a step for each declaration it enters and for each use in a statement.
		const steps = a.resolution.steps;
		expect(option(/Adding new entries/)).toBe(
			steps.some((s) => s.kind === 'declare' && s.outcome === 'added')
		);
		expect(option(/statements of each scope/)).toBe(steps.some((s) => s.kind === 'use'));
		// The types of the expressions are the result of phase 2, not a part of phase 1's.
		expect(a.types.types.size).toBeGreaterThan(0);
		expect(option(/type of each expression/)).toBe('types' in a.resolution);
	});

	it('semantic-use-nodes-fragment: the nodes phase 1 links to a declaration', () => {
		const q = question('semantic-use-nodes-fragment', 'select');
		const src = codeOf(q);
		const a = analyzed(src);
		expect(a.diagnostics).toEqual([]);
		// Where each option's item starts in the code.
		const at: Record<string, number> = {
			'`int n` in the header of `sq`': src.indexOf('n)'),
			'The `n` to the left of `*` in `return n * n;`': src.indexOf('n * n'),
			'`int a;`': src.indexOf('a;'),
			'The `a` to the left of `=` in `a = sq (3);`': src.indexOf('a = sq'),
			'The literal `3`': src.indexOf('3'),
			'`sq (3)` in `a = sq (3);`': src.indexOf('sq (3)'),
			'`int main () { ... }` as a whole': src.indexOf('main')
		};
		expect(Object.values(at).every((i) => i >= 0)).toBe(true);
		const uses = new Set(a.resolution.uses.map((u) => u.span.start));
		const decls = new Set(a.resolution.declarations.map((d) => d.nameSpan.start));
		expect(Object.fromEntries(Object.entries(at).map(([text, i]) => [text, uses.has(i)]))).toEqual(
			keyOf(q)
		);
		// Every other item but the literal is a declaration node.
		const others = Object.entries(at).filter(([, i]) => !uses.has(i));
		expect(others.filter(([, i]) => !decls.has(i)).map(([text]) => text)).toEqual([
			'The literal `3`'
		]);
		expect(
			a.resolution.uses.map((u) => {
				const d = a.resolution.declById.get(u.decl ?? -1);
				return `${u.nodeClass} ${u.name} → ${d?.nodeClass} ${d?.name}`;
			})
		).toEqual([
			'VarExpr n → ParamDecl n',
			'VarExpr n → ParamDecl n',
			'VarExpr a → VarDecl a',
			'CallExpr sq → FunDecl sq',
			'VarExpr a → VarDecl a'
		]);
	});

	it('semantic-kinds-test-class: the class under the rules of Java and of C-', () => {
		const q = question('semantic-kinds-test-class', 'select');
		const src = codeOf(q);
		const option = (words: RegExp) => {
			const found = q.options.filter((o) => words.test(o.text));
			expect(found).toHaveLength(1);
			return found[0].correct;
		};
		// The prompt: legal Java with the inner declaration left as a comment.
		const java = analyzed(src, 'java');
		expect(java.diagnostics).toEqual([]);
		const uncommented = src.replace('//int Test = 2;', 'int Test = 2;');
		expect(uncommented).not.toBe(src);
		const inner = analyzed(uncommented, 'java').diagnostics.map((d) => d.message);
		expect(option(/comment marks removed/)).toBe(
			inner.length === 1 && /inner scope cannot define a variable of an outer scope/.test(inner[0])
		);
		const cminus = analyzed(src, 'c').diagnostics.map((d) => d.message);
		expect(option(/rule the slides assume for C-/)).toBe(
			cminus.length === 1 && /multiply declared method Test/.test(cminus[0])
		);
		const scopeOf = (nodeClass: string, type: string) =>
			java.resolution.declarations.find(
				(d) => d.nodeClass === nodeClass && printType(d.type) === type
			)?.scope;
		expect(scopeOf('VarDecl', 'int')).toBeDefined();
		expect(scopeOf('VarDecl', 'double')).toBeDefined();
		expect(option(/local variable `double Test` are declared in the same scope/)).toBe(
			scopeOf('VarDecl', 'int') === scopeOf('VarDecl', 'double')
		);
		expect(option(/both declared in the scope of the class/)).toBe(
			scopeOf('VarDecl', 'int') === scopeOf('FunDecl', '() → void')
		);
		// Four legal declarations of Test in three scopes: different scopes are not the only way.
		const tests = java.resolution.declarations.filter((d) => d.name === 'Test' && d.entered);
		expect(tests).toHaveLength(4);
		expect(option(/only if all of its declarations occur in different scopes/)).toBe(
			new Set(tests.map((d) => d.scope)).size === tests.length
		);
		// Not computed: the option on overloading (the engine has none: a second function of
		// a name in one scope is multiply declared under both sets of rules) and the option on
		// the attributes of an entry.
	});

	it('semantic-cminus-redeclarations: the declarations phase 1 does not enter', () => {
		const q = question('semantic-cminus-redeclarations', 'select');
		// The code numbers its lines: the engine reads it without the numbers.
		const src = `${(q.code ?? '')
			.split('\n')
			.map((l) => l.replace(/^\s*\d+ {2}/, ''))
			.join('\n')}\n`;
		const a = analyzed(src);
		const computed = Object.fromEntries(
			q.options.map((o) => {
				const name = /`(?:\w+ )?(\w+)`/.exec(o.text)?.[1];
				const line = Number(/on line (\d+)/.exec(o.text)?.[1]);
				const decls = a.resolution.declarations.filter(
					(d) => d.name === name && lineOf(src, d.nameSpan.start) === line
				);
				expect([o.text, decls.length]).toEqual([o.text, 1]);
				return [o.text, !decls[0].entered];
			})
		);
		expect(computed).toEqual(keyOf(q));
		expect(a.resolution.diagnostics.map((d) => d.message)).toEqual([
			expect.stringMatching(/^multiply declared function total/),
			expect.stringMatching(/^multiply declared variable n/)
		]);
	});

	it('semantic-scope-levels-k: the legal declarations and the levels of slide 14', () => {
		const q = question('semantic-scope-levels-k', 'select');
		const src = codeOf(q);
		// The engine's 'c' rules are those of C- and C++: the most closely nested rule.
		const byRules = { 'C++': analyzed(src, 'c'), Java: analyzed(src, 'java') };
		const declOf = (a: (typeof byRules)['Java'], init: string) => {
			const d = a.resolution.declarations.find(
				(x) => x.nodeClass === 'VarDecl' && src.slice(x.span.start, x.span.end) === `k = ${init}`
			);
			if (!d) throw new Error(`no declaration int k = ${init}`);
			return d;
		};
		const cpp = byRules['C++'];
		const param = cpp.resolution.declarations.find((d) => d.nodeClass === 'ParamDecl');
		const condition = cpp.resolution.uses.find((u) => u.name === 'k');
		const computed = Object.fromEntries(
			q.options.map((o) => {
				const legal = /^`int k = (\d)` is a legal declaration in (C\+\+|Java)\.$/.exec(o.text);
				if (legal) return [o.text, declOf(byRules[legal[2] as 'C++' | 'Java'], legal[1]).entered];
				if (/same nesting level/.test(o.text))
					return [o.text, param?.level === declOf(cpp, '1').level];
				if (/condition `k != 0` matches the declaration `int k = 1`/.test(o.text))
					return [o.text, condition?.decl === declOf(cpp, '1').id];
				throw new Error(`no check for: ${o.text}`);
			})
		);
		expect(computed).toEqual(keyOf(q));
		expect([param?.level, declOf(cpp, '2').level, declOf(cpp, '1').level]).toEqual([1, 1, 2]);
		expect(condition?.decl).toBe(param?.id);
	});

	it('semantic-nest-levels-program: the level of each entry', () => {
		const q = question('semantic-nest-levels-program', 'fill');
		const a = analyzed(codeOf(q));
		expect(a.diagnostics).toEqual([]);
		const decls = a.resolution.declarations;
		const level = (name: string, test: (d: (typeof decls)[number]) => boolean = () => true) => {
			const found = decls.filter((d) => d.name === name && test(d));
			expect([name, found.length]).toEqual([name, 1]);
			return String(found[0].level);
		};
		expect({
			'The function name report': level('report'),
			'The variable j': level('j'),
			'The variable k': level('k'),
			'The n declared double': level('n', (d) => printType(d.type) === 'double'),
			'The n declared in report': level('n', (d) => d.fn === 'report')
		}).toEqual(answersOf(q));
	});

	it('semantic-dynamic-slide-output: the output of slide 16 under dynamic scoping', () => {
		const q = question('semantic-dynamic-slide-output', 'choice');
		const src = codeOf(q);
		// Java's rules, so that main may call the functions declared after it (C- reports those calls).
		const a = analyzed(src, 'java');
		const lines = runDynamic(a.program, a.resolution, src).output.trim().split('\n');
		expect(lines).toHaveLength(2);
		expect(q.options.filter((o) => o.correct).map((o) => o.text)).toEqual([
			`\`${lines[0]}\`, then \`${lines[1]}\``
		]);
		// The option about static scoping: no scope around g declares x.
		expect(a.resolution.uses.find((u) => u.name === 'x')?.decl).toBeNull();
	});

	it('semantic-dynamic-fresh-output: the output under both scoping rules', () => {
		const q = question('semantic-dynamic-fresh-output', 'fill');
		const src = codeOf(q);
		const a = analyzed(src);
		expect(a.diagnostics).toEqual([]);
		const run = runDynamic(a.program, a.resolution, src);
		const printed = run.output.trim().split('\n');
		// Static scoping: phase 1 links the one use of x to one declaration, whose value every print writes.
		const x = a.resolution.uses.filter((u) => u.name === 'x');
		expect(x).toHaveLength(1);
		const decl = a.resolution.declById.get(x[0].decl ?? -1);
		expect([decl?.level, decl?.fn]).toEqual([0, null]);
		const init = /^x = (\d+)$/.exec(src.slice(decl?.span.start, decl?.span.end))?.[1];
		expect(init).toBeDefined();
		expect({
			'Output with static scoping': printed.map(() => init).join(', '),
			'Output with dynamic scoping': printed.join(', ')
		}).toEqual(answersOf(q));
	});

	it('semantic-method1-snapshot: the list of tables after the declarations in the loop', () => {
		const q = question('semantic-method1-snapshot', 'fill');
		const a = analyzed(codeOf(q));
		expect(a.diagnostics).toEqual([]);
		const steps = a.resolution.steps;
		const i = steps.findIndex((s) => s.kind === 'declare' && s.decl.name === 'b');
		// Nothing else is declared in the loop: the next step leaves it.
		expect(steps[i + 1].kind).toBe('exit');
		const { list, level } = steps[i].table;
		const names = (table: (typeof list)[number]) => table.map((e) => e.name).join(', ');
		expect({
			'Number of hash tables in the list': String(list.length),
			'Names in the table at the back of the list (in any order)': names(list[list.length - 1]),
			'Names in the table at the front of the list (in any order)': names(list[0]),
			'Current level number': String(level)
		}).toEqual(answersOf(q));
	});

	it('semantic-method1-probes: the tables looked in for each use', () => {
		const q = question('semantic-method1-probes', 'fill');
		const a = analyzed(codeOf(q));
		expect(a.diagnostics).toEqual([]);
		const tables: Record<string, number> = {};
		const level: Record<string, number | undefined> = {};
		for (const s of a.resolution.steps) {
			if (s.kind !== 'use') continue;
			tables[s.use.name] = s.probes.length;
			level[s.use.name] = s.found?.level;
		}
		expect({
			'Tables looked in for the use of w': String(tables.w),
			'Tables looked in for the use of x': String(tables.x),
			'Tables looked in for the use of y': String(tables.y),
			'Nesting level of the declaration linked to the use of y': String(level.y)
		}).toEqual(answersOf(q));
	});

	it('semantic-function-name-outermost: the use of f in g is found in the outermost table', () => {
		// A written question: no key to compute. These are the facts its rubric argues from.
		const q = question('semantic-function-name-outermost', 'open');
		const steps = analyzed(codeOf(q)).resolution.steps;
		const exitF = steps.find(
			(s): s is ExitStep => s.kind === 'exit' && s.scope.kind === 'function' && s.scope.name === 'f'
		);
		// The table of f's parameters and body goes on exit from that scope, before g.
		expect(exitF?.removed.map((e) => e.name).sort()).toEqual(['a', 'b', 'x']);
		const use = steps.find((s) => s.kind === 'use' && s.use.name === 'f');
		if (use?.kind !== 'use') throw new Error('no use of f');
		expect(steps.indexOf(use)).toBeGreaterThan(steps.indexOf(exitF as ExitStep));
		// The last table (g's scope) first, then the outermost one, where f is.
		expect(use.probes).toHaveLength(2);
		expect(use.found?.level).toBe(0);
		expect(use.table.list[0].map((e) => e.name)).toContain('f');
		expect(use.table.list.flat().map((e) => e.name)).not.toContain('a');
	});

	it('semantic-method2-lists: the lists after the declarations in the inner loop', () => {
		const q = question('semantic-method2-lists', 'fill');
		const a = analyzed(codeOf(q));
		expect(a.diagnostics).toEqual([]);
		const steps = a.resolution.steps;
		const i = steps.findIndex((s) => s.kind === 'declare' && s.decl.name === 't');
		const { hash } = steps[i].table;
		const levels = (name: string) =>
			(hash.find((h) => h.name === name)?.items ?? []).map((e) => e.level).join(', ');
		const exit = steps[i + 1];
		expect(exit.kind).toBe('exit');
		expect({
			'Level numbers of the items on the list of v, first item first': levels('v'),
			'Level numbers of the items on the list of a, first item first': levels('a'),
			'Number of names that have an entry in the hash table': String(hash.length),
			'Number of list items removed on exit from the scope of the inner loop': String(
				(exit as ExitStep).removedItems.length
			)
		}).toEqual(answersOf(q));
	});

	it('semantic-method2-exit-first-item: only a first item can be at the current level', () => {
		// A written question: no key to compute. These are the facts its rubric argues from.
		question('semantic-method2-exit-first-item', 'open');
		const twice = `int v;
void f (int a) {
  int a;
  while (...) { int v; int v; ... }
}
`;
		expect(analyzed(twice).resolution.diagnostics).toHaveLength(2);
		for (const src of [twice, codeOf(question('semantic-method2-lists', 'fill'))]) {
			for (const step of analyzed(src).resolution.steps) {
				for (const { name, items } of step.table.hash) {
					const levels = items.map((e) => e.level);
					// Strictly descending from the front, and nothing above the current level.
					const descending = [...new Set(levels)].sort((x, y) => y - x);
					expect([name, levels]).toEqual([name, descending]);
					expect(levels[0]).toBeLessThanOrEqual(step.table.level);
				}
			}
		}
	});

	it('semantic-call-agreement: the calls phase 2 reports', () => {
		const q = question('semantic-call-agreement', 'select');
		const [fn, decls] = (q.code ?? '').split('\n\n');
		// The prompt's conversions (int to double only) are the engine's under Java's rules;
		// under C and C++ a double also goes to an int and a bool mixes with numbers.
		const computed = Object.fromEntries(
			q.options.map((o) => {
				const src = `${fn.replace('{ ... }', '{ return n; }')}
void run () {
${decls}
${quoted(o.text)};
}
`;
				return [o.text, hasErrors(analyzed(src, 'java').diagnostics)];
			})
		);
		expect(computed).toEqual(keyOf(q));
	});

	it('semantic-type-propagation: the type of each node', () => {
		const q = question('semantic-type-propagation', 'fill');
		// The prompt's declarations and its expression, restated as a program.
		const src = `int sq (int n) { return n * n; }
void run () {
  int i;
  double d;
  bool r;
  r = i / 2 + d < sq (i);
}
`;
		expect(q.prompt).toContain('`i / 2 + d < sq (i)`');
		for (const rules of ['c', 'java'] as const) {
			const a = analyzed(src, rules);
			expect(a.diagnostics).toEqual([]);
			const types: Record<string, string> = {};
			for (const s of a.types.steps)
				if (s.type) types[`Type of ${src.slice(s.span.start, s.span.end)}`] = printType(s.type);
			const labels = Object.keys(answersOf(q));
			expect(Object.fromEntries(labels.map((l) => [l, types[l]]))).toEqual(answersOf(q));
		}
	});

	it('semantic-context-checks: the statements phase 2 reports', () => {
		const q = question('semantic-context-checks', 'select');
		const src = codeOf(q);
		const text = src.split('\n').map((l) => l.trim());
		// The rules of C-, as the prompt has them: phase 1 links the n of `n ();` to the variable.
		// (Under Java's rules the engine keeps methods apart and reports that call in phase 1.)
		const a = analyzed(src, 'c');
		expect(a.resolution.diagnostics).toEqual([]);
		const reported = new Set(
			a.types.diagnostics
				.filter((d) => d.severity === 'error' && d.span)
				.map((d) => lineOf(src, d.span?.start ?? 0))
		);
		const computed = Object.fromEntries(
			q.options.map((o) => {
				const line = text.indexOf(quoted(o.text)) + 1;
				expect([o.text, line > 0]).toEqual([o.text, true]);
				return [o.text, reported.has(line)];
			})
		);
		expect(computed).toEqual(keyOf(q));
	});
});
