<!--
	The stack machine and the stack machine with an accumulator on the
	expression: instructions, memory operations, pushes and pops, and the most
	values on the stack, beside what Run-time Environments, slides 45–49 state
	for each.
-->
<script lang="ts">
	import { CitationTag } from '$lib/components/ui';
	import type { Citation } from '$lib/lectures';
	import { INIT, printExpr, type Compiled } from '$lib/theory/stack-machine';
	import { comparisonRows } from './view';

	interface Props {
		compiled: Compiled;
	}

	let { compiled }: Props = $props();

	const rows = $derived(comparisonRows(compiled));
	const x86 = $derived(compiled.runs.x86.trace.totals);

	const at = (slide: number): Citation => ({ deck: '18', slide });

	const STACK_POINTS = [
		{
			text: 'Each operation takes operands from same place and puts results in same place: a uniform compilation scheme, and therefore a simpler compiler.',
			cite: at(45)
		},
		{
			text: 'Location of operands is implicit: no need to specify operands explicitly, no need to specify location of result.',
			cite: at(46)
		},
		{
			text: 'Instruction “add” as opposed to “add r1, r2”: smaller encoding of instructions, more compact programs.',
			cite: at(47)
		}
	];

	const ACC_POINTS = [
		{
			text: 'Add instruction does three memory operations: two reads and one write to the stack. Top of stack is frequently accessed.',
			cite: at(48)
		},
		{
			text: 'Keep top of stack in a register (called accumulator): register accesses are faster.',
			cite: at(48)
		},
		{
			text: 'The “add” instruction is now acc ← acc + top_of_stack (tos): only one memory operation!',
			cite: at(49)
		}
	];
</script>

<div class="compare">
	<div class="measure">
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="table-box" role="region" aria-label="Measures, scrolls" tabindex="0">
			<table>
				<caption>On <code>{printExpr(compiled.expr)}</code></caption>
				<thead>
					<tr>
						<td></td>
						<th scope="col">Stack machine</th>
						<th scope="col">Accumulator</th>
					</tr>
				</thead>
				<tbody>
					{#each rows as row (row.label)}
						<tr>
							<th scope="row">{row.label}</th>
							<td>{row.stack}</td>
							<td>{row.accumulator}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<p class="note">
			Memory operations are reads and writes of stack cells. Stack machine: <code>push i</code>
			writes one; <code>add</code>, <code>sub</code> and <code>mul</code> read two and write one.
			Accumulator: <code>push acc</code> writes one; <code>acc ← acc + tos</code> (and its
			<code>-</code>
			and <code>*</code> forms) reads one; <code>acc ← i</code> uses none; <code>pop</code> moves
			the top of the stack and is counted as neither. Values above <code>{INIT}</code> are those the
			code pushed. The x86-64 code has {x86.instructions} instructions, with the accumulator code’s {x86.reads +
				x86.writes} memory operations.
		</p>
	</div>

	<div class="points">
		<div class="side">
			<h3>Stack machine</h3>
			<ul>
				{#each STACK_POINTS as p (p.text)}
					<li>
						<span>{p.text}</span>
						<CitationTag cite={p.cite} />
					</li>
				{/each}
			</ul>
		</div>
		<div class="side">
			<h3>Accumulator</h3>
			<ul>
				{#each ACC_POINTS as p (p.text)}
					<li>
						<span>{p.text}</span>
						<CitationTag cite={p.cite} />
					</li>
				{/each}
			</ul>
		</div>
	</div>
</div>

<style>
	.compare {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
	}
	@media (min-width: 1000px) {
		.compare {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
		}
	}
	.measure {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
	}
	.table-box {
		overflow-x: auto;
	}
	.table-box:focus-visible {
		outline: 2px solid var(--focus);
		outline-offset: 2px;
	}
	table {
		border-collapse: collapse;
		font-size: var(--text-sm);
	}
	caption {
		padding-bottom: var(--space-2);
		color: var(--text-2);
		font-size: var(--text-sm);
		text-align: left;
	}
	caption code {
		padding: 0;
		border: 0;
		background: none;
		color: var(--text);
		font-weight: 600;
	}
	th,
	td {
		padding: var(--space-2) var(--space-4) var(--space-2) 0;
		border-bottom: 1px solid var(--surface-3);
		text-align: left;
		vertical-align: baseline;
	}
	thead th {
		color: var(--text-3);
		font-size: var(--text-xs);
		font-weight: 600;
	}
	tbody th {
		color: var(--text-2);
		font-weight: 500;
	}
	tbody td {
		font-family: var(--font-mono);
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.note {
		margin: 0;
		color: var(--text-3);
		font-size: var(--text-xs);
		line-height: 1.6;
	}
	.points {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
		min-width: 0;
	}
	@media (min-width: 640px) {
		.points {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
	}
	h3 {
		margin: 0 0 var(--space-2);
		font-size: var(--text-sm);
		font-weight: 600;
	}
	ul {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-1);
		color: var(--text-2);
		font-size: var(--text-sm);
		line-height: 1.5;
	}
</style>
