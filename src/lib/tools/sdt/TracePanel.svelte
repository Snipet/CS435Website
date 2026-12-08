<!--
	The translation step by step: the controls, the trace (the stack with the
	value of each symbol, the input left, the action and $$), and the current
	step in full.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import { Button, StepControls, type Stepper } from '$lib/components/ui';
	import { formatValue, type BisonSpec, type ScanRule, type Translation } from '$lib/theory/bison';
	import Cells from './Cells.svelte';
	import StepDetail from './StepDetail.svelte';
	import { actionText, cellSymbol, cellValue, inputCells, stepText } from './view';

	interface Props {
		spec: BisonSpec;
		translation: Translation;
		stepper: Stepper;
		scanRules: readonly ScanRule[];
	}

	let { spec, translation, stepper, scanRules }: Props = $props();

	/** Rows drawn at a time; earlier ones come back with "Show more". */
	const ROW_LIMIT = 200;
	let limit = $state(ROW_LIMIT);

	const steps = $derived(translation.steps);
	const index = $derived(stepper.index);
	const first = $derived(Math.max(0, index + 1 - limit));
	const shown = $derived(steps.slice(first, index + 1));
	const current = $derived(steps[index]);

	// The box follows the current row, the last one shown.
	let box: HTMLDivElement | undefined = $state();
	$effect(() => {
		void index;
		void limit;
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

<div class="trace-tab">
	<StepControls {stepper} ariaLabel="Steps of the translation">
		{#snippet label(i: number)}
			{@const step = steps[i]}
			{#if step}
				<p class="why">{stepText(spec, translation, step)}</p>
			{/if}
		{/snippet}
	</StepControls>

	<div class="workspace">
		{#if current}
			<div class="detail-box">
				<h3 class="detail-title">Step {index + 1}</h3>
				<StepDetail {spec} {translation} step={current} {scanRules} />
			</div>
		{/if}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div
			class="trace-box"
			bind:this={box}
			role="region"
			aria-label="Trace of the translation, scrolls"
			tabindex="0"
		>
			{#if first > 0}
				<div class="earlier">
					<span>{first} earlier {first === 1 ? 'step' : 'steps'} not shown.</span>
					<Button size="sm" variant="ghost" onclick={() => (limit += ROW_LIMIT)}
						>Show {Math.min(first, ROW_LIMIT)} more</Button
					>
				</div>
			{/if}
			<table class="trace">
				<caption class="visually-hidden"
					>Steps 1 to {index + 1} of {steps.length}: the stack and its values, the input left, the
					action and $$</caption
				>
				<thead>
					<tr>
						<th scope="col" class="num">#</th>
						<th scope="col">Stack</th>
						<th scope="col">Input</th>
						<th scope="col">Action</th>
						<th scope="col">$$</th>
					</tr>
				</thead>
				<tbody>
					{#each shown as step, k (first + k)}
						{@const at = first + k}
						<tr class={{ current: at === index }} aria-current={at === index ? 'step' : undefined}>
							<td class="num">{at + 1}</td>
							<td class="stack">
								<Cells
									label="Stack"
									cells={step.stack.map((c) => ({
										symbol: cellSymbol(c),
										value: cellValue(c.value)
									}))}
								/>
							</td>
							<td class="input">
								<Cells label="Input" cells={inputCells(translation, step)} />
							</td>
							<td class={['action', step.kind]}>{actionText(step)}</td>
							<td class="result">
								{step.result && step.result.kind !== 'unset' ? formatValue(step.result) : ''}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>
</div>

<style>
	.trace-tab {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-width: 0;
	}
	.why {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
		line-height: 1.5;
	}
	.workspace {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
		align-items: start;
		min-width: 0;
	}
	.trace-box {
		max-height: min(34rem, 70vh);
		overflow: auto;
		overscroll-behavior: contain;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		scrollbar-width: thin;
	}
	.trace-box:focus-visible {
		outline: 2px solid var(--focus);
		outline-offset: 2px;
	}
	.earlier {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		padding: var(--space-2) var(--space-3);
		border-bottom: 1px solid var(--border);
		color: var(--text-3);
		font-size: var(--text-xs);
	}
	.trace {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.9375rem;
	}
	@media (max-width: 600px) {
		.trace {
			font-size: 0.8125rem;
		}
	}
	th {
		position: sticky;
		top: 0;
		z-index: 1;
		padding: var(--space-2) var(--space-3);
		border-bottom: 1px solid var(--border);
		background: var(--surface-2);
		color: var(--text-3);
		font-size: var(--text-xs);
		font-weight: 600;
		text-align: left;
		white-space: nowrap;
	}
	td {
		padding: 3px var(--space-3);
		vertical-align: top;
		white-space: nowrap;
	}
	tr + tr td {
		border-top: 1px solid var(--surface-3);
	}
	tr.current td {
		background: var(--active-soft);
	}
	tr.current td.num {
		box-shadow: inset 3px 0 0 var(--active);
	}
	.num {
		color: var(--text-3);
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;
		text-align: right;
	}
	.input {
		color: var(--text-2);
	}
	.action {
		color: var(--tok-3);
		font-family: var(--font-mono);
		font-variant-ligatures: none;
	}
	.action.error,
	.action.limit {
		color: var(--reject);
	}
	.action.accept {
		color: var(--accept);
	}
	.result {
		color: var(--tok-1);
		font-family: var(--font-mono);
		font-variant-ligatures: none;
	}
	.detail-box {
		min-width: 0;
	}
	.detail-title {
		margin: 0 0 var(--space-3);
		font-size: var(--text-base);
		font-weight: 600;
	}
</style>
