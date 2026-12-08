<script lang="ts">
	import { untrack } from 'svelte';
	import { highlightTac } from '$lib/components/cfg';
	import {
		Callout,
		CodeEditor,
		NumberField,
		Panel,
		PresetMenu,
		SegmentedControl,
		Stepper,
		Tabs,
		TextField,
		Toggle,
		ToolPage,
		type Preset
	} from '$lib/components/ui';
	import SlidePresetNote from '$lib/components/ui/SlidePresetNote.svelte';
	import { formatLiveSet } from '$lib/theory/tac/liveness';
	import { tool } from '$lib/tools/catalog/register-allocation';
	import CodePanel from '$lib/tools/register-allocation/CodePanel.svelte';
	import ColoringPanel from '$lib/tools/register-allocation/ColoringPanel.svelte';
	import { openInLinks } from '$lib/tools/register-allocation/links';
	import LivenessPanel from '$lib/tools/register-allocation/LivenessPanel.svelte';
	import MemoryPanel from '$lib/tools/register-allocation/MemoryPanel.svelte';
	import { computeAllocation, liveText, parseLiveText } from '$lib/tools/register-allocation/model';
	import {
		DEFAULT_PRESET_ID,
		presetFor,
		presetState,
		presets,
		type RegisterAllocationPresetValue
	} from '$lib/tools/register-allocation/presets';
	import RigPanel from '$lib/tools/register-allocation/RigPanel.svelte';
	import {
		DEFAULT_STATE,
		MAX_K,
		isRegisterAllocationHash,
		stateFromHash,
		type RegisterAllocationState,
		type ViewId
	} from '$lib/tools/register-allocation/state';
	import {
		chooseAt,
		coloringFrames,
		listText,
		summaryText
	} from '$lib/tools/register-allocation/view';
	import { syncToHash } from '$lib/url-state';

	let form = $state<RegisterAllocationState>({ ...DEFAULT_STATE });
	/** The preset loaded last, shown for as long as it fits the state. */
	let loaded = $state<string | null>(DEFAULT_PRESET_ID);
	/** The text of the "live at the end" field (form.live holds its names). */
	let liveField = $state(liveText(DEFAULT_STATE.live ?? []));

	function load(state: RegisterAllocationState, preset: string | null) {
		stepper.pause();
		Object.assign(form, state);
		liveField = form.live ? liveText(form.live) : '';
		loaded = preset ?? presetFor(form)?.id ?? null;
	}

	syncToHash(() => form, {
		validate: isRegisterAllocationHash,
		onLoad: (value) => load(stateFromHash(value), null)
	});

	const model = $derived(
		computeAllocation({
			code: form.code,
			k: form.k,
			live: form.live,
			order: form.order,
			spill: form.spill
		})
	);
	const allocation = $derived(model.allocation);
	const rounds = $derived(allocation?.rounds ?? []);
	const roundIndex = $derived(Math.max(0, Math.min(form.round, rounds.length - 1)));
	const round = $derived(rounds[roundIndex] ?? null);
	const frames = $derived(round ? coloringFrames(round.coloring) : []);
	const badLive = $derived(form.live === null ? [] : parseLiveText(liveField).bad);

	// form.step drives the stepper, and the stepper writes back where it is, for the share link.
	const stepper = new Stepper(() => frames.length, { index: untrack(() => form.step) });
	$effect(() => {
		const step = form.step;
		untrack(() => {
			if (stepper.index !== step) stepper.set(step);
		});
	});
	$effect(() => {
		const at = stepper.index;
		untrack(() => {
			if (form.step !== at) form.step = at;
		});
	});

	/** A new program: the default order, the first round, the first step. */
	function editedCode() {
		stepper.pause();
		form.order = null;
		form.spill = null;
		form.round = 0;
		form.step = 0;
	}

	/** New k or live variables: the first round, the first step. */
	function editedSettings() {
		stepper.pause();
		form.round = 0;
		form.step = 0;
	}

	function setLiveText(text: string) {
		liveField = text;
		form.live = parseLiveText(text).names;
		editedSettings();
	}

	function setEveryLive(every: boolean) {
		if (every) form.live = null;
		else {
			liveField = liveText(model.vars);
			form.live = [...model.vars];
		}
		editedSettings();
	}

	function choose(frame: number, node: string) {
		if (!round) return;
		const pick = chooseAt(round.coloring, frame, node);
		stepper.pause();
		form.order = pick.order;
		form.spill = pick.spill;
		form.step = pick.step;
	}

	function useDefaultOrder() {
		stepper.pause();
		form.order = null;
		form.spill = null;
	}

	function showRound(r: number, view?: ViewId) {
		stepper.pause();
		form.round = r;
		form.step = 0;
		if (view) form.view = view;
	}

	const preset = $derived(presetFor(form, loaded));

	function loadPreset(p: Preset<RegisterAllocationPresetValue>) {
		load(presetState(p), p.id);
	}

	const openIn = $derived(model.instrs ? openInLinks(form.code, form.live) : []);

	const TABS: { id: ViewId; label: string }[] = [
		{ id: 'liveness', label: 'Liveness' },
		{ id: 'rig', label: 'Interference graph' },
		{ id: 'coloring', label: 'Coloring' },
		{ id: 'code', label: 'Spilling and code' },
		{ id: 'memory', label: 'Memory and caches' }
	];

	const roundOptions = $derived(rounds.map((_, i) => ({ value: i, label: `Round ${i + 1}` })));
	const roundText = $derived.by(() => {
		if (roundIndex === 0) return 'Round 1 works on the code as written.';
		const before = rounds[roundIndex - 1].coloring.spilled;
		return `Round ${roundIndex + 1} works on the code with ${listText(before)} in memory.`;
	});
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
					oninput={editedCode}
					highlight={highlightTac}
					diagnostics={model.diagnostics}
					language="tac"
					minRows={4}
					maxRows={18}
					placeholder="a := b + c"
				/>
				<div class="settings">
					<NumberField
						label="Registers (k)"
						min={1}
						max={MAX_K}
						bind:value={form.k}
						onchange={editedSettings}
					/>
					<div class="live">
						<TextField
							label="Live at the end"
							description="Variables live after the last statement, separated by spaces or commas."
							mono
							value={form.live === null ? liveText(model.vars) : liveField}
							disabled={form.live === null}
							oninput={(e) => setLiveText(e.currentTarget.value)}
							error={badLive.length
								? `${listText(badLive)} ${badLive.length === 1 ? 'is not a name' : 'are not names'}.`
								: undefined}
							spellcheck="false"
							autocapitalize="off"
							placeholder="b"
						/>
						<Toggle label="Every variable" checked={form.live === null} onchange={setEveryLive} />
						{#if model.unknownLive.length}
							<p class="field-note">
								{listText(model.unknownLive)}
								{model.unknownLive.length === 1 ? 'does' : 'do'} not occur in the code and {model
									.unknownLive.length === 1
									? 'is'
									: 'are'} left out.
							</p>
						{/if}
					</div>
				</div>
				{#if openIn.length > 0}
					<p class="open-in">
						Open in
						{#each openIn as link, i (link.href)}
							{i > 0 ? (i === openIn.length - 1 ? ' or ' : ', ') : ''}
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- toolLink resolves the path (toolHref) -->
							<a href={link.href}>{link.title}</a>
						{/each}
					</p>
				{/if}
			</div>
			{#if preset}
				<div class="preset-note"><SlidePresetNote {preset} /></div>
			{/if}
		</div>
	</Panel>

	{#if allocation}
		<p class={['outcome', allocation.gaveUp ? 'gave-up' : 'done']}>
			{summaryText(allocation, round?.coloring.k ?? form.k)} Live at the end: {formatLiveSet(
				model.liveOnExit
			)}.
		</p>
	{/if}

	<Panel>
		<Tabs
			tabs={TABS}
			bind:value={form.view}
			label="Views of the allocation"
			onchange={() => stepper.pause()}
		>
			{#snippet children(id)}
				{#if id === 'memory'}
					<MemoryPanel
						capacity={form.capacity}
						lineSize={form.lineSize}
						onchange={(s) => {
							form.capacity = s.capacity;
							form.lineSize = s.lineSize;
						}}
					/>
				{:else if model.limit}
					<Callout tone="warn"><p>{model.limit}</p></Callout>
				{:else if !allocation || !round || !model.instrs}
					<Callout tone="info">
						<p>The allocation runs when the code has no errors.</p>
					</Callout>
				{:else}
					{#if id !== 'code' && rounds.length > 1}
						<div class="rounds">
							<SegmentedControl
								label="Round"
								options={roundOptions}
								value={roundIndex}
								onchange={(r) => showRound(r)}
							/>
							<p class="round-text">{roundText}</p>
						</div>
					{/if}
					{#if id === 'liveness'}
						<LivenessPanel
							instrs={round.instrs}
							live={round.live}
							style={form.cfg}
							onstyle={(s) => (form.cfg = s)}
						/>
					{:else if id === 'rig'}
						<RigPanel
							{round}
							k={round.coloring.k}
							colors={form.colors}
							oncolors={(on) => (form.colors = on)}
						/>
					{:else if id === 'coloring'}
						<ColoringPanel
							rig={round.rig}
							coloring={round.coloring}
							{frames}
							{stepper}
							canChoose={roundIndex === 0}
							picked={form.order !== null || form.spill !== null}
							onchoose={choose}
							ondefault={useDefaultOrder}
						/>
					{:else}
						<CodePanel {allocation} style={form.cfg} onround={(r) => showRound(r, 'coloring')} />
					{/if}
				{/if}
			{/snippet}
		</Tabs>
	</Panel>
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
	.settings {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: var(--space-4) var(--space-5);
	}
	.live {
		display: flex;
		flex: 1 1 16rem;
		flex-direction: column;
		gap: var(--space-2);
		min-width: 0;
	}
	.field-note {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-xs);
	}
	.open-in {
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
	.outcome {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
		font-weight: 500;
	}
	.outcome.done {
		color: var(--accept);
	}
	.outcome.gave-up {
		color: var(--reject);
	}
	.rounds {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-4);
		margin-bottom: var(--space-4);
	}
	.round-text {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
	}
</style>
