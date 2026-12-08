/** Coloring of three-address code in a `CodeEditor` (global `hl-*` classes of app.css). */
import type { HighlightToken } from '$lib/components/ui/types';
import { scanTac, type TacTokenKind } from '$lib/theory/tac/parse';

const CLASS: Partial<Record<TacTokenKind, string>> = {
	keyword: 'hl-keyword',
	number: 'hl-number',
	operator: 'hl-operator',
	assign: 'hl-operator',
	punct: 'hl-punct',
	ellipsis: 'hl-special',
	comment: 'hl-comment'
};

export function highlightTac(text: string): HighlightToken[] {
	const out: HighlightToken[] = [];
	const tokens = scanTac(text);
	tokens.forEach((t, i) => {
		// A label: the name before a colon.
		const cls =
			t.kind === 'name' && tokens[i + 1]?.text === ':' && tokens[i + 1].line === t.line
				? 'hl-special'
				: CLASS[t.kind];
		if (cls) out.push({ from: t.span.start, to: t.span.end, className: cls });
	});
	return out;
}
