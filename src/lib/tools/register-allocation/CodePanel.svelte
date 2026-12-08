<!--
	Spilling and the result (Register Allocation, slides 21 and 42): the code
	each spilling round leaves for the next, with the loads and stores marked,
	and the code with registers once every temporary has one.
-->
<script lang="ts">
	import { CfgView, TacListing } from '$lib/components/cfg';
	import { Button, Callout } from '$lib/components/ui';
	import { buildCfg } from '$lib/theory/tac/blocks';
	import { registerName, type Allocation } from '$lib/theory/tac/regalloc';
	import { MAX_ROUNDS } from './model';
	import type { CfgStyleId } from './state';
	import { listText, plural, spillRounds } from './view';

	interface Props {
		allocation: Allocation;
		style: CfgStyleId;
		/** Show the coloring of a round (from 0). */
		onround: (round: number) => void;
	}

	let { allocation, style, onround }: Props = $props();

	const spills = $derived(spillRounds(allocation));
	const last = $derived(allocation.rounds[allocation.rounds.length - 1]);
	const assignment = $derived(
		Object.entries(last.coloring.registers)
			.sort(([a], [b]) => last.rig.nodes.indexOf(a) - last.rig.nodes.indexOf(b))
			.map(([t, r]) => `${t} ${registerName(r)}`)
	);
	const resultCfg = $derived(allocation.result ? buildCfg(allocation.result) : null);

	const memoryText = (slots: Record<string, string>) =>
		listText(Object.entries(slots).map(([t, slot]) => `${t} at ${slot}`));
</script>

<div class="code-panel">
	{#each spills as s (s.round)}
		<section class="round" aria-labelledby="spill-{s.round}">
			<h3 id="spill-{s.round}">Round {s.round + 1} spills {listText(s.spilled)}</h3>
			<p class="text">
				In memory: <span class="mono">{memoryText(s.slots)}</span>. Before each instruction that
				reads a spilled temporary, a load (<span class="mono"
					>{s.spilled[0]} := load {s.slots[s.spilled[0]]}</span
				>); after each that writes it, a store (<span class="mono"
					>store {s.spilled[0]}, {s.slots[s.spilled[0]]}</span
				>). {s.round + 2 <= allocation.rounds.length
					? `Round ${s.round + 2} computes the live sets, the RIG and the coloring of this code.`
					: ''}
			</p>
			<TacListing
				instrs={s.instrs}
				changed={s.inserted}
				caption="The code after round {s.round + 1}, loads and stores added"
				notes={Object.fromEntries(s.inserted.map((i) => [i, 'added']))}
				noteHeading="Change"
			/>
			{#if s.round + 1 < allocation.rounds.length}
				<div>
					<Button size="sm" variant="secondary" onclick={() => onround(s.round + 1)}
						>Coloring of round {s.round + 2}</Button
					>
				</div>
			{/if}
		</section>
	{/each}

	{#if allocation.result && resultCfg}
		<section class="round" aria-labelledby="result-heading">
			<h3 id="result-heading">The code with registers</h3>
			<p class="text">
				Under {allocation.rounds.length > 1
					? `the coloring of round ${allocation.rounds.length}`
					: 'this coloring'}
				(<span class="mono">{assignment.join(', ')}</span>) the code becomes:
			</p>
			<div class="result">
				<CfgView
					cfg={resultCfg}
					{style}
					ariaLabel="The code with registers as a control-flow graph"
				/>
				<TacListing instrs={allocation.result} caption="The code with registers" />
			</div>
		</section>
	{:else}
		<Callout tone="warn">
			<p>
				After {plural(allocation.rounds.length, 'round')} temporaries are still spilled (round {allocation
					.rounds.length} spills {listText(last.coloring.spilled)}); the allocation stops after {MAX_ROUNDS}
				rounds.
			</p>
		</Callout>
	{/if}
</div>

<style>
	.code-panel {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
		min-width: 0;
	}
	.round {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
	}
	h3 {
		margin: 0;
		font-size: var(--text-base);
	}
	.text {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
		line-height: 1.55;
	}
	.text .mono {
		color: var(--text);
	}
	.result {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
		align-items: start;
	}
	@media (min-width: 900px) {
		.result {
			grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		}
	}
</style>
