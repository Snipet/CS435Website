<script lang="ts">
	import { untrack } from 'svelte';
	import {
		Callout,
		CitationTag,
		Icon,
		Panel,
		PresetMenu,
		RegexField,
		StepControls,
		Stepper,
		Tabs,
		ToolPage,
		type Preset
	} from '$lib/components/ui';
	import type { Citation } from '$lib/lectures';
	import {
		compileExpression,
		parseExpression,
		printExpr,
		wrap64,
		type Compiled
	} from '$lib/theory/stack-machine';
	import { tool } from '$lib/tools/catalog/stack-machine';
	import ComparisonPanel from '$lib/tools/stack-machine/ComparisonPanel.svelte';
	import ExprTree from '$lib/tools/stack-machine/ExprTree.svelte';
	import PresetNote from '$lib/tools/stack-machine/PresetNote.svelte';
	import {
		DEFAULT_PRESET_ID,
		presetFor,
		presetState,
		presets,
		type StackMachinePresetValue
	} from '$lib/tools/stack-machine/presets';
	import {
		DEFAULT_STATE,
		MACHINES,
		isMachine,
		isStackMachineHash,
		stateFromHash,
		type MachineId,
		type StackMachineState
	} from '$lib/tools/stack-machine/state';
	import SubexpressionPanel from '$lib/tools/stack-machine/SubexpressionPanel.svelte';
	import TraceTable from '$lib/tools/stack-machine/TraceTable.svelte';
	import {
		MACHINE_LABEL,
		describeStep,
		exprTree,
		formatValue,
		invariantCount,
		rowParts,
		rowsText,
		treeMarks
	} from '$lib/tools/stack-machine/view';
	import { syncToHash } from '$lib/url-state';

	let form = $state<StackMachineState>({ ...DEFAULT_STATE });
	/** The preset loaded last, shown for as long as it fits the state. */
	let loaded = $state<string | null>(DEFAULT_PRESET_ID);
	/** A subexpression pointed at in the tree or the table. */
	let hovered = $state<number | null>(null);

	function load(state: StackMachineState, preset: string | null) {
		stepper.pause();
		Object.assign(form, state);
		hovered = null;
		loaded = preset ?? presetFor(form)?.id ?? null;
	}

	syncToHash(() => form, {
		validate: isStackMachineHash,
		onLoad: (value) => load(stateFromHash(value), null)
	});

	// Parsing and compiling follow every keystroke; an expression with errors
	// leaves the last one without errors on the page, marked as stale.
	const parsed = $derived(parseExpression(form.expr));
	let lastGood: Compiled | null = null;
	const result = $derived.by((): { compiled: Compiled; current: boolean } | null => {
		if (parsed.expr) {
			lastGood = compileExpression(parsed.expr);
			return { compiled: lastGood, current: true };
		}
		return lastGood ? { compiled: lastGood, current: false } : null;
	});
	const compiled = $derived(result?.compiled ?? null);
	const stale = $derived(result !== null && !result.current);
	const run = $derived(compiled ? compiled.runs[form.machine] : null);
	const total = $derived(run ? run.trace.rows.length + 1 : 1);

	const stepper = new Stepper(() => total, {
		index: untrack(() => form.step ?? total - 1)
	});
	// form.step (null = the end) drives the stepper…
	$effect(() => {
		const at = form.step ?? total - 1;
		untrack(() => stepper.set(at));
	});
	// …and the stepper writes back where it is, for the share link.
	$effect(() => {
		const i = stepper.index;
		untrack(() => {
			const next = i >= total - 1 ? null : i;
			if (form.step !== next) form.step = next;
		});
	});

	const selected = $derived(
		compiled && form.node !== null && form.node < compiled.nodes.length ? form.node : 0
	);
	const focus = $derived(
		compiled && hovered !== null && hovered < compiled.nodes.length ? hovered : selected
	);
	const shape = $derived(compiled ? exprTree(compiled.expr) : null);
	const marks = $derived(compiled ? treeMarks(compiled, focus) : []);
	const parts = $derived(run && compiled ? rowParts(run, compiled, focus) : []);
	/** The subexpression in focus, in the field; not the whole expression. */
	const highlight = $derived(
		compiled && result?.current && focus !== 0 ? (compiled.nodes[focus]?.range ?? null) : null
	);
	const comments = $derived.by(() => {
		if (!compiled || form.machine !== 'x86') return undefined;
		const acc = compiled.runs.accumulator.code.lines;
		const lines = compiled.runs.x86.code.lines;
		return lines.map((l, i) =>
			i === 0 || lines[i - 1].source !== l.source ? acc[l.source!].text : null
		);
	});
	const holding = $derived(run ? invariantCount(run) : null);
	/** The value does not fit in 64 bits: %rax ends with it wrapped around. */
	const wrapped = $derived(
		compiled && form.machine === 'x86' && wrap64(compiled.value) !== compiled.value
	);

	function nodeLabel(id: number): string {
		if (!compiled || !run) return '';
		const check = run.checks[id];
		return `${printExpr(compiled.nodes[id])} = ${formatValue(check.value)}, code in ${rowsText(check.start, check.end)}`;
	}

	/** An edit shows the whole run of the new expression, the whole expression selected. */
	function edited() {
		stepper.pause();
		form.step = null;
		form.node = null;
		hovered = null;
	}

	function select(id: number) {
		form.node = id === 0 ? null : id;
	}

	function setMachine(id: string) {
		if (!isMachine(id) || id === form.machine) return;
		stepper.pause();
		form.machine = id;
		form.step = null;
	}

	function jump(executed: number) {
		stepper.pause();
		stepper.set(executed);
	}

	const preset = $derived(presetFor(form, loaded));

	function loadPreset(p: Preset<StackMachinePresetValue>) {
		load(presetState(p), p.id);
	}

	const TABS = MACHINES.map((id) => ({ id, label: MACHINE_LABEL[id] }));

	const INTRO_CITE: Record<MachineId, Citation> = {
		stack: { deck: '18', slide: [43, 44] },
		accumulator: { deck: '18', slide: [48, 50] },
		x86: { deck: '18', slide: 50 }
	};

	const counter = (i: number, n: number) =>
		i === 0 ? `Start, ${n - 1} instructions` : `Instruction ${i} of ${n - 1}`;
