import { describe, expect, it } from 'vitest';
import { matches } from '$lib/components/exam/match';
import type { Question } from '$lib/components/exam/types';
import {
	augment,
	handlesFromParse,
	lr1Automaton,
	lrClosure,
	lrParse,
	lrTable,
	lrTransition,
	mergeItems,
	parseGrammar,
	printConfiguration,
	printItem,
	printProduction,
	recognizes,
	shiftReduceRows,
	tokenizeInput,
	type Augmented,
	type Grammar,
	type LrAction,
	type LrAutomaton,
	type LrItem,
	type LrTable,
	type PrecedenceDeclaration
} from '$lib/theory/grammar';
import { fileProblems, kindCounts } from './check';
import { questions } from './bottom-up';

describe('practice exam bank: bottom-up', () => {
	it('has no question with a problem', () => {
		expect(fileProblems(questions, 'bottom-up')).toEqual([]);
	});

	it('is mostly select-all and fill-in questions, with few multiple choice', () => {
		const counts = kindCounts(questions);
		expect(counts.select).toBeGreaterThanOrEqual(counts.choice * 3);
		expect(counts.select + counts.fill).toBeGreaterThanOrEqual(questions.length * 0.65);
		expect(counts.open).toBeGreaterThanOrEqual(2);
	});
});

/** The question with this id, which is of this kind. */
function question<K extends Question['kind']>(id: string, kind: K): Extract<Question, { kind: K }> {
	const q = questions.find((x) => x.id === id);
	if (!q || q.kind !== kind) throw new Error(`${id} is not a ${kind} question of the file`);
	return q as Extract<Question, { kind: K }>;
}

/** The key of a select-all or multiple-choice question, option by option. */
const keyOf = (q: Extract<Question, { kind: 'select' | 'choice' }>): boolean[] =>
	q.options.map((o) => o.correct);

/** A grammar that the engine reads without an error or a warning. */
function grammarOf(text: string): Grammar {
	const { grammar, diagnostics } = parseGrammar(text);
	expect(diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
	if (!grammar) throw new Error(`not a grammar: ${text}`);
	return grammar;
}

/** The tokens of a string of terminals of `g`. */
function tokensOf(g: Grammar, text: string): string[] {
	const { tokens, diagnostics } = tokenizeInput(text, g.terminals);
	expect(diagnostics).toEqual([]);
	return tokens;
}

/** What `pattern` finds in a text: its groups, of which there must be some. */
function found(text: string, pattern: RegExp): string[] {
	const m = pattern.exec(text);
	if (!m) throw new Error(`${pattern} does not match: ${text}`);
	return m.slice(1);
}

/** Everything a text writes between backticks, in order. */
const quotedIn = (text: string): string[] => [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]);

