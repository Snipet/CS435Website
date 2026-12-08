<!--
	Method 2 (slides 31–37): one hash table that maps each name to a list of
	its declarations, the most closely enclosing first, drawn as slide 33
	draws it. The step's items are marked; items that scope exit removes are
	shown dashed.
-->
<script lang="ts">
	import { toneStyle, type Tone } from '$lib/components/ui';
	import type { ResolveStep } from '$lib/theory/scope/resolve';
	import { itemText, type Entry, type TableState } from '$lib/theory/scope/symtab';

	interface Props {
		step: ResolveStep;
		/** The table before the step (to show what scope exit removes). */
		before: TableState | null;
	}

	let { step, before }: Props = $props();

	const exit = $derived(step.kind === 'exit' && before !== null);
	const rows = $derived(exit && before ? before.hash : step.table.hash);
	const removed = $derived(
		new Set(step.kind === 'exit' ? step.removedItems.map((e) => e.decl) : [])
	);
	const emptied = $derived(new Set(step.kind === 'exit' ? step.emptied : []));

	function toneOf(e: Entry): Tone | null {
		switch (step.kind) {
			case 'declare':
				if (step.outcome === 'added' && e.decl === step.decl.id) return 'accept';
				if (step.outcome !== 'added' && e.decl === step.first?.decl) return 'reject';
				return null;
			case 'use':
				return e.decl === step.found?.decl ? 'active' : null;
			default:
				return null;
		}
	}
</script>

<div class="scroll" role="group" aria-label="Method 2: the hash table of lists">
	{#if rows.length === 0}
		<p class="none">The table is empty.</p>
	{:else}
		<dl class="table">
			{#each rows as row (row.name)}
				<div class={['row', { gone: exit && emptied.has(row.name) }]}>
					<dt>{row.name}:</dt>
					<dd>
						<ol class="items" aria-label="List of {row.name}, innermost first">
							{#each row.items as e, i (e.decl)}
								{@const tone = toneOf(e)}
								{#if i > 0}<li class="arrow" aria-hidden="true">→</li>{/if}
								<li
									class={['item', { marked: tone, removed: exit && removed.has(e.decl) }]}
									style={tone ? toneStyle(tone) : undefined}
								>
									{itemText(e)}{#if exit && removed.has(e.decl)}<span class="visually-hidden">
											(removed)</span
										>{/if}
								</li>
							{/each}
						</ol>
					</dd>
				</div>
			{/each}
		</dl>
	{/if}
</div>

<style>
	.scroll {
		overflow-x: auto;
		padding-bottom: var(--space-1);
	}
	.none {
		margin: 0;
		color: var(--text-3);
		font-size: var(--text-sm);
	}
	.table {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: var(--space-2) var(--space-3);
		width: max-content;
		min-width: 12rem;
		margin: 0;
		padding: var(--space-3);
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--surface-2);
	}
	.row {
		display: contents;
	}
	dt {
		align-self: center;
		font-family: var(--font-mono);
		font-size: 0.8125rem;
		font-weight: 600;
	}
	dd {
		margin: 0;
	}
	.row.gone dt {
		color: var(--text-3);
		text-decoration: line-through;
	}
	.items {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.item {
		padding: 1px 6px;
		border: 1px solid var(--border-strong);
		border-radius: 3px;
		background: var(--surface);
		font-family: var(--font-mono);
		font-size: 0.8125rem;
		line-height: 1.6;
		white-space: nowrap;
	}
	.item.marked {
		border-color: var(--tone-fg);
		background: var(--tone-bg);
		box-shadow: inset 0 0 0 1px var(--tone-fg);
		font-weight: 600;
	}
	.item.removed {
		border-style: dashed;
		background: transparent;
		color: var(--text-3);
		text-decoration: line-through;
	}
	.arrow {
		color: var(--text-2);
	}
</style>
