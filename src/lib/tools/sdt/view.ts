/**
 * What the page writes about a translation: each step in words, the stack
 * cells with their values, the effects of an action, the rules and symbols
 * of the grammar file as bison numbers them, and the place in the file the
 * current step is about.
 */
import {
	ACCEPT_NAME,
	END_NAME,
	formatValue,
	ruleText,
	valueTree,
	type BisonParser,
	type BisonRule,
	type BisonSpec,
	type Effect,
	type StackCell,
	type Translation,
	type TranslationStep,
	type Value
} from '$lib/theory/bison';
import type { ParseNode } from '$lib/theory/grammar/types';
import type { Span } from '$lib/theory/regex/ast';

/** A value in a cell: blank when there is none. */
export const cellValue = (v: Value): string => (v.kind === 'unset' ? '' : formatValue(v));

/** `$1 = 4`, `$$ = TreeNode #3`. */
export const assignText = (name: string, v: Value): string =>
	v.kind === 'unset' ? `${name} has no value` : `${name} = ${formatValue(v)}`;

/** The symbol of a stack cell as bison names it: `$` for the bottom (slide 14). */
export const cellSymbol = (c: StackCell): string => c.symbol ?? '$';

/** A rule with bison's number: `rule 1, exp: exp '+' term`. */
export function ruleLabel(spec: BisonSpec, id: number): string {
	return `rule ${id + 1}, ${ruleText(spec.rules[id])}`;
}

/** The step in words, for the step controls; see the module comment. */
export function stepText(spec: BisonSpec, t: Translation, step: TranslationStep): string {
	switch (step.kind) {
		case 'shift': {
			const token = t.tokens[step.next];
			const value =
				token && token.value.kind !== 'unset' ? `, with yylval = ${formatValue(token.value)}` : '';
			return `Shift ${step.lookup.token}${value}: action[${step.lookup.state}, ${step.lookup.token}] = shift ${step.shift}.`;
		}
		case 'reduce': {
			const rule = spec.rules[step.rule!];
			const head = `Reduce by ${ruleLabel(spec, rule.id)}`;
			const where = rule.midrule
				? `, the action in the middle of rule ${rule.midrule.parent + 1} (its $${rule.midrule.position})`
				: '';
			const result = step.result!;
			let what: string;
			switch (step.source) {
				case 'action':
					what = step.failed
						? `The action stops at an error; ${assignText('$$', result)}.`
						: `The action gives ${assignText('$$', result)}.`;
					break;
				case 'default':
					what = `No action: ${assignText('$$', result)}, bison’s default $$ = $1.`;
					break;
				case 'unread':
					what = `The action is not run here: ${assignText('$$', result)}.`;
					break;
				default:
					what = 'No action and no symbols: $$ has no value.';
			}
			return `${head}${where}. ${what} ${rule.lhs} is pushed with it; goto state ${step.goto}.`;
		}
		case 'accept': {
			const value =
				t.value && t.value.kind !== 'unset' ? `, and its value is ${formatValue(t.value)}` : '';
			return `Accept: the input is ${article(spec.start)} ${spec.start}${value}.`;
		}
		case 'error':
			return `Syntax error: action[${step.lookup.state}, ${step.lookup.token}] is ${step.text.endsWith('blank') ? 'blank' : 'an error entry (%nonassoc)'}. yyparse calls yyerror ("syntax error") and returns 1.`;
		case 'limit':
			return `Stopped: ${step.text.replace(/^stopped: /, '')}.`;
	}
}

const article = (word: string) => (/^[aeiou]/i.test(word) ? 'an' : 'a');

/** The action in the table for the step: `shift 4`, `reduce 7`, `accept`, `error`. */
export function actionText(step: TranslationStep): string {
	switch (step.kind) {
		case 'shift':
			return `shift ${step.shift}`;
		case 'reduce':
			return `reduce ${step.rule! + 1}`;
		case 'accept':
			return 'accept';
		case 'error':
			return 'error';
		case 'limit':
			return 'stopped';
	}
}

/** The input left at a step: token names with their values, then `$end`. */
export function inputCells(
	t: Translation,
	step: TranslationStep
): { symbol: string; value: string }[] {
	return [
		...t.tokens.slice(step.next).map((tok) => ({ symbol: tok.name, value: cellValue(tok.value) })),
		{ symbol: END_NAME, value: '' }
	];
}

/** One line per effect of an action, in order. */
export function effectText(e: Effect): string {
	switch (e.kind) {
		case 'output':
			return `${e.stream === 'stderr' ? 'Writes to stderr' : 'Writes'} ${JSON.stringify(e.text)}`;
		case 'lookup':
			return e.value
				? `lookup ("${e.name}") gives ${formatValue(e.value)}`
				: `lookup ("${e.name}"): ${e.name} is not in the symbol table`;
		case 'insert':
			return `insert ("${e.name}", …): ${e.name} = ${formatValue(e.value)} in the symbol table`;
		case 'call':
			return `Calls ${e.text}: not run here, its value is the call written as code`;
		case 'param':
			return `Sets ${e.name} = ${formatValue(e.value)}`;
		case 'node':
			return e.value.kind === 'node'
				? `new ${e.value.name} (${e.value.args.map(formatValue).join(', ')}) makes ${formatValue(e.value)}`
				: '';
	}
}

