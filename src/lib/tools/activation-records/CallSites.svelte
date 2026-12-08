<!--
	The return addresses of the program: each call site by its marker, (*),
	(**), …, the call, and the method it is in; markers not written in the
	source are numbered in the order the run reaches the calls. The call site
	of the step shown is marked.
-->
<script lang="ts">
	import type { CallSite } from '$lib/theory/activation/check';
	import { siteList } from './view';

	interface Props {
		sites: readonly CallSite[];
		/** The call site of the step shown. */
		current: number | null;
	}

	let { sites, current }: Props = $props();

	const list = $derived(siteList(sites));
	const given = $derived(list.some((s) => !s.written));
</script>

{#if list.length}
	<div class="sites" role="group" aria-label="Return addresses">
		<p class="title">Return addresses</p>
		<ul>
			{#each list as s (s.id)}
				<li
					class={{ current: s.id === current }}
					aria-current={s.id === current ? 'step' : undefined}
				>
					<code class="marker">{s.marker}</code>
					<code>{s.text}</code>
					<span class="where">in {s.method}{s.written ? '' : ' †'}</span>
				</li>
			{/each}
		</ul>
		{#if given}
			<p class="note">
				† Not marked in the source: numbered in the order the run reaches the calls.
			</p>
		{/if}
	</div>
{/if}

<style>
	.sites {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		min-width: 0;
		font-size: var(--text-sm);
	}
	.title {
		margin: 0;
		color: var(--text-3);
		font-size: var(--text-xs);
		font-weight: 600;
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-1);
		padding: 2px var(--space-2);
		border: 1px solid transparent;
		border-radius: var(--radius-sm);
		min-width: 0;
	}
	li.current {
		border-color: var(--active);
		background: var(--active-soft);
	}
	.marker {
		color: var(--epsilon);
		font-weight: 600;
	}
	code {
		overflow-wrap: anywhere;
	}
	.where {
		color: var(--text-2);
	}
	.note {
		margin: 0;
		color: var(--text-3);
		font-size: var(--text-xs);
	}
</style>
