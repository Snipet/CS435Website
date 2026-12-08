import { describe, expect, it } from 'vitest';
import { analyze } from '$lib/theory/scope/analyze';
import * as deck from '$lib/theory/scope/deck';
import { runDynamic } from '$lib/theory/scope/dynamic';
import type { Rules } from '$lib/theory/scope/types';
import { highlightProgram } from './highlight';
import {
	bindingRows,
	declarationRows,
	eventText,
	hashOps,
	listOps,
	listingLines,
	resolveMarks,
	runMarks,
	sameResolveStep,
	sameTypeStep,
	scopingRows,
	stepErrors,
	stepTitle,
	typeMarks
} from './view';

function load(source: string, rules: Rules = 'c') {
	const a = analyze(source, { rules });
	return { source, res: a.resolution!, types: a.types!, program: a.program! };
}

describe('the steps of slides 26–29 (Method 1) and 33–37 (Method 2)', () => {
	const { source, res } = load(deck.LIST_OF_TABLES);
	const ops = (i: number) => ({
		title: stepTitle(res.steps[i], source, res),
		m1: listOps(res.steps[i], source, res),
		m2: hashOps(res.steps[i], source, res)
	});

	it('enters a scope: a new table for Method 1, a new level number for both', () => {
		expect(ops(6)).toEqual({
			title: 'Enter the while body: level 2',
			m1: {
				lines: [
					'Increment the current level number: now 2.',
					'Add a new empty hash table to the back of the list, for the while body.'
				],
				cost: 'Time to initialize a new, empty hash table: probably proportional to its capacity.'
			},
			m2: { lines: ['Increment the current level number: now 2.'], cost: 'O(1).' }
		});
	});

	it('declares x in the while body: the last table, the front of x’s list', () => {
		expect(ops(7)).toEqual({
			title: 'Declare x: VarDecl, variable, at level 2',
			m1: {
				lines: [
					'Look up x in the last table in the list (level 2): not there.',
					'Add x: int, 2 to the last table.'
				],
				cost: 'Expected O(1) time.'
			},
			m2: {
				lines: [
					'Look up x: found; the first item of its list is double, 1.',
					'Level 1 ≠ the current level 2: add int, 2 to the front of x’s list.'
				],
				cost: 'Expected O(1) time.'
			}
		});
	});

	it('exits the while body: the last table goes; Method 2 scans every list', () => {
		expect(ops(9)).toEqual({
			title: 'Exit the while body: back to level 1',
			m1: {
				lines: [
					'Remove the last table from the list: x: int, 2; y: int, 2.',
					'Decrement the current level number: now 1.'
				],
				cost: 'O(1), if memory deallocation is ignored.'
			},
			m2: {
				lines: [
					'Scan all 5 lists in the table, looking at the first item on each.',
					'Remove the items of level 2: x: int, 2; y: int, 2.',
					'y has an empty list now and leaves the table.',
					'Decrement the current level number: now 1.'
				],
				cost: 'Proportional to the number of names in the symbol table (5).'
			}
		});
	});

	it('looks up the use of f in g: the last table, then each prior one', () => {
		expect(ops(13)).toEqual({
			title: 'Use of f: CallExpr, bound to the FunDecl on line 1',
			m1: {
				lines: [
					'Look up f in the last table (level 1): not there.',
					'Look up f in the table of level 0: found f: (int, int) → void, 0.',
					'Link the CallExpr to the FunDecl of f on line 1.'
				],
				cost: 'Looked in 2 tables; the worst case is O(depth of nesting).'
			},
			m2: {
				lines: [
					'Look up f: found; the first item of its list is (int, int) → void, 0.',
					'Link the CallExpr to the FunDecl of f on line 1.'
				],
				cost: 'Expected O(1) time.'
			}
		});
	});

	it('scans the one list left', () => {
		const t = load(deck.TABLE_OF_LISTS);
		const last = t.res.steps.at(-1)!;
		expect(stepTitle(last, t.source, t.res)).toBe('Exit the global scope: every use is linked');
		expect(hashOps(last, t.source, t.res).lines[0]).toBe(
			'Scan the one list in the table, looking at its first item.'
		);
	});

	it('marks the declaration, the use and what it binds to', () => {
		const text = (i: number) =>
			resolveMarks(res.steps[i], res).map((m) => [source.slice(m.start, m.end), m.tone, m.label]);
		expect(text(7)).toEqual([['x', 'accept', 'declaration']]);
		expect(text(13)).toEqual([
			['f', 'accept', 'its declaration'],
			['f', 'active', 'use']
		]);
		expect(text(6)).toEqual([['{ int x, y; ... }', 'info', 'the while body']]);
	});

	it('lists the uses linked and the declarations processed so far', () => {
		expect(bindingRows(res, 12, source)).toEqual([]);
		const rows = bindingRows(res, 13, source);
		expect(rows.map((r) => [r.line, r.use.name, r.use.nodeClass, r.target, r.declLine])).toEqual([
			[5, 'f', 'CallExpr', 'FunDecl f: (int, int) → void, 0', 1]
		]);
		expect(declarationRows(res, 8).map((d) => `${d.name} ${d.nodeClass} ${d.level}`)).toEqual([
			'f FunDecl 0',
			'a ParamDecl 1',
			'b ParamDecl 1',
			'x VarDecl 1',
			'x VarDecl 2',
			'y VarDecl 2'
		]);
	});
});

