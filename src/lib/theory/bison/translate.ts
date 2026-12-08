/**
 * Syntax-directed translation as bison's parser does it (Parsing with
 * Bison, slides 7–10): the LR parser runs on the tokens of the input, a
 * value stack beside the parse stack holds each symbol's semantic value
 * (yylval for a token), and each reduction runs the rule's action "before
 * the LHS is pushed on the parse stack" (slide 8): the action reads `$1` …
 * `$n`, the values of the handle, and sets `$$`, which is pushed with the
 * left-hand side.
 *
 * - bison sets `$$` to `$1` before an action runs, so a rule without an
 *   action (or an action that does not set `$$`) gives `$1`; an empty rule
 *   without an action gives no value.
 * - The action of a mid-rule rule (`$@1: %empty`) reads the values of the
 *   symbols before it in its own rule: they are on top of the stack.
 * - An action the interpreter does not run leaves `$$ = $1`, with a note.
 * - Errors in an action stop that action (its diagnostics are on the step);
 *   the parse goes on.
 *
 * The parse itself is `lrParse` on the parser's table: on a syntax error the
 * run ends there (bison's parser calls yyerror ("syntax error") and returns
 * 1; error recovery is not run).
 */
import type { Diagnostic } from '../diagnostics';
import { DEFAULT_PARSE_STEPS } from '../grammar/ll1';
import { lrParse } from '../grammar/lr-parse';
import type { ParseNode } from '../grammar/types';
import type { Span } from '../regex/ast';
import {
	DEFAULT_NODE_LIMIT,
	DEFAULT_OUTPUT_LIMIT,
	formatValue,
	runAction,
	type Effect,
	type RunBudget
} from './interpret';
import { END_NAME, type BisonParser } from './parser';
import { ruleText } from './reader';
import type { InputToken } from './scan';
import { UNSET, type Value } from './types';

/** A pair of the parse stack with its semantic value. */
export interface StackCell {
	/** null: the bottom of the stack (state 0). */
	symbol: string | null;
	state: number;
	value: Value;
}

export type StepKind = 'shift' | 'reduce' | 'accept' | 'error' | 'limit';

/** How `$$` came about. */
export type ResultSource =
	/** The rule's action ran. */
	| 'action'
	/** No action: `$$ = $1`. */
	| 'default'
	/** No action and an empty right-hand side: no value. */
	| 'empty'
	/** The action is not run here: `$$ = $1`. */
	| 'unread';

export interface TranslationStep {
	kind: StepKind;
	/** The stack before the step, bottom first (index 0: the bottom pair). */
	stack: StackCell[];
	/** Index of the lookahead in the tokens; the number of tokens: `$end`. */
	next: number;
	/** The entry looked up: action[state, token]. */
	lookup: { state: number; token: string };
	/** shift: the state pushed. */
	shift: number | null;
	/** reduce: the rule. */
	rule: number | null;
	/** reduce: Goto[state, lhs]. */
	goto: number | null;
	/** reduce: the stack cells `$1` … `$n` are, by index into `stack`. */
	refs: { cell: number; n: number }[];
	/** reduce: `$$`. */
	result: Value | null;
	source: ResultSource | null;
	effects: Effect[];
	/** Problems in the action, at its code in the grammar file. */
	diagnostics: Diagnostic[];
	/** The action stopped at an error. */
	failed: boolean;
	/** `NUM: shift, and go to state 4`, `reduce using rule 6 (factor: NUM)`, `accept`, `syntax error`. */
	text: string;
	/** The symbol table after the step, when the step changed it. */
	symbols: [string, Value][] | null;
	/** The %parse-param variables after the step, when the step changed them. */
	params: [string, Value][] | null;
}

export interface OutputChunk {
	step: number;
	stream: 'stdout' | 'stderr';
	text: string;
}

export interface Translation {
	tokens: InputToken[];
	steps: TranslationStep[];
	outcome: 'accept' | 'error' | 'limit';
	/** The value of the start symbol when the input is accepted. */
	value: Value | null;
	/** The %parse-param variables at the end (unset when no action assigns them). */
	params: [string, Value][];
	/** The symbol table at the end. */
	symbols: [string, Value][];
	/** What the actions wrote, in order. */
	output: OutputChunk[];
	/** The parse tree when the input is accepted. */
	tree: ParseNode | null;
	/** Errors of the actions, and why a run stopped. */
	diagnostics: Diagnostic[];
}

/** Stack cells kept by all the steps of a run; past it the run stops. */
export const TRACE_CELL_BUDGET = 1_000_000;

export interface TranslateOptions {
	/** The symbol table before the parse. */
	symbols?: readonly [string, Value][];
	maxSteps?: number;
}

/**
 * Reads a symbol table: one `name = value` per line, the value a number
 * (`3`, `2.5`), a character (`'a'`) or a string (`"x"`). Blank lines and
 * lines starting with `//` are skipped.
 */
