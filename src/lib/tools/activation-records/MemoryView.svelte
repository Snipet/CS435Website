<!--
	The memory layouts of Run-time Environments, slides 6, 21, 33 and 38: the
	picture picked, with the program's methods in Code and the ARs of the step
	shown in Stack; what each part holds; the ELF sections of slide 35.
-->
<script lang="ts">
	import { CitationTag, SegmentedControl } from '$lib/components/ui';
	import {
		PART_NAMES,
		PART_NOTES,
		PIC,
		PICTURES,
		SECTIONS,
		layoutPicture,
		pictureOf
	} from './memory';
	import type { LayoutId } from './state';

	interface Props {
		layout: LayoutId;
		/** The ARs on the stack at the step shown, Main first, by label. */
		stack: readonly string[];
		/** The methods of the program, whose code is in Code. */
		methods: readonly string[];
	}

	let { layout = $bindable(), stack, methods }: Props = $props();

	const uid = $props.id();

	const picture = $derived(pictureOf(layout));
	const geometry = $derived(layoutPicture(layout, stack));
	const notes = $derived(PART_NOTES.filter((n) => picture.parts.includes(n.id)));
	const options = PICTURES.map((p) => ({
		value: p.id,
		label: `Slide ${p.id}`,
		title: p.title
	}));

	const cx = PIC.x + PIC.w / 2;
	const codeText = $derived(methods.length ? `code of ${methods.join(', ')}` : '');

	const label = $derived.by(() => {
		const parts = picture.parts
			.filter((p) => p !== 'free')
			.map((p) => {
				if (p === 'stack')
					return `Stack: ${stack.length ? `${stack.join(', ')}, growing toward high addresses` : 'empty'}`;
				if (p === 'heap') return 'Heap, growing toward low addresses';
				if (p === 'code' && codeText) return `Code: ${codeText}`;
				return PART_NAMES[p];
			});
		return `${picture.title}, from low address to high address: ${parts.join('; ')}.`;
	});
</script>

