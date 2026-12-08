<!--
	The register interference graph as the slides draw it (Register
	Allocation, slides 15–41): a dot per temporary on a circle, plain lines for
	the edges, each name beside its dot and, once colored, its register (r1 …)
	on the outer side, in the register's color. A spilled temporary is marked
	"?" (slide 41). Nodes removed from the graph are drawn faint.
-->
<script lang="ts">
	import { registerName, type Rig } from '$lib/theory/tac/regalloc';
	import { describeRig, layoutRig } from './view';

	interface Props {
		rig: Rig;
		registers?: Record<string, number>;
		spilled?: readonly string[];
		/** Nodes out of the graph (on the stack). */
		faint?: readonly string[];
		/** The node the step is about. */
		current?: string | null;
		/** A node whose edges are drawn heavier. */
		selected?: string | null;
		ariaLabel?: string;
	}

	let {
		rig,
		registers = {},
		spilled = [],
		faint = [],
		current = null,
		selected = null,
		ariaLabel
	}: Props = $props();

	const layout = $derived(layoutRig(rig.nodes));
	const at = $derived(new Map(layout.points.map((p) => [p.name, p])));
	const out = $derived(new Set(faint));
	const label = $derived(
		ariaLabel ??
			describeRig(rig, { registers, spilled, faint: rig.nodes.filter((n) => out.has(n)) })
	);
	const edges = $derived(
		rig.edges
			.map(([a, b]) => ({
				a: at.get(a)!,
				b: at.get(b)!,
				faint: out.has(a) || out.has(b),
				selected: selected !== null && (a === selected || b === selected)
			}))
			// Faint edges first, the selected node's last, so they are drawn on top.
			.sort(
				(x, y) => Number(!x.faint) - Number(!y.faint) || Number(x.selected) - Number(y.selected)
			)
	);
	const tone = (r: number) => `var(--tok-${(r - 1) % 6})`;
</script>

<svg
	class="rig"
	viewBox={layout.box.join(' ')}
	style:max-width="{Math.round(layout.box[2] * 1.3)}px"
	role="img"
	aria-label={label}
>
	{#each edges as e, i (i)}
		<line
			class="edge"
			class:faint={e.faint}
			class:selected={e.selected}
			x1={e.a.x}
			y1={e.a.y}
			x2={e.b.x}
			y2={e.b.y}
		/>
	{/each}
	{#each layout.points as p (p.name)}
		{@const reg = registers[p.name]}
		{@const isSpilled = spilled.includes(p.name)}
		{@const mark = reg !== undefined ? registerName(reg) : isSpilled ? '?' : null}
		<g
			class="node"
			class:faint={out.has(p.name)}
			class:selected={selected === p.name}
			class:colored={reg !== undefined}
		>
			{#if current === p.name}
				<circle class="ring" cx={p.x} cy={p.y} r="12" />
			{/if}
			<circle
				class="dot"
				cx={p.x}
				cy={p.y}
				r={reg !== undefined ? 7.5 : 5.5}
				style:fill={reg !== undefined && !out.has(p.name) ? tone(reg) : undefined}
			/>
			<text x={p.label.x} y={p.label.y} text-anchor={p.label.anchor}>
				{#if p.label.anchor === 'end' && mark}
					<tspan
						class="mark"
						class:spilled={isSpilled}
						style:fill={reg !== undefined && !out.has(p.name) ? tone(reg) : undefined}
						>{`${mark}\u00a0`}</tspan
					>
				{/if}<tspan class="name">{p.name}</tspan>
				{#if p.label.anchor !== 'end' && mark}
					<tspan
						class="mark"
						class:spilled={isSpilled}
						style:fill={reg !== undefined && !out.has(p.name) ? tone(reg) : undefined}>{mark}</tspan
					>
				{/if}
			</text>
		</g>
	{/each}
</svg>

<style>
	.rig {
		display: block;
		width: 100%;
		height: auto;
		margin: 0 auto;
		font-family: var(--font-mono);
		font-size: 15px;
		overflow: visible;
	}
	.edge {
		stroke: var(--edge);
		stroke-width: 1.6;
	}
	.edge.faint {
		stroke: var(--dead);
		stroke-width: 1;
		stroke-dasharray: 4 4;
	}
	.edge.selected:not(.faint) {
		stroke: var(--accent);
		stroke-width: 3;
	}
	.dot {
		fill: var(--state-stroke);
		stroke: var(--surface);
		stroke-width: 1.5;
	}
	.node.faint .dot {
		fill: var(--surface);
		stroke: var(--dead);
		stroke-dasharray: 2 2;
	}
	.ring {
		fill: var(--active-soft);
		stroke: var(--active);
		stroke-width: 2.5;
	}
	.name {
		fill: var(--text);
	}
	.node.selected .name {
		fill: var(--accent);
		font-weight: 700;
	}
	.node.faint .name,
	.node.faint .mark {
		fill: var(--dead-text);
	}
	.mark {
		font-weight: 700;
	}
	.mark.spilled {
		fill: var(--reject);
	}
</style>
