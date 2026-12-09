import { describe, expect, it } from 'vitest';
import { matches } from '$lib/components/exam/match';
import type { Question } from '$lib/components/exam/types';
import {
	applyStep,
	bracketForm,
	derivationFromTree,
	enumerateLanguage,
	isFiniteLanguage,
	nonterminalPositions,
	parseGrammar,
	parseTrees,
	recognizes,
	tokenizeInput,
	treeEquals,
	treeFromDerivation,
	type Derivation,
	type Grammar,
	type ParseNode,
	type SententialForm
} from '$lib/theory/grammar';
import { fileProblems, kindCounts } from './check';
import { questions } from './grammars';

describe('practice exam bank: grammars', () => {
	it('has no question with a problem', () => {
		expect(fileProblems(questions, 'grammars')).toEqual([]);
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

/** The grammar at the top of a code block, and what stands under the blank line after it. */
function codeParts(code: string | undefined): { grammar: Grammar; rest: string } {
	const [top, ...rest] = (code ?? '').split('\n\n');
	return { grammar: grammarOf(top), rest: rest.join('\n\n') };
}

/** The symbols of a sentential form of `g`; `ε` writes the empty form. */
function symbolsOf(g: Grammar, text: string): SententialForm {
	const { tokens, diagnostics } = tokenizeInput(text, [...g.terminals, ...g.nonterminals]);
	expect(diagnostics).toEqual([]);
	return tokens;
}

/** The tokens of a string of terminals of `g`, or null when it holds anything else. */
function sentenceOf(g: Grammar, text: string): string[] | null {
	const { tokens, diagnostics } = tokenizeInput(text, g.terminals);
	return diagnostics.length > 0 ? null : tokens;
}

const written = (form: readonly string[]): string => form.join(' ');
const unmarked = (text: string): string => text.replaceAll('`', '').trim();

/** Every step that turns `from` into `to`: the position replaced and the production used. */
function readings(
	g: Grammar,
	from: SententialForm,
	to: SententialForm
): { index: number; production: number }[] {
	const out: { index: number; production: number }[] = [];
	for (const index of nonterminalPositions(g, from)) {
		for (const p of g.productions) {
			if (p.lhs === from[index] && written(applyStep(from, index, p)) === written(to))
				out.push({ index, production: p.id });
		}
	}
	return out;
}

/**
 * A chain `S → A B → a B → a b` as a derivation, or null when one of its
 * steps is not a derivation step. No step of the chains below can be read in
 * two ways.
 */
function derivationOf(g: Grammar, chain: string): Derivation | null {
	const forms = unmarked(chain)
		.split('→')
		.map((form) => symbolsOf(g, form));
	const steps: Derivation['steps'] = [];
	for (let k = 0; k + 1 < forms.length; k++) {
		const ways = readings(g, forms[k], forms[k + 1]);
		if (ways.length === 0) return null;
		expect(ways).toHaveLength(1);
		steps.push({ ...ways[0], form: forms[k + 1] });
	}
	return { start: forms[0], steps };
}

const formsOf = (d: Derivation): string[] => [d.start, ...d.steps.map((s) => s.form)].map(written);

/** Whether every step replaces the leftmost (or the rightmost) non-terminal of the form before it. */
function inOrder(g: Grammar, d: Derivation, order: 'leftmost' | 'rightmost'): boolean {
	const forms = [d.start, ...d.steps.map((s) => s.form)];
	return d.steps.every((step, k) => {
		const at = nonterminalPositions(g, forms[k]);
		return step.index === (order === 'leftmost' ? at[0] : at[at.length - 1]);
	});
}

/**
 * Every derivation of `sentence` from the start symbol, one per sequence of
 * sentential forms. The search stops at a form longer than the sentence,
 * which loses nothing in a grammar without ε-productions, and it ends because
 * no production of the grammars below replaces a non-terminal by a single
 * non-terminal.
 */
function derivationsOf(g: Grammar, sentence: readonly string[]): Derivation[] {
	const isNonterminal = new Set(g.nonterminals);
	for (const p of g.productions) {
		if (p.rhs.length === 0 || (p.rhs.length === 1 && isNonterminal.has(p.rhs[0])))
			throw new Error('derivationsOf: the grammar has an ε-production or a unit production');
	}
	const found = new Map<string, Derivation>();
	const walk = (form: SententialForm, steps: Derivation['steps']): void => {
		const at = nonterminalPositions(g, form);
		if (at.length === 0) {
			const d = { start: [g.start], steps };
			if (written(form) === written(sentence)) found.set(formsOf(d).join(' → '), d);
			return;
		}
		for (const index of at) {
			for (const p of g.productions) {
				if (p.lhs !== form[index]) continue;
				const next = applyStep(form, index, p);
				if (next.length <= sentence.length)
					walk(next, [...steps, { index, production: p.id, form: next }]);
			}
		}
	};
	walk([g.start], []);
	return [...found.values()];
}

/** The one parse tree of a string that has exactly one. */
function onlyTree(g: Grammar, text: string): ParseNode {
	const tokens = sentenceOf(g, text);
	if (!tokens) throw new Error(`not a string of terminals: ${text}`);
	const { trees } = parseTrees(g, tokens);
	expect(trees).toHaveLength(1);
	return trees[0];
}

/** How many parse trees a string of terminals has. */
function treeCount(g: Grammar, text: string): number {
	const tokens = sentenceOf(g, text);
	if (!tokens) throw new Error(`not a string of terminals: ${text}`);
	const { trees, truncated } = parseTrees(g, tokens, { limit: 1000 });
	expect(truncated).toBe(false);
	return trees.length;
}

/** The token ranges [start, end) that the nodes of a tree cover. */
function spansOf(tree: ParseNode): Set<string> {
	const out = new Set<string>();
	const open = [tree];
	while (open.length > 0) {
		const node = open.pop()!;
		if (!node.terminal) out.add(`${node.start}-${node.end}`);
		open.push(...node.children);
	}
	return out;
}

/**
 * Whether `plain`, a string with one parse tree, groups as `grouped`, a copy
 * of it with pairs of parentheses added: each added pair encloses what one
 * node of the tree derives. The strings below hold no parentheses of their own.
 */
function groupsAs(g: Grammar, plain: string, grouped: string): boolean {
	const spans = spansOf(onlyTree(g, plain));
	const open: number[] = [];
	const pairs: string[] = [];
	const rest: string[] = [];
	for (const token of symbolsOf(g, grouped)) {
		if (token === '(') open.push(rest.length);
		else if (token === ')') pairs.push(`${open.pop()}-${rest.length}`);
		else rest.push(token);
	}
	expect(written(rest)).toBe(written(symbolsOf(g, plain)));
	return pairs.every((pair) => spans.has(pair));
}

describe('grammars: keys the engines compute', () => {
	it('grammars-tuple-of-grammar: N, T, S and the number of productions', () => {
		const q = question('grammars-tuple-of-grammar', 'fill');
		const g = grammarOf(q.code ?? '');
		const computed = [
			`{ ${g.nonterminals.join(', ')} }`,
			`{ ${g.terminals.join(', ')} }`,
			g.start,
			String(g.productions.length)
		];
		expect(q.blanks).toHaveLength(computed.length);
		computed.forEach((value, i) => expect(matches(q.blanks[i], value), value).toBe(true));
		expect(g.terminals).toHaveLength(7);
	});

	it('grammars-dangling-else-tuple: the four-tuple of the conditional grammar', () => {
		const q = question('grammars-dangling-else-tuple', 'select');
		const g = grammarOf(q.code ?? '');
		const N = new Set(g.nonterminals);
		const T = new Set(g.terminals);
		// The options in the order of the file.
		const computed = [
			g.productions.length === 3 && g.productions.every((p) => p.lhs === 'E'),
			g.productions.length === 1,
			N.has('OTHER'),
			T.has('|'),
			T.size === 3 && ['if', 'then', 'else'].every((t) => T.has(t)),
			N.has('E') && T.has('E')
		];
		expect(keyOf(q)).toEqual(computed);
		expect([...T].sort()).toEqual(['OTHER', 'else', 'if', 'then']);
		expect(g.start).toBe('E');
	});

	it('grammars-language-membership: which strings are in L(G)', () => {
		const q = question('grammars-language-membership', 'select');
		const g = grammarOf(q.code ?? '');
		expect(g.start).toBe('List');
		// The prompt reads the grammar as a plain one: the braces are terminals, not EBNF.
		expect(q.prompt).toContain('`{` and `}` are terminals');
		expect(g.terminals).toEqual(expect.arrayContaining(['{', '}']));
		const computed = q.options.map((o) => {
			const tokens = sentenceOf(g, unmarked(o.text));
			return tokens !== null && recognizes(g, tokens);
		});
		expect(keyOf(q)).toEqual(computed);
		// The option with a non-terminal in it is a sentential form: the start symbol derives it.
		const form = q.options.map((o) => unmarked(o.text)).filter((text) => !sentenceOf(g, text));
		expect(form).toEqual(['id = Expr']);
		expect(derivationOf(g, 'List → Stmt → id = Expr')).not.toBeNull();
	});

	it('grammars-ones-then-zero: the language and the derivations of S → 1 A, A → 0 | 1 A', () => {
		const q = question('grammars-ones-then-zero', 'select');
		const g = grammarOf(q.code ?? '');
		// The sentences of up to 10 tokens stand for the language where a statement is about
		// all of it: they are the strings of 11*0, one of each length from 2 on.
		const { strings } = enumerateLanguage(g, { maxLength: 10, limit: 1000 });
		const oneOrMoreOnesThenZero = strings.map((s) => s.join('')).join(' ');
		expect(oneOrMoreOnesThenZero).toBe(
			Array.from({ length: 9 }, (_, k) => `${'1'.repeat(k + 1)}0`).join(' ')
		);
		// Whether every sentential form of up to 10 symbols that S derives holds at most one
		// non-terminal: a step on such a form is leftmost and rightmost at once.
		const seen = new Set<string>();
		let forms: SententialForm[] = [[g.start]];
		let oneNonterminal = true;
		while (forms.length > 0) {
			const next: SententialForm[] = [];
			for (const form of forms) {
				const at = nonterminalPositions(g, form);
				if (at.length > 1) oneNonterminal = false;
				for (const index of at) {
					for (const p of g.productions) {
						if (p.lhs !== form[index]) continue;
						const made = applyStep(form, index, p);
						if (made.length > 10 || seen.has(written(made))) continue;
						seen.add(written(made));
						next.push(made);
					}
				}
			}
			forms = next;
		}
		// The options in the order of the file.
		const computed = [
			recognizes(g, ['1', '1']),
			recognizes(g, ['0']),
			isFiniteLanguage(g),
			// 1*0 matches 0 as well, so the two languages are the same only if 0 is a sentence.
			recognizes(g, ['0']),
			strings.some((s) => parseTrees(g, s).trees.length > 1),
			oneNonterminal
		];
		expect(keyOf(q)).toEqual(computed);
	});

	it('grammars-step-arrows: →, →* and →+ between sentential forms', () => {
		const q = question('grammars-step-arrows', 'select');
		const g = grammarOf(q.code ?? '');
		const isNonterminal = new Set(g.nonterminals);
		const count = (form: SententialForm, nonterminal: boolean): number =>
			form.filter((s) => isNonterminal.has(s) === nonterminal).length;
		// No production of this grammar has two non-terminals on its right-hand side, so a
		// form never gains a non-terminal; and no step removes a terminal. The forms with
		// no more terminals than the target are therefore finitely many, and the search
		// over them is complete.
		expect(g.productions.every((p) => count(p.rhs, true) <= 1)).toBe(true);
		const successors = (form: SententialForm): SententialForm[] =>
			nonterminalPositions(g, form).flatMap((index) =>
				g.productions.filter((p) => p.lhs === form[index]).map((p) => applyStep(form, index, p))
			);
		/** `from` →* `to`. */
		const derives = (from: SententialForm, to: SententialForm): boolean => {
			const seen = new Set([written(from)]);
			const open = [from];
			while (open.length > 0) {
				const form = open.pop()!;
				if (written(form) === written(to)) return true;
				for (const next of successors(form)) {
					if (count(next, false) > count(to, false) || seen.has(written(next))) continue;
					seen.add(written(next));
					open.push(next);
				}
			}
			return false;
		};
		const computed = q.options.map((o) => {
			const m = /^(.+?) (→[*+]?) (.+)$/.exec(unmarked(o.text));
			if (!m) throw new Error(`not a statement about a derivation: ${o.text}`);
			const from = symbolsOf(g, m[1]);
			const to = symbolsOf(g, m[3]);
			if (m[2] === '→*') return derives(from, to);
			if (m[2] === '→+') return successors(from).some((next) => derives(next, to));
			return readings(g, from, to).length > 0;
		});
		expect(keyOf(q)).toEqual(computed);
	});

	it('grammars-rightmost-select: which chains are rightmost derivations', () => {
		const q = question('grammars-rightmost-select', 'select');
		const g = grammarOf(q.code ?? '');
		const computed = q.options.map((o) => {
			const d = derivationOf(g, o.text);
			return d !== null && inOrder(g, d, 'rightmost');
		});
		expect(keyOf(q)).toEqual(computed);
		// What the reasons say about the three chains that are not rightmost derivations.
		const kinds = q.options
			.filter((o) => !o.correct)
			.map((o) => {
				const d = derivationOf(g, o.text);
				if (!d) return 'no derivation';
				return inOrder(g, d, 'leftmost') ? 'leftmost' : 'mixed';
			});
		expect(kinds).toEqual(['leftmost', 'mixed', 'no derivation']);
	});

	it('grammars-rightmost-forms: the rightmost derivation of not id and ( id )', () => {
		const q = question('grammars-rightmost-forms', 'fill');
		const { grammar: g, rest } = codeParts(q.code);
		const shown = rest.split('→').map((part) => part.trim());
		const tree = onlyTree(g, shown[shown.length - 1]);
		const forms = formsOf(derivationFromTree(g, tree, 'rightmost'));
		expect(forms).toHaveLength(shown.length);
		expect(forms).toHaveLength(7 + 1);
		let blanks = 0;
		shown.forEach((part, k) => {
			const mark = /^\[\[(\d+)\]\]$/.exec(part);
			if (mark) {
				blanks++;
				expect(matches(q.blanks[Number(mark[1]) - 1], forms[k]), forms[k]).toBe(true);
			} else expect(written(symbolsOf(g, part))).toBe(forms[k]);
		});
		expect(blanks).toBe(q.blanks.length);
		// `B and ( B )` in the second blank makes every step a derivation step as well, but the
		// chain is then not a rightmost derivation, and the blank does not take it.
		const [first, , third] = q.blanks.map((b) => b.answer);
		const other = derivationOf(
			g,
			rest.replace('[[1]]', first).replace('[[2]]', 'B and ( B )').replace('[[3]]', third)
		);
		if (!other) throw new Error('the other chain is not a derivation');
		expect(inOrder(g, other, 'rightmost')).toBe(false);
		expect(matches(q.blanks[1], 'B and ( B )')).toBe(false);
	});

	it('grammars-same-tree-leftmost: the leftmost derivation of the tree of a mixed derivation', () => {
		const q = question('grammars-same-tree-leftmost', 'fill');
		const { grammar: g, rest } = codeParts(q.code);
		const mixed = derivationOf(g, rest);
		if (!mixed) throw new Error('the chain under the grammar is not a derivation');
		expect(inOrder(g, mixed, 'leftmost')).toBe(false);
		expect(inOrder(g, mixed, 'rightmost')).toBe(false);
		const tree = treeFromDerivation(g, mixed);
		const forms = formsOf(derivationFromTree(g, tree, 'leftmost'));
		const shown = unmarked(q.prompt.slice(q.prompt.lastIndexOf('\n')))
			.split('→')
			.map((part) => part.trim());
		expect(forms).toHaveLength(shown.length);
		let blanks = 0;
		shown.forEach((part, k) => {
			const mark = /^\[\[(\d+)\]\]$/.exec(part);
			if (mark) {
				blanks++;
				expect(matches(q.blanks[Number(mark[1]) - 1], forms[k]), forms[k]).toBe(true);
			} else expect(written(symbolsOf(g, part))).toBe(forms[k]);
		});
		expect(blanks).toBe(q.blanks.length);
		// The string has a second tree, whose leftmost derivation passes through the same shown forms.
		const sentence = mixed.steps[mixed.steps.length - 1].form;
		const others = parseTrees(g, sentence).trees.filter((t) => !treeEquals(t, tree));
		expect(others).toHaveLength(1);
		const other = formsOf(derivationFromTree(g, others[0], 'leftmost'));
		expect(other.slice(3)).toEqual(forms.slice(3));
		expect(matches(q.blanks[0], other[1])).toBe(false);
		expect(matches(q.blanks[1], other[2])).toBe(false);
	});

	it('grammars-count-derivations: trees, derivations, steps and mixed derivations of a a b b', () => {
		const q = question('grammars-count-derivations', 'fill');
		const g = grammarOf(q.code ?? '');
		const sentence = 'a a b b';
		expect(q.prompt).toContain(`\`${sentence}\``);
		const all = derivationsOf(g, sentence.split(' '));
		const lengths = new Set(all.map((d) => d.steps.length));
		expect(lengths.size).toBe(1);
		const mixed = all.filter((d) => !inOrder(g, d, 'leftmost') && !inOrder(g, d, 'rightmost'));
		const computed = [treeCount(g, sentence), all.length, [...lengths][0], mixed.length];
		expect(q.blanks).toHaveLength(computed.length);
		computed.forEach((n, i) =>
			expect(matches(q.blanks[i], String(n)), `blank ${i + 1}`).toBe(true)
		);
		// Each derivation defines the one tree.
		const tree = onlyTree(g, sentence);
		expect(all.every((d) => treeEquals(treeFromDerivation(g, d), tree))).toBe(true);
	});

	it('grammars-tree-derivations: the derivations of the tree of x x c y', () => {
		const q = question('grammars-tree-derivations', 'select');
		const { grammar: g } = codeParts(q.code);
		const sentence = 'x x c y';
		expect(q.prompt).toContain(`\`${sentence}\``);
		const tree = onlyTree(g, sentence);
		// The tree drawn under the grammar, written on one line.
		expect(bracketForm(tree)).toBe('S( A( x A(x) ) c B(y) )');
		const all = derivationsOf(g, sentence.split(' '));
		const defines = (chain: string): boolean => {
			const d = derivationOf(g, chain);
			return d !== null && treeEquals(treeFromDerivation(g, d), tree);
		};
		// The options in the order of the file: three chains, then two statements.
		const chains = q.options.slice(0, 3).map((o) => /^`([^`]+)`/.exec(o.text)![1]);
		const computed = [
			...chains.map(defines),
			all.every((d) => d.steps.length === 4),
			all.length === 3
		];
		expect(keyOf(q)).toEqual(computed);
		// The three chains are the three derivations: leftmost, rightmost and the mixed one.
		expect(new Set(chains.map((c) => formsOf(derivationOf(g, c)!).join(' → ')))).toEqual(
			new Set(all.map((d) => formsOf(d).join(' → ')))
		);
	});

	it('grammars-steps-per-tree: the leftmost and the rightmost derivation have the same length', () => {
		const q = question('grammars-steps-per-tree', 'choice');
		const g = grammarOf(q.code ?? '');
		const sentence = 'int * int + int';
		expect(q.prompt).toContain(`\`${sentence}\``);
		const tree = onlyTree(g, sentence);
		const leftmost = derivationFromTree(g, tree, 'leftmost').steps.length;
		const rightmost = derivationFromTree(g, tree, 'rightmost').steps.length;
		expect(q.prompt).toContain(`leftmost derivation takes ${leftmost} steps`);
		// The options in the order of the file.
		const computed = [rightmost === leftmost, rightmost < leftmost, rightmost > leftmost, false];
		expect(keyOf(q)).toEqual(computed);
		expect(q.options[0].text).toBe(`Exactly ${rightmost}.`);
	});

	it('grammars-count-parse-trees: the number of parse trees of each string', () => {
		const q = question('grammars-count-parse-trees', 'fill');
		const { grammar: g, rest } = codeParts(q.code);
		const lines = rest.split('\n');
		expect(lines).toHaveLength(q.blanks.length);
		for (const line of lines) {
			const m = /^(.+?)\s+\[\[(\d+)\]\]$/.exec(line);
			if (!m) throw new Error(`no blank on the line: ${line}`);
			const count = treeCount(g, m[1]);
			expect(matches(q.blanks[Number(m[2]) - 1], String(count)), `${m[1]}: ${count}`).toBe(true);
		}
	});

	it('grammars-cascade-reading: grouping, precedence and associativity by the grammar', () => {
		const q = question('grammars-cascade-reading', 'select');
		const g = grammarOf(q.code ?? '');
		// The definitions of the prompt, on the operands `int`.
		const left = (op: string): boolean =>
			groupsAs(g, `int ${op} int ${op} int`, `( int ${op} int ) ${op} int`);
		const right = (op: string): boolean =>
			groupsAs(g, `int ${op} int ${op} int`, `int ${op} ( int ${op} int )`);
		const tighter = (op: string, than: string): boolean =>
			groupsAs(g, `int ${op} int ${than} int`, `( int ${op} int ) ${than} int`) &&
			groupsAs(g, `int ${than} int ${op} int`, `int ${than} ( int ${op} int )`);
		const computed = q.options.map((o) => {
			let m = /^`([^`]+)` groups as `([^`]+)`\.$/.exec(o.text);
			if (m) return groupsAs(g, m[1], m[2]);
			m = /^`(.)` has higher precedence than `(.)`/.exec(o.text);
			if (m) return tighter(m[1], m[2]);
			m = /^`(.)` is (left|right)-associative\.$/.exec(o.text);
			if (m) return m[2] === 'left' ? left(m[1]) : right(m[1]);
			m = /^`([^`]+)` is not in the language\.$/.exec(o.text);
			if (m) return !recognizes(g, sentenceOf(g, m[1]) ?? ['?']);
			throw new Error(`a statement the test does not read: ${o.text}`);
		});
		expect(keyOf(q)).toEqual(computed);
		// Each operator associates one way only.
		expect([left('*'), right('*'), left('+'), right('+')]).toEqual([true, false, false, true]);
		// The premise of the prompt, on the sentences of up to 9 tokens: one parse tree each.
		const { strings, limited } = enumerateLanguage(g, { maxLength: 9, limit: 5000 });
		expect(limited).toBe(false);
		expect(strings.length).toBeGreaterThan(60);
		expect(strings.every((s) => parseTrees(g, s).trees.length === 1)).toBe(true);
	});

	it('the open questions state what the engines find', () => {
		// grammars-unbalanced-parenthesis: ( int ) ) is not in the language, ( int ) is.
		const arithmetic = grammarOf(question('grammars-unbalanced-parenthesis', 'open').code ?? '');
		expect(recognizes(arithmetic, ['(', 'int', ')', ')'])).toBe(false);
		expect(recognizes(arithmetic, ['(', 'int', ')'])).toBe(true);
		// grammars-left-recursion-grouping: one tree, grouped to the left.
		const cascade = grammarOf(question('grammars-left-recursion-grouping', 'open').code ?? '');
		expect(groupsAs(cascade, 'int + int + int', '( int + int ) + int')).toBe(true);
		expect(groupsAs(cascade, 'int + int + int', 'int + ( int + int )')).toBe(false);
	});
});
