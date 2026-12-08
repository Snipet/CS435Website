/**
 * The two symbol-table implementations of Semantic Analysis and Symbol
 * Tables (slides 24–37). Each entry holds a name, its type and the nesting
 * level of its declaration (slide 24).
 *
 * - Method 1, a list of hash tables (slides 25–30): one table per visible
 *   scope; scope entry adds an empty table to the back of the list, a
 *   declaration looks in the last table only, a use looks in the last table
 *   and then in each prior one, scope exit removes the last table.
 * - Method 2, a hash table of lists (slides 31–37): one table mapping each
 *   name to a list of entries, the most closely enclosing declaration first;
 *   scope entry only increments the level, a declaration compares the level
 *   of the first item with the current level and adds to the front, a use
 *   reads the first item, scope exit removes the first items of the current
 *   level from every list.
 *
 * Both are kept in insertion order, so a table prints the way the slides
 * draw it. Under Java's rules a name can be declared once per kind of name
 * (slides 9–10): entries then carry a namespace and the lookups match it.
 */
import { printType, type Rules, type Type } from './types';

/** The kind of a name (slide 9). */
export type NameKind = 'variable' | 'parameter' | 'function' | 'class' | 'field' | 'method';

/**
 * C- does not allow two declarations of a name in one scope, even for
 * different kinds of names (slide 20): every name is in one namespace. Java
 * keeps variables (fields, locals and parameters), methods and types apart.
 */
export type Namespace = 'name' | 'variable' | 'method' | 'type';

export function namespaceOf(kind: NameKind, rules: Rules): Namespace {
	if (rules === 'c') return 'name';
	if (kind === 'function' || kind === 'method') return 'method';
	if (kind === 'class') return 'type';
	return 'variable';
}

export interface Entry {
	name: string;
	type: Type;
	/** Nesting level of the declaration (0 = global). */
	level: number;
	/** Id of the declaration node. */
	decl: number;
	kind: NameKind;
	namespace: Namespace;
}

/** `x: int, 2`, as in a hash table of Method 1 (slide 26). */
export const entryText = (e: Entry): string => `${e.name}: ${printType(e.type)}, ${e.level}`;

/** `int, 2`, as an item of a list of Method 2 (slide 33). */
export const itemText = (e: Entry): string => `${printType(e.type)}, ${e.level}`;

const matches = (e: Entry, name: string, ns: Namespace) =>
	e.name === name && (ns === 'name' || e.namespace === ns);

/** Both tables at one moment. */
export interface TableState {
	/** The current level number (−1 before the global scope is entered). */
	level: number;
	/** Method 1: `list[0]` is the front (level 0), the last table is the back (the current scope). */
	list: Entry[][];
	/** Method 2: each name with its list, the most closely enclosing entry first. */
	hash: { name: string; items: Entry[] }[];
}

/** One table of Method 1 looked at during a lookup. */
export interface Probe {
	level: number;
	found: Entry | null;
}

/** Method 1: a list of hash tables (slides 25–30). */
export class ListOfTables {
	private tables: Entry[][] = [];

	get level(): number {
		return this.tables.length - 1;
	}

	/** Scope entry: increment the level and add a new empty table to the back of the list. */
	enter(): void {
		this.tables.push([]);
	}

	/** Look up a name in the last table of the list only (for a declaration). */
	lookupLast(name: string, ns: Namespace): Entry | null {
		const last = this.tables[this.tables.length - 1] ?? [];
		return last.find((e) => matches(e, name, ns)) ?? null;
	}

	/**
	 * Look up a name starting in the last table, then in each prior table (for a
	 * use), down to level `downTo`. Returns every table looked at.
	 */
	lookup(name: string, ns: Namespace, downTo = 0): { found: Entry | null; probes: Probe[] } {
		const probes: Probe[] = [];
		for (let i = this.tables.length - 1; i >= downTo; i--) {
			const found = this.tables[i].find((e) => matches(e, name, ns)) ?? null;
			probes.push({ level: i, found });
			if (found) return { found, probes };
		}
		return { found: null, probes };
	}

	/** Add an entry to the last table. */
	insert(e: Entry): void {
		this.tables[this.tables.length - 1].push(e);
	}

	/** Scope exit: remove the last table and decrement the level. Returns its entries. */
	exit(): Entry[] {
		return this.tables.pop() ?? [];
	}

	snapshot(): Entry[][] {
		return this.tables.map((t) => [...t]);
	}
}

/** Method 2: a hash table of lists (slides 31–37). */
export class TableOfLists {
	private lists = new Map<string, Entry[]>();
	level = -1;

	/** Scope entry: increment the level number. */
	enter(): void {
		this.level++;
	}

	/** The first item of a name's list (of the namespace), or null when the name is not in the table. */
	first(name: string, ns: Namespace): Entry | null {
		return this.lists.get(name)?.find((e) => matches(e, name, ns)) ?? null;
	}

	/** Add an entry to the front of its name's list (a new list for a new name). */
	insert(e: Entry): void {
		const list = this.lists.get(e.name);
		if (list) list.unshift(e);
		else this.lists.set(e.name, [e]);
	}

	/**
	 * Scope exit: scan every list, remove its first items while their level is
	 * the current level, drop a name whose list is empty, and decrement the level.
	 */
	exit(): { scanned: number; removed: Entry[]; emptied: string[] } {
		const scanned = this.lists.size;
		const removed: Entry[] = [];
		const emptied: string[] = [];
		for (const [name, list] of [...this.lists]) {
			while (list.length && list[0].level === this.level) removed.push(list.shift()!);
			if (!list.length) {
				this.lists.delete(name);
				emptied.push(name);
			}
		}
		this.level--;
		return { scanned, removed, emptied };
	}

	snapshot(): { name: string; items: Entry[] }[] {
		return [...this.lists].map(([name, items]) => ({ name, items: [...items] }));
	}
}
