<!--
	Static against dynamic scoping (slides 10–17). The program runs from main;
	at each event the stack of active functions with their declarations, the
	output so far and, for a use, the declaration it binds to under dynamic
	scoping. The table sets each use of a variable under static scoping (from
	phase 1) beside the declarations it bound to in the run.
-->
<script lang="ts">
	import { Badge, Callout, StepControls, type Stepper } from '$lib/components/ui';
	import { MAX_DEPTH, MAX_LOOP, bindingText, type DynamicRun } from '$lib/theory/scope/dynamic';
	import type { Declaration, Resolution } from '$lib/theory/scope/resolve';
	import { printType } from '$lib/theory/scope/types';
	import ProgramView from './ProgramView.svelte';
	import { eventText, runMarks, scopingRows, type ScopingRow } from './view';

	interface Props {
		run: DynamicRun;
		res: Resolution;
		source: string;
		stepper: Stepper;
	}

	let { run, res, source, stepper }: Props = $props();

	const uid = $props.id();

	const at = $derived(Math.min(stepper.index, run.events.length - 1));
	const event = $derived(run.events[at]);
	const marks = $derived(event ? runMarks(event, res) : []);
	const stack = $derived(event ? [...event.stack].reverse() : []);
	const output = $derived(event ? run.output.slice(0, event.outputLength) : '');
	const rows = $derived(scopingRows(res, run, source));
	const differ = $derived(rows.filter((r) => r.differs).length);
	const lineOf = (start: number) => source.slice(0, start).split('\n').length;
	const declText = (d: Declaration) =>
		d.fn
			? `${printType(d.type)} ${d.name} in ${d.fn} (line ${lineOf(d.nameSpan.start)})`
			: `global ${printType(d.type)} ${d.name} (line ${lineOf(d.nameSpan.start)})`;
	const dynamicText = (b: ScopingRow['dynamic'][number], name: string) => {
		const at = b.decl ? ` (line ${lineOf(b.decl.nameSpan.start)})` : '';
		const n = b.decl?.name ?? name;
		return b.fn ? `${b.type} ${n} in ${b.fn}${at}` : `global ${b.type} ${n}${at}`;
	};
</script>