/** Where the current step is in the grammar file: the rule reduced, its action. */
export function focusSpans(spec: BisonSpec | null, step: TranslationStep | null): Span[] {
	if (!spec || !step || step.kind !== 'reduce' || step.rule === null) return [];
	const rule = spec.rules[step.rule];
	if (!rule) return [];
	if (rule.midrule) return [rule.span];
	return rule.action ? [rule.span, rule.action.span] : [rule.span];
}

/** A row of the rules table. */
export interface RuleRow {
	/** bison's number: 0 for `$accept`. */
	number: number;
	text: string;
	/** The action's code, `{ … }`; null when there is none. */
	action: string | null;
	/** What the rule gives when it has no action, or why its action is not run. */
	note: string | null;
	/** For a mid-rule action's rule: the rule it is in, and its place there. */
	midrule: string | null;
	/** The rule as an element of `spec.rules` (null for rule 0). */
	rule: BisonRule | null;
}

/** The rules as bison numbers them in its report, rule 0 first. */
export function ruleRows(spec: BisonSpec): RuleRow[] {
	const rows: RuleRow[] = [
		{
			number: 0,
			text: `${ACCEPT_NAME}: ${spec.start} ${END_NAME}`,
			action: null,
			note: 'Added by bison: reducing it accepts.',
			midrule: null,
			rule: null
		}
	];
	for (const r of spec.rules) {
		let note: string | null = null;
		if (!r.action) note = r.rhs.length > 0 ? '$$ = $1 (the default)' : '$$ has no value';
		else if (r.action.unread) note = r.action.unread;
		rows.push({
			number: r.id + 1,
			text: ruleText(r),
			action: r.action ? `{${r.action.code}}` : null,
			note,
			midrule: r.midrule
				? `The action in the middle of rule ${r.midrule.parent + 1}, its $${r.midrule.position}.`
				: null,
			rule: r
		});
	}
	return rows;
}

export interface SymbolRow {
	name: string;
	kind: 'token' | 'nonterminal';
	/** bison's token number (slide 3: after the characters, from 258). */
	number: number | null;
	/** `<value>`, or empty. */
	type: string;
	/** The token's alias or character. */
	literal: string | null;
}

/** The tokens, then the non-terminals, as the grammar file declares them. */
export function symbolRows(spec: BisonSpec): SymbolRow[] {
	return spec.symbols.map((s) => ({
		name: s.name,
		kind: s.kind,
		number: s.number,
		type: s.type ? `<${s.type}>` : '',
		literal:
			s.kind === 'token' && s.literal !== null && !/^['"]/.test(s.name) ? `"${s.literal}"` : null
	}));
}

/** The tree to draw: a %parse-param variable that holds a node, else the value of the start symbol. */
export function resultTree(
	spec: BisonSpec,
	t: Translation
): { name: string; tree: ParseNode; truncated: boolean } | null {
	for (const [name, v] of t.params) {
		const drawn = valueTree(v);
		if (drawn) return { name, tree: drawn.tree, truncated: drawn.truncated };
	}
	if (!t.value) return null;
	const drawn = valueTree(t.value);
	return drawn
		? { name: `$$ of ${spec.start}`, tree: drawn.tree, truncated: drawn.truncated }
		: null;
}

/** The status line: accepted with a value, rejected, or stopped. */
export function outcomeText(spec: BisonSpec, parser: BisonParser, t: Translation): string {
	const tokens = t.tokens.length;
	const states = parser.automaton?.states.length ?? 0;
	const what = `${tokens} ${tokens === 1 ? 'token' : 'tokens'}, ${states} LR(1) states`;
	if (t.outcome === 'accept') {
		const value =
			t.value && t.value.kind !== 'unset'
				? `${spec.start} = ${formatValue(t.value)}`
				: `${spec.start} has no value`;
		return `Accepted: ${value} (${what}).`;
	}
	if (t.outcome === 'error') return `Rejected: syntax error (${what}).`;
	return `Stopped (${what}).`;
}

/** The output of the actions up to a step, as one text per stream run. */
export function outputText(
	t: Translation,
	index: number
): { stream: 'stdout' | 'stderr'; text: string }[] {
	const out: { stream: 'stdout' | 'stderr'; text: string }[] = [];
	for (const o of t.output) {
		if (o.step > index) break;
		const last = out[out.length - 1];
		if (last && last.stream === o.stream) last.text += o.text;
		else out.push({ stream: o.stream, text: o.text });
	}
	return out;
}
