<!--
	Phase 1, step by step: the program with the step's marks, the symbol table
	after the step as Method 1 (a list of hash tables) and as Method 2 (a hash
	table of lists) with the operations of the step on each and their running
	times, the uses linked and the declarations processed so far, and the
	errors phase 1 finds.
-->
<script lang="ts">
	import { Button, SegmentedControl, StepControls, type Stepper } from '$lib/components/ui';
	import type { Resolution } from '$lib/theory/scope/resolve';
	import type { TableState } from '$lib/theory/scope/symtab';
	import { printType } from '$lib/theory/scope/types';
	import ListOfTables from './ListOfTables.svelte';
	import ProgramView from './ProgramView.svelte';
	import type { ImplId } from './state';
	import TableOfLists from './TableOfLists.svelte';
	import {
		KIND_TEXT,
		bindingRows,
		declarationRows,
		hashOps,
		listOps,
		resolveMarks,
		stepErrors,
		stepTitle
	} from './view';

	interface Props {
		res: Resolution;
		source: string;
		stepper: Stepper;
		impl: ImplId;
		onimpl: (impl: ImplId) => void;
	}

	let { res, source, stepper, impl, onimpl }: Props = $props();

	const uid = $props.id();

	const IMPLS: { value: ImplId; label: string }[] = [
		{ value: 'both', label: 'Both' },
		{ value: 'list', label: 'Method 1' },
		{ value: 'hash', label: 'Method 2' }
	];

	const EMPTY: TableState = { level: -1, list: [], hash: [] };

	const at = $derived(Math.min(stepper.index, res.steps.length - 1));
	const step = $derived(res.steps[at]);
	const before = $derived(at > 0 ? res.steps[at - 1].table : EMPTY);
	const marks = $derived(step ? resolveMarks(step, res) : []);
	const m1 = $derived(step ? listOps(step, source, res) : null);
	const m2 = $derived(step ? hashOps(step, source, res) : null);
	const bindings = $derived(bindingRows(res, at, source));
	const declarations = $derived(declarationRows(res, at));
	const errors = $derived(stepErrors(res.steps));
	const lineOfSpan = (start: number) => source.slice(0, start).split('\n').length;
</script>

