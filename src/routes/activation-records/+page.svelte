<script lang="ts">
	import { untrack } from 'svelte';
	import {
		Callout,
		CodeEditor,
		Icon,
		Panel,
		PresetMenu,
		StepControls,
		Stepper,
		Tabs,
		ToolPage,
		type Preset
	} from '$lib/components/ui';
	import { analyzeProgram, type Analysis } from '$lib/theory/activation/analyze';
	import { describeStep, liveAt, activationLabel } from '$lib/theory/activation/steps';
	import ActivationsView from '$lib/tools/activation-records/ActivationsView.svelte';
	import AlignmentView from '$lib/tools/activation-records/AlignmentView.svelte';
	import CallSites from '$lib/tools/activation-records/CallSites.svelte';
	import LifetimeChart from '$lib/tools/activation-records/LifetimeChart.svelte';
	import MemoryView from '$lib/tools/activation-records/MemoryView.svelte';
	import PresetNote from '$lib/tools/activation-records/PresetNote.svelte';
	import {
		DEFAULT_PRESET_ID,
		alignmentPreset,
		presetState,
		presets,
		programPreset,
		type ActivationPresetValue
	} from '$lib/tools/activation-records/presets';
	import {
		DEFAULT_STATE,
		isActivationHash,
		stateFromHash,
		type ActivationState
	} from '$lib/tools/activation-records/state';
	import { highlightSource, outcomeLine, siteAt } from '$lib/tools/activation-records/view';
	import { tool } from '$lib/tools/catalog/activation-records';
	import { syncToHash } from '$lib/url-state';

	let form = $state<ActivationState>({ ...DEFAULT_STATE });
	/** The preset loaded last, shown for as long as it fits the state. */
	let loaded = $state<string | null>(DEFAULT_PRESET_ID);

	function load(state: ActivationState, preset: string | null) {
		stepper.pause();
		Object.assign(form, state);
		loaded = preset;
	}

	syncToHash(() => form, {
		validate: isActivationHash,
		onLoad: (value) => load(stateFromHash(value), null)
	});

	// Reading and running the program follows every keystroke (a run makes at most 1000 calls).
	const analysis = $derived(analyzeProgram(form.source));
	/** The last program without errors, shown (dimmed) while the one on the page has errors. */
	let lastGood: Analysis | null = null;
	const shown = $derived.by(() => {
		if (analysis.run) lastGood = analysis;
		return lastGood;
	});
	const stale = $derived(shown !== null && shown !== analysis);
	const run = $derived(shown?.run ?? null);
	const total = $derived(run?.events.length ?? 0);

	const stepper = new Stepper(() => total, {
		index: untrack(() => form.step ?? Math.max(0, total - 1))
	});
	// form.step (null = the last) drives the stepper…
	$effect(() => {
		const at = form.step === null ? total - 1 : form.step;
		if (total > 0) untrack(() => stepper.set(at));
	});
	// …and the stepper writes back where it is, for the share link.
	$effect(() => {
		const i = stepper.index;
		const n = total;
		if (n <= 0 || stale) return;
		const next = i >= n - 1 ? null : i;
		untrack(() => {
			if (form.step !== next) form.step = next;
		});
	});
	const step = $derived(stepper.index);

	const site = $derived(run ? siteAt(run, step) : null);
	const mark = $derived(
		!stale && site !== null && shown ? (shown.sites[site]?.span ?? null) : null
	);
	const highlight = $derived((text: string) => highlightSource(text, mark));

	const program = $derived(programPreset(form, loaded));
	const aligned = $derived(alignmentPreset(form, loaded));
	const selected = $derived((form.tab === 'alignment' ? aligned : program)?.id ?? null);

	function loadPreset(p: Preset<ActivationPresetValue>) {
		load(presetState(p, form), p.id);
	}

	const stackLabels = $derived(
		run ? liveAt(run, step).map((id) => activationLabel(run.activations[id])) : []
	);
	const methods = $derived(shown?.program?.methods.map((m) => m.name) ?? []);

	const TABS = [
		{ id: 'activations', label: 'Activations' },
		{ id: 'lifetimes', label: 'Lifetimes' },
		{ id: 'memory', label: 'Memory layout' },
		{ id: 'alignment', label: 'Alignment' }
	];

	const PLACEHOLDER = 'Class Main {\n  g() : Int { 1 };\n  main(): Int { g() };\n}';
