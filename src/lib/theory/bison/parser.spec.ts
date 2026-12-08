import { describe, expect, it } from 'vitest';
import { lr1Automaton } from '../grammar/lr';
import { lrTable } from '../grammar/lr-table';
import { bisonItem, buildParser, settleAll, tokenName } from './parser';
import { CALCULATOR, DANGLING_ELSE, REDUCE_REDUCE, SHIFT_REDUCE, spec } from './test-helpers';

const parser = (text: string) => buildParser(spec(text));

/** The conflicts as bison's report lists them: token, kind, items, what the parser does. */
const conflicts = (text: string) =>
	parser(text).conflicts.map((c) => `${c.token} ${c.kind}: ${c.items.join(' | ')} → ${c.text}`);

describe('buildParser: Calculator.yy (slide 10)', () => {
	it('builds an LR(1) parser without conflicts', () => {
		const p = parser(CALCULATOR);
		expect(p.diagnostics).toEqual([]);
		expect(p.conflicts).toEqual([]);
		expect(p.summary).toEqual([]);
		expect(p.automaton!.kind).toBe('lr1');
		expect(p.table!.terminals).toEqual([
			'NUM',
			'ID',
			"'+'",
			"'-'",
			"'*'",
			"'/'",
			"'('",
			"')'",
			'$'
		]);
	});

	it('writes items as bison writes them', () => {
		const p = parser(CALCULATOR);
		const aug = p.automaton!.augmented;
		expect(bisonItem(aug, { production: aug.production.id, dot: 0 })).toBe('$accept: • exp $end');
		expect(bisonItem(aug, { production: 0, dot: 1 })).toBe("exp: exp • '+' term");
		expect(tokenName('$')).toBe('$end');
		const empty = buildParser(spec("%%\nlist : %empty | list 'x' ;")).automaton!.augmented;
		expect(bisonItem(empty, { production: 0, dot: 0 })).toBe('list: • %empty');
	});
});

describe("buildParser: shift/reduce, E: 'X' | E '+' E (slide 12)", () => {
	it('reports one shift/reduce conflict, as bison does', () => {
		expect(parser(SHIFT_REDUCE).summary).toEqual([
			'warning: 1 shift/reduce conflict [-Wconflicts-sr]'
		]);
	});

	it('settles it by shifting', () => {
		expect(conflicts(SHIFT_REDUCE)).toEqual([
			"'+' shift/reduce: E: E • '+' E | E: E '+' E • → Shift '+' rather than reduce using rule 2 (E: E '+' E): no precedence is declared for the rule or for '+', and bison shifts."
		]);
		const [c] = parser(SHIFT_REDUCE).conflicts;
		expect(c).toMatchObject({ chosen: 'shift', by: 'default', rules: [null, 1] });
	});

	it('lets an associativity declaration override the shift', () => {
		expect(conflicts(`%left '+'\n${SHIFT_REDUCE}`)).toEqual([
			"'+' shift/reduce: E: E • '+' E | E: E '+' E • → Conflict between rule 2 and token '+' resolved as reduce (%left '+')."
		]);
		expect(parser(`%left '+'\n${SHIFT_REDUCE}`).summary).toEqual([]);
		expect(conflicts(`%right '+'\n${SHIFT_REDUCE}`)[0]).toContain(
			"resolved as shift (%right '+')."
		);
		expect(conflicts(`%nonassoc '+'\n${SHIFT_REDUCE}`)[0]).toContain(
			"resolved as an error (%nonassoc '+')."
		);
	});

	it('accepts the conflicts %expect names, and reports a different count', () => {
		expect(parser(`%expect 1\n${SHIFT_REDUCE}`).summary).toEqual([]);
		expect(parser(`%expect 0\n${SHIFT_REDUCE}`).summary).toEqual([
			'error: shift/reduce conflicts: 1 found, 0 expected'
		]);
	});
});

