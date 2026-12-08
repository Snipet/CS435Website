/**
 * The model of a bison grammar file (Parsing with Bison, slides 2–11): its
 * declarations, its rules with their actions (mid-rule actions rewritten as
 * bison rewrites them), and the semantic values the actions compute.
 */
import type { Diagnostic } from '../diagnostics';
import type { Grammar } from '../grammar/types';
import type { Assoc } from '../grammar/lr-table';
import type { Span } from '../regex/ast';

// ───────────────────────────── semantic values ─────────────────────────────

/**
 * A semantic value: what `$$` and `$1`, `$2`, … hold (yylval for a token).
 *
 * - `int`: a C int (32 bits); `real`: a double.
 * - `char`: a character constant such as `'+'`; its code in arithmetic.
 * - `string`: a `char*`, e.g. the name an identifier token carries.
 * - `node`: made by `new Name (args)`; drawn as a tree, `args` its children.
 * - `symbolic`: a value the interpreter does not compute, written as code:
 *   an enum constant (`StmtK`), `nullptr`, the result of a call it does not
 *   know (`f (2)`), or arithmetic on such a value (`f (2) + 1`). `prec` is the
 *   C precedence of the text's outermost operator, for parentheses.
 * - `stream`: `cout` or `cerr`, for `<<`.
 * - `unset`: no value: a token without yylval, `$$` of an empty rule
 *   without an action.
 */
export type Value =
	| { kind: 'int'; value: number }
	| { kind: 'real'; value: number }
	| { kind: 'char'; value: string }
	| { kind: 'string'; value: string }
	| { kind: 'node'; id: number; name: string; args: Value[] }
	| { kind: 'symbolic'; text: string; prec: number }
	| { kind: 'stream'; name: string }
	| { kind: 'unset' };

export const UNSET: Value = { kind: 'unset' };

// ───────────────────────────── action code ─────────────────────────────

/** `$$` (n = 0 … written as `$$`) or `$n`, with an optional `<type>`. */
export interface DollarRef {
	kind: 'dollar';
	/** null: `$$`; else n of `$n`. */
	n: number | null;
	/** `$<type>n`: the type written, else null. */
	tag: string | null;
	span: Span;
}

export type Expr =
	| { kind: 'number'; value: number; real: boolean; span: Span }
	| { kind: 'string'; value: string; span: Span }
	| { kind: 'char'; value: string; span: Span }
	| DollarRef
	/** An identifier, possibly qualified: `StmtK`, `syntaxTree`, `std::cout`. */
	| { kind: 'name'; name: string; span: Span }
	| { kind: 'member'; object: Expr; name: string; arrow: boolean; span: Span }
	| { kind: 'call'; callee: Expr; args: Expr[]; span: Span }
	| { kind: 'new'; name: string; args: Expr[]; span: Span }
	| { kind: 'unary'; op: '-' | '+' | '!'; operand: Expr; span: Span }
	| { kind: 'binary'; op: BinaryOp; left: Expr; right: Expr; span: Span }
	| { kind: 'ternary'; test: Expr; then: Expr; else: Expr; span: Span }
	| {
			kind: 'assign';
			target: DollarRef | { kind: 'name'; name: string; span: Span };
			value: Expr;
			span: Span;
	  };

export type BinaryOp =
	'+' | '-' | '*' | '/' | '%' | '<' | '<=' | '>' | '>=' | '==' | '!=' | '&&' | '||' | '<<';

export interface Stmt {
	expr: Expr;
	span: Span;
}

// ───────────────────────────── the grammar file ─────────────────────────────

/** A `{ … }` action of a rule. */
export interface ActionCode {
	/** The code between the braces. */
	code: string;
	/** The braces and what they hold, in the file. */
	span: Span;
	/** Offset of the code (after `{`) in the file. */
	start: number;
	/** The statements the interpreter runs; null when the code is not run (`unread` says why). */
	statements: Stmt[] | null;
	unread: string | null;
	/** Every `$$` and `$n` in the code. */
	refs: DollarRef[];
	/** The code assigns `$$`. */
	setsResult: boolean;
}

export interface BisonRule {
	/** Production id of `BisonSpec.grammar`; bison numbers the rule id + 1 (rule 0 is `$accept`). */
	id: number;
	lhs: string;
	/** The right-hand side; a mid-rule action is the empty non-terminal made for it (`$@1`). */
	rhs: string[];
	/** Where each right-hand side symbol is written (a mid-rule action: its braces). */
	rhsSpans: Span[];
	/** The action at the end of the rule (for a mid-rule rule: the mid-rule action); null: none. */
	action: ActionCode | null;
	/** For the rule `$@n: %empty` of a mid-rule action: the rule it is in and its place there (from 1). */
	midrule: { parent: number; position: number } | null;
	/** `%prec` token, when written. */
	prec: string | null;
	/** The alternative as written (for a mid-rule rule: its action). */
	span: Span;
	lhsSpan: Span;
	/** `%empty` is written. */
	empty: boolean;
}

export type SymbolKind = 'token' | 'nonterminal';

export interface BisonSymbol {
	/** The name in rules and in the grammar: `ID`, `exp`, `'+'`, `"=="`, `$@1`. */
	name: string;
	kind: SymbolKind;
	/** The token's text: the character of `'+'`, the string of `"=="` or of an alias. */
	literal: string | null;
	/** `<type>` from %token, %type, %left, …; null when none. */
	type: string | null;
	/** Bison's token number (char literals: the character code; named tokens: 258, 259, …). */
	number: number | null;
	/** Where the symbol is declared, or first used. */
	span: Span | null;
	/** The empty non-terminal of a mid-rule action. */
	midrule: boolean;
}

export interface UnionField {
	/** The C type: `int`, `char*`, `TreePtr`. */
	type: string;
	name: string;
	span: Span;
}

/** One %left, %right or %nonassoc line; `level` 1 is the lowest. */
export interface PrecedenceLine {
	assoc: Assoc;
	/** Grammar symbol names of the tokens. */
	tokens: string[];
	level: number;
	span: Span;
}

/** A `%parse-param { TreePtr& syntaxTree }`: a variable the actions may assign. */
export interface ParseParam {
	/** The declaration in the braces. */
	declaration: string;
	/** The variable's name: the last identifier. */
	name: string;
	span: Span;
}

/** Code copied into the parser: the prologue `%{ … %}` and the epilogue. */
export interface CodeBlock {
	code: string;
	span: Span;
}

export interface BisonSpec {
	prologue: CodeBlock[];
	/** `%union { … }`: YYSTYPE; null when there is none (YYSTYPE is int). */
	union: { fields: UnionField[]; span: Span } | null;
	/** Every symbol: tokens in order of declaration or first use, then non-terminals. */
	symbols: BisonSymbol[];
	precedence: PrecedenceLine[];
	/** %start, else the left-hand side of the first rule. */
	start: string;
	params: ParseParam[];
	/** %expect and %expect-rr: conflicts bison accepts without a warning. */
	expect: { sr: number | null; rr: number | null };
	/** The rules in bison's order: a mid-rule action's rule comes just before its rule. */
	rules: BisonRule[];
	epilogue: CodeBlock | null;
	/** The context-free grammar of the rules (production ids = rule ids). */
	grammar: Grammar;
}

export interface BisonRead {
	/** null when the file has an error. */
	spec: BisonSpec | null;
	diagnostics: Diagnostic[];
}
