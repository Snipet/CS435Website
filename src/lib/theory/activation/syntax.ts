/**
 * The Cool-like notation of Run-time Environments, slides 14, 15 and 25: one
 * class of methods with typed parameters, whose bodies are integer and
 * boolean expressions, calls, `if … then … else … fi` and blocks.
 *
 * ```
 * Class Main {
 *   g() : Int { 1 };
 *   f(x : Int) : Int { if x = 0 then g()
 *                      else f(x - 1)(**)fi };
 *   main(): Int { { f(3); (*) } };
 * }
 * ```
 *
 * A marker `(*)`, `(**)`, … (an opening parenthesis, one or more stars, a
 * closing parenthesis, nothing between them) labels the call before it: the
 * call's `)` or the `;` right after that `)`. Cool's comments are read: `--`
 * to the end of the line and `(* … *)` (nested), except that `(*)`, `(**)`, …
 * are markers. The parser reports problems as diagnostics and never throws.
 */
import type { Diagnostic } from '../diagnostics';
import type { Span } from '../regex/ast';

export type TypeName = 'Int' | 'Bool';
export type BinaryOp = '+' | '-' | '*' | '=' | '<' | '<=';

interface Node {
	span: Span;
}

export type Expr =
	| (Node & { kind: 'int'; value: number })
	| (Node & { kind: 'bool'; value: boolean })
	| (Node & { kind: 'var'; name: string })
	| (Node & {
			kind: 'call';
			name: string;
			nameSpan: Span;
			args: Expr[];
			/** Index of the call site in source order (`CallSite.id`). */
			site: number;
	  })
	| (Node & { kind: 'if'; cond: Expr; then: Expr; else: Expr })
	| (Node & { kind: 'block'; body: Expr[] })
	| (Node & { kind: 'binary'; op: BinaryOp; left: Expr; right: Expr; opSpan: Span });

export type CallExpr = Extract<Expr, { kind: 'call' }>;

export interface Param {
	name: string;
	type: string;
	span: Span;
	typeSpan: Span;
}

export interface Method {
	name: string;
	nameSpan: Span;
	params: Param[];
	returnType: string;
	typeSpan: Span;
	body: Expr;
	span: Span;
}

export interface Program {
	/** The class name when the methods are inside `Class Main { … }`; null for bare methods. */
	className: string | null;
	methods: Method[];
}

/** A marker written in the source, `(*)` = 1 star, `(**)` = 2. */
export interface MarkerToken {
	stars: number;
	span: Span;
	/** Index of the token before it (-1 at the start). */
	after: number;
}

export interface Token {
	kind: 'id' | 'int' | 'kw' | 'punct' | 'eof';
	/** Keywords in lower case; everything else as written. */
	text: string;
	start: number;
	end: number;
}

/** Programs longer than this are not read. */
export const MAX_SOURCE = 20_000;
/** Expressions nested deeper than this are an error (the interpreter recurses on them). */
export const MAX_NESTING = 40;
/** Largest integer literal: Cool's Int is 32 bits. */
export const MAX_INT = 2 ** 31 - 1;

const KEYWORDS = new Set(['class', 'if', 'then', 'else', 'fi', 'true', 'false']);
/** Cool keywords outside this notation. */
const UNSUPPORTED = new Set([
	'let',
	'in',
	'while',
	'loop',
	'pool',
	'case',
	'of',
	'esac',
	'new',
	'isvoid',
	'not',
	'inherits',
	'self'
]);
const SUPPORTED = 'integers, parameters, calls, if, blocks and + - * = < <=';

const span = (start: number, end: number): Span => ({ start, end, source: null });

export interface LexResult {
	tokens: Token[];
	markers: MarkerToken[];
	diagnostics: Diagnostic[];
}

