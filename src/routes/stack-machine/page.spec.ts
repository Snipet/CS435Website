/**
 * The page as the server renders it, opened on a link (linked-page.ts): the
 * machine, the table and the subexpression the link's state names.
 */
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { isStackMachineHash, stateFromHash } from '$lib/tools/stack-machine/state';
import { readText } from '../linked-page';
import Page from './+page.svelte';

const page = vi.hoisted(() => ({ state: null as object | null }));
vi.mock('$lib/url-state', async (real) =>
	(await import('../linked-page')).openingOn(await real(), page)
);

/**
 * The page opened on `value` (null: without a hash), as text: a space between
 * elements, the visually hidden text of the table's rows left out.
 */
function open(value: unknown = null): string {
	if (value !== null) expect(isStackMachineHash(value)).toBe(true);
	page.state = value === null ? null : stateFromHash(value as never);
	const html = render(Page).body.replace(/<span class="visually-hidden[^"]*">[^<]*<\/span>/g, '');
	return readText(html.replace(/</g, ' <'));
}

describe('the page', () => {
	it('opens on the table of slide 52', () => {
		const t = open();
		expect(t).toContain(
			'acc ← 3 3 <init> 2 push acc 3 3, <init> 3 e₂ acc ← 7 7 3, <init> 4 push acc 7 7, 3, <init>'
		);
		expect(t).toContain('acc ← acc + tos 15 3, <init> 9 pop 15 <init>');
		expect(t).toContain('Instruction 9 of 9');
		expect(t).toContain('The invariants hold at all 5 subexpressions.');
		expect(t).toContain('The table of the bigger example');
	});

	it('opens on a link with only the expression, on the accumulator machine', () => {
		const t = open({ expr: '2 * 3' });
		expect(t).toContain('acc ← 2 2 <init> 2 push acc 2 2, <init>');
		expect(t).toContain('acc ← acc * tos 6 2, <init> 5 pop 6 <init>');
		expect(t).not.toContain('Run-time Environments · slides 52–53');
	});

	it('opens on the machine, step and subexpression of a saved state', () => {
		const t = open({ expr: '7 + 5', machine: 'stack', step: 2, node: 1 });
		expect(t).toContain('push 7 7, <init> 2 push 5 5, 7, <init> 3 add');
		expect(t).toContain('Instruction 2 of 3');
		expect(t).toContain('push 5 places 5 on top of the stack.');
		expect(t).toContain('Selected subexpression 7');
		expect(t).toContain('Why use a stack machine?');
	});

	it('writes the x86-64 code with %rax and %rsp', () => {
		const t = open({ expr: '3 - (7 - 5)', machine: 'x86' });
		expect(t).toContain('%rax %rsp Stack Accumulator code');
		expect(t).toContain('negq %rax');
		expect(t).toContain('addq $8, %rsp 1 S <init> # pop');
	});

	it('shows the problem of an expression with errors', () => {
		const t = open({ expr: '3 + (7 +' });
		expect(t).toContain('Expected an integer or ( after +, not the end of the expression.');
		expect(t).toContain('Type an expression');
	});
});
