/**
 * Reads a bison grammar file, the `.yy` of Parsing with Bison (slide 2):
 *
 *   %{ prologue %}                 C code, kept and not run
 *   bison declarations             %token, %type, %union, %left, %right,
 *                                  %nonassoc, %start, %parse-param, …
 *   %%
 *   grammar rules                  exp : exp '+' term { $$ = $1 + $3; } | term ;
 *   %%
 *   epilogue                       C code, kept and not run
 *
 * The rules (slides 8–9) have alternatives separated by `|`, `%empty`,
 * character literals (`'+'`), string literals (`"=="`, or the alias of a
 * token: `%token EQ "=="`), an action `{ … }` at the end, and actions in
 * the middle, which bison rewrites into rules of their own: `A: B { m } C
 * { f } ;` becomes `$@1: %empty { m } ;` and `A: B $@1 C { f } ;`, so the
 * mid-rule action is `$2` and C is `$3` (slide 9). The mid-rule's symbol is
 * named `@1` instead when its value is used (its action uses `$$`, or a later
 * action of the rule uses `$2`), as bison names it.
 *
 * Diagnostics follow bison's checks, with bison's wording where it has one:
 * a symbol used but not defined as a token and without rules, a rule for a
 * token, `$n` out of range ("integer out of range: '$4'"), `$$` or `$n`
 * without a declared type when there is a %union ("$$ of 'exp' has no
 * declared type"), a type clash on a default action, a missing `%%`, …
 * Every diagnostic has the span of the text it is about.
 */
import type { Diagnostic } from '../diagnostics';
import { unproductive, unreachable } from '../grammar/analyze';
import type { Assoc } from '../grammar/lr-table';
import type { Grammar } from '../grammar/types';
import type { Span } from '../regex/ast';
import { readAction } from './code';
import type {
	ActionCode,
	BisonRead,
	BisonRule,
	BisonSpec,
	BisonSymbol,
	CodeBlock,
	ParseParam,
	PrecedenceLine,
	UnionField
} from './types';

// ───────────────────────────── the scanner ─────────────────────────────

export type YyTokenKind =
	| 'id'
	| 'char'
	| 'string'
	| 'directive'
	| 'separator'
	| 'prologue'
	| 'code'
	| 'tag'
	| 'number'
	| 'colon'
	| 'bar'
	| 'semi'
	| 'comment'
	| 'epilogue'
	| 'other';

export interface YyToken {
	kind: YyTokenKind;
	/** The text as written. */
	text: string;
	/**
	 * id: the name; char and string: the characters; directive: the name
	 * without %; code, prologue and epilogue: the code inside; tag: the type.
	 */
	value: string;
	start: number;
	end: number;
}

const span = (start: number, end: number): Span => ({ start, end, source: null });

const ESCAPES: Record<string, string> = {
	n: '\n',
	t: '\t',
	r: '\r',
	'0': '\0',
	a: '\x07',
	b: '\b',
	f: '\f',
	v: '\v',
	'\\': '\\',
	"'": "'",
	'"': '"'
};

/** A character literal as bison's reports write it: `'+'`, `'\n'`, `'\''`. */
export function charLiteralName(c: string): string {
	const named: Record<string, string> = {
		'\n': '\\n',
		'\t': '\\t',
		'\r': '\\r',
		'\0': '\\0',
		'\\': '\\\\',
		"'": "\\'"
	};
	if (named[c]) return `'${named[c]}'`;
	if (c < ' ') return `'\\x${c.charCodeAt(0).toString(16)}'`;
	return `'${c}'`;
}

/** A string literal as bison writes it: `"=="`. */
export function stringLiteralName(s: string): string {
	return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\t/g, '\\t')}"`;
}

/**
 * Splits a grammar file into tokens: everything after the second `%%` is one
 * epilogue token; comments are tokens too (for highlighting).
 */
