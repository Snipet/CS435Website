<!--
	A control-flow graph as the decks draw it: one box per basic block, arrows
	between them, and optional annotations at the points between instructions
	and on the arrows (cfg-layout.ts). Drawn at its natural size; a wide graph
	scrolls inside its own box.
-->
<script lang="ts">
	import type { Cfg } from '$lib/theory/tac/blocks';
	import {
		CHAR_WIDTH,
		LINE_HEIGHT,
		NOTE_HEIGHT,
		describeCfg,
		edgePath,
		layoutCfg,
		type CfgAnnotations,
		type CfgStyle
	} from './cfg-layout';

	interface Props {
		cfg: Cfg;
		style?: CfgStyle;
		notes?: CfgAnnotations;
		/** Instruction indices to mark as current. */
		current?: readonly number[];
		/** Instruction indices to mark as changed. */
		changed?: readonly number[];
		/** Instruction indices to strike out (dead or deleted). */
		struck?: readonly number[];
		/** Blocks drawn faint (unreachable). */
		faint?: readonly number[];
		/** Annotations to emphasize: `before:i`, `after:i` or an edge key. */
		emphasize?: readonly string[];
		/** Show B1, B2 … beside the boxes. */
		blockNames?: boolean;
		ariaLabel?: string;
		maxHeight?: string;
	}

	let {
		cfg,
		style = 'slide',
		notes = {},
		current = [],
		changed = [],
		struck = [],
		faint = [],
		emphasize = [],
		blockNames = true,
		ariaLabel,
		maxHeight = '36rem'
	}: Props = $props();

	const layout = $derived(layoutCfg(cfg, { style, notes }));
	const label = $derived(ariaLabel ?? describeCfg(cfg, style));
	const PAD_X = 10;
	const NAME_ROOM = $derived(blockNames ? 30 : 0);
	const uid = $props.id();
	const markerId = `cfg-arrow-${uid}`;
</script>

<div class="cfg-scroll" style:max-height={maxHeight}>
	<svg
		class="cfg"
		width={layout.width + NAME_ROOM}
		height={layout.height}
		viewBox="{-NAME_ROOM} 0 {layout.width + NAME_ROOM} {layout.height}"
		role="img"
		aria-label={label}
	>
		<defs>
			<marker
				id={markerId}
				viewBox="0 0 10 10"
				refX="9"
				refY="5"
				markerWidth="7"
				markerHeight="7"
				orient="auto-start-reverse"
			>
				<path d="M 0 0 L 10 5 L 0 10 z" class="arrowhead" />
			</marker>
		</defs>
		{#each layout.edges as e (e.key)}
			<path
				class="edge"
				class:back={e.back}
				class:jump={e.edge.kind === 'jump'}
				d={edgePath(e.points)}
				marker-end="url(#{markerId})"
			/>
			{#if e.label}
				<text
					class="note edge-note"
					class:emph={emphasize.includes(e.key)}
					x={e.label.x}
					y={e.label.y + 4}>{e.label.text}</text
				>
			{/if}
		{/each}
		{#each layout.boxes as b (b.node)}
			{#if typeof b.node === 'number'}
				<g class="block" class:faint={faint.includes(b.node)}>
					<rect x={b.x} y={b.y} width={b.width} height={b.height} rx="3" />
					{#if blockNames}
						<text class="block-name" x={b.x - 6} y={b.y + 15} text-anchor="end">{b.title}</text>
					{/if}
					{#each b.rows as r, n (n)}
						{#if r.kind === 'instr'}
							{#if current.includes(r.index)}
								<rect
									class="row-mark"
									x={b.x + 2}
									y={b.y + r.y}
									width={b.width - 4}
									height={LINE_HEIGHT}
									rx="2"
								/>
							{/if}
							<text
								class="instr"
								class:changed={changed.includes(r.index)}
								class:struck={struck.includes(r.index)}
								x={b.x + PAD_X}
								y={b.y + r.y + LINE_HEIGHT - 6}>{r.text}</text
							>
							{#if struck.includes(r.index)}
								<line
									class="strike"
									x1={b.x + PAD_X - 2}
									x2={b.x + PAD_X + r.text.length * CHAR_WIDTH + 2}
									y1={b.y + r.y + LINE_HEIGHT / 2}
									y2={b.y + r.y + LINE_HEIGHT / 2}
								/>
							{/if}
						{:else}
							<text
								class="note"
								class:emph={emphasize.includes(`${r.at}:${r.index}`)}
								x={b.x + PAD_X}
								y={b.y + r.y + NOTE_HEIGHT - 5}>{r.text}</text
							>
						{/if}
					{/each}
				</g>
			{:else}
				<g class="terminal">
					<rect x={b.x} y={b.y} width={b.width} height={b.height} rx={b.height / 2} />
					<text x={b.x + b.width / 2} y={b.y + b.height / 2 + 4} text-anchor="middle"
						>{b.title}</text
					>
				</g>
			{/if}
		{/each}
	</svg>
</div>

<style>
	.cfg-scroll {
		overflow: auto;
		max-width: 100%;
		border-radius: var(--radius);
	}
	.cfg {
		display: block;
		font-family: var(--font-mono);
		font-size: 13px;
	}
	.edge {
		fill: none;
		stroke: var(--edge);
		stroke-width: 1.5;
	}
	.edge.back {
		stroke-dasharray: 5 3;
	}
	.arrowhead {
		fill: var(--edge);
	}
	.block rect:first-child {
		fill: var(--surface);
		stroke: var(--accent);
		stroke-width: 1.5;
	}
	.block.faint rect:first-child {
		stroke: var(--dead);
		stroke-dasharray: 4 3;
	}
	.block.faint .instr {
		fill: var(--text-3);
	}
	.block-name {
		fill: var(--text-3);
		font-family: var(--font-sans);
		font-size: 12px;
	}
	.instr {
		fill: var(--text);
	}
	.instr.changed {
		fill: var(--accept);
		font-weight: 600;
	}
	.instr.struck {
		fill: var(--text-3);
	}
	.strike {
		stroke: var(--reject);
		stroke-width: 1.5;
	}
	.row-mark {
		fill: var(--active-soft);
		stroke: var(--active);
	}
	.note {
		fill: var(--info);
		font-size: 12px;
	}
	.note.emph {
		fill: var(--reject);
		font-weight: 700;
	}
	.edge-note {
		paint-order: stroke;
		stroke: var(--surface);
		stroke-width: 4px;
	}
	.terminal rect {
		fill: var(--surface-2);
		stroke: var(--border-strong);
	}
	.terminal text {
		fill: var(--text-2);
		font-family: var(--font-sans);
		font-size: 12px;
	}
</style>
