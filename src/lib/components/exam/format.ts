/**
 * The marks in a question's text: `` `code` ``, `**strong**` and, for the
 * blanks of a fill-in question, `[[1]]`, `[[2]]`, ….
 */

export type Segment =
	| { type: 'text'; text: string }
	| { type: 'code'; text: string }
	| { type: 'strong'; text: string }
	/** The blank with this index (0 for `[[1]]`). */
	| { type: 'blank'; index: number };

const MARK = /`([^`\n]+)`|\*\*([^*\n]+)\*\*|\[\[(\d+)\]\]/g;

/** A run of text as segments, in order. Text outside the marks is kept as it is. */
export function segments(text: string): Segment[] {
	const out: Segment[] = [];
	let at = 0;
	for (const m of text.matchAll(MARK)) {
		if (m.index > at) out.push({ type: 'text', text: text.slice(at, m.index) });
		if (m[1] !== undefined) out.push({ type: 'code', text: m[1] });
		else if (m[2] !== undefined) out.push({ type: 'strong', text: m[2] });
		else out.push({ type: 'blank', index: Number(m[3]) - 1 });
		at = m.index + m[0].length;
	}
	if (at < text.length) out.push({ type: 'text', text: text.slice(at) });
	return out;
}

/**
 * A code block as segments: only the blanks are marks there, so that a
 * backtick or `**` in a program stays what it is.
 */
export function codeSegments(code: string): Segment[] {
	const out: Segment[] = [];
	let at = 0;
	for (const m of code.matchAll(/\[\[(\d+)\]\]/g)) {
		if (m.index > at) out.push({ type: 'text', text: code.slice(at, m.index) });
		out.push({ type: 'blank', index: Number(m[1]) - 1 });
		at = m.index + m[0].length;
	}
	if (at < code.length) out.push({ type: 'text', text: code.slice(at) });
	return out;
}

/** A text's paragraphs: the runs between blank lines, without empty ones. */
export function paragraphs(text: string): string[] {
	return text
		.split(/\n[ \t]*\n/)
		.map((p) => p.trim())
		.filter((p) => p.length > 0);
}

/** The indexes of the blanks marked in a text (0 for `[[1]]`), in order, repeats included. */
export function blankMarks(text: string): number[] {
	return segments(text).flatMap((s) => (s.type === 'blank' ? [s.index] : []));
}

/** The same for a code block. */
export function codeBlankMarks(code: string): number[] {
	return codeSegments(code).flatMap((s) => (s.type === 'blank' ? [s.index] : []));
}

/**
 * A prompt in the two parts a code block stands between. The code goes before the
 * first paragraph that holds a blank, so that a blank is reached with the code already
 * read; with no such paragraph, or when it is the first one, the whole prompt comes
 * first.
 */
export function aroundCode(prompt: string): [before: string, after: string] {
	const parts = paragraphs(prompt);
	const at = parts.findIndex((part) => blankMarks(part).length > 0);
	if (at <= 0) return [prompt, ''];
	return [parts.slice(0, at).join('\n\n'), parts.slice(at).join('\n\n')];
}

/** The text without its marks: code and strong words as they read, a blank as "____". */
export function plain(text: string): string {
	return segments(text)
		.map((s) => (s.type === 'blank' ? '____' : s.text))
		.join('');
}

/**
 * What is left of a text when its well-formed marks are taken out and a mark
 * character remains: an unclosed `` ` `` or `**`, a stray `[[`, a blank mark
 * inside a code or strong run (where it would show as text), or a backtick
 * inside a strong run. Empty for a well-formed text.
 */
export function strayMarks(text: string): string[] {
	const parts = segments(text);
	const of = (type: Segment['type']) =>
		parts
			.filter((s) => s.type === type)
			.map((s) => (s as { text: string }).text)
			.join('\u0000');
	return [
		...(of('text').match(/`|\*\*|\[\[|\]\]/g) ?? []),
		// A blank inside a code or strong run is not put in place: it shows as text.
		...([of('code'), of('strong')].join('\u0000').match(/\[\[\d+\]\]/g) ?? []),
		...(of('strong').match(/`/g) ?? [])
	];
}
