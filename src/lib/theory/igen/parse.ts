/**
 * Reader of the source language (ast.ts).
 *
 * A program is a sequence of expressions separated by `;` or new lines. A new
 * line ends an expression where it can end; inside `( )` and `[ ]` new lines
 * are spaces, and an expression that is not complete (after an operator,
 * `:=`, `then`, `else`, `do`, …) goes on to the next line. `then`, `else`,
 * `do`, `fi` and `od` may start a line. `//` and `#` start a comment.
 *
 * Precedence, loosest first: `:=` (right to left; its left is a variable or an
 * array element), comparisons `< <= > >= == !=`, `+ -`, `* / %` (all left to
 * right), unary `-`, then `a[e]` and calls `f(e1, …, en)`. `if … then … else …`
 * and `while … do …` take as much as they can to their right; `fi` and `od`
 * may close them. A `-` before an integer literal is its sign: `-3` is the
 * constant -3. Names of the form t1, t2, … are the generator's temporaries,
 * and the reserved words of three-address code cannot be used as names.
 */
import type { Diagnostic } from '../diagnostics';
import type { Span } from '../regex/ast';
import {
	COMPARISONS,
	children,
	depthOf,
	numberNodes,
	type Expr,
	type SourceOperator,
	type SourceProgram
} from './ast';

export const SOURCE_KEYWORDS = ['if', 'then', 'else', 'fi', 'while', 'do', 'od'] as const;
/** Words three-address code reserves (Code Generation, slide 10, and the later decks). */
export const TAC_RESERVED = ['goto', 'param', 'call', 'return', 'load', 'store'] as const;
/** Names the generator gives its temporaries. */
export const TEMP_NAME = /^t\d+$/;

/** Programs larger than this many nodes are not translated. */
export const MAX_NODES = 500;
/** Expressions nested deeper than this (counting every node on the way down) are not translated. */
export const MAX_DEPTH = 150;

export type SourceTokenKind =
	| 'number'
	| 'name'
	| 'keyword'
	| 'operator'
	| 'assign'
	| 'bracket'
	| 'punct'
	| 'newline'
	| 'comment'
	| 'unknown';

export interface SourceToken {
	kind: SourceTokenKind;
	text: string;
	span: Span;
}

const span = (start: number, end: number): Span => ({ start, end, source: null });
const isKeyword = (text: string) => (SOURCE_KEYWORDS as readonly string[]).includes(text);
const TWO_CHAR = [':=', '<=', '>=', '==', '!='] as const;

/** The tokens of a text, comments and line ends included; for the parser and for highlighting. */
export function scanSource(text: string): SourceToken[] {
	const tokens: SourceToken[] = [];
	const push = (kind: SourceTokenKind, start: number, end: number) =>
		tokens.push({ kind, text: text.slice(start, end), span: span(start, end) });
	let i = 0;
	while (i < text.length) {
		const c = text[i];
		if (c === '\n') {
			push('newline', i, i + 1);
			i++;
		} else if (c === ' ' || c === '\t' || c === '\r') {
			i++;
		} else if (c === '#' || text.startsWith('//', i)) {
			let j = i;
			while (j < text.length && text[j] !== '\n') j++;
			push('comment', i, j);
			i = j;
		} else if (/[A-Za-z_]/.test(c)) {
			let j = i + 1;
			while (j < text.length && /[A-Za-z0-9_]/.test(text[j])) j++;
			push(isKeyword(text.slice(i, j)) ? 'keyword' : 'name', i, j);
			i = j;
		} else if (c >= '0' && c <= '9') {
			let j = i + 1;
			while (j < text.length && text[j] >= '0' && text[j] <= '9') j++;
			push('number', i, j);
			i = j;
		} else {
			const two = TWO_CHAR.find((op) => text.startsWith(op, i));
			if (two) {
				push(two === ':=' ? 'assign' : 'operator', i, i + 2);
				i += 2;
			} else if ('+-*/%<>'.includes(c)) {
				push('operator', i, i + 1);
				i++;
			} else if ('()[]{}'.includes(c)) {
				push('bracket', i, i + 1);
				i++;
			} else if (c === ';' || c === ',') {
				push('punct', i, i + 1);
				i++;
			} else {
				// One code point, so an astral character is not split.
				const cp = String.fromCodePoint(text.codePointAt(i)!);
				push('unknown', i, i + cp.length);
				i += cp.length;
			}
		}
	}
	return tokens;
}

export interface SourceParseResult {
	/** Null when the text has an error. */
	program: SourceProgram | null;
	diagnostics: Diagnostic[];
}

class Failure {
	constructor(
		readonly message: string,
		readonly span: Span
	) {}
}

