/**
 * The scanner of the symbol-table language: the small C-like language of the
 * examples of Semantic Analysis and Symbol Tables (slides 4, 10, 14, 16, 19,
 * 26 and 33). Types `int double float char bool String void`, a `*` after a
 * type for a pointer, classes, functions, blocks, `if`/`else`, `while`,
 * `return`, `break`, `continue`, `goto`, labels, and `...` (also `…`) as a
 * placeholder for a condition, an expression or a statement.
 *
 * `//` and `/* … *\/` comments are skipped (and listed for highlighting). A
 * character the language does not use is an error diagnostic and is skipped.
 */
import type { Diagnostic } from '../diagnostics';
import type { Span } from '../regex/ast';

export type TokenKind =
	'id' | 'keyword' | 'int' | 'double' | 'string' | 'char' | 'punct' | 'ellipsis' | 'eof';

export interface Token {
	kind: TokenKind;
	/** The token as written (for `string` and `char`: with its quotes). */
	text: string;
	span: Span;
	/** The value of a literal: a number, or the characters of a string or char literal. */
	value?: number | string;
}

/** The type names of the language. */
export const TYPE_NAMES = ['int', 'double', 'float', 'char', 'bool', 'String', 'void'] as const;
export type TypeName = (typeof TYPE_NAMES)[number];

export const KEYWORDS: ReadonlySet<string> = new Set<string>([
	...TYPE_NAMES,
	'if',
	'else',
	'while',
	'return',
	'break',
	'continue',
	'goto',
	'class',
	'true',
	'false'
]);

export const isTypeName = (s: string): s is TypeName =>
	(TYPE_NAMES as readonly string[]).includes(s);

/** Punctuation, longest first (so `->` is read before `-`). */
const PUNCT = [
	'->',
	'==',
	'!=',
	'<=',
	'>=',
	'&&',
	'||',
	'+',
	'-',
	'*',
	'/',
	'%',
	'=',
	'<',
	'>',
	'!',
	'(',
	')',
	'{',
	'}',
	'[',
	']',
	',',
	';',
	':',
	'.'
];

export const span = (start: number, end: number): Span => ({ start, end, source: null });

/** The line (from 1) of an offset in `source`. */
export function lineOf(source: string, offset: number): number {
	let line = 1;
	const stop = Math.min(offset, source.length);
	for (let i = 0; i < stop; i++) if (source.charCodeAt(i) === 10) line++;
	return line;
}

export interface ScanResult {
	tokens: Token[];
	/** Comments, for highlighting. */
	comments: Span[];
	diagnostics: Diagnostic[];
}

const isIdStart = (c: string) => /[A-Za-z_]/.test(c);
const isIdPart = (c: string) => /[A-Za-z0-9_]/.test(c);
const isDigit = (c: string) => c >= '0' && c <= '9';

const ESCAPES: Record<string, string> = {
	n: '\n',
	t: '\t',
	r: '\r',
	'0': '\0',
	'\\': '\\',
	'"': '"',
	"'": "'"
};

/** The tokens of `source`, ending with an `eof` token. */
export function scan(source: string): ScanResult {
	const tokens: Token[] = [];
	const comments: Span[] = [];
	const diagnostics: Diagnostic[] = [];
	let i = 0;
	const n = source.length;

	/** Reads a quoted literal starting at `i` (the quote); returns its characters. */
	function quoted(quote: string): { value: string; end: number; closed: boolean } {
		let j = i + 1;
		let value = '';
		while (j < n && source[j] !== quote && source[j] !== '\n') {
			if (source[j] === '\\' && j + 1 < n && source[j + 1] !== '\n') {
				const e = source[j + 1];
				value += ESCAPES[e] ?? e;
				j += 2;
			} else {
				value += source[j];
				j++;
			}
		}
		const closed = j < n && source[j] === quote;
		return { value, end: closed ? j + 1 : j, closed };
	}

	while (i < n) {
		const c = source[i];
		if (c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f' || c === '\v') {
			i++;
			continue;
		}
		if (c === '/' && source[i + 1] === '/') {
			const end = source.indexOf('\n', i);
			const stop = end < 0 ? n : end;
			comments.push(span(i, stop));
			i = stop;
			continue;
		}
		if (c === '/' && source[i + 1] === '*') {
			const end = source.indexOf('*/', i + 2);
			if (end < 0) {
				diagnostics.push({
					severity: 'error',
					message: 'This comment is not closed with */.',
					span: span(i, i + 2)
				});
				comments.push(span(i, n));
				i = n;
			} else {
				comments.push(span(i, end + 2));
				i = end + 2;
			}
			continue;
		}
		if (source.startsWith('...', i) || c === '…') {
			const len = c === '…' ? 1 : 3;
			tokens.push({ kind: 'ellipsis', text: source.slice(i, i + len), span: span(i, i + len) });
			i += len;
			continue;
		}
		if (isIdStart(c)) {
			let j = i + 1;
			while (j < n && isIdPart(source[j])) j++;
			const text = source.slice(i, j);
			tokens.push({ kind: KEYWORDS.has(text) ? 'keyword' : 'id', text, span: span(i, j) });
			i = j;
			continue;
		}
		if (isDigit(c) || (c === '.' && isDigit(source[i + 1] ?? ''))) {
			let j = i;
			while (j < n && isDigit(source[j])) j++;
			let isDouble = false;
			if (source[j] === '.' && !source.startsWith('...', j)) {
				isDouble = true;
				j++;
				while (j < n && isDigit(source[j])) j++;
			}
			if (
				(source[j] === 'e' || source[j] === 'E') &&
				/[0-9]|[+-][0-9]/.test(source.slice(j + 1, j + 3))
			) {
				isDouble = true;
				j += source[j + 1] === '+' || source[j + 1] === '-' ? 2 : 1;
				while (j < n && isDigit(source[j])) j++;
			}
			const text = source.slice(i, j);
			if (j < n && isIdStart(source[j])) {
				let k = j;
				while (k < n && isIdPart(source[k])) k++;
				diagnostics.push({
					severity: 'error',
					message: `${source.slice(i, k)} is not a number or a name.`,
					span: span(i, k)
				});
				i = k;
				continue;
			}
			tokens.push({
				kind: isDouble ? 'double' : 'int',
				text,
				span: span(i, j),
				value: Number(text)
			});
			i = j;
			continue;
		}
		if (c === '"' || c === "'") {
			const { value, end, closed } = quoted(c);
			if (!closed)
				diagnostics.push({
					severity: 'error',
					message:
						c === '"'
							? 'This string is not closed with ".'
							: "This character is not closed with '.",
					span: span(i, end)
				});
			else if (c === "'" && [...value].length !== 1)
				diagnostics.push({
					severity: 'error',
					message: 'A character literal holds one character; strings take double quotes.',
					span: span(i, end)
				});
			tokens.push({
				kind: c === '"' ? 'string' : 'char',
				text: source.slice(i, end),
				span: span(i, end),
				value
			});
			i = end;
			continue;
		}
		const p = PUNCT.find((op) => source.startsWith(op, i));
		if (p) {
			tokens.push({ kind: 'punct', text: p, span: span(i, i + p.length) });
			i += p.length;
			continue;
		}
		const ch = String.fromCodePoint(source.codePointAt(i)!);
		diagnostics.push({
			severity: 'error',
			message: `The character ${JSON.stringify(ch)} is not part of the language.`,
			span: span(i, i + ch.length)
		});
		i += ch.length;
	}
	tokens.push({ kind: 'eof', text: '', span: span(n, n) });
	return { tokens, comments, diagnostics };
}
