<!--
	The alignment calculator (Run-time Environments, slides 39–41): data, one
	per line, laid out each at a word boundary, with the padding after each
	datum, as a byte grid (a row per word) and a table of offsets.
-->
<script lang="ts">
	import { CodeEditor, SegmentedControl, toneStyle } from '$lib/components/ui';
	import {
		WORD_SIZES,
		byteCells,
		layoutData,
		parseData,
		type WordSize
	} from '$lib/theory/activation/alignment';
	import type { ActivationPreset } from './presets';
	import PresetNote from './PresetNote.svelte';

	interface Props {
		data: string;
		word: WordSize;
		/** The alignment preset the data are, for its note. */
		preset: ActivationPreset | null;
	}

	let { data = $bindable(), word = $bindable(), preset }: Props = $props();

	const parsed = $derived(parseData(data));
	const layout = $derived(layoutData(parsed.data, word));
	const cells = $derived(byteCells(layout));
	const rows = $derived(
		Array.from({ length: layout.words }, (_, i) => cells.slice(i * word, (i + 1) * word))
	);
	const columns = $derived([...Array(word).keys()]);
	const options = WORD_SIZES.map((w) => ({ value: w, label: `${w} bytes` }));

	const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
	const summary = $derived(
		layout.items.length
			? `${plural(layout.total, 'byte')} in ${plural(layout.words, 'word')}: ${layout.dataBytes} of data, ${layout.paddingBytes} of padding.`
			: 'No data.'
	);
	const nameOf = (i: number) => {
		const d = layout.items[i].datum;
		return d.kind === 'string' ? d.text : d.name;
	};
	const placeholder = '"Hello"\nx : 4';
</script>

