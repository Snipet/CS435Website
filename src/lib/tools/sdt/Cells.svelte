<!--
	A row of grammar symbols with their semantic values under them: the parse
	stack beside its value stack, or the tokens of the input with yylval.
	Marked cells (the handle of a reduction) are tinted, their `$n` above them.
-->
<script lang="ts">
	interface Cell {
		symbol: string;
		/** The value; empty when there is none. */
		value: string;
		/** `$1`, `$2`, … over a cell of the handle. */
		mark?: string | null;
	}

	interface Props {
		cells: readonly Cell[];
		/** Room for the `$n` marks above the cells. */
		marks?: boolean;
		/** Accessible description of the row, e.g. "Stack". */
		label: string;
	}

	let { cells, marks = false, label }: Props = $props();

	const spoken = $derived(
		cells
			.map((c) => `${c.mark ? `${c.mark}: ` : ''}${c.symbol}${c.value ? ` = ${c.value}` : ''}`)
			.join(', ')
	);
</script>

<span class="cells" role="img" aria-label="{label}: {spoken || 'empty'}">
	{#each cells as cell, i (i)}
		<span class={['cell', { marked: !!cell.mark }]}>
			{#if marks}<span class="mark">{cell.mark ?? ''}</span>{/if}
			<span class="symbol">{cell.symbol}</span>
			<span class="value">{cell.value}</span>
		</span>
	{/each}
</span>

<style>
	.cells {
		display: inline-flex;
		flex-wrap: nowrap;
		align-items: flex-end;
		gap: 2px;
		font-family: var(--font-mono);
		font-variant-ligatures: none;
	}
	.cell {
		display: inline-flex;
		flex-direction: column;
		align-items: center;
		min-width: 1.4em;
		padding: 1px 4px;
		border-radius: var(--radius-sm);
	}
	.cell.marked {
		background: var(--active-soft);
		box-shadow: inset 0 -2px 0 var(--active);
	}
	.mark {
		min-height: 1.2em;
		color: var(--active-text);
		font-size: 0.75em;
		font-weight: 600;
		line-height: 1.2;
	}
	.symbol {
		line-height: 1.35;
		white-space: nowrap;
	}
	.value {
		min-height: 1.2em;
		max-width: 14em;
		overflow: hidden;
		color: var(--tok-1);
		font-size: 0.78em;
		line-height: 1.3;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
