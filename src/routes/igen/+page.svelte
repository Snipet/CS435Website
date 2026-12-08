<script lang="ts">
	import { untrack } from 'svelte';
	import { ParseTreeView } from '$lib/components/grammar';
	import {
		CitationTag,
		CodeEditor,
		Disclosure,
		Icon,
		NumberField,
		Panel,
		PresetMenu,
		SegmentedControl,
		StepControls,
		Stepper,
		ToolPage
	} from '$lib/components/ui';
	import {
		callRuleCard,
		generate,
		parseSource,
		ruleBindings,
		type IgenMode,
		type IgenResult,
		type LoopForm,
		type SourceProgram
	} from '$lib/theory/igen';
	import { toolBySlug } from '$lib/tools/registry';
	import { tool } from '$lib/tools/catalog/igen';
	import { toolLink } from '$lib/tools/links';
	import { generatedCode } from '$lib/tools/igen/output';
	import CodeList from '$lib/tools/igen/CodeList.svelte';
	import PresetNote from '$lib/tools/igen/PresetNote.svelte';
	import { presetFor, presets, presetState, type IgenPreset } from '$lib/tools/igen/presets';
	import RuleCard from '$lib/tools/igen/RuleCard.svelte';
	import {
		DEFAULT_STATE,
		MAX_SIZE,
		isIgenHash,
		stateFromHash,
		type IgenState
	} from '$lib/tools/igen/state';
	import TraceList from '$lib/tools/igen/TraceList.svelte';
	import {
		DEFAULTS,
		IN_PLACE_CHANGES,
		RULE_TITLES,
		astView,
		callOfNode,
		codeMarks,
		focusOf,
		highlightSource,
		modeSizes,
		reachedAt,
		stepCaption,
		type Selection
	} from '$lib/tools/igen/view';
	import { syncToHash } from '$lib/url-state';

	let form = $state<IgenState>({ ...DEFAULT_STATE });
	/** The preset loaded last, so it stays named while two presets fit the state. */
	let loaded = $state<string | null>(null);
	/** The last program without errors, shown faded while the source has errors. */
	let lastProgram: SourceProgram | null = null;

	syncToHash(() => form, {
		validate: isIgenHash,
		onLoad: (value) => {
			const next = stateFromHash(value);
			// A loaded link starts afresh: no fallback to a program the link does not describe.
			lastProgram = null;
			loaded = null;
			form.source = next.source;
			form.mode = next.mode;
			form.size = next.size;
			form.loop = next.loop;
			form.step = next.step;
		}
	});

	const parsed = $derived(parseSource(form.source));
	const program = $derived.by(() => {
		if (parsed.program) lastProgram = parsed.program;
		return lastProgram;
	});
	const stale = $derived(program !== null && parsed.program === null);
	const result = $derived<IgenResult | null>(
		program ? generate(program, { mode: form.mode, size: form.size, loop: form.loop }) : null
	);
	const total = $derived(result?.lines.length ?? 0);

	// The whole translation opens in the optimization tools, with the program's
	// variables and the value of the last expression live at the end.
	const openIn = $derived.by(() => {
		if (!parsed.program) return [];
		const code = generatedCode(form);
		if (!code) return [];
		return (['local-opt', 'dataflow', 'register-allocation'] as const).flatMap((slug) => {
			const title = toolBySlug(slug)?.title;
			const href = toolLink(slug, code);
			return title && href ? [{ title, href }] : [];
		});
	});

	const stepper = new Stepper(() => total, {
		index: untrack(() => Math.max(0, Math.min(form.step ?? total, total - 1)))
	});
	const index = $derived(stepper.index);

	// form.step (null = the last step) drives the stepper…
	$effect(() => {
		const n = total;
		const step = form.step;
		untrack(() => stepper.set(step === null ? n - 1 : step));
	});
	// …and the stepper writes back where it is, for the share link.
	$effect(() => {
		const i = stepper.index;
		const n = total;
		untrack(() => {
			if (n === 0) return;
			const next = i >= n - 1 ? null : i;
			if (form.step !== next) form.step = next;
		});
	});

	/** A node or an instruction picked at a step; it lapses when the step or the code changes. */
	interface Picked {
		selection: NonNullable<Selection>;
		at: number;
		of: IgenResult;
	}
	let picked = $state.raw<Picked | null>(null);
	const selection = $derived<Selection>(
		picked && picked.of === result && picked.at === index ? picked.selection : null
	);

	const focus = $derived(result ? focusOf(result, index, selection) : null);
	const line = $derived(result?.lines[index] ?? null);
	const emitted = $derived(line?.emitted ?? 0);
	const latest = $derived(line?.kind === 'emit' ? line.instr : null);
	const marks = $derived(result && focus ? codeMarks(result, focus.call, emitted) : []);
	const card = $derived(result && focus ? callRuleCard(result, focus.card) : null);
	const bindings = $derived(result && focus ? ruleBindings(result, focus.card, focus.top) : []);
	const cardTitle = $derived(
		result && focus && focus.card !== null
			? RULE_TITLES[result.calls[focus.card].rule]
			: RULE_TITLES.program
	);

	/** With a node or an instruction selected, the lists show the call in focus. */
	const traceReveal = $derived(
		result && focus && selection && focus.call !== null ? result.calls[focus.call].line : null
	);
	const codeReveal = $derived.by(() => {
		if (!result || !focus || selection?.kind !== 'node' || focus.call === null) return null;
		const first = result.calls[focus.call].first;
		return first < emitted ? first : null;
	});

	const ast = $derived(program ? astView(program) : null);
	const reached = $derived(result ? reachedAt(result) : []);
	const nodePath = $derived(ast && focus && focus.node !== null ? ast.paths[focus.node] : null);
	const treeHighlight = $derived.by(() => {
		if (!ast) return {};
		const dim = ast.paths.filter((_, id) => (reached[id] ?? 0) > index);
		return { current: nodePath ? [nodePath] : [], dim };
	});

	const sizes = $derived(program ? modeSizes(program, { size: form.size, loop: form.loop }) : null);
	const labels = $derived(sizes?.rules.labels ?? 0);

	const activePreset = $derived(presetFor(form, loaded));

	const MODE_OPTIONS: readonly { value: IgenMode; label: string; title: string }[] = [
		{ value: 'rules', label: 'Rules', title: 'The rules of slides 12–21 as written' },
		{
			value: 'direct',
			label: 'Operands in place',
			title: 'Variables and constants used directly, as in the code of slide 13'
		}
	];
	const LOOP_OPTIONS: readonly { value: LoopForm; label: string; title: string }[] = [
		{ value: 'top-test', label: 'Top-test', title: 'Naive top-test, slide 19' },
		{ value: 'inverted', label: 'Loop inversion', title: 'Loop inversion / bottom-test, slide 20' }
	];

	function loadPreset(p: IgenPreset) {
		stepper.pause();
		lastProgram = null;
		picked = null;
		loaded = p.id;
		const next = presetState(p, form);
		form.source = next.source;
		form.mode = next.mode;
		form.size = next.size;
		form.loop = next.loop;
		form.step = null;
	}

	/** Typing shows the whole translation of the new program. */
	function edited() {
		stepper.pause();
		form.step = null;
	}

	function setOptions(change: Partial<Pick<IgenState, 'mode' | 'size' | 'loop'>>) {
		stepper.pause();
		Object.assign(form, change);
		form.step = null;
	}

	function goTo(step: number) {
		stepper.pause();
		picked = null;
		stepper.set(step);
	}

	/**
	 * A node puts its call in focus. Its code is shown, so a call that is not
	 * done yet runs to its last line.
	 */
	function selectNode(id: number) {
		if (!result) return;
		if (selection?.kind === 'node' && selection.id === id) {
			picked = null;
			return;
		}
		stepper.pause();
		const call = callOfNode(result, id);
		const end = call === null ? index : result.calls[call].lineEnd - 1;
		if (end > index) stepper.set(end);
		picked = { selection: { kind: 'node', id }, at: stepper.index, of: result };
	}

	function selectInstr(i: number) {
		if (!result) return;
		if (selection?.kind === 'instr' && selection.index === i) {
			picked = null;
			return;
		}
		picked = { selection: { kind: 'instr', index: i }, at: index, of: result };
	}

	function onnodeclick(path: number[]) {
		const id = ast?.ids.get(path.join('.'));
		if (id === undefined) picked = null;
		else selectNode(id);
	}