</script>

<ToolPage {tool}>
	{#snippet actions()}
		<PresetMenu {presets} {selected} onselect={loadPreset} align="end" />
	{/snippet}

	<Tabs tabs={TABS} bind:value={form.tab} label="Views" onchange={() => stepper.pause()}>
		{#snippet children(id)}
			{#if id === 'alignment'}
				<Panel>
					<AlignmentView bind:data={form.data} bind:word={form.word} preset={aligned} />
				</Panel>
			{:else}
				<div class="tab-body">
					<Panel>
						<div class={['input-grid', { 'has-note': !!program }]}>
							<div class="input-main">
								<CodeEditor
									label="Program"
									bind:value={form.source}
									diagnostics={analysis.diagnostics}
									{highlight}
									language="cool"
									minRows={5}
									maxRows={16}
									wrap={false}
									placeholder={PLACEHOLDER}
								/>
								<p class="hint">
									Methods with typed parameters (Int, Bool) and integer expressions: calls,
									<code>if … then … else … fi</code>, blocks <code>{'{ e; e; }'}</code>,
									<code>+ - *</code>, <code>= &lt; &lt;=</code>. A marker such as
									<code>(*)</code> after a call names its return address.
								</p>
								{#if shown && !stale}
									<CallSites sites={shown.sites} current={site} />
								{/if}
							</div>
							{#if program}
								<div class="preset-note"><PresetNote preset={program} /></div>
							{/if}
						</div>
					</Panel>

					{#if run && shown}
						<div class={['results', { 'stale-data': stale }]} aria-busy={stale}>
							<div class="status-line">
								<p class={['outcome', run.outcome]}>{outcomeLine(run)}</p>
								{#if stale}
									<p class="stale-note" role="status">
										<Icon name="info" size={16} />
										<span>Showing the run of the last program without errors.</span>
									</p>
								{/if}
							</div>
							<Panel>
								<div class="view">
									<StepControls
										{stepper}
										ariaLabel="Steps of the run"
										counter={(i, n) => `Step ${i} of ${n - 1}`}
									>
										{#snippet label(i: number)}
											<p class="why">{describeStep(run, shown.sites, i)}</p>
										{/snippet}
									</StepControls>
									{#if id === 'activations'}
										<ActivationsView
											{run}
											sites={shown.sites}
											{step}
											bind:args={form.args}
											onstep={(s) => stepper.set(s)}
										/>
									{:else if id === 'lifetimes'}
										<LifetimeChart {run} {step} />
										<p class="note">
											A row per activation in the order of the calls, indented by its depth in the
											activation tree; a bar from the step of its call to the step of its return.
											The bars of the activations live at the step shown are colored, the running
											one in amber.
										</p>
									{:else}
										<MemoryView bind:layout={form.layout} stack={stackLabels} {methods} />
									{/if}
								</div>
							</Panel>
						</div>
					{:else}
						<Callout tone="info">
							<p>The program runs once it has no errors.</p>
						</Callout>
					{/if}
				</div>
			{/if}
		{/snippet}
	</Tabs>
</ToolPage>

<style>
	.tab-body,
	.results {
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
	.input-main {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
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
	.status-line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		min-height: 1.5rem;
	}
	.outcome {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
		font-weight: 500;
	}
	.outcome.returned {
		color: var(--accept);
	}
	.outcome.stopped {
		color: var(--reject);
	}
	.stale-note {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
	}
	.stale-note :global(.icon) {
		flex: none;
		color: var(--info);
	}
	.view {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-width: 0;
	}
	.why {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
		line-height: 1.5;
	}
	.note {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
	}
	/* The call site of the step shown, in the editor. */
	:global(.ar-site) {
		background: var(--active-soft);
		box-shadow: inset 0 -2px 0 var(--active);
		border-radius: 2px;
	}
</style>
