<script lang="ts">
	import CitationTag from '$lib/components/ui/CitationTag.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import RichText from './RichText.svelte';
	import { aroundCode, codeSegments } from './format';
	import {
		answerFor,
		formatPoints,
		type Answer,
		type Mark,
		type Outcome,
		type SelfMark
	} from './grade';
	import { matches } from './match';
	import { KIND_LABELS, type Question } from './types';

	interface Props {
		question: Question;
		/** The question's number in the exam, from 1. */
		number: number;
		/** The order its options were shown in. */
		order: readonly number[];
		answer: Answer | undefined;
		mark: Mark;
		self: SelfMark | undefined;
		/** The writer's own marks changed. */
		onself: (self: SelfMark) => void;
		flagged: boolean;
		/** The question's topic. */
		topic: string;
		/** Where the topic is on this site: the review list, a tool. */
		links: readonly { href: string; label: string }[];
	}

	let {
		question: q,
		number,
		order,
		answer,
		mark,
		self,
		onself,
		flagged,
		topic,
		links
	}: Props = $props();

	const uid = $props.id();
	const a = $derived(answerFor(q, answer));
	/** The prompt before and after the code block. */
	const prompt = $derived(q.code === undefined ? [q.prompt, ''] : aroundCode(q.prompt));

	const OUTCOME: Record<Outcome, string> = {
		correct: 'Correct',
		partial: 'Partly correct',
		incorrect: 'Incorrect',
		blank: 'Not answered',
		unscored: 'To be scored'
	};

	/** A blank whose typed answer the key does not accept can be counted as correct by its writer. */
	function overrule(index: number, on: boolean) {
		const blanks = { ...(self?.blanks ?? {}) };
		if (on) blanks[index] = true;
		else delete blanks[index];
		onself({ ...self, blanks });
	}

	function tick(index: number, on: boolean) {
		if (q.kind !== 'open') return;
		const rubric = q.rubric.map((_, i) => (i === index ? on : (self?.rubric?.[i] ?? false)));
		onself({ ...self, rubric });
	}

	function scoreNone() {
		if (q.kind !== 'open') return;
		onself({ ...self, rubric: q.rubric.map(() => false) });
	}

	/**
	 * What an option's row says: whether it is a correct answer, and what was done with
	 * it. In a multiple-choice question only the selected option and the correct one say
	 * anything.
	 */
	function verdict(correct: boolean, picked: boolean): string {
		if (q.kind === 'choice') {
			if (correct) return picked ? 'The correct answer, selected.' : 'The correct answer.';
			return picked ? 'Selected, but not the correct answer.' : '';
		}
		if (correct) return picked ? 'Correct answer, selected.' : 'Correct answer, not selected.';
		return picked ? 'Not a correct answer, but selected.' : 'Not a correct answer, not selected.';
	}
</script>