describe('multiply declared and undeclared names', () => {
	it('explains the error on each implementation (slides 27, 35)', () => {
		const { source, res } = load(deck.SCOPE_LEVELS);
		const i = res.steps.findIndex((s) => s.kind === 'declare' && s.outcome === 'multiple');
		const step = res.steps[i];
		expect(stepTitle(step, source, res)).toBe(
			'Declare k: VarDecl, variable, at level 1: multiply declared'
		);
		expect(listOps(step, source, res).lines).toEqual([
			'Look up k in the last table in the list (level 1): k: int, 1 is there.',
			'Issue a "multiply declared variable" error; k is not added.'
		]);
		expect(hashOps(step, source, res).lines).toEqual([
			'Look up k: found; the first item of its list is int, 1.',
			'Level 1 = the current level: issue a "multiply declared variable" error.'
		]);
		expect(resolveMarks(step, res).map((m) => [m.tone, m.label])).toEqual([
			['muted', 'earlier declaration'],
			['reject', 'refused declaration']
		]);
		expect(stepErrors(res.steps)).toEqual([{ step: i, diagnostic: step.diagnostics[0] }]);
	});

	it('names the later declaration of a name used before it (slide 19)', () => {
		const { source, res } = load(deck.USE_BEFORE_DECLARED);
		const step = res.steps[9];
		expect(listOps(step, source, res).lines.at(-1)).toBe(
			'In no table: issue an "undeclared variable" error (x is declared later, on line 6).'
		);
		expect(resolveMarks(step, res).map((m) => m.label)).toEqual([
			'later declaration',
			'undeclared use'
		]);
	});
});

describe('the same step under other rules', () => {
	it('finds the declaration, use or scope of a step in the other trace', () => {
		const c = load(deck.SCOPE_LEVELS, 'c');
		const j = load(deck.SCOPE_LEVELS, 'java');
		for (let i = 0; i < c.res.steps.length; i++) {
			const k = sameResolveStep(c.res.steps, i, j.res.steps);
			expect(k, `step ${i}`).not.toBeNull();
			expect(stepTitle(j.res.steps[k!], j.source, j.res).split(':')[0]).toBe(
				stepTitle(c.res.steps[i], c.source, c.res).split(':')[0]
			);
		}
		expect(sameResolveStep(c.res.steps, null, j.res.steps)).toBeNull();
		const t = sameTypeStep(c.types.steps, 2, j.types.steps)!;
		expect(j.types.steps[t].node).toBe(c.types.steps[2].node);
	});
});

