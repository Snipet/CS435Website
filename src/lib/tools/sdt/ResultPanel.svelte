<!--
	What the translation gives: the value of the start symbol, or the tree the
	actions built (drawn from a %parse-param variable that holds a node, or
	from $$ of the start symbol), the %parse-param variables, what the actions
	wrote, the symbol table, and the parse tree of the input.
-->
<script lang="ts">
	import { ParseTreeView } from '$lib/components/grammar';
	import { Disclosure } from '$lib/components/ui';
	import { formatValue, treeText, type BisonSpec, type Translation } from '$lib/theory/bison';
	import { outputText, resultTree } from './view';

	interface Props {
		spec: BisonSpec;
		translation: Translation;
		/** The symbol table is shown: the actions look names up, or it has entries. */
		showSymbols: boolean;
	}

	let { spec, translation, showSymbols }: Props = $props();

	const drawn = $derived(resultTree(spec, translation));
	const output = $derived(outputText(translation, translation.steps.length));
	const value = $derived(translation.value);
</script>

<div class="result-tab">
	{#if translation.outcome !== 'accept'}
		<p class="none">
			{translation.outcome === 'error'
				? 'The input has a syntax error: yyparse returns 1 and the start symbol gets no value. The steps show where the parse stops.'
				: 'The translation stopped before the end of the input.'}
		</p>
	{:else}
		<dl class="values">
			<dt><code>$$</code> of <code>{spec.start}</code></dt>
			<dd><code>{value && value.kind !== 'unset' ? formatValue(value) : 'no value'}</code></dd>
			{#each translation.params as [name, v] (name)}
				<dt><code>{name}</code> <span class="what">(%parse-param)</span></dt>
				<dd><code>{v.kind === 'unset' ? 'not set' : formatValue(v)}</code></dd>
			{/each}
		</dl>

		{#if drawn}
			<div class="block">
				<h3 class="title">The tree of <code>{drawn.name}</code></h3>
				<ParseTreeView
					tree={drawn.tree}
					labelSize={16}
					maxHeight="34rem"
					ariaLabel="Tree of {drawn.name}: {treeText(drawn.tree)}"
				/>
				{#if drawn.truncated}
					<p class="note">The tree is cut short; … marks where.</p>
				{/if}
			</div>
		{/if}
	{/if}

	{#if output.length > 0}
		<div class="block">
			<h3 class="title">Output</h3>
			<pre class="console">{#each output as chunk, i (i)}<span class={chunk.stream}
						>{chunk.text}</span
					>{/each}</pre>
		</div>
	{/if}

	{#if showSymbols}
		<div class="block">
			<h3 class="title">Symbol table</h3>
			{#if translation.symbols.length === 0}
				<p class="note">Empty.</p>
			{:else}
				<table class="symbols">
					<thead><tr><th scope="col">Name</th><th scope="col">Value</th></tr></thead>
					<tbody>
						{#each translation.symbols as [name, v] (name)}
							<tr><td><code>{name}</code></td><td><code>{formatValue(v)}</code></td></tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</div>
	{/if}

	{#if translation.tree}
		<Disclosure summary="Show the parse tree" openSummary="Hide the parse tree" variant="boxed">
			<ParseTreeView
				tree={translation.tree}
				labelSize={15}
				maxHeight="30rem"
				ariaLabel="Parse tree of the input"
			/>
		</Disclosure>
	{/if}
</div>

<style>
	.result-tab {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
		min-width: 0;
	}
	.none,
	.note {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
		line-height: 1.5;
	}
	.values {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--space-2) var(--space-4);
		margin: 0;
		font-size: 1rem;
	}
	dt {
		color: var(--text-2);
	}
	dd {
		min-width: 0;
		margin: 0;
		color: var(--tok-1);
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.what {
		color: var(--text-3);
		font-size: var(--text-sm);
	}
	code,
	.console {
		font-family: var(--font-mono);
		font-variant-ligatures: none;
	}
	.block {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		min-width: 0;
	}
	.title {
		margin: 0;
		font-size: var(--text-base);
		font-weight: 600;
	}
	.console {
		max-height: 16rem;
		margin: 0;
		overflow: auto;
		padding: var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface-2);
		font-size: var(--text-sm);
		white-space: pre-wrap;
	}
	.console .stderr {
		color: var(--reject);
	}
	.symbols {
		border-collapse: collapse;
		font-size: var(--text-sm);
	}
	.symbols th {
		padding: var(--space-1) var(--space-4) var(--space-1) 0;
		color: var(--text-3);
		font-size: var(--text-xs);
		text-align: left;
	}
	.symbols td {
		padding: 2px var(--space-4) 2px 0;
		border-top: 1px solid var(--surface-3);
	}
</style>
