<!--
	The code emitted so far, one instruction per row as printTac writes it
	(labels at the margin). Rows are marked by the call in focus: its own
	instructions, and those of the calls under it. A row selects its
	instruction, which puts the call that emitted it in focus.
-->
<script lang="ts">
	import type { IgenResult } from '$lib/theory/igen';
	import { printInstr } from '$lib/theory/tac/parse';
	import { revealInBox, rowKey } from './listing';

	interface Props {
		result: IgenResult;
		/** Instructions emitted at the current step. */
		emitted: number;
		marks: readonly ('own' | 'range' | null)[];
		/** The instruction selected. */
		selected: number | null;
		/** The instruction the current step emits. */
		latest: number | null;
		onselect: (index: number) => void;
		/** The row to keep in view (default: the selected one, else the newest). */
		reveal?: number | null;
		maxHeight?: string;
	}

	let {
		result,
		emitted,
		marks,
		selected,
		latest,
		onselect,
		reveal = null,
		maxHeight = '34rem'
	}: Props = $props();

	/** Indent instructions when the code (all of it, so nothing shifts while it grows) has labels. */
	const labeled = $derived(result.instrs.some((i) => i.kind === 'label'));
	const texts = $derived(
		result.instrs.map((i) => (i.kind === 'label' || !labeled ? '' : '  ') + printInstr(i))
	);
	const digits = $derived(String(result.instrs.length).length);

	let box: HTMLDivElement | undefined = $state();
	let cursor = $state<number | null>(null);
	const tabStop = $derived(
		cursor !== null && cursor < emitted ? cursor : (selected ?? Math.max(0, emitted - 1))
	);

	// Keep the row asked for in view: the selected instruction, else the newest.
	$effect(() => {
		const i = reveal ?? selected ?? latest ?? emitted - 1;
		if (box && i >= 0) revealInBox(box, box.querySelector(`[data-row="${i}"]`));
	});

	function onkeydown(event: KeyboardEvent, i: number) {
		if (event.altKey || event.ctrlKey || event.metaKey) return;
		const next = rowKey(event.key, i, emitted);
		if (next === null) return;
		event.preventDefault();
		cursor = next;
		box?.querySelector<HTMLButtonElement>(`[data-row="${next}"] button`)?.focus();
	}
</script>

<div
	class="code"
	bind:this={box}
	style:max-height={maxHeight}
	style:--digits={digits}
	role="group"
	aria-label="Three-address code"
>
	{#if emitted === 0}
		<p class="empty">No instruction emitted yet.</p>
	{:else}
		<ol>
			{#each texts.slice(0, emitted) as text, i (i)}
				{@const mark = marks[i]}
				<li
					data-row={i}
					class={[mark, { selected: selected === i, latest: latest === i && selected === null }]}
				>
					<button
						type="button"
						tabindex={i === tabStop ? 0 : -1}
						aria-pressed={selected === i}
						onclick={() => {
							cursor = i;
							onselect(i);
						}}
						onkeydown={(e) => onkeydown(e, i)}
					>
						<span class="num" aria-hidden="true">{i + 1}</span>
						<code>{text}</code>
						{#if mark === 'own'}<span class="visually-hidden">, emitted by the call in focus</span
							>{:else if mark === 'range'}<span class="visually-hidden"
								>, emitted under the call in focus</span
							>{/if}
					</button>
				</li>
			{/each}
		</ol>
	{/if}
</div>

<style>
	.code {
		overflow: auto;
		overscroll-behavior: contain;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
	}
	.empty {
		margin: 0;
		padding: var(--space-3);
		color: var(--text-3);
		font-size: var(--text-sm);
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
	li.range {
		border-left-color: color-mix(in srgb, var(--accent) 45%, transparent);
		background: color-mix(in srgb, var(--accent-soft) 50%, transparent);
	}
	li.own {
		border-left-color: var(--accent);
		background: var(--accent-soft);
	}
	li.latest {
		border-left-color: var(--active);
		background: var(--active-soft);
	}
	li.selected {
		border-left-color: var(--active);
		background: var(--active-soft);
		box-shadow: inset 0 0 0 1px var(--active);
	}
	button {
		display: flex;
		align-items: baseline;
		gap: var(--space-3);
		width: 100%;
		margin: 0;
		padding: 1px var(--space-3) 1px var(--space-2);
		border: 0;
		background: none;
		color: var(--text);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	button:hover {
		background: color-mix(in srgb, var(--surface-3) 60%, transparent);
	}
	button:focus-visible {
		outline: 2px solid var(--focus);
		outline-offset: -2px;
	}
	.num {
		flex: none;
		min-width: calc(var(--digits) * 1ch);
		color: var(--text-3);
		font-family: var(--font-mono);
		font-size: 0.75rem;
		text-align: right;
	}
	code {
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font-family: var(--font-mono);
		font-size: 0.875rem;
		font-variant-ligatures: none;
		line-height: 1.7;
		white-space: pre;
	}
	li.own code,
	li.selected code {
		font-weight: 600;
	}
</style>
