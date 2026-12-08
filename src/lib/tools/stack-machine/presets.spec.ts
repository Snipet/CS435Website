import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { formatCitation } from '$lib/lectures';
import { tool } from '$lib/tools/catalog/stack-machine';
import { compileExpression, parseExpression, printExpr } from '$lib/theory/stack-machine';
import { DEFAULT_PRESET_ID, presetFor, presetState, presets } from './presets';
import { DEFAULT_STATE } from './state';

const preset = (id: string) => presets.find((p) => p.id === id)!;
const compiled = (id: string) => compileExpression(parseExpression(preset(id).value.expr).expr!);

describe('every preset', () => {
	it.each(presets.map((p) => [p.id] as const))('%s compiles and keeps the invariants', (id) => {
		const r = parseExpression(preset(id).value.expr);
		expect(r.diagnostics).toEqual([]);
		const c = compileExpression(r.expr!);
		for (const run of Object.values(c.runs)) {
			expect(run.trace.fault).toBeNull();
			expect(run.checks.every((x) => x.result && x.preserved)).toBe(true);
		}
		// The label is the expression as printed.
		expect(preset(id).label.startsWith(printExpr(r.expr!))).toBe(true);
	});

	it('has a unique id, a group, a description and a citation of the stack machine slides', () => {
		expect(new Set(presets.map((p) => p.id)).size).toBe(presets.length);
		for (const p of presets) {
			expect(p.group).toBeTruthy();
			expect(p.description!.length).toBeGreaterThan(60);
			expect(formatCitation(p.cite)).toMatch(/^Run-time Environments · slides? \d/);
			const slides = typeof p.cite.slide === 'number' ? [p.cite.slide] : p.cite.slide!;
			for (const s of slides) expect(s >= 42 && s <= 53, p.id).toBe(true);
			for (const q of p.questions ?? []) {
				expect(q.prompt).toMatch(/\?$/);
				expect(q.answer.length).toBeGreaterThan(40);
				expect(formatCitation(q.cite)).toBe('Run-time Environments · slides 45–47');
			}
		}
	});

	it('opens on the default state with the slide 52 preset', () => {
		expect(DEFAULT_PRESET_ID).toBe('slide-52');
		expect(presetState(preset('slide-52'))).toEqual(DEFAULT_STATE);
		expect(presetFor(DEFAULT_STATE)?.id).toBe('slide-52');
		expect(presetFor({ expr: '3+(7+5)', machine: 'accumulator' })?.id).toBe('slide-52');
		expect(presetFor({ expr: '7 + 5', machine: 'stack' })?.id).toBe('slide-44');
		expect(presetFor({ expr: '7 + 5', machine: 'x86' })).toBeNull();
		expect(presetFor({ expr: '7 + 5', machine: 'accumulator' }, 'slide-44')?.id).toBe('slide-51');
	});

	it('states what the runs show', () => {
		const right = compiled('right-nested').runs;
		expect(right.accumulator.trace.totals.maxDepth).toBe(5);
		expect(right.stack.trace.totals.maxDepth).toBe(6);
		const left = compiled('left-nested').runs;
		expect(left.accumulator.trace.totals.maxDepth).toBe(1);
		expect(left.stack.trace.totals.maxDepth).toBe(2);
		expect(preset('right-nested').description).toMatch(/five values .* six/);
		expect(preset('left-nested').description).toMatch(/one saved value .* two/);
		expect(compiled('mixed').value).toBe(12n);
		expect(compiled('x86').runs.x86.code.lines.some((l) => l.text === 'negq %rax')).toBe(true);
		// Slide 49: add does three memory operations on the stack machine, one with an accumulator.
		const sum = compiled('slide-51').runs;
		expect(sum.stack.trace.rows[2].reads + sum.stack.trace.rows[2].writes).toBe(3);
		expect(sum.accumulator.trace.rows[3].reads + sum.accumulator.trace.rows[3].writes).toBe(1);
	});
});

describe('copy', () => {
	// Pages say what a tool does; they never describe a teaching purpose (docs/ARCHITECTURE.md §1).
	const forbidden =
		/helps? you|\blearn|intuition|explor(e|ing)|discover|common mistake|misconception|understand/i;
	const here = fileURLToPath(new URL('.', import.meta.url));
	const route = fileURLToPath(new URL('../../../routes/stack-machine/', import.meta.url));
	const catalog = fileURLToPath(new URL('../catalog/stack-machine.ts', import.meta.url));
	const sources = [
		...readdirSync(here)
			.filter((f) => /\.(svelte|ts)$/.test(f) && !f.endsWith('.spec.ts'))
			.map((f) => here + f),
		...readdirSync(route)
			.filter((f) => !f.endsWith('.spec.ts'))
			.map((f) => route + f),
		catalog
	];

	it('has no teaching-purpose phrasing and names no person or course', () => {
		expect(sources.length).toBeGreaterThan(6);
		for (const file of sources) {
			const text = readFileSync(file, 'utf8');
			expect(text, file).not.toMatch(forbidden);
			expect(text, file).not.toMatch(/\b(CMSC|CS) ?\d{3}/);
		}
		expect(tool.summary).not.toMatch(forbidden);
	});
});
