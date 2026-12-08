<script lang="ts">
	import { untrack } from 'svelte';
	import {
		Callout,
		CodeEditor,
		Panel,
		PresetMenu,
		Stepper,
		Tabs,
		ToolPage,
		type Preset
	} from '$lib/components/ui';
	import { tool } from '$lib/tools/catalog/sdt';
	import { toolLink } from '$lib/tools/links';
	import { toolBySlug } from '$lib/tools/registry';
	import { highlightSpec } from '$lib/tools/sdt/highlight';
	import {
		lectureLink,
		makeParser,
		readSpec,
		readSymbols,
		runTranslation,
		scanText,
		tokenClasses,
		usesLookup
	} from '$lib/tools/sdt/model';
	import PresetNote from '$lib/tools/sdt/PresetNote.svelte';
	import {
		DEFAULT_PRESET_ID,
		presetFor,
		presetState,
		presets,
		type SdtPresetValue
	} from '$lib/tools/sdt/presets';
	import ResultPanel from '$lib/tools/sdt/ResultPanel.svelte';
	import RulesPanel from '$lib/tools/sdt/RulesPanel.svelte';
	import ScannerPanel from '$lib/tools/sdt/ScannerPanel.svelte';
	import {
		DEFAULT_STATE,
		isSdtHash,
		stateFromHash,
		type SdtState,
		type ViewId
	} from '$lib/tools/sdt/state';
	import TracePanel from '$lib/tools/sdt/TracePanel.svelte';
	import { focusSpans, outcomeText } from '$lib/tools/sdt/view';
	import { syncToHash } from '$lib/url-state';

	const SPEC_PLACEHOLDER = "%token NUM\n%%\nexp : exp '+' NUM { $$ = $1 + $3; } | NUM ;";
	const SYMBOLS_PLACEHOLDER = 'x = 3\ny = 5';

	let form = $state<SdtState>({ ...DEFAULT_STATE });
	/** The preset loaded last, shown for as long as it fits the state. */
	let loaded = $state<string | null>(DEFAULT_PRESET_ID);

	function load(state: SdtState, preset: string | null) {
		stepper.pause();
		Object.assign(form, state);
		loaded = preset ?? presetFor(form)?.id ?? null;
	}

	syncToHash(() => form, {
		validate: isSdtHash,
		onLoad: (value) => load(stateFromHash(value), null)
	});

	// Each part follows the parts it is made from: typing the input does not rebuild the parser.
	const read = $derived(readSpec(form.spec));
	const spec = $derived(read.spec);
	const parser = $derived(spec ? makeParser(spec) : null);
	const classes = $derived(
		spec ? tokenClasses(spec, { number: form.number, identifier: form.identifier }) : null
	);
	const scanner = $derived(spec && classes ? scanText(spec, classes, form.input) : null);
	const table = $derived(readSymbols(form.symbols));
	const translation = $derived(runTranslation(parser, scanner, table));
	const steps = $derived(translation?.steps ?? []);
	const inputErrors = $derived(
		scanner?.scan.diagnostics.some((d) => d.severity === 'error') ?? false
	);

	const stepper = new Stepper(() => steps.length, {
		index: untrack(() => form.step ?? Math.max(0, steps.length - 1))
	});
	// form.step (null = the last step) drives the stepper…
	$effect(() => {
		const n = steps.length;
		const at = form.step;
		if (n > 0) untrack(() => stepper.set(at === null ? n - 1 : at));
	});
	// …and the stepper writes back where it is, for the share link.
	$effect(() => {
		const i = stepper.index;
		const n = steps.length;
		untrack(() => {
			if (n === 0) return;
			const next = i >= n - 1 ? null : i;
			if (form.step !== next) form.step = next;
		});
	});

	/** An edit shows the end of the new translation. */
	function edited() {
		stepper.pause();
		form.step = null;
	}

	const current = $derived(steps[stepper.index] ?? null);
	const focus = $derived(focusSpans(spec, current));
	const highlight = $derived((text: string) => highlightSpec(text, spec, focus));

	const preset = $derived(presetFor(form, loaded));
	function loadPreset(p: Preset<SdtPresetValue>) {
		load(presetState(p), p.id);
	}

	function setClass(which: 'number' | 'identifier', token: string | null) {
		edited();
		form[which] = token;
	}

	const showSymbols = $derived(usesLookup(spec) || form.symbols.trim() !== '');

	// The parsing tools open on the grammar in their notation, with bison's precedence lines.
	const lecture = $derived(spec ? lectureLink(spec, scanner) : null);
	function linkTo(slug: 'lr1' | 'conflicts') {
		if (!lecture) return null;
		const title = toolBySlug(slug)?.title;
		const input = lecture.input ? { input: lecture.input } : {};
		const href =
			slug === 'conflicts'
				? toolLink('conflicts', {
						grammar: lecture.grammar,
						...input,
						...(lecture.precedence ? { precedence: lecture.precedence } : {})
					})
				: toolLink('lr1', { grammar: lecture.grammar, ...input });
		return title && href ? { title, href } : null;
	}
	const tableLink = $derived(linkTo('lr1'));
	const conflictsLink = $derived(linkTo('conflicts'));
	const openIn = $derived([tableLink, conflictsLink].filter((l) => l !== null));

	const defaults = $derived(parser?.conflicts.filter((c) => c.by === 'default') ?? []);

	const TABS: { id: ViewId; label: string }[] = [
		{ id: 'steps', label: 'Steps' },
		{ id: 'result', label: 'Result' },
		{ id: 'rules', label: 'Rules' },
		{ id: 'scanner', label: 'Scanner' }
	];
</script>

