import { describe, expect, it } from 'vitest';
import { itemsOf } from '$lib/components/exam/match';
import type { Question } from '$lib/components/exam/types';
import {
	compareGrammars,
	ebnfToGrammar,
	firstOfSequence,
	followSets,
	leftRecursion,
	ll1Cell,
	ll1Parse,
	ll1Table,
	nullable,
	parseEbnf,
	parseGrammar,
	parseTrees,
	printSymbols,
	enumerateLanguage,
	type Grammar,
	type LL1Table
} from '$lib/theory/grammar';
import { fileProblems, kindCounts } from './check';
import { questions } from './top-down';

describe('practice exam bank: top-down', () => {
	it('has no question with a problem', () => {
		expect(fileProblems(questions, 'top-down')).toEqual([]);
	});

	it('is mostly select-all and fill-in questions, with few multiple choice', () => {
		const counts = kindCounts(questions);
		expect(counts.select).toBeGreaterThanOrEqual(counts.choice * 3);
		expect(counts.select + counts.fill).toBeGreaterThanOrEqual(questions.length * 0.65);
		expect(counts.open).toBeGreaterThanOrEqual(2);
	});
});

/**
 * The keys below are results of computations that the engines of
 * `$lib/theory/grammar` perform: left recursion, First and Follow sets, the
 * LL(1) parsing table with its multiply-defined entries, and the table-driven
 * parse. Each test reads the grammar from the question's own text, runs the
 * engine on it and compares the result with the key.
 *
 * Not checked here, because no engine of `$lib/theory` runs them: the parses
 * of recursive descent with backtracking, of the bool functions and of the
 * predictive parser with its AST (their engines belong to the tools).
 */
