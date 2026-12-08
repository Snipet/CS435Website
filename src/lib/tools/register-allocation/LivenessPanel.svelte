<!--
	Liveness (Register Allocation, slides 12–13): the control-flow graph with
	the live set at every point, and each statement with its live-in and
	live-out sets.
-->
<script lang="ts">
	import { CfgView } from '$lib/components/cfg';
	import { Toggle } from '$lib/components/ui';
	import { buildCfg } from '$lib/theory/tac/blocks';
	import { formatLiveSet, type Liveness } from '$lib/theory/tac/liveness';
	import type { TacInstr } from '$lib/theory/tac/types';
	import type { CfgStyleId } from './state';
	import { livenessNotes, livenessRows, plural } from './view';

	interface Props {
		instrs: readonly TacInstr[];
		live: Liveness;
		style: CfgStyleId;
		onstyle: (style: CfgStyleId) => void;
	}

	let { instrs, live, style, onstyle }: Props = $props();

	const cfg = $derived(buildCfg(instrs));
	const notes = $derived(livenessNotes(cfg, live));
	const rows = $derived(livenessRows(instrs, live));
</script>

<div class="liveness">
	<p class="intro">
		Live at the end: <span class="mono set">{formatLiveSet(live.liveOnExit)}</span>. The sets are
		computed statement by statement from the last to the first, over and over until nothing changes
		({plural(live.passes, 'pass')}). The graph shows the live-out set after each statement and, on
		each arrow, the live-in set of the block it enters.
	</p>
	<div class="grid">
		<div class="graph">
			<Toggle
				label="Labels and jumps"
				checked={style === 'code'}
				onchange={(on) => onstyle(on ? 'code' : 'slide')}
			/>
			<CfgView {cfg} {style} {notes} />
		</div>
		<div class="table-scroll">
			<table>
				<caption class="visually-hidden">Live sets of each statement</caption>
				<thead>
					<tr>
						<th scope="col">Statement</th>
						<th scope="col">Live in</th>
						<th scope="col">Live out</th>
					</tr>
				</thead>
				<tbody>
					{#each rows as row (row.instr)}
						<tr>
							<th scope="row" class="mono">{row.text}</th>
							<td class="mono">{formatLiveSet(row.in)}</td>
							<td class="mono">{formatLiveSet(row.out)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>
</div>

<style>
	.liveness {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-width: 0;
	}
	.intro {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
		line-height: 1.55;
	}
	.set {
		color: var(--text);
	}
	.grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
		align-items: start;
	}
	@media (min-width: 1000px) {
		.grid {
			grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		}
	}
	.graph {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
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
		white-space: nowrap;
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
	}
	tbody th {
		font-weight: 400;
	}
	tbody tr + tr > * {
		border-top: 1px solid var(--border);
	}
	.mono {
		font-size: 0.8125rem;
	}
</style>