export function readSymbolTable(text: string): {
	entries: [string, Value][];
	diagnostics: Diagnostic[];
} {
	const entries: [string, Value][] = [];
	const diagnostics: Diagnostic[] = [];
	let offset = 0;
	for (const line of text.split('\n')) {
		const start = offset;
		offset += line.length + 1;
		const body = line.trim();
		if (!body || body.startsWith('//')) continue;
		const at = start + line.indexOf(body);
		const span: Span = { start: at, end: at + body.length, source: null };
		const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+?);?$/.exec(body);
		if (!m) {
			diagnostics.push({ severity: 'error', message: 'Write each entry as name = value.', span });
			continue;
		}
		const raw = m[2].trim();
		let value: Value | null = null;
		if (/^[-+]?\d+$/.test(raw)) value = { kind: 'int', value: Number(raw) | 0 };
		else if (/^[-+]?(\d+\.\d*|\.\d+|\d+)([eE][-+]?\d+)?$/.test(raw))
			value = { kind: 'real', value: Number(raw) };
		else if (/^'(.|\\.)'$/.test(raw))
			value = {
				kind: 'char',
				value: raw.length === 3 ? raw[1] : JSON.parse(`"${raw.slice(1, -1)}"`)
			};
		else if (/^"([^"\\]|\\.)*"$/.test(raw)) {
			try {
				value = { kind: 'string', value: JSON.parse(raw) };
			} catch {
				value = null;
			}
		}
		if (!value) {
			diagnostics.push({
				severity: 'error',
				message: `${raw} is not a number, a character or a string.`,
				span
			});
			continue;
		}
		const i = entries.findIndex(([name]) => name === m[1]);
		if (i >= 0) {
			diagnostics.push({
				severity: 'warning',
				message: `${m[1]} is given again; the last value is kept.`,
				span
			});
			entries[i] = [m[1], value];
		} else entries.push([m[1], value]);
	}
	return { entries, diagnostics };
}