/** Nesting of the parser's own calls (parentheses, blocks, branches, unary minus). */
const MAX_NESTING = 100;

const ADDITIVE = ['+', '-'];
const MULTIPLICATIVE = ['*', '/', '%'];
const RELOPS: readonly string[] = COMPARISONS;

function unknownMessage(text: string): string {
	if (text === '=') return '= is not an operator: write := to assign or == to compare.';
	if (text === '!') return '! is not an operator: write != to compare.';
	if (text === ':') return 'Write := to assign.';
	return `${text} is not a symbol of the source language.`;
}

class Parser {
	private at = 0;
	/** Per open bracket: whether new lines are spaces there (inside ( ) and [ ]) or separators. */
	private newlinesSkipped: boolean[] = [false];
	private nesting = 0;

	constructor(
		private readonly tokens: readonly SourceToken[],
		private readonly textLength: number
	) {}

	get done(): boolean {
		return this.at >= this.tokens.length;
	}

	private get skipping(): boolean {
		return this.newlinesSkipped[this.newlinesSkipped.length - 1];
	}

	/** The next token; new lines are passed over inside parentheses and brackets. */
	peek(): SourceToken | undefined {
		if (this.skipping) this.skipNewlines();
		return this.tokens[this.at];
	}

	/** The next token after any new lines, without moving. */
	private peekPastNewlines(): SourceToken | undefined {
		let i = this.at;
		while (this.tokens[i]?.kind === 'newline') i++;
		return this.tokens[i];
	}

	private skipNewlines(): void {
		while (this.tokens[this.at]?.kind === 'newline') this.at++;
	}

	/** Takes `word` if it comes next, new lines before it included. */
	private optionalWord(word: string): SourceToken | null {
		if (this.peekPastNewlines()?.text !== word) return null;
		this.skipNewlines();
		return this.tokens[this.at++];
	}

	private take(): SourceToken {
		return this.tokens[this.at++];
	}

	private endSpan(): Span {
		return span(this.textLength, this.textLength);
	}

	fail(message: string, token: SourceToken | undefined = this.peek()): never {
		throw new Failure(message, token?.span ?? this.endSpan());
	}

	private found(t: SourceToken | undefined): string {
		if (!t) return ' at the end';
		if (t.kind === 'newline') return ' at the end of the line';
		return `, found ${t.text}`;
	}

	private expect(text: string, after: string): SourceToken {
		const t = this.peek();
		if (t?.text !== text) this.fail(`Expected ${text} after ${after}${this.found(t)}.`, t);
		return this.take();
	}

	private enter(): void {
		if (++this.nesting > MAX_NESTING) {
			this.fail(`The expression nests more than ${MAX_NESTING} levels deep.`);
		}
	}

	private leave(): void {
		this.nesting--;
	}

	private within<T>(skipNewlines: boolean, body: () => T): T {
		this.newlinesSkipped.push(skipNewlines);
		try {
			return body();
		} finally {
			this.newlinesSkipped.pop();
		}
	}

	/** Index of the token the parser is at; for recovery. */
	get position(): number {
		return this.at;
	}

	set position(i: number) {
		this.at = i;
	}

	isSeparator(t: SourceToken | undefined): boolean {
		return t?.kind === 'newline' || t?.text === ';';
	}

	/** Back to the top level, for the next expression of the program. */
	reset(): void {
		this.nesting = 0;
		this.newlinesSkipped = [false];
	}

	/** Skips new lines and semicolons. */
	skipSeparators(): void {
		while (this.isSeparator(this.tokens[this.at])) this.at++;
	}

	expr(): Expr {
		this.enter();
		try {
			const left = this.comparison();
			const t = this.peek();
			if (t?.kind !== 'assign') return left;
			if (left.kind !== 'var' && left.kind !== 'index') {
				this.fail('Only a variable or an array element can be assigned (the left side of :=).', t);
			}
			this.take();
			const value = this.expr();
			return {
				kind: 'assign',
				target: left,
				value,
				id: -1,
				span: span(left.span.start, value.span.end)
			};
		} finally {
			this.leave();
		}
	}

	private binaryLevel(ops: readonly string[], operand: () => Expr): Expr {
		let left = operand();
		for (;;) {
			const t = this.peek();
			if (t?.kind !== 'operator' || !ops.includes(t.text)) return left;
			this.take();
			const right = operand();
			left = {
				kind: 'binary',
				op: t.text as SourceOperator,
				left,
				right,
				id: -1,
				span: span(left.span.start, right.span.end)
			};
		}
	}

	private comparison(): Expr {
		return this.binaryLevel(RELOPS, () => this.additive());
	}

