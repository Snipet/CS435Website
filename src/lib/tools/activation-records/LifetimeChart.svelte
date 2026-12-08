<!--
	The lifetimes of the activations of a run (Run-time Environments, slides
	11–13): a row per activation in the order of the calls, indented by depth,
	and a bar from its call to its return. The line marks the step shown; the
	bars of the activations live at that step are colored, the running one
	strongest.
-->
<script lang="ts">
	import type { Run } from '$lib/theory/activation/run';
	import { HEADER, ROW_H, layoutLifetimes } from './lifetimes';

	interface Props {
		run: Run;
		step: number;
	}

	let { run, step }: Props = $props();

	const layout = $derived(layoutLifetimes(run, step));
	/** Rows spelled out for screen readers, at most this many. */
	const DESCRIBE_MAX = 60;
	const label = $derived.by(() => {
		const rows = layout.rows.slice(0, DESCRIBE_MAX).map((r) => {
			const a = run.activations[r.activation];
			return `${r.label}, steps ${a.start} to ${a.end ?? 'the end'}`;
		});
		const more =
			layout.rows.length > DESCRIBE_MAX ? `; ${layout.rows.length - DESCRIBE_MAX} more` : '';
		const live = layout.rows.filter((r) => r.live).map((r) => r.label);
		return `Lifetimes in the order of the calls: ${rows.join('; ')}${more}. At step ${step}, live: ${live.join(', ') || 'none'}.`;
	});

	const BAR_H = 10;
	/** CSS px per user unit: the chart keeps this size and scrolls in its box when wide. */
	const SCALE = 1.3;
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="chart-box" role="region" aria-label="Lifetimes, scrolls" tabindex="0">
	<svg
		viewBox="0 0 {layout.width} {layout.height}"
		width={layout.width * SCALE}
		height={layout.height * SCALE}
		role="img"
		aria-label={label}
	>
		<g class="ticks" aria-hidden="true">
			{#each layout.ticks as t (t.step)}
				<text x={t.x} y="12" text-anchor="middle">{t.step}</text>
				<line x1={t.x} x2={t.x} y1="16" y2={HEADER - 4} />
			{/each}
		</g>
		{#each layout.rows as r (r.activation)}
			{@const cy = r.y + ROW_H / 2}
			<g
				class={['row', { live: r.live, current: r.current, future: !r.started }]}
				aria-hidden="true"
			>
				<rect class="band" x="0" y={r.y} width={layout.width} height={ROW_H} />
				<text class="label" x={r.labelX} y={cy + 4}>{r.label}</text>
				<rect
					class={['bar', { open: r.open }]}
					x={r.x1 - 2}
					y={cy - BAR_H / 2}
					width={Math.max(4, r.x2 - r.x1 + 4)}
					height={BAR_H}
					rx="3"
				/>
			</g>
		{/each}
		<line
			class="marker"
			x1={layout.marker}
			x2={layout.marker}
			y1={HEADER - 6}
			y2={layout.height - 2}
			aria-hidden="true"
		/>
	</svg>
</div>

<style>
	.chart-box {
		max-height: min(34rem, 70vh);
		overflow: auto;
		overscroll-behavior: contain;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		scrollbar-width: thin;
	}
	.chart-box:focus-visible {
		outline: 2px solid var(--focus);
		outline-offset: 2px;
	}
	svg {
		display: block;
		max-width: none;
	}
	text {
		font-family: var(--font-mono);
		font-variant-ligatures: none;
	}
	.ticks text {
		fill: var(--text-3);
		font-family: var(--font-sans);
		font-size: 10px;
	}
	.ticks line {
		stroke: var(--border-strong);
	}
	.label {
		fill: var(--text-2);
		font-size: 12px;
	}
	.row.future .label {
		fill: var(--text-3);
	}
	.row.live .label {
		fill: var(--text);
	}
	.row.current .label {
		font-weight: 700;
	}
	.band {
		fill: transparent;
	}
	.row.current .band {
		fill: var(--surface-2);
	}
	.bar {
		fill: var(--dead);
	}
	.row.future .bar {
		fill: var(--surface-3);
		stroke: var(--dead);
		stroke-width: 1;
		stroke-dasharray: 3 2;
	}
	.row.live .bar {
		fill: var(--info);
	}
	.row.current .bar {
		fill: var(--active);
	}
	.bar.open {
		stroke: var(--reject);
		stroke-width: 1.5;
	}
	.marker {
		stroke: var(--accent);
		stroke-width: 1.5;
		stroke-dasharray: 4 3;
	}
</style>