describe('top-down: keys the engines compute', () => {
	type Kind = Question['kind'];
	function question<K extends Kind>(id: string, kind: K): Extract<Question, { kind: K }> {
		const q = questions.find((x) => x.id === id);
		if (!q || q.kind !== kind) throw new Error(`no ${kind} question ${id}`);
		return q as Extract<Question, { kind: K }>;
	}

	/** A grammar as the engine reads it; a text that does not parse fails the test. */
	function grammar(text: string): Grammar {
		const { grammar: g } = parseGrammar(text);
		if (!g) throw new Error(`does not parse: ${text}`);
		return g;
	}

	/**
	 * A grammar that may use the EBNF brackets, as a plain grammar for the same
	 * language: `{ α }` becomes X’ → α X’ | ε and `[ α ]` becomes X’ → α | ε.
	 */
	function ebnf(text: string): Grammar {
		const { grammar: e } = parseEbnf(text);
		if (!e) throw new Error(`does not parse: ${text}`);
		return ebnfToGrammar(e);
	}

	/** The pieces of a text that stand between backticks. */
	const quoted = (text: string) => [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
	/** The rules a text writes between backticks, one per line. */
	const rulesOf = (text: string) => quoted(text).filter((piece) => piece.includes('→'));

	/** A set as the matcher reads it, in one order. */
	const members = (set: Iterable<string> | string) =>
		itemsOf(typeof set === 'string' ? set : [...set].join(', ')).sort();

	const production = (g: Grammar, id: number) =>
		`${g.productions[id].lhs} → ${printSymbols(g.productions[id].rhs)}`;
	/** What the entry [nonterminal, terminal] holds: its right-hand sides, none for a blank entry. */
	function entry(table: LL1Table, nonterminal: string, terminal: string): string[] {
		const cell = ll1Cell(table, nonterminal, terminal);
		if (!cell) throw new Error(`no entry [${nonterminal}, ${terminal}]`);
		return cell.productions.map((id) => printSymbols(table.grammar.productions[id].rhs));
	}
	/** Every entry of the table that is not blank, as `[A, b] α`. */
	const filledEntries = (table: LL1Table) =>
		table.rows.flatMap((row) =>
			table.columns.flatMap((column) =>
				entry(table, row, column).map((rhs) => `[${row}, ${column}] ${rhs}`)
			)
		);

	it('top-down-left-recursive-grammars: which grammars have V →+ V α', () => {
		const q = question('top-down-left-recursive-grammars', 'select');
		for (const o of q.options) {
			const g = grammar(rulesOf(o.text).join('\n'));
			expect(leftRecursion(g).length > 0, o.text).toBe(o.correct);
		}
	});

	it('top-down-remove-left-recursion: the rule of the slides, the same strings, no left recursion', () => {
		const q = question('top-down-remove-left-recursion', 'fill');
		const original = grammar(rulesOf(q.prompt)[0]);
		const written = grammar(
			q.code!.replace(/\[\[(\d+)\]\]/g, (_, n: string) => q.blanks[Number(n) - 1].answer)
		);

		// S → S α1 | … | β1 | …  becomes  S → β1 S’ | …  and  S’ → α1 S’ | … | ε.
		// No engine of `$lib/theory` makes this rewrite, so the rule is applied here.
		const s = original.start;
		expect(leftRecursion(original)).toMatchObject([{ nonterminal: s, immediate: true }]);
		const own = original.productions.filter((p) => p.lhs === s);
		const alphas = own.filter((p) => p.rhs[0] === s).map((p) => p.rhs.slice(1));
		const betas = own.filter((p) => p.rhs[0] !== s).map((p) => p.rhs);
		const fresh = `${s}’`;
		expect(written.productions.map((p) => [p.lhs, p.rhs])).toEqual([
			...betas.map((beta) => [s, [...beta, fresh]]),
			...alphas.map((alpha) => [fresh, [...alpha, fresh]]),
			[fresh, []]
		]);

		// What the engines say of the result.
		expect(leftRecursion(written)).toEqual([]);
		expect(compareGrammars(original, written, { maxLength: 7 })).toEqual({
			onlyA: [],
			onlyB: [],
			checkedUpTo: 7
		});
	});

	it('top-down-rewrite-same-strings: the same strings and no left recursion', () => {
		const q = question('top-down-rewrite-same-strings', 'select');
		const original = grammar(rulesOf(q.prompt)[0]);
		for (const o of q.options) {
			// A repetition `{ a }` is read as the right-recursive X’ → a X’ | ε, which adds no left
			// recursion. The strings are compared up to 8 tokens.
			const g = ebnf(rulesOf(o.text).join('\n'));
			const { onlyA, onlyB, checkedUpTo } = compareGrammars(original, g, { maxLength: 8 });
			expect(checkedUpTo, o.text).toBe(8);
			const sameStrings = onlyA.length === 0 && onlyB.length === 0;
			expect(sameStrings && leftRecursion(g).length === 0, o.text).toBe(o.correct);
		}
	});

	it('top-down-one-token-prediction: no choice that one token leaves open', () => {
		const q = question('top-down-one-token-prediction', 'select');
		for (const o of q.options) {
			// With each bracket as a non-terminal of its own, a choice that the next token does not
			// determine (between alternatives, into an option, once more round a repetition) is a
			// multiply-defined entry of the LL(1) table.
			const table = ll1Table(ebnf(rulesOf(o.text).join('\n')));
			expect(table.ll1, o.text).toBe(o.correct);
		}
	});

	it('top-down-first-sets: First of a non-terminal and of a string', () => {
		const q = question('top-down-first-sets', 'fill');
		const g = grammar(q.code!);
		for (const blank of q.blanks) {
			// "First( B c )"
			const symbols = /^First\( (.+) \)$/.exec(blank.label!)![1].split(' ');
			expect(members(firstOfSequence(g, symbols)), blank.label).toEqual(members(blank.answer));
		}
	});

	it('top-down-follow-sets: Follow of three non-terminals', () => {
		const q = question('top-down-follow-sets', 'fill');
		const g = grammar(q.code!);
		expect(g.start).toBe('P');
		const follow = followSets(g);
		for (const blank of q.blanks) {
			// "Follow( D )"
			const nonterminal = /^Follow\( (\S+) \)$/.exec(blank.label!)![1];
			expect(members(follow.get(nonterminal)!), blank.label).toEqual(members(blank.answer));
		}
	});

	it('top-down-table-epsilon-entries: the entries that hold ε', () => {
		const q = question('top-down-table-epsilon-entries', 'select');
		const table = ll1Table(grammar(q.code!));
		expect(table.ll1).toBe(true);
		for (const o of q.options) {
			// "`[A, )]`"
			const [, nonterminal, terminal] = /^`\[(\S+), (\S+)\]`$/.exec(o.text)!;
			expect(entry(table, nonterminal, terminal).includes('ε'), o.text).toBe(o.correct);
		}
		// Every entry with ε is among the options.
		const epsilons = filledEntries(table).filter((e) => e.endsWith(' ε'));
		expect(q.options.filter((o) => o.correct).length).toBe(epsilons.length);
	});

	it('top-down-not-ll1-other-case: one multiply-defined entry, and none of the three named causes', () => {
		const q = question('top-down-not-ll1-other-case', 'select');
		const g = grammar(q.code!);
		const table = ll1Table(g);
		expect(table.ll1).toBe(false);
		const conflicts = table.conflicts.map(
			(c) =>
				`[${c.nonterminal}, ${c.terminal}] ${c.productions.map((id) => production(g, id)).join(' and ')}`
		);
		expect(conflicts).toEqual(['[A, b] A → b A and A → ε']);

		// Every sentence of up to 12 tokens has one parse tree.
		const { strings } = enumerateLanguage(g, { maxLength: 12, limit: 1000 });
		expect(strings.length).toBeGreaterThan(10);
		const ambiguous = strings.some((s) => parseTrees(g, s, { limit: 2 }).trees.length > 1);
		// No two productions of a non-terminal start with the same symbol.
		const starts = g.productions.map((p) => `${p.lhs} ${p.rhs[0] ?? 'ε'}`);
		const sharedStart = new Set(starts).size < starts.length;

		const facts: [RegExp, boolean][] = [
			[/^It is ambiguous\.$/, ambiguous],
			[/^It is left-recursive\.$/, leftRecursion(g).length > 0],
			[/start with the same symbol, so it is not left-factored\.$/, sharedStart],
			[
				/^`A → b A` and `A → ε` are both placed in `\[A, b\]`\.$/,
				entry(table, 'A', 'b').length === 2
			],
			[/^`A → ε` is placed in `\[A, \$\]`\.$/, entry(table, 'A', '$').includes('ε')],
			[
				/^`S → a A b` and `S → c` are both placed in one entry\.$/,
				table.conflicts.some((c) => c.nonterminal === 'S')
			]
		];
		expect(q.options.length).toBe(facts.length);
		for (const o of q.options) {
			const fact = facts.find(([pattern]) => pattern.test(o.text));
			expect(fact, o.text).toBeDefined();
			expect(fact![1], o.text).toBe(o.correct);
		}
	});

	it('top-down-ll1-trace-rows: the table shown and the rows of the parse', () => {
		const q = question('top-down-ll1-trace-rows', 'fill');
		const lines = q.code!.split('\n');
		// Two lines of rules, two rules on each: "E → T X            T → ( E ) | int Y".
		const table = ll1Table(
			grammar(
				lines
					.slice(0, 2)
					.flatMap((l) => l.split(/\s{2,}/))
					.join('\n')
			)
		);
		expect(table.ll1).toBe(true);

		// The table as printed: a column starts where its header stands.
		const header = lines[3];
		const columns = [...header.matchAll(/\S+/g)].map((m) => ({ name: m[0], from: m.index }));
		const printed = lines.slice(4).flatMap((line) => {
			const row = line.slice(0, columns[0].from).trim();
			return columns.flatMap((column, i) => {
				const rhs = line.slice(column.from, columns[i + 1]?.from).trim();
				return rhs === '' ? [] : [`[${row}, ${column.name}] ${rhs}`];
			});
		});
		expect(printed.sort()).toEqual(filledEntries(table).sort());

		// "The parser runs on `( int ) + int $`": the first piece between backticks is the input.
		const input = quoted(q.prompt)[0];
		const parse = ll1Parse(table, input.split(' '));
		expect(parse.outcome).toBe('accept');
		const rows = parse.rows.map((r) => ({
			stack: r.stack.join(' '),
			input: r.input.join(' '),
			action: r.text
		}));
		expect(rows[0]).toEqual({ stack: 'E $', input, action: 'T X' });

		const afterMatch = parse.rows.findIndex(
			(r) => r.action.kind === 'match' && r.action.terminal === '('
		);
		// "The stack of the first row whose input is `) + int $` is [[2]]."
		const [second, third] = [...q.prompt.matchAll(/first row whose input is `([^`]+)`/g)].map(
			(m) => rows.find((r) => r.input === m[1])!.stack
		);
		const stack = (text: string) => itemsOf(text);
		expect(stack(rows[afterMatch + 1].stack)).toEqual(stack(q.blanks[0].answer));
		expect(stack(second)).toEqual(stack(q.blanks[1].answer));
		expect(stack(third)).toEqual(stack(q.blanks[2].answer));
		expect(rows.length).toBe(Number(q.blanks[3].answer));
	});

	it('top-down-left-recursion-table-conflict: the entry with two productions, and the table after the rewrite', () => {
		const q = question('top-down-left-recursion-table-conflict', 'open');
		const [original, ...rewritten] = rulesOf(q.prompt);
		const g = grammar(original);
		expect(leftRecursion(g).map((r) => r.nonterminal)).toEqual(['L']);
		expect([...firstOfSequence(g, ['L', '+', 'id'])]).toEqual(['id']);
		expect(filledEntries(ll1Table(g))).toEqual(['[L, id] L + id', '[L, id] id']);

		const after = ll1Table(grammar(rewritten.join('\n')));
		expect(after.ll1).toBe(true);
		expect([...followSets(after.grammar).get('L’')!]).toEqual(['$']);
		// The rubric names every entry of the rewritten table: "`[L’, +]` holds `+ id L’`".
		const named = q.rubric.flatMap((point) =>
			[...point.matchAll(/`(\[[^\]]+\])` holds `([^`]+)`/g)].map((m) => `${m[1]} ${m[2]}`)
		);
		expect(named.sort()).toEqual(filledEntries(after).sort());
	});

	it('top-down-deck-table-reasons: what an entry holds and the set that puts it there', () => {
		const q = question('top-down-deck-table-reasons', 'select');
		const g = grammar(rulesOf(q.prompt).join('\n'));
		const table = ll1Table(g);
		const follow = followSets(g);
		const derivesEpsilon = nullable(g);
		for (const o of q.options) {
			// "`[Y, +]` holds `ε` because `+` ∈ Follow(Y)."
			const holds =
				/^`\[(\S+), (\S+)\]` holds `([^`]+)` because `(\S+)` ∈ (First|Follow)\( ?([^)]+?) ?\)\.$/.exec(
					o.text
				);
			// "`[E, *]` is blank because `*` is not in First( T X ) and E does not derive ε."
			const blank =
				/^`\[(\S+), (\S+)\]` is blank because `(\S+)` is not in First\( ([^)]+) \) and (\S+) does not derive ε\.$/.exec(
					o.text
				);
			if (holds) {
				const [, nonterminal, terminal, rhs, member, kind, of] = holds;
				const set = kind === 'First' ? firstOfSequence(g, of.split(' ')) : follow.get(of)!;
				// A production goes in by First of its right-hand side; ε goes in by Follow of its row.
				const rule = kind === 'First' ? of === rhs : rhs === 'ε' && of === nonterminal;
				const truth =
					entry(table, nonterminal, terminal).includes(rhs) &&
					member === terminal &&
					set.has(member) &&
					rule;
				expect(truth, o.text).toBe(o.correct);
			} else if (blank) {
				const [, nonterminal, terminal, member, of, row] = blank;
				const rhsOfRow = g.productions.filter((p) => p.lhs === nonterminal).map((p) => p.rhs);
				const truth =
					entry(table, nonterminal, terminal).length === 0 &&
					member === terminal &&
					row === nonterminal &&
					rhsOfRow.length === 1 &&
					printSymbols(rhsOfRow[0]) === of &&
					!firstOfSequence(g, rhsOfRow[0]).has(member) &&
					!derivesEpsilon.has(row);
				expect(truth, o.text).toBe(o.correct);
			} else {
				throw new Error(`an option of another form: ${o.text}`);
			}
		}
	});
});
