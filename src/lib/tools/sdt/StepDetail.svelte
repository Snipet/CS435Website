<!--
	One step of the translation in full: the parse stack with its states and
	the value stack beside it (the handle marked $1 … $n on a reduction), the
	entry of the table looked up, and for a reduction the rule, its action
	and what the action did; for a shift, the token and the yylval the scanner
	set (Parsing with Bison, slides 7–11).
-->
<script lang="ts">
	import {
		formatValue,
		ruleText,
		type BisonSpec,
		type ScanRule,
		type Translation,
		type TranslationStep
	} from '$lib/theory/bison';
	import { assignText, cellSymbol, cellValue, effectText } from './view';

	interface Props {
		spec: BisonSpec;
		translation: Translation;
		step: TranslationStep;
		/** The scanner's rules, for the rule that read a shifted token. */
		scanRules: readonly ScanRule[];
	}

	let { spec, translation, step, scanRules }: Props = $props();

	const marks = $derived(new Map(step.refs.map((r) => [r.cell, `$${r.n}`])));
	/** `$1` … `$n` under the cells of the handle, '' elsewhere. */
	const handle = $derived(step.stack.map((_, i) => marks.get(i) ?? ''));
	const rule = $derived(step.rule !== null ? spec.rules[step.rule] : null);
	const parent = $derived(rule?.midrule ? spec.rules[rule.midrule.parent] : null);
	const token = $derived(step.kind === 'shift' ? translation.tokens[step.next] : null);
	const scanRule = $derived(token ? scanRules[token.rule] : null);

	const SOURCE: Record<string, string> = {
		action: 'set by the action',
		default: 'bison’s default, $$ = $1',
		empty: 'no symbols and no action',
		unread: 'the action is not run here; bison’s $$ = $1'
	};
</script>

