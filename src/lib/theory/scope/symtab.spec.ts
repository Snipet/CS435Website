import { describe, expect, it } from 'vitest';
import {
	ListOfTables,
	TableOfLists,
	entryText,
	itemText,
	namespaceOf,
	type Entry,
	type NameKind
} from './symtab';
import { DOUBLE, INT, VOID } from './types';

let id = 0;
const entry = (name: string, level: number, type = INT, kind: NameKind = 'variable'): Entry => ({
	name,
	type,
	level,
	decl: id++,
	kind,
	namespace: 'name'
});

describe('entries', () => {
	it('print as the slides write them', () => {
		const f = entry('f', 0, { kind: 'function', params: [INT, INT], ret: VOID, variadic: false });
		expect(entryText(f)).toBe('f: (int, int) → void, 0');
		expect(itemText(entry('x', 1, DOUBLE))).toBe('double, 1');
	});

	it('share one namespace in C-, three in Java (slides 9, 20)', () => {
		const kinds: NameKind[] = ['variable', 'parameter', 'field', 'function', 'method', 'class'];
		expect(kinds.map((k) => namespaceOf(k, 'c'))).toEqual(kinds.map(() => 'name'));
		expect(kinds.map((k) => namespaceOf(k, 'java'))).toEqual([
			'variable',
			'variable',
			'variable',
			'method',
			'method',
			'type'
		]);
	});
});

describe('Method 1: a list of hash tables (slides 27–28)', () => {
	it('adds a table on entry, looks in the last for a declaration, in all for a use', () => {
		const t = new ListOfTables();
		expect(t.level).toBe(-1);
		t.enter();
		t.insert(entry('f', 0));
		t.enter();
		const x1 = entry('x', 1, DOUBLE);
		t.insert(x1);
		t.enter();
		expect(t.level).toBe(2);
		expect(t.lookupLast('x', 'name')).toBeNull();
		const x2 = entry('x', 2);
		t.insert(x2);
		expect(t.lookupLast('x', 'name')).toBe(x2);
		expect(t.lookup('x', 'name')).toEqual({ found: x2, probes: [{ level: 2, found: x2 }] });
		const f = t.lookup('f', 'name');
		expect(f.probes.map((p) => [p.level, p.found?.name ?? null])).toEqual([
			[2, null],
			[1, null],
			[0, 'f']
		]);
		expect(t.lookup('q', 'name')).toEqual({
			found: null,
			probes: [
				{ level: 2, found: null },
				{ level: 1, found: null },
				{ level: 0, found: null }
			]
		});
		expect(t.lookup('f', 'name', 1).found).toBeNull();
		expect(t.exit()).toEqual([x2]);
		expect(t.level).toBe(1);
		expect(t.lookup('x', 'name').found).toBe(x1);
		expect(t.snapshot().map((tb) => tb.map(entryText))).toEqual([['f: int, 0'], ['x: double, 1']]);
	});
});

describe('Method 2: a hash table of lists (slides 35–36)', () => {
	it('puts the innermost declaration first and removes the current level on exit', () => {
		const t = new TableOfLists();
		t.enter();
		t.insert(entry('f', 0));
		t.enter();
		t.insert(entry('a', 1));
		t.insert(entry('x', 1, DOUBLE));
		t.enter();
		const x2 = entry('x', 2);
		expect(t.first('x', 'name')?.level).toBe(1);
		t.insert(x2);
		t.insert(entry('y', 2));
		expect(t.first('x', 'name')).toBe(x2);
		expect(t.snapshot().map((r) => `${r.name}: ${r.items.map(itemText).join(' → ')}`)).toEqual([
			'f: int, 0',
			'a: int, 1',
			'x: int, 2 → double, 1',
			'y: int, 2'
		]);
		const out = t.exit();
		expect(out.scanned).toBe(4);
		expect(out.removed.map((e) => e.name)).toEqual(['x', 'y']);
		expect(out.emptied).toEqual(['y']);
		expect(t.level).toBe(1);
		expect(t.snapshot().map((r) => r.name)).toEqual(['f', 'a', 'x']);
		expect(t.first('y', 'name')).toBeNull();
	});

	it('matches the namespace of a lookup under Java', () => {
		const t = new TableOfLists();
		t.enter();
		const field = { ...entry('Test', 0), namespace: 'variable' as const };
		const method = { ...entry('Test', 0), namespace: 'method' as const };
		t.insert(field);
		t.insert(method);
		expect(t.first('Test', 'variable')).toBe(field);
		expect(t.first('Test', 'method')).toBe(method);
		expect(t.first('Test', 'type')).toBeNull();
		expect(t.exit().removed).toEqual([method, field]);
	});
});
