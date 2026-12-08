<!--
	Phase 2, step by step: each expression typed from the leaves up and each
	statement checked (slides 38–41), with the rule applied, the program with
	the step marked, the steps so far, and the errors phase 2 finds.
-->
<script lang="ts">
	import { Button, StepControls, type Stepper } from '$lib/components/ui';
	import type { TypeCheck } from '$lib/theory/scope/typecheck';
	import { printType } from '$lib/theory/scope/types';
	import ProgramView from './ProgramView.svelte';
	import { stepErrors, typeMarks } from './view';

	interface Props {
		types: TypeCheck;
		source: string;
		stepper: Stepper;
	}

	let { types, source, stepper }: Props = $props();

	const uid = $props.id();

	/** Rows of the trace listed before the current one. */
	const BACK = 99;

	const at = $derived(Math.min(stepper.index, types.steps.length - 1));
	const step = $derived(types.steps[at]);
	const marks = $derived(step ? typeMarks(step) : []);
	const from = $derived(Math.max(0, at - BACK));
	const rows = $derived(types.steps.slice(from, at + 1).map((s, k) => ({ s, i: from + k })));
	const errors = $derived(stepErrors(types.steps));

	function text(span: { start: number; end: number }): string {
		const t = source.slice(span.start, span.end).replace(/\s+/g, ' ');
		return t.length > 40 ? `${t.slice(0, 39)}…` : t;
	}

	let box: HTMLDivElement | undefined = $state();
	// The current row (the last listed) stays in view inside the box.
	$effect(() => {
		void at;
		if (box) box.scrollTop = box.scrollHeight;
	});
</script>

<div class="types">
	{#if types.steps.length === 0}
		<p class="empty">The program has no expression or statement to check.</p>
	{:else}
		<StepControls {stepper} noun="Step" ariaLabel="Steps of phase 2">
			{#snippet label(i: number)}
				{@const s = types.steps[i]}
				{#if s}
					<p class="title">
						<span class="node">{s.nodeClass}</span>
						<code>{text(s.span)}</code>{#if s.type}<span class="arrow">:</span>
							<code class="type">{printType(s.type)}</code>{/if}
					</p>
					<p class="rule">{s.rule}</p>
					{#each s.diagnostics as d, k (k)}
						<p class={['problem', d.severity]}>{d.message}</p>
					{/each}
				{/if}
			{/snippet}
		</StepControls>

		<div class="work">
			<ProgramView {source} {marks} ariaLabel="Program, with the step marked; scrolls" />
			<section class="trace" aria-labelledby="{uid}-trace">
				<h3 id="{uid}-trace">Steps so far</h3>
				{#if from > 0}
					<p class="empty">The {BACK + 1} steps up to this one are listed.</p>
				{/if}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div
					class="table-box"
					bind:this={box}
					role="region"
					aria-label="Steps of phase 2 so far, scrolls"
					tabindex="0"
				>
					<table>
						<thead>
							<tr>
								<th scope="col" class="num">Step</th>
								<th scope="col">In</th>
								<th scope="col">Node</th>
								<th scope="col">Text</th>
								<th scope="col">Type</th>
								<th scope="col">Rule</th>
							</tr>
						</thead>
						<tbody>
							{#each rows as r (r.i)}
								{@const bad = r.s.diagnostics.some((d) => d.severity === 'error')}
								<tr class={{ current: r.i === at, bad }}>
									<td class="num">{r.i + 1}</td>
									<td>{r.s.fn ?? ''}</td>
									<td>{r.s.nodeClass}</td>
									<td class="mono">{text(r.s.span)}</td>
									<td class="mono">{r.s.type ? printType(r.s.type) : ''}</td>
									<td class="rule-cell">{bad ? 'error: ' : ''}{r.s.rule}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>
		</div>
	{/if}

	<section aria-labelledby="{uid}-errors">
		<h3 id="{uid}-errors">Errors of phase 2</h3>
		{#if errors.length === 0}
			<p class="empty">Phase 2 finds no type error.</p>
		{:else}
			<ul class="errors">
				{#each errors as e, k (k)}
					<li>
						<Button size="sm" variant="secondary" onclick={() => stepper.set(e.step)}
							>Step {e.step + 1}</Button
						>
						<span class={['problem', e.diagnostic.severity]}
							>{e.diagnostic.severity === 'warning' ? 'Warning: ' : ''}{e.diagnostic.message}</span
						>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>

<style>
	.types {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-width: 0;
	}
	.title {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-1) var(--space-2);
		margin: 0;
		font-weight: 600;
	}
	.title code {
		overflow-wrap: anywhere;
	}
	.node {
		color: var(--text-2);
		font-size: var(--text-sm);
		font-weight: 500;
	}
	.arrow {
		color: var(--text-2);
	}
	.rule {
		margin: 0;
		font-size: var(--text-sm);
		line-height: 1.5;
		overflow-wrap: anywhere;
	}
	.problem {
		margin: 0;
		font-size: var(--text-sm);
		line-height: 1.5;
	}
	.problem.error {
		color: var(--reject);
	}
	.problem.warning,
	.problem.info {
		color: var(--text-2);
	}
	.work {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}
	@media (min-width: 1000px) {
		.work {
			grid-template-columns: minmax(0, 4fr) minmax(0, 7fr);
			align-items: start;
		}
	}
	.trace {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		min-width: 0;
	}
	h3 {
		margin: 0;
		font-size: var(--text-lg);
	}
	.table-box {
		max-height: 22rem;
		overflow: auto;
		overscroll-behavior: contain;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
	}
	table {
		width: 100%;
		font-size: var(--text-sm);
	}
	th {
		position: sticky;
		top: 0;
		padding: var(--space-1) var(--space-3);
		background: var(--surface-2);
		color: var(--text-2);
		font-size: var(--text-xs);
		font-weight: 600;
		text-align: left;
		white-space: nowrap;
	}
	td {
		padding: 2px var(--space-3);
		border-top: 1px solid var(--border);
		white-space: nowrap;
		vertical-align: top;
	}
	td.mono {
		font-family: var(--font-mono);
		font-size: 0.8125rem;
	}
	th.num {
		text-align: right;
	}
	td.num {
		color: var(--text-2);
		font-variant-numeric: tabular-nums;
		text-align: right;
	}
	td.rule-cell {
		min-width: 16rem;
		white-space: normal;
	}
	tr.current td {
		background: var(--active-soft);
	}
	tr.bad td.rule-cell {
		color: var(--reject);
	}
	.empty {
		margin: 0;
		color: var(--text-3);
		font-size: var(--text-sm);
	}
	.errors {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		margin: var(--space-2) 0 0;
		padding: 0;
		list-style: none;
	}
	.errors li {
		display: flex;
		align-items: baseline;
		gap: var(--space-3);
	}
	.errors li :global(button) {
		flex: none;
	}
</style>
