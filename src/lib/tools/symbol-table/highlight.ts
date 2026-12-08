/**
 * Token colors for the program editor, from the scanner of the engine:
 * keywords and type names, numbers, string and char literals, comments and
 * the placeholder `...`.
 */
import type { HighlightToken } from '$lib/components/ui/types';
import { scan } from '$lib/theory/scope/syntax';

const CLASS: Partial<Record<string, string>> = {
	keyword: 'hl-keyword',
	int: 'hl-number',
	double: 'hl-number',
	string: 'hl-string',
	char: 'hl-string',
	ellipsis: 'hl-special'
};

export function highlightProgram(text: string): HighlightToken[] {
	const { tokens, comments } = scan(text);
	const out: HighlightToken[] = [];
	for (const t of tokens) {
		const className = CLASS[t.kind];
		if (className && t.span.end > t.span.start)
			out.push({ from: t.span.start, to: t.span.end, className });
	}
	for (const c of comments) out.push({ from: c.start, to: c.end, className: 'hl-comment' });
	return out.sort((a, b) => a.from - b.from);
}
