/**
 * Comparing a typed answer with the key of a blank.
 *
 * Both sides go through the same spelling rules first, so that an answer
 * typed on a keyboard equals the key written with the decks' symbols: `->`
 * is →, `=>` is ⇒, `epsilon` is ε, `<=` is ≤, a subscript digit is the
 * digit, and so on. What else counts depends on the blank's `MatchMode`.
 */
import type { Blank, MatchMode } from './types';

const SUBSCRIPTS = '₀₁₂₃₄₅₆₇₈₉';

/** Spellings of one symbol → the symbol. Longer spellings stand first. */
const SPELLINGS: readonly (readonly [RegExp, string])[] = [
	[/[‘’′ʹ]/g, "'"],
	[/[“”″]/g, '"'],
	[/[−–—]/g, '-'],
	[/-+>|⟶|→/g, '→'],
	[/<=|≤/g, '≤'],
	[/=+>|⇒/g, '⇒'],
	[/>=|≥/g, '≥'],
	[/!=|<>|≠/g, '≠'],
	[/×/g, '*'],
	[/÷/g, '/'],
	[/[•·∙●‧]/g, '.'],
	[/\b(?:epsilon|eps)\b|ϵ|ɛ/gi, 'ε'],
	[/\b(?:bottom|bot)\b|_\|_/gi, '⊥'],
	[/\btop\b/gi, '⊤'],
	[/∅/g, '{}']
];

/** The text with every symbol in one spelling, subscript digits as digits, and outer spaces removed. */
export function respell(text: string): string {
	let out = text.normalize('NFC');
	out = out.replace(/[₀-₉]/g, (d) => String(SUBSCRIPTS.indexOf(d)));
	for (const [from, to] of SPELLINGS) out = out.replace(from, to);
	return out.trim();
}

/**
 * A one-letter symbol, primes allowed: `b`, `B`, `S'`. In a grammar, case
 * tells a terminal from a non-terminal, so such a symbol keeps its letter case
 * where words do not. A letter with digits (`E3`, `r2`) is a name, and its case
 * does not count.
 */
const SYMBOL = /^[A-Za-z]'*$/;

/** Quotes or backticks around the whole answer are dropped. */
function unquote(text: string): string {
	const m = /^(["'`])(.*)\1$/s.exec(text);
	return m && m[2].length > 0 ? m[2].trim() : text;
}

/**
 * Words: lower case, no leading article, hyphens, slashes and underscores as
 * spaces, and then no spaces at all ("left-most" is "leftmost"). A hyphen or
 * slash next to a digit stays, so that "-2" is not "2" and "1/2" is not "12".
 * A one-letter symbol (`SYMBOL`) keeps its case.
 */
export function textKey(text: string): string {
	const t = unquote(respell(text));
	if (SYMBOL.test(t)) return t;
	return t
		.toLowerCase()
		.replace(/^(?:the|an|a)\s+/, '')
		.replace(/[-_/]+/g, (run, at: number, all: string) =>
			/\d/.test(all[at - 1] ?? '') || /\d/.test(all[at + run.length] ?? '') ? run : ' '
		)
		.replace(/\s+/g, '');
}

/** Code and symbols: spacing does not count, nor does one semicolon at the end; letter case does. */
export function codeKey(text: string): string {
	return unquote(respell(text)).replace(/\s+/g, '').replace(/;$/, '');
}

/**
 * The number a text writes, or null: an integer or decimal ("12", "-0.5",
 * "1,024"), a fraction of two of them ("3/4"), or hex ("0x1F"). A unit after
 * the number ("8 bytes", "50%") is ignored.
 */
export function numberOf(text: string): number | null {
	const t = respell(text)
		.toLowerCase()
		.replace(/,(?=\d{3}\b)/g, '');
	const hex = /^([-+]?)0x([0-9a-f]+)$/.exec(t);
	if (hex) return (hex[1] === '-' ? -1 : 1) * parseInt(hex[2], 16);
	const NUM = String.raw`[-+]?(?:\d+\.?\d*|\.\d+)`;
	const m = new RegExp(`^(${NUM})(?:\\s*/\\s*(${NUM}))?\\s*(?:[a-z%µ]+)?$`).exec(t);
	if (!m) return null;
	const top = Number(m[1]);
	if (m[2] === undefined) return Number.isFinite(top) ? top : null;
	const under = Number(m[2]);
	return under === 0 || !Number.isFinite(top / under) ? null : top / under;
}

/** Ways to write "nothing" as a list. */
const EMPTY = new Set(['', '{}', '[]', 'empty', 'emptyset', 'none', 'nothing', '-']);

/**
 * The items of a list: braces or brackets around it are dropped, items are
 * separated by commas or semicolons, or by spaces when there is neither. Items
 * are compared as code; letter case counts only in a one-letter symbol
 * (`SYMBOL`), so `b` is not `B` while `Lexer` is `lexer`. "{}", "∅", "empty"
 * and "none" write the list without items.
 */
export function itemsOf(text: string): string[] {
	let t = respell(text);
	if (EMPTY.has(t.toLowerCase().replace(/\s+/g, ''))) return [];
	const outer = /^\{(.*)\}$|^\[(.*)\]$/s.exec(t);
	if (outer) t = (outer[1] ?? outer[2]).trim();
	const parts = /[,;]/.test(t) ? t.split(/[,;]/) : t.split(/\s+/);
	return parts
		.map((p) => codeKey(p))
		.map((p) => (SYMBOL.test(p) ? p : p.toLowerCase()))
		.filter((p) => p.length > 0);
}

function sameSequence(a: readonly string[], b: readonly string[]): boolean {
	return a.length === b.length && a.every((x, i) => x === b[i]);
}

/** Whether `given` is the answer `key` under `mode`. An empty answer never is. */
export function sameAnswer(mode: MatchMode, key: string, given: string): boolean {
	if (given.trim() === '') return false;
	switch (mode) {
		case 'text':
			return textKey(key) === textKey(given);
		case 'code':
			return codeKey(key) === codeKey(given);
		case 'number': {
			const a = numberOf(key);
			const b = numberOf(given);
			return a !== null && b !== null && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a));
		}
		case 'sequence':
			return sameSequence(itemsOf(key), itemsOf(given));
		case 'set': {
			const a = [...new Set(itemsOf(key))].sort();
			const b = [...new Set(itemsOf(given))].sort();
			return sameSequence(a, b);
		}
	}
}

/** Whether `given` answers the blank: it is the key or one of the other accepted answers. */
export function matches(blank: Blank, given: string): boolean {
	const mode = blank.match ?? 'text';
	return [blank.answer, ...(blank.accept ?? [])].some((key) => sameAnswer(mode, key, given));
}