</script>

<ToolPage {tool}>
	{#snippet actions()}
		<PresetMenu {presets} selected={preset?.id ?? null} onselect={loadPreset} align="end" />
	{/snippet}

	<Panel>
		<div class={['input-grid', { 'has-note': !!preset }]}>
			<div class="input-main">
				<RegexField
					label="Expression"
					bind:value={form.expr}
					oninput={edited}
					diagnostics={parsed.diagnostics}
					{highlight}
					symbols={[]}
					aliases={false}
					placeholder="3 + (7 + 5)"
				/>
				<p class="hint">
					Integers, <code>+</code> <code>-</code> <code>*</code> and parentheses. <code>*</code>
					binds tighter than <code>+</code> and <code>-</code>, and each level groups to the left; a
					<code>-</code> right before an integer makes it negative (<code>-5</code>).
				</p>
			</div>
			{#if preset}
				<div class="preset-note"><PresetNote {preset} /></div>
			{/if}
		</div>
	</Panel>

	{#if !compiled || !run || !shape}
		<Callout tone="info">
			<p>Type an expression, such as <code>3 + (7 + 5)</code>, to compile it and run its code.</p>
		</Callout>
	{:else}
		<div class={['results', { 'stale-data': stale }]} aria-busy={stale}>
			{#if stale}
				<p class="stale-note" role="status">
					<Icon name="info" size={16} />
					<span
						>Showing the last expression without errors, <code>{printExpr(compiled.expr)}</code
						>.</span
					>
				</p>
			{/if}
			<Panel>
				<Tabs tabs={TABS} value={form.machine} label="Machine" onchange={setMachine}>
					<div class="machine">
						<p class="intro">
							{#if form.machine === 'stack'}
								<code>push i</code> places the integer i on top of the stack;
								<code>add</code> pops two elements, adds them and puts the result back on the stack.
								<code>sub</code> and <code>mul</code> do the same with <code>-</code> and
								<code>*</code>, the element under the top as the left operand.
							{:else if form.machine === 'accumulator'}
								The top of the stack is kept in the accumulator. To evaluate op(e₁, e₂): evaluate
								e₁,
								<code>push acc</code>, evaluate e₂ (leaving its result in the accumulator), then
								apply op and <code>pop</code> the saved value. The saved value tos is e₁, so e₁ - e₂
								is <code>acc ← tos - acc</code>.
							{:else}
								The accumulator code written in x86-64 assembly (AT&amp;T syntax):
								<code>%rax</code> is the accumulator and the machine stack is the stack, its top at
								<code>(%rsp)</code>; the last column is the accumulator instruction a line starts.
								<code>pop</code> is <code>addq $8, %rsp</code>, and <code>acc ← tos - acc</code> is
								<code>negq %rax</code>, then <code>addq (%rsp), %rax</code>. S is
								<code>%rsp</code> before the code; values are 64-bit and wrap around.
							{/if}
							<CitationTag cite={INTRO_CITE[form.machine]} />
						</p>
						{#if wrapped}
							<Callout tone="info">
								<p>
									The value, {formatValue(compiled.value)}, does not fit in 64 bits: %rax ends with
									{formatValue(wrap64(compiled.value))}.
								</p>
							</Callout>
						{/if}
						{#if run.trace.fault}
							<Callout tone="error"><p>{run.trace.fault.message}</p></Callout>
						{/if}

						<div class="workspace">
							<section class="tree-area" aria-labelledby="tree-heading">
								<h2 id="tree-heading" class="area-title">Expression tree</h2>
								<ExprTree
									tree={shape.tree}
									ids={shape.ids}
									{marks}
									{selected}
									{nodeLabel}
									onselect={select}
									onhover={(id) => (hovered = id)}
								/>
								<p class="legend">
									<span class="key e1" aria-hidden="true"></span> e₁
									<span class="key e2" aria-hidden="true"></span> e₂
									<span class="key own" aria-hidden="true"></span> its own instructions
								</p>
							</section>

							<section class="run-area" aria-labelledby="run-heading">
								<h2 id="run-heading" class="area-title">Code and run</h2>
								<StepControls {stepper} noun="Step" ariaLabel="Steps of the run" {counter}>
									{#snippet label(i: number)}
										<p class="why">{describeStep(run, compiled, i)}</p>
									{/snippet}
								</StepControls>
								<TraceTable
									{run}
									{compiled}
									executed={stepper.index}
									{parts}
									{comments}
									onselect={select}
									onhover={(id) => (hovered = id)}
								/>
							</section>

							<section class="sub-area" aria-labelledby="sub-heading">
								<h2 id="sub-heading" class="area-title">
									{focus === selected ? 'Selected subexpression' : 'Subexpression pointed at'}
								</h2>
								<SubexpressionPanel
									{run}
									{compiled}
									{focus}
									executed={stepper.index}
									onjump={jump}
									onselect={select}
								/>
								{#if holding}
									{@const count =
										holding.hold === holding.total
											? `all ${holding.total}`
											: `${holding.hold} of the ${holding.total}`}
									<p class="summary">
										{#if form.machine === 'stack'}
											At {count} subexpressions, the code leaves the value on top of the stack, over the
											stack as it was.
										{:else}
											The invariants hold at {count} subexpressions.
										{/if}
									</p>
								{/if}
							</section>
						</div>
					</div>
				</Tabs>
			</Panel>

			<Panel title="Stack machine and accumulator">
				<ComparisonPanel {compiled} />
			</Panel>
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
	.hint {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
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
	.results {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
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
	.machine {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-width: 0;
	}
	.intro {
		display: block;
		margin: 0;
		max-width: var(--content-width);
		color: var(--text-2);
		font-size: var(--text-sm);
		line-height: 1.6;
	}
	.workspace {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-areas: 'tree' 'run' 'sub';
		gap: var(--space-5);
		align-items: start;
		min-width: 0;
	}
	@media (min-width: 1000px) {
		.workspace {
			grid-template-columns: minmax(0, 5fr) minmax(0, 8fr);
			grid-template-areas: 'tree run' 'sub run';
			grid-template-rows: auto 1fr;
		}
	}
	.tree-area {
		grid-area: tree;
	}
	.run-area {
		grid-area: run;
	}
	.sub-area {
		grid-area: sub;
	}
	.tree-area,
	.run-area,
	.sub-area {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
	}
	.area-title {
		margin: 0;
		font-family: var(--font-sans);
		color: var(--text-3);
		font-size: var(--text-xs);
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 8px;
		margin: 0;
		color: var(--text-3);
		font-size: var(--text-xs);
	}
	.key {
		display: inline-block;
		width: 14px;
		height: 4px;
		margin-left: 6px;
		border-radius: 2px;
		background: var(--active);
	}
	.key:first-child {
		margin-left: 0;
	}
	.key.e1 {
		background: var(--tok-0);
	}
	.key.e2 {
		background: var(--tok-1);
	}
	.why {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
		line-height: 1.5;
	}
	.summary {
		margin: 0;
		color: var(--text-3);
		font-size: var(--text-xs);
		line-height: 1.5;
	}
</style>