</script>

<ToolPage {tool}>
	{#snippet actions()}
		<PresetMenu
			{presets}
			selected={activePreset?.id ?? null}
			onselect={loadPreset}
			monoLabels
			align="end"
		/>
	{/snippet}

	<Panel class="input-panel">
		<div class={['input-grid', { 'has-note': !!activePreset }]}>
			<div class="input-main">
				<CodeEditor
					label="Program"
					bind:value={form.source}
					oninput={edited}
					diagnostics={parsed.diagnostics}
					highlight={highlightSource}
					minRows={3}
					maxRows={14}
					placeholder="x := x + 1"
				/>
				<p class="hint">
					Expressions separated by <code>;</code> or new lines: integers, variables,
					<code>+ - * / %</code>, comparisons <code>&lt; &lt;= &gt; &gt;= == !=</code> (value 0 or
					1), <code>-e</code>, <code>a[e]</code>, <code>x := e</code>, <code>a[e] := e</code>,
					<code>if e then e else e</code> (<code>else</code> and <code>fi</code> optional),
					<code>while e do e</code> (<code>od</code> optional), <code>{'{ e; e }'}</code>,
					<code>f(e, e)</code>. <code>//</code> starts a comment.
				</p>

				<div class="options">
					<SegmentedControl
						options={MODE_OPTIONS}
						value={form.mode}
						label="Mode"
						showLabel
						size="sm"
						onchange={(mode) => setOptions({ mode })}
					/>
					<SegmentedControl
						options={LOOP_OPTIONS}
						value={form.loop}
						label="while"
						showLabel
						size="sm"
						onchange={(loop) => setOptions({ loop })}
					/>
					<NumberField
						label="S (element size)"
						value={form.size}
						min={1}
						max={MAX_SIZE}
						size="sm"
						inline
						onchange={(size) => setOptions({ size })}
					/>
				</div>
				<p class="mode-note">
					{#if form.mode === 'rules'}
						The rules of slides 12–21 as written: every operand goes into a temporary of its own,
						and temporaries are numbered in new_temp() order.
					{:else}
						Operands in place: variables and constants are used where they stand, as in the code of
						slide 13, and temporaries are numbered in the order their instructions are emitted.
					{/if}
				</p>

				<Disclosure variant="boxed" summary="Translation details">
					<div class="details">
						<h3>Where the slides are silent</h3>
						<ul>
							{#each DEFAULTS as d (d)}<li>{d}</li>{/each}
						</ul>
						<h3>Operands in place</h3>
						<ul>
							{#each IN_PLACE_CHANGES as d (d)}<li>{d}</li>{/each}
						</ul>
					</div>
				</Disclosure>
			</div>

			{#if activePreset}
				<div class="preset-note">
					<PresetNote preset={activePreset} />
				</div>
			{/if}
		</div>
	</Panel>

	{#if result && focus && card && ast}
		<div class={['translation', { stale }]}>
			{#if stale}
				<p class="stale-note" role="status">
					<Icon name="info" size={16} />
					<span>Showing the last program without errors.</span>
				</p>
			{/if}

			<Panel title="Translation" subtitle="one step per line of a rule" class="control-panel">
				<StepControls {stepper} ariaLabel="Translation steps">
					{#snippet label(i: number)}
						{@const c = result ? stepCaption(result, i) : null}
						{#if c}
							<code class="step-line">{c.text}</code>
							<span class="step-note">{c.note}</span>
						{/if}
					{/snippet}
				</StepControls>
			</Panel>

			<div class="workspace">
				<Panel title="AST" subtitle="select a node to mark its call and code" class="ast-panel">
					<ParseTreeView
						tree={ast.tree}
						highlight={treeHighlight}
						{onnodeclick}
						ariaLabel="Abstract syntax tree"
						maxHeight="24rem"
						reveal={nodePath}
					/>
				</Panel>

				<Panel title="Calls" subtitle="igen and igen_addr, one line per step" class="trace-panel">
					<TraceList {result} step={index} focus={focus.call} onstep={goTo} reveal={traceReveal} />
				</Panel>

				<Panel
					title="Three-address code"
					subtitle="{emitted} of {result.instrs.length} lines emitted"
					class="code-panel"
				>
					<CodeList
						{result}
						{emitted}
						{marks}
						selected={focus.instr}
						{latest}
						onselect={selectInstr}
						reveal={codeReveal}
						maxHeight="22rem"
					/>
					{#snippet footer()}
						{#if openIn.length}
							<p class="open-in">
								Open the code in
								{#each openIn as link, i (link.href)}
									{i === 0 ? '' : i === openIn.length - 1 ? ' or ' : ', '}
									<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- toolLink resolves the path (toolHref) -->
									<a href={link.href}>{link.title}</a>
								{/each}
							</p>
						{/if}
						{#if sizes}
							<div class="sizes">
								<div class="sizes-head">
									<span id="code-size-title">Code size</span>
									<CitationTag cite={{ deck: '19', slide: 22 }} />
								</div>
								<table aria-labelledby="code-size-title">
									<thead>
										<tr>
											<td></td>
											<th scope="col" class={{ on: form.mode === 'rules' }}>Rules</th>
											<th scope="col" class={{ on: form.mode === 'direct' }}>Operands in place</th>
										</tr>
									</thead>
									<tbody>
										<tr>
											<th scope="row">Temporaries</th>
											<td class={{ on: form.mode === 'rules' }}>{sizes.rules.temps}</td>
											<td class={{ on: form.mode === 'direct' }}>{sizes.direct.temps}</td>
										</tr>
										<tr>
											<th scope="row">Instructions</th>
											<td class={{ on: form.mode === 'rules' }}>{sizes.rules.instrs}</td>
											<td class={{ on: form.mode === 'direct' }}>{sizes.direct.instrs}</td>
										</tr>
									</tbody>
								</table>
								<p class="sizes-note">
									Labels are not counted{labels ? `: the code has ${labels} in both modes` : ''}.
									Slide 22: the rules use temporaries freely; later optimization stages improve the
									code.
								</p>
							</div>
						{/if}
					{/snippet}
				</Panel>

				<Panel title="Rule" class="rule-panel">
					<RuleCard {card} marked={focus.ruleLine} {bindings} title={cardTitle} />
				</Panel>
			</div>
		</div>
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
		gap: var(--space-3);
		min-width: 0;
	}
	.hint,
	.mode-note {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
		line-height: 1.55;
	}
	.hint code {
		white-space: nowrap;
	}
	.options {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3) var(--space-5);
	}
	.details {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		font-size: var(--text-sm);
	}
	.details h3 {
		margin: var(--space-1) 0 0;
		font-size: var(--text-sm);
		font-weight: 600;
	}
	.details ul {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		margin: 0;
		padding-left: 1.2em;
		color: var(--text-2);
		line-height: 1.5;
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

	.translation {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
		min-width: 0;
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
	.translation.stale :global(.panel) {
		opacity: 0.55;
		transition: opacity var(--duration) var(--ease);
	}
	.translation :global(.control-panel) {
		position: sticky;
		top: calc(56px + var(--space-3));
		z-index: 5;
		box-shadow: var(--shadow);
	}
	@media (max-width: 759px), (max-height: 700px) {
		.translation :global(.control-panel) {
			position: static;
			box-shadow: var(--shadow-sm);
		}
	}
	.step-line {
		padding: 1px 6px;
		border-radius: var(--radius-sm);
		background: var(--surface-3);
		font-family: var(--font-mono);
		font-size: 0.92em;
		font-variant-ligatures: none;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.step-note {
		margin-left: 0.4em;
	}

	.workspace {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
		min-width: 0;
	}
	@media (min-width: 1000px) {
		.workspace {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			grid-template-areas:
				'ast ast'
				'trace code'
				'trace rule';
			grid-template-rows: auto auto 1fr;
			align-items: start;
		}
		.workspace :global(.ast-panel) {
			grid-area: ast;
		}
		.workspace :global(.trace-panel) {
			grid-area: trace;
		}
		.workspace :global(.code-panel) {
			grid-area: code;
		}
		.workspace :global(.rule-panel) {
			grid-area: rule;
		}
	}

	.open-in {
		margin: 0 0 var(--space-3);
		font-size: var(--text-sm);
	}
	.sizes {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	table {
		border-collapse: collapse;
		font-size: var(--text-sm);
	}
	.sizes-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		font-size: var(--text-sm);
		font-weight: 600;
	}
	th,
	td {
		padding: 2px var(--space-3) 2px 0;
		text-align: left;
	}
	thead th {
		color: var(--text-2);
		font-weight: 500;
	}
	tbody th {
		color: var(--text-2);
		font-weight: 400;
	}
	tbody td {
		font-variant-numeric: tabular-nums;
	}
	.on {
		color: var(--text);
		font-weight: 600;
	}
	.sizes-note {
		margin: 0;
		color: var(--text-3);
		font-size: var(--text-xs);
		line-height: 1.5;
	}
</style>
