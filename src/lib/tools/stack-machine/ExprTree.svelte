<!--
	The expression's tree. The node in focus (hovered, or selected) is marked,
	its operands' subtrees are drawn in the colors of e₁ and e₂ and the rest of
	the tree is quieter. Pointing at a node, or moving to it with the arrow
	keys, shows its code in the table; a click or Enter selects it.
-->
<script lang="ts">
	import { layoutTree, neighborOf, treeSizing, type TreeDirection } from '$lib/components/grammar';
	import {
		EDGE_INSET,
		FONT_SIZE,
		LABEL_HEIGHT,
		boxWidth
	} from '$lib/components/grammar/tree-layout';
	import type { ParseNode } from '$lib/theory/grammar/types';
	import type { TreeMark } from './view';

	interface Props {
		tree: ParseNode;
		/** Node ids by path key (`1.0`). */
		ids: ReadonlyMap<string, number>;
		/** By node id. */
		marks: readonly TreeMark[];
		selected: number;
		/** The accessible name of a node, by id. */
		nodeLabel: (id: number) => string;
		onselect: (id: number) => void;
		/** A node pointed at or moved to (null: none). */
		onhover: (id: number | null) => void;
		ariaLabel?: string;
	}

	let {
		tree,
		ids,
		marks,
		selected,
		nodeLabel,
		onselect,
		onhover,
		ariaLabel = 'Expression tree'
	}: Props = $props();

	const uid = $props.id();
	const BASELINE = FONT_SIZE * 0.34;
	const REACH = LABEL_HEIGHT / 2 + EDGE_INSET;

	const sizing = treeSizing(18, 12, true);
	const layout = $derived(layoutTree(tree, { gap: sizing.gap, levelHeight: sizing.levelHeight }));
	const idAt = (index: number) => ids.get(layout.nodes[index].id) ?? 0;

	let svg: SVGSVGElement | undefined = $state();
	/** The node that takes the tab stop: the one focused last, or the selected one. */
	let focused = $state<number | null>(null);
	const tabStop = $derived.by(() => {
		const want = focused ?? selected;
		const i = layout.nodes.findIndex((n) => ids.get(n.id) === want);
		return i < 0 ? 0 : i;
	});

	const ARROWS: Record<string, TreeDirection> = {
		ArrowUp: 'up',
		ArrowDown: 'down',
		ArrowLeft: 'left',
		ArrowRight: 'right'
	};

	function onkeydown(event: KeyboardEvent, index: number) {
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			onselect(idAt(index));
			return;
		}
		let target: number | null;
		if (event.key === 'Home') target = 0;
		else if (Object.hasOwn(ARROWS, event.key))
			target = neighborOf(layout, index, ARROWS[event.key]);
		else return;
		event.preventDefault();
		if (target === null) return;
		svg?.querySelector<SVGGElement>(`[data-index="${target}"]`)?.focus();
	}

	const edgeMark = (child: number): TreeMark => marks[idAt(child)] ?? 'outside';
</script>

<div
	class="expr-tree"
	style="--tree-w: {layout.width * sizing.scale}px; --tree-min: {layout.width * sizing.minScale}px;"
>
	<svg
		bind:this={svg}
		viewBox="0 0 {layout.width} {layout.height}"
		width={layout.width * sizing.scale}
		height={layout.height * sizing.scale}
		role="group"
		aria-label={ariaLabel}
		aria-describedby="{uid}-keys"
		onmouseleave={() => onhover(null)}
	>
		<g class="edges" aria-hidden="true">
			{#each layout.edges as e (e.key)}
				<line
					class={edgeMark(e.child)}
					x1={layout.nodes[e.parent].x}
					y1={layout.nodes[e.parent].y + REACH}
					x2={layout.nodes[e.child].x}
					y2={layout.nodes[e.child].y - REACH}
				/>
			{/each}
		</g>
		{#each layout.nodes as n (n.key)}
			{@const id = ids.get(n.id) ?? 0}
			{@const mark = marks[id] ?? 'outside'}
			{@const w = boxWidth(n.width)}
			{@const hit = boxWidth(n.width, sizing.target)}
			<g
				class={['node', mark, { selected: id === selected }]}
				transform="translate({n.x} {n.y})"
				role="button"
				tabindex={n.index === tabStop ? 0 : -1}
				aria-label={nodeLabel(id)}
				aria-pressed={id === selected}
				data-index={n.index}
				onclick={() => onselect(id)}
				onkeydown={(event) => onkeydown(event, n.index)}
				onfocus={() => {
					focused = id;
					onhover(id);
				}}
				onblur={() => onhover(null)}
				onmouseenter={() => onhover(id)}
			>
				<rect
					class="hit"
					x={-hit / 2}
					y={-sizing.target / 2}
					width={hit}
					height={sizing.target}
					rx="5"
				/>
				<rect class="box" x={-w / 2} y={-LABEL_HEIGHT / 2} width={w} height={LABEL_HEIGHT} rx="4" />
				<text class="label" y={BASELINE} font-size={FONT_SIZE}>{n.text}</text>
				<rect
					class="ring"
					x={-w / 2 - 1}
					y={-LABEL_HEIGHT / 2 - 2}
					width={w + 2}
					height={LABEL_HEIGHT + 4}
					rx="6"
				/>
			</g>
		{/each}
	</svg>
	<span class="visually-hidden" id="{uid}-keys"
		>Arrow keys move between nodes and show each one’s code. Enter selects a node.</span
	>
</div>

<style>
	.expr-tree {
		max-width: 100%;
		min-width: 0;
		overflow-x: auto;
		overscroll-behavior-x: contain;
	}
	svg {
		display: block;
		width: 100%;
		min-width: var(--tree-min);
		max-width: var(--tree-w);
		height: auto;
		margin-inline: auto;
		overflow: visible;
	}
	.edges line {
		stroke: var(--edge);
		stroke-width: 1.25;
		stroke-linecap: round;
		vector-effect: non-scaling-stroke;
	}
	.edges line.e1 {
		stroke: var(--tok-0);
		stroke-width: 1.75;
	}
	.edges line.e2 {
		stroke: var(--tok-1);
		stroke-width: 1.75;
	}
	.edges line.outside {
		stroke: var(--border-strong);
	}
	.node {
		cursor: pointer;
		outline: none;
	}
	.hit {
		fill: none;
		pointer-events: all;
	}
	.box {
		fill: none;
		stroke: none;
		pointer-events: none;
	}
	.node:hover .hit {
		fill: var(--surface-2);
	}
	.node.focus .box {
		fill: var(--active-soft);
		stroke: var(--active);
		stroke-width: 1.5;
		vector-effect: non-scaling-stroke;
	}
	.node.selected:not(.focus) .box {
		stroke: var(--active);
		stroke-width: 1.5;
		stroke-dasharray: 3 2;
		vector-effect: non-scaling-stroke;
	}
	.label {
		fill: var(--text);
		font-family: var(--font-mono);
		font-variant-ligatures: none;
		text-anchor: middle;
		white-space: pre;
		user-select: none;
		pointer-events: none;
	}
	.node.focus .label {
		font-weight: 700;
	}
	.node.e1 .label {
		fill: var(--tok-0);
		font-weight: 600;
	}
	.node.e2 .label {
		fill: var(--tok-1);
		font-weight: 600;
	}
	.node.outside .label {
		fill: var(--text-3);
	}
	.ring {
		fill: none;
		pointer-events: none;
	}
	.node:focus-visible .ring {
		stroke: var(--focus);
		stroke-width: 2;
		vector-effect: non-scaling-stroke;
	}
</style>
