<script lang="ts">
	import { untrack } from 'svelte';
	import { CfgView, TacListing, highlightTac } from '$lib/components/cfg';
	import {
		Button,
		Callout,
		CodeEditor,
		Panel,
		PresetMenu,
		SegmentedControl,
		StepControls,
		Stepper,
		Tabs,
		TextField,
		Toggle,
		ToolPage,
		type Preset
	} from '$lib/components/ui';
	import SlidePresetNote from '$lib/components/ui/SlidePresetNote.svelte';
	import { blockName } from '$lib/theory/tac/blocks';
	import { PASS_TITLES, PASSES, type PassId } from '$lib/theory/tac/local';
	import { printTac } from '$lib/theory/tac/parse';
	import { PEEPHOLE_RULES } from '$lib/theory/tac/peephole';
	import { tool } from '$lib/tools/catalog/local-opt';
	import { toolLink } from '$lib/tools/links';
	import { toolBySlug } from '$lib/tools/registry';
	import {
		LEADER_REASONS,
		MAX_INSTRUCTIONS,
		blocksOf,
		fixpointPasses,
		readCode,
		runPasses,
		runPeephole
	} from '$lib/tools/local-opt/model';
	import {
		DEFAULT_PRESET_ID,
		presetFor,
		presetState,
		presets,
		type LocalOptPresetValue
	} from '$lib/tools/local-opt/presets';
	import {
		DEFAULT_STATE,
		badNames,
		isLocalOptHash,
		readNames,
		stateFromHash,
		type LocalOptHash,
		type LocalOptState,
		type LocalOptView
	} from '$lib/tools/local-opt/state';
	import { syncToHash } from '$lib/url-state';

	let form = $state<LocalOptState>({
		...DEFAULT_STATE,
		live: DEFAULT_STATE.live && [...DEFAULT_STATE.live],
		passes: [...DEFAULT_STATE.passes]
	});
	let loaded = $state<string | null>(DEFAULT_PRESET_ID);
	let liveText = $state(DEFAULT_STATE.live?.join(' ') ?? '');

	function load(state: LocalOptState, preset: string | null) {
		stepper.pause();
		asmStepper.pause();
		Object.assign(form, state);
		liveText = state.live?.join(' ') ?? '';
		loaded = preset ?? presetFor(form)?.id ?? null;
	}

	syncToHash<LocalOptHash>(() => form, {
		validate: isLocalOptHash,
		onLoad: (value) => load(stateFromHash(value), null)
	});

	const read = $derived(readCode(form.code));
	const instrs = $derived(read.instrs);
	const liveError = $derived.by(() => {
		const bad = badNames(readNames(liveText));
		return bad.length ? `Not a name: ${bad.join(', ')}` : undefined;
	});
	const run = $derived(instrs ? runPasses(instrs, form.passes, form.live) : null);
	const results = $derived(run?.results ?? []);

	// The stepper shows the code after 0 … n passes; form.step (null: all) follows it.
	const stepper = new Stepper(() => results.length + 1, {
		index: untrack(() => form.step ?? results.length)
	});
	$effect(() => {
		const at = form.step ?? results.length;
		untrack(() => stepper.set(at));
	});
	$effect(() => {
		const i = stepper.index;
		const n = results.length;
		untrack(() => {
			const next = i >= n ? null : i;
			if (form.step !== next) form.step = next;
		});
	});

	const shown = $derived(stepper.index > 0 ? results[stepper.index - 1] : null);
	const finalCode = $derived(results.at(-1)?.after ?? instrs ?? []);

	function addPass(p: PassId) {
		stepper.pause();
		form.passes = [...form.passes, p];
		form.step = null;
	}
	function runAll() {
		if (!instrs) return;
		stepper.pause();
		form.passes = fixpointPasses(instrs, form.live);
		form.step = null;
	}
	function undoPass() {
		form.passes = form.passes.slice(0, -1);
		form.step = null;
	}
	function clearPasses() {
		form.passes = [];
		form.step = null;
	}
	function edited() {
		stepper.pause();
		form.step = null;
	}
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

	const blocks = $derived(instrs ? blocksOf(instrs) : null);

	const peep = $derived(runPeephole(form.asm));
	const asmStepper = new Stepper(() => peep.steps.length + 1, {
		index: untrack(() => form.asmStep ?? peep.steps.length)
	});
	$effect(() => {
		const at = form.asmStep ?? peep.steps.length;
		untrack(() => asmStepper.set(at));
	});
	$effect(() => {
		const i = asmStepper.index;
		const n = peep.steps.length;
		untrack(() => {
			const next = i >= n ? null : i;
			if (form.asmStep !== next) form.asmStep = next;
		});
	});
	const asmShown = $derived(asmStepper.index > 0 ? peep.steps[asmStepper.index - 1] : null);
	const asmBefore = $derived(
		asmStepper.index > 1 ? peep.steps[asmStepper.index - 2].code : (peep.lines ?? [])
	);

	const preset = $derived(presetFor(form, loaded));
	function loadPreset(p: Preset<LocalOptPresetValue>) {
		load(presetState(p), p.id);
	}

	// The code after the passes opens in the other optimization tools.
	const openIn = $derived(
		instrs
			? (['dataflow', 'register-allocation'] as const).flatMap((slug) => {
					const title = toolBySlug(slug)?.title;
					const state = run?.live
						? { code: printTac(finalCode), live: run.live }
						: { code: printTac(finalCode) };
					const href = toolLink(slug, state);
					return title && href ? [{ title, href }] : [];
				})
			: []
	);

	const TABS: { id: LocalOptView; label: string }[] = [
		{ id: 'passes', label: 'Optimizations' },
		{ id: 'blocks', label: 'Basic blocks' },
		{ id: 'peephole', label: 'Peephole' }
	];
	const STYLES = [
		{ value: 'slide', label: 'As on the slides' },
		{ value: 'code', label: 'Every instruction' }
	] as const;
	const changeCount = (n: number) => `${n} ${n === 1 ? 'change' : 'changes'}`;
