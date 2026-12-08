/**
 * What the page shows of a translation: the AST as a tree for ParseTreeView,
 * the call and the instructions in focus (the current step's, or those of a
 * selected node or instruction), the caption of a step, highlighting of the
 * source, and the sizes of the code in both modes.
 */
import type { ParseNode } from '$lib/theory/grammar/types';
import type { HighlightToken } from '$lib/components/ui/types';
import {
	children,
	codeSize,
	generate,
	isInPlace,
	lineText,
	placeText,
	scanSource,
	type Expr,
	type IgenOptions,
	type IgenResult,
	type RuleId,
	type SourceProgram,
	type SourceTokenKind
} from '$lib/theory/igen';

/** Names of the rules, as the slides title them. */
export const RULE_TITLES: Record<RuleId, string> = {
	program: 'The program',
	int: 'Integer literal',
	var: 'Variable reference',
	binary: 'Binary operator',
	unary: 'Unary minus',
	index: 'Array read',
	addr: 'Array write destination',
	assign: 'Assignment',
	'assign-var': 'Assignment to a variable',
	if: 'Conditional',
	while: 'Naive top-test',
	'while-inverted': 'Loop inversion / bottom-test',
	call: 'Function call',
	block: 'Block'
};

const HIGHLIGHT: Partial<Record<SourceTokenKind, string>> = {
	number: 'hl-number',
	name: 'hl-name',
	keyword: 'hl-keyword',
	operator: 'hl-operator',
	assign: 'hl-operator',
	bracket: 'hl-paren',
	punct: 'hl-punct',
	comment: 'hl-comment'
};

/** Token coloring of the source for the editor. */
export function highlightSource(text: string): HighlightToken[] {
	return scanSource(text).flatMap((t) => {
		const className = HIGHLIGHT[t.kind];
		return className ? [{ from: t.span.start, to: t.span.end, className }] : [];
	});
}

/** A node's label in the drawing: its value, name or operator. */
export function nodeLabel(e: Expr): string {
	switch (e.kind) {
		case 'int':
			return String(e.value);
		case 'var':
			return e.name;
		case 'binary':
			return e.op;
		case 'unary':
			return '-';
		case 'index':
			return '[ ]';
		case 'assign':
			return ':=';
		case 'if':
			return 'if';
		case 'while':
			return 'while';
		case 'block':
			return '{ }';
		case 'call':
			return `${e.callee}( )`;
	}
}

export interface AstView {
	tree: ParseNode;
	/** The path of each node (by id) in `tree`. */
	paths: number[][];
	/** Node id by path key (`0.1`); the root of several expressions is not a node. */
	ids: Map<string, number>;
}

/** The program as one tree; several expressions hang under a root `program`. */
export function astView(program: SourceProgram): AstView {
	const paths: number[][] = [];
	const ids = new Map<string, number>();
	const several = program.exprs.length > 1;
	const toNode = (e: Expr, path: number[]): ParseNode => {
		paths[e.id] = path;
		ids.set(path.join('.'), e.id);
		const kids = children(e);
		return {
			symbol: nodeLabel(e),
			terminal: kids.length === 0,
			children: kids.map((c, i) => toNode(c, [...path, i]))
		};
	};
	const roots = program.exprs.map((e, i) => toNode(e, several ? [i] : []));
	const tree = several ? { symbol: 'program', terminal: false, children: roots } : roots[0];
	return { tree, paths, ids };
}

/** The parent of each node, by id (null for a top-level expression). */
export function parents(program: SourceProgram): (number | null)[] {
	const out: (number | null)[] = program.nodes.map(() => null);
	for (const e of program.nodes) for (const c of children(e)) out[c.id] = e.id;
	return out;
}

/** The call that translates a node, or the nearest one above it (an assigned variable has none). */
export function callOfNode(result: IgenResult, node: number): number | null {
	const up = parents(result.program);
	for (let n: number | null = node; n !== null; n = up[n]) {
		const c = result.callOf[n];
		if (c !== null) return c;
	}
	return null;
}

/** The first step at which each node is reached: the line of its call (or of the call above it). */
export function reachedAt(result: IgenResult): number[] {
	return result.program.nodes.map((n) => {
		const c = callOfNode(result, n.id);
		return c === null ? 0 : result.calls[c].line;
	});
}

export type Selection = { kind: 'node'; id: number } | { kind: 'instr'; index: number } | null;

export interface Focus {
	/** The call whose instructions are marked; null for none (the program's own lines). */
	call: number | null;
	/** The rule shown: a call's, or null for the program's. */
	card: number | null;
	/** The line of that rule that is marked, if any. */
	ruleLine: number | null;
	/** For the program's rule: the top-level call its line is about. */
	top: number | undefined;
	/** The node marked in the tree. */
	node: number | null;
	/** The instruction selected. */
	instr: number | null;
}

/**
 * What is in focus at a step: the line's call and rule, or what is selected
 * (a node: its call; an instruction: the call that emitted it and the line of
 * its rule that did).
 */