describe('buildParser: precedence levels (slide 4)', () => {
	const ops = `%token NUM
%left '+'
%left '*'
%%
E : E '+' E | E '*' E | NUM ;`;

	it('settles each conflict by the levels of the rule and the token', () => {
		expect(parser(ops).conflicts.map((c) => c.text)).toEqual([
			"Conflict between rule 1 and token '+' resolved as reduce (%left '+').",
			"Conflict between rule 1 and token '*' resolved as shift ('+' < '*').",
			"Conflict between rule 2 and token '+' resolved as reduce ('+' < '*').",
			"Conflict between rule 2 and token '*' resolved as reduce (%left '*')."
		]);
		expect(parser(ops).summary).toEqual([]);
	});

	it('gives a %prec rule the precedence of its token', () => {
		const text = `%token NUM
%left '-'
%left '*'
%right UMINUS
%%
E : E '-' E | E '*' E | '-' E %prec UMINUS | NUM ;`;
		const neg = parser(text).conflicts.filter((c) => c.rules[1] === 2);
		expect(neg.map((c) => c.text)).toEqual([
			"Conflict between rule 3 and token '-' resolved as reduce ('-' < UMINUS).",
			"Conflict between rule 3 and token '*' resolved as reduce ('*' < UMINUS)."
		]);
		// Without %prec the rule has the precedence of '-', and '*' is shifted.
		const plain = parser(text.replace(' %prec UMINUS', '')).conflicts.filter(
			(c) => c.rules[1] === 2
		);
		expect(plain.map((c) => c.chosen)).toEqual(['reduce', 'shift']);
	});

	it('settles entries as lrTable does when no rule has %prec', () => {
		for (const text of [
			ops,
			SHIFT_REDUCE,
			`%right '+'\n${SHIFT_REDUCE}`,
			REDUCE_REDUCE,
			DANGLING_ELSE,
			CALCULATOR
		]) {
			const s = spec(text);
			const a = lr1Automaton(s.grammar, { trace: false });
			const declarations = s.precedence.map((l) => ({ assoc: l.assoc, terminals: l.tokens }));
			const table = lrTable(a, { method: 'lr1', precedence: declarations });
			const settled = settleAll(a, declarations);
			expect(settled.action).toEqual(table.action);
			expect(
				settled.conflicts.map((c) => [c.state, c.terminal, c.kind, c.resolution.action])
			).toEqual(table.conflicts.map((c) => [c.state, c.terminal, c.kind, c.resolution.action]));
		}
	});
});

describe('buildParser: reduce/reduce, prog : A | B (slide 13)', () => {
	it('reports one reduce/reduce conflict', () => {
		expect(parser(REDUCE_REDUCE).summary).toEqual([
			'warning: 1 reduce/reduce conflict [-Wconflicts-rr]'
		]);
	});

	it('reduces by the rule written first', () => {
		expect(conflicts(REDUCE_REDUCE)).toEqual([
			"$end reduce/reduce: A: 'X' • | B: 'X' • → Reduce using rule 3 (A: 'X') rather than rule 4 (B: 'X'): bison reduces by the earlier rule."
		]);
		expect(parser(REDUCE_REDUCE).conflicts[0]).toMatchObject({ chosen: 'reduce', chosenRule: 2 });
	});

	it('expects no reduce/reduce conflict with %expect alone', () => {
		expect(parser(`%expect 0\n${REDUCE_REDUCE}`).summary).toEqual([
			'error: reduce/reduce conflicts: 1 found, 0 expected'
		]);
		expect(parser(`%expect-rr 1\n${REDUCE_REDUCE}`).summary).toEqual([]);
	});
});

describe('buildParser: the dangling else (slide 14)', () => {
	it('shifts else', () => {
		const p = parser(DANGLING_ELSE);
		expect(p.summary).toEqual(['warning: 1 shift/reduce conflict [-Wconflicts-sr]']);
		expect(conflicts(DANGLING_ELSE)).toEqual([
			"ELSE shift/reduce: S: IF '(' E ')' S • ELSE S | S: IF '(' E ')' S • → Shift ELSE rather than reduce using rule 1 (S: IF '(' E ')' S): no precedence is declared for the rule or for ELSE, and bison shifts."
		]);
	});

	it('lists a conflict of several LR(1) states once, with its states', () => {
		const p = parser("%%\nS : '(' E ')' | E ;\nE : E '+' E | 'X' ;");
		expect(p.conflicts).toHaveLength(1);
		expect(p.conflicts[0].states).toHaveLength(2);
		// bison counts the conflicts of its LALR(1) table, where the two states are one.
		expect(p.summary).toEqual(['warning: 1 shift/reduce conflict [-Wconflicts-sr]']);
	});

	it('can be settled with precedence: else above the rule without it (Bottom-up Parsing III)', () => {
		const text = DANGLING_ELSE.replace(
			'%token IF ELSE ID',
			'%token IF ELSE ID\n%nonassoc THEN\n%nonassoc ELSE'
		).replace("S : IF '(' E ')' S          {", "S : IF '(' E ')' S %prec THEN {");
		const p = parser(text);
		expect(p.summary).toEqual([]);
		expect(p.conflicts.map((c) => c.text)).toEqual([
			'Conflict between rule 1 and token ELSE resolved as shift (THEN < ELSE).'
		]);
	});
});

describe('buildParser: limits', () => {
	it('stops at the state limit, with a diagnostic', () => {
		const p = buildParser(spec(CALCULATOR), { maxStates: 5 });
		expect(p.table).toBeNull();
		expect(p.diagnostics.map((d) => d.message)).toEqual([
			'The LR(1) automaton has more than 5 states; the parser is not built.'
		]);
	});
});