const written = (symbols: readonly string[]): string => symbols.join(' ');
const unmarked = (text: string): string => text.replaceAll('`', '').trim();
/** A text without backticks and spaces: items are compared this way, wherever the dot is spaced. */
const squashed = (text: string): string => text.replace(/[`\s]/g, '');

/** The item a text writes, with or without brackets: `[E → E + ( • E ), +]`. */
function itemOf(aug: Augmented, text: string): LrItem {
	const [lhs, right, lookahead] = found(unmarked(text), /^\[?\s*(\S+)\s*→\s*(.*),\s*(\S+?)\s*\]?$/);
	const symbols = right.trim().split(/\s+/);
	const dot = symbols.indexOf('•');
	const rhs = symbols.filter((s) => s !== '•');
	const p = aug.productions.find((x) => x.lhs === lhs && written(x.rhs) === written(rhs));
	if (!p || dot < 0) throw new Error(`not an item of the grammar: ${text}`);
	return { production: p.id, dot, lookahead };
}

/** Items one by one, bracketed and without spaces: `[E→•int,$]`. */
const bracketed = (aug: Augmented, items: readonly LrItem[]): string[] =>
	items.map((i) => squashed(printItem(aug, i, { brackets: true })));

/** Items as a state box lists them, those that differ only in the lookahead on one line: `E→•int,$/+`. */
const boxed = (aug: Augmented, items: readonly LrItem[]): string[] =>
	mergeItems(items).map((m) => squashed(printItem(aug, m)));

/** The LR(1) automaton and table of a grammar, built whole. */
function lr1Of(
	g: Grammar,
	precedence?: readonly PrecedenceDeclaration[]
): { automaton: LrAutomaton; table: LrTable; aug: Augmented } {
	const automaton = lr1Automaton(g);
	expect(automaton.truncated).toBe(false);
	return { automaton, table: lrTable(automaton, { precedence }), aug: automaton.augmented };
}

/** The state the DFA is in after reading the symbols from state 0. */
function stateAfter(a: LrAutomaton, symbols: readonly string[]): number {
	let state = 0;
	for (const symbol of symbols) {
		const edge = a.states[state].transitions.find((t) => t.symbol === symbol);
		if (!edge) throw new Error(`state ${state} has no transition on ${symbol}`);
		state = edge.to;
	}
	return state;
}

/** action[state, terminal]; null is a blank entry. */
function actionAt(t: LrTable, state: number, terminal: string): LrAction | null {
	const column = t.terminals.indexOf(terminal);
	if (column < 0) throw new Error(`${terminal} is not a column of the action table`);
	return t.action[state][column];
}

/** Goto[state, nonterminal]; null is a blank entry. */
function gotoAt(t: LrTable, state: number, nonterminal: string): number | null {
	const column = t.nonterminals.indexOf(nonterminal);
	if (column < 0) throw new Error(`${nonterminal} is not a column of the goto table`);
	return t.goto[state][column];
}

/** A table entry as the code block of a question writes it: `s4`, `r S→aSb`, `accept`, nothing. */
function cellOf(t: LrTable, action: LrAction | null): string {
	if (action === null) return '';
	if (action.kind === 'shift') return `s${action.state}`;
	if (action.kind === 'reduce') {
		const p = t.augmented.productions[action.production];
		return `r ${p.lhs}→${p.rhs.join('')}`;
	}
	return action.kind;
}

/**
 * Whether a statement about one row of a table holds. The statements read
 * "The action on `a` is a shift.", "… is a reduction with `A → ε`.",
 * "… is accept.", "… is blank, although …", "The goto entry for `B` is a
 * state." and "The goto entries for `S` and for `A` are both states."
 */
function rowClaim(t: LrTable, state: number, text: string): boolean {
	const symbols = quotedIn(text);
	if (/^The goto entr(y|ies) for /.test(text))
		return symbols.every((n) => gotoAt(t, state, n) !== null);
	const [what] = found(text, /^The action on `[^`]+` is (a shift|a reduction with|accept|blank)\b/);
	const action = actionAt(t, state, symbols[0]);
	switch (what) {
		case 'a shift':
			return action?.kind === 'shift';
		case 'accept':
			return action?.kind === 'accept';
		case 'blank':
			return action === null;
		default:
			return (
				action?.kind === 'reduce' &&
				printProduction(t.augmented.productions[action.production]) === symbols[1]
			);
	}
}

/**
 * The cells of a table drawn in a code block, row by row: a column starts
 * where its heading stands and ends where the next heading starts.
 */
function drawnTable(lines: readonly string[]): { heads: string[]; rows: string[][] } {
	const [head, ...body] = lines;
	const columns = [...head.matchAll(/[^\s|]+/g)].map((m) => ({ name: m[0], at: m.index }));
	return {
		heads: columns.map((c) => c.name),
		rows: body.map((line) =>
			columns.map((c, k) =>
				line
					.slice(c.at, columns[k + 1]?.at)
					.replaceAll('|', '')
					.trim()
			)
		)
	};
}

describe('bottom-up: keys the engines compute', () => {
	it('the handle of a sentential form is the one the parse reduces', () => {
		const q = question('bottom-up-handle-pick', 'select');
		const g = grammarOf(q.code ?? '');
		const [form] = found(q.prompt, /^The string `(.+?)` is a sentential form/);
		// A sentence whose bottom-up parse passes through the form.
		const parse = lrParse(lr1Of(g).table, tokensOf(g, 'int + int * int'));
		const step = (handlesFromParse(parse) ?? []).find((s) => written(s.form) === form);
		if (!step?.handle || step.production === null) throw new Error('the parse has no such form');
		const handle = written(step.form.slice(step.handle.start, step.handle.end));
		const production = printProduction(g.productions[step.production]);
		expect(`${handle}, ${production}`).toBe('T * int, T → T * int');

		// e and t stand for E and T as tokens: a form is a sentential form when its image is a sentence.
		const withNames = grammarOf('E → E + T | T | e\nT → T * int | int | t');
		const isForm = (symbols: string): boolean =>
			recognizes(
				withNames,
				tokensOf(
					withNames,
					symbols.replace(/[ET]/g, (n) => n.toLowerCase())
				)
			);
		expect(isForm(form)).toBe(true);

		const key = q.options.map((o) => {
			const [rhs, by] = found(o.text, /^`(.+?)`, reduced with `(.+?)`$/);
			expect(form.split(rhs)).toHaveLength(2);
			// What is not a handle here does not even reduce to a sentential form.
			expect([o.text, isForm(form.replace(rhs, by.split(' → ')[0]))]).toEqual([o.text, o.correct]);
			return rhs === handle && by === production;
		});
		expect(keyOf(q)).toEqual(key);
	});

	it('the sentential forms of a bottom-up parse, from the input down to the start symbol', () => {
		const q = question('bottom-up-reverse-rightmost-forms', 'fill');
		const [grammar, , list] = (q.code ?? '').split('\n\n');
		const g = grammarOf(grammar);
		const [input, start] = found(q.prompt, /reduces the input `(.+?)` to the start symbol `(.+?)`/);
		expect(start).toBe(g.start);
		const parse = lrParse(lr1Of(g).table, tokensOf(g, input));
		const forms = (handlesFromParse(parse) ?? []).map((s) => written(s.form));
		const lines = list.split('\n');
		expect(lines).toHaveLength(forms.length);
		const blanks: number[] = [];
		lines.forEach((line, k) => {
			const mark = /^\[\[(\d)\]\]$/.exec(line);
			if (!mark) return expect(line).toBe(forms[k]);
			const blank = Number(mark[1]) - 1;
			blanks.push(blank);
			expect([forms[k], matches(q.blanks[blank], forms[k])]).toEqual([forms[k], true]);
			expect(q.blanks[blank].answer).toBe(forms[k]);
		});
		expect(blanks).toEqual(q.blanks.map((_, i) => i));
	});

	it('the configurations of a shift-reduce parse', () => {
		const q = question('bottom-up-trace-configurations', 'select');
		const g = grammarOf(q.code ?? '');
		const [input] = found(q.prompt, /parses the input `(.+?)`/);
		const { table } = lr1Of(g);
		expect(table.conflicts).toEqual([]);
		const parse = lrParse(table, tokensOf(g, input));
		expect(parse.outcome).toBe('accept');
		// Configurations as the slides write them: `id = E I + id ;$`, and `id = E ; I $` at the end.
		const reached = new Set(
			shiftReduceRows(parse).map((r) => printConfiguration(r.stack, r.input))
		);
		expect(keyOf(q)).toEqual(q.options.map((o) => reached.has(unmarked(o.text))));
		// The explanation names the configuration the parse accepts in.
		expect(reached.has(`${g.start} I $`)).toBe(true);
		expect(q.explanation).toContain(`accept at \`${g.start} I $\``);
	});

	it('a table and the stack of the LR parsing algorithm run with it', () => {
		const q = question('bottom-up-table-run-stack', 'fill');
		const [grammar, drawn] = (q.code ?? '').split('\n\n');
		const g = grammarOf(grammar);
		const { automaton, table } = lr1Of(g);
		expect(table.conflicts).toEqual([]);

		// The table of the question is the engine's, entry by entry.
		const { heads, rows } = drawnTable(drawn.split('\n'));
		expect(heads).toEqual(['state', ...table.terminals, ...table.nonterminals]);
		expect(rows).toEqual(
			automaton.states.map((s) => [
				String(s.id),
				...table.terminals.map((t) => cellOf(table, actionAt(table, s.id, t))),
				...table.nonterminals.map((n) => {
					const to = gotoAt(table, s.id, n);
					return to === null ? '' : `g${to}`;
				})
			])
		);

		const [input] = found(q.prompt, /runs on the input `(.+?)`/);
		const parse = lrParse(table, tokensOf(g, input));
		expect(parse.outcome).toBe('accept');
		expect(parse.rows.slice(0, 4).map((r) => r.text.replace(/ \d+$/, ''))).toEqual([
			'shift',
			'shift',
			'shift',
			'reduce S → c'
		]);
		const fourth = parse.rows[3];
		const given = [
			fourth.stack.map((e) => e.state).join(' '),
			String(fourth.popped.length),
			String(fourth.pushed?.state)
		];
		const first = parse.rows.find((r) => r.text === 'reduce S → a S b');
		expect(first?.popped).toHaveLength(3);
		given.push(String(first?.pushed?.state));
		expect(q.blanks.map((b, i) => matches(b, given[i]))).toEqual([true, true, true, true]);
		expect(q.blanks.map((b) => b.answer)).toEqual(given);
	});

	it('row 4 of the table of E → E + ( E ) | int', () => {
		const q = question('bottom-up-state-row-actions', 'select');
		const [number, grammar] = found(q.prompt, /^State (\d) of .+ for `S → E`, `(.+?)`/);
		const state = Number(number);
		const { automaton, table, aug } = lr1Of(grammarOf(grammar));
		expect(aug.start).toBe('S');
		const items = automaton.states[state].items;
		expect(boxed(aug, items)).toEqual((q.code ?? '').split('\n').map(squashed));
		expect(keyOf(q)).toEqual(q.options.map((o) => rowClaim(table, state, o.text)));

		// What the options say of the items after "although".
		const isLookahead = (t: string): boolean => items.some((i) => i.lookahead === t);
		const occurs = (t: string): boolean =>
			items.some((i) => aug.productions[i.production].rhs.includes(t));
		for (const o of q.options) {
			const [symbol] = quotedIn(o.text);
			if (/is a lookahead of (an item|items) of this state/.test(o.text))
				expect([o.text, isLookahead(symbol)]).toEqual([o.text, true]);
			if (o.text.includes('occurs in the items of this state'))
				expect([o.text, occurs(symbol)]).toEqual([o.text, true]);
		}
	});

	it('the items of a Closure', () => {
		const q = question('bottom-up-closure-call-items', 'select');
		const aug = augment(grammarOf(q.code ?? ''));
		const [kernel] = found(q.prompt, /`Closure\(\{ (\[.+?\]) \}\)`/);
		const closure = new Set(bracketed(aug, lrClosure(aug, [itemOf(aug, kernel)]).items));
		expect(keyOf(q)).toEqual(q.options.map((o) => closure.has(squashed(o.text))));
		const [count] = found(q.explanation, /The closure has (\w+) items/);
		expect(count).toBe('nine');
		expect(closure.size).toBe(9);
	});

	it('the lookaheads Closure gives the items of slide 9, and the size of that closure', () => {
		const q = question('bottom-up-extend-context-count', 'fill');
		const [grammar, kernel] = found(q.prompt, /^For the grammar `(.+?)`, .+ the item `(.+?)`/);
		const aug = augment(grammarOf(grammar));
		const { items, steps } = lrClosure(aug, [itemOf(aug, kernel)]);
		const addedFrom = (from: number): LrItem[] =>
			steps.filter((s) => s.added && s.from === from).map((s) => s.item);
		const noLookahead = (item: LrItem): string =>
			squashed(printItem(aug, { ...item, lookahead: null }));
		const [first, second] = found(q.prompt, /two more items, `(.+?)` and `(.+?)`, both/);

		// The two items the kernel adds, then the two that the second of them adds.
		const one = addedFrom(0);
		expect(one.map(noLookahead).sort()).toEqual([first, second].map(squashed).sort());
		const again = addedFrom(items.findIndex((i) => noLookahead(i) === squashed(second)));
		expect(again.map(noLookahead).sort()).toEqual([first, second].map(squashed).sort());
		const given = [one, again].map((added) =>
			[...new Set(added.map((i) => i.lookahead))].join(' ')
		);
		given.push(String(items.length));
		expect(q.blanks.map((b, i) => matches(b, given[i]))).toEqual([true, true, true]);
		expect(q.blanks.map((b) => b.answer)).toEqual(given);
	});

	it('the lookaheads in the closure of the start item of a grammar with ε-productions', () => {
		const q = question('bottom-up-closure-lookaheads', 'fill');
		const aug = augment(grammarOf(q.code ?? ''));
		const [kernel] = found(q.prompt, /`Closure\(\{ (\[.+?\]) \}\)`/);
		expect(printProduction(aug.production)).toBe('S’ → S');
		expect(itemOf(aug, kernel)).toEqual({ production: aug.production.id, dot: 0, lookahead: '$' });
		const { items } = lrClosure(aug, [itemOf(aug, kernel)]);
		const asked = [...q.prompt.matchAll(/`([^`]+)` with \[\[(\d)\]\]/g)];
		expect(asked.map((m) => Number(m[2]))).toEqual([1, 2, 3]);
		const given = asked.map(([, item]) => {
			const { production, dot } = itemOf(aug, `${item}, $`);
			const lookaheads = items
				.filter((i) => i.production === production && i.dot === dot)
				.map((i) => i.lookahead)
				.sort();
			return lookaheads.length > 0 ? lookaheads.join(', ') : 'none';
		});
		expect(given).toEqual(['$', '$, a, b', 'none']);
		given.push(String(items.length));
		expect(q.blanks.map((b, i) => matches(b, given[i]))).toEqual([true, true, true, true]);
		// Every other spelling that is accepted is the same set written with slashes.
		for (const other of q.blanks[1].accept ?? [])
			expect(other.split('/').sort()).toEqual(['$', 'a', 'b']);
	});

	it('row 0 of the table of a grammar with ε-productions', () => {
		const q = question('bottom-up-epsilon-start-row', 'select');
		const { table, aug } = lr1Of(grammarOf(q.code ?? ''));
		expect(printProduction(aug.production)).toBe('S’ → S');
		expect(table.conflicts).toEqual([]);
		expect(keyOf(q)).toEqual(q.options.map((o) => rowClaim(table, 0, o.text)));
	});

	it('the states after state 6 of the DFA of the slides, and the number of states', () => {
		const q = question('bottom-up-slide-dfa-continue', 'fill');
		const [grammar] = found(q.prompt, /^For `S → E`, `(.+?)`/);
		const { automaton, aug } = lr1Of(grammarOf(grammar));
		expect(aug.start).toBe('S');
		const six = automaton.states[6];
		expect(boxed(aug, six.items)).toEqual((q.code ?? '').split('\n').map(squashed));

		const asked = [
			...q.prompt.matchAll(
				/transition of state 6 on `(.+?)` leads to a state whose only items are `(.+?)` with the lookaheads \[\[(\d)\]\]/g
			)
		];
		expect(asked.map((m) => Number(m[3]))).toEqual([1, 2]);
		const given = asked.map(([, symbol, item]) => {
			const { items } = lrTransition(aug, six.items, symbol);
			for (const i of items)
				expect(squashed(printItem(aug, { ...i, lookahead: null }))).toBe(squashed(item));
			return items.map((i) => i.lookahead).join(', ');
		});
		given.push(String(automaton.states.length));
		expect(q.blanks.map((b, i) => matches(b, given[i]))).toEqual([true, true, true]);
		// The explanation numbers the two states 7 and 8, as the construction does.
		expect(six.transitions).toEqual([
			{ symbol: ')', to: 7 },
			{ symbol: '+', to: 8 }
		]);
	});

	it('states 1 and 5 of the DFA of the slides, and what each does on )', () => {
		const q = question('bottom-up-lookahead-splits-states', 'open');
		const [grammar, one, five] = found(
			q.prompt,
			/for `(.+?)`, state 1 consists of the items `(.+?)` and state 5 of the items `(.+?)`/
		);
		const { automaton, table, aug } = lr1Of(grammarOf(grammar));
		expect(boxed(aug, automaton.states[1].items)).toEqual([squashed(one)]);
		expect(boxed(aug, automaton.states[5].items)).toEqual([squashed(five)]);
		const on = (state: number): string => {
			const action = actionAt(table, state, ')');
			if (action === null) return 'has no action';
			return action.kind === 'reduce'
				? `reduces with ${printProduction(aug.productions[action.production])}`
				: action.kind;
		};
		expect(q.rubric[q.rubric.length - 1]).toContain(`state 5 ${on(5)} and state 1 ${on(1)}`);
	});

	it('the conflicts of a state given by its items', () => {
		const q = question('bottom-up-conflict-in-state', 'select');
		// A grammar whose DFA goes from the start state on b to the state of the question.
		const g = grammarOf('S → A c | A d | B d | C d | D\nA → b\nB → b c\nC → b\nD → b e A');
		const { automaton, table, aug } = lr1Of(g);
		const state = stateAfter(automaton, ['b']);
		expect(bracketed(aug, automaton.states[state].items).sort()).toEqual(
			(q.code ?? '').split('\n').map(squashed).sort()
		);
		const key = q.options.map((o) => {
			const [terminal] = quotedIn(o.text);
			const here = table.conflicts.filter((c) => c.state === state && c.terminal === terminal);
			const kind = /(shift\/reduce|reduce\/reduce) conflict/.exec(o.text)?.[1];
			if (kind) return here.some((c) => c.kind === kind);
			const action = actionAt(table, state, terminal);
			if (o.text.includes('it shifts, without a conflict'))
				return action?.kind === 'shift' && here.length === 0;
			expect(o.text).toContain('it reduces');
			return action?.kind === 'reduce';
		});
		expect(keyOf(q)).toEqual(key);
	});

	it('the conflicts of the state after E + E in the ambiguous grammar', () => {
		const q = question('bottom-up-ambiguous-state-conflicts', 'fill');
		const [grammar, stack] = found(
			q.prompt,
			/^The ambiguous grammar `(.+?)` .+ with `(.+?)` on top of the stack/
		);
		const g = grammarOf(grammar);
		const { automaton, table, aug } = lr1Of(g);
		expect(printProduction(aug.production)).toBe('S → E');
		const state = stateAfter(automaton, stack.split(' '));
		expect(boxed(aug, automaton.states[state].items)).toEqual(
			(q.code ?? '').split('\n').map(squashed)
		);
		const here = table.conflicts.filter((c) => c.state === state);
		expect(here.map((c) => c.kind)).toEqual(['shift/reduce', 'shift/reduce']);
		const [production] = found(q.prompt, /it reduces with `(.+?)` and has no conflict/);
		const reduces = table.terminals.filter((t) => {
			const action = actionAt(table, state, t);
			return (
				action?.kind === 'reduce' &&
				printProduction(aug.productions[action.production]) === production &&
				!here.some((c) => c.terminal === t)
			);
		});
		const onInt = actionAt(table, state, 'int');
		const given = [
			here.map((c) => c.terminal).join(', '),
			reduces.join(', '),
			onInt === null ? 'blank' : onInt.kind
		];
		expect(given).toEqual(['+, *', '$', 'blank']);
		expect(q.blanks.map((b, i) => matches(b, given[i]))).toEqual([true, true, true]);
	});

	it('where the table of S → ε | id | id S has its conflict', () => {
		const q = question('bottom-up-id-sequence-conflict', 'select');
		const [grammar] = found(q.prompt, /^The grammar `(.+?)`/);
		const { automaton, table, aug } = lr1Of(grammarOf(grammar));
		expect(printProduction(aug.production)).toBe('S’ → S');
		const key = q.options.map((o) => {
			const symbols = quotedIn(o.text);
			const terminal = symbols[symbols.length - 1];
			const state = o.text.startsWith('The start state,')
				? 0
				: stateAfter(
						automaton,
						found(o.text, /^The state reached from the start state on `(.+?)`,/)
					);
			return table.conflicts.some((c) => c.state === state && c.terminal === terminal);
		});
		expect(keyOf(q)).toEqual(key);
		expect(table.conflicts.map((c) => `${c.kind} on ${c.terminal}`)).toEqual([
			'reduce/reduce on $'
		]);
	});

	it('the dangling else with else declared lower than then', () => {
		const q = question('bottom-up-else-lower-precedence', 'choice');
		const [grammar] = found(q.prompt, /^The grammar `(.+?)`/);
		const g = grammarOf(grammar);
		const precedence = (q.code ?? '').split('\n').map((line): PrecedenceDeclaration => {
			const [assoc, terminal] = found(line, /^%(left|right) (\S+)$/);
			return { assoc: assoc as 'left' | 'right', terminals: [terminal] };
		});
		// A later line binds tighter: the question says that else is the lower of the two.
		expect(precedence.map((d) => d.terminals[0])).toEqual(['else', 'then']);
		const { table } = lr1Of(g, precedence);
		expect(table.diagnostics).toEqual([]);
		expect(table.conflicts.map((c) => `${c.kind} on ${c.terminal}`)).toEqual([
			'shift/reduce on else'
		]);
		expect(table.conflicts[0].resolution.by).toBe('precedence');

		const [input] = found(q.prompt, /The parser reads `(.+?)`/);
		const [stack, next] = found(
			q.prompt,
			/With `(.+?)` on the stack and `(.+?)` as the next token/
		);
		const parse = lrParse(table, tokensOf(g, input));
		expect(parse.outcome).toBe('accept');
		const row = shiftReduceRows(parse).find(
			(r) => written(r.stack) === stack && r.input[0] === next
		);
		if (!row) throw new Error('the parse is never in that configuration');
		const does =
			row.production === null
				? `shifts \`${next}\``
				: `reduces with \`${printProduction(g.productions[row.production])}\``;
		// The inner if is the S after the first then.
		const inner = parse.tree?.children[3];
		expect(inner?.children[0].symbol).toBe('if');
		const branch = inner?.children.some((c) => c.symbol === 'else')
			? 'gets the `else` branch'
			: 'is left without an `else` branch';
		expect(keyOf(q)).toEqual(
			q.options.map((o) => o.text === `It ${does}, and the inner \`if\` ${branch}.`)
		);
	});
});
