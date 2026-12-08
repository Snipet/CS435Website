<!--
	The code and its run, as the table of Run-time Environments, slide 52:
	Code | Acc | Stack, the machine after each instruction (x86-64 adds %rsp).
	Rows not yet run leave the machine columns blank. The gutter marks the code
	of the subexpression in focus: e₁'s lines, e₂'s lines, and its own.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import type { Compiled, MachineRun } from '$lib/theory/stack-machine';
	import { printExpr } from '$lib/theory/stack-machine';
	import { PART_NAME, formatValue, rspText, stackCell, type RowPart } from './view';

	interface Props {
		run: MachineRun;
		compiled: Compiled;
		/** Instructions executed: rows before this are filled in. */
		executed: number;
		/** Each line's part of the code of the subexpression in focus. */
		parts: readonly (RowPart | null)[];
		/** x86-64: the accumulator instruction a line starts, as a comment. */
		comments?: readonly (string | null)[];
		onselect: (node: number) => void;
		onhover: (node: number | null) => void;
	}

	let { run, compiled, executed, parts, comments, onselect, onhover }: Props = $props();

	const machine = $derived(run.code.machine);
	const lines = $derived(run.code.lines);
	const rows = $derived(run.trace.rows);
	const current = $derived(executed - 1);
	const accHeader = $derived(machine === 'x86' ? '%rax' : 'Acc');
	const texts = $derived(compiled.nodes.map(printExpr));

	let focusedRow = $state<number | null>(null);
	const tabStop = $derived(
		focusedRow !== null && focusedRow < lines.length ? focusedRow : Math.max(0, current)
	);

	let box: HTMLDivElement | undefined = $state();

	function focusRow(i: number) {
		box?.querySelector<HTMLButtonElement>(`button[data-row="${i}"]`)?.focus();
	}

	function onkeydown(event: KeyboardEvent, i: number) {
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		const target =
			event.key === 'ArrowDown'
				? i + 1
				: event.key === 'ArrowUp'
					? i - 1
					: event.key === 'Home'
						? 0
						: event.key === 'End'
							? lines.length - 1
							: null;
		if (target === null) return;
		event.preventDefault();
		if (target >= 0 && target < lines.length) focusRow(target);
	}

	// The box follows the current row.
	$effect(() => {
		void current;
		const el = box;
		if (!el) return;
		void tick().then(() => {
			const row = el.querySelector<HTMLElement>('tr.current');
			if (!row) return;
			const r = row.getBoundingClientRect();
			const b = el.getBoundingClientRect();
			const top = b.top + (el.querySelector('thead')?.getBoundingClientRect().height ?? 0);
			if (r.bottom > b.bottom) el.scrollTop += r.bottom - b.bottom;
			else if (r.top < top) el.scrollTop -= top - r.top;
		});
	});
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
	class="trace-box"
	bind:this={box}
	role="region"
	aria-label="Code and run, scrolls"
	tabindex="0"
	onmouseleave={() => onhover(null)}
