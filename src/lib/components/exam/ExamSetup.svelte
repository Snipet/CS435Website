<script lang="ts">
	import Button from '$lib/components/ui/Button.svelte';
	import NumberField from '$lib/components/ui/NumberField.svelte';
	import SegmentedControl from '$lib/components/ui/SegmentedControl.svelte';
	import Select from '$lib/components/ui/Select.svelte';
	import Toggle from '$lib/components/ui/Toggle.svelte';
	import {
		clock,
		duration,
		secondsLeft,
		seenCount,
		type Attempt,
		type PastAttempt
	} from './attempt';
	import {
		COUNT_RANGE,
		ORDER_LABELS,
		PAGES_RANGE,
		SCHEME_LABELS,
		SCHEME_NOTES,
		drawable,
		eligible,
		pageSizes,
		type ExamSettings,
		type Order,
		type Scheme,
		type Seen
	} from './draw';
	import { formatPoints, progress } from './grade';
	import { KIND_LABELS, type ExamTopic, type Question, type QuestionKind } from './types';

	interface Props {
		settings: ExamSettings;
		topics: readonly ExamTopic[];
		bank: readonly Question[];
		/** How often each question was drawn in this browser. */
		seen: Seen;
		/** Earlier attempts, newest first. */
		past: readonly PastAttempt[];
		/** The attempt kept in this browser, in progress or submitted. */
		stored: Attempt | null;
		/** The time now, in milliseconds; 0 before the page runs. */
		now: number;
		/** False when the browser does not keep what the page stores. */
		saving: boolean;
		onstart: () => void;
		/** Opens the stored attempt: the exam in progress, or the results. */
		onopen: () => void;
		ondiscard: () => void;
		/** Forgets which questions were drawn and the earlier attempts. */
		onforget: () => void;
	}

	let {
		settings = $bindable(),
		topics,
		bank,
		seen,
		past,
		stored,
		now,
		saving,
		onstart,
		onopen,
		ondiscard,
		onforget
	}: Props = $props();

	const uid = $props.id();

	const MINUTES = [0, 30, 45, 60, 75, 90, 120, 150, 180].map((m) => ({
		value: m,
		label: m === 0 ? 'No limit' : duration(m * 60)
	}));
	const ORDERS = (Object.keys(ORDER_LABELS) as Order[]).map((value) => ({
		value,
		label: ORDER_LABELS[value]
	}));
	const SCHEMES = (Object.keys(SCHEME_LABELS) as Scheme[]).map((value) => ({
		value,
		label: SCHEME_LABELS[value]
	}));
	const KINDS: readonly QuestionKind[] = ['select', 'fill', 'open', 'choice'];

	/** With no topic ticked there is nothing to draw from; the settings keep the last list that had one. */
	let none = $state(false);
	const chosen = $derived(
		none
			? new Set<string>()
			: new Set(settings.topics.length ? settings.topics : topics.map((t) => t.id))
	);

	function choose(next: ReadonlySet<string>) {
		none = next.size === 0;
		if (none) return;
		const list = topics.filter((t) => next.has(t.id)).map((t) => t.id);
		settings.topics = list.length === topics.length ? [] : list;
	}

	function toggleTopic(id: string, on: boolean) {
		const ids = topics.map((t) => t.id);
		choose(new Set(ids.filter((t) => (t === id ? on : chosen.has(t)))));
	}

	const perTopic = $derived(
		new Map(topics.map((t) => [t.id, bank.filter((q) => q.topic === t.id).length]))
	);
	const perKind = $derived(new Map(KINDS.map((k) => [k, bank.filter((q) => q.kind === k).length])));
	/** The questions of the chosen topics. */
	const inTopics = $derived(none ? [] : eligible(bank, settings));
	/** How many questions an exam of these settings can take: a group counts once. */
	const pool = $derived(drawable(inTopics));
	const count = $derived(Math.min(settings.count, pool));
	const sizes = $derived(pageSizes(count, settings.pages));
	const drawn = $derived(seenCount(seen, bank));

	const byId = $derived(new Map(bank.map((q) => [q.id, q])));
	const storedAnswered = $derived(
		stored
			? stored.exam.items.filter((item) => {
					const q = byId.get(item.id);
					return q && progress(q, stored.answers[item.id]) === 'done';
				}).length
			: 0
	);
	const storedLeft = $derived(stored && now > 0 ? secondsLeft(stored, now) : null);

	const when = (at: number) =>
		new Date(at).toLocaleString(undefined, {
			month: 'short',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit'
		});
</script>

