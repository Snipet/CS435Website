<!--
	The subexpression in focus: its code, part by part as the scheme of
	Run-time Environments, slide 50 lists it, and the machine before and after
	that code with the invariants of slide 50 checked on the run (the stack
	machine: its value on top of the stack, over the stack as it was).
-->
<script lang="ts">
	import { Button, CitationTag, Icon } from '$lib/components/ui';
	import { printExpr, stateAt, type Compiled, type MachineRun } from '$lib/theory/stack-machine';
	import {
		PART_NAME,
		formatValue,
		rowsText,
		rspText,
		schemeLines,
		stackCell,
		type SchemeLine
	} from './view';

	interface Props {
		run: MachineRun;
		compiled: Compiled;
		/** The subexpression shown (node id). */
		focus: number;
		/** Instructions executed in the table. */
		executed: number;
		/** Shows the table after so many instructions. */
		onjump: (executed: number) => void;
		/** Selects a subexpression. */
		onselect: (node: number) => void;
	}

	let { run, compiled, focus, executed, onjump, onselect }: Props = $props();

	const machine = $derived(run.code.machine);
	const node = $derived(compiled.nodes[focus] ?? compiled.expr);
	const check = $derived(run.checks[node.id]);
	const lines = $derived(schemeLines(run, compiled, node.id));
	const before = $derived(stateAt(run.trace, check.start));
	const after = $derived(check.after);
	const register = $derived(machine === 'x86' ? '%rax' : 'Acc');

	const tag = (l: SchemeLine) => (l.kind === 'own' ? '' : PART_NAME[l.kind]);
	const where = (n: number) => (n === 0 ? 'start' : `row ${n}`);
	const value = (v: bigint | null | undefined) =>
		v === null || v === undefined ? 'no value' : formatValue(v);
</script>

