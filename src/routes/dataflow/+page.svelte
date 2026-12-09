<script lang="ts">
	import { untrack } from 'svelte';
	import {
		CfgView,
		MAX_INSTRUCTIONS,
		TacListing,
		badNames,
		highlightTac,
		readCode,
		readNames
	} from '$lib/components/cfg';
	import {
		Button,
		Callout,
		CodeEditor,
		Panel,
		PresetMenu,
		SegmentedControl,
		Select,
		StepControls,
		Stepper,
		TextField,
		Toggle,
		ToolPage,
		type Preset
	} from '$lib/components/ui';
	import SlidePresetNote from '$lib/components/ui/SlidePresetNote.svelte';
	import { applyConstants, constantPropagation, constPropAt } from '$lib/theory/tac/constprop';
	import { formatLiveSet, livenessAt } from '$lib/theory/tac/liveness';
	import { printInstr, printTac } from '$lib/theory/tac/parse';
	import { tool } from '$lib/tools/catalog/dataflow';
	import {
		CONSTANT_RULES,
		LIVENESS_RULES,
		constantsModel,
		constantsStep,
		describeConstantsStep,
		describeLivenessStep,
		livenessModel,
		livenessStep
	} from '$lib/tools/dataflow/model';
	import {
		DEFAULT_PRESET_ID,
		presetFor,
		presetState,
		presets,
		type DataflowPresetValue
	} from '$lib/tools/dataflow/presets';
	import {
		DEFAULT_STATE,
		isDataflowHash,
		stateFromHash,
		type Analysis,
		type DataflowHash,
		type DataflowState
	} from '$lib/tools/dataflow/state';
	import { toolLink } from '$lib/tools/links';
	import { toolBySlug } from '$lib/tools/registry';
	import { syncToHash } from '$lib/url-state';

	let form = $state<DataflowState>({ ...DEFAULT_STATE });
	let loaded = $state<string | null>(DEFAULT_PRESET_ID);
	let liveText = $state('');

	function load(state: DataflowState, preset: string | null) {
		stepper.pause();
		Object.assign(form, state);
		liveText = state.live?.join(' ') ?? '';
		loaded = preset ?? presetFor(form)?.id ?? null;
	}

	syncToHash<DataflowHash>(() => form, {
		validate: isDataflowHash,
		onLoad: (value) => load(stateFromHash(value), null)
	});

	const read = $derived(readCode(form.code));
	const instrs = $derived(read.instrs);
	const constants = $derived(
		instrs && form.analysis === 'constants' ? constantsModel(instrs, form.variable) : null
	);
	const live = $derived(
		instrs && form.analysis === 'liveness' ? livenessModel(instrs, form.live) : null
	);
	const total = $derived(
		(constants ? constants.cp.steps.length : live ? live.live.steps.length : 0) + 1
	);

	const stepper = new Stepper(() => total, { index: untrack(() => form.step ?? total - 1) });
	$effect(() => {
		const at = form.step ?? total - 1;
		untrack(() => stepper.set(at));
	});
	$effect(() => {
		const i = stepper.index;
		const last = total - 1;
		untrack(() => {
			const next = i >= last ? null : i;
			if (form.step !== next) form.step = next;
		});
	});

	const view = $derived(
		constants
			? constantsStep(constants, stepper.index)
			: live
				? livenessStep(live, stepper.index)
				: null
	);
	const atEnd = $derived(stepper.index >= total - 1);

	// Values at the step shown, for the table.
	const rows = $derived.by(() => {
		if (!instrs) return [];
		if (constants) {
			const at = constPropAt(constants.cp, stepper.index);
			const x = constants.variable;
			return constants.cp.flow.stmts.map((i, k) => ({
				index: i,
				text: printInstr(instrs[i]),
				in: String(at.in[k][x]),
				out: String(at.out[k][x])
			}));
		}
		if (live) {
			const at = livenessAt(live.live, stepper.index);
			return live.live.flow.stmts.map((i, k) => ({
				index: i,
				text: printInstr(instrs[i]),
				in: formatLiveSet(at.in[k]),
				out: formatLiveSet(at.out[k])
			}));
		}
		return [];
	});

	// Using the information: constants in place (all variables at once), dead assignments.
	const replaced = $derived(
		instrs && form.analysis === 'constants'
			? applyConstants(instrs, constantPropagation(instrs))
			: null
	);

	function edited() {
		stepper.pause();
		form.step = null;
	}
	function setAnalysis(a: Analysis) {
		stepper.pause();
		form.analysis = a;
		form.step = null;
	}
	function setVariable(v: string) {
		form.variable = v;
		form.step = null;
	}
	const liveError = $derived.by(() => {
		const bad = badNames(readNames(liveText));
		return bad.length ? `Not a name: ${bad.join(', ')}` : undefined;
	});
	function setLiveText(text: string) {
		liveText = text;
		const names = readNames(text);
		if (!badNames(names).length) form.live = names;
		form.step = null;
	}
	function setEveryLive(every: boolean) {
		form.live = every ? null : readNames(liveText);
		form.step = null;
	}
	/** Liveness on the code with the constants in place (Global Optimizations, slide 42). */
	function livenessOfReplaced() {
		if (!replaced) return;
		load({ ...form, code: printTac(replaced.instrs), analysis: 'liveness', step: null }, null);
	}
	function deleteDead() {
		if (!instrs || !live) return;
		const gone = new Set(live.dead);
		load({ ...form, code: printTac(instrs.filter((_, i) => !gone.has(i))), step: null }, null);
	}

	const preset = $derived(presetFor(form, loaded));
	function loadPreset(p: Preset<DataflowPresetValue>) {
		load(presetState(p), p.id);
	}

	const openIn = $derived(
		instrs
			? (['local-opt', 'register-allocation'] as const).flatMap((slug) => {
					const title = toolBySlug(slug)?.title;
					const state = form.live ? { code: form.code, live: form.live } : { code: form.code };
					const href = toolLink(slug, state);
					return title && href ? [{ title, href }] : [];
				})
			: []
	);

	const ANALYSES = [
		{ value: 'constants', label: 'Constant propagation' },
		{ value: 'liveness', label: 'Liveness' }
	] as const;
	const STYLES = [
		{ value: 'slide', label: 'As on the slides' },
		{ value: 'code', label: 'Every instruction' }
	] as const;
	const rulesShown = $derived(form.analysis === 'constants' ? CONSTANT_RULES : LIVENESS_RULES);
