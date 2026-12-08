<!--
	The register interference graph (Register Allocation, slides 14–19): the
	drawing, each temporary's neighbors, and the fewest colors it needs.
-->
<script lang="ts">
	import { Toggle } from '$lib/components/ui';
	import { neighbors, registerName, type AllocationRound } from '$lib/theory/tac/regalloc';
	import { CHROMATIC_LIMIT, fewestColors } from './model';
	import RigView from './RigView.svelte';
	import { plural } from './view';

	interface Props {
		round: AllocationRound;
		k: number;
		colors: boolean;
		oncolors: (on: boolean) => void;
	}

	let { round, k, colors, oncolors }: Props = $props();

	const rig = $derived(round.rig);
	const coloring = $derived(round.coloring);
	const fewest = $derived(fewestColors(rig));
	let selected = $state<string | null>(null);
	const shown = $derived(selected !== null && rig.nodes.includes(selected) ? selected : null);

	const rows = $derived(rig.nodes.map((n) => ({ node: n, near: neighbors(rig, n) })));
</script>

<div class="rig-panel">
	<p class="intro">
		A node for each temporary, an edge between two temporaries live at the same point: {plural(
			rig.nodes.length,
			'node'
		)}, {plural(rig.edges.length, 'edge')}. Two temporaries can be in the same register if no edge
		connects them.
	</p>
	<div class="grid">
		<div class="drawing">
			<Toggle
				label="Registers of the coloring"
				description="k = {k}; a spilled temporary is marked ?"
				checked={colors}
				onchange={oncolors}
			/>
			<RigView
				{rig}
				registers={colors ? coloring.registers : {}}
				spilled={colors ? coloring.spilled : []}
				selected={shown}
			/>
		</div>
		<div class="facts">
			<p class="fewest">
				{#if fewest === null}
					The fewest colors are found for graphs of up to {CHROMATIC_LIMIT} nodes.
				{:else if rig.nodes.length === 0}
					No temporaries: no colors needed.
				{:else}
					Fewest colors: <strong>{fewest}</strong>. No coloring with fewer than {fewest} colors; there
					are {fewest}-colorings of this graph{fewest > k
						? `, so with k = ${k} some temporary must be spilled`
						: ''}.
				{/if}
			</p>
			<div class="table-scroll">
				<table>
					<caption class="visually-hidden">Neighbors of each temporary</caption>
					<thead>
						<tr>
							<th scope="col">Temporary</th>
							<th scope="col">Neighbors</th>
							<th scope="col" class="num">Count</th>
							{#if colors}<th scope="col">Register</th>{/if}
						</tr>
					</thead>
					<tbody>
						{#each rows as row (row.node)}
							<tr class:selected={shown === row.node}>
								<th scope="row">
									<button
										type="button"
										class="node"
										aria-pressed={shown === row.node}
										title="Mark the edges of {row.node}"
										onclick={() => (selected = shown === row.node ? null : row.node)}
										>{row.node}</button
									>
								</th>
								<td class="mono">{row.near.join(', ') || '—'}</td>
								<td class="num">{row.near.length}</td>
								{#if colors}
									<td class="mono">
										{#if row.node in coloring.registers}
											{registerName(coloring.registers[row.node])}
										{:else}
											<span class="spilled">spilled</span>
										{/if}
									</td>
								{/if}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<p class="hint">Select a temporary to mark its edges in the drawing.</p>
		</div>
	</div>
</div>

<style>
	.rig-panel {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-width: 0;
	}
	.intro,
	.hint {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
		line-height: 1.55;
	}
	.hint {
		color: var(--text-3);
		font-size: var(--text-xs);
	}
	.grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
		align-items: start;
	}
	@media (min-width: 900px) {
		.grid {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
	}
	.drawing,
	.facts {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
	}
	.fewest {
		margin: 0;
		font-size: var(--text-sm);
		line-height: 1.55;
	}
	.table-scroll {
		max-width: 100%;
		overflow-x: auto;
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	table {
		width: 100%;
		font-size: var(--text-sm);
	}
	th,
	td {
		padding: 3px 12px;
		text-align: left;
	}
	thead th {
		padding-top: 7px;
		padding-bottom: 7px;
		border-bottom: 1px solid var(--border-strong);
		background: var(--surface-2);
		color: var(--text-2);
		font-size: var(--text-xs);
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		white-space: nowrap;
	}
	tbody tr + tr > * {
		border-top: 1px solid var(--border);
	}
	tr.selected > * {
		background: var(--accent-soft);
	}
	.num {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.mono {
		font-size: 0.8125rem;
	}
	.node {
		min-width: 2.25rem;
		padding: 1px 8px;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--surface);
		font-family: var(--font-mono);
		font-size: 0.8125rem;
		cursor: pointer;
	}
	.node:hover {
		border-color: var(--accent);
	}
	.node[aria-pressed='true'] {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--accent-contrast);
	}
	.spilled {
		color: var(--reject);
	}
</style>