<div class="detail">
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		class="stack-box"
		role="region"
		aria-label="Parse stack and value stack, scrolls"
		tabindex="0"
	>
		<table class="stack">
			<caption class="visually-hidden">The stack before the step, bottom first</caption>
			<tbody>
				{#if step.kind === 'reduce'}
					<tr class="marks">
						<th scope="row">$n</th>
						{#each handle as mark, i (i)}
							<td class={{ marked: mark !== '' }}>{mark}</td>
						{/each}
					</tr>
				{/if}
				<tr>
					<th scope="row">State</th>
					{#each step.stack as cell, i (i)}
						<td class={['state', { marked: marks.has(i) }]}>{cell.state}</td>
					{/each}
				</tr>
				<tr>
					<th scope="row">Symbol</th>
					{#each step.stack as cell, i (i)}
						<td class={['symbol', { marked: marks.has(i) }]}>{cellSymbol(cell)}</td>
					{/each}
				</tr>
				<tr>
					<th scope="row">Value</th>
					{#each step.stack as cell, i (i)}
						<td class={['value', { marked: marks.has(i) }]}>{cellValue(cell.value)}</td>
					{/each}
				</tr>
			</tbody>
		</table>
	</div>

	<dl class="facts">
		<dt>Lookahead</dt>
		<dd>
			<code>{step.lookup.token}</code>; action[{step.lookup.state}, {step.lookup.token}]
			{#if step.kind === 'shift'}
				= shift {step.shift}
			{:else if step.kind === 'reduce'}
				= reduce {step.rule! + 1}
			{:else if step.kind === 'accept'}
				= accept
			{:else if step.kind === 'error'}
				gives an error
			{/if}
		</dd>

		{#if token && scanRule}
			<dt>Token</dt>
			<dd>
				<code>{token.lexeme}</code> is matched by
				<code class="flex">{scanRule.pattern}&ensp;{scanRule.action}</code>
				{#if token.value.kind !== 'unset'}
					; yylval = <code>{formatValue(token.value)}</code>, its value on the stack
				{/if}
			</dd>
		{/if}

		{#if rule}
			<dt>Rule</dt>
			<dd>
				<code>{rule.id + 1}&ensp;{ruleText(rule)}</code>
				{#if parent && rule.midrule}
					<span class="aside-text"
						>the action in the middle of rule {parent.id + 1}, <code>{ruleText(parent)}</code>, as
						its ${rule.midrule.position}</span
					>
				{/if}
			</dd>
			{#if rule.action}
				<dt>Action</dt>
				<dd><pre class="code">{`{${rule.action.code}}`}</pre></dd>
			{/if}
			{#if step.refs.length > 0}
				<dt>Values</dt>
				<dd>
					<ul class="refs">
						{#each step.refs as ref (ref.n)}
							{@const symbol = (parent ?? rule).rhs[ref.n - 1]}
							<li>
								<code>{assignText(`$${ref.n}`, step.stack[ref.cell].value)}</code>
								<span class="aside-text">({symbol})</span>
							</li>
						{/each}
					</ul>
				</dd>
			{/if}
			<dt>Result</dt>
			<dd>
				<code class="result">{assignText('$$', step.result ?? { kind: 'unset' })}</code>
				<span class="aside-text"
					>{SOURCE[step.source ?? 'empty']}; {rule.lhs} is pushed with it, goto state {step.goto}</span
				>
			</dd>
			{#if step.effects.length > 0}
				<dt>Effects</dt>
				<dd>
					<ul class="effects">
						{#each step.effects as e, i (i)}
							<li>{effectText(e)}</li>
						{/each}
					</ul>
				</dd>
			{/if}
		{/if}
	</dl>

	{#if step.diagnostics.length > 0}
		<ul class="problems">
			{#each step.diagnostics as d, i (i)}
				<li class={d.severity}>{d.message}</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.detail {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
	}
	.stack-box {
		max-width: 100%;
		overflow-x: auto;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		scrollbar-width: thin;
	}
	.stack-box:focus-visible {
		outline: 2px solid var(--focus);
		outline-offset: 2px;
	}
	.stack {
		border-collapse: collapse;
		font-family: var(--font-mono);
		font-variant-ligatures: none;
	}
	.stack th {
		position: sticky;
		left: 0;
		padding: 4px var(--space-3);
		background: var(--surface-2);
		color: var(--text-3);
		font-family: var(--font-sans);
		font-size: var(--text-xs);
		font-weight: 600;
		text-align: left;
		white-space: nowrap;
	}
	.stack td {
		min-width: 2.2em;
		max-width: 12em;
		overflow: hidden;
		padding: 4px var(--space-2);
		text-align: center;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.stack tr + tr td,
	.stack tr + tr th {
		border-top: 1px solid var(--surface-3);
	}
	.stack td.marked {
		background: var(--active-soft);
	}
	.marks td {
		color: var(--active-text);
		font-size: var(--text-xs);
		font-weight: 600;
	}
	.state {
		color: var(--text-3);
		font-size: var(--text-sm);
	}
	.value {
		color: var(--tok-1);
		font-size: var(--text-sm);
	}
	.facts {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--space-2) var(--space-3);
		margin: 0;
		font-size: var(--text-sm);
		line-height: 1.5;
	}
	@media (max-width: 480px) {
		.facts {
			grid-template-columns: minmax(0, 1fr);
			gap: 2px;
		}
		.facts dd + dt {
			margin-top: var(--space-2);
		}
	}
	dt {
		color: var(--text-3);
		font-weight: 600;
	}
	dd {
		min-width: 0;
		margin: 0;
		overflow-wrap: anywhere;
	}
	code,
	.code {
		font-family: var(--font-mono);
		font-variant-ligatures: none;
	}
	code.flex {
		color: var(--text-2);
	}
	.code {
		max-width: 100%;
		margin: 0;
		overflow-x: auto;
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-sm);
		background: var(--surface-2);
		font-size: var(--text-sm);
		white-space: pre;
	}
	.result {
		color: var(--tok-1);
		font-weight: 600;
	}
	.aside-text {
		color: var(--text-3);
	}
	.refs,
	.effects,
	.problems {
		display: flex;
		flex-direction: column;
		gap: 2px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.problems {
		font-size: var(--text-sm);
	}
	.problems li {
		padding: var(--space-1) var(--space-3);
		border-left: 3px solid var(--info);
		background: var(--info-soft);
	}
	.problems li.warning {
		border-color: var(--active);
		background: var(--active-soft);
	}
	.problems li.error {
		border-color: var(--reject);
		background: var(--reject-soft);
	}
</style>
