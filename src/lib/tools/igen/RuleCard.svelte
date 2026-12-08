<!--
	The rule a call follows, as the slide writes it, with the line of the
	current step marked and the values of the rule's names (e1, t, t1,
	L_false, S) for that call.
-->
<script lang="ts">
	import { CitationTag } from '$lib/components/ui';
	import type { Binding, RuleCard } from '$lib/theory/igen';

	interface Props {
		card: RuleCard;
		/** The line of the rule marked, if any. */
		marked: number | null;
		bindings: readonly Binding[];
		/** The rule's title, e.g. "Binary operator". */
		title: string;
	}

	let { card, marked, bindings, title }: Props = $props();
</script>

<div class="rule">
	<div class="head">
		<span class="title">{title}</span>
		{#if card.slide !== null}
			<CitationTag cite={{ deck: '19', slide: card.slide }} />
		{:else}
			<span class="default">Not on the slides: the page’s default</span>
		{/if}
	</div>
	<div class="pseudo" role="group" aria-label="The rule, line by line">
		<ol>
			<li class="header"><code>{card.header}</code></li>
			{#each card.lines as line, i (i)}
				<li class={{ marked: i === marked }} aria-current={i === marked ? 'step' : undefined}>
					<code>{'    ' + line}</code>
				</li>
			{/each}
		</ol>
	</div>
	{#if bindings.length}
		<dl class="bindings">
			{#each bindings as b (b.name)}
				<div class="binding">
					<dt>{b.name}</dt>
					<dd>
						<code>{b.value}</code>{#if b.inPlace}<span class="in-place">in place</span>{/if}
					</dd>
				</div>
			{/each}
		</dl>
	{/if}
	{#if card.note}<p class="note">{card.note}</p>{/if}
</div>

<style>
	.rule {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
	}
	.title {
		font-weight: 600;
	}
	.default {
		color: var(--text-3);
		font-size: var(--text-xs);
	}
	.pseudo {
		overflow-x: auto;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface-2);
	}
	ol {
		min-width: max-content;
		margin: 0;
		padding: var(--space-2) 0;
		list-style: none;
	}
	li {
		padding: 0 var(--space-3);
		border-left: 3px solid transparent;
	}
	li.marked {
		border-left-color: var(--active);
		background: var(--active-soft);
	}
	code {
		padding: 0;
		border: 0;
		background: none;
		color: var(--text-2);
		font-family: var(--font-mono);
		font-size: 0.8125rem;
		font-variant-ligatures: none;
		line-height: 1.65;
		white-space: pre;
	}
	li.header code,
	li.marked code {
		color: var(--text);
		font-weight: 600;
	}
	.bindings {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-4);
		margin: 0;
		font-size: var(--text-sm);
	}
	.binding {
		display: flex;
		align-items: baseline;
		gap: 6px;
		min-width: 0;
	}
	dt {
		color: var(--text-3);
		font-family: var(--font-mono);
		font-size: 0.8125rem;
	}
	dt::after {
		content: ' =';
	}
	dd {
		display: flex;
		align-items: baseline;
		gap: 6px;
		margin: 0;
		min-width: 0;
	}
	dd code {
		color: var(--text);
		white-space: normal;
		overflow-wrap: anywhere;
	}
	.in-place {
		padding: 0 6px;
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		color: var(--text-2);
		font-size: 0.6875rem;
	}
	.note {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
		line-height: 1.5;
	}
</style>