export function scanBison(text: string): { tokens: YyToken[]; diagnostics: Diagnostic[] } {
	const tokens: YyToken[] = [];
	const diagnostics: Diagnostic[] = [];
	const error = (message: string, a: number, b: number) =>
		diagnostics.push({ severity: 'error', message, span: span(a, b) });
	const n = text.length;
	let i = 0;
	let separators = 0;
	const push = (kind: YyTokenKind, start: number, end: number, value = text.slice(start, end)) =>
		tokens.push({ kind, text: text.slice(start, end), value, start, end });

	/** The end of a quoted literal starting at `at`, or -1 when it is not closed on its line. */
	const quoteEnd = (at: number): number => {
		const q = text[at];
		let j = at + 1;
		while (j < n && text[j] !== q) {
			if (text[j] === '\n') return -1;
			j += text[j] === '\\' ? 2 : 1;
		}
		return j < n ? j + 1 : -1;
	};
	/** The index after the `}` matching the `{` at `at`, or -1. */
	const braceEnd = (at: number): number => {
		let depth = 0;
		let j = at;
		while (j < n) {
			const c = text[j];
			if (c === '{') depth++;
			else if (c === '}') {
				depth--;
				if (depth === 0) return j + 1;
			} else if (c === '"' || c === "'") {
				const e = quoteEnd(j);
				j = e < 0 ? j + 1 : e;
				continue;
			} else if (text.startsWith('//', j)) {
				const nl = text.indexOf('\n', j);
				j = nl < 0 ? n : nl;
				continue;
			} else if (text.startsWith('/*', j)) {
				const close = text.indexOf('*/', j + 2);
				j = close < 0 ? n : close + 2;
				continue;
			}
			j++;
		}
		return -1;
	};
	const unquote = (raw: string): string => {
		let out = '';
		for (let k = 1; k < raw.length - 1; k++) {
			if (raw[k] === '\\' && k + 1 < raw.length - 1) {
				const e = raw[k + 1];
				if (e === 'x') {
					const m = /^[0-9A-Fa-f]{1,2}/.exec(raw.slice(k + 2, raw.length - 1));
					out += m ? String.fromCharCode(parseInt(m[0], 16)) : 'x';
					k += 1 + (m ? m[0].length : 0);
					continue;
				}
				out += ESCAPES[e] ?? e;
				k++;
				continue;
			}
			out += raw[k];
		}
		return out;
	};

	while (i < n) {
		const c = text[i];
		if (/\s/.test(c)) {
			i++;
			continue;
		}
		if (text.startsWith('//', i)) {
			const nl = text.indexOf('\n', i);
			const end = nl < 0 ? n : nl;
			push('comment', i, end);
			i = end;
			continue;
		}
		if (text.startsWith('/*', i)) {
			const close = text.indexOf('*/', i + 2);
			if (close < 0) {
				error('The comment is not closed.', i, n);
				push('comment', i, n);
				i = n;
				continue;
			}
			push('comment', i, close + 2);
			i = close + 2;
			continue;
		}
		if (text.startsWith('%%', i)) {
			push('separator', i, i + 2);
			i += 2;
			separators++;
			if (separators === 2) {
				push('epilogue', i, n);
				i = n;
			}
			continue;
		}
		if (text.startsWith('%{', i)) {
			const close = text.indexOf('%}', i + 2);
			if (close < 0) {
				error('%{ is not closed by %}.', i, i + 2);
				push('prologue', i, n, text.slice(i + 2));
				i = n;
				continue;
			}
			push('prologue', i, close + 2, text.slice(i + 2, close));
			i = close + 2;
			continue;
		}
		if (c === '%') {
			const m = /^%[A-Za-z_][A-Za-z0-9_-]*/.exec(text.slice(i));
			if (m) {
				push('directive', i, i + m[0].length, m[0].slice(1));
				i += m[0].length;
				continue;
			}
			push('other', i, i + 1);
			i++;
			continue;
		}
		if (c === '{') {
			const end = braceEnd(i);
			if (end < 0) {
				error('The { is not closed by a }.', i, i + 1);
				push('code', i, n, text.slice(i + 1));
				i = n;
				continue;
			}
			push('code', i, end, text.slice(i + 1, end - 1));
			i = end;
			continue;
		}
		if (c === "'" || c === '"') {
			const end = quoteEnd(i);
			if (end < 0) {
				error(
					c === "'" ? 'The character literal is not closed.' : 'The string is not closed.',
					i,
					i + 1
				);
				const nl = text.indexOf('\n', i);
				i = nl < 0 ? n : nl;
				continue;
			}
			push(c === "'" ? 'char' : 'string', i, end, unquote(text.slice(i, end)));
			i = end;
			continue;
		}
		if (c === '<') {
			let depth = 0;
			let j = i;
			while (j < n && text[j] !== '\n') {
				if (text[j] === '<') depth++;
				else if (text[j] === '>') {
					depth--;
					if (depth === 0) break;
				}
				j++;
			}
			if (j < n && text[j] === '>') {
				push('tag', i, j + 1, text.slice(i + 1, j).trim());
				i = j + 1;
				continue;
			}
			push('other', i, i + 1);
			i++;
			continue;
		}
		if (/[A-Za-z_]/.test(c)) {
			const m = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(text.slice(i))!;
			push('id', i, i + m[0].length);
			i += m[0].length;
			continue;
		}
		if (/[0-9]/.test(c)) {
			const m = /^[0-9]+/.exec(text.slice(i))!;
			push('number', i, i + m[0].length);
			i += m[0].length;
			continue;
		}
		if (c === ':') push('colon', i, i + 1);
		else if (c === '|') push('bar', i, i + 1);
		else if (c === ';') push('semi', i, i + 1);
		else push('other', i, i + 1);
		i++;
	}
	return { tokens, diagnostics };
}

