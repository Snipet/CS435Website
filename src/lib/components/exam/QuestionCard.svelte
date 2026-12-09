<script lang="ts">
	import Icon from '$lib/components/ui/Icon.svelte';
	import RichText from './RichText.svelte';
	import { aroundCode, blankMarks, codeBlankMarks, codeSegments } from './format';
	import { answerFor, formatPoints, type Answer } from './grade';
	import { KIND_LABELS, pointsOf, type Question } from './types';

	interface Props {
		question: Question;
		/** The question's number in the exam, from 1. */
		number: number;
		/** The order its options are shown in (indexes into the question's options). */
		order: readonly number[];
		answer: Answer | undefined;
		onanswer: (answer: Answer) => void;
		flagged: boolean;
		onflag: (flagged: boolean) => void;
	}

	let { question: q, number, order, answer, onanswer, flagged, onflag }: Props = $props();

	const uid = $props.id();
	const a = $derived(answerFor(q, answer));
	const points = $derived(pointsOf(q));
	/** Blanks that stand in the prompt or the code block; the others are listed under them. */
	const marked = $derived(
		q.kind === 'fill' ? new Set([...blankMarks(q.prompt), ...codeBlankMarks(q.code ?? '')]) : null
	);
	const listed = $derived(
		q.kind === 'fill' ? q.blanks.map((_, i) => i).filter((i) => !marked?.has(i)) : []
	);
	/** The prompt before and after the code block. */
	const prompt = $derived(q.code === undefined ? [q.prompt, ''] : aroundCode(q.prompt));

	function toggleOption(index: number, on: boolean) {
		if (a.kind !== 'select') return;
		const rest = a.picked.filter((i) => i !== index);
		onanswer({ kind: 'select', picked: (on ? [...rest, index] : rest).sort((x, y) => x - y) });
	}

	function setBlank(index: number, value: string) {
		if (a.kind !== 'fill') return;
		onanswer({ kind: 'fill', values: a.values.map((v, i) => (i === index ? value : v)) });
	}
</script>

