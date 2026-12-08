<!--
	The coloring heuristic step by step (Register Allocation, slides 22–42):
	each removal with the stack as the slides write it, getting stuck and the
	spill candidate, then the stack popped and each node colored or spilled.
	In the first round the next node to remove, or the spill candidate, can be
	picked.
-->
<script lang="ts">
	import { Button, Callout, StepControls, type Stepper } from '$lib/components/ui';
	import { registerName, type Coloring, type Rig } from '$lib/theory/tac/regalloc';
	import RigView from './RigView.svelte';
	import {
		choiceAt,
		frameText,
		listText,
		nodesLeft,
		plural,
		removalOrder,
		stackText,
		type ColoringFrame
	} from './view';

	interface Props {
		rig: Rig;
		coloring: Coloring;
		frames: readonly ColoringFrame[];
		stepper: Stepper;
		/** Picks are possible (the first round). */
		canChoose: boolean;
		/** The order or the spill candidates were picked (not the default rule). */
		picked: boolean;
		onchoose: (frame: number, node: string) => void;
		ondefault: () => void;
	}

	let { rig, coloring, frames, stepper, canChoose, picked, onchoose, ondefault }: Props = $props();

	const index = $derived(stepper.index);
	const frame = $derived(frames[index]);
	const caption = $derived(frameText(rig, coloring, frames, index));
	const left = $derived(nodesLeft(rig, frame));
	const choice = $derived(canChoose ? choiceAt(rig, coloring, frames, index) : null);
	const order = $derived(removalOrder(coloring));
	const colored = $derived(
		coloring.color.map((s) =>
			s.kind === 'color' ? `${s.node} ${registerName(s.register)}` : `${s.node} spilled`
		)
	);
	const k = $derived(coloring.k);
</script>

<div class="coloring">
	<p class="rule">
		Pick a node with fewer than k = {k} neighbors, put it on the stack and remove it from the RIG; when
		every node left has {k} or more, pick one as a candidate for spilling. Then pop the stack and give
		each node the first register its colored neighbors do not use.
		{#if !picked || !canChoose}
			Order here: the node with the fewest neighbors first (ties by name); the candidate for
			spilling is the one with the most neighbors.
		{/if}
	</p>

	{#if canChoose && coloring.ignored.length}
		<Callout tone="warn">
			<p>
				The order given is not followed from {coloring.ignored[0]}: it had {k} or more neighbors when
				its turn came. The steps from there take the node with the fewest neighbors. Not followed: {coloring.ignored.join(
					', '
				)}.
			</p>
		</Callout>
	{/if}

	<StepControls {stepper} noun="Step" ariaLabel="Coloring steps">
		{#snippet label()}{caption}{/snippet}
	</StepControls>

	<div class="grid">
		<div class="drawing">
			<RigView
				{rig}
				faint={frame.stack}
				registers={frame.registers}
				spilled={frame.spilled}
				current={frame.node}
			/>
		</div>
		<div class="side">
			<p class="stack mono">
				{stackText(frame.stack)}<span class="visually-hidden">, top first</span>
			</p>
			{#if left.length}
				<p class="left">
					In the graph:
					{#each left as x, i (x.node)}{i ? ', ' : ''}<span class="mono" class:many={x.degree >= k}
							>{x.node}</span
						>&nbsp;{x.degree}{/each}
					<span class="unit">(neighbors left)</span>
				</p>
			{/if}
			{#if choice}
				<div
					class="choice"
					role="group"
					aria-label={choice.kind === 'remove' ? 'Remove next' : 'Candidate for spilling'}
				>
					<p class="choice-head">
						{choice.kind === 'remove'
							? `Remove next (fewer than ${k} neighbors):`
							: 'Candidate for spilling:'}
					</p>
					<div class="options">
						{#each choice.options as o (o.node)}
							<button
								type="button"
								class="option"
								class:next={o.node === choice.next}
								onclick={() => onchoose(index, o.node)}
							>
								<span class="mono">{o.node}</span>
								<span class="deg"
									>{plural(o.degree, 'neighbor')}{o.node === choice.next ? ' · next' : ''}</span
								>
							</button>
						{/each}
					</div>
				</div>
			{:else if !canChoose && frame.phase === 'simplify' && left.length}
				<p class="note">Nodes are picked by hand in round 1 only.</p>
			{/if}
			{#if picked && canChoose}
				<div>
					<Button size="sm" variant="secondary" onclick={ondefault}
						>Back to the default order</Button
					>
				</div>
			{/if}
		</div>
	</div>

	<dl class="summary">
		<div>
			<dt>Removal order</dt>
			<dd class="mono">{order.join(', ') || '—'}</dd>
		</div>
		<div>
			<dt>Registers</dt>
			<dd class="mono">
				{#each colored as c, i (c)}{i ? ', ' : ''}<span class="pair">{c}</span>{:else}—{/each}
			</dd>
		</div>
	</dl>
	{#if coloring.spilled.length}
		<p class="spilled-line">
			Spilled: <span class="mono">{listText(coloring.spilled)}</span>. The Code view shows the loads
			and stores, and the next round colors that code.
		</p>
	{/if}
</div>

<style>
	.coloring {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-width: 0;
	}
	.rule,
	.note,
	.spilled-line {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
		line-height: 1.55;
	}
	.grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4) var(--space-5);
		align-items: start;
	}
	@media (min-width: 900px) {
		.grid {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
	}
	.drawing,
	.side {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
	}
	.stack {
		margin: 0;
		font-size: var(--text-lg);
		overflow-wrap: anywhere;
	}
	.left {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
		line-height: 1.7;
	}
	.left .mono {
		color: var(--text);
	}
	.left .many {
		color: var(--reject);
	}
	.unit {
		color: var(--text-3);
	}
	.choice {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	.choice-head {
		margin: 0;
		font-size: var(--text-sm);
		font-weight: 600;
	}
	.options {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.option {
		display: inline-flex;
		align-items: baseline;
		gap: var(--space-2);
		padding: 4px 10px;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius);
		background: var(--surface);
		cursor: pointer;
	}
	.option:hover {
		border-color: var(--accent);
	}
	.option.next {
		border-color: var(--accent);
		background: var(--accent-soft);
	}
	.option .mono {
		font-weight: 600;
	}
	.deg {
		color: var(--text-2);
		font-size: var(--text-xs);
	}
	.summary {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2) var(--space-6);
		margin: 0;
		font-size: var(--text-sm);
	}
	.summary div {
		display: flex;
		gap: var(--space-2);
		min-width: 0;
	}
	.summary dt {
		color: var(--text-2);
	}
	.summary dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.pair {
		white-space: nowrap;
	}
</style>
