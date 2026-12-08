/**
 * The scanner that feeds the parser, in the spirit of Calculator.l (Parsing
 * with Bison, slide 11): yylex () returns a token and sets yylval.
 *
 *   [0-9]+     { yylval.value = atoi (yytext); return NUM; }
 *   [A-Za-z_][A-Za-z0-9_]*   { yylval.symbol = strdup (yytext); return ID; }
 *   "if"       { return IF; }
 *   "+"        { return '+'; }
 *   [ \t\r\n]  { }
 *
 * The rules come from the grammar file: a character literal the grammar
 * uses is matched by its character, a string literal (or a token's alias,
 * `%token EQ "=="`) by its string, and any other named token by its name in
 * lower case (IF by `if`), except the tokens chosen for numbers and for
 * identifiers. The longest match wins; on a tie a literal or keyword wins
 * over a number or an identifier, as when its flex rule comes first. White
 * space is skipped unless the grammar uses it as a character literal
 * (`'\n'`). A character that starts no token is an error.
 */
import type { Diagnostic } from '../diagnostics';
import type { Span } from '../regex/ast';
import { UNSET, type BisonSpec, type BisonSymbol, type Value } from './types';

/** Which tokens numbers and identifiers are; null: none. */
export interface TokenClasses {
	number: string | null;
	identifier: string | null;
}

export type ScanRuleKind = 'literal' | 'keyword' | 'number' | 'identifier' | 'space';

/** One rule of the scanner, written as flex writes it. */
export interface ScanRule {
	kind: ScanRuleKind;
	/** The flex pattern: `"+"`, `"if"`, `[0-9]+`. */
	pattern: string;
	/** The flex action: `{ yylval.value = atoi (yytext); return NUM; }`. */
	action: string;
	/** The token returned; null for white space. */
	token: string | null;
	/** literal and keyword: the text matched. */
	text: string | null;
}

export interface InputToken {
	/** The grammar symbol: `NUM`, `'+'`, `IF`. */
	name: string;
	lexeme: string;
	/** yylval. */
	value: Value;
	span: Span;
	/** Index of the rule that matched in `scannerRules`. */
	rule: number;
}

export interface InputScan {
	tokens: InputToken[];
	diagnostics: Diagnostic[];
}

const NUMBER_NAME =
	/^(NUM|NUMBER|NUMERAL|INT|INTEGER|DIGITS?|NUM_[A-Z]+|[A-Z]+_NUM|INT_?LIT(ERAL)?|INTEGER_?LIT(ERAL)?|NUM_?LIT(ERAL)?)$/i;
const ID_NAME = /^(ID|IDENT|IDENTIFIER|NAME|VAR|VARIABLE|SYMBOL|[A-Z]+_ID|ID_[A-Z]+)$/i;

/** The C type of a token's value: its %union field's type, `int` without a %union. */
function valueType(spec: BisonSpec, s: BisonSymbol): string | null {
	if (!spec.union) return 'int';
	if (s.type === null) return null;
	return spec.union.fields.find((f) => f.name === s.type)?.type ?? null;
}

const isRealType = (type: string | null) => !!type && /\b(double|float)\b/.test(type);
const isNumberType = (type: string | null) =>
	!!type && /\b(int|long|short|double|float|unsigned)\b/.test(type) && !type.includes('*');
const isStringType = (type: string | null) =>
	!!type && (/\bchar\s*\*/.test(type) || /\bstring\b/.test(type));

/** Named tokens without an alias: those a number or an identifier can be. */
function namedTokens(spec: BisonSpec): BisonSymbol[] {
	return spec.symbols.filter(
		(s) =>
			s.kind === 'token' &&
			s.literal === null &&
			/^[A-Za-z_][A-Za-z0-9_]*$/.test(s.name) &&
			s.name !== 'error' &&
			spec.grammar.productions.some((p) => p.rhs.includes(s.name))
	);
}