<!-- A blank in the prompt or the code: what was typed, marked right or wrong. -->
{#snippet typed(index: number)}
	{#if q.kind === 'fill' && a.kind === 'fill'}
		{@const value = a.values[index] ?? ''}
		{@const right = mark.parts[index] ?? false}
		<span class={['typed', right ? 'right' : 'wrong']}
			><span class="visually-hidden">Blank {index + 1}, {right ? 'correct' : 'incorrect'}:</span
			>{value.trim() === '' ? '(empty)' : value}</span
		>
	{/if}
{/snippet}

<article class={['review', mark.outcome]} id="question-{number}" aria-labelledby="{uid}-title">
	<header class="head">
		<h3 class="title" id="{uid}-title" tabindex="-1">Question {number}</h3>
		<span class="kind">{KIND_LABELS[q.kind]}</span>
		{#if flagged}<span class="was-flagged">Flagged</span>{/if}
		<span class="score">
			<span class={['outcome', mark.outcome]}>
				{#if mark.outcome === 'correct'}<Icon
						name="check"
						size={14}
					/>{:else if mark.outcome === 'incorrect' || mark.outcome === 'blank'}<Icon
						name="x"
						size={14}
					/>{/if}
				{OUTCOME[mark.outcome]}
			</span>
			<span class="points"
				>{mark.earned === null ? '–' : formatPoints(mark.earned)} / {formatPoints(
					mark.points
				)}</span
			>
		</span>
	</header>

	<div class="prompt">
		<RichText text={prompt[0]} block blank={typed} />
	</div>

	{#if q.code !== undefined}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<pre
			class="code"
			tabindex="0"
			role="group"
			aria-label="Code of question {number}">{#each codeSegments(q.code) as s, i (i)}{#if s.type === 'blank'}{@render typed(
						s.index
					)}{:else if s.type === 'text'}{s.text}{/if}{/each}</pre>
	{/if}

	{#if prompt[1] !== ''}
		<div class="prompt">
			<RichText text={prompt[1]} block blank={typed} />
		</div>
	{/if}

	{#if (q.kind === 'select' || q.kind === 'choice') && (a.kind === 'select' || a.kind === 'choice')}
		{@const picked = a.kind === 'select' ? a.picked : a.picked === null ? [] : [a.picked]}
		<ul class="options">
			{#each order as index (index)}
				{@const option = q.options[index]}
				{#if option}
					{@const on = picked.includes(index)}
					{@const right = on === option.correct}
					{@const quiet = q.kind === 'choice' && !on && !option.correct}
					{@const says = verdict(option.correct, on)}
					<li class={['option', { correct: option.correct, missed: !right }]}>
						<span class={['mark', right ? 'right' : 'wrong']}>
							{#if !quiet}
								<Icon name={right ? 'check' : 'x'} size={15} />
								<span class="visually-hidden">{right ? 'Marked rightly' : 'Marked wrongly'}:</span>
							{/if}
						</span>
						<span class="box" aria-hidden="true"
							>{on ? (q.kind === 'select' ? '☑' : '◉') : q.kind === 'select' ? '☐' : '○'}</span
						>
						<div class="option-body">
							<p class="option-text"><RichText text={option.text} /></p>
							<p class="why">
								{#if says !== ''}
									<span class={['verdict', option.correct ? 'is-correct' : 'is-not']}>{says}</span>
								{/if}
								<RichText text={option.why} />
							</p>
						</div>
					</li>
				{/if}
			{/each}
		</ul>
	{:else if q.kind === 'fill' && a.kind === 'fill'}
		<ul class="blanks">
			{#each q.blanks as blank, index (index)}
				{@const value = a.values[index] ?? ''}
				{@const auto = matches(blank, value)}
				{@const right = mark.parts[index] ?? false}
				<li class={['blank-row', right ? 'right' : 'wrong']}>
					<span class="blank-name">{blank.label ?? `Blank ${index + 1}`}</span>
					<span class="blank-given">
						<span class="tag">Typed</span>
						{#if value.trim() === ''}<span class="empty">nothing</span>{:else}<code>{value}</code
							>{/if}
						<span class={['verdict', right ? 'is-correct' : 'is-wrong']}
							>{right ? (auto ? 'Correct' : 'Counted as correct') : 'Incorrect'}</span
						>
					</span>
					<span class="blank-key">
						<span class="tag">Key</span>
						<code>{blank.answer}</code>
						{#if blank.accept?.length}
							<span class="also"
								>also accepted:
								{#each blank.accept as other, i (i)}{i > 0 ? ', ' : ''}<code>{other}</code
									>{/each}</span
							>
						{/if}
					</span>
					{#if !auto && value.trim() !== ''}
						<label class="overrule">
							<input
								type="checkbox"
								checked={self?.blanks?.[index] === true}
								onchange={(e) => overrule(index, e.currentTarget.checked)}
							/>
							<span
								>Count my answer as correct<span class="visually-hidden">
									for {blank.label ?? `blank ${index + 1}`} of question {number}</span
								></span
							>
						</label>
					{/if}
				</li>
			{/each}
		</ul>
	{:else if q.kind === 'open' && a.kind === 'open'}
		<div class="written">
			<p class="tag">Written</p>
			{#if a.text.trim() === ''}
				<p class="empty">Nothing.</p>
			{:else}
				<p class="written-text">{a.text}</p>
			{/if}
		</div>
		<div class="model">
			<p class="tag">Model answer</p>
			<RichText text={q.answer} block />
		</div>
		{#if a.text.trim() !== ''}
			<fieldset class="rubric">
				<legend>Tick each point the written answer makes</legend>
				{#each q.rubric as point, index (index)}
					<label class="rubric-point">
						<input
							type="checkbox"
							checked={self?.rubric?.[index] ?? false}
							onchange={(e) => tick(index, e.currentTarget.checked)}
						/>
						<span><RichText text={point} /></span>
					</label>
				{/each}
				{#if !self?.rubric}
					<button class="none" type="button" onclick={scoreNone}>
						It makes none of them<span class="visually-hidden"> (question {number})</span>
					</button>
				{/if}
			</fieldset>
		{:else}
			<ul class="rubric-read">
				{#each q.rubric as point, index (index)}
					<li><RichText text={point} /></li>
				{/each}
			</ul>
		{/if}
	{/if}

	<div class="explanation">
		<p class="tag">Explanation</p>
		<RichText text={q.explanation} block />
	</div>

	<footer class="meta">
		<CitationTag cite={q.cite} />
		<span class="topic">{topic}</span>
		{#each links as link (link.href)}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the page resolves the paths it passes -->
			<a href={link.href}>{link.label}</a>
		{/each}
	</footer>
</article>

<style>
	.review {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: var(--space-4) var(--space-5) var(--space-4);
		border: 1px solid var(--border);
		border-left-width: 4px;
		border-radius: var(--radius-lg);
		background: var(--surface);
		min-width: 0;
		scroll-margin-top: 5rem;
	}
	.review.correct {
		border-left-color: var(--accept);
	}
	.review.partial,
	.review.unscored {
		border-left-color: var(--active);
	}
	.review.incorrect,
	.review.blank {
		border-left-color: var(--reject);
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-1) var(--space-3);
	}
	.title {
		margin: 0;
		font-size: var(--text-lg);
	}
	.kind {
		color: var(--text-2);
		font-size: var(--text-sm);
		font-weight: 500;
	}
	.was-flagged {
		padding: 0 8px;
		border: 1px solid var(--active);
		border-radius: 999px;
		background: var(--active-soft);
		color: var(--active-text);
		font-size: var(--text-xs);
		font-weight: 500;
	}
	.score {
		display: inline-flex;
		align-items: baseline;
		gap: var(--space-3);
		margin-left: auto;
	}
	.outcome {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: var(--text-sm);
		font-weight: 600;
	}
	.outcome.correct {
		color: var(--accept);
	}
	.outcome.partial,
	.outcome.unscored {
		color: var(--active-text);
	}
	.outcome.incorrect,
	.outcome.blank {
		color: var(--reject);
	}
	.points {
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.prompt {
		line-height: 1.65;
	}
	/* Positioned, so that the hidden labels of its blanks scroll with it and never widen the page. */
	.code {
		position: relative;
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface-2);
		font-size: var(--text-sm);
		line-height: 1.7;
		overflow-x: auto;
		white-space: pre;
	}
	.typed {
		display: inline-block;
		margin: 1px;
		padding: 0 6px;
		border: 1px solid;
		border-radius: var(--radius-sm);
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		white-space: pre-wrap;
	}
	.typed.right {
		border-color: var(--accept);
		background: var(--accept-soft);
		color: var(--accept);
	}
	.typed.wrong {
		border-color: var(--reject);
		background: var(--reject-soft);
		color: var(--reject);
	}
	.tag {
		margin: 0;
		color: var(--text-3);
		font-size: var(--text-xs);
		font-weight: 600;
		letter-spacing: 0.05em;
		text-transform: uppercase;
	}
	.options,
	.blanks,
	.rubric-read {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.option {
		display: flex;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	.option.missed {
		border-color: var(--reject);
		background: var(--reject-soft);
	}
	.mark {
		flex: none;
		display: inline-flex;
		align-items: center;
		width: 15px;
		height: 1.55rem;
	}
	.mark.right {
		color: var(--accept);
	}
	.mark.wrong {
		color: var(--reject);
	}
	.box {
		flex: none;
		width: 1.1rem;
		color: var(--text-2);
		font-size: var(--text-base);
		line-height: 1.55;
		text-align: center;
	}
	.option-body {
		min-width: 0;
	}
	.option-text {
		margin: 0;
		line-height: 1.55;
	}
	.why {
		margin: 2px 0 0;
		color: var(--text-2);
		font-size: var(--text-sm);
		line-height: 1.5;
	}
	.verdict {
		font-weight: 600;
	}
	.verdict.is-correct {
		color: var(--accept);
	}
	.verdict.is-wrong {
		color: var(--reject);
	}
	.verdict.is-not {
		color: var(--text);
	}
	.blank-row {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 2px;
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border);
		border-left-width: 3px;
		border-radius: var(--radius);
	}
	.blank-row.right {
		border-left-color: var(--accept);
	}
	.blank-row.wrong {
		border-left-color: var(--reject);
	}
	.blank-name {
		font-size: var(--text-sm);
		font-weight: 600;
	}
	.blank-given,
	.blank-key {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-1) var(--space-2);
		min-width: 0;
		font-size: var(--text-sm);
	}
	.blank-given code,
	.blank-key code {
		overflow-wrap: anywhere;
		white-space: pre-wrap;
	}
	.also,
	.empty {
		color: var(--text-3);
	}
	.empty {
		margin: 0;
		font-size: var(--text-sm);
		font-style: italic;
	}
	.overrule,
	.rubric-point {
		display: flex;
		align-items: flex-start;
		gap: var(--space-2);
		font-size: var(--text-sm);
		cursor: pointer;
	}
	.overrule {
		margin-top: 2px;
		color: var(--text-2);
	}
	input[type='checkbox'] {
		flex: none;
		width: 1rem;
		height: 1rem;
		margin: 0.2rem 0 0;
		accent-color: var(--accent);
	}
	.written,
	.model,
	.explanation {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
		font-size: var(--text-sm);
		line-height: 1.6;
	}
	.written-text {
		margin: 0;
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface-2);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.rubric {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		margin: 0;
		padding: var(--space-3);
		border: 1px solid var(--active);
		border-radius: var(--radius);
		min-width: 0;
	}
	.rubric legend {
		padding: 0 var(--space-1);
		color: var(--text);
		font-size: var(--text-sm);
		font-weight: 600;
	}
	.rubric-read {
		padding-left: var(--space-5);
		list-style: disc;
		color: var(--text-2);
		font-size: var(--text-sm);
	}
	.none {
		align-self: flex-start;
		padding: 2px 10px;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text-2);
		font-size: var(--text-sm);
		cursor: pointer;
	}
	.none:hover {
		border-color: var(--text-3);
		color: var(--text);
	}
	.explanation {
		padding-top: var(--space-3);
		border-top: 1px solid var(--border);
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-3);
		min-width: 0;
		color: var(--text-3);
		font-size: var(--text-sm);
	}
	@media (max-width: 480px) {
		.review {
			padding: var(--space-3) var(--space-4);
		}
		.score {
			margin-left: 0;
			width: 100%;
			justify-content: space-between;
		}
	}
</style>
