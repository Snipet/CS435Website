<!--
	Method 1 (slides 25–30): a list of hash tables, drawn as slide 26 draws
	it, from the back of the list (the current scope) on the left to the front
	(the global scope) on the right. The step's entries are marked; a table
	removed on scope exit is shown dashed.
-->
<script lang="ts">
	import { toneStyle, type Tone } from '$lib/components/ui';
	import type { ResolveStep } from '$lib/theory/scope/resolve';
	import { entryText, type Entry, type TableState } from '$lib/theory/scope/symtab';

	interface Props {
		step: ResolveStep;
		/** The tables before the step (to show what scope exit removes). */
		before: TableState | null;
	}

	let { step, before }: Props = $props();

	interface Shown {
		level: number;
		entries: Entry[];
		removed: boolean;
		added: boolean;
		probed: boolean;
	}

	const shown = $derived.by((): Shown[] => {
		const exit = step.kind === 'exit';
		const list = exit && before ? before.list : step.table.list;
		const probed: number[] =
			step.kind === 'use'
				? step.probes.map((p) => p.level)
				: step.kind === 'declare'
					? [step.decl.level, ...step.probes.map((p) => p.level)]
					: [];
		const tables = list.map((entries, level) => ({
			level,
			entries,
			removed: exit && level === list.length - 1,
			added: step.kind === 'enter' && level === list.length - 1,
			probed: probed.includes(level)
		}));
		return tables.reverse();
	});

	function toneOf(e: Entry): Tone | null {
		switch (step.kind) {
			case 'declare':
				if (step.outcome === 'added' && e.decl === step.decl.id) return 'accept';
				if (e.decl === step.inLast?.decl || e.decl === step.hidden?.decl) return 'reject';
				return null;
			case 'use':
				return e.decl === step.found?.decl ? 'active' : null;
			default:
				return null;
		}
	}
</script>

<div class="scroll" role="group" aria-label="Method 1: the list of hash tables, back first">
	{#if shown.length === 0}
		<p class="none">The list is empty.</p>
	{:else}
		<ol class="list">
			{#each shown as t, i (t.level)}
				<li
					class={['table', { removed: t.removed, added: t.added, probed: t.probed }]}
					aria-label="Table of level {t.level}{t.removed ? ', removed' : ''}{i === 0
						? ', the back of the list'
						: ''}{i === shown.length - 1 ? ', the front of the list' : ''}"
				>
					<span class="caption" aria-hidden="true"
						>level {t.level}{i === 0 ? ' · back' : ''}{i === shown.length - 1 && i > 0
							? ' · front'
							: ''}</span
					>
					<div class="box">
						{#if t.entries.length === 0}
							<span class="empty">empty</span>
						{:else}
							<ul>
								{#each t.entries as e (e.decl)}
									{@const tone = toneOf(e)}
									<li
										class={['entry', { marked: tone }]}
										style={tone ? toneStyle(tone) : undefined}
									>
										{entryText(e)}
									</li>
								{/each}
							</ul>
						{/if}
					</div>
				</li>
				{#if i < shown.length - 1}
					<li class="arrow" aria-hidden="true">→</li>
				{/if}
			{/each}
		</ol>
	{/if}
</div>

<style>
	.scroll {
		overflow-x: auto;
		padding-bottom: var(--space-1);
	}
	.none {
		margin: 0;
		color: var(--text-3);
		font-size: var(--text-sm);
	}
	.list {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: max-content;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.table {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.caption {
		color: var(--text-3);
		font-size: var(--text-xs);
	}
	.box {
		min-width: 5.5rem;
		padding: var(--space-2);
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--surface-2);
	}
	.table.added .box {
		border-color: var(--accent);
		box-shadow: 0 0 0 1px var(--accent);
	}
	.table.probed .box {
		border-color: var(--info);
	}
	.table.removed .box {
		border-style: dashed;
		background: transparent;
	}
	.table.removed .entry {
		color: var(--text-3);
		text-decoration: line-through;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.entry {
		padding: 1px 4px;
		border-radius: 3px;
		font-family: var(--font-mono);
		font-size: 0.8125rem;
		line-height: 1.6;
		white-space: nowrap;
	}
	.entry.marked {
		background: var(--tone-bg);
		box-shadow: inset 0 0 0 1px var(--tone-fg);
		font-weight: 600;
	}
	.empty {
		color: var(--text-3);
		font-size: var(--text-sm);
		font-style: italic;
	}
	.arrow {
		padding-top: 1.1rem;
		color: var(--text-2);
		font-size: 1.125rem;
	}
</style>
