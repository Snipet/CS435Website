/**
 * A grammar file in the lecture notation of the parsing tools (§3.10 of the
 * architecture notes), so that they can open it: `exp → exp + term | term`,
 * the precedence lines as the Conflicts & Precedence tool reads them
 * (`%left '+' '-'`, lowest first) and a token string (`ID + NUM`).
 *
 * Character literals become their character (`'+'` → `+`), string literals
 * their string (`"=="` → `==`), the empty non-terminal of a mid-rule action
 * a name of its own (`$@1` → `M1`); a name the notation reads differently is
 * renamed, primes added until it is new. The start symbol's rules come first.
 */
import { printSymbols } from '../grammar/parse';
import type { BisonSpec } from './types';

export interface LectureForm {
	/** Grammar text in lecture notation. */
	grammar: string;
	/** bison declarations, one per line, lowest precedence first: `%left '+' '-'`. */
	precedence: string;
	/** Grammar symbol → lecture symbol. */
	names: Map<string, string>;
}

const PRIME = '’';

/** A terminal as a precedence line writes it: `'+'`, `ID`, `"=="`. */
function declared(t: string): string {
	if ([...t].length === 1 && !/[\p{L}_]/u.test(t))
		return t === "'" ? "'\\''" : t === '\\' ? "'\\\\'" : `'${t}'`;
	if (/^[A-Za-z_][A-Za-z0-9_-]*$/.test(t) && !t.endsWith('-')) return t;
	return `"${t.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

export function lectureForm(spec: BisonSpec): LectureForm {
	const names = new Map<string, string>();
	const taken = new Set<string>();
	const claim = (symbol: string, wanted: string) => {
		let name = wanted;
		while (taken.has(name) || name === '$' || name === 'ε') name += PRIME;
		taken.add(name);
		names.set(symbol, name);
	};
	let mid = 0;
	// Plain names first, so that they keep their names.
	const symbols = [...spec.symbols].sort(
		(a, b) => Number(a.midrule || a.literal !== null) - Number(b.midrule || b.literal !== null)
	);
	for (const s of symbols) {
		if (s.midrule) claim(s.name, `M${++mid}`);
		else if (s.kind === 'token' && s.literal !== null && /^['"]/.test(s.name)) {
			const text = s.literal === '\n' ? '\\n' : s.literal === '\t' ? '\\t' : s.literal;
			claim(s.name, text);
		} else claim(s.name, s.name.replace(/\./g, '_'));
	}
	const nameOf = (s: string) => names.get(s) ?? s;
	const order = [spec.start, ...spec.grammar.nonterminals.filter((n) => n !== spec.start)];
	const lines = order.map((lhs) => {
		const alternatives = spec.grammar.productions
			.filter((p) => p.lhs === lhs)
			.map((p) => printSymbols(p.rhs.map(nameOf)));
		return `${printSymbols([nameOf(lhs)])} → ${alternatives.join(' | ')}`;
	});
	const used = new Set(spec.grammar.productions.flatMap((p) => p.rhs));
	const precedence = spec.precedence
		.map((line) => line.tokens.filter((t) => used.has(t)))
		.map((tokens, i) => ({ assoc: spec.precedence[i].assoc, tokens }))
		.filter((l) => l.tokens.length > 0)
		.map((l) => [`%${l.assoc}`, ...l.tokens.map((t) => declared(nameOf(t)))].join(' '))
		.join('\n');
	return { grammar: lines.join('\n'), precedence, names };
}

/** Tokens of the input as a token string of the lecture grammar: `ID + NUM`. */
export function lectureTokens(form: LectureForm, tokens: readonly string[]): string {
	return tokens.length === 0 ? '' : printSymbols(tokens.map((t) => form.names.get(t) ?? t));
}