{#snippet blankInput(index: number)}
	{#if q.kind === 'fill' && a.kind === 'fill' && q.blanks[index]}
		{@const blank = q.blanks[index]}
		<input
			class={['blank', { wide: blank.wide, short: blank.match === 'number' }]}
			type="text"
			value={a.values[index] ?? ''}
			aria-label={blank.label ?? `Blank ${index + 1}`}
			autocomplete="off"
			autocapitalize="off"
			autocorrect="off"
			spellcheck="false"
			oninput={(e) => setBlank(index, e.currentTarget.value)}
		/>
	{/if}
{/snippet}

<article class={['question', { flagged }]} id="question-{number}" aria-labelledby="{uid}-title">
	<header class="head">
		<h3 class="title" id="{uid}-title" tabindex="-1">Question {number}</h3>
		<span class="kind">{KIND_LABELS[q.kind]}</span>
		<span class="points">{formatPoints(points)} {points === 1 ? 'point' : 'points'}</span>
		<label class="flag">
			<input type="checkbox" checked={flagged} onchange={(e) => onflag(e.currentTarget.checked)} />
			<span>Flag<span class="visually-hidden"> question {number} to come back to</span></span>
		</label>
	</header>

	<div class="prompt" id="{uid}-prompt">
		<RichText text={prompt[0]} block blank={blankInput} />
	</div>

	{#if q.code !== undefined}
		<!-- The code block scrolls sideways on its own; the keyboard reaches it to do so. -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<pre
			class="code"
			tabindex="0"
			role="group"
			aria-label="Code of question {number}">{#each codeSegments(q.code) as s, i (i)}{#if s.type === 'blank'}{@render blankInput(
						s.index
					)}{:else if s.type === 'text'}{s.text}{/if}{/each}</pre>
	{/if}

	{#if prompt[1] !== ''}
		<div class="prompt">
			<RichText text={prompt[1]} block blank={blankInput} />
		</div>
	{/if}

	{#if q.kind === 'select' && a.kind === 'select'}
		<fieldset class="options" aria-describedby="{uid}-prompt">
			<legend class="visually-hidden">Question {number}: select all that apply</legend>
			{#each order as index (index)}
				{@const option = q.options[index]}
				{#if option}
					<label class="option">
						<input
							type="checkbox"
							checked={a.picked.includes(index)}
							onchange={(e) => toggleOption(index, e.currentTarget.checked)}
						/>
						<span class="option-text"><RichText text={option.text} /></span>
					</label>
				{/if}
			{/each}
		</fieldset>
	{:else if q.kind === 'choice' && a.kind === 'choice'}
		<fieldset class="options" aria-describedby="{uid}-prompt">
			<legend class="visually-hidden">Question {number}: select one</legend>
			{#each order as index (index)}
				{@const option = q.options[index]}
				{#if option}
					<label class="option">
						<input
							type="radio"
							name="{uid}-choice"
							checked={a.picked === index}
							onchange={() => onanswer({ kind: 'choice', picked: index })}
						/>
						<span class="option-text"><RichText text={option.text} /></span>
					</label>
				{/if}
			{/each}
			{#if a.picked !== null}
				<button
					class="clear"
					type="button"
					onclick={() => onanswer({ kind: 'choice', picked: null })}
				>
					<Icon name="x" size={13} /> Clear the answer<span class="visually-hidden">
						to question {number}</span
					>
				</button>
			{/if}
		</fieldset>
	{:else if q.kind === 'fill' && a.kind === 'fill'}
		{#if listed.length}
			<div class="listed">
				{#each listed as index (index)}
					<label class="listed-blank">
						<span class="listed-label">{q.blanks[index]?.label ?? `Blank ${index + 1}`}</span>
						<input
							class={[
								'blank',
								{ wide: q.blanks[index]?.wide, short: q.blanks[index]?.match === 'number' }
							]}
							type="text"
							value={a.values[index] ?? ''}
							autocomplete="off"
							autocapitalize="off"
							autocorrect="off"
							spellcheck="false"
							oninput={(e) => setBlank(index, e.currentTarget.value)}
						/>
					</label>
				{/each}
			</div>
		{/if}
	{:else if q.kind === 'open' && a.kind === 'open'}
		<label class="written">
			<span class="visually-hidden">Answer to question {number}</span>
			<textarea
				rows="6"
				value={a.text}
				spellcheck="true"
				oninput={(e) => onanswer({ kind: 'open', text: e.currentTarget.value })}></textarea>
		</label>
		<p class="note">Scored after submitting, against the points a full answer makes.</p>
	{/if}
</article>

<style>
	.question {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: var(--space-4) var(--space-5) var(--space-5);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
		min-width: 0;
		scroll-margin-top: 7.5rem;
	}
	.question.flagged {
		border-color: var(--active);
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
	.title:focus-visible {
		outline-offset: 4px;
		border-radius: var(--radius-sm);
	}
	.kind {
		color: var(--text-2);
		font-size: var(--text-sm);
		font-weight: 500;
	}
	.points {
		color: var(--text-3);
		font-size: var(--text-sm);
	}
	.flag {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		margin-left: auto;
		padding: 2px 8px 2px 6px;
		border: 1px solid var(--border);
		border-radius: 999px;
		color: var(--text-2);
		font-size: var(--text-sm);
		cursor: pointer;
	}
	.flag:hover {
		border-color: var(--border-strong);
	}
	.flagged .flag {
		border-color: var(--active);
		background: var(--active-soft);
		color: var(--active-text);
	}
	input[type='checkbox'],
	input[type='radio'] {
		flex: none;
		width: 1rem;
		height: 1rem;
		margin: 0;
		accent-color: var(--accent);
	}
	.prompt {
		font-size: var(--text-base);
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
	.options {
		display: flex;
		flex-direction: column;
		gap: 2px;
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	.option {
		display: flex;
		align-items: flex-start;
		gap: var(--space-3);
		padding: var(--space-2) var(--space-3);
		border: 1px solid transparent;
		border-radius: var(--radius);
		cursor: pointer;
	}
	.option input {
		margin-top: 0.3rem;
	}
	.option:hover {
		background: var(--surface-2);
	}
	.option:has(input:checked) {
		border-color: var(--accent);
		background: var(--accent-soft);
	}
	.option-text {
		min-width: 0;
		line-height: 1.55;
	}
	.clear {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		align-self: flex-start;
		margin: var(--space-1) 0 0 var(--space-3);
		padding: 2px 8px;
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--text-3);
		font-size: var(--text-sm);
		cursor: pointer;
	}
	.clear:hover {
		background: var(--surface-2);
		color: var(--text);
	}
	.blank {
		width: 9.5rem;
		max-width: 100%;
		height: 1.9rem;
		margin: 2px 1px;
		padding: 0 8px;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--bg);
		color: var(--text);
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		font-variant-ligatures: none;
		vertical-align: baseline;
	}
	.blank.wide {
		width: 19rem;
	}
	.blank.short {
		width: 5.5rem;
	}
	.blank:hover {
		border-color: var(--text-3);
	}
	.blank:focus-visible {
		border-color: var(--accent);
		outline-offset: 1px;
	}
	.listed {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	.listed-blank {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-3);
	}
	.listed-label {
		color: var(--text-2);
		font-size: var(--text-sm);
		font-weight: 500;
	}
	.written {
		display: block;
	}
	textarea {
		display: block;
		width: 100%;
		min-height: 7rem;
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border-strong);
		border-radius: var(--radius);
		background: var(--bg);
		color: var(--text);
		font-size: var(--text-sm);
		line-height: 1.6;
		resize: vertical;
	}
	textarea:hover {
		border-color: var(--text-3);
	}
	textarea:focus-visible {
		border-color: var(--accent);
		outline-offset: 1px;
	}
	.note {
		margin: 0;
		color: var(--text-3);
		font-size: var(--text-sm);
	}
	@media (max-width: 480px) {
		.question {
			padding: var(--space-3) var(--space-4) var(--space-4);
		}
		.option {
			padding: var(--space-2);
			gap: var(--space-2);
		}
	}
</style>