<div class="setup">
	{#if stored}
		<div class="stored" role="group" aria-labelledby="{uid}-stored">
			{#if stored.submittedAt === null}
				<h2 id="{uid}-stored">An exam is in progress</h2>
				<p>
					{storedAnswered} of {stored.exam.items.length} questions answered{#if storedLeft !== null}{storedLeft >
						0
							? `, ${clock(storedLeft)} left`
							: ', the time limit has passed'}{/if}. Starting a new exam discards it.
				</p>
				<div class="stored-actions">
					<Button variant="primary" onclick={onopen}>Resume the exam</Button>
					<Button variant="ghost" onclick={ondiscard}>Discard it</Button>
				</div>
			{:else}
				<h2 id="{uid}-stored">The last exam is submitted</h2>
				<p>Its answers, key and explanations are kept until the next exam starts.</p>
				<div class="stored-actions">
					<Button onclick={onopen}>See the results</Button>
				</div>
			{/if}
		</div>
	{/if}

	<form
		class="settings"
		aria-labelledby="{uid}-settings"
		onsubmit={(e) => {
			e.preventDefault();
			if (pool > 0) onstart();
		}}
	>
		<h2 id="{uid}-settings">Exam settings</h2>

		<div class="row">
			<NumberField
				label="Questions"
				bind:value={settings.count}
				min={COUNT_RANGE[0]}
				max={COUNT_RANGE[1]}
			/>
			<NumberField
				label="Pages"
				bind:value={settings.pages}
				min={PAGES_RANGE[0]}
				max={PAGES_RANGE[1]}
			/>
			<Select label="Time limit" bind:value={settings.minutes} options={MINUTES} />
		</div>

		<div class="row">
			<div class="field">
				<SegmentedControl
					label="Question order"
					showLabel
					bind:value={settings.order}
					options={ORDERS}
				/>
				<p class="hint">
					{settings.order === 'random'
						? 'Questions of all topics are mixed.'
						: 'Questions follow the order of the topics below, which is that of the final review list.'}
				</p>
			</div>
		</div>

		<div class="toggles">
			<Toggle
				bind:checked={settings.shuffleOptions}
				label="Shuffle the answer options"
				description="The options of each select-all and multiple-choice question are put in a new order for every exam."
			/>
			<Toggle
				bind:checked={settings.preferUnseen}
				label="Take questions not drawn before first"
				description="Questions drawn in fewer earlier exams in this browser go first."
			/>
		</div>

		<div class="field">
			<Select label="Select-all scoring" bind:value={settings.scheme} options={SCHEMES} />
			<p class="hint">{SCHEME_NOTES[settings.scheme]}</p>
		</div>

		<fieldset class="topics">
			<legend>Topics</legend>
			<div class="topic-actions">
				<button type="button" class="link" onclick={() => choose(new Set(topics.map((t) => t.id)))}
					>All</button
				>
				<button type="button" class="link" onclick={() => choose(new Set())}>None</button>
			</div>
			<ul>
				{#each topics as topic (topic.id)}
					<li>
						<label class="topic">
							<input
								type="checkbox"
								checked={chosen.has(topic.id)}
								onchange={(e) => toggleTopic(topic.id, e.currentTarget.checked)}
							/>
							<span class="topic-title">{topic.title}</span>
							<span class="topic-count"
								>{perTopic.get(topic.id) ?? 0}<span class="visually-hidden"> questions</span></span
							>
						</label>
					</li>
				{/each}
			</ul>
		</fieldset>

		<div class="start">
			<p class="plan" aria-live="polite">
				{#if pool === 0}
					No topic is chosen.
				{:else}
					{count} questions on {sizes.length}
					{sizes.length === 1 ? 'page' : 'pages'} ({sizes.join(', ')}), drawn from {inTopics.length}.
					{#if count < settings.count}With one question of a group at most, the chosen topics give
						{pool}.{/if}
				{/if}
			</p>
			<Button variant="primary" type="submit" disabled={pool === 0}>Start the exam</Button>
		</div>
	</form>

	<div class="about" role="group" aria-labelledby="{uid}-about">
		<h2 id="{uid}-about">The bank</h2>
		<p>
			{bank.length} questions on {topics.length} topics:
			{#each KINDS as kind, i (kind)}{i > 0 ? ', ' : ''}{perKind.get(kind) ?? 0}
				{KIND_LABELS[kind].toLowerCase()}{/each}. Questions on one problem form a group, and an exam
			takes at most one question of a group.
		</p>
		<dl class="kinds">
			<dt>{KIND_LABELS.select}</dt>
			<dd>4 to 10 options, any number of them correct; scored by the scheme chosen above.</dd>
			<dt>{KIND_LABELS.fill}</dt>
			<dd>
				A typed answer is compared with the key without regard to spacing, or to letter case except
				in a single-letter symbol (<code>b</code> is not <code>B</code>); <code>-&gt;</code> counts
				as →, <code>epsilon</code> as ε. In the results, an answer the key does not accept can be counted
				as correct by hand.
			</dd>
			<dt>{KIND_LABELS.open}</dt>
			<dd>
				Scored after submitting by ticking, against a model answer, the points the written answer
				makes.
			</dd>
			<dt>{KIND_LABELS.choice}</dt>
			<dd>One option is correct.</dd>
		</dl>
		{#if !saving}
			<p class="unsaved">
				This browser does not keep site data, so an exam in progress and the record of earlier exams
				last only until the page is closed.
			</p>
		{/if}
	</div>

	{#if past.length || drawn > 0}
		<div class="past" role="group" aria-labelledby="{uid}-past">
			<h2 id="{uid}-past">Earlier exams in this browser</h2>
			<p>{drawn} of the bank’s {bank.length} questions drawn so far.</p>
			{#if past.length}
				<!-- A table that scrolls sideways is reached by keyboard to do so. -->
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div class="past-table" role="region" aria-label="Earlier exams" tabindex="0">
					<table>
						<thead>
							<tr>
								<th scope="col">Submitted</th>
								<th scope="col" class="num">Questions</th>
								<th scope="col" class="num">Points</th>
								<th scope="col" class="num">Time</th>
							</tr>
						</thead>
						<tbody>
							{#each past as p (p.at)}
								<tr>
									<td>{when(p.at)}</td>
									<td class="num">{p.count}</td>
									<td class="num"
										>{formatPoints(p.earned)} / {formatPoints(
											p.points - p.pending
										)}{#if p.pending > 0}
											<span class="pending">(+{formatPoints(p.pending)} unscored)</span>{/if}</td
									>
									<td class="num">{duration(p.seconds)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
			<Button size="sm" variant="ghost" onclick={onforget}>Forget the earlier exams</Button>
		</div>
	{/if}
</div>

<style>
	.setup {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
		max-width: 56rem;
	}
	h2 {
		margin: 0;
		font-size: var(--text-xl);
	}
	.stored,
	.settings,
	.about,
	.past {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		padding: var(--space-4) var(--space-5) var(--space-5);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		background: var(--surface);
		min-width: 0;
	}
	.stored {
		gap: var(--space-3);
		border-color: var(--accent);
	}
	.stored p,
	.about p,
	.past p {
		margin: 0;
		color: var(--text-2);
	}
	.stored-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-4) var(--space-5);
	}
	.row > :global(*) {
		flex: 0 1 11rem;
		min-width: 0;
	}
	.row > .field {
		flex: 1 1 100%;
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		min-width: 0;
		max-width: 40rem;
	}
	.field :global(select) {
		max-width: 100%;
	}
	.hint {
		margin: 0;
		color: var(--text-3);
		font-size: var(--text-sm);
		line-height: 1.5;
	}
	.toggles {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}
	.topics {
		position: relative;
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	.topics legend {
		padding: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
		font-weight: 500;
	}
	.topic-actions {
		display: flex;
		gap: var(--space-3);
		margin: 2px 0 var(--space-2);
	}
	.link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--accent);
		font-size: var(--text-sm);
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.18em;
		cursor: pointer;
	}
	.link:hover {
		color: var(--accent-hover);
	}
	.topics ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
		gap: 2px var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.topic {
		display: flex;
		align-items: flex-start;
		gap: var(--space-2);
		padding: 4px 6px;
		border-radius: var(--radius-sm);
		font-size: var(--text-sm);
		cursor: pointer;
	}
	.topic:hover {
		background: var(--surface-2);
	}
	.topic input {
		flex: none;
		width: 1rem;
		height: 1rem;
		margin: 0.2rem 0 0;
		accent-color: var(--accent);
	}
	.topic-title {
		flex: 1;
		min-width: 0;
	}
	.topic-count {
		color: var(--text-3);
		font-variant-numeric: tabular-nums;
	}
	.start {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3) var(--space-5);
		padding-top: var(--space-4);
		border-top: 1px solid var(--border);
	}
	.plan {
		flex: 1 1 16rem;
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
	}
	.kinds {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 2px;
		margin: 0;
		font-size: var(--text-sm);
	}
	.kinds dt {
		font-weight: 600;
	}
	.kinds dd {
		margin: 0 0 var(--space-2);
		color: var(--text-2);
	}
	.unsaved {
		font-size: var(--text-sm);
	}
	.past-table {
		border: 1px solid var(--border);
		border-radius: var(--radius);
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-sm);
	}
	th,
	td {
		padding: var(--space-2) var(--space-3);
		border-bottom: 1px solid var(--border);
		text-align: left;
		white-space: nowrap;
	}
	thead th {
		color: var(--text-3);
		font-size: var(--text-xs);
		font-weight: 600;
		letter-spacing: 0.05em;
		text-transform: uppercase;
	}
	tbody tr:last-child td {
		border-bottom: 0;
	}
	.num {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.pending {
		color: var(--text-3);
	}
	.past :global(button) {
		align-self: flex-start;
	}
	@media (max-width: 480px) {
		.stored,
		.settings,
		.about,
		.past {
			padding: var(--space-3) var(--space-4) var(--space-4);
		}
	}
</style>
