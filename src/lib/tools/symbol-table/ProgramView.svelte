<!--
	The program, read-only, with line numbers and the marks of the current
	step (a use, its declaration, a scope, an expression). The box scrolls on
	its own and keeps the first mark in view.
-->
<script lang="ts">
	import { toneStyle } from '$lib/components/ui';
	import { listingLines, type Mark } from './view';

	interface Props {
		source: string;
		marks: readonly Mark[];
		ariaLabel: string;
		/** Box height limit (CSS length). */
		maxHeight?: string;
	}

	let { source, marks, ariaLabel, maxHeight = '22rem' }: Props = $props();

	const lines = $derived(listingLines(source, marks));

	let box: HTMLDivElement | undefined = $state();

	// The first mark (in program order) comes into view inside the box.
	$effect(() => {
		void marks;
		if (!box) return;
		const el = box.querySelector('mark');
		if (!(el instanceof HTMLElement)) return;
		const top = el.offsetTop - box.offsetTop;
		const pad = 24;
		if (top < box.scrollTop + pad) box.scrollTop = Math.max(0, top - pad);
		else if (top + el.offsetHeight > box.scrollTop + box.clientHeight - pad)
			box.scrollTop = top + el.offsetHeight - box.clientHeight + pad;
	});
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
	class="program"
	style:max-height={maxHeight}
	bind:this={box}
	role="region"
	aria-label={ariaLabel}
	tabindex="0"
>
	<ol>
		{#each lines as line (line.start)}
			<li>
				<span class="num" aria-hidden="true">{line.number}</span>
				<code
					>{#each line.segments as seg, i (i)}{#if seg.mark}<mark
								style={toneStyle(seg.mark.tone)}
								title={seg.mark.label}
								><span class="visually-hidden">{`[${seg.mark.label}: `}</span>{seg.text}<span
									class="visually-hidden">]</span
								></mark
							>{:else}{seg.text}{/if}{/each}</code
				>
			</li>
		{/each}
	</ol>
</div>

<style>
	.program {
		position: relative;
		overflow: auto;
		overscroll-behavior: contain;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
	}
	ol {
		margin: 0;
		padding: var(--space-2) 0;
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: 2.5em 1fr;
		gap: var(--space-2);
		padding: 0 var(--space-3) 0 0;
	}
	.num {
		color: var(--text-3);
		font-family: var(--font-mono);
		font-size: 0.75rem;
		line-height: 1.95;
		text-align: right;
		user-select: none;
	}
	code {
		display: block;
		padding: 0;
		border: 0;
		background: none;
		color: var(--text);
		font-family: var(--font-mono);
		font-size: 0.8125rem;
		font-variant-ligatures: none;
		line-height: 1.8;
		white-space: pre;
		/* An empty line keeps its height. */
		min-height: 1.8em;
	}
	mark {
		border-radius: 3px;
		background: var(--tone-bg);
		box-shadow: inset 0 -2px 0 var(--tone-fg);
		color: var(--text);
		font-weight: 600;
	}
</style>