</script>

<ToolPage {tool}>
	{#snippet actions()}
		<PresetMenu {presets} selected={preset?.id ?? null} onselect={loadPreset} align="end" />
	{/snippet}

	<Panel>
		<div class={['input-grid', { 'has-note': !!preset }]}>
			<div class="input-main">
				<CodeEditor
					label="Three-address code"
					bind:value={form.code}
					oninput={edited}
					highlight={highlightTac}
					diagnostics={read.diagnostics}
					minRows={4}
					maxRows={16}
					placeholder="X := 3"
				/>
				<SegmentedControl
					options={ANALYSES}
					value={form.analysis}
					onchange={setAnalysis}
					label="Analysis"
					showLabel
				/>
				{#if form.analysis === 'liveness'}
					<div class="live">
						<Toggle
							checked={form.live === null}
							label="Every variable is live at the exit"
							onchange={setEveryLive}
						/>
						{#if form.live !== null}
							<TextField
								label="Live at the exit"
								description="Names separated by spaces; none: nothing is used after the code."
								mono
								value={liveText}
								oninput={(e) => setLiveText(e.currentTarget.value)}
								error={liveError}
								spellcheck="false"
								autocapitalize="off"
							/>
						{/if}
					</div>
				{:else if constants && constants.vars.length > 1}
					<Select
						label="Variable"
						options={constants.vars.map((v) => ({ value: v, label: v }))}
						value={constants.variable}
						onchange={setVariable}
					/>
				{/if}
			</div>
			{#if preset}
				<div class="preset-note"><SlidePresetNote {preset} /></div>
			{/if}
		</div>
	</Panel>

	{#if !instrs}
		<Callout tone={read.tooLong ? 'warn' : 'info'}>
			<p>
				{read.tooLong
					? `The code has more than ${MAX_INSTRUCTIONS} instructions.`
					: 'The analysis runs once the code has no errors.'}
			</p>
		</Callout>
	{:else if form.analysis === 'constants' && !constants}
		<Callout tone="info"><p>The code has no variables to analyze.</p></Callout>
	{:else if view}
		<Panel>
			<div class="step-area">
				<StepControls
					{stepper}
					noun="Update"
					counter={(i, n) =>
						i === 0
							? `Starting values (${n - 1} ${n - 1 === 1 ? 'update' : 'updates'})`
							: `Update ${i} of ${n - 1}`}
				>
					{#snippet label(i)}
						{constants
							? describeConstantsStep(constants, instrs, i)
							: live
								? describeLivenessStep(live, instrs, i)
								: ''}
					{/snippet}
				</StepControls>
				{#if atEnd}
					<p class="done">
						Every statement satisfies rules {form.analysis === 'constants' ? '1–8' : '1–4'}: the
						analysis is done.
						{#if form.analysis === 'liveness' && live}
							{live.live.passes} passes from the last statement to the first.
						{:else if constants}
							{constants.cp.passes} passes from the first statement to the last.
						{/if}
					</p>
				{/if}
			</div>
			<div class="analysis-grid">
				<div class="graph">
					<SegmentedControl
						options={STYLES}
						bind:value={form.style}
						label="Show in the blocks"
						size="sm"
					/>
					<CfgView
						cfg={(constants?.cfg ?? live?.cfg)!}
						style={form.style}
						notes={view.notes}
						emphasize={view.emphasize}
						current={view.current === null ? [] : [view.current]}
						struck={atEnd && live ? live.dead : []}
					/>
				</div>
				<div class="side">
					<!-- A table that scrolls sideways is reached by keyboard to do so. -->
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<div class="values-scroll" role="region" aria-label="Table of values" tabindex="0">
						<table class="values">
							<caption class="visually-hidden">
								{form.analysis === 'constants'
									? `Values of ${constants?.variable} before and after each statement`
									: 'Live variables before and after each statement'}
							</caption>
							<thead>
								<tr>
									<th scope="col">Statement s</th>
									<th scope="col">
										{form.analysis === 'constants' ? `C(${constants?.variable}, s, in)` : 'in'}
									</th>
									<th scope="col">
										{form.analysis === 'constants' ? `C(${constants?.variable}, s, out)` : 'out'}
									</th>
								</tr>
							</thead>
							<tbody>
								{#each rows as r (r.index)}
									<tr class:current={view.current === r.index}>
										<td><code>{r.text}</code></td>
										<td class="mono">{r.in}</td>
										<td class="mono">{r.out}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
					<div class="rules" role="group" aria-label="Rules">
						<h3>Rules</h3>
						<ol>
							{#each rulesShown as r (r.rule)}
								<li class:used={view.rules.includes(Number(r.rule))} value={Number(r.rule)}>
									{r.text}
								</li>
							{/each}
						</ol>
					</div>
				</div>
			</div>
		</Panel>

		{#if replaced && atEnd}
			<Panel title="Using the information" level={2}>
				{#if replaced.changed.length}
					<p class="lead">
						Each use of a variable whose value is a constant just before the statement, replaced by
						the constant:
					</p>
					<TacListing
						instrs={replaced.instrs}
						caption="The code with constants in place"
						changed={replaced.changed}
					/>
					<Button size="sm" variant="secondary" onclick={livenessOfReplaced}
						>Find dead code in this code</Button
					>
				{:else}
					<p class="lead">No use of a variable has a constant value: the code stays as it is.</p>
				{/if}
			</Panel>
		{:else if live && atEnd}
			<Panel title="Dead code" level={2}>
				{#if live.dead.length}
					<p class="lead">
						A statement x := … is dead code if x is dead after the assignment:
						{#each live.dead as i, n (i)}{n > 0 ? ', ' : ''}<code>{printInstr(instrs[i])}</code
							>{/each}.
					</p>
					<Button size="sm" variant="secondary" onclick={deleteDead}>Delete them</Button>
				{:else}
					<p class="lead">Every assignment is live after it: there is no dead code.</p>
				{/if}
			</Panel>
		{/if}
		{#if openIn.length}
			<p class="open-in">
				Open the code in
				{#each openIn as link, i (link.href)}
					{i > 0 ? ' or ' : ''}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- toolLink resolves the path (toolHref) -->
					<a href={link.href}>{link.title}</a>
				{/each}
			</p>
		{/if}
	{/if}
</ToolPage>

<style>
	.input-grid {
		display: grid;
		gap: var(--space-5);
	}
	@media (min-width: 900px) {
		.input-grid.has-note {
			grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		}
	}
	.input-main,
	.live {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
		align-items: stretch;
	}
	.step-area {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		margin-bottom: var(--space-4);
	}
	.done,
	.lead {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
	}
	.lead {
		margin-bottom: var(--space-3);
	}
	.analysis-grid {
		display: grid;
		gap: var(--space-5);
	}
	@media (min-width: 1000px) {
		.analysis-grid {
			grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		}
	}
	.graph,
	.side {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
		align-items: flex-start;
	}
	.side {
		align-items: stretch;
	}
	.values-scroll {
		overflow-x: auto;
		max-width: 100%;
	}
	.values {
		border-collapse: collapse;
		font-size: var(--text-sm);
		width: 100%;
	}
	.values th,
	.values td {
		text-align: left;
		padding: 2px var(--space-2);
		border-bottom: 1px solid var(--border);
		white-space: nowrap;
	}
	.values th {
		color: var(--text-2);
		font-weight: 600;
		font-family: var(--font-mono);
		font-size: var(--text-xs);
	}
	.values tr.current td {
		background: var(--active-soft);
	}
	.mono {
		font-family: var(--font-mono);
	}
	.rules h3 {
		margin: 0 0 var(--space-2);
		font-size: var(--text-sm);
		color: var(--text-2);
	}
	.rules ol {
		margin: 0;
		padding-left: 1.75em;
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.rules li {
		padding: 1px var(--space-1);
		border-radius: var(--radius-sm);
	}
	.rules li.used {
		background: var(--active-soft);
		color: var(--active-text);
		font-weight: 600;
	}
	.open-in {
		margin: 0;
		font-size: var(--text-sm);
	}
</style>