// ───────────────────────────── the reader ─────────────────────────────

/** Directives that do not change the grammar or the values; read and left alone. */
const IGNORED = new Set([
	'debug',
	'defines',
	'header',
	'verbose',
	'output',
	'file-prefix',
	'name-prefix',
	'require',
	'skeleton',
	'language',
	'locations',
	'token-table',
	'no-lines',
	'error-verbose',
	'pure-parser',
	'yacc',
	'code',
	'initial-action',
	'destructor',
	'printer',
	'lex-param',
	'define'
]);

const ASSOCS: Record<string, Assoc> = { left: 'left', right: 'right', nonassoc: 'nonassoc' };

interface RawItem {
	kind: 'symbol' | 'action';
	token: YyToken;
}

interface RawAlternative {
	items: RawItem[];
	empty: YyToken | null;
	prec: YyToken | null;
	start: number;
	end: number;
}

interface RawRule {
	lhs: YyToken;
	alternatives: RawAlternative[];
}

/** A symbol's record while the file is read. */
interface SymbolEntry extends BisonSymbol {
	/** Declared by %token or a precedence line (a named token), not only used. */
	declared: boolean;
}

/** The last identifier of a declaration: `TreePtr& syntaxTree` → syntaxTree. */
function declaredName(declaration: string): string | null {
	const m = /([A-Za-z_][A-Za-z0-9_]*)\s*(\[[^\]]*\]\s*)*$/.exec(declaration.trim());
	return m ? m[1] : null;
}

/** The fields of a %union body: `int value; char* symbol;`. */
function unionFields(body: string, start: number, report: (d: Diagnostic) => void): UnionField[] {
	const fields: UnionField[] = [];
	const clean = body.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m) => ' '.repeat(m.length));
	let at = 0;
	for (const part of clean.split(';')) {
		const here = at;
		at += part.length + 1;
		const text = part.trim();
		if (!text) continue;
		const offset = start + here + part.indexOf(text);
		const name = declaredName(text);
		if (!name || name === text) {
			report({
				severity: 'warning',
				message: `The %union field "${text}" has no type and name.`,
				span: span(offset, offset + text.length)
			});
			continue;
		}
		const type = text
			.slice(0, text.lastIndexOf(name))
			.replace(/\s+/g, ' ')
			.replace(/\s*\*/g, '*')
			.trim();
		const nameAt = offset + text.lastIndexOf(name);
		fields.push({ type, name, span: span(nameAt, nameAt + name.length) });
	}
	return fields;
}