/** Splits the text into tokens; markers and comments are set apart. */
export function lex(text: string): LexResult {
	const tokens: Token[] = [];
	const markers: MarkerToken[] = [];
	const diagnostics: Diagnostic[] = [];
	let i = 0;
	const n = text.length;
	while (i < n) {
		const c = text[i];
		if (/\s/.test(c)) {
			i++;
			continue;
		}
		if (c === '-' && text[i + 1] === '-') {
			while (i < n && text[i] !== '\n') i++;
			continue;
		}
		if (c === '(' && text[i + 1] === '*') {
			const m = /^\(\*+\)/.exec(text.slice(i, i + 64));
			if (m) {
				markers.push({
					stars: m[0].length - 2,
					span: span(i, i + m[0].length),
					after: tokens.length - 1
				});
				i += m[0].length;
				continue;
			}
			// A comment (* … *), nested as in Cool.
			const start = i;
			let depth = 0;
			while (i < n) {
				if (text[i] === '(' && text[i + 1] === '*') {
					depth++;
					i += 2;
				} else if (text[i] === '*' && text[i + 1] === ')') {
					depth--;
					i += 2;
					if (depth === 0) break;
				} else i++;
			}
			if (depth > 0)
				diagnostics.push({
					severity: 'error',
					message: 'This comment is not closed: (* needs a matching *).',
					span: span(start, start + 2)
				});
			continue;
		}
		if (/[0-9]/.test(c)) {
			const start = i;
			while (i < n && /[0-9]/.test(text[i])) i++;
			tokens.push({ kind: 'int', text: text.slice(start, i), start, end: i });
			continue;
		}
		if (/[A-Za-z_]/.test(c)) {
			const start = i;
			while (i < n && /[A-Za-z0-9_]/.test(text[i])) i++;
			const word = text.slice(start, i);
			const lower = word.toLowerCase();
			// Cool: keywords in any case, but true and false start with a lower-case letter.
			const keyword =
				KEYWORDS.has(lower) &&
				(lower !== 'true' && lower !== 'false' ? true : word[0] === lower[0]);
			tokens.push({ kind: keyword ? 'kw' : 'id', text: keyword ? lower : word, start, end: i });
			continue;
		}
		const two = text.slice(i, i + 2);
		if (two === '<=' || two === '<-' || two === '=>') {
			tokens.push({ kind: 'punct', text: two, start: i, end: i + 2 });
			i += 2;
			continue;
		}
		if ('{}():;,+-*=<./@~'.includes(c)) {
			tokens.push({ kind: 'punct', text: c, start: i, end: i + 1 });
			i++;
			continue;
		}
		const start = i;
		const cp = text.codePointAt(i)!;
		i += cp > 0xffff ? 2 : 1;
		diagnostics.push({
			severity: 'error',
			message: `Unexpected character ${JSON.stringify(text.slice(start, i))}.`,
			span: span(start, i)
		});
	}
	tokens.push({ kind: 'eof', text: '', start: n, end: n });
	return { tokens, markers, diagnostics };
}

/** Thrown inside the parser to abandon a method; never leaves `parseProgram`. */
class Stop extends Error {}

export interface ParseResult {
	/** Null when the text has syntax errors. */
	program: Program | null;
	/** Every call in source order; `CallExpr.site` indexes it. */
	calls: CallExpr[];
	/** For each call, the token index of its closing parenthesis. */
	callEnds: number[];
	tokens: Token[];
	markers: MarkerToken[];
	diagnostics: Diagnostic[];
}