<div class="symbols">
	<div class="bar">
		<SegmentedControl
			options={IMPLS}
			value={impl}
			label="Symbol table shown"
			showLabel
			size="sm"
			onchange={onimpl}
		/>
		{#if step}
			<p class="level">Current level: <strong>{step.table.level}</strong></p>
		{/if}
	</div>

	<StepControls {stepper} noun="Step" ariaLabel="Steps of phase 1">
		{#snippet label(i: number)}
			{@const s = res.steps[i]}
			{#if s}
				<p class="title">{stepTitle(s, source, res)}</p>
				{#each s.diagnostics as d, k (k)}
					<p class={['problem', d.severity]}>{d.message}</p>
				{/each}
			{/if}
		{/snippet}
	</StepControls>

	{#if step}
		<div class="work">
			<div class="program-col">
				<ProgramView {source} {marks} ariaLabel="Program, with the step marked; scrolls" />
			</div>
			<div class="tables-col">
				{#if impl !== 'hash' && m1}
					<section class="method" aria-labelledby="{uid}-m1">
						<h3 id="{uid}-m1">Method 1: a list of hash tables</h3>
						<ListOfTables {step} {before} />
						<ol class="ops">
							{#each m1.lines as op, k (k)}<li>{op}</li>{/each}
						</ol>
						<p class="cost"><span class="cost-label">Time:</span> {m1.cost}</p>
					</section>
				{/if}
				{#if impl !== 'list' && m2}
					<section class="method" aria-labelledby="{uid}-m2">
						<h3 id="{uid}-m2">Method 2: a hash table of lists</h3>
						<TableOfLists {step} {before} />
						<ol class="ops">
							{#each m2.lines as op, k (k)}<li>{op}</li>{/each}
						</ol>
						<p class="cost"><span class="cost-label">Time:</span> {m2.cost}</p>
					</section>
				{/if}
			</div>
		</div>

		<div class="lists">
			<section aria-labelledby="{uid}-uses">
				<h3 id="{uid}-uses">Uses linked so far</h3>
				{#if bindings.length === 0}
					<p class="empty">No use is looked up yet.</p>
				{:else}
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<div
						class="table-box"
						role="region"
						aria-label="Uses linked so far, scrolls"
						tabindex="0"
					>
						<table>
							<thead>
								<tr>
									<th scope="col" class="num">Line</th>
									<th scope="col">Use</th>
									<th scope="col">Node</th>
									<th scope="col">Linked to</th>
									<th scope="col" class="num">Line</th>
								</tr>
							</thead>
							<tbody>
								{#each bindings as b (b.use.id)}
									<tr class={{ current: b.use.step === at, missing: !b.decl && !b.use.builtin }}>
										<td class="num">{b.line}</td>
										<td class="mono">{b.use.name}</td>
										<td>{b.use.nodeClass}</td>
										<td class="mono">{b.target}</td>
										<td class="num">{b.declLine ?? ''}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</section>

			<section aria-labelledby="{uid}-decls">
				<h3 id="{uid}-decls">Declarations so far</h3>
				{#if declarations.length === 0}
					<p class="empty">No declaration is processed yet.</p>
				{:else}
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<div
						class="table-box"
						role="region"
						aria-label="Declarations so far, scrolls"
						tabindex="0"
					>
						<table>
							<thead>
								<tr>
									<th scope="col" class="num">Line</th>
									<th scope="col">Name</th>
									<th scope="col">Node</th>
									<th scope="col">Kind</th>
									<th scope="col">Type</th>
									<th scope="col" class="num">Level</th>
								</tr>
							</thead>
							<tbody>
								{#each declarations as d (d.id)}
									<tr class={{ current: d.step === at, missing: !d.entered }}>
										<td class="num">{lineOfSpan(d.nameSpan.start)}</td>
										<td class="mono"
											>{d.name}{#if !d.entered}<span class="refused">(not entered)</span>{/if}</td
										>
										<td>{d.nodeClass}</td>
										<td>{KIND_TEXT[d.kind]}</td>
										<td class="mono">{printType(d.type)}</td>
										<td class="num">{d.level}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</section>
		</div>
	{/if}

	<section aria-labelledby="{uid}-errors">
		<h3 id="{uid}-errors">Errors of phase 1</h3>
		{#if errors.length === 0}
			<p class="empty">
				Phase 1 finds no error: every name is declared once in its scope and every use is declared.
			</p>
		{:else}
			<ul class="errors">
				{#each errors as e, k (k)}
					<li>
						<Button size="sm" variant="secondary" onclick={() => stepper.set(e.step)}
							>Step {e.step + 1}</Button
						>
						<span class={['problem', e.diagnostic.severity]}>{e.diagnostic.message}</span>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>

<style>
	.symbols {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-width: 0;
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-4);
	}
	.level {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
	}
	.level strong {
		color: var(--text);
		font-family: var(--font-mono);
	}
	.title {
		margin: 0;
		font-weight: 600;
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
	@media (min-width: 900px) {
		.work {
			grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
			align-items: start;
		}
	}
	/* The program stays in view beside the tables. */
	@media (min-width: 900px) {
		.program-col {
			position: sticky;
			top: calc(56px + var(--space-4));
		}
	}
	.program-col,
	.tables-col {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-width: 0;
	}
	.method {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		min-width: 0;
	}
	h3 {
		margin: 0;
		font-size: var(--text-lg);
	}
	.ops {
		margin: 0;
		padding-left: 1.4em;
		font-size: var(--text-sm);
		line-height: 1.55;
		overflow-wrap: anywhere;
	}
	.cost {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
	}
	.cost-label {
		color: var(--text);
		font-weight: 600;
	}
	.lists {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}
	@media (min-width: 1100px) {
		.lists {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			align-items: start;
		}
	}
	.lists section {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		min-width: 0;
	}
	.table-box {
		max-height: 20rem;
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
	tr.current td {
		background: var(--active-soft);
	}
	tr.missing td.mono {
		color: var(--reject);
	}
	.refused {
		margin-left: 0.4em;
		font-family: var(--font-sans);
		font-size: var(--text-xs);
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
