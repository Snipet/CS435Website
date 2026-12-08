<script lang="ts">
	import { untrack } from 'svelte';
	import {
		Callout,
		CodeEditor,
		Icon,
		Panel,
		PresetMenu,
		SegmentedControl,
		Stepper,
		Tabs,
		ToolPage,
		type Preset
	} from '$lib/components/ui';
	import SlidePresetNote from '$lib/components/ui/SlidePresetNote.svelte';
	import { analyze, type Analysis } from '$lib/theory/scope/analyze';
	import { runDynamic } from '$lib/theory/scope/dynamic';
	import type { Rules } from '$lib/theory/scope/types';
	import { tool } from '$lib/tools/catalog/symbol-table';
	import { highlightProgram } from '$lib/tools/symbol-table/highlight';
	import {
		DEFAULT_PRESET_ID,
		presetFor,
		presetState,
		presets,
		type SymbolTablePresetValue
	} from '$lib/tools/symbol-table/presets';
	import ScopingPanel from '$lib/tools/symbol-table/ScopingPanel.svelte';
	import {
		DEFAULT_STATE,
		isSymbolTableHash,
		stateFromHash,
		type ImplId,
		type SymbolTableState,
		type ViewId
	} from '$lib/tools/symbol-table/state';
	import SymbolsPanel from '$lib/tools/symbol-table/SymbolsPanel.svelte';
	import TypesPanel from '$lib/tools/symbol-table/TypesPanel.svelte';
	import { sameResolveStep, sameTypeStep } from '$lib/tools/symbol-table/view';
	import { syncToHash } from '$lib/url-state';

	let form = $state<SymbolTableState>({ ...DEFAULT_STATE });
	/** The preset loaded last, shown for as long as the program is its program. */
	let loaded = $state<string | null>(DEFAULT_PRESET_ID);

	function load(state: SymbolTableState, preset: string | null) {
		pause();
		Object.assign(form, state);
		loaded = preset ?? presetFor(form)?.id ?? null;
	}

	syncToHash(() => form, {
		validate: isSymbolTableHash,
		onLoad: (value) => load(stateFromHash(value), null)
	});

	const analysis = $derived(analyze(form.source, { rules: form.rules }));

	/** The last analysis of a program without syntax errors, shown while the program has some. */
	let kept: Analysis | null = null;
	const shown = $derived.by(() => {
		if (analysis.program) kept = analysis;
		return kept;
	});
	const stale = $derived(shown !== null && shown !== analysis);

	const res = $derived(shown?.resolution ?? null);
	const types = $derived(shown?.types ?? null);
	const run = $derived(
		shown?.program && shown.resolution
			? runDynamic(shown.program, shown.resolution, shown.source)
			: null
	);

	const total1 = $derived(res?.steps.length ?? 0);
	const total2 = $derived(types?.steps.length ?? 0);
	const total3 = $derived(run?.events.length ?? 0);

	const lastOf = (n: number) => Math.max(0, n - 1);
	const symbolStepper = new Stepper(() => total1, {
		index: untrack(() => form.step ?? lastOf(total1))
	});
	const typeStepper = new Stepper(() => total2, {
		index: untrack(() => form.typeStep ?? lastOf(total2))
	});
	const runStepper = new Stepper(() => total3, {
		index: untrack(() => form.runStep ?? lastOf(total3))
	});

	// The steps in the form (null = the last) drive the steppers…
	$effect(() => {
		const at = form.step ?? lastOf(total1);
		untrack(() => symbolStepper.set(at));
	});
	$effect(() => {
		const at = form.typeStep ?? lastOf(total2);
		untrack(() => typeStepper.set(at));
	});
	$effect(() => {
		const at = form.runStep ?? lastOf(total3);
		untrack(() => runStepper.set(at));
	});
	// …and the steppers write back where they are, for the share link.
	const linkStep = (i: number, total: number) => (total === 0 || i >= total - 1 ? null : i);
	$effect(() => {
		const next = linkStep(symbolStepper.index, total1);
		untrack(() => {
			if (form.step !== next) form.step = next;
		});
	});
	$effect(() => {
		const next = linkStep(typeStepper.index, total2);
		untrack(() => {
			if (form.typeStep !== next) form.typeStep = next;
		});
	});
	$effect(() => {
		const next = linkStep(runStepper.index, total3);
		untrack(() => {
			if (form.runStep !== next) form.runStep = next;
		});
	});

	function pause() {
		symbolStepper.pause();
		typeStepper.pause();
		runStepper.pause();
	}

	/** An edit shows the end of each trace of the new program. */
	function edited() {
		pause();
		form.step = null;
		form.typeStep = null;
		form.runStep = null;
	}

	/** Other rules keep the step on the same declaration, use, scope or expression. */
	function setRules(rules: Rules) {
		if (rules === form.rules) return;
		pause();
		const before = shown;
		const after = analyze(form.source, { rules });
		if (before?.resolution && after.resolution && before.types && after.types) {
			form.step = sameResolveStep(before.resolution.steps, form.step, after.resolution.steps);
			form.typeStep = sameTypeStep(before.types.steps, form.typeStep, after.types.steps);
		}
		form.runStep = null;
		form.rules = rules;
	}

	const preset = $derived(presetFor(form, loaded));

	function loadPreset(p: Preset<SymbolTablePresetValue>) {
		load(presetState(p), p.id);
	}

	const RULES: { value: Rules; label: string; title: string }[] = [
		{
			value: 'c',
			label: 'C- and C++',
			title: 'One name per scope, declared before use; parameters share the scope of the body'
		},
		{
			value: 'java',
			label: 'Java',
			title:
				'Variables, methods and types in separate namespaces; no inner variable of the same name in a method'
		}
	];

	const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
	const errors1 = $derived(res?.diagnostics.filter((d) => d.severity === 'error').length ?? 0);
	const errors2 = $derived(types?.diagnostics.filter((d) => d.severity === 'error').length ?? 0);
	const warnings = $derived(
		(res?.diagnostics ?? [])
			.concat(types?.diagnostics ?? [])
			.filter((d) => d.severity === 'warning').length
	);

	const outcomeLine = $derived.by(() => {
		if (!res || !types) return '';
		const parts = [
			`Phase 1: ${count(total1, 'step')}, ${count(errors1, 'error')}`,
			`phase 2: ${count(total2, 'step')}, ${count(errors2, 'error')}${warnings ? `, ${count(warnings, 'warning')}` : ''}`
		];
		return `${parts.join('; ')}.`;
	});

	const TABS = $derived<{ id: ViewId; label: string; badge?: number }[]>([
		{ id: 'symbols', label: 'Phase 1: symbols', badge: errors1 || undefined },
		{ id: 'types', label: 'Phase 2: types', badge: errors2 || undefined },
		{ id: 'scoping', label: 'Static vs dynamic' }
	]);

	function setImpl(impl: ImplId) {
		form.impl = impl;
	}
