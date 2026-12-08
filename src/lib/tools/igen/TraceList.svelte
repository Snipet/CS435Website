<!--
	The calls of igen and igen_addr as they run: one row per line of a rule
	(a call, a new_temp(), a new_label(), an emit), each call's lines indented
	under it. Rows after the current step are quieter; a row opens its step.
	The lines of the call in focus are marked along their left edge.
-->
<script lang="ts">
	import {
		EXPR_TEXT_LENGTH,
		isInPlace,
		placeText,
		printExprShort,
		type IgenResult
	} from '$lib/theory/igen';
	import { printInstr } from '$lib/theory/tac/parse';
	import { revealInBox, rowKey } from './listing';

	interface Props {
		result: IgenResult;
		/** The current step (a line of the trace). */
		step: number;
		/** The call in focus: its lines are marked. */
		focus: number | null;
		onstep: (step: number) => void;
		/** The row to keep in view (default: the current step). */
		reveal?: number | null;
		maxHeight?: string;
	}

	let { result, step, focus, onstep, reveal = null, maxHeight = '34rem' }: Props = $props();

	interface Row {
		/** Pieces of the text; `quiet` ones are the rule's words, not values. */
		parts: { text: string; quiet?: boolean; strong?: boolean }[];
		tag: string | null;
		depth: number;
	}

	const rows = $derived(
		result.lines.map((line): Row => {
			const depth = line.depth;
			switch (line.kind) {
				case 'call': {
					const c = result.calls[line.call];
					const e = printExprShort(result.program.nodes[c.node], EXPR_TEXT_LENGTH);
					return {
						depth,
						tag: isInPlace(result, c.target) ? 'in place' : null,
						parts: [
							{ text: c.fn, strong: true },
							{ text: '(', quiet: true },
							{ text: e },
							{ text: ', ', quiet: true },
							{ text: placeText(result, c.target), strong: true },
							{ text: ')', quiet: true }
						]
					};
				}
				case 'temp':
					return {
						depth,
						tag: null,
						parts: [
							{ text: result.temps[line.temp].name ?? '?', strong: true },
							{ text: ' = new_temp()', quiet: true }
						]
					};
				case 'label':
					return {
						depth,
						tag: line.meta,
						parts: [
							{ text: line.name, strong: true },
							{ text: ' = new_label()', quiet: true }
						]
					};
				case 'emit':
					return {
						depth,
						tag: line.copy ? 'copy' : null,
						parts: [
							{ text: 'emit(', quiet: true },
							{ text: printInstr(result.instrs[line.instr]) },
							{ text: ')', quiet: true }
						]
					};
			}
		})
	);

	const block = $derived(focus === null ? null : result.calls[focus]);

	let box: HTMLDivElement | undefined = $state();
	/** The row that has the list's tab stop once the keyboard moves in the list. */
	let cursor = $state<number | null>(null);
	const tabStop = $derived(cursor !== null && cursor < rows.length ? cursor : step);

	// The current step (or the row asked for) stays in view.
	$effect(() => {
		const row = reveal ?? step;
		if (box) revealInBox(box, box.querySelector(`[data-row="${row}"]`));
	});

	function onkeydown(event: KeyboardEvent, i: number) {
		if (event.altKey || event.ctrlKey || event.metaKey) return;
		const next = rowKey(event.key, i, rows.length);
		if (next === null) return;
		event.preventDefault();
		cursor = next;
		box?.querySelector<HTMLButtonElement>(`[data-row="${next}"] button`)?.focus();
	}
</script>

<div
	class="trace"
	bind:this={box}
	style:max-height={maxHeight}
	role="group"
	aria-label="Calls of igen, one line per step"
>
	<ol>
		{#each rows as row, i (i)}
			{@const inBlock = block !== null && i >= block.line && i < block.lineEnd}
			<li
				data-row={i}
				class={{
					future: i > step,
					current: i === step,
					block: inBlock,
					head: block !== null && i === block.line
				}}
			>
				<button
					type="button"
					tabindex={i === tabStop ? 0 : -1}
					aria-current={i === step ? 'step' : undefined}
					onclick={() => {
						cursor = i;
						onstep(i);
					}}
					onkeydown={(e) => onkeydown(e, i)}
				>
					<span class="indent" style:width="{row.depth * 1.25}rem" aria-hidden="true"></span>
					<span class="text"
						>{#each row.parts as part, k (k)}<span
								class={{ quiet: part.quiet, strong: part.strong }}>{part.text}</span
							>{/each}</span
					>
					{#if row.tag}<span class="tag">{row.tag}</span>{/if}
				</button>
			</li>
		{/each}
	</ol>
</div>

<style>
	.trace {
		overflow: auto;
		overscroll-behavior: contain;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
	}
	ol {
		min-width: max-content;
		margin: 0;
		padding: var(--space-1) 0;
		list-style: none;
	}
	li {
		border-left: 3px solid transparent;
	}
	li.block {
		border-left-color: color-mix(in srgb, var(--accent) 55%, transparent);
		background: color-mix(in srgb, var(--accent-soft) 55%, transparent);
	}
	li.head {
		border-left-color: var(--accent);
		background: var(--accent-soft);
	}
	li.current {
		border-left-color: var(--active);
		background: var(--active-soft);
	}
	button {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		width: 100%;
		margin: 0;
		padding: 1px var(--space-3) 1px var(--space-2);
		border: 0;
		background: none;
		color: var(--text);
		font: inherit;
		font-family: var(--font-mono);
		font-size: 0.8125rem;
		font-variant-ligatures: none;
		line-height: 1.65;
		text-align: left;
		white-space: pre;
		cursor: pointer;
	}
	button:hover {
		background: color-mix(in srgb, var(--surface-3) 60%, transparent);
	}
	button:focus-visible {
		outline: 2px solid var(--focus);
		outline-offset: -2px;
	}
	.indent {
		flex: none;
		align-self: stretch;
		background-image: repeating-linear-gradient(
			to right,
			var(--border-strong) 0 1px,
			transparent 1px 1.25rem
		);
		background-position: 0.4rem 0;
	}
	.quiet {
		color: var(--text-3);
	}
	.strong {
		font-weight: 600;
	}
	.future .text,
	.future .quiet {
		color: var(--text-3);
	}
	.future .strong {
		font-weight: 400;
	}
	li.current .text {
		color: var(--text);
	}
	.tag {
		flex: none;
		padding: 0 6px;
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		color: var(--text-2);
		font-family: var(--font-sans);
		font-size: 0.6875rem;
		line-height: 1.5;
	}
</style>