/**
 * The tokens numbers and identifiers are when the page does not say: a token
 * named like a number (NUM, NUMBER, INT, …) or whose value is an int or a
 * double, and one named like an identifier (ID, IDENT, NAME, …) or whose
 * value is a `char*`.
 */
export function defaultClasses(spec: BisonSpec): TokenClasses {
	const named = namedTokens(spec);
	/** A name that fits (2), a value type that fits (1); the lecture's own name breaks a tie. */
	const score = (
		s: BisonSymbol,
		re: RegExp,
		typeTest: (t: string | null) => boolean,
		own: RegExp
	) => {
		const fit = (re.test(s.name) ? 2 : 0) + (spec.union && typeTest(valueType(spec, s)) ? 1 : 0);
		return fit === 0 ? 0 : fit + (own.test(s.name) ? 0.5 : 0);
	};
	const best = (
		re: RegExp,
		typeTest: (t: string | null) => boolean,
		own: RegExp,
		not: string | null
	) => {
		let pick: BisonSymbol | null = null;
		let top = 0;
		for (const s of named) {
			if (s.name === not) continue;
			const v = score(s, re, typeTest, own);
			if (v > top) {
				top = v;
				pick = s;
			}
		}
		return pick?.name ?? null;
	};
	const number = best(NUMBER_NAME, isNumberType, /^NUM$/, null);
	const identifier = best(ID_NAME, isStringType, /^ID$/, number);
	return { number, identifier };
}

/** The tokens the page may choose for numbers and identifiers. */
export function classCandidates(spec: BisonSpec): string[] {
	return namedTokens(spec).map((s) => s.name);
}

/** A string as a flex pattern: `"+"`, `"=="`, `\n`. */
function flexString(text: string): string {
	if (text === '\n') return '\\n';
	if (text === '\t') return '\\t';
	if (text === '\r') return '\\r';
	return `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\t/g, '\\t')}"`;
}

const SPACE = [' ', '\t', '\r', '\n', '\f', '\v'];

/** The scanner's rules, in flex's order: literals and keywords, numbers, identifiers, white space. */
export function scannerRules(spec: BisonSpec, classes: TokenClasses): ScanRule[] {
	const rules: ScanRule[] = [];
	const used = new Set(spec.grammar.productions.flatMap((p) => p.rhs));
	const symbolOf = (name: string | null) =>
		name === null ? undefined : spec.symbols.find((s) => s.kind === 'token' && s.name === name);
	for (const s of spec.symbols) {
		if (s.kind !== 'token' || s.name === 'error' || !used.has(s.name)) continue;
		if (s.name === classes.number || s.name === classes.identifier) continue;
		if (s.literal !== null) {
			rules.push({
				kind: 'literal',
				pattern: flexString(s.literal),
				action: `{ return ${s.name}; }`,
				token: s.name,
				text: s.literal
			});
			continue;
		}
		if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(s.name)) {
			const word = s.name.toLowerCase();
			rules.push({
				kind: 'keyword',
				pattern: flexString(word),
				action: `{ return ${s.name}; }`,
				token: s.name,
				text: word
			});
		}
	}
	const yylval = (s: BisonSymbol | undefined) => {
		if (!s) return 'yylval';
		if (!spec.union) return 'yylval';
		return s.type ? `yylval.${s.type}` : 'yylval';
	};
	const number = symbolOf(classes.number);
	if (number) {
		const real = isRealType(valueType(spec, number));
		rules.push({
			kind: 'number',
			pattern: real ? '[0-9]+(\\.[0-9]+)?' : '[0-9]+',
			action: `{ ${yylval(number)} = ${real ? 'atof' : 'atoi'} (yytext); return ${number.name}; }`,
			token: number.name,
			text: null
		});
	}
	const identifier = symbolOf(classes.identifier);
	if (identifier)
		rules.push({
			kind: 'identifier',
			pattern: '[A-Za-z_][A-Za-z0-9_]*',
			action: `{ ${yylval(identifier)} = strdup (yytext); return ${identifier.name}; }`,
			token: identifier.name,
			text: null
		});
	const literalChars = new Set(rules.filter((r) => r.kind === 'literal').map((r) => r.text));
	const space = SPACE.filter((c) => !literalChars.has(c));
	if (space.length > 0)
		rules.push({
			kind: 'space',
			pattern: `[${space.map((c) => ({ ' ': ' ', '\t': '\\t', '\r': '\\r', '\n': '\\n', '\f': '\\f', '\v': '\\v' })[c]).join('')}]`,
			action: '{ }',
			token: null,
			text: null
		});
	return rules;
}

