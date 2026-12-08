/**
 * Colors for the grammar file editor: directives, `%%`, `<type>` tags,
 * tokens and character or string literals, the punctuation of rules, and in
 * the C code of actions, the prologue and the epilogue: `$$` and `$n`,
 * strings, numbers, comments and keywords. The places the current step is
 * about (`focus`) get the `sdt-focus` class on top of their color.
 */
import type { HighlightToken } from '$lib/components/ui';
import { scanBison, type BisonSpec, type YyTokenKind } from '$lib/theory/bison';
import type { Span } from '$lib/theory/regex/ast';

export const FOCUS_CLASS = 'sdt-focus';

const C_KEYWORDS = new Set([
	'new',
	'return',
	'if',
	'else',
	'while',
	'for',
	'do',
	'switch',
	'case',
	'break',
	'continue',
	'int',
	'char',
	'double',
	'float',
	'long',
	'void',
	'const',
	'struct',
	'class',
	'nullptr',
	'NULL',
	'true',
	'false',
	'include',
	'define'
]);

/** Colors C code from `from` to `to` in `cls`. */
function colorC(text: string, from: number, to: number, cls: (string | null)[]): void {
	const re =
		/(\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?)|(\$(?:<[^>\n]*>)?(?:\$|-?\d+))|(\b\d+(?:\.\d+)?\b)|(#\s*\w+|[A-Za-z_]\w*)/gy;
	let i = from;
	const set = (a: number, b: number, c: string) => {
		for (let k = a; k < Math.min(b, to); k++) cls[k] = c;
	};
	while (i < to) {
		re.lastIndex = i;
		const m = re.exec(text);
		if (!m || m.index !== i || m[0].length === 0) {
			i++;
			continue;
		}
		const end = i + m[0].length;
		if (m[1]) set(i, end, 'hl-comment');
		else if (m[2]) set(i, end, 'hl-string');
		else if (m[3]) set(i, end, 'hl-special');
		else if (m[4]) set(i, end, 'hl-number');
		else if (m[5] && (C_KEYWORDS.has(m[5].replace(/^#\s*/, '')) || m[5].startsWith('#')))
			set(i, end, 'hl-keyword');
		i = end;
	}
}

const FIXED: Partial<Record<YyTokenKind, string>> = {
	directive: 'hl-keyword',
	separator: 'hl-special',
	tag: 'hl-name',
	char: 'hl-string',
	string: 'hl-string',
	number: 'hl-number',
	colon: 'hl-operator',
	bar: 'hl-operator',
	semi: 'hl-punct',
	comment: 'hl-comment'
};

/**
 * The highlight of a grammar file. With the file read (`spec`), token names
 * are colored apart from non-terminals.
 */
export function highlightSpec(
	text: string,
	spec: BisonSpec | null = null,
	focus: readonly Span[] = []
): HighlightToken[] {
	const cls: (string | null)[] = new Array(text.length).fill(null);
	const tokens = new Set(spec?.symbols.filter((s) => s.kind === 'token').map((s) => s.name));
	for (const t of scanBison(text).tokens) {
		const fixed = FIXED[t.kind];
		if (fixed) {
			for (let k = t.start; k < t.end; k++) cls[k] = fixed;
			continue;
		}
		if (t.kind === 'id') {
			if (tokens.has(t.text)) for (let k = t.start; k < t.end; k++) cls[k] = 'hl-literal';
			continue;
		}
		if (t.kind === 'code' || t.kind === 'prologue') {
			const open = t.kind === 'code' ? 1 : 2;
			const closed = t.kind === 'code' ? text[t.end - 1] === '}' : text.startsWith('%}', t.end - 2);
			const close = closed ? open : 0;
			for (let k = t.start; k < t.start + open; k++) cls[k] = 'hl-punct';
			for (let k = t.end - close; k < t.end; k++) cls[k] = 'hl-punct';
			colorC(text, t.start + open, t.end - close, cls);
			continue;
		}
		if (t.kind === 'epilogue') colorC(text, t.start, t.end, cls);
	}
	for (const f of focus) {
		for (let k = Math.max(0, f.start); k < Math.min(text.length, f.end); k++) {
			if (text[k] === '\n') continue;
			cls[k] = cls[k] ? `${cls[k]} ${FOCUS_CLASS}` : FOCUS_CLASS;
		}
	}
	const out: HighlightToken[] = [];
	let k = 0;
	while (k < text.length) {
		const c = cls[k];
		let j = k + 1;
		while (j < text.length && cls[j] === c) j++;
		if (c) out.push({ from: k, to: j, className: c });
		k = j;
	}
	return out;
}