<div class="sub" role="group" aria-label="Subexpression">
	<p class="head">
		<code class="expr">{printExpr(node)}</code>
		{#if node.kind === 'binary'}<span class="eq">= {formatValue(check.value)}</span>{/if}
		<span class="rows">{rowsText(check.start, check.end)}</span>
	</p>

	<ol class="scheme">
		{#each lines as l (l.start)}
			<li class={l.kind}>
				<span class="mark" aria-hidden="true"></span>
				<span class="body">
					{#if l.kind === 'own'}
						<code class="instr">{l.label}</code>
					{:else}
						<button type="button" class="operand" onclick={() => onselect(l.node)}
							><span class="name">{tag(l)}</span> =
							<code>{printExpr(compiled.nodes[l.node])}</code></button
						>
					{/if}
					<span class="what">{l.text}</span>
				</span>
				<span class="at">{rowsText(l.start, l.end)}</span>
			</li>
		{/each}
	</ol>

	<table class="states">
		<caption class="visually-hidden">The machine before and after the code</caption>
		<thead>
			<tr>
				<td></td>
				<th scope="col">Before <span class="when">({where(check.start)})</span></th>
				<th scope="col">After <span class="when">({where(check.end)})</span></th>
			</tr>
		</thead>
		<tbody>
			{#if machine !== 'stack'}
				<tr>
					<th scope="row">{register}</th>
					<td>{value(before.acc)}</td>
					<td>{value(after?.acc)}</td>
				</tr>
			{/if}
			{#if machine === 'x86'}
				<tr>
					<th scope="row">%rsp</th>
					<td>{rspText(before.stack.length)}</td>
					<td>{after ? rspText(after.stack.length) : ''}</td>
				</tr>
			{/if}
			<tr>
				<th scope="row">Stack</th>
				<td>{stackCell(before.stack)}</td>
				<td>{after ? stackCell(after.stack) : ''}</td>
			</tr>
		</tbody>
	</table>

	<ul class="checks">
		{#if machine === 'stack'}
			<li class={{ fails: !check.result }}>
				<Icon
					name={check.result ? 'check' : 'x'}
					size={16}
					label={check.result ? 'Holds' : 'Fails'}
				/>
				<span>Its value, {formatValue(check.value)}, is on top of the stack</span>
			</li>
			<li class={{ fails: !check.preserved }}>
				<Icon
					name={check.preserved ? 'check' : 'x'}
					size={16}
					label={check.preserved ? 'Holds' : 'Fails'}
				/>
				<span>Under it, the stack is as before</span>
			</li>
		{:else}
			<li class={{ fails: !check.result }}>
				<Icon
					name={check.result ? 'check' : 'x'}
					size={16}
					label={check.result ? 'Holds' : 'Fails'}
				/>
				<span
					>Result of an expression is in {machine === 'x86' ? '%rax' : 'accumulator'}: {formatValue(
						check.value
					)}</span
				>
			</li>
			<li class={{ fails: !check.preserved }}>
				<Icon
					name={check.preserved ? 'check' : 'x'}
					size={16}
					label={check.preserved ? 'Holds' : 'Fails'}
				/>
				<span>Expression evaluation preserves stack</span>
			</li>
		{/if}
	</ul>
	{#if machine !== 'stack'}
		<p class="cite">Invariants: <CitationTag cite={{ deck: '18', slide: 50 }} /></p>
	{/if}

	<div class="jump">
		<Button
			size="sm"
			variant="secondary"
			disabled={executed === check.start}
			onclick={() => onjump(check.start)}>Show before</Button
		>
		<Button
			size="sm"
			variant="secondary"
			disabled={executed === check.end}
			onclick={() => onjump(check.end)}>Show after</Button
		>
	</div>
</div>

<style>
	.sub {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-1) var(--space-3);
		margin: 0;
	}
	.expr {
		padding: 0;
		border: 0;
		background: none;
		font-size: 1rem;
		font-weight: 700;
		overflow-wrap: anywhere;
	}
	.eq {
		font-family: var(--font-mono);
		overflow-wrap: anywhere;
	}
	.rows,
	.at,
	.when {
		color: var(--text-3);
		font-size: var(--text-xs);
		white-space: nowrap;
	}
	.scheme {
		display: flex;
		flex-direction: column;
		gap: 2px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.scheme li {
		display: grid;
		grid-template-columns: 4px minmax(0, 1fr) auto;
		align-items: baseline;
		gap: var(--space-2);
		padding: 3px 0;
	}
	.mark {
		align-self: stretch;
		border-radius: 2px;
		background: var(--active);
	}
	li.e1 .mark {
		background: var(--tok-0);
	}
	li.e2 .mark {
		background: var(--tok-1);
	}
	.body {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 2px var(--space-2);
		min-width: 0;
	}
	.instr {
		padding: 0;
		border: 0;
		background: none;
		color: var(--tok-3);
		overflow-wrap: anywhere;
	}
	.operand {
		padding: 0 var(--space-1);
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--text);
		font: inherit;
		text-align: left;
		cursor: pointer;
		overflow-wrap: anywhere;
	}
	.operand:hover {
		background: var(--surface-2);
	}
	.operand:focus-visible {
		outline: 2px solid var(--focus);
	}
	.operand code {
		padding: 0;
		border: 0;
		background: none;
	}
	.name {
		font-weight: 700;
	}
	li.e1 .name {
		color: var(--tok-0);
	}
	li.e2 .name {
		color: var(--tok-1);
	}
	.what {
		color: var(--text-2);
		font-size: var(--text-sm);
	}
	.states {
		border-collapse: collapse;
		font-size: var(--text-sm);
	}
	.states th,
	.states td {
		padding: 3px var(--space-3) 3px 0;
		text-align: left;
		vertical-align: baseline;
	}
	.states thead th {
		color: var(--text-3);
		font-size: var(--text-xs);
		font-weight: 600;
	}
	.states tbody th {
		color: var(--text-2);
		font-family: var(--font-mono);
		font-weight: 600;
	}
	.states tbody td {
		font-family: var(--font-mono);
		overflow-wrap: anywhere;
	}
	.checks {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--text-sm);
	}
	.checks li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.checks li :global(.icon) {
		flex: none;
		color: var(--accept);
	}
	.checks li.fails :global(.icon) {
		color: var(--reject);
	}
	.cite {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		color: var(--text-3);
		font-size: var(--text-xs);
	}
	.jump {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