/** Most tokens scanned; the rest of the input is left with an error. */
export const MAX_INPUT_TOKENS = 2000;

/** Scans the input with the rules of `scannerRules`; see the module comment. */
export function scanInput(spec: BisonSpec, classes: TokenClasses, text: string): InputScan {
	const rules = scannerRules(spec, classes);
	const tokens: InputToken[] = [];
	const diagnostics: Diagnostic[] = [];
	const number = rules.findIndex((r) => r.kind === 'number');
	const identifier = rules.findIndex((r) => r.kind === 'identifier');
	const real = number >= 0 && rules[number].pattern.includes('.');
	const spaces = new Set(
		SPACE.filter((c) => !rules.some((r) => r.kind === 'literal' && r.text === c))
	);
	let i = 0;
	let bad: { start: number; end: number } | null = null;
	const flushBad = () => {
		if (!bad) return;
		const chars = text.slice(bad.start, bad.end);
		diagnostics.push({
			severity: 'error',
			message: `No token starts with ${JSON.stringify(chars[0])}${chars.length > 1 ? ` (nor with the ${chars.length - 1} characters after it)` : ''}: the grammar has no token for it.`,
			span: { start: bad.start, end: bad.end, source: null }
		});
		bad = null;
	};
	while (i < text.length) {
		const c = text[i];
		if (spaces.has(c)) {
			flushBad();
			i++;
			continue;
		}
		if (tokens.length >= MAX_INPUT_TOKENS) {
			flushBad();
			diagnostics.push({
				severity: 'error',
				message: `The input has more than ${MAX_INPUT_TOKENS} tokens; the rest is not scanned.`,
				span: { start: i, end: text.length, source: null }
			});
			break;
		}
		let best = -1;
		let length = 0;
		rules.forEach((r, k) => {
			if (
				(r.kind === 'literal' || r.kind === 'keyword') &&
				r.text &&
				text.startsWith(r.text, i) &&
				r.text.length > length
			) {
				best = k;
				length = r.text.length;
			}
		});
		const rest = text.slice(i, i + 400);
		if (number >= 0) {
			const m = (real ? /^[0-9]+(\.[0-9]+)?/ : /^[0-9]+/).exec(rest);
			if (m && m[0].length > length) {
				best = number;
				length = m[0].length;
			}
		}
		if (identifier >= 0) {
			const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest);
			if (m && m[0].length > length) {
				best = identifier;
				length = m[0].length;
			}
		}
		if (best < 0) {
			if (bad && bad.end === i) bad.end = i + 1;
			else {
				flushBad();
				bad = { start: i, end: i + 1 };
			}
			i++;
			continue;
		}
		flushBad();
		const rule = rules[best];
		const lexeme = text.slice(i, i + length);
		let value: Value = UNSET;
		if (rule.kind === 'number')
			value = real
				? { kind: 'real', value: Number(lexeme) }
				: { kind: 'int', value: Number(lexeme) | 0 };
		else if (rule.kind === 'identifier') value = { kind: 'string', value: lexeme };
		tokens.push({
			name: rule.token!,
			lexeme,
			value,
			span: { start: i, end: i + length, source: null },
			rule: best
		});
		i += length;
	}
	flushBad();
	return { tokens, diagnostics };
}
