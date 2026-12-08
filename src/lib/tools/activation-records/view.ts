/**
 * View helpers of the Activation Records page: the program's colors in the
 * editor, the activation tree as `ParseTreeView` draws it, and the line that
 * says how a run ends.
 */
import type { TreeHighlight } from '$lib/components/grammar/types';
import type { HighlightToken } from '$lib/components/ui/types';
import { lex } from '$lib/theory/activation/syntax';
import type { CallSite } from '$lib/theory/activation/check';
import type { Run } from '$lib/theory/activation/run';
import {
	activationLabel,
	currentAt,
	formatValue,
	liveAt,
	treeAt,
	treePath,
	type TreeNode
} from '$lib/theory/activation/steps';
import type { ParseNode } from '$lib/theory/grammar/types';

/** The global class that marks the call site of the current step in the editor. */
export const SITE_CLASS = 'ar-site';

const TYPES = new Set(['Int', 'Bool']);

/**
 * The comments in what lex skips between two tokens, read as lex reads them:
 * `-- …` to the end of the line, and `(* … *)` nested, a marker `(*)` aside.
 */
function paintComments(
	text: string,
	from: number,
	to: number,
	paint: (from: number, to: number, cls: string) => void
) {
	let i = from;
	while (i < to) {
		if (text.startsWith('--', i)) {
			const end = text.indexOf('\n', i);
			const stop = end < 0 || end > to ? to : end;
			paint(i, stop, 'hl-comment');
			i = stop;
		} else if (text.startsWith('(*', i)) {
			const marker = /^\(\*+\)/.exec(text.slice(i, i + 64));
			if (marker) {
				i += marker[0].length;
				continue;
			}
			const start = i;
			let depth = 0;
			while (i < to) {
				if (text.startsWith('(*', i)) {
					depth++;
					i += 2;
				} else if (text.startsWith('*)', i)) {
					depth--;
					i += 2;
					if (depth === 0) break;
				} else i++;
			}
			paint(start, i, 'hl-comment');
		} else i++;
	}
}

/**
 * Token colors for the editor: keywords, type names, numbers, markers and
 * comments; `mark` (a call site) also gets `SITE_CLASS`.
 */
export function highlightSource(
	text: string,
	mark: { start: number; end: number } | null = null
): HighlightToken[] {
	const classes: string[] = new Array(text.length).fill('');
	const paint = (from: number, to: number, cls: string) => {
		for (let i = Math.max(0, from); i < Math.min(to, text.length); i++) classes[i] = cls;
	};
	const { tokens, markers } = lex(text);
	let prev = 0;
	for (const t of tokens) {
		paintComments(text, prev, t.start, paint);
		prev = t.end;
		if (t.kind === 'kw') paint(t.start, t.end, 'hl-keyword');
		else if (t.kind === 'int') paint(t.start, t.end, 'hl-number');
		else if (t.kind === 'id' && TYPES.has(t.text)) paint(t.start, t.end, 'hl-name');
		else if (t.kind === 'punct' && /^[{}():;,]$/.test(t.text)) paint(t.start, t.end, 'hl-punct');
		else if (t.kind === 'punct') paint(t.start, t.end, 'hl-operator');
	}
	for (const m of markers) paint(m.span.start, m.span.end, 'hl-special');
	if (mark)
		for (let i = Math.max(0, mark.start); i < Math.min(mark.end, text.length); i++)
			classes[i] = classes[i] ? `${classes[i]} ${SITE_CLASS}` : SITE_CLASS;
	const out: HighlightToken[] = [];
	let i = 0;
	while (i < text.length) {
		let j = i + 1;
		while (j < text.length && classes[j] === classes[i]) j++;
		if (classes[i]) out.push({ from: i, to: j, className: classes[i] });
		i = j;
	}
	return out;
}

/** The call site of a step: the call made, or the one returned to. */
export function siteAt(run: Run, step: number): number | null {
	const e = run.events[step];
	if (!e) return null;
	if (e.kind === 'call' || e.kind === 'return' || e.kind === 'stop') return e.site;
	return null;
}

export interface TreeView {
	tree: ParseNode;
	highlight: TreeHighlight;
	/** The path of the current activation, to bring into view. */
	reveal: number[] | null;
	/** Node path key → activation id, for clicks. */
	ids: Map<string, number>;
}

/**
 * The activation tree at `step` for `ParseTreeView`: labels as the slides
 * write them (`f`) or with arguments (`f(3)`); the running activation is
 * `current`, one that just returned `matched`, finished ones `dim`.
 */
export function treeView(run: Run, step: number, args: boolean): TreeView {
	const root = treeAt(run, step);
	const live = new Set(liveAt(run, step));
	const current = currentAt(run, step);
	const event = run.events[step];
	const returned = event?.kind === 'return' ? event.activation : null;
	const ids = new Map<string, number>();
	const dim: number[][] = [];
	const convert = (node: TreeNode, path: number[]): ParseNode => {
		ids.set(path.join('.'), node.activation);
		if (!live.has(node.activation) && node.activation !== returned) dim.push(path);
		return {
			symbol: args ? node.label : node.name,
			terminal: false,
			children: node.children.map((c, i) => convert(c, [...path, i]))
		};
	};
	const tree = convert(root, []);
	const highlight: TreeHighlight = {
		current: current === null ? [] : [treePath(run, current)],
		matched: returned === null ? [] : [treePath(run, returned)],
		dim
	};
	const focus = current ?? returned;
	return { tree, highlight, reveal: focus === null ? null : treePath(run, focus), ids };
}

/** One line on how the run ends: its value and size, or why it stopped. */
export function outcomeLine(run: Run): string {
	const calls = run.activations.length - 1;
	const deepest = run.activations.reduce((d, a) => Math.max(d, a.depth), 0) + 1;
	const size = `${calls} ${calls === 1 ? 'call' : 'calls'}, at most ${deepest} ${deepest === 1 ? 'AR' : 'ARs'} on the stack`;
	if (run.outcome === 'returned') return `main returns ${formatValue(run.value!)}: ${size}.`;
	return `Stopped: ${size}.`;
}

/** The call sites as the page lists them, by marker: `(*) f(3) in main`. */
export function siteList(sites: readonly CallSite[]): CallSite[] {
	return [...sites].sort((a, b) => a.stars - b.stars);
}

/** The text of an AR for screen readers: `f(2): result 1, argument x = 2, control link to f(3), return address (**)`. */
export function arText(
	run: Run,
	ar: {
		label: string;
		fields: readonly {
			kind: string;
			text: string;
			value?: unknown;
			param?: string;
			target?: number;
		}[];
	}
): string {
	if (!ar.fields.length) return ar.label;
	const parts = ar.fields.map((f) => {
		if (f.kind === 'result' && f.value === null) return 'result not yet known';
		if (f.kind === 'argument') return `argument ${f.param} = ${f.text}`;
		if (f.kind === 'control link')
			return `control link to ${activationLabel(run.activations[f.target!])}`;
		return `${f.kind} ${f.text}`;
	});
	return `${ar.label}: ${parts.join(', ')}`;
}