	private additive(): Expr {
		return this.binaryLevel(ADDITIVE, () => this.multiplicative());
	}

	private multiplicative(): Expr {
		return this.binaryLevel(MULTIPLICATIVE, () => this.unary());
	}

	private unary(): Expr {
		// An operand is expected: a new line does not end the expression here.
		this.skipNewlines();
		const t = this.peek();
		if (t?.text !== '-') return this.postfix();
		this.take();
		this.skipNewlines();
		const next = this.peek();
		if (next?.kind === 'number') {
			this.take();
			// 0 - n, so that -0 is the constant 0.
			const value = 0 - this.number(next);
			return { kind: 'int', value, id: -1, span: span(t.span.start, next.span.end) };
		}
		this.enter();
		try {
			const arg = this.unary();
			return { kind: 'unary', op: '-', arg, id: -1, span: span(t.span.start, arg.span.end) };
		} finally {
			this.leave();
		}
	}

	private number(t: SourceToken): number {
		const value = Number(t.text);
		if (!Number.isSafeInteger(value)) this.fail(`${t.text} is too large for an integer.`, t);
		return value;
	}

	private postfix(): Expr {
		let base = this.primary();
		for (;;) {
			const t = this.peek();
			if (t?.text !== '[') return base;
			this.take();
			const index = this.within(true, () => {
				const e = this.expr();
				return { e, close: this.expect(']', 'the index') };
			});
			base = {
				kind: 'index',
				array: base,
				index: index.e,
				id: -1,
				span: span(base.span.start, index.close.span.end)
			};
		}
	}

	private primary(): Expr {
		this.skipNewlines();
		const t = this.peek();
		if (!t) this.fail('Expected an expression at the end.');
		if (t.kind === 'number') {
			this.take();
			return { kind: 'int', value: this.number(t), id: -1, span: t.span };
		}
		if (t.kind === 'name') {
			this.take();
			// A call: the name and its parenthesis on one line.
			if (this.tokens[this.at]?.text === '(') return this.call(t);
			return { kind: 'var', name: t.text, id: -1, span: t.span };
		}
		if (t.text === '(') {
			this.take();
			return this.within(true, () => {
				this.enter();
				try {
					const e = this.expr();
					this.expect(')', 'the expression in parentheses');
					return e;
				} finally {
					this.leave();
				}
			});
		}
		if (t.text === '{') return this.block();
		if (t.text === 'if') return this.ifExpr();
		if (t.text === 'while') return this.whileExpr();
		if (t.kind === 'unknown') this.fail(unknownMessage(t.text), t);
		return this.fail(`Expected an expression${this.found(t)}.`, t);
	}

	private call(name: SourceToken): Expr {
		this.take(); // (
		return this.within(true, () => {
			const args: Expr[] = [];
			if (this.peek()?.text !== ')') {
				for (;;) {
					this.enter();
					try {
						args.push(this.expr());
					} finally {
						this.leave();
					}
					if (this.peek()?.text !== ',') break;
					this.take();
				}
			}
			const close = this.expect(')', `the arguments of ${name.text}`);
			return {
				kind: 'call',
				callee: name.text,
				args,
				id: -1,
				span: span(name.span.start, close.span.end)
			} satisfies Expr;
		});
	}

	private block(): Expr {
		const open = this.take();
		return this.within(false, () => {
			this.enter();
			try {
				const body: Expr[] = [];
				this.skipSeparators();
				if (this.peek()?.text === '}') {
					this.fail('A block holds at least one expression.', this.peek());
				}
				for (;;) {
					body.push(this.expr());
					const t = this.peek();
					if (this.isSeparator(t)) {
						this.skipSeparators();
						if (this.peek()?.text !== '}') continue;
					}
					const close = this.peek();
					if (close?.text !== '}') {
						this.fail(
							`Expected ; or } after an expression of the block${this.found(close)}.`,
							close
						);
					}
					this.take();
					return { kind: 'block', body, id: -1, span: span(open.span.start, close.span.end) };
				}
			} finally {
				this.leave();
			}
		});
	}

	private keyword(word: string, after: string): SourceToken {
		const t = this.peekPastNewlines();
		if (t?.text !== word) this.fail(`Expected ${word} after ${after}${this.found(t)}.`, t);
		this.skipNewlines();
		return this.take();
	}

	private branch(): Expr {
		this.enter();
		try {
			return this.expr();
		} finally {
			this.leave();
		}
	}

