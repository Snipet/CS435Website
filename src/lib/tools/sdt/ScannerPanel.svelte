<!--
	The scanner that feeds yyparse, written as flex rules in the manner of
	Calculator.l (Parsing with Bison, slide 11): a rule per character or
	string token, a keyword per other named token, and the tokens chosen for
	numbers and identifiers, which set yylval. Below, the tokens of the input
	with their values.
-->
<script lang="ts">
	import { Select } from '$lib/components/ui';
	import {
		classCandidates,
		defaultClasses,
		formatValue,
		type BisonSpec,
		type InputToken,
		type ScanRule,
		type TokenClasses
	} from '$lib/theory/bison';

	interface Props {
		spec: BisonSpec;
		rules: readonly ScanRule[];
		classes: TokenClasses;
		/** The tokens of the input; null when the input has errors. */
		tokens: readonly InputToken[] | null;
		/** The page's choices: null = the default, '' = none. */
		number: string | null;
		identifier: string | null;
		onchange: (which: 'number' | 'identifier', token: string | null) => void;
	}

	let { spec, rules, classes, tokens, number, identifier, onchange }: Props = $props();

	/** Not an identifier, so no token has this name. */
	const AUTO = '%auto';

	const candidates = $derived(classCandidates(spec));
	const auto = $derived(defaultClasses(spec));
	const options = (fallback: string | null) => [
		{ value: AUTO, label: `From the grammar file (${fallback ?? 'none'})` },
		{ value: '', label: 'None' },
		...candidates.map((c) => ({ value: c, label: c }))
	];
	const valueOf = (choice: string | null) => (choice === null ? AUTO : choice);
	const choose = (which: 'number' | 'identifier') => (v: string) =>
		onchange(which, v === AUTO ? null : v);
</script>

<div class="scanner-tab">
	<div class="classes">
		<Select
			label="Token for numbers"
			options={options(auto.number)}
			value={valueOf(number)}
			onchange={choose('number')}
		/>
		<Select
			label="Token for identifiers"
			options={options(auto.identifier)}
			value={valueOf(identifier)}
			onchange={choose('identifier')}
		/>
	</div>
	<p class="text">
		The other named tokens are keywords, matched by their names in lower case; character and string
		tokens by their text. The longest match wins, and on a tie a keyword or a literal wins over a
		number or an identifier.
	</p>

	<div class="block">
		<h3 class="title">Rules of the scanner</h3>
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="table-box" role="region" aria-label="Rules of the scanner, scrolls" tabindex="0">
			<table class="flex-rules">
				<thead>
					<tr>
						<th scope="col">Pattern</th>
						<th scope="col">Action</th>
					</tr>
				</thead>
				<tbody>
					{#each rules as r, i (i)}
						<tr class={r.kind}>
							<td><code>{r.pattern}</code></td>
							<td><code>{r.action}</code></td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		{#if classes.number === null && classes.identifier === null}
			<p class="text">No token reads numbers or identifiers.</p>
		{/if}
	</div>

	<div class="block">
		<h3 class="title">Tokens of the input</h3>
		{#if tokens === null}
			<p class="text">The input has characters no rule matches; they are marked in the input.</p>
		{:else if tokens.length === 0}
			<p class="text">The input has no tokens.</p>
		{:else}
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div class="table-box" role="region" aria-label="Tokens of the input, scrolls" tabindex="0">
				<table class="tokens">
					<thead>
						<tr>
							<th scope="col">yytext</th>
							<th scope="col">Token</th>
							<th scope="col">yylval</th>
						</tr>
					</thead>
					<tbody>
						{#each tokens as t, i (i)}
							<tr>
								<td><code>{t.lexeme}</code></td>
								<td><code>{t.name}</code></td>
								<td
									>{#if t.value.kind !== 'unset'}<code>{formatValue(t.value)}</code>{/if}</td
								>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</div>
</div>

<style>
	.scanner-tab {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
		min-width: 0;
	}
	.classes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3) var(--space-6);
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
		max-height: 26rem;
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
		padding: 3px var(--space-3);
		white-space: pre;
	}
	tr + tr td {
		border-top: 1px solid var(--surface-3);
	}
	tr.number td:first-child,
	tr.identifier td:first-child {
		color: var(--tok-0);
	}
	tr.space td {
		color: var(--text-3);
	}
</style>