<div class="memory">
	<div class="picker">
		<SegmentedControl label="Memory picture" {options} bind:value={layout} size="sm" />
		<p class="title">{picture.title}</p>
	</div>

	<div class="layout">
		<svg
			viewBox="0 0 {geometry.width} {geometry.height}"
			width={geometry.width}
			height={geometry.height}
			role="img"
			aria-label={label}
		>
			<text class="side" x={PIC.x - 12} y={geometry.height / 2} text-anchor="end">Memory</text>
			<text class="address" x={PIC.x + PIC.w + 10} y={PIC.top + 12}>Low Address</text>
			<text class="address" x={PIC.x + PIC.w + 10} y={geometry.height - PIC.top - 4}
				>High Address</text
			>
			{#each geometry.boxes as b (b.id)}
				<rect class={['part', b.id]} x={PIC.x} y={b.y} width={PIC.w} height={b.h} />
				{#if b.name}
					<text
						class="part-name"
						x={cx}
						y={b.y + (b.id === 'stack' ? 17 : b.h / 2 + (b.id === 'code' && codeText ? -2 : 5))}
						text-anchor="middle">{b.name}</text
					>
				{/if}
				{#if b.id === 'code' && codeText}
					<text class="detail" x={cx} y={b.y + b.h / 2 + 15} text-anchor="middle">{codeText}</text>
				{/if}
			{/each}
			{#each geometry.entries as e, i (i)}
				{#if e.gap}
					<text class="detail" x={cx} y={e.y + 14} text-anchor="middle">⋮ {e.gap} more</text>
				{:else}
					<rect
						class={['entry', { top: e.top }]}
						x={PIC.x + 24}
						y={e.y + 2}
						width={PIC.w - 48}
						height={PIC.entry - 4}
						rx="3"
					/>
					<text class="entry-name" x={cx} y={e.y + 14} text-anchor="middle">{e.label}</text>
				{/if}
			{/each}
			{#each geometry.arrows as a (a.part)}
				<line class="grow" x1={a.x} x2={a.x} y1={a.y1} y2={a.y2} />
				<path
					class="grow-head"
					d={a.y2 > a.y1
						? `M ${a.x} ${a.y2 + 6} l -5 -8 h 10 z`
						: `M ${a.x} ${a.y2 - 6} l -5 8 h 10 z`}
				/>
			{/each}
		</svg>

		<dl class="notes">
			{#each notes as n (n.id)}
				<div class="note-row">
					<dt>{PART_NAMES[n.id]}</dt>
					<dd>
						<p>{n.holds}</p>
						<CitationTag cite={n.cite} />
					</dd>
				</div>
			{/each}
		</dl>
	</div>

	<section class="sections" aria-labelledby="{uid}-sections">
		<h3 id="{uid}-sections">Sections (slide 35)</h3>
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="table-box" role="region" aria-label="Sections, scrolls sideways" tabindex="0">
			<table>
				<thead>
					<tr>
						<th scope="col">Section</th>
						<th scope="col">Part</th>
						<th scope="col">Access</th>
						<th scope="col">Holds</th>
					</tr>
				</thead>
				<tbody>
					{#each SECTIONS as s (s.name)}
						<tr>
							<th scope="row"><code>{s.name}</code></th>
							<td>{s.part}</td>
							<td>{s.writable ? 'writable' : 'read only'}</td>
							<td>{s.holds}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<p class="note">
			Slide 35 puts the code in .text, read-only static data in .rodata and writable static data in
			.data or .bss; the split between .data (with initial values) and .bss (zero-filled) is the
			usual ELF one.
		</p>
	</section>
</div>

<style>
	.memory {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-width: 0;
	}
	.picker {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-4);
	}
	.title {
		margin: 0;
		font-family: var(--font-serif);
		font-size: var(--text-lg);
		font-weight: 600;
	}
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
		align-items: start;
	}
	@media (min-width: 900px) {
		.layout {
			grid-template-columns: minmax(0, 22rem) minmax(0, 1fr);
		}
	}
	svg {
		display: block;
		width: 100%;
		max-width: 26rem;
		height: auto;
	}
	text {
		font-family: var(--font-sans);
	}
	.side,
	.address {
		fill: var(--text-2);
		font-size: 12px;
	}
	.part {
		fill: var(--surface);
		stroke: var(--state-stroke);
		stroke-width: 1.25;
	}
	.part.free {
		fill: var(--bg);
		stroke-dasharray: 4 3;
		stroke: var(--border-strong);
	}
	.part.stack {
		fill: var(--surface-2);
	}
	.part-name {
		fill: var(--text);
		font-size: 14px;
		font-weight: 600;
	}
	.detail {
		fill: var(--text-2);
		font-family: var(--font-mono);
		font-size: 11px;
	}
	.entry {
		fill: var(--surface);
		stroke: var(--state-stroke);
	}
	.entry.top {
		fill: var(--active-soft);
		stroke: var(--active);
		stroke-width: 1.5;
	}
	.entry-name {
		fill: var(--text);
		font-family: var(--font-mono);
		font-size: 11.5px;
	}
	.grow {
		stroke: var(--accent);
		stroke-width: 2;
	}
	.grow-head {
		fill: var(--accent);
	}
	.notes {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
		margin: 0;
		font-size: var(--text-sm);
		line-height: 1.5;
	}
	.note-row {
		padding-bottom: var(--space-3);
		border-bottom: 1px solid var(--border);
	}
	dt {
		font-weight: 600;
	}
	dd {
		margin: 0;
		min-width: 0;
	}
	dd p {
		margin: 0 0 var(--space-1);
	}
	table {
		width: 100%;
		font-size: var(--text-sm);
		line-height: 1.5;
	}
	th,
	td {
		padding: var(--space-2) var(--space-3);
		border-bottom: 1px solid var(--border);
		text-align: left;
		vertical-align: top;
	}
	thead th {
		color: var(--text-3);
		font-size: var(--text-xs);
		font-weight: 600;
		background: var(--surface-2);
	}
	tbody th {
		font-weight: 600;
		white-space: nowrap;
	}
	.sections h3 {
		margin: 0 0 var(--space-2);
		font-size: var(--text-lg);
	}
	.table-box {
		overflow-x: auto;
		border-radius: var(--radius-sm);
	}
	.table-box:focus-visible {
		outline: 2px solid var(--focus);
		outline-offset: 2px;
	}
	.table-box table {
		min-width: 32rem;
	}
	.note {
		margin: var(--space-2) 0 0;
		color: var(--text-2);
		font-size: var(--text-sm);
	}
</style>