</script>

<ToolPage {tool}>
	{#snippet actions()}
		<PresetMenu {presets} selected={preset?.id ?? null} onselect={loadPreset} align="end" />
	{/snippet}

	<Panel>
		<div class={['input-grid', { 'has-note': !!preset }]}>
			<div class="input-main">
				{#if form.view === 'peephole'}
					<CodeEditor
						label="Assembly code"
						bind:value={form.asm}
						oninput={() => (form.asmStep = null)}
						diagnostics={peep.diagnostics}
						minRows={4}
						maxRows={16}
						placeholder="move $a $b"
					/>
					<p class="hint">
						MIPS instructions, one per line; <code>move</code>, <code>addiu</code> and
						<code>lw</code> take part in the rules.
					</p>
				{:else}
					<CodeEditor
						label="Three-address code"
						bind:value={form.code}
						oninput={edited}
						highlight={highlightTac}
						diagnostics={read.diagnostics}
						minRows={4}
						maxRows={16}
						placeholder="a := b + c"
					/>
					<div class="live">
						<Toggle
							checked={form.live === null}
							label="Every variable is live at the end"
							onchange={setEveryLive}
						/>
						{#if form.live !== null}
							<TextField
								label="Live at the end"
								description="Names separated by spaces: the results of the code. Dead code elimination keeps what they need."
								mono
								value={liveText}
								oninput={(e) => setLiveText(e.currentTarget.value)}
								error={liveError}
								spellcheck="false"
								autocapitalize="off"
							/>
						{/if}
					</div>
				{/if}
			</div>
			{#if preset}
				<div class="preset-note"><SlidePresetNote {preset} /></div>
			{/if}
		</div>
	</Panel>

	<Panel>
		<Tabs tabs={TABS} bind:value={form.view} label="Views">
			{#snippet children(id)}
				{#if id === 'peephole'}
					<section class="view" aria-label="Peephole optimization">
						<ul class="rules">
							{#each PEEPHOLE_RULES as r (r.id)}
								<li class:active={asmShown?.rule === r.id}>
									<code>{r.text}</code>
									{#if r.condition}<span class="cond">if {r.condition}</span>{/if}
								</li>
							{/each}
						</ul>
						{#if peep.lines}
							<StepControls
								stepper={asmStepper}
								noun="Rewrite"
								counter={(i, n) =>
									i === 0
										? `The code as written (${n - 1} ${n - 1 === 1 ? 'rewrite' : 'rewrites'})`
										: `Rewrite ${i} of ${n - 1}`}
							>
								{#snippet label(i)}
									{#if i === 0}
										The code as written.
									{:else}
										{@const s = peep.steps[i - 1]}
										{s.before.join(', ')} → {s.after.length ? s.after.join(', ') : 'nothing'}
									{/if}
								{/snippet}
							</StepControls>
							<div class="columns">
								<div>
									<h3 class="col-title">{asmShown ? 'Before' : 'Code'}</h3>
									<ol class="asm">
										{#each asmBefore as line, i (i)}
											<li
												class:window={asmShown &&
													i >= asmShown.at &&
													i < asmShown.at + asmShown.before.length}
											>
												<code>{line}</code>
											</li>
										{/each}
									</ol>
								</div>
								{#if asmShown}
									<div>
										<h3 class="col-title">After</h3>
										<ol class="asm">
											{#each asmShown.code as line, i (i)}
												<li class:new={i >= asmShown.at && i < asmShown.at + asmShown.after.length}>
													<code>{line}</code>
												</li>
											{/each}
										</ol>
									</div>
								{/if}
							</div>
							{#if peep.steps.length === 0}
								<p class="empty">No rule applies to this code.</p>
							{/if}
						{/if}
					</section>
				{:else if !instrs}
					<Callout tone={read.tooLong ? 'warn' : 'info'}>
						<p>
							{read.tooLong
								? `The code has more than ${MAX_INSTRUCTIONS} instructions.`
								: 'The code is shown once it has no errors.'}
						</p>
					</Callout>
				{:else if id === 'blocks' && blocks}
					<section class="view" aria-label="Basic blocks">
						<div class="blocks-grid">
							<div>
								<h3 class="col-title">Leaders</h3>
								<table class="leaders">
									<thead>
										<tr
											><th scope="col">Block</th><th scope="col">Leader</th><th scope="col">Why</th
											></tr
										>
									</thead>
									<tbody>
										{#each blocks.leaders as l, n (l.index)}
											<tr>
												<td>{blockName(n)}</td>
												<td><code>{printTac([instrs[l.index]], { indent: '' })}</code></td>
												<td>{LEADER_REASONS[l.reason]}</td>
											</tr>
										{/each}
									</tbody>
								</table>
								{#if blocks.unreachable.length}
									<p class="note-line">
										No path from the entry reaches {blocks.unreachable.map(blockName).join(', ')}
										(drawn dashed).
									</p>
								{/if}
							</div>
							<div class="graph">
								<SegmentedControl
									options={STYLES}
									bind:value={form.style}
									label="Show in the blocks"
									size="sm"
								/>
								<CfgView cfg={blocks.cfg} style={form.style} faint={blocks.unreachable} />
							</div>
						</div>
					</section>
				{:else}
					<section class="view" aria-label="Optimization passes">
						<div class="pass-buttons" role="group" aria-label="Apply a pass">
							{#each PASSES as p (p)}
								<Button size="sm" variant="secondary" onclick={() => addPass(p)}>
									{PASS_TITLES[p]}
								</Button>
							{/each}
						</div>
						<div class="pass-actions">
							<Button size="sm" variant="primary" onclick={runAll}
								>Repeat until nothing changes</Button
							>
							<Button size="sm" variant="ghost" onclick={undoPass} disabled={!form.passes.length}
								>Undo last pass</Button
							>
							<Button size="sm" variant="ghost" onclick={clearPasses} disabled={!form.passes.length}
								>Start over</Button
							>
						</div>
						{#if results.length}
							<StepControls
								{stepper}
								noun="Pass"
								counter={(i, n) =>
									i === 0
										? `The code as written (${n - 1} ${n - 1 === 1 ? 'pass' : 'passes'})`
										: `Pass ${i} of ${n - 1}`}
							>
								{#snippet label(i)}
									{#if i === 0}
										The code as written.
									{:else}
										{@const r = results[i - 1]}
										{PASS_TITLES[r.pass]}: {changeCount(r.changes.length)}.
									{/if}
								{/snippet}
							</StepControls>
						{/if}
						{#if shown}
							<h3 class="pass-title">
								{stepper.index}. {PASS_TITLES[shown.pass]}
								<span class="count">{changeCount(shown.changes.length)}</span>
							</h3>
							{#if shown.renamed && Object.keys(shown.renamed).length}
								<p class="note-line">
									Fresh names: {Object.entries(shown.renamed)
										.map(([a, b]) => `${a} → ${b}`)
										.join(', ')}.
								</p>
							{/if}
							<div class="columns">
								<div>
									<h3 class="col-title">Before</h3>
									<TacListing
										instrs={shown.before}
										caption="The code before the pass"
										current={shown.changes.filter((c) => c.output.length).map((c) => c.index)}
										struck={shown.changes.filter((c) => !c.output.length).map((c) => c.index)}
										notes={Object.fromEntries(
											shown.changes.filter((c) => c.index >= 0).map((c) => [c.index, c.note])
										)}
										noteHeading="Why"
									/>
								</div>
								<div>
									<h3 class="col-title">After</h3>
									<TacListing
										instrs={shown.after}
										caption="The code after the pass"
										changed={shown.changes.flatMap((c) => c.output)}
									/>
								</div>
							</div>
						{:else}
							<h3 class="col-title">The code as written</h3>
							<TacListing {instrs} caption="The code as written" />
							{#if !results.length}
								<p class="note-line">
									Apply passes with the buttons above; each works on one basic block at a time.
								</p>
							{/if}
						{/if}
						{#if openIn.length && results.length}
							<p class="open-in">
								Open the code after {results.length === 1
									? 'the pass'
									: `all ${results.length} passes`} in
								{#each openIn as link, i (link.href)}
									{i > 0 ? ' or ' : ''}
									<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- toolLink resolves the path (toolHref) -->
									<a href={link.href}>{link.title}</a>
								{/each}
							</p>
						{/if}
					</section>
				{/if}
			{/snippet}
		</Tabs>
	</Panel>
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
	.input-main {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
	}
	.live {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	.hint,
	.note-line,
	.empty {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
	}
	.view {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-width: 0;
	}
	.pass-buttons,
	.pass-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.pass-title {
		margin: 0;
		font-size: var(--text-base);
	}
	.count {
		margin-left: var(--space-2);
		color: var(--text-2);
		font-weight: 400;
		font-size: var(--text-sm);
	}
	.columns {
		display: grid;
		gap: var(--space-4);
	}
	@media (min-width: 760px) {
		.columns {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
	}
	.columns > div {
		min-width: 0;
	}
	.col-title {
		margin: 0 0 var(--space-2);
		font-size: var(--text-sm);
		font-weight: 600;
		color: var(--text-2);
	}
	.blocks-grid {
		display: grid;
		gap: var(--space-5);
	}
	@media (min-width: 900px) {
		.blocks-grid {
			grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
		}
	}
	.blocks-grid > div {
		min-width: 0;
	}
	.graph {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		align-items: flex-start;
	}
	.leaders {
		border-collapse: collapse;
		font-size: var(--text-sm);
		width: 100%;
	}
	.leaders th,
	.leaders td {
		text-align: left;
		padding: var(--space-1) var(--space-2);
		border-bottom: 1px solid var(--border);
	}
	.leaders th {
		color: var(--text-2);
		font-weight: 600;
	}
	.rules {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		font-size: var(--text-sm);
	}
	.rules li {
		padding: var(--space-1) var(--space-2);
		border-radius: var(--radius-sm);
		border-left: 3px solid transparent;
	}
	.rules li.active {
		background: var(--active-soft);
		border-left-color: var(--active);
	}
	.cond {
		margin-left: var(--space-2);
		color: var(--text-2);
	}
	.asm {
		margin: 0;
		padding-left: 2.5em;
		font-family: var(--font-mono);
		font-size: var(--text-sm);
	}
	.asm li::marker {
		color: var(--text-3);
	}
	.asm li.window code {
		background: var(--active-soft);
	}
	.asm li.new code {
		color: var(--accept);
		font-weight: 600;
	}
	.open-in {
		margin: 0;
		font-size: var(--text-sm);
	}
</style>
