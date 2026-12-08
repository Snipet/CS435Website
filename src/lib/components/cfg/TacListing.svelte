<!--
	Three-address code as a numbered listing: labels at the margin, other
	instructions indented, with marks (current, changed, deleted) and a note
	column. Wide code scrolls inside its own box.
-->
<script lang="ts">
	import { printInstr } from '$lib/theory/tac/parse';
	import type { TacInstr } from '$lib/theory/tac/types';

	interface Props {
		instrs: readonly TacInstr[];
		/** Accessible name of the table. */
		caption: string;
		current?: readonly number[];
		changed?: readonly number[];
		struck?: readonly number[];
		/** Text in the note column, by instruction index. */
		notes?: Record<number, string>;
		/** Heading of the note column. */
		noteHeading?: string;
		/** Number lines from this value. */
		start?: number;
		/** Text of an instruction (default: as the decks write it). */
		text?: (i: TacInstr, index: number) => string;
	}

	let {
		instrs,
		caption,
		current = [],
		changed = [],
		struck = [],
		notes,
		noteHeading = 'Note',
		start = 1,
		text = (i) => printInstr(i)
	}: Props = $props();

	const hasNotes = $derived(!!notes && Object.keys(notes).length > 0);
</script>

<div class="listing-scroll">
	<table class="listing">
		<caption class="visually-hidden">{caption}</caption>
		<thead class="visually-hidden">
			<tr>
				<th scope="col">Line</th>
				<th scope="col">Instruction</th>
				{#if hasNotes}<th scope="col">{noteHeading}</th>{/if}
			</tr>
		</thead>
		<tbody>
			{#each instrs as instr, i (i)}
				<tr
					class:current={current.includes(i)}
					class:changed={changed.includes(i)}
					class:struck={struck.includes(i)}
				>
					<td class="num">{i + start}</td>
					<td class="code" class:label={instr.kind === 'label'}>
						{#if struck.includes(i)}<del>{text(instr, i)}</del>{:else}{text(instr, i)}{/if}
					</td>
					{#if hasNotes}<td class="note">{notes?.[i] ?? ''}</td>{/if}
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.listing-scroll {
		overflow-x: auto;
		max-width: 100%;
	}
	.listing {
		border-collapse: collapse;
		font-size: var(--text-sm);
		min-width: 100%;
	}
	td {
		padding: 1px var(--space-2);
		vertical-align: baseline;
		white-space: nowrap;
	}
	.num {
		color: var(--text-3);
		text-align: right;
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		user-select: none;
		width: 1%;
	}
	.code {
		font-family: var(--font-mono);
		padding-left: calc(var(--space-2) + 2ch);
	}
	.code.label {
		padding-left: var(--space-2);
		color: var(--text-2);
	}
	.note {
		color: var(--text-2);
		font-size: var(--text-xs);
		white-space: normal;
		min-width: 12rem;
	}
	tr.current td {
		background: var(--active-soft);
	}
	tr.current .num {
		color: var(--active-text);
		font-weight: 600;
	}
	tr.changed .code {
		color: var(--accept);
		font-weight: 600;
	}
	tr.struck .code {
		color: var(--text-3);
	}
	del {
		text-decoration-color: var(--reject);
		text-decoration-thickness: 2px;
	}
</style>