/** Reads a grammar file; see the module comment. `spec` is null when there is an error. */
export function readBison(text: string): BisonRead {
	const scanned = scanBison(text);
	const diagnostics: Diagnostic[] = [...scanned.diagnostics];
	const report = (d: Diagnostic) => diagnostics.push(d);
	const at = (t: YyToken): Span => span(t.start, t.end);
	const err = (message: string, t: YyToken | Span) =>
		report({ severity: 'error', message, span: 'kind' in t ? at(t) : t });
	const warn = (message: string, t: YyToken | Span) =>
		report({ severity: 'warning', message, span: 'kind' in t ? at(t) : t });
	const info = (message: string, t: YyToken | Span) =>
		report({ severity: 'info', message, span: 'kind' in t ? at(t) : t });

	const tokens = scanned.tokens.filter((t) => t.kind !== 'comment');
	const prologue: CodeBlock[] = [];
	let union: BisonSpec['union'] = null;
	const symbols = new Map<string, SymbolEntry>();
	/** String literal → the named token it is an alias of. */
	const aliases = new Map<string, string>();
	const precedence: PrecedenceLine[] = [];
	const precedenceOf = new Map<string, PrecedenceLine>();
	const typed: { name: string; type: string; token: YyToken }[] = [];
	let startDecl: YyToken | null = null;
	const params: ParseParam[] = [];
	const expect: BisonSpec['expect'] = { sr: null, rr: null };
	let nextNumber = 258;

	/** The symbol a declaration names (id, 'c' or "s"), made a token when `token`. */
	const declareSymbol = (t: YyToken, asToken: boolean): SymbolEntry | null => {
		if (t.kind === 'char') {
			if ([...t.value].length !== 1) {
				err(`extra characters in character literal: ${t.text}`, t);
				return null;
			}
			const name = charLiteralName(t.value);
			let s = symbols.get(name);
			if (!s) {
				s = {
					name,
					kind: 'token',
					literal: t.value,
					type: null,
					number: t.value.codePointAt(0) ?? 0,
					span: at(t),
					midrule: false,
					declared: true
				};
				symbols.set(name, s);
			}
			return s;
		}
		if (t.kind === 'string') {
			const target = aliases.get(t.value);
			if (target) return symbols.get(target) ?? null;
			const name = stringLiteralName(t.value);
			let s = symbols.get(name);
			if (!s) {
				s = {
					name,
					kind: 'token',
					literal: t.value,
					type: null,
					number: nextNumber++,
					span: at(t),
					midrule: false,
					declared: true
				};
				symbols.set(name, s);
			}
			return s;
		}
		let s = symbols.get(t.value);
		if (!s) {
			s = {
				name: t.value,
				kind: asToken ? 'token' : 'nonterminal',
				literal: null,
				type: null,
				number: asToken ? nextNumber++ : null,
				span: at(t),
				midrule: false,
				declared: asToken
			};
			symbols.set(t.value, s);
		} else if (asToken && !s.declared) {
			s.kind = 'token';
			s.declared = true;
			s.number = nextNumber++;
		}
		return s;
	};

	// ── declarations ──
	let k = 0;
	const peek = () => tokens[k];
	const isArg = (t: YyToken | undefined) =>
		!!t && ['id', 'char', 'string', 'tag', 'number', 'code'].includes(t.kind);
	const firstSeparator = tokens.findIndex((t) => t.kind === 'separator');
	const declEnd = firstSeparator < 0 ? tokens.length : firstSeparator;
	while (k < declEnd) {
		const t = tokens[k++];
		if (t.kind === 'prologue') {
			prologue.push({ code: t.value, span: at(t) });
			continue;
		}
		if (t.kind !== 'directive') {
			err(
				t.kind === 'code'
					? 'Code in the declarations belongs in %{ … %} or after a directive such as %union.'
					: `${t.text} is not a declaration: declarations start with a directive such as %token.`,
				t
			);
			continue;
		}
		const name = t.value;
		const args: YyToken[] = [];
		while (k < declEnd && isArg(peek())) args.push(tokens[k++]);
		if (
			name === 'token' ||
			name in ASSOCS ||
			name === 'precedence' ||
			name === 'type' ||
			name === 'nterm'
		) {
			const asToken = name !== 'type' && name !== 'nterm';
			let line: PrecedenceLine | null = null;
			if (name in ASSOCS) {
				line = { assoc: ASSOCS[name], tokens: [], level: precedence.length + 1, span: at(t) };
				precedence.push(line);
			}
			if (name === 'precedence')
				warn(
					'%precedence (a precedence without associativity) is not read here; write %left, %right or %nonassoc.',
					t
				);
			let tag: string | null = null;
			let last: SymbolEntry | null = null;
			for (const a of args) {
				if (a.kind === 'tag') {
					tag = a.value;
					continue;
				}
				if (a.kind === 'number') {
					if (name !== 'token' || !last) err(`The number ${a.text} does not belong here.`, a);
					else last.number = Number(a.value);
					continue;
				}
				if (a.kind === 'code') {
					err(`Code does not belong in %${name}.`, a);
					continue;
				}
				if (
					a.kind === 'string' &&
					name === 'token' &&
					last &&
					last.literal === null &&
					last.declared
				) {
					// %token EQ "==": the string is an alias of EQ.
					if (aliases.has(a.value))
						err(`${stringLiteralName(a.value)} is already an alias of ${aliases.get(a.value)}.`, a);
					else {
						aliases.set(a.value, last.name);
						last.literal = a.value;
					}
					last = null;
					continue;
				}
				const s = declareSymbol(a, asToken);
				last = s;
				if (!s) continue;
				if (tag !== null) {
					if (s.type !== null && s.type !== tag)
						warn(`${s.name} is declared with <${s.type}> and <${tag}>; the first is kept.`, a);
					else s.type = tag;
					typed.push({ name: s.name, type: tag, token: a });
				}
				if (line) {
					if (precedenceOf.has(s.name)) err(`%${name} redeclaration for ${s.name}`, a);
					else {
						line.tokens.push(s.name);
						precedenceOf.set(s.name, line);
					}
				}
			}
			if (line && !args.some((a) => a.kind !== 'tag')) warn(`%${name} declares no token.`, t);
			continue;
		}
		switch (name) {
			case 'start': {
				const id = args[0];
				if (!id || id.kind !== 'id' || args.length !== 1) err('%start takes one non-terminal.', t);
				else if (startDecl) err('%start is given twice.', t);
				else startDecl = id;
				break;
			}
			case 'union': {
				const code = args.find((a) => a.kind === 'code');
				if (!code) err('%union needs its fields in { }.', t);
				else if (union) err('%union is given twice.', t);
				else union = { fields: unionFields(code.value, code.start + 1, report), span: at(code) };
				break;
			}
			case 'parse-param':
			case 'param': {
				const codes = args.filter((a) => a.kind === 'code');
				if (codes.length === 0) err(`%${name} needs its parameter in { }.`, t);
				for (const c of codes) {
					const declaration = c.value.trim();
					const v = declaredName(declaration);
					if (!v) err('The parameter has no name.', c);
					else params.push({ declaration, name: v, span: at(c) });
				}
				break;
			}
			case 'expect':
			case 'expect-rr': {
				const num = args[0];
				if (!num || num.kind !== 'number') err(`%${name} takes a number.`, t);
				else if (name === 'expect') expect.sr = Number(num.value);
				else expect.rr = Number(num.value);
				break;
			}
			case 'glr-parser':
				warn('%glr-parser is not read: the parser here is the LR(1) parser.', t);
				break;
			case 'empty':
			case 'prec':
				err(`%${name} belongs in a rule, after the first %%.`, t);
				break;
			default:
				if (name === 'define' && args[0]?.value === 'api.value.type')
					info(
						'%define api.value.type is not read; values here are typed by %union, or untyped.',
						t
					);
				else if (!IGNORED.has(name)) warn(`%${name} is not read.`, t);
		}
	}

	if (firstSeparator < 0) {
		err(
			'The file needs %% between the declarations and the grammar rules.',
			span(text.length, text.length)
		);
		return { spec: null, diagnostics };
	}

	// ── rules ──
	k = firstSeparator + 1;
	const secondSeparator = tokens.findIndex((t, i) => i > firstSeparator && t.kind === 'separator');
	const rulesEnd = secondSeparator < 0 ? tokens.length : secondSeparator;
	const raw: RawRule[] = [];
	const startsRule = (i: number) =>
		i + 1 < rulesEnd && tokens[i].kind === 'id' && tokens[i + 1].kind === 'colon';
	while (k < rulesEnd) {
		const t = tokens[k];
		if (t.kind === 'semi') {
			k++;
			continue;
		}
		if (!startsRule(k)) {
			err(
				t.kind === 'prologue'
					? '%{ … %} belongs before the first %%.'
					: `A rule starts with a non-terminal and a colon, as in exp : exp '+' term ; not ${t.text}.`,
				t
			);
			k++;
			while (k < rulesEnd && tokens[k].kind !== 'semi' && !startsRule(k)) k++;
			continue;
		}
		const lhs = t;
		k += 2;
		const rule: RawRule = { lhs, alternatives: [] };
		let alt: RawAlternative = {
			items: [],
			empty: null,
			prec: null,
			start: tokens[k]?.start ?? lhs.end,
			end: lhs.end
		};
		const finish = (end: number) => {
			alt.end = Math.max(alt.start, end);
			rule.alternatives.push(alt);
		};
		let prevEnd = tokens[k - 1].end;
		for (;;) {
			if (k >= rulesEnd || startsRule(k)) {
				finish(prevEnd);
				break;
			}
			const u = tokens[k];
			if (u.kind === 'semi') {
				finish(prevEnd);
				k++;
				break;
			}
			if (u.kind === 'bar') {
				finish(prevEnd);
				k++;
				alt = { items: [], empty: null, prec: null, start: tokens[k]?.start ?? u.end, end: u.end };
				prevEnd = u.end;
				continue;
			}
			k++;
			prevEnd = u.end;
			if (alt.items.length === 0 && alt.empty === null) alt.start = u.start;
			switch (u.kind) {
				case 'id':
				case 'char':
				case 'string':
					alt.items.push({ kind: 'symbol', token: u });
					break;
				case 'code':
					alt.items.push({ kind: 'action', token: u });
					break;
				case 'directive':
					if (u.value === 'empty') {
						if (alt.empty) warn('%empty is written twice.', u);
						alt.empty = u;
					} else if (u.value === 'prec') {
						const s = tokens[k];
						if (k < rulesEnd && s && ['id', 'char', 'string'].includes(s.kind)) {
							alt.prec = s;
							k++;
							prevEnd = s.end;
						} else err('%prec needs a token after it.', u);
					} else if (['dprec', 'merge', 'expect', 'expect-rr'].includes(u.value)) {
						warn(`%${u.value} is not read.`, u);
						if (k < rulesEnd && ['number', 'tag'].includes(tokens[k].kind)) k++;
					} else err(`%${u.value} does not belong in a rule.`, u);
					break;
				case 'tag':
					err(`The type ${u.text} does not belong in a rule; write $<type>n in the action.`, u);
					break;
				case 'prologue':
					err('%{ … %} belongs before the first %%.', u);
					break;
				default:
					err(`${u.text} does not belong in a rule.`, u);
			}
		}
		raw.push(rule);
	}
	const epilogueToken = scanned.tokens.find((t) => t.kind === 'epilogue');
	const epilogue: CodeBlock | null = epilogueToken
		? { code: epilogueToken.value, span: at(epilogueToken) }
		: null;

	if (raw.length === 0) {
		err('no rules in the input grammar', tokens[firstSeparator]);
		return { spec: null, diagnostics };
	}

	// ── symbols of the rules ──
	const nonterminals: string[] = [];
	for (const r of raw) {
		const name = r.lhs.value;
		const s = symbols.get(name);
		if (s?.declared && s.kind === 'token') {
			err(`rule given for ${name}, which is a token`, r.lhs);
			continue;
		}
		if (!nonterminals.includes(name)) nonterminals.push(name);
		if (!s)
			symbols.set(name, {
				name,
				kind: 'nonterminal',
				literal: null,
				type: null,
				number: null,
				span: at(r.lhs),
				midrule: false,
				declared: false
			});
		else s.kind = 'nonterminal';
	}
	const isNonterminal = new Set(nonterminals);
	let errorTokenUsed = false;
	/** The grammar symbol an item of a rule names, or null (reported). */
	const symbolOf = (t: YyToken): string | null => {
		if (t.kind === 'char' || t.kind === 'string') return declareSymbol(t, true)?.name ?? null;
		if (isNonterminal.has(t.value)) return t.value;
		const s = symbols.get(t.value);
		if (s?.kind === 'token' && s.declared) return s.name;
		if (t.value === 'error') {
			if (!errorTokenUsed)
				warn('Error recovery is not run: error is a token that no input produces.', t);
			errorTokenUsed = true;
			if (!s) declareSymbol(t, true);
			return 'error';
		}
		err(`symbol ${t.value} is used, but is not defined as a token and has no rules`, t);
		return null;
	};

	// %type on a symbol that is neither a token nor a non-terminal.
	for (const d of typed) {
		const s = symbols.get(d.name);
		if (s && s.kind === 'nonterminal' && !isNonterminal.has(s.name))
			warn(`${d.name} has a type but no rules and is not a token.`, d.token);
		if (union && !union.fields.some((f) => f.name === d.type))
			warn(`<${d.type}> is not a field of the %union.`, d.token);
	}

	// ── the rules, with mid-rule actions rewritten ──
	const paramNames = new Set(params.map((p) => p.name));
	const rules: BisonRule[] = [];
	let midrules = 0;
	const readCode = (t: YyToken): ActionCode => {
		const read = readAction(t.value, t.start + 1, paramNames);
		diagnostics.push(...read.diagnostics);
		if (read.unread) warn(read.unread, read.unreadSpan ?? at(t));
		return {
			code: t.value,
			span: at(t),
			start: t.start + 1,
			statements: read.statements,
			unread: read.unread,
			refs: read.refs,
			setsResult: read.setsResult
		};
	};
	for (const r of raw) {
		if (!isNonterminal.has(r.lhs.value)) continue;
		for (const alt of r.alternatives) {
			const last = alt.items[alt.items.length - 1];
			const final = last?.kind === 'action' ? last : null;
			const rhs: string[] = [];
			const rhsSpans: Span[] = [];
			const mids: BisonRule[] = [];
			let broken = false;
			// The actions first: a mid-rule action's name depends on those after it.
			const codes = alt.items.map((item) => (item.kind === 'action' ? readCode(item.token) : null));
			for (const [k, item] of alt.items.entries()) {
				if (item === final) continue;
				if (item.kind === 'symbol') {
					const s = symbolOf(item.token);
					if (s === null) broken = true;
					rhs.push(s ?? '?');
					rhsSpans.push(at(item.token));
					continue;
				}
				const code = codes[k]!;
				const position = rhs.length + 1;
				const valueUsed =
					code.refs.some((ref) => ref.n === null) ||
					codes.slice(k + 1).some((c) => c?.refs.some((ref) => ref.n === position));
				midrules++;
				const name = `${valueUsed ? '@' : '$@'}${midrules}`;
				symbols.set(name, {
					name,
					kind: 'nonterminal',
					literal: null,
					type: null,
					number: null,
					span: at(item.token),
					midrule: true,
					declared: false
				});
				nonterminals.push(name);
				mids.push({
					id: -1,
					lhs: name,
					rhs: [],
					rhsSpans: [],
					action: code,
					midrule: { parent: -1, position },
					prec: null,
					span: at(item.token),
					lhsSpan: at(item.token),
					empty: false
				});
				rhs.push(name);
				rhsSpans.push(at(item.token));
			}
			if (broken) continue;
			if (alt.empty && rhs.length > 0) err('%empty on non-empty rule', alt.empty);
			let prec: string | null = null;
			if (alt.prec) {
				prec =
					alt.prec.kind === 'id' ? alt.prec.value : (declareSymbol(alt.prec, true)?.name ?? null);
				const s = prec === null ? undefined : symbols.get(prec);
				if (!s || s.kind !== 'token') {
					err(`%prec needs a token: ${alt.prec.text} is not one.`, alt.prec);
					prec = null;
				} else if (!precedenceOf.has(s.name))
					warn(`${s.name} after %prec has no precedence declared.`, alt.prec);
			}
			for (const m of mids) {
				m.id = rules.length;
				rules.push(m);
			}
			const rule: BisonRule = {
				id: rules.length,
				lhs: r.lhs.value,
				rhs,
				rhsSpans,
				action: final ? codes[alt.items.length - 1] : null,
				midrule: null,
				prec,
				span: span(alt.start, alt.end),
				lhsSpan: at(r.lhs),
				empty: !!alt.empty
			};
			for (const m of mids) m.midrule!.parent = rule.id;
			rules.push(rule);
		}
	}

	// ── the start symbol ──
	let start = raw[0].lhs.value;
	if (startDecl) {
		const s = symbols.get(startDecl.value);
		if (!s || !isNonterminal.has(startDecl.value)) {
			if (s?.kind === 'token') err(`the start symbol ${startDecl.value} is a token`, startDecl);
			else err(`the start symbol ${startDecl.value} is undefined`, startDecl);
		} else start = startDecl.value;
	}

	// ── $$ and $n: range and types ──
	const typeOf = (name: string): string | null => symbols.get(name)?.type ?? null;
	const quoted = (name: string) => `'${name}'`;
	for (const rule of rules) {
		const action = rule.action;
		const parent = rule.midrule ? rules[rule.midrule.parent] : rule;
		const reach = rule.midrule ? rule.midrule.position - 1 : rule.rhs.length;
		if (action) {
			for (const ref of action.refs) {
				const shown = ref.tag !== null ? `$<${ref.tag}>${ref.n ?? '$'}` : `$${ref.n ?? '$'}`;
				if (ref.n !== null && ref.n > reach) {
					err(`integer out of range: '${shown}'`, ref.span);
					continue;
				}
				if (ref.n !== null && ref.n <= 0) {
					if (!action.unread) {
						action.unread = `The action is not run: ${shown} is a value below the rule.`;
						action.statements = null;
						warn(action.unread, ref.span);
					}
					continue;
				}
				if (ref.tag !== null) {
					if (union && !union.fields.some((f) => f.name === ref.tag))
						warn(`<${ref.tag}> is not a field of the %union.`, ref.span);
					continue;
				}
				if (!union) continue;
				if (ref.n === null) {
					if (rule.midrule)
						err(
							`$$ for the midrule at $${rule.midrule.position} of ${quoted(parent.lhs)} has no declared type`,
							ref.span
						);
					else if (typeOf(rule.lhs) === null)
						err(`$$ of ${quoted(rule.lhs)} has no declared type`, ref.span);
					continue;
				}
				const sym = parent.rhs[ref.n - 1];
				if (typeOf(sym) === null)
					err(`$${ref.n} of ${quoted(parent.lhs)} has no declared type`, ref.span);
			}
		} else if (union && !rule.midrule) {
			const lhsType = typeOf(rule.lhs);
			if (lhsType !== null) {
				if (rule.rhs.length === 0)
					warn('empty rule for typed nonterminal, and no action', rule.span);
				else {
					const rhsType = typeOf(rule.rhs[0]) ?? '';
					if (rhsType !== lhsType)
						warn(`type clash on default action: <${lhsType}> != <${rhsType}>`, rule.span);
				}
			}
		}
	}

	// ── the grammar ──
	const ordered = [...symbols.values()];
	const terminals = ordered
		.filter((s) => s.kind === 'token' && (s.declared || s.literal !== null || s.name === 'error'))
		.map((s) => s.name);
	const grammar: Grammar = {
		start,
		nonterminals: [...new Set(rules.map((r) => r.lhs))],
		terminals,
		productions: rules.map((r) => ({ id: r.id, lhs: r.lhs, rhs: [...r.rhs], span: r.span }))
	};
	if (rules.length > 0 && !diagnostics.some((d) => d.severity === 'error')) {
		const useless = new Set([...unproductive(grammar), ...unreachable(grammar)]);
		if (useless.has(start) && unproductive(grammar).includes(start))
			err(
				`start symbol ${start} does not derive any sentence`,
				symbols.get(start)?.span ?? at(raw[0].lhs)
			);
		else
			for (const name of grammar.nonterminals)
				if (useless.has(name))
					warn(`nonterminal useless in grammar: ${name}`, symbols.get(name)?.span ?? span(0, 0));
	}

	const spec: BisonSpec = {
		prologue,
		union,
		symbols: [
			...ordered.filter((s) => s.kind === 'token' && terminals.includes(s.name)),
			...grammar.nonterminals.map((n) => symbols.get(n)!)
		].map((s): BisonSymbol => ({
			name: s.name,
			kind: s.kind,
			literal: s.literal,
			type: s.type,
			number: s.number,
			span: s.span,
			midrule: s.midrule
		})),
		precedence,
		start,
		params,
		expect,
		rules,
		epilogue,
		grammar
	};
	return {
		spec: diagnostics.some((d) => d.severity === 'error') ? null : spec,
		diagnostics: diagnostics.sort((a, b) => (a.span?.start ?? 0) - (b.span?.start ?? 0))
	};
}

/** A rule as bison writes it: `exp: exp '+' term`, `$@1: %empty`. */
export function ruleText(rule: Pick<BisonRule, 'lhs' | 'rhs'>): string {
	return `${rule.lhs}: ${rule.rhs.length === 0 ? '%empty' : rule.rhs.join(' ')}`;
}
