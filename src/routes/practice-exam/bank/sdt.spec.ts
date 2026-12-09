import { describe, expect, it } from 'vitest';
import type { Question } from '$lib/components/exam/types';
import { formatValue } from '$lib/theory/bison/interpret';
import type { BisonParser, ConflictReport } from '$lib/theory/bison/parser';
import { ruleText } from '$lib/theory/bison/reader';
import { DANGLING_ELSE, run, valueOf } from '$lib/theory/bison/test-helpers';
import type { Translation, TranslationStep } from '$lib/theory/bison/translate';
import { treeText, valueTree } from '$lib/theory/bison/tree';
import type { ParseNode } from '$lib/theory/grammar/types';
import { fileProblems, kindCounts } from './check';
import { questions } from './sdt';

describe('practice exam bank: sdt', () => {
	it('has no question with a problem', () => {
		expect(fileProblems(questions, 'sdt')).toEqual([]);
	});

	it('is mostly select-all and fill-in questions, with few multiple choice', () => {
		const counts = kindCounts(questions);
		expect(counts.select).toBeGreaterThanOrEqual(counts.choice * 3);
		expect(counts.select + counts.fill).toBeGreaterThanOrEqual(questions.length * 0.65);
		expect(counts.open).toBeGreaterThanOrEqual(2);
	});
});

/**
 * Each test runs the bison engine (`$lib/theory/bison`) on the grammar file a
 * question shows and compares what it computes with the question's key. A
 * select-all key is compared option by option, in the order of the file; where
 * only some options are computed, the others (statements of the slides) are
 * named in the test.
 */