<div class="alignment">
	<div class={['input-grid', { 'has-note': !!preset }]}>
		<div class="inputs">
			<CodeEditor
				label="Data"
				bind:value={data}
				diagnostics={parsed.diagnostics}
				minRows={3}
				maxRows={10}
				wrap={false}
				{placeholder}
			/>
			<p class="hint">
				One datum per line: a string in double quotes, one byte per character (<code>\0</code>
				writes a terminating zero), or a field and its size in bytes, <code>x : 4</code>.
			</p>
			<SegmentedControl label="Word size" showLabel {options} bind:value={word} size="sm" />
		</div>
		{#if preset}
			<div class="preset-note"><PresetNote {preset} /></div>
		{/if}
	</div>

	<p class="summary" role="status">{summary}</p>

	{#if layout.items.length}
		<div class="views">
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div class="grid-box" role="region" aria-label="Bytes, a row per word, scrolls" tabindex="0">
				<table class="bytes">
					<caption class="visually-hidden"
						>The bytes, a row per word of {word} bytes; padding is unused memory</caption
					>
					<thead>
						<tr>
							<th scope="col">Offset</th>
							{#each columns as i (i)}
								<th scope="col"><span class="visually-hidden">byte </span>+{i}</th>
							{/each}
						</tr>
					</thead>
					<tbody>
						{#each rows as row, r (r)}
							<tr>
								<th scope="row">{r * word}</th>
								{#each row as cell (cell.offset)}
									{@const start = layout.items[cell.item].offset === cell.offset}
									<td
										class={['byte', cell.kind]}
										style={cell.kind === 'data' ? toneStyle(cell.item) : undefined}
										title={cell.kind === 'padding'
											? `padding after ${nameOf(cell.item)}`
											: `${nameOf(cell.item)}, byte ${cell.offset - layout.items[cell.item].offset}`}
									>
										{#if cell.kind === 'padding'}
											<span class="visually-hidden">padding</span>
										{:else if cell.text}
											{cell.text}
										{:else if start}
											<span class="field-start">{nameOf(cell.item)}</span>
										{:else}
											<span class="visually-hidden">{nameOf(cell.item)}</span>
										{/if}
									</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>

			<div class="table-box">
				<table class="items">
					<caption class="visually-hidden"
						>Each datum: where it starts, its size and padding</caption
					>
					<thead>
						<tr>
							<th scope="col">Datum</th>
							<th scope="col">Offset</th>
							<th scope="col">Bytes</th>
							<th scope="col">Padding</th>
						</tr>
					</thead>
					<tbody>
						{#each layout.items as p (p.index)}
							<tr>
								<th scope="row"
									><span class="chip" style={toneStyle(p.index)} aria-hidden="true"></span><code
										>{nameOf(p.index)}</code
									></th
								>
								<td>{p.offset}</td>
								<td>{p.size}</td>
								<td>{p.padding}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</div>
	{/if}
</div>

<style>
	.alignment {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-width: 0;
	}
	.input-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4) var(--space-6);
	}
	@media (min-width: 960px) {
		.input-grid.has-note {
			grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		}
	}
	.inputs {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-3);
		min-width: 0;
	}
	.inputs > :global(*:first-child) {
		align-self: stretch;
	}
	.hint {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
	}
	.preset-note {
		min-width: 0;
		padding-top: var(--space-4);
		border-top: 1px solid var(--border);
	}
	@media (min-width: 960px) {
		.preset-note {
			padding: var(--space-1) 0 0 var(--space-5);
			border-top: 0;
			border-left: 1px solid var(--border);
		}
	}
	.summary {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
		font-weight: 500;
	}
	.views {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: var(--space-5);
		min-width: 0;
	}
	.grid-box {
		max-width: 100%;
		max-height: min(32rem, 70vh);
		overflow: auto;
		overscroll-behavior: contain;
		border-radius: var(--radius-sm);
	}
	.grid-box:focus-visible {
		outline: 2px solid var(--focus);
		outline-offset: 2px;
	}
	.bytes {
		border-collapse: separate;
		border-spacing: 3px;
		font-family: var(--font-mono);
		font-variant-ligatures: none;
	}
	.bytes th {
		padding: 0 6px;
		color: var(--text-3);
		font-family: var(--font-sans);
		font-size: var(--text-xs);
		font-weight: 600;
		text-align: right;
	}
	.bytes thead th {
		text-align: center;
	}
	.byte {
		width: 2.25rem;
		min-width: 2.25rem;
		height: 2.25rem;
		padding: 0 2px;
		border: 1px solid var(--tone-fg, var(--border-strong));
		border-radius: var(--radius-sm);
		background: var(--tone-bg, var(--surface));
		color: var(--tone-text, var(--text));
		font-size: var(--text-sm);
		text-align: center;
		vertical-align: middle;
		white-space: nowrap;
	}
	.byte.padding {
		border-style: dashed;
		border-color: var(--border-strong);
		background: repeating-linear-gradient(135deg, var(--surface-2) 0 4px, var(--surface-3) 4px 8px);
	}
	.field-start {
		display: inline-block;
		max-width: 2rem;
		overflow: hidden;
		font-size: var(--text-xs);
		text-overflow: ellipsis;
		vertical-align: middle;
	}
	.table-box {
		min-width: 0;
		max-width: 100%;
		overflow-x: auto;
	}
	.items {
		font-size: var(--text-sm);
	}
	.items th,
	.items td {
		padding: var(--space-1) var(--space-3);
		border-bottom: 1px solid var(--border);
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.items thead th {
		color: var(--text-3);
		font-size: var(--text-xs);
		font-weight: 600;
	}
	.items th:first-child {
		text-align: left;
	}
	.items tbody th {
		font-weight: 500;
		white-space: nowrap;
	}
	.chip {
		display: inline-block;
		width: 0.75rem;
		height: 0.75rem;
		margin-right: var(--space-2);
		border: 1px solid var(--tone-fg);
		border-radius: 3px;
		background: var(--tone-bg);
		vertical-align: -1px;
	}
</style>
