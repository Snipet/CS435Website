<!--
	The activation tree so far beside the stack of activation records, at the
	step shown (Run-time Environments, slides 14–20 and 25–29). The running
	activation is marked in the tree and on top of the stack; finished ones
	are quieter. A node of the tree moves the run to that activation's call.
-->
<script lang="ts">
	import { ParseTreeView } from '$lib/components/grammar';
	import { Toggle } from '$lib/components/ui';
	import type { CallSite } from '$lib/theory/activation/check';
	import type { Run } from '$lib/theory/activation/run';
	import { stackAt } from '$lib/theory/activation/steps';
	import StackView from './StackView.svelte';
	import { treeView } from './view';

	interface Props {
		run: Run;
		sites: readonly CallSite[];
		step: number;
		/** Label the tree's nodes with their arguments. */
		args: boolean;
		/** Moves the run to a step. */
		onstep: (step: number) => void;
	}

	let { run, sites, step, args = $bindable(), onstep }: Props = $props();

	const uid = $props.id();

	const view = $derived(treeView(run, step, args));
	const ars = $derived(stackAt(run, sites, step));

	function pick(path: number[]) {
		const id = view.ids.get(path.join('.'));
		if (id !== undefined) onstep(run.activations[id].start);
	}
</script>

<div class="activations">
	<section class="tree" aria-labelledby="{uid}-tree">
		<div class="head">
			<h3 id="{uid}-tree">Activation tree</h3>
			<Toggle bind:checked={args} label="Arguments" description="f(3) rather than f" />
		</div>
		<ParseTreeView
			tree={view.tree}
			highlight={view.highlight}
			reveal={view.reveal}
			onnodeclick={pick}
			ariaLabel="Activation tree at step {step}; a node moves the run to its call"
			labelSize={17}
			maxHeight="30rem"
		/>
		<p class="legend">
			<span class="key current" aria-hidden="true"></span> running
			<span class="key matched" aria-hidden="true"></span> just returned
			<span class="key dim" aria-hidden="true">f</span> finished
		</p>
	</section>
	<section class="stack" aria-labelledby="{uid}-stack">
		<div class="head">
			<h3 id="{uid}-stack">Stack</h3>
		</div>
		<StackView {run} {ars} />
	</section>
</div>

<style>
	.activations {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
		align-items: start;
		min-width: 0;
	}
	@media (min-width: 900px) {
		.activations {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
	}
	section {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-4);
		min-height: 2.25rem;
	}
	h3 {
		margin: 0;
		font-size: var(--text-lg);
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-xs);
	}
	.key {
		display: inline-block;
		min-width: 1.1rem;
		height: 1.1rem;
		margin-left: var(--space-2);
		border-radius: 3px;
		font-family: var(--font-mono);
		line-height: 1.1rem;
		text-align: center;
	}
	.key:first-child {
		margin-left: 0;
	}
	.key.current {
		background: var(--active-soft);
		box-shadow: inset 0 -2px 0 var(--active);
	}
	.key.matched {
		background: var(--accept-soft);
		box-shadow: inset 0 -2px 0 var(--accept);
	}
	.key.dim {
		color: var(--text-3);
	}
</style>
