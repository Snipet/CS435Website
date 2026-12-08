/**
 * A review list (the midterm's, the final's): groups of lines as the list
 * was handed out, each line with its asterisks, its links and the points
 * under it. The page that holds a list decides what a link is (`L`) and how
 * it becomes a chip (`Chip`).
 */

/** Asterisks on a line of the list. */
export type Stars = 0 | 1 | 2;

export interface Topic<L = unknown> {
	/** The line as written in the list, without its asterisks. */
	text: string;
	stars: Stars;
	links: readonly L[];
	/** The points listed under the topic. */
	sub: readonly Topic<L>[];
}

/**
 * One group of the list. `heads` are its top-level lines: one for most groups,
 * several where the list gives a run of topics with nothing under them.
 */
export interface Section<L = unknown> {
	/** Anchor id on the page. */
	id: string;
	heads: readonly Topic<L>[];
	topics: readonly Topic<L>[];
}

export interface TopicOptions<L> {
	stars?: Stars;
	links?: readonly L[];
	sub?: readonly (Topic<L> | string)[];
}

/** A line of the list; a point given as a string has no stars, links or points. */
export function topicOf<L>(text: string, options: TopicOptions<L> = {}): Topic<L> {
	return {
		text,
		stars: options.stars ?? 0,
		links: options.links ?? [],
		sub: (options.sub ?? []).map((s) => (typeof s === 'string' ? topicOf<L>(s) : s))
	};
}

/** A group's name: its top-level lines, joined as the list would run them together. */
export function sectionTitle(section: Section): string {
	return section.heads.map((h) => h.text).join('; ');
}

/** The most asterisks on a group's top-level lines. */
export function sectionStars(section: Section): Stars {
	return section.heads.reduce<Stars>((n, h) => (h.stars > n ? h.stars : n), 0);
}

/**
 * Whether the points under a topic fit on one line: none of them has links or
 * points of its own. Otherwise each is drawn as a row.
 */
export function isInline(sub: readonly Topic[]): boolean {
	return sub.every((s) => s.links.length === 0 && s.sub.length === 0);
}

/** Every line of a list, top to bottom, with its depth (0 for a group's top-level lines). */
export function allTopics<L>(list: readonly Section<L>[]): { topic: Topic<L>; depth: number }[] {
	const out: { topic: Topic<L>; depth: number }[] = [];
	const walk = (t: Topic<L>, depth: number) => {
		out.push({ topic: t, depth });
		for (const s of t.sub) walk(s, depth + 1);
	};
	for (const section of list) {
		for (const head of section.heads) walk(head, 0);
		for (const t of section.topics) walk(t, 1);
	}
	return out;
}

/** A link as the page shows it: "Tool: Thompson's Construction", "Notation: Chomsky hierarchy". */
export interface Chip {
	kind: 'tool' | 'notation';
	/** The tool's title or the notation section's heading. */
	name: string;
	/** What the tool is opened on, when the link carries a state. */
	example?: string;
	/** The example is an input or an expression. */
	code?: boolean;
	href: string;
}

export const KIND_LABELS: Record<Chip['kind'], string> = { tool: 'Tool', notation: 'Notation' };