describe('phase 2', () => {
	it('marks the expression checked and the errors it finds', () => {
		const { types, source } = load(deck.SEMANTIC_ERRORS);
		const step = types.steps.find((s) => s.nodeClass === 'CallExpr' && s.diagnostics.length)!;
		expect(typeMarks(step).map((m) => [source.slice(m.start, m.end), m.tone])).toEqual([
			['foo (f[6], 10, j)', 'reject'],
			// Too many arguments; the second one does not convert to char*.
			['foo', 'reject'],
			['10', 'reject']
		]);
		expect(stepErrors(types.steps).map((e) => e.diagnostic)).toEqual(types.diagnostics);
	});
});

describe('static and dynamic scoping (slides 15–17)', () => {
	const { source, res, program } = load(deck.DYNAMIC_SCOPING, 'java');
	const run = runDynamic(program, res, source);

	it('describes each event of the run', () => {
		const text = run.events.map((e) => eventText(e, source, res));
		expect(text.slice(0, 10)).toEqual([
			'The global declarations are made; main is called next.',
			'Call main: its declarations become active as it runs.',
			'Call of f1: the most recent active declaration is the function f1 (line 3).',
			'Call f1: its declarations become active as it runs.',
			'Variable int x = 10 is now active (VarDecl, line 3).',
			'Call of g: the most recent active declaration is the function g (line 9).',
			'Call g: its declarations become active as it runs.',
			'Call of print: a library function.',
			'Use of x: the most recent active declaration is int x in f1 (line 3), value 10.',
			'Output: "10".'
		]);
		expect(text).toContain(
			'Use of x: the most recent active declaration is String x in f2 (line 5), value hello.'
		);
		expect(text.at(-1)).toBe('main returns: its declarations are no longer active.');
	});

	it('marks the use and the active declaration it binds to', () => {
		const use = run.events.find((e) => e.kind === 'use' && e.name === 'x')!;
		expect(runMarks(use, res).map((m) => [source.slice(m.start, m.end), m.label])).toEqual([
			['x', 'active declaration'],
			['x', 'use']
		]);
	});

	it('sets the use of x in g, undeclared statically, beside its two dynamic bindings', () => {
		const rows = scopingRows(res, run, source);
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			name: 'x',
			line: 9,
			fn: 'g',
			static: null,
			unbound: 0,
			reached: true,
			differs: true
		});
		expect(rows[0].dynamic.map((b) => [b.type, b.fn, b.count, b.values])).toEqual([
			['int', 'f1', 1, ['10']],
			['String', 'f2', 1, ['hello']]
		]);
	});

	it('marks uses that never run', () => {
		const p = load('int x;\nvoid f () { x = 1; }\nvoid main () { }');
		const r = scopingRows(p.res, runDynamic(p.program, p.res, p.source), p.source);
		expect(r.map((row) => [row.name, row.reached, row.differs])).toEqual([['x', false, false]]);
	});
});

describe('listingLines', () => {
	it('splits the lines where marks start and end, the later mark on top', () => {
		const lines = listingLines('int x;\nx = 1;\n', [
			{ start: 4, end: 5, tone: 'accept', label: 'declaration' },
			{ start: 7, end: 13, tone: 'info', label: 'statement' },
			{ start: 7, end: 8, tone: 'active', label: 'use' }
		]);
		expect(
			lines.map((l) => [l.number, l.start, l.segments.map((s) => [s.text, s.mark?.label ?? null])])
		).toEqual([
			[
				1,
				0,
				[
					['int ', null],
					['x', 'declaration'],
					[';', null]
				]
			],
			[
				2,
				7,
				[
					['x', 'use'],
					[' = 1;', 'statement']
				]
			]
		]);
	});
});

describe('highlightProgram', () => {
	it('colors keywords, numbers, strings, comments and ...', () => {
		const src = 'int x = 1; // one\nString s = "a"; ...';
		expect(highlightProgram(src).map((t) => [src.slice(t.from, t.to), t.className])).toEqual([
			['int', 'hl-keyword'],
			['1', 'hl-number'],
			['// one', 'hl-comment'],
			['String', 'hl-keyword'],
			['"a"', 'hl-string'],
			['...', 'hl-special']
		]);
	});
});
