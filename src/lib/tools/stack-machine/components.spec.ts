/**
 * Server-renders the tool's parts: the markup builds for every preset and
 * shows what the slides show.
 */
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import { compileExpression, parseExpression, type Compiled } from '$lib/theory/stack-machine';
import ComparisonPanel from './ComparisonPanel.svelte';
import ExprTree from './ExprTree.svelte';
import PresetNote from './PresetNote.svelte';
import { presets } from './presets';
import SubexpressionPanel from './SubexpressionPanel.svelte';
import TraceTable from './TraceTable.svelte';
import { exprTree, rowParts, treeMarks } from './view';

/** The text of rendered markup, with one space where tags and line breaks were. */
const text = (html: string) =>
	html
		.replace(/<!--.*?-->/g, '')
		.replace(/<[^>]+>/g, ' ')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&nbsp;/g, ' ')
		.replace(/&amp;/g, '&')
		.replace(/\s+/g, ' ');

/** The table's rows as text, hidden text dropped. */
const tableRows = (html: string) =>
	[
		...html
			.replace(/<span class="visually-hidden[^"]*">[^<]*<\/span>/g, '')
			.matchAll(/<tr\b.*?<\/tr>/gs)
	]
		.slice(1)
		.map(([row]) => text(row).trim());

const compile = (expr: string): Compiled => compileExpression(parseExpression(expr).expr!);

const noop = () => {};

function table(c: Compiled, machine: keyof Compiled['runs'], executed?: number) {
	const run = c.runs[machine];
	const comments =
		machine === 'x86'
			? run.code.lines.map((l, i, all) =>
					i === 0 || all[i - 1].source !== l.source
						? c.runs.accumulator.code.lines[l.source!].text
						: null
				)
			: undefined;
	return render(TraceTable, {
		props: {
			run,
			compiled: c,
			executed: executed ?? run.trace.rows.length,
			parts: rowParts(run, c, 0),
			comments,
			onselect: noop,
			onhover: noop
		}
	}).body;
}

describe('TraceTable', () => {
	it('shows the table of Run-time Environments, slide 52', () => {
		const rows = tableRows(table(compile('3 + (7 + 5)'), 'accumulator'));
		expect(rows).toEqual([
			'1 e₁ acc ← 3 3 <init>',
			'2 push acc 3 3, <init>',
			'3 e₂ acc ← 7 7 3, <init>',
			'4 push acc 7 7, 3, <init>',
			'5 acc ← 5 5 7, 3, <init>',
			'6 acc ← acc + tos 12 7, 3, <init>',
			'7 pop 12 3, <init>',
			'8 acc ← acc + tos 15 3, <init>',
			'9 pop 15 <init>'
		]);
	});

	it('leaves the rows not yet run blank and marks the current one', () => {
		const html = table(compile('7 + 5'), 'stack', 2);
		expect(tableRows(html)).toEqual(['1 e₁ push 7 7, <init>', '2 e₂ push 5 5, 7, <init>', '3 add']);
		expect(html.match(/aria-current="step"/g)?.length).toBe(1);
		expect(text(html)).toContain('Code Stack');
		expect(text(html)).not.toContain('Acc');
	});

	it('shows %rax, %rsp and the accumulator instruction of each x86-64 line', () => {
		const rows = tableRows(table(compile('7 - 5'), 'x86'));
		expect(rows).toEqual([
			'1 e₁ movq $7, %rax 7 S <init> # acc ← 7',
			'2 pushq %rax 7 S - 8 7, <init> # push acc',
			'3 e₂ movq $5, %rax 5 S - 8 7, <init> # acc ← 5',
			'4 negq %rax -5 S - 8 7, <init> # acc ← tos - acc',
			'5 addq (%rsp), %rax 2 S - 8 7, <init>',
			'6 addq $8, %rsp 2 S <init> # pop'
		]);
	});
});

describe('SubexpressionPanel', () => {
	it('shows 7 + 5 of slide 53: the stack before and after is 3, <init>', () => {
		const c = compile('3 + (7 + 5)');
		const html = render(SubexpressionPanel, {
			props: {
				run: c.runs.accumulator,
				compiled: c,
				focus: 2,
				executed: 9,
				onjump: noop,
				onselect: noop
			}
		}).body;
		const t = text(html);
		expect(t).toContain('7 + 5 = 12 rows 3–7');
		expect(t).toContain('e₁ = 7 evaluate e₁ row 3');
		expect(t).toContain('push acc push the accumulator onto the stack row 4');
		expect(t).toContain(
			'acc ← acc + tos; pop apply op, popping the saved value from the stack rows 6–7'
		);
		expect(t).toContain('Before (row 2) After (row 7) Acc 3 12 Stack 3, <init> 3, <init>');
		expect(t).toContain('Result of an expression is in accumulator: 12');
		expect(t).toContain('Expression evaluation preserves stack');
		expect(t).toContain('Run-time Environments · slide 50');
	});

	it('shows the stack machine’s value on top of the stack', () => {
		const c = compile('7 + 5');
		const t = text(
			render(SubexpressionPanel, {
				props: {
					run: c.runs.stack,
					compiled: c,
					focus: 0,
					executed: 0,
					onjump: noop,
					onselect: noop
				}
			}).body
		);
		expect(t).toContain('Before (start) After (row 3) Stack <init> 12, <init>');
		expect(t).toContain('Its value, 12, is on top of the stack');
		expect(t).not.toContain('slide 50');
	});
});

describe('ExprTree', () => {
	it('draws a node for every subexpression, the selected one pressed', () => {
		const c = compile('3 + (7 + 5)');
		const shape = exprTree(c.expr);
		const html = render(ExprTree, {
			props: {
				tree: shape.tree,
				ids: shape.ids,
				marks: treeMarks(c, 2),
				selected: 2,
				nodeLabel: (id: number) => `node ${id}`,
				onselect: noop,
				onhover: noop
			}
		}).body;
		expect(html.match(/role="button"/g)?.length).toBe(5);
		expect(html.match(/aria-pressed="true"/g)?.length).toBe(1);
		expect(html).toMatch(/aria-label="node 2" aria-pressed="true"/);
		expect(text(html)).toContain('+ 3 + 7 5');
	});
});

describe('every preset', () => {
	it.each(presets.map((p) => [p.id] as const))('%s renders', (id) => {
		const p = presets.find((x) => x.id === id)!;
		const c = compile(p.value.expr);
		const run = c.runs[p.value.machine];
		expect(tableRows(table(c, p.value.machine)).length).toBe(run.code.lines.length);
		const note = text(render(PresetNote, { props: { preset: p } }).body);
		expect(note).toContain('Run-time Environments');
		for (const q of p.questions ?? []) expect(note).toContain(q.prompt);
		const compare = text(render(ComparisonPanel, { props: { compiled: c } }).body);
		expect(compare).toContain(
			`Instructions ${c.runs.stack.code.lines.length} ${c.runs.accumulator.code.lines.length}`
		);
	});

	it('compares the machines on 3 + (7 + 5)', () => {
		const t = text(render(ComparisonPanel, { props: { compiled: compile('3 + (7 + 5)') } }).body);
		expect(t).toContain('Memory operations 9 (4 reads, 5 writes) 4 (2 reads, 2 writes)');
		expect(t).toContain('Most values above <init> 3 2');
		expect(t).toContain('only one memory operation!');
		expect(t).toContain('Run-time Environments · slide 49');
	});
});