>
	<table class={['trace', machine]}>
		<caption class="visually-hidden">
			The code of {texts[0]} and the machine after each instruction: {Math.max(0, executed)} of
			{lines.length} run
		</caption>
		<thead>
			<tr>
				<th scope="col" class="num"><span class="visually-hidden">Row</span></th>
				<th scope="col" class="part"><span class="visually-hidden">Part</span></th>
				<th scope="col">Code</th>
				{#if machine !== 'stack'}<th scope="col" class="value">{accHeader}</th>{/if}
				{#if machine === 'x86'}<th scope="col" class="value">%rsp</th>{/if}
				<th scope="col">Stack</th>
				{#if comments}<th scope="col">Accumulator code</th>{/if}
			</tr>
		</thead>
		<tbody>
			{#each lines as line, i (i)}
				{@const row = i < executed ? rows[i] : undefined}
				{@const part = parts[i]}
				<tr
					class={[
						part?.kind,
						{
							current: i === current,
							pending: i >= executed,
							inside: !!part,
							first: part?.first,
							last: part?.last
						}
					]}
					aria-current={i === current ? 'step' : undefined}
					onmouseenter={() => onhover(line.node)}
				>
					<td class="num">{i + 1}</td>
					<td class="part">
						{#if part}
							<span class="bar" aria-hidden="true"></span>
							{#if part.first && part.kind !== 'own'}<span class="part-name" aria-hidden="true"
									>{PART_NAME[part.kind]}</span
								>{/if}
							<span class="visually-hidden"
								>{part.kind === 'own' ? 'own instruction' : PART_NAME[part.kind]}</span
							>
						{/if}
					</td>
					<td class="code">
						<button
							type="button"
							data-row={i}
							tabindex={i === tabStop ? 0 : -1}
							onclick={() => onselect(line.node)}
							onkeydown={(event) => onkeydown(event, i)}
							onfocus={() => {
								focusedRow = i;
								onhover(line.node);
							}}
							onblur={() => onhover(null)}
							><span class="instr">{line.text}</span><span class="visually-hidden"
								>, code of {texts[line.node]}</span
							></button
						>
					</td>
					{#if machine !== 'stack'}
						<td class="value">{row && row.acc !== null ? formatValue(row.acc) : ''}</td>
					{/if}
					{#if machine === 'x86'}<td class="value">{row ? rspText(row.stack.length) : ''}</td>{/if}
					<td class="stack">{row ? stackCell(row.stack) : ''}</td>
					{#if comments}<td class="comment">{comments[i] ? `# ${comments[i]}` : ''}</td>{/if}
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.trace-box {
		max-height: min(36rem, 70vh);
		overflow: auto;
		overscroll-behavior: contain;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		scrollbar-width: thin;
	}
	.trace {
		width: 100%;
		border-collapse: collapse;
		font-family: var(--font-mono);
		font-size: 0.9375rem;
		font-variant-ligatures: none;
	}
	@media (max-width: 600px) {
		.trace {
			font-size: 0.8125rem;
		}
		.trace td,
		.trace th {
			padding-inline: 5px;
		}
		.trace th.part,
		.trace td.part {
			width: 1.75rem;
			min-width: 1.75rem;
		}
		.trace .part-name {
			margin-left: 7px;
		}
		.trace .code button {
			padding-inline: 3px;
		}
	}
	th {
		position: sticky;
		top: 0;
		z-index: 1;
		padding: var(--space-2);
		border-bottom: 1px solid var(--border);
		background: var(--surface-2);
		color: var(--text-3);
		font-family: var(--font-sans);
		font-size: var(--text-xs);
		font-weight: 600;
		text-align: left;
		white-space: nowrap;
	}
	td {
		padding: 3px var(--space-2);
		vertical-align: baseline;
		white-space: nowrap;
	}
	tr + tr td {
		border-top: 1px solid var(--surface-3);
	}
	th.num,
	td.num {
		width: 1%;
		padding-right: 0;
		color: var(--text-3);
		font-size: 0.75rem;
		text-align: right;
	}
	th.part,
	td.part {
		position: relative;
		width: 2.25rem;
		min-width: 2.25rem;
		padding: 0 0 0 var(--space-2);
	}
	.bar {
		position: absolute;
		top: 0;
		bottom: 0;
		left: var(--space-2);
		width: 4px;
		background: var(--active);
	}
	tr.first .bar {
		top: 3px;
	}
	tr.last .bar {
		bottom: 3px;
	}
	tr.e1 .bar {
		background: var(--tok-0);
	}
	tr.e2 .bar {
		background: var(--tok-1);
	}
	.part-name {
		margin-left: 9px;
		font-size: 0.8125rem;
		font-weight: 700;
	}
	tr.e1 .part-name {
		color: var(--tok-0);
	}
	tr.e2 .part-name {
		color: var(--tok-1);
	}
	td.code {
		padding-left: var(--space-1);
	}
	.code button {
		display: inline-flex;
		align-items: baseline;
		padding: 1px var(--space-2);
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--tok-3);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.code button:hover {
		background: var(--surface-2);
	}
	.code button:focus-visible {
		outline: 2px solid var(--focus);
		outline-offset: 0;
	}
	.comment {
		color: var(--text-3);
	}
	tbody tr:not(.inside) .instr {
		color: var(--text-3);
	}
	.value,
	.stack {
		color: var(--text);
		font-variant-numeric: tabular-nums;
	}
	.value {
		text-align: right;
	}
	.trace-box:focus-visible {
		outline: 2px solid var(--focus);
		outline-offset: 2px;
	}
	tr.current td {
		background: var(--active-soft);
	}
	tr.current td.num {
		box-shadow: inset 3px 0 0 var(--active);
		color: var(--active-text);
		font-weight: 700;
	}
</style>