export function focusOf(result: IgenResult, step: number, selection: Selection): Focus {
	if (selection?.kind === 'node') {
		const call = callOfNode(result, selection.id);
		return { call, card: call, ruleLine: null, top: undefined, node: selection.id, instr: null };
	}
	if (selection?.kind === 'instr') {
		const call = result.emitter[selection.index];
		const line = result.lines.find((l) => l.kind === 'emit' && l.instr === selection.index);
		return {
			call,
			card: call,
			ruleLine: line?.ruleLine ?? null,
			top: undefined,
			node: result.calls[call].node,
			instr: selection.index
		};
	}
	const line = result.lines[step];
	if (!line)
		return { call: null, card: null, ruleLine: null, top: undefined, node: null, instr: null };
	const call = line.kind === 'call' ? line.call : line.owner;
	let top: number | undefined;
	if (line.owner === null) {
		top =
			line.kind === 'call'
				? line.call
				: result.calls.find(
						(c) =>
							c.parent === null &&
							line.kind === 'temp' &&
							c.target.kind === 'temp' &&
							c.target.temp === line.temp
					)?.id;
	}
	return {
		call,
		card: line.owner,
		ruleLine: line.ruleLine,
		top,
		node: call === null ? null : result.calls[call].node,
		instr: null
	};
}

/** How each instruction shown is marked: emitted by the call in focus, or by a call under it. */
export function codeMarks(
	result: IgenResult,
	call: number | null,
	emitted: number
): ('own' | 'range' | null)[] {
	const c = call === null ? null : result.calls[call];
	return result.instrs.slice(0, emitted).map((_, i) => {
		if (!c || i < c.first || i >= c.end) return null;
		return result.emitter[i] === c.id ? 'own' : 'range';
	});
}

/** The caption of a step: the line, and what it does. */
export function stepCaption(result: IgenResult, step: number): { text: string; note: string } {
	const line = result.lines[step];
	if (!line) return { text: '', note: '' };
	const text = lineText(result, line);
	switch (line.kind) {
		case 'call': {
			const c = result.calls[line.call];
			const rest = isInPlace(result, c.target)
				? `; ${placeText(result, c.target)} is used in place of t`
				: c.end === c.first
					? '; nothing is emitted'
					: '';
			return { text, note: `${RULE_TITLES[c.rule]}${rest}.` };
		}
		case 'temp':
			return {
				text,
				note:
					result.options.mode === 'direct'
						? 'A new temporary, numbered at the first instruction that writes it.'
						: 'A new temporary.'
			};
		case 'label':
			return { text, note: `A new label: ${line.meta} is ${line.name}.` };
		case 'emit': {
			const instr = result.instrs[line.instr];
			const n = `Instruction ${line.instr + 1}`;
			if (line.copy && instr.kind === 'copy' && instr.src.kind === 'var') {
				return {
					text,
					note: `${n}: ${instr.src.name} is copied, as an operand evaluated later assigns it.`
				};
			}
			return { text, note: `${n}.` };
		}
	}
}

export interface ModeSizes {
	rules: { temps: number; instrs: number; labels: number };
	direct: { temps: number; instrs: number; labels: number };
}

/** Temporaries and instructions of a program in both modes (slide 22). */
export function modeSizes(
	program: SourceProgram,
	options: Pick<IgenOptions, 'size' | 'loop'>
): ModeSizes {
	return {
		rules: codeSize(generate(program, { ...options, mode: 'rules' })),
		direct: codeSize(generate(program, { ...options, mode: 'direct' }))
	};
}

/** The defaults the page takes where the slides are silent. */
export const DEFAULTS: readonly string[] = [
	'Each expression of the program is translated with igen(e, t) for a new temporary t.',
	'Temporaries are named t1, t2, … in new_temp() order; labels L1, L2, … in new_label() order (the rule’s name of each, such as L_false, is listed beside the rule).',
	'A comparison’s value is 0 or 1.',
	'An assignment to a variable stores with x := t_val: igen_addr is given for array elements only (slide 17).',
	'-e: t1 = new_temp(); igen(e, t1); emit(t := -t1). A minus before an integer literal is its sign.',
	'A block { e1; …; en }: each expression but the last into a new temporary, the last into t.',
	'if e1 then e2 without else: nothing is emitted between L_false: and L_end:.'
];

/** What operands in place change in the rules. */
export const IN_PLACE_CHANGES: readonly string[] = [
	'A temporary from new_temp() takes its number when the first instruction that writes it is emitted, so temporaries are numbered in the order their instructions are emitted.',
	'A copy emit(t := a) into a temporary not yet written emits nothing: the variable, constant or temporary a is used in place of t. This covers t := c, t := x, t := t_val and t := 0.',
	'In an assignment to a variable x, t_val is x itself: igen(e2, x) writes x, and x := t_val (x := x) is left out.',
	'Not in place: the t of an if, which both branches write, and a variable that an operand evaluated later in the same rule assigns (x + (x := 1)), which is copied into a temporary first.'
];