describe('sdt: keys the engines compute', () => {
	const question = (id: string): Question => {
		const q = questions.find((x) => x.id === id);
		if (!q) throw new Error(`no question ${id}`);
		return q;
	};
	/** The code block of a question. */
	const codeOf = (id: string): string => {
		const code = question(id).code;
		if (code === undefined) throw new Error(`${id} has no code`);
		return code;
	};
	/** The key of a select-all question: whether each option is correct, in the order of the file. */
	const key = (id: string): boolean[] => {
		const q = question(id);
		if (q.kind !== 'select') throw new Error(`${id} is not a select-all question`);
		return q.options.map((o) => o.correct);
	};
	const optionTexts = (id: string): string[] => {
		const q = question(id);
		if (q.kind !== 'select') throw new Error(`${id} is not a select-all question`);
		return q.options.map((o) => o.text);
	};
	/** The key of a fill-in question: the answer of each blank. */
	const blanks = (id: string): string[] => {
		const q = question(id);
		if (q.kind !== 'fill') throw new Error(`${id} is not a fill-in question`);
		return q.blanks.map((b) => b.answer);
	};
	/** The entries of a key at the given places. */
	const at = (all: readonly boolean[], places: readonly number[]) => places.map((i) => all[i]);

	/** The reductions by a rule written as bison writes it (`exp: exp '+' term`), as indexes of steps. */
	const reductions = (parser: BisonParser, t: Translation, rule: string): number[] => {
		const found = parser.spec.rules.find((r) => ruleText(r) === rule);
		if (!found) throw new Error(`no rule ${rule}`);
		return t.steps.flatMap((s, i) => (s.kind === 'reduce' && s.rule === found.id ? [i] : []));
	};
	const cellOf = (step: TranslationStep, n: number) =>
		step.stack[step.refs.find((r) => r.n === n)!.cell];
	/** `$n` of a reduction, as the page writes the value. */
	const dollar = (step: TranslationStep, n: number) => formatValue(cellOf(step, n).value);
	/** The symbols on the stack before a step, bottom first, without the bottom marker. */
	const symbols = (step: TranslationStep) => step.stack.slice(1).map((c) => c.symbol);
	/** The tree the actions built, as `If(E1, If(E2, S1, S2))`. */
	const built = (t: Translation): ParseNode => valueTree(t.value!)!.tree;
	/** The grouping of a parse tree of E → 'X' | E '+' E: `(X+X)+X`. */
	const grouping = (tree: ParseNode): string => {
		const text = (n: ParseNode): string =>
			n.terminal
				? n.symbol.replace(/'/g, '')
				: n.children.length === 1
					? text(n.children[0])
					: `(${n.children.map(text).join('')})`;
		return text(tree).replace(/^\((.*)\)$/, '$1');
	};
	/** The conflict of a parser on a token. */
	const conflictOn = (parser: BisonParser, token: string): ConflictReport => {
		const found = parser.conflicts.filter((c) => c.token === token);
		if (found.length !== 1) throw new Error(`${found.length} conflicts on ${token}`);
		return found[0];
	};

	it('sdt-calculator-action-order: the reductions of 8 - 2 * 3 and their values', () => {
		const id = 'sdt-calculator-action-order';
		const { parser, translation: t } = run(`%token NUM ID\n\n%%\n\n${codeOf(id)}\n`, '8 - 2 * 3');
		expect(t.outcome).toBe('accept');
		const times = reductions(parser, t, "term: term '*' factor");
		const minus = reductions(parser, t, "exp: exp '-' term");
		expect([times.length, minus.length]).toEqual([1, 1]);
		const shifts = t.steps.flatMap((s, i) => (s.kind === 'shift' ? [i] : []));
		const shiftOfMinus = t.steps.findIndex((s) => s.kind === 'shift' && s.lookup.token === "'-'");
		const atMinus = t.steps[minus[0]];
		const pushed = t.steps[minus[0] + 1].stack.at(-1)!;
		expect([
			// `$$ = $1 * $3` runs before `$$ = $1 - $3`.
			times[0] < minus[0],
			// When `$$ = $1 - $3` runs, `$3` is 6.
			dollar(atMinus, 3) === '6',
			// It runs as soon as `-` has been shifted.
			minus[0] === shiftOfMinus + 1,
			// It is called at the reduction, before the `exp` of the left-hand side is pushed: the
			// stack of that step ends with the right-hand side, and the next one with `exp` and `$$`.
			symbols(atMinus).slice(-3).join(' ') === "exp '-' term" &&
				pushed.symbol === 'exp' &&
				formatValue(pushed.value) === formatValue(atMinus.result!),
			// At some point it runs with `$3` equal to 2.
			minus.some((i) => dollar(t.steps[i], 3) === '2'),
			// All five tokens have been shifted before either action runs.
			shifts.length === 5 && shifts[4] < Math.min(times[0], minus[0]),
			// At the end the value of `exp` is 2.
			valueOf(t) === '2',
			// When `$$ = $1 * $3` runs, the stack holds only `term '*' factor`.
			symbols(t.steps[times[0]]).join(' ') === "term '*' factor"
		]).toEqual(key(id));
		expect(symbols(t.steps[times[0]]).join(' ')).toBe("exp '-' term '*' factor");
	});

	it('sdt-dollar-references: what $$ and $n are in the whileStmt rule', () => {
		const id = 'sdt-dollar-references';
		// The file of the question, with a rule for each of its two other non-terminals.
		const file = `${codeOf(id)}\n\nexp  : 'e' { $$ = new Exp (); } ;\nstmt : 's' { $$ = new Stmt (); } ;\n`;
		const { parser, translation: t } = run(file, 'while lparen e rparen s');
		expect(t.outcome).toBe('accept');
		const spec = parser.spec;
		const rule = spec.rules.find((r) => r.lhs === 'whileStmt')!;
		const at1 = reductions(parser, t, ruleText(rule));
		expect(at1.length).toBe(1);
		const step = t.steps[at1[0]];
		const pushed = t.steps[at1[0] + 1].stack.at(-1)!;
		const member = (name: string) => spec.symbols.find((s) => s.name === name)!.type;
		const cType = (name: string) =>
			spec.union!.fields.find((f) => f.name === member(name))?.type ?? null;
		const kindOf = (name: string) => spec.symbols.find((s) => s.name === name)!.kind;
		const used = rule.action!.refs.flatMap((r) => (r.n === null ? [] : [r.n]));
		expect(rule.rhs.length).toBe(5);
		expect([
			// `$$` stands for the value of `whileStmt`.
			pushed.symbol === 'whileStmt' && formatValue(pushed.value) === formatValue(step.result!),
			// `$3` stands for the value of `exp`, the first non-terminal of the right-hand side.
			cellOf(step, 3).symbol === 'exp' &&
				rule.rhs.find((x) => kindOf(x) === 'nonterminal') === 'exp',
			// `$4` stands for the value of `stmt`.
			cellOf(step, 4).symbol === 'stmt',
			// `$3` and `$5` are of type `TreePtr`.
			[3, 5].every((n) => cType(cellOf(step, n).symbol!) === 'TreePtr'),
			// `$$` is kept in the union member `iVal`.
			member('whileStmt') === 'iVal',
			// The action passes two of the five values to the node, and none of a token.
			used.length === 2 && used.every((n) => kindOf(cellOf(step, n).symbol!) === 'nonterminal'),
			// The action is called after `whileStmt` has been pushed.
			symbols(step).includes('whileStmt')
		]).toEqual(key(id));
		expect(cellOf(step, 4).symbol).toBe('RPAREN');
		expect(cellOf(step, 5).symbol).toBe('stmt');
		expect(treeText(built(t))).toBe('TreeNode(StmtK, WhileK, Exp, Stmt)');
	});

	it('sdt-union-value-types: the types of $$ and $n, and yylval as $1', () => {
		const id = 'sdt-union-value-types';
		const code = codeOf(id);
		// The declarations of parser.yy, with the rule of the options and one that reads a REAL.
		const file = `${code.slice(0, code.indexOf('// scanner.l'))}
%%

expr : NAME '(' args ')'   { $$ = new Call ($1, $3); } ;
args : REAL                { $$ = new Real ($1); } ;
`;
		const { parser, translation: t } = run(file, 'f ( 2.5 )');
		expect(t.outcome).toBe('accept');
		const spec = parser.spec;
		const member = (name: string) => spec.symbols.find((s) => s.name === name)!.type;
		const cType = (name: string) =>
			spec.union!.fields.find((f) => f.name === member(name))?.type ?? null;
		const expr = spec.rules.find((r) => r.lhs === 'expr')!;
		const real = t.steps[reductions(parser, t, 'args: REAL')[0]];
		// Computed: the second, third and fifth options. The others state the slides' declarations.
		expect([
			// In `expr : NAME '(' args ')'`, `$1` is a `char*` and `$3` is a `TreePtr`.
			cType(expr.rhs[0]) === 'char*' && cType(expr.rhs[2]) === 'TreePtr',
			// In that rule, `$$` is kept in the union member `dVal`.
			member(expr.lhs) === 'dVal',
			// The number the scanner put in `yylval` is the `$n` of that `REAL` in its rule.
			cellOf(real, 1).symbol === 'REAL' && dollar(real, 1) === '2.5'
		]).toEqual(at(key(id), [1, 2, 4]));
	});

	it('sdt-midrule-action-values: $2, $3 and the value of pair on 4 7', () => {
		const id = 'sdt-midrule-action-values';
		const { parser, translation: t } = run(codeOf(id), '4 7');
		const pair = parser.spec.rules.find((r) => r.lhs === 'pair')!;
		const last = t.steps[reductions(parser, t, ruleText(pair))[0]];
		expect(dollar(last, 1)).toBe('4');
		expect([dollar(last, 2), dollar(last, 3), valueOf(t)]).toEqual(blanks(id));
	});

	it('sdt-list-value-trace: the reductions by list : list , item', () => {
		const id = 'sdt-list-value-trace';
		const { parser, translation: t } = run(codeOf(id), '3 , [ 1 , 4 ] , 2');
		const by = reductions(parser, t, "list: list ',' item").map((i) => t.steps[i]);
		expect(by.length).toBe(3);
		expect([dollar(by[0], 1), dollar(by[0], 3), dollar(by.at(-1)!, 1), valueOf(t)]).toEqual(
			blanks(id)
		);
	});

	it('sdt-postfix-output-order: what the actions print on 1 + 2 + 3 * 4', () => {
		const id = 'sdt-postfix-output-order';
		const { translation: t } = run(codeOf(id), '1 + 2 + 3 * 4');
		expect(t.outcome).toBe('accept');
		const output = t.output.map((o) => o.text).join('');
		expect(output.trim()).toBe(blanks(id)[0]);
	});

	it('sdt-precedence-shift-cases: how each conflict is settled', () => {
		const id = 'sdt-precedence-shift-cases';
		const { parser } = run(codeOf(id), '1');
		const shifts = optionTexts(id).map((text) => {
			const m = /^`E (.) E` on top of the stack, next token `(.)`$/.exec(text);
			if (!m) throw new Error(`option not read: ${text}`);
			const [, operator, next] = m;
			const conflict = parser.conflicts.find(
				(c) => c.token === `'${next}'` && c.items[1] === `E: E '${operator}' E •`
			);
			if (!conflict) throw new Error(`no conflict for: ${text}`);
			expect(conflict.by, text).toBe('precedence');
			return conflict.chosen === 'shift';
		});
		expect(shifts).toEqual(key(id));
	});

	it('sdt-precedence-line-order: the tokens above POWER', () => {
		const id = 'sdt-precedence-line-order';
		const { parser } = run(`${codeOf(id)}\n\n%%\n\ne : NUM ;\n`, '1');
		const level = (name: string) =>
			parser.spec.precedence.find((p) => p.tokens.includes(name))?.level ?? null;
		const power = level('POWER')!;
		const higher = optionTexts(id).map((text) => {
			const own = level(text.replace(/`/g, ''));
			return own !== null && own > power;
		});
		expect(higher).toEqual(key(id));
	});

	it('sdt-shift-reduce-grouping: the parse of X+X+X with each line in front', () => {
		const id = 'sdt-shift-reduce-grouping';
		const code = codeOf(id);
		expect(grouping(run(code, 'X+X+X').translation.tree!)).toBe('X+(X+X)');
		const left = optionTexts(id).map((text) => {
			const { translation: t } = run(`${text.replace(/`/g, '')}\n${code}`, 'X+X+X');
			return grouping(t.tree!) === '(X+X)+X';
		});
		expect(left).toEqual(key(id));
	});

	it('sdt-conflict-kinds: the conflicts of the two files', () => {
		const id = 'sdt-conflict-kinds';
		const files = /^File 1:\n([\s\S]*)\nFile 2:\n([\s\S]*)$/.exec(codeOf(id))!;
		const one = run(files[1], 'X+X+X');
		const two = run(files[2], 'X');
		const sr = conflictOn(one.parser, "'+'");
		const rr = two.parser.conflicts[0];
		const complete = (item: string) => item.endsWith('•');
		// Computed: every option but the seventh, which states the slides' remedy.
		expect([
			// For file 1, Bison reports a shift/reduce conflict.
			one.parser.unresolved.sr === 1 && one.parser.unresolved.rr === 0,
			// For file 2, Bison reports a reduce/reduce conflict.
			two.parser.unresolved.rr === 1 && two.parser.unresolved.sr === 0,
			// In the conflict of file 1, one of the two completes a rule and the other does not.
			sr.kind === 'shift/reduce' && sr.items.filter(complete).length === 1,
			// The conflict of file 2: the same token could complete two different rules.
			rr.kind === 'reduce/reduce' && rr.items.every(complete) && rr.rules[0] !== rr.rules[1],
			// The parser for file 1 parses X+X+X as (X+X)+X.
			grouping(one.translation.tree!) === '(X+X)+X',
			// Bison resolves the conflict of file 2 by shifting.
			rr.chosen === 'shift',
			// Bison generates no parser for file 1.
			one.parser.table === null || one.translation.outcome !== 'accept'
		]).toEqual(at(key(id), [0, 1, 2, 3, 4, 5, 7]));
		expect(grouping(one.translation.tree!)).toBe('X+(X+X)');
	});

	it('sdt-if-tree-slide: the tree of if (E1) if (E2) S1 else S2', () => {
		const id = 'sdt-if-tree-slide';
		// The grammar of the question as a grammar file whose actions build the If nodes
		// (E and the other statement are IDs); the question shows it in lecture notation.
		const input = 'if (E1) if (E2) S1 else S2';
		expect(question(id).prompt).toContain(`\`${input}\``);
		const { parser, translation: t } = run(DANGLING_ELSE, input);
		const conflict = conflictOn(parser, 'ELSE');
		const tree = built(t);
		expect(treeText(tree)).toBe('If(E1, If(E2, S1, S2))');
		// The tree the question draws has these labels, read line by line.
		const levels: string[] = [];
		for (let row = [tree]; row.length > 0; row = row.flatMap((n) => n.children))
			levels.push(...row.map((n) => n.symbol.toLowerCase()));
		const drawn = codeOf(id).split('\n\n')[1];
		expect((drawn.match(/[A-Za-z]\w*/g) ?? []).map((x) => x.toLowerCase())).toEqual(levels);

		const nodes: ParseNode[] = [];
		const walk = (n: ParseNode) => {
			nodes.push(n);
			n.children.forEach(walk);
		};
		walk(tree);
		const leaves = nodes.filter((n) => n.children.length === 0).map((n) => n.symbol);
		const withElse = nodes.find((n) => n.children.length === 3 && n.children[2].symbol === 'S2')!;
		const lexemes = t.tokens.map((x) => x.lexeme);
		// Computed: every option but the third, which is about the other parse of the input.
		expect([
			// The tree results from shifting `else` at the point shown.
			conflict.kind === 'shift/reduce' && conflict.chosen === 'shift',
			// `S2` is the else part of the `if` whose condition is `E2`.
			withElse.children[0].symbol === 'E2',
			// For Bison to act as it does, `else` must have a precedence declaration.
			conflict.by === 'precedence' || parser.spec.precedence.length > 0,
			// The tree drawn is the parse tree: its leaves spell the input.
			leaves.join(' ') === lexemes.join(' '),
			// The two actions make a reduce/reduce conflict.
			conflict.kind === 'reduce/reduce',
			// A node for each `if`, none for a parenthesis or for `else`.
			nodes.filter((n) => n.symbol === 'If').length === lexemes.filter((x) => x === 'if').length &&
				!nodes.some((n) => ['(', ')', 'else'].includes(n.symbol.toLowerCase()))
		]).toEqual(at(key(id), [0, 1, 3, 4, 5, 6]));
	});

	it('sdt-else-precedence-rules: then, else and the declarations', () => {
		const id = 'sdt-else-precedence-rules';
		// S → if E then S | if E then S else S | OTHER as a grammar file; E is an ID.
		const rules = `%%

S : IF E THEN S          { $$ = new If ($2, $4); }
  | IF E THEN S ELSE S   { $$ = new If ($2, $4, $6); }
  | OTHER                { $$ = new Other (); }
  ;

E : ID ;
`;
		const input = 'if a then if b then other else other';
		const shifted = 'If(a, If(b, Other, Other))';
		const settle = (declarations: string) => {
			const { parser, translation: t } = run(`${declarations}\n\n${rules}`, input);
			return {
				conflict: conflictOn(parser, 'ELSE'),
				reported: parser.unresolved.sr,
				tree: t.value ? treeText(built(t)) : null
			};
		};
		const none = settle('%token IF THEN ELSE OTHER ID');
		const elseHigher = settle('%token IF OTHER ID\n%nonassoc THEN\n%nonassoc ELSE');
		const elseLower = settle('%token IF OTHER ID\n%nonassoc ELSE\n%nonassoc THEN');
		const elseAlone = settle('%token IF THEN OTHER ID\n%nonassoc ELSE');
		const sameLeft = settle('%token IF OTHER ID\n%left THEN ELSE');
		// Computed: the first five options. The last two state the slides. Only how the conflict
		// is settled is compared: the engine's table is the canonical LR(1) one, and after a
		// reduction on `else` its parse can go on where bison's LALR(1) parser reports an error.
		expect([
			// The rule `S → if E then S` has the precedence of `then`: a precedence for `else`
			// alone settles nothing, and with `then` above `else` the rule wins.
			elseAlone.conflict.by === 'default' &&
				elseLower.conflict.by === 'precedence' &&
				elseLower.conflict.chosen === 'reduce',
			// Declaring `else` with higher precedence than `then` eliminates the conflict.
			none.reported === 1 && elseHigher.reported === 0,
			// Then the parser shifts `else`: the input terminal is higher than the rule.
			elseHigher.conflict.by === 'precedence' &&
				elseHigher.conflict.chosen === 'shift' &&
				elseHigher.tree === shifted,
			// With no precedence declared, the parser reduces.
			none.conflict.chosen === 'reduce',
			// With `then` and `else` on one `%left` line, the parser shifts `else`.
			sameLeft.conflict.chosen === 'shift'
		]).toEqual(at(key(id), [0, 1, 2, 3, 4]));
		expect(none.tree).toBe(shifted);
	});

	it('sdt-else-nesting: the if of each else', () => {
		const id = 'sdt-else-nesting';
		const input = /`(if \(E1\) [^`]+)`/.exec(question(id).prompt)![1];
		expect(input).toBe('if (E1) if (E2) if (E3) S1 else S2 else S3');
		// The grammar of the question as a grammar file whose actions build the If nodes.
		const { translation: t } = run(DANGLING_ELSE, input);
		const tree = built(t);
		expect(treeText(tree)).toBe('If(E1, If(E2, If(E3, S1, S2), S3))');
		/** The else part of each `if`, by its condition; null for an `if` without one. */
		const elseOf = new Map<string, string | null>();
		const walk = (n: ParseNode) => {
			if (n.symbol === 'If') elseOf.set(n.children[0].symbol, n.children[2]?.symbol ?? null);
			n.children.forEach(walk);
		};
		walk(tree);
		const ifOf = (part: string | null) => [...elseOf].filter(([, e]) => e === part).map(([c]) => c);
		expect([ifOf('S2'), ifOf('S3'), ifOf(null)]).toEqual(blanks(id).map((b) => [b]));
	});

	it('sdt-tree-node-count: the parse tree and the nodes the actions make', () => {
		const id = 'sdt-tree-node-count';
		const { translation: t } = run(codeOf(id), '( 1 + 2 ) * 3');
		expect(t.outcome).toBe('accept');
		let labeledE = 0;
		let leaves = 0;
		const walk = (n: ParseNode) => {
			if (n.symbol === 'E') labeledE++;
			if (n.children.length === 0) leaves++;
			n.children.forEach(walk);
		};
		walk(t.tree!);
		const made = t.steps.flatMap((s) =>
			s.effects.flatMap((e) => (e.kind === 'node' && e.value.kind === 'node' ? [e.value.name] : []))
		);
		expect([String(labeledE), String(leaves), String(made.length), made.at(-1)]).toEqual(
			blanks(id)
		);
		expect(treeText(built(t))).toBe('Times(Plus(Const(1), Const(2)), Const(3))');
	});
});