</script>

<ToolPage {tool}>
	{#snippet actions()}
		<PresetMenu {presets} selected={preset?.id ?? null} onselect={loadPreset} align="end" />
	{/snippet}

	<Panel>
		<div class={['input-grid', { 'has-note': !!preset }]}>
			<div class="input-main">
				<CodeEditor
					label="Program"
					bind:value={form.source}
					oninput={edited}
					language="c"
					highlight={highlightProgram}
					diagnostics={analysis.diagnostics}
					minRows={6}
					maxRows={18}
					placeholder={'int x;\nvoid f (int a) { x = a; }'}
				/>
				<SegmentedControl
					options={RULES}
					value={form.rules}
					label="Rules"
					showLabel
					size="sm"
					onchange={setRules}
				/>
			</div>
			{#if preset}
				<div class="preset-note"><SlidePresetNote {preset} /></div>
			{/if}
		</div>
	</Panel>

	{#if shown && res && types}
		<div class={['results', { 'stale-data': stale }]}>
			<div class="status-line">
				<p class={['outcome', { bad: errors1 + errors2 > 0 }]}>{outcomeLine}</p>
				{#if stale}
					<p class="stale-note" role="status">
						<Icon name="info" size={16} />
						<span>Showing the last program without syntax errors.</span>
					</p>
				{/if}
			</div>

			<Panel>
				<Tabs tabs={TABS} bind:value={form.view} label="Phases of the analysis" onchange={pause}>
					{#snippet children(id)}
						{#if id === 'types'}
							<TypesPanel {types} source={shown.source} stepper={typeStepper} />
						{:else if id === 'scoping'}
							{#if run}
								<ScopingPanel {run} {res} source={shown.source} stepper={runStepper} />
							{/if}
						{:else}
							<SymbolsPanel
								{res}
								source={shown.source}
								stepper={symbolStepper}
								impl={form.impl}
								onimpl={setImpl}
							/>
						{/if}
					{/snippet}
				</Tabs>
			</Panel>
		</div>
	{:else}
		<Callout tone="info">
			<p>The analysis runs when the program has no syntax errors.</p>
		</Callout>
	{/if}
</ToolPage>

<style>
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
		gap: var(--space-4);
		min-width: 0;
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
	.results {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-width: 0;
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
	.outcome.bad {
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
</style>