/** Runs the parser and the actions on the tokens; see the module comment. */
export function translate(
	parser: BisonParser,
	tokens: readonly InputToken[],
	opts?: TranslateOptions
): Translation {
	const spec = parser.spec;
	const symbols = new Map<string, Value>(opts?.symbols ?? []);
	const params = new Map<string, Value>(spec.params.map((p) => [p.name, UNSET]));
	const empty = (diagnostics: Diagnostic[]): Translation => ({
		tokens: [...tokens],
		steps: [],
		outcome: 'error',
		value: null,
		params: [...params],
		symbols: [...symbols],
		output: [],
		tree: null,
		diagnostics
	});
	if (!parser.table) return empty([...parser.diagnostics]);
	const parse = lrParse(
		parser.table,
		tokens.map((t) => t.name),
		{ maxSteps: opts?.maxSteps ?? DEFAULT_PARSE_STEPS }
	);
	const budget: RunBudget = { nodes: DEFAULT_NODE_LIMIT, output: DEFAULT_OUTPUT_LIMIT };
	const nodeIds = { next: 1 };
	const values: Value[] = [UNSET];
	const steps: TranslationStep[] = [];
	const output: OutputChunk[] = [];
	const diagnostics: Diagnostic[] = [...parse.diagnostics];
	let cells = 0;
	let outcome: Translation['outcome'] = parse.outcome;
	let value: Value | null = null;
	const tokenAt = (j: number) => (j < tokens.length ? tokens[j].name : END_NAME);

	for (const row of parse.rows) {
		cells += row.stack.length;
		const stack: StackCell[] = row.stack.map((pair, i) => ({
			symbol: pair.symbol,
			state: pair.state,
			value: values[i] ?? UNSET
		}));
		const base: TranslationStep = {
			kind: 'error',
			stack,
			next: row.j,
			lookup: { state: row.lookup.state, token: tokenAt(row.j) },
			shift: null,
			rule: null,
			goto: null,
			refs: [],
			result: null,
			source: null,
			effects: [],
			diagnostics: [],
			failed: false,
			text: '',
			symbols: null,
			params: null
		};
		if (cells > TRACE_CELL_BUDGET) {
			const message = `stopped: the trace would hold more than ${TRACE_CELL_BUDGET} stack entries`;
			steps.push({ ...base, kind: 'limit', text: message });
			diagnostics.push({ severity: 'warning', message: `The run ${message}.` });
			outcome = 'limit';
			break;
		}
		const a = row.action;
		if (!a || a.kind === 'error') {
			if (parse.outcome === 'limit' && !a) {
				steps.push({ ...base, kind: 'limit', text: row.text });
				diagnostics.push({ severity: 'warning', message: `The parse ${row.text}.` });
				break;
			}
			const what = a ? 'an error entry (%nonassoc)' : 'blank';
			steps.push({
				...base,
				kind: 'error',
				text: `syntax error: action[${row.lookup.state}, ${tokenAt(row.j)}] is ${what}`
			});
			break;
		}
		if (a.kind === 'accept') {
			value = values[values.length - 1] ?? UNSET;
			steps.push({ ...base, kind: 'accept', text: 'accept' });
			break;
		}
		if (a.kind === 'shift') {
			const token = tokens[row.j];
			values.push(token?.value ?? UNSET);
			steps.push({
				...base,
				kind: 'shift',
				shift: a.state,
				text: `${tokenAt(row.j)}: shift, and go to state ${a.state}`
			});
			continue;
		}
		// reduce
		const rule = spec.rules[a.production];
		const n = rule.rhs.length;
		const top = values.length;
		let refs: { cell: number; n: number }[];
		let dollar: (k: number) => Value | undefined;
		let describe: (k: number) => string;
		if (rule.midrule) {
			const parent = spec.rules[rule.midrule.parent];
			const reach = rule.midrule.position - 1;
			const first = top - reach;
			refs = Array.from({ length: reach }, (_, k) => ({ cell: first + k, n: k + 1 }));
			dollar = (k) => (k >= 1 && k <= reach ? values[first + k - 1] : undefined);
			describe = (k) => `$${k} (${parent.rhs[k - 1]})`;
		} else {
			const first = top - n;
			refs = Array.from({ length: n }, (_, k) => ({ cell: first + k, n: k + 1 }));
			dollar = (k) => (k >= 1 && k <= n ? values[first + k - 1] : undefined);
			describe = (k) => `$${k} (${rule.rhs[k - 1]})`;
		}
		const initial = !rule.midrule && n > 0 ? values[top - n] : UNSET;
		let result = initial;
		let source: ResultSource;
		let effects: Effect[] = [];
		let stepDiagnostics: Diagnostic[] = [];
		let failed = false;
		if (!rule.action) source = n > 0 ? 'default' : 'empty';
		else if (!rule.action.statements) {
			source = 'unread';
			stepDiagnostics = [
				{
					severity: 'info',
					message: `${rule.action.unread ?? 'The action is not run.'} $$ keeps the value bison gives it before the action: ${n > 0 ? '$1' : 'none'}.`,
					span: rule.action.span
				}
			];
		} else {
			source = 'action';
			const run = runAction(rule.action.statements, {
				dollar,
				describe,
				result: initial,
				params,
				symbols,
				nodeIds,
				budget
			});
			result = run.result;
			effects = run.effects;
			stepDiagnostics = run.diagnostics;
			failed = run.failed;
		}
		values.splice(top - n);
		values.push(result);
		const index = steps.length;
		for (const e of effects)
			if (e.kind === 'output') output.push({ step: index, stream: e.stream, text: e.text });
		for (const d of stepDiagnostics)
			if (d.severity !== 'info')
				diagnostics.push({ ...d, message: `Step ${index + 1}, rule ${rule.id + 1}: ${d.message}` });
		const changedSymbols = effects.some((e) => e.kind === 'insert');
		const changedParams = effects.some((e) => e.kind === 'param');
		steps.push({
			...base,
			kind: 'reduce',
			rule: rule.id,
			goto: row.goto?.to ?? null,
			refs,
			result,
			source,
			effects,
			diagnostics: stepDiagnostics,
			failed,
			text: `reduce using rule ${rule.id + 1} (${ruleText(rule)}), and go to state ${row.goto?.to ?? '?'}`,
			symbols: changedSymbols ? [...symbols] : null,
			params: changedParams ? [...params] : null
		});
	}
	if (steps.length === 0 && parse.rows.length === 0) outcome = 'error';
	const last = steps[steps.length - 1];
	if (last?.kind === 'error') outcome = 'error';
	return {
		tokens: [...tokens],
		steps,
		outcome,
		value,
		params: [...params],
		symbols: [...symbols],
		output,
		tree: outcome === 'accept' ? parse.tree : null,
		diagnostics
	};
}

/** The symbol table after step `index`: the last change at or before it, else `initial`. */
export function symbolsAt(
	t: Translation,
	index: number,
	initial: readonly [string, Value][]
): [string, Value][] {
	for (let i = Math.min(index, t.steps.length - 1); i >= 0; i--) {
		const s = t.steps[i].symbols;
		if (s) return s;
	}
	return [...initial];
}

/** The %parse-param variables after step `index`. */
export function paramsAt(t: Translation, index: number): [string, Value][] {
	for (let i = Math.min(index, t.steps.length - 1); i >= 0; i--) {
		const p = t.steps[i].params;
		if (p) return p;
	}
	return t.params.map(([name]) => [name, UNSET]);
}

/** What the actions wrote up to and including step `index`. */
export function outputAt(t: Translation, index: number): OutputChunk[] {
	return t.output.filter((o) => o.step <= index);
}

/** `$$ = 7`, `$$ = TreeNode #3`, `$$ = —`. */
export function resultText(step: TranslationStep): string {
	return step.result ? `$$ = ${formatValue(step.result)}` : '';
}