<ToolPage {tool}>
	{#snippet actions()}
		<PresetMenu {presets} selected={preset?.id ?? null} onselect={loadPreset} align="end" />
	{/snippet}

	<Panel>
		<div class={['input-grid', { 'has-note': !!preset }]}>
			<div class="input-main">
				<CodeEditor
					label="Grammar file (.yy)"
					bind:value={form.spec}
					oninput={edited}
					diagnostics={read.diagnostics}
					{highlight}
					language="bison"
					minRows={8}
					maxRows={24}
					wrap={false}
					placeholder={SPEC_PLACEHOLDER}
				/>
				<CodeEditor
					label="Input"
					bind:value={form.input}
					oninput={edited}
					diagnostics={scanner?.scan.diagnostics ?? []}
					lineNumbers={false}
					minRows={1}
					maxRows={6}
					placeholder="x + 2 * (y - 1)"
				/>
				{#if showSymbols}
					<CodeEditor
						label="Symbol table (name = value, one per line)"
						bind:value={form.symbols}
						oninput={edited}
						diagnostics={table.diagnostics}
						lineNumbers={false}
						minRows={2}
						maxRows={8}
						placeholder={SYMBOLS_PLACEHOLDER}
					/>
				{/if}
				{#if openIn.length > 0}
					<p class="open-in">
						Open the grammar in
						{#each openIn as link, i (link.href)}
							{i > 0 ? ' or ' : ''}
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- toolLink resolves the path (toolHref) -->
							<a href={link.href}>{link.title}</a>
						{/each}
					</p>
				{/if}
			</div>
			{#if preset}
				<div class="preset-note"><PresetNote {preset} /></div>
			{/if}
		</div>
	</Panel>

	{#if !spec}
		<Callout tone="error">
			<p>
				The grammar file has errors, marked in the editor; the parser is built when it has none.
			</p>
		</Callout>
	{:else if parser && !parser.table}
		<Callout tone="error">
			{#each parser.diagnostics as d, i (i)}<p>{d.message}</p>{/each}
		</Callout>
	{:else if parser && translation}
		<div class="results">
			<p class={['outcome', translation.outcome]}>
				{outcomeText(spec, parser, translation)}
			</p>

			{#if parser.conflicts.length > 0}
				<Callout
					tone={defaults.length > 0 ? 'warn' : 'info'}
					title={parser.summary.length > 0
						? parser.summary.join('; ')
						: 'Every conflict is settled by a precedence declaration'}
				>
					<ul class="conflict-list">
						{#each parser.conflicts.slice(0, 3) as c, i (i)}
							<li>{c.text}</li>
						{/each}
					</ul>
					{#if parser.conflicts.length > 3}
						<p>… and {parser.conflicts.length - 3} more, listed under Rules.</p>
					{/if}
					{#if defaults.length > 0}
						<p>
							The parse follows bison’s defaults: a shift/reduce conflict is settled with the shift,
							a reduce/reduce conflict with the rule written first.
							{#if conflictsLink}
								<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- toolLink resolves the path (toolHref) -->
								<a href={conflictsLink.href}>Open the grammar in {conflictsLink.title}</a> to see both
								parses of each conflict.
							{/if}
						</p>
					{/if}
				</Callout>
			{/if}

			{#if translation.diagnostics.some((d) => d.severity !== 'info')}
				<Callout tone="error" title="Problems in the actions">
					<ul class="conflict-list">
						{#each translation.diagnostics
							.filter((d) => d.severity !== 'info')
							.slice(0, 5) as d, i (i)}
							<li>{d.message}</li>
						{/each}
					</ul>
				</Callout>
			{/if}

			<Panel>
				<Tabs tabs={TABS} bind:value={form.view} label="Views of the translation">
					{#snippet children(id)}
						{#if id === 'steps'}
							{#if steps.length > 0}
								<TracePanel {spec} {translation} {stepper} scanRules={scanner?.rules ?? []} />
							{:else}
								<p class="empty">No steps.</p>
							{/if}
						{:else if id === 'result'}
							<ResultPanel {spec} {translation} {showSymbols} />
						{:else if id === 'rules'}
							<RulesPanel
								{spec}
								{parser}
								current={current?.rule ?? null}
								{conflictsLink}
								{tableLink}
							/>
						{:else if scanner && classes}
							<ScannerPanel
								{spec}
								rules={scanner.rules}
								{classes}
								tokens={inputErrors ? null : scanner.scan.tokens}
								number={form.number}
								identifier={form.identifier}
								onchange={setClass}
							/>
						{/if}
					{/snippet}
				</Tabs>
			</Panel>
		</div>
	{:else if inputErrors && scanner && classes}
		<Callout tone="error">
			<p>
				The input has characters no token matches, marked in the input. The scanner’s rules are
				below.
			</p>
		</Callout>
		<Panel title="Scanner">
			<ScannerPanel
				{spec}
				rules={scanner.rules}
				{classes}
				tokens={null}
				number={form.number}
				identifier={form.identifier}
				onchange={setClass}
			/>
		</Panel>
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
	.results {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-width: 0;
	}
	.outcome {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
		font-weight: 500;
	}
	.outcome.accept {
		color: var(--accept);
	}
	.outcome.error,
	.outcome.limit {
		color: var(--reject);
	}
	.conflict-list {
		margin: 0 0 var(--space-2);
		padding-left: 1.2em;
		overflow-wrap: anywhere;
	}
	.empty {
		margin: 0;
		color: var(--text-3);
	}
	/* The rule of the current step, in the grammar file. */
	:global(.sdt-focus) {
		border-radius: 2px;
		background: var(--active-soft);
		box-shadow: inset 0 -2px 0 var(--active);
	}
</style>
