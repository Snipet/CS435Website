<!--
	Memory and caches (Register Allocation, slides 3 and 50–52): the memory
	hierarchy as slide 3 gives it, and the two loops of slides 51 and 52 run
	through a fully associative LRU cache.
-->
<script lang="ts">
	import { Callout, Select } from '$lib/components/ui';
	import { missRate } from '$lib/theory/cache/cache';
	import { ELEMENT_SIZE, SLIDE_BOUNDS, interchange, loopText } from '$lib/theory/cache/loops';
	import { MEMORY_HIERARCHY, accessText, formatBytes, formatCount, formatRate } from './memory';
	import { CAPACITIES, LINE_SIZES } from './state';

	interface Props {
		capacity: number;
		lineSize: number;
		onchange: (settings: { capacity: number; lineSize: number }) => void;
	}

	let { capacity, lineSize, onchange }: Props = $props();

	const FIRST = 6;
	const result = $derived(interchange({ capacity, lineSize }, { first: FIRST }));
	const capacityOptions = CAPACITIES.map((c) => ({ value: c, label: formatBytes(c) }));
	const lineOptions = LINE_SIZES.map((l) => ({ value: l, label: `${l} B` }));
	const SLIDES = { 'j-outer': 51, 'i-outer': 52 } as const;
	const arrayLines = $derived(result.arrays.reduce((n, a) => n + (a.lines[1] - a.lines[0] + 1), 0));
</script>

<div class="memory">
	<section aria-labelledby="hierarchy-heading">
		<h3 id="hierarchy-heading">The memory hierarchy</h3>
		<div class="table-scroll">
			<table class="hierarchy">
				<caption class="visually-hidden">The memory hierarchy (slide 3)</caption>
				<thead>
					<tr>
						<th scope="col">Level</th>
						<th scope="col">Latency (5 GHz CPU)</th>
						<th scope="col">Typical capacity</th>
					</tr>
				</thead>
				<tbody>
					{#each MEMORY_HIERARCHY as level (level.name)}
						<tr>
							<th scope="row">
								<span class="level">{level.name}</span>
								<span class="detail">{level.detail}</span>
							</th>
							<td class="latency">{level.latency}</td>
							<td class="capacity">{level.capacity}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>

	<section aria-labelledby="loops-heading">
		<h3 id="loops-heading">Loop interchange</h3>
		<div class="settings">
			<Select
				label="Cache capacity"
				options={capacityOptions}
				value={capacity}
				onchange={(c) => onchange({ capacity: c, lineSize })}
			/>
			<Select
				label="Line size"
				options={lineOptions}
				value={lineSize}
				onchange={(l) => onchange({ capacity, lineSize: l })}
			/>
		</div>
		{#if result.runs.length}
			{@const [a, b] = result.arrays}
			<p class="setup">
				Fully associative, least recently used line replaced; {result.lines} lines of {lineSize} bytes.
				Elements of {ELEMENT_SIZE} bytes: a[0] … a[{a.length - 1}] at address 0 and b[0] … b[{b.length -
					1}] at address {formatCount(b.base)}, {arrayLines} lines in all. Each
				<span class="mono">a[i] *= b[i]</span> reads b[i], reads a[i] and writes a[i].
			</p>
			<div class="loops">
				{#each result.runs as run (run.order)}
					<div class="loop">
						<p class="slide">Slide {SLIDES[run.order]}</p>
						<pre class="code">{loopText(run.order, SLIDE_BOUNDS)}</pre>
						<dl class="counts">
							<div>
								<dt>Accesses</dt>
								<dd>{formatCount(run.accesses)}</dd>
							</div>
							<div>
								<dt>Hits</dt>
								<dd>{formatCount(run.hits)}</dd>
							</div>
							<div>
								<dt>Misses</dt>
								<dd>{formatCount(run.misses)}</dd>
							</div>
							<div>
								<dt>Miss rate</dt>
								<dd>{formatRate(missRate(run))}</dd>
							</div>
						</dl>
						{#if run.order === 'j-outer'}
							<p class="passes">
								Misses on each pass over i (j = {SLIDE_BOUNDS.j.from} … {SLIDE_BOUNDS.j.to - 1}):
								<span class="mono">{run.outerMisses.map(formatCount).join(', ')}</span>
							</p>
						{:else}
							<p class="passes">
								Misses while j runs for one i: at most <span class="mono"
									>{Math.max(...run.outerMisses)}</span
								>.
							</p>
						{/if}
						<p class="first">
							First accesses:
							{#each run.first as f, i (i)}{i ? ', ' : ''}<span class="mono"
									>{accessText(f.access)}</span
								>&nbsp;<span class={f.hit ? 'hit' : 'miss'}>{f.hit ? 'hit' : 'miss'}</span>{/each},
							…
						</p>
					</div>
				{/each}
			</div>
		{:else}
			<Callout tone="error">
				{#each result.diagnostics as d, i (i)}<p>{d.message}</p>{/each}
			</Callout>
		{/if}
	</section>
</div>

<style>
	.memory {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
		min-width: 0;
	}
	section {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
	}
	h3 {
		margin: 0;
		font-size: var(--text-base);
	}
	.table-scroll {
		max-width: 100%;
		overflow-x: auto;
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	table {
		width: 100%;
		min-width: 26rem;
		font-size: var(--text-sm);
	}
	th,
	td {
		padding: 6px 12px;
		text-align: left;
		vertical-align: top;
	}
	thead th {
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
	.level {
		display: block;
		font-weight: 600;
		font-style: italic;
	}
	.detail {
		display: block;
		color: var(--text-2);
		font-size: var(--text-xs);
		font-weight: 400;
		font-style: italic;
	}
	.latency {
		color: var(--info);
		font-weight: 600;
		font-style: italic;
		white-space: nowrap;
	}
	.capacity {
		font-weight: 600;
		font-style: italic;
		white-space: nowrap;
	}
	.settings {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3) var(--space-5);
	}
	.setup,
	.passes,
	.first {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
		line-height: 1.55;
	}
	.loops {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}
	@media (min-width: 900px) {
		.loops {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
	}
	.loop {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
		padding: var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface-2);
	}
	.slide {
		margin: 0;
		color: var(--text-3);
		font-size: var(--text-xs);
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}
	.code {
		padding: var(--space-3);
		border-radius: var(--radius-sm);
		background: var(--surface);
		color: var(--epsilon);
		font-family: var(--font-mono);
		font-size: 0.8125rem;
		line-height: 1.5;
	}
	.counts {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-2) var(--space-4);
		margin: 0;
	}
	.counts div {
		display: flex;
		flex-direction: column;
	}
	.counts dt {
		color: var(--text-2);
		font-size: var(--text-xs);
	}
	.counts dd {
		margin: 0;
		font-size: var(--text-lg);
		font-variant-numeric: tabular-nums;
		font-weight: 600;
	}
	.mono {
		color: var(--text);
	}
	.hit {
		color: var(--accept);
	}
	.miss {
		color: var(--reject);
	}
</style>