	private ifExpr(): Expr {
		const start = this.take();
		const cond = this.branch();
		this.keyword('then', 'the condition of if');
		const then = this.branch();
		let otherwise: Expr | null = null;
		if (this.optionalWord('else')) otherwise = this.branch();
		const fi = this.optionalWord('fi');
		const end = fi ? fi.span.end : (otherwise ?? then).span.end;
		return {
			kind: 'if',
			cond,
			then,
			else: otherwise,
			fi: fi !== null,
			id: -1,
			span: span(start.span.start, end)
		};
	}

	private whileExpr(): Expr {
		const start = this.take();
		const cond = this.branch();
		this.keyword('do', 'the condition of while');
		const body = this.branch();
		const od = this.optionalWord('od');
		return {
			kind: 'while',
			cond,
			body,
			od: od !== null,
			id: -1,
			span: span(start.span.start, od ? od.span.end : body.span.end)
		};
	}

	/**
	 * Where to go on after an error in the expression that starts at `start`:
	 * the first `;` or new line at or after `failedAt` outside every bracket
	 * the expression opened.
	 */
	recover(start: number, failedAt: number): void {
		let depth = 0;
		let i = start;
		for (; i < this.tokens.length; i++) {
			const t = this.tokens[i];
			if (i >= failedAt && depth <= 0 && this.isSeparator(t)) break;
			if (t.text === '(' || t.text === '[' || t.text === '{') depth++;
			else if (t.text === ')' || t.text === ']' || t.text === '}') depth = Math.max(0, depth - 1);
		}
		this.at = i;
	}
}

/** Problems with names: temporaries' names and words three-address code reserves. */
function nameDiagnostics(program: SourceProgram): Diagnostic[] {
	const out: Diagnostic[] = [];
	const check = (name: string, where: Span) => {
		if (TEMP_NAME.test(name)) {
			out.push({
				severity: 'error',
				message: `${name} is a name the generator gives its temporaries (t1, t2, …); give the variable another name.`,
				span: where
			});
		} else if ((TAC_RESERVED as readonly string[]).includes(name)) {
			out.push({
				severity: 'error',
				message: `${name} is a reserved word of three-address code; give the variable another name.`,
				span: where
			});
		}
	};
	for (const e of program.nodes) {
		if (e.kind === 'var') check(e.name, e.span);
		else if (e.kind === 'call') {
			check(e.callee, span(e.span.start, e.span.start + e.callee.length));
		}
	}
	return out;
}

/**
 * Reads a program. Errors: a malformed expression (one per top-level
 * expression; reading goes on after it), a name of a temporary or a reserved
 * word of three-address code, a program over `MAX_NODES` nodes or
 * `MAX_DEPTH` levels deep.
 */
export function parseSource(text: string): SourceParseResult {
	const tokens = scanSource(text).filter((t) => t.kind !== 'comment');
	const parser = new Parser(tokens, text.length);
	const diagnostics: Diagnostic[] = [];
	const exprs: Expr[] = [];

	for (;;) {
		parser.skipSeparators();
		if (parser.done) break;
		const start = parser.position;
		parser.reset();
		try {
			const e = parser.expr();
			const next = parser.peek();
			if (next && !parser.isSeparator(next)) {
				parser.fail(
					next.kind === 'unknown'
						? unknownMessage(next.text)
						: `Expected a new line or ; after the expression, found ${next.text}.`,
					next
				);
			}
			exprs.push(e);
		} catch (err) {
			if (!(err instanceof Failure)) throw err;
			diagnostics.push({ severity: 'error', message: err.message, span: err.span });
			parser.recover(start, Math.max(parser.position, start + 1));
		}
	}

	if (exprs.length === 0 && diagnostics.length === 0) {
		diagnostics.push({
			severity: 'error',
			message: 'Write at least one expression.',
			span: span(0, text.length)
		});
	}
	if (diagnostics.length > 0) return { program: null, diagnostics };

	const nodes = numberNodes(exprs);
	const program: SourceProgram = { exprs, nodes };
	diagnostics.push(...nameDiagnostics(program));
	if (nodes.length > MAX_NODES) {
		diagnostics.push({
			severity: 'error',
			message: `The program has ${nodes.length} nodes; programs of up to ${MAX_NODES} are translated.`,
			span: span(0, text.length)
		});
	}
	for (const e of exprs) {
		if (depthOf(e) > MAX_DEPTH) {
			diagnostics.push({
				severity: 'error',
				message: `This expression nests more than ${MAX_DEPTH} levels deep.`,
				span: e.span
			});
		}
	}
	return { program: diagnostics.length ? null : program, diagnostics };
}

/** Every node of a program in preorder (the ids), for tests and views. */
export function preorder(e: Expr): Expr[] {
	return [e, ...children(e).flatMap(preorder)];
}
