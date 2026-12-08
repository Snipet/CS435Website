<!--
	The stack of activation records at a step, as Run-time Environments,
	slides 26 and 29 draw it: Main at the top, each AR under its caller's, the
	fields of slide 25 in cells, control links as arrows to the caller's AR.
	A tall stack scrolls in its box, which follows the top AR.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import type { Run } from '$lib/theory/activation/run';
	import type { ArView } from '$lib/theory/activation/steps';
	import { CELL_W, CELL_X, LABEL_W, NAME_X, ROW, layoutStack } from './stack-layout';
	import { arText } from './view';

	interface Props {
		run: Run;
		ars: readonly ArView[];
	}

	let { run, ars }: Props = $props();

	const layout = $derived(layoutStack(ars));
	const top = $derived(ars.find((a) => a.top) ?? null);
	const label = $derived.by(() => {
		if (!ars.length) return 'Stack of activation records: empty.';
		const live = ars.filter((a) => !a.popped).map((a) => arText(run, a));
		const popped = ars.find((a) => a.popped);
		return [
			`Stack of activation records, bottom first: ${live.join('; ') || 'empty'}.`,
			top ? `Top: ${top.label}.` : '',
			popped ? `Just popped: ${arText(run, popped)}.` : ''
		]
			.filter(Boolean)
			.join(' ');
	});

	const mid = (y: number) => y + ROW / 2;
	/** Text baseline for a row whose top is at y. */
	const base = (y: number) => y + ROW / 2 + 4.5;

	// The box follows the top AR (or the one just popped).
	let box: HTMLDivElement | undefined = $state();
	let scrolls = $state(false);
	$effect(() => {
		void ars;
		const el = box;
		if (!el) return;
		void tick().then(() => {
			scrolls = el.scrollHeight > el.clientHeight + 1;
			const target =
				el.querySelector<SVGGElement>('g.popped') ?? el.querySelector<SVGGElement>('g.top');
			if (!target || !scrolls) return;
			const r = target.getBoundingClientRect();
			const b = el.getBoundingClientRect();
			if (r.bottom > b.bottom) el.scrollTop += r.bottom - b.bottom + 8;
			else if (r.top < b.top) el.scrollTop -= b.top - r.top + 8;
		});
	});
</script>

<!-- A box that scrolls must be reachable from the keyboard. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
	class="stack-box"
	bind:this={box}
	role={scrolls ? 'region' : undefined}
	aria-label={scrolls ? 'Stack of activation records, scrolls' : undefined}
	tabindex={scrolls ? 0 : undefined}
>
	<svg
		viewBox="0 0 {layout.width} {layout.height}"
		width={layout.width}
		height={layout.height}
		role="img"
		aria-label={label}
		style="--w: {layout.width}px"
	>
		{#each layout.boxes as b (b.ar.activation)}
			<g class={['ar', { top: b.ar.top, popped: b.ar.popped, pushed: b.ar.pushed }]}>
				<text class="name" x={LABEL_W - 10} y={base(b.y)} text-anchor="end">{b.ar.name}</text>
				{#if b.ar.top || b.ar.popped}
					<text class="tag" x={LABEL_W - 10} y={base(b.y) + 15} text-anchor="end"
						>{b.ar.popped ? 'popped' : 'top'}</text
					>
				{/if}
				<rect class="frame" x={CELL_X} y={b.y} width={CELL_W} height={b.h} />
				{#each b.rows as r, i (i)}
					{#if r.field?.fresh}
						<rect
							class="fresh"
							x={CELL_X + 2}
							y={r.y + 2}
							width={CELL_W - 4}
							height={ROW - 4}
							rx="3"
						/>
					{/if}
					{#if i > 0}
						<line class="sep" x1={CELL_X} x2={CELL_X + CELL_W} y1={r.y} y2={r.y} />
					{/if}
					{#if r.field?.kind === 'control link'}
						<circle class="dot" cx={CELL_X + CELL_W / 2} cy={mid(r.y)} r="3.5" />
					{:else if r.text}
						<text
							class={[
								'cell',
								r.field?.kind === 'result' && r.field.value === null ? 'pending' : '',
								{ fresh: r.field?.fresh }
							]}
							x={CELL_X + CELL_W / 2}
							y={base(r.y)}
							text-anchor="middle">{r.text}</text
						>
					{/if}
					{#if r.name}
						<text class="field" x={NAME_X} y={base(r.y)}>{r.name}</text>
					{/if}
				{/each}
			</g>
		{/each}
		{#each layout.links as l (l.activation)}
			<path class="link" d={l.d} />
			<path class="head" d="M {l.tip.x} {l.tip.y} l 7 -4 v 8 z" />
		{/each}
	</svg>
</div>

<style>
	.stack-box {
		max-height: min(36rem, 75vh);
		overflow: auto;
		overscroll-behavior: contain;
		border-radius: var(--radius-sm);
		scrollbar-width: thin;
	}
	.stack-box:focus-visible {
		outline: 2px solid var(--focus);
		outline-offset: 2px;
	}
	svg {
		display: block;
		width: 100%;
		max-width: calc(var(--w) * 1.3);
		height: auto;
	}
	text {
		font-family: var(--font-mono);
		font-variant-ligatures: none;
	}
	.name {
		fill: var(--text);
		font-size: 14px;
		font-weight: 600;
	}
	.tag {
		fill: var(--text-3);
		font-family: var(--font-sans);
		font-size: 11px;
	}
	.top .tag {
		fill: var(--active-text);
		font-weight: 600;
	}
	.frame {
		fill: var(--surface);
		stroke: var(--state-stroke);
		stroke-width: 1.25;
	}
	.top .frame {
		fill: var(--active-soft);
		stroke: var(--active);
		stroke-width: 2;
	}
	.popped .frame {
		stroke: var(--dead);
		stroke-dasharray: 5 4;
	}
	.popped .name {
		fill: var(--text-3);
		font-weight: 500;
	}
	.sep {
		stroke: var(--border-strong);
		stroke-width: 1;
	}
	.cell {
		fill: var(--text);
		font-size: 13px;
	}
	.cell.pending {
		fill: var(--text-2);
	}
	.fresh {
		fill: var(--accept-soft);
		stroke: var(--accept);
		stroke-width: 1.25;
	}
	.cell.fresh {
		fill: var(--accept);
		font-weight: 700;
	}
	.field {
		fill: var(--text-3);
		font-family: var(--font-sans);
		font-size: 11.5px;
	}
	.dot {
		fill: var(--edge);
	}
	.link {
		fill: none;
		stroke: var(--edge);
		stroke-width: 1.5;
	}
	.head {
		fill: var(--edge);
	}
</style>
