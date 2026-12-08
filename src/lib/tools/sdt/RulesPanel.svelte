<!--
	The grammar as bison reads it: the rules numbered as in its report (rule 0
	is the one it adds), each action in the middle of a rule made a rule of
	its own (Parsing with Bison, slide 9), the symbols with their token numbers
	and types (slides 3–6), and the conflicts with how they are settled
	(slides 12–14).
-->
<script lang="ts">
	import type { BisonParser, BisonSpec } from '$lib/theory/bison';
	import { ruleRows, symbolRows } from './view';

	interface Props {
		spec: BisonSpec;
		parser: BisonParser;
		/** The rule of the current step (an id of `spec.rules`), marked. */
		current?: number | null;
		/** Conflicts & Precedence on this grammar, with its title. */
		conflictsLink?: { href: string; title: string } | null;
		/** LR(1) Parser Builder on this grammar, with its title. */
		tableLink?: { href: string; title: string } | null;
	}

	let { spec, parser, current = null, conflictsLink = null, tableLink = null }: Props = $props();

	const rules = $derived(ruleRows(spec));
	const symbols = $derived(symbolRows(spec));
	const tokens = $derived(symbols.filter((s) => s.kind === 'token'));
	const nonterminals = $derived(symbols.filter((s) => s.kind === 'nonterminal'));
	const hasPrec = $derived(spec.rules.some((r) => r.prec !== null));
</script>

<div class="rules-tab">
	<div class="block">
		<h3 class="title">Rules</h3>
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="table-box" role="region" aria-label="Rules, scrolls" tabindex="0">
			<table class="rules">
				<thead>
					<tr>
						<th scope="col" class="num">Rule</th>
						<th scope="col">Production</th>
						<th scope="col">Action</th>
					</tr>
				</thead>
				<tbody>
					{#each rules as row (row.number)}
						<tr
							class={{ current: row.rule !== null && row.rule.id === current, mid: !!row.midrule }}
							aria-current={row.rule !== null && row.rule.id === current ? 'true' : undefined}
						>
							<td class="num">{row.number}</td>
							<td class="production"><code>{row.text}</code></td>
							<td class="action">
								{#if row.action}<code class="code">{row.action}</code>{/if}
								{#if row.note}<span class="note">{row.note}</span>{/if}
								{#if row.midrule}<span class="note">{row.midrule}</span>{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>

	<div class="block">
		<h3 class="title">Conflicts</h3>
		{#if parser.conflicts.length === 0}
			<p class="text">The LR(1) table has no conflicts.</p>
		{:else}
			{#each parser.summary as line, i (i)}
				<p class="text"><code class="bison">{line}</code></p>
			{/each}
			<ul class="conflicts">
				{#each parser.conflicts as c, i (i)}
					<li>
						<p class="where">
							{c.kind} on <code>{c.token}</code>, LR(1) {c.states.length === 1 ? 'state' : 'states'}
							{c.states.join(', ')}:
						</p>
						<p class="items"><code>{c.items[0]}</code><br /><code>{c.items[1]}</code></p>
						<p class={['how', c.by]}>{c.text}</p>
					</li>
				{/each}
			</ul>
			{#if hasPrec}
				<p class="text">
					Rules with %prec take the precedence of the token after it here; the parsing tools read no
					%prec, so there such a rule has the precedence of its last token.
				</p>
			{/if}
		{/if}
		{#if conflictsLink || tableLink}
			<p class="text open-in">
				{#if tableLink}
					The LR(1) automaton and its table:
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- toolLink resolves the path (toolHref) -->
					<a href={tableLink.href}>{tableLink.title}</a>.
				{/if}
				{#if conflictsLink}
					Each conflict with both of its parses:
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- toolLink resolves the path (toolHref) -->
					<a href={conflictsLink.href}>{conflictsLink.title}</a>.
				{/if}
			</p>
		{/if}
	</div>

	<div class="block">
		<h3 class="title">Symbols</h3>
		<div class="symbols">
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div class="table-box" role="region" aria-label="Tokens, scrolls" tabindex="0">
				<table>
					<caption>Tokens</caption>
					<thead>
						<tr>
							<th scope="col">Token</th>
							<th scope="col" class="num">Number</th>
							<th scope="col">Type</th>
							<th scope="col">Alias</th>
						</tr>
					</thead>
					<tbody>
						{#each tokens as s (s.name)}
							<tr>
								<td><code>{s.name}</code></td>
								<td class="num">{s.number ?? ''}</td>
								<td
									>{#if s.type}<code>{s.type}</code>{/if}</td
								>
								<td
									>{#if s.literal}<code>{s.literal}</code>{/if}</td
								>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div class="table-box" role="region" aria-label="Non-terminals, scrolls" tabindex="0">
				<table>
					<caption>Non-terminals</caption>
					<thead>
						<tr>
							<th scope="col">Non-terminal</th>
							<th scope="col">Type</th>
						</tr>
					</thead>
					<tbody>
						{#each nonterminals as s (s.name)}
							<tr>
								<td><code>{s.name}</code></td>
								<td
									>{#if s.type}<code>{s.type}</code>{/if}</td
								>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</div>
		<p class="text">
			A character token is numbered by its code; the other tokens from 258, in the order they are
			declared, as <code>bison -d</code> writes them in the header for flex.
		</p>
	</div>
</div>

<style>
	.rules-tab {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
		min-width: 0;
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
	.text {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
		line-height: 1.5;
	}
	code {
		font-family: var(--font-mono);
		font-variant-ligatures: none;
	}
	.table-box {
		max-width: 100%;
		max-height: 32rem;
		overflow: auto;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		scrollbar-width: thin;
	}
	.table-box:focus-visible {
		outline: 2px solid var(--focus);
		outline-offset: 2px;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-sm);
	}
	caption {
		padding: var(--space-2) var(--space-3) 0;
		color: var(--text-2);
		font-size: var(--text-xs);
		font-weight: 600;
		text-align: left;
	}
	th {
		position: sticky;
		top: 0;
		padding: var(--space-2) var(--space-3);
		border-bottom: 1px solid var(--border);
		background: var(--surface-2);
		color: var(--text-3);
		font-size: var(--text-xs);
		font-weight: 600;
		text-align: left;
		white-space: nowrap;
	}
	td {
		padding: 4px var(--space-3);
		vertical-align: top;
	}
	tr + tr td {
		border-top: 1px solid var(--surface-3);
	}
	tr.current td {
		background: var(--active-soft);
	}
	tr.current td.num {
		box-shadow: inset 3px 0 0 var(--active);
	}
	tr.mid td.production {
		color: var(--epsilon);
	}
	.num {
		color: var(--text-3);
		font-variant-numeric: tabular-nums;
		text-align: right;
		white-space: nowrap;
	}
	.production {
		white-space: nowrap;
	}
	.action {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 12rem;
	}
	.code {
		white-space: pre-wrap;
	}
	.note {
		color: var(--text-3);
		font-size: var(--text-xs);
	}
	.conflicts {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--text-sm);
	}
	.conflicts li {
		padding: var(--space-2) var(--space-3);
		border-left: 3px solid var(--active);
		background: var(--surface-2);
	}
	.conflicts p {
		margin: 0;
		line-height: 1.5;
		overflow-wrap: anywhere;
	}
	.where {
		color: var(--text-2);
	}
	.conflicts .items {
		margin: var(--space-1) 0;
	}
	.how.precedence {
		color: var(--text);
	}
	.bison {
		color: var(--text);
	}
	.symbols {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	@media (min-width: 800px) {
		.symbols {
			grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
			align-items: start;
		}
	}
</style>