/** Reads a program in the notation above. */
export function parseProgram(text: string): ParseResult {
	if (text.length > MAX_SOURCE) {
		return {
			program: null,
			calls: [],
			callEnds: [],
			tokens: [],
			markers: [],
			diagnostics: [
				{
					severity: 'error',
					message: `The program is longer than ${MAX_SOURCE.toLocaleString('en-US')} characters.`
				}
			]
		};
	}
	const { tokens, markers, diagnostics } = lex(text);
	const calls: CallExpr[] = [];
	const callEnds: number[] = [];
	let pos = 0;
	let failed = diagnostics.some((d) => d.severity === 'error');

	const peek = (k = 0) => tokens[Math.min(pos + k, tokens.length - 1)];
	const at = (text: string, k = 0) => {
		const t = peek(k);
		return (t.kind === 'punct' || t.kind === 'kw') && t.text === text;
	};
	const tokenSpan = (t: Token) => span(t.start, t.end);
	const describe = (t: Token) =>
		t.kind === 'eof' ? 'the end of the program' : t.kind === 'int' ? t.text : `${t.text}`;

	function error(message: string, s: Span): never {
		diagnostics.push({ severity: 'error', message, span: s });
		failed = true;
		throw new Stop();
	}

	/** Cool syntax outside the notation: an error that names it. */
	function cool(t: Token) {
		const word = t.kind === 'id' ? t.text.toLowerCase() : t.text;
		if (
			(t.kind === 'id' && UNSUPPORTED.has(word)) ||
			(t.kind === 'punct' && ['<-', '.', '@', '~', '/', '=>'].includes(word))
		)
			error(`${word} is Cool syntax this tool does not run; it runs ${SUPPORTED}.`, tokenSpan(t));
	}

	function expect(text: string, what = text): Token {
		const t = peek();
		if ((t.kind === 'punct' || t.kind === 'kw') && t.text === text) {
			pos++;
			return t;
		}
		cool(t);
		return error(`Expected ${what} but found ${describe(t)}.`, tokenSpan(t));
	}

	function unsupported(t: Token): never {
		cool(t);
		return error(`Expected an expression but found ${describe(t)}.`, tokenSpan(t));
	}

	function typeName(): { name: string; span: Span } {
		const t = peek();
		if (t.kind !== 'id')
			error(`Expected a type (Int or Bool) but found ${describe(t)}.`, tokenSpan(t));
		pos++;
		return { name: t.text, span: tokenSpan(t) };
	}

	function expression(depth: number): Expr {
		if (depth > MAX_NESTING)
			error(`The expression nests more than ${MAX_NESTING} levels deep.`, tokenSpan(peek()));
		return comparison(depth);
	}

	function comparison(depth: number): Expr {
		const left = additive(depth);
		const t = peek();
		if (t.kind === 'punct' && (t.text === '=' || t.text === '<' || t.text === '<=')) {
			pos++;
			const right = additive(depth + 1);
			const after = peek();
			if (after.kind === 'punct' && ['=', '<', '<='].includes(after.text))
				error(
					`Comparisons do not chain: put parentheses around ${t.text === '=' ? 'one of them' : 'one comparison'}.`,
					tokenSpan(after)
				);
			return {
				kind: 'binary',
				op: t.text as BinaryOp,
				left,
				right,
				opSpan: tokenSpan(t),
				span: span(left.span.start, right.span.end)
			};
		}
		return left;
	}

	function additive(depth: number): Expr {
		let left = term(depth);
		for (;;) {
			const t = peek();
			if (t.kind !== 'punct' || (t.text !== '+' && t.text !== '-')) return left;
			pos++;
			const right = term(depth + 1);
			left = {
				kind: 'binary',
				op: t.text,
				left,
				right,
				opSpan: tokenSpan(t),
				span: span(left.span.start, right.span.end)
			};
		}
	}

	function term(depth: number): Expr {
		let left = primary(depth);
		for (;;) {
			const t = peek();
			if (t.kind !== 'punct' || t.text !== '*') return left;
			pos++;
			const right = primary(depth + 1);
			left = {
				kind: 'binary',
				op: '*',
				left,
				right,
				opSpan: tokenSpan(t),
				span: span(left.span.start, right.span.end)
			};
		}
	}

	function primary(depth: number): Expr {
		if (depth > MAX_NESTING)
			error(`The expression nests more than ${MAX_NESTING} levels deep.`, tokenSpan(peek()));
		const t = peek();
		if (t.kind === 'int') {
			pos++;
			const value = Number(t.text);
			if (!(value <= MAX_INT))
				error(`${t.text} does not fit in an Int (at most ${MAX_INT}).`, tokenSpan(t));
			return { kind: 'int', value, span: tokenSpan(t) };
		}
		if (t.kind === 'kw' && (t.text === 'true' || t.text === 'false')) {
			pos++;
			return { kind: 'bool', value: t.text === 'true', span: tokenSpan(t) };
		}
		if (t.kind === 'id') {
			if (UNSUPPORTED.has(t.text.toLowerCase())) unsupported(t);
			pos++;
			if (!at('(')) return { kind: 'var', name: t.text, span: tokenSpan(t) };
			pos++;
			const args: Expr[] = [];
			if (!at(')')) {
				for (;;) {
					args.push(expression(depth + 1));
					if (at(',')) {
						pos++;
						continue;
					}
					break;
				}
			}
			const close = peek();
			expect(')', ') after the arguments');
			const call: CallExpr = {
				kind: 'call',
				name: t.text,
				nameSpan: tokenSpan(t),
				args,
				site: calls.length,
				span: span(t.start, close.end)
			};
			calls.push(call);
			callEnds.push(pos - 1);
			return call;
		}
		if (at('(')) {
			const open = peek();
			pos++;
			const inner = expression(depth + 1);
			const close = expect(')', ')');
			// The span covers the parentheses, so a message about the operand points at all of it.
			return { ...inner, span: span(open.start, close.end) };
		}
		if (at('if')) {
			pos++;
			const cond = expression(depth + 1);
			expect('then');
			const then = expression(depth + 1);
			expect('else');
			const otherwise = expression(depth + 1);
			const fi = expect('fi', 'fi at the end of if');
			return { kind: 'if', cond, then, else: otherwise, span: span(t.start, fi.end) };
		}
		if (at('{')) {
			pos++;
			const body: Expr[] = [];
			while (!at('}')) {
				if (peek().kind === 'eof') expect('}');
				const e = expression(depth + 1);
				body.push(e);
				if (at(';')) pos++;
				else if (at('}'))
					diagnostics.push({
						severity: 'warning',
						message: 'In Cool each expression of a block ends with ;.',
						span: span(e.span.end, e.span.end)
					});
				else expect(';', '; after the expression');
			}
			const close = expect('}');
			if (body.length === 0)
				error('A block holds at least one expression.', span(t.start, close.end));
			return { kind: 'block', body, span: span(t.start, close.end) };
		}
		return unsupported(t);
	}

	function method(): Method {
		const nameTok = peek();
		if (nameTok.kind !== 'id')
			error(`Expected a method name but found ${describe(nameTok)}.`, tokenSpan(nameTok));
		pos++;
		expect('(', `( after ${nameTok.text}`);
		const params: Param[] = [];
		if (!at(')')) {
			for (;;) {
				const p = peek();
				if (p.kind !== 'id')
					error(`Expected a parameter name but found ${describe(p)}.`, tokenSpan(p));
				pos++;
				expect(':', `: and the type of ${p.text}`);
				const type = typeName();
				params.push({ name: p.text, type: type.name, span: tokenSpan(p), typeSpan: type.span });
				if (at(',')) {
					pos++;
					continue;
				}
				break;
			}
		}
		expect(')', ') after the parameters');
		expect(':', ': and the return type');
		const type = typeName();
		expect('{', '{ before the body');
		const body = expression(1);
		const close = expect('}', '} after the body');
		if (at(';')) pos++;
		else
			diagnostics.push({
				severity: 'warning',
				message: `In Cool each method ends with ; (after the } of ${nameTok.text}).`,
				span: span(close.end, close.end)
			});
		return {
			name: nameTok.text,
			nameSpan: tokenSpan(nameTok),
			params,
			returnType: type.name,
			typeSpan: type.span,
			body,
			span: span(nameTok.start, close.end)
		};
	}

	/**
	 * After an error in the method that starts at token `from`: skip the
	 * method, up to its body's closing brace and the `;` after it, or to a `;`
	 * outside braces; a `}` that closes nothing (the class's) is left alone.
	 */
	function recover(from: number) {
		pos = from;
		let depth = 0;
		while (peek().kind !== 'eof') {
			const t = peek();
			if (t.kind === 'punct' && t.text === '{') depth++;
			else if (t.kind === 'punct' && t.text === '}') {
				if (depth === 0) return;
				depth--;
				if (depth === 0) {
					pos++;
					if (at(';')) pos++;
					return;
				}
			} else if (t.kind === 'punct' && t.text === ';' && depth === 0) {
				pos++;
				return;
			}
			pos++;
		}
	}

	const methods: Method[] = [];
	let className: string | null = null;
	const inClass = at('class');
	if (inClass) {
		pos++;
		const name = peek();
		if (name.kind === 'id') {
			className = name.text;
			pos++;
		} else {
			diagnostics.push({
				severity: 'error',
				message: `Expected the class name but found ${describe(name)}.`,
				span: tokenSpan(name)
			});
			failed = true;
		}
		if (at('{')) pos++;
		else {
			diagnostics.push({
				severity: 'error',
				message: `Expected { after the class name but found ${describe(peek())}.`,
				span: tokenSpan(peek())
			});
			failed = true;
		}
	}
	while (peek().kind !== 'eof' && !(inClass && at('}'))) {
		const before = pos;
		try {
			methods.push(method());
		} catch (e) {
			if (!(e instanceof Stop)) throw e;
			recover(before);
			if (pos === before) pos++;
		}
	}
	if (inClass) {
		if (at('}')) {
			pos++;
			if (at(';')) pos++;
		} else if (!failed) {
			diagnostics.push({
				severity: 'error',
				message: 'Expected } at the end of the class.',
				span: tokenSpan(peek())
			});
			failed = true;
		}
		if (peek().kind !== 'eof') {
			const t = peek();
			diagnostics.push({
				severity: 'error',
				message: 'Only one class: nothing may follow its closing }.',
				span: span(t.start, tokens[tokens.length - 1].start)
			});
			failed = true;
		}
	}
	return {
		program: failed ? null : { className, methods },
		calls,
		callEnds,
		tokens,
		markers,
		diagnostics
	};
}