<div class="scoping">
	<p class="intro">
		Static scoping links each use to the declaration in the most closely enclosing scope: phase 1
		does it from the program text. Dynamic scoping binds a use of a variable that has no declaration
		in its own function to the declaration in the most recently called function that is still
		active, so the binding depends on the calls. The run starts at main and follows the values: an
		if or a while whose condition has no known value (such as <code>...</code>) is skipped, a loop
		stops after {MAX_LOOP} turns, and calls nest at most {MAX_DEPTH} deep.
	</p>

	{#if !run.ran}
		<Callout tone="info">
			{#each run.notes as note, k (k)}<p>{note}</p>{/each}
		</Callout>
	{:else}
		<StepControls {stepper} noun="Event" ariaLabel="Events of the run">
			{#snippet label(i: number)}
				{@const e = run.events[i]}
				{#if e}<p class="title">{eventText(e, source, res)}</p>{/if}
			{/snippet}
		</StepControls>

		<div class="work">
			<ProgramView {source} {marks} ariaLabel="Program, with the event marked; scrolls" />
			<div class="side">
				<section aria-labelledby="{uid}-stack">
					<h3 id="{uid}-stack">Active functions, most recent first</h3>
					<ol class="stack">
						{#each stack as a, k (k)}
							<li class={{ top: k === 0 }}>
								<p class="fn">{a.fn ?? 'Global declarations'}</p>
								{#if a.bindings.length === 0}
									<p class="none">No declaration yet.</p>
								{:else}
									<ul class="bindings">
										{#each a.bindings as b (b.decl)}
											<li
												class={{
													bound: event?.kind === 'use' && event.bound?.decl === b.decl
												}}
											>
												{bindingText(b)}
											</li>
										{/each}
									</ul>
								{/if}
							</li>
						{/each}
					</ol>
				</section>
				<section aria-labelledby="{uid}-out">
					<h3 id="{uid}-out">Output</h3>
					<pre class="output" aria-live="off">{output || ' '}</pre>
				</section>
			</div>
		</div>

		{#if run.notes.length}
			<Callout tone="info">
				{#each run.notes as note, k (k)}<p>{note}</p>{/each}
			</Callout>
		{/if}
	{/if}

	<section aria-labelledby="{uid}-compare">
		<h3 id="{uid}-compare">Each use of a variable, static and dynamic</h3>
		{#if rows.length === 0}
			<p class="none">The program uses no variable.</p>
		{:else}
			<p class="summary">
				{#if !run.ran}
					The run needs a function main; static scoping only.
				{:else if differ === 0}
					Every use that runs binds to the same declaration under both.
				{:else}
					{differ}
					{differ === 1 ? 'use binds' : 'uses bind'} differently under dynamic scoping.
				{/if}
			</p>
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div class="table-box" role="region" aria-label="Uses of variables, scrolls" tabindex="0">
				<table>
					<thead>
						<tr>
							<th scope="col" class="num">Line</th>
							<th scope="col">Use</th>
							<th scope="col">In</th>
							<th scope="col">Static scoping</th>
							<th scope="col">Dynamic scoping</th>
						</tr>
					</thead>
					<tbody>
						{#each rows as r (r.use)}
							<tr
								class={{
									current: event?.kind === 'use' && event.use === r.use,
									differs: r.differs
								}}
							>
								<td class="num">{r.line}</td>
								<td class="mono">{r.name}</td>
								<td>{r.fn ?? ''}</td>
								<td class="mono">{r.static ? declText(r.static.decl) : 'undeclared'}</td>
								<td class="mono"
									><div class="dyn">
										{#if !r.reached}
											<span class="none">not run</span>
										{:else}
											{#each r.dynamic as b, k (k)}
												<span class="b"
													>{dynamicText(b, r.name)}{#if b.values.length}<span class="values"
															>{` = ${b.values.join(', ')}`}</span
														>{/if}{#if b.count > 1}<span class="times">{` ×${b.count}`}</span
														>{/if}</span
												>
											{/each}
											{#if r.unbound}
												<span class="b missing"
													>no active declaration{r.unbound > 1 ? ` ×${r.unbound}` : ''}</span
												>
											{/if}
										{/if}
										{#if r.differs}<Badge tone="accent" variant="soft">differs</Badge>{/if}
									</div></td
								>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>
</div>

<style>
	.scoping {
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
		max-width: 80ch;
	}
	.title {
		margin: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.work {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}
	@media (min-width: 900px) {
		.work {
			grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
			align-items: start;
		}
	}
	.side {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-width: 0;
	}
	section {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		min-width: 0;
	}
	h3 {
		margin: 0;
		font-size: var(--text-lg);
	}
	.stack {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.stack > li {
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--surface-2);
	}
	.stack > li.top {
		border-color: var(--active);
		box-shadow: inset 3px 0 0 var(--active);
	}
	.fn {
		margin: 0;
		font-weight: 600;
		font-size: var(--text-sm);
	}
	.bindings {
		margin: 0;
		padding: 0;
		list-style: none;
		font-family: var(--font-mono);
		font-size: 0.8125rem;
		line-height: 1.6;
	}
	.bindings li {
		padding: 0 4px;
		border-radius: 3px;
		overflow-wrap: anywhere;
	}
	.bindings li.bound {
		background: var(--accept-soft);
		box-shadow: inset 0 0 0 1px var(--accept);
		font-weight: 600;
	}
	.output {
		min-height: 2.5rem;
		max-height: 12rem;
		margin: 0;
		padding: var(--space-2) var(--space-3);
		overflow: auto;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--surface);
		font-size: 0.8125rem;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.none,
	.summary {
		margin: 0;
		color: var(--text-3);
		font-size: var(--text-sm);
	}
	.summary {
		color: var(--text-2);
	}
	.table-box {
		max-height: 24rem;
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
		z-index: 1;
		padding: var(--space-1) var(--space-3);
		background: var(--surface-2);
		color: var(--text-2);
		font-size: var(--text-xs);
		font-weight: 600;
		text-align: left;
		white-space: nowrap;
	}
	td {
		padding: 3px var(--space-3);
		border-top: 1px solid var(--border);
		vertical-align: top;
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
	.dyn {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 2px;
	}
	.values,
	.times {
		color: var(--text-2);
	}
	.b.missing {
		color: var(--reject);
	}
	tr.current td {
		background: var(--active-soft);
	}
</style>
