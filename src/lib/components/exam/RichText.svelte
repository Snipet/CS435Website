<script lang="ts">
	import type { Snippet } from 'svelte';
	import { paragraphs, segments } from './format';

	interface Props {
		/** Text with the marks of `format.ts`. */
		text: string;
		/** Paragraphs as blocks; otherwise the text runs inline. */
		block?: boolean;
		/** What stands at a blank; without it a blank is a rule. */
		blank?: Snippet<[number]>;
	}

	let { text, block = false, blank }: Props = $props();
</script>

{#snippet run(part: string)}
	{#each segments(part) as s, i (i)}
		{#if s.type === 'code'}<code>{s.text}</code>{:else if s.type === 'strong'}<strong
				>{s.text}</strong
			>{:else if s.type === 'blank'}{#if blank}{@render blank(s.index)}{:else}<span
					class="gap"
					aria-label="blank">____</span
				>{/if}{:else}{s.text}{/if}
	{/each}
{/snippet}

{#if block}
	{#each paragraphs(text) as part, i (i)}
		<p class="para">{@render run(part)}</p>
	{/each}
{:else}
	<span class="run">{@render run(text)}</span>
{/if}

<style>
	.para {
		margin: 0;
		white-space: pre-line;
		overflow-wrap: anywhere;
	}
	.para + .para {
		margin-top: var(--space-3);
	}
	.run {
		overflow-wrap: anywhere;
	}
	code {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	strong {
		font-weight: 700;
	}
	.gap {
		color: var(--text-3);
		letter-spacing: 0.02em;
	}
</style>
