<script lang="ts">
	import { tick } from 'svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Callout from '$lib/components/ui/Callout.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import QuestionCard from './QuestionCard.svelte';
	import { clock, secondsLeft, type Attempt } from './attempt';
	import { pageStarts } from './draw';
	import { progress, type Answer } from './grade';
	import type { Question } from './types';

	interface Props {
		attempt: Attempt;
		/** The attempt's questions in exam order. */
		questions: readonly Question[];
		onanswer: (id: string, answer: Answer) => void;
		onflag: (id: string, flagged: boolean) => void;
		onpage: (page: number) => void;
		onsubmit: () => void;
		/** The attempt is given up without being submitted. */
		onquit: () => void;
	}

	let { attempt, questions, onanswer, onflag, onpage, onsubmit, onquit }: Props = $props();

	const starts = $derived(pageStarts(attempt.exam));
	const pageCount = $derived(attempt.exam.pages.length);
	const page = $derived(Math.min(attempt.page, pageCount - 1));
	const first = $derived(starts[page] ?? 0);
	const shown = $derived(questions.slice(first, first + (attempt.exam.pages[page] ?? 0)));
	const flagged = $derived(new Set(attempt.flagged));
	const states = $derived(questions.map((q) => progress(q, attempt.answers[q.id])));
	const answered = $derived(states.filter((s) => s === 'done').length);
	/** Numbers (from 1) of the questions without a full answer. */
	const open = $derived(states.flatMap((s, i) => (s === 'done' ? [] : [i + 1])));

	/** The clock: it starts at the attempt's start and follows the time once the page runs. */
	let now = $state(0);
	$effect(() => {
		now = Date.now();
		const timer = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(timer);
	});
	const left = $derived(secondsLeft(attempt, now || attempt.startedAt));

	let confirming = $state<'submit' | 'quit' | null>(null);
	/** On a narrow screen the navigator is opened from the bar; a wide one always shows it. */
	let navOpen = $state(false);
	/**
	 * The navigator's buttons are one tab stop, moved through with the arrow keys:
	 * the button that takes focus on Tab, `null` for the current page's first question.
	 */
	let rove = $state<string | null>(null);
	const stop = (key: string) => (key === (rove ?? `q${first}`) ? 0 : -1);
	/** Read out by screen readers: time marks and what a jump did. */
	let status = $state('');
	let heading: HTMLElement | undefined = $state();
	let confirmEl: HTMLElement | undefined = $state();
	let submitEl: HTMLButtonElement | undefined = $state();

	const MARKS = [
		[600, '10 minutes left.'],
		[60, '1 minute left.'],
		[0, 'The time limit has passed.']
	] as const;
	let lastLeft: number | null = null;
	$effect(() => {
		const current = left;
		if (current !== null && lastLeft !== null) {
			for (const [at, text] of MARKS) if (lastLeft > at && current <= at) status = text;
		}
		lastLeft = current;
	});

	async function go(to: number, question?: number) {
		confirming = null;
		navOpen = false;
		rove = null;
		onpage(Math.max(0, Math.min(pageCount - 1, to)));
		await tick();
		if (question !== undefined) {
			const el = document.getElementById(`question-${question}`);
			el?.scrollIntoView({ block: 'start' });
			el?.querySelector<HTMLElement>('h3')?.focus({ preventScroll: true });
			return;
		}
		heading?.scrollIntoView({ block: 'start' });
		heading?.focus({ preventScroll: true });
	}

	function pageOfQuestion(number: number): number {
		let at = 0;
		for (let i = 0; i < starts.length; i++) if ((starts[i] ?? 0) < number) at = i;
		return at;
	}

	/** What had focus when the panel was asked for: it gets focus back when the panel closes. */
	let asker: HTMLElement | null = null;

	async function ask(what: 'submit' | 'quit') {
		asker = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		confirming = what;
		await tick();
		confirmEl?.scrollIntoView({ block: 'nearest' });
		confirmEl?.focus({ preventScroll: true });
	}

	async function cancel() {
		confirming = null;
		await tick();
		if (asker?.isConnected && asker.offsetParent !== null) asker.focus();
		else (submitEl ?? heading)?.focus();
	}

	/** Arrow keys, Home and End move between the navigator's buttons. */
	function roveKey(event: KeyboardEvent) {
		const step: Record<string, number> = {
			ArrowRight: 1,
			ArrowDown: 1,
			ArrowLeft: -1,
			ArrowUp: -1
		};
		const buttons = [
			...(event.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button')
		];
		const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
		if (at < 0) return;
		let to: number;
		if (event.key in step) to = at + (step[event.key] ?? 0);
		else if (event.key === 'Home') to = 0;
		else if (event.key === 'End') to = buttons.length - 1;
		else return;
		event.preventDefault();
		buttons[Math.max(0, Math.min(buttons.length - 1, to))]?.focus();
	}

	/** Escape closes the panel that asks before submitting or ending. */
	function confirmKey(event: KeyboardEvent) {
		if (confirming === null || event.key !== 'Escape') return;
		event.preventDefault();
		cancel();
	}

	function label(index: number): string {
		const state = states[index];
		const parts = [
			`Question ${index + 1}`,
			state === 'done' ? 'answered' : state === 'part' ? 'partly answered' : 'not answered'
		];
		if (flagged.has(questions[index]?.id ?? '')) parts.push('flagged');
		return parts.join(', ');
	}
</script>

<svelte:window onkeydown={confirmKey} />

<section class="runner" aria-labelledby="exam-page-title">
	<div class="bar">
		<h2 class="where" id="exam-page-title" tabindex="-1" bind:this={heading}>
			Page {page + 1} of {pageCount}
		</h2>
		<p class="count">
			{answered} of {questions.length} answered{#if attempt.flagged.length}, {attempt.flagged
					.length} flagged{/if}
		</p>
		<Button
			class="nav-toggle"
			size="sm"
			aria-expanded={navOpen}
			aria-controls="exam-navigator"
			onclick={() => (navOpen = !navOpen)}
		>
			{#snippet icon()}<Icon name={navOpen ? 'chevron-up' : 'chevron-down'} />{/snippet}
			Questions
		</Button>
		{#if left !== null}
			<p class={['timer', { over: left <= 0, low: left > 0 && left <= 600 }]} role="timer">
				{#if left > 0}
					<span class="timer-label">Time left</span>
					<span class="timer-clock">{clock(left)}</span>
				{:else}
					<span class="timer-label">Time is up</span>
				{/if}
			</p>
		{/if}
	</div>

	<div class="layout">
		<nav
			class={['navigator', { closed: !navOpen }]}
			id="exam-navigator"
			aria-label="Questions of the exam"
		>
			<div
				class="nav-pages"
				role="toolbar"
				aria-label="Go to a page or a question (arrow keys move between them)"
				tabindex="-1"
				onkeydown={roveKey}
			>
				{#each attempt.exam.pages as size, p (p)}
					<div class={['nav-page', { current: p === page }]}>
						<button
							class="nav-page-name"
							type="button"
							tabindex={stop(`p${p}`)}
							aria-current={p === page ? 'page' : undefined}
							onfocus={() => (rove = `p${p}`)}
							onclick={() => go(p)}>Page {p + 1}</button
						>
						<ol class="nav-questions" start={(starts[p] ?? 0) + 1}>
							{#each { length: size }, k (k)}
								{@const index = (starts[p] ?? 0) + k}
								<li>
									<button
										class={[
											'nav-q',
											states[index],
											{ flagged: flagged.has(questions[index]?.id ?? '') }
										]}
										type="button"
										tabindex={stop(`q${index}`)}
										aria-label={label(index)}
										onfocus={() => (rove = `q${index}`)}
										onclick={() => go(p, index + 1)}
									>
										{index + 1}
									</button>
								</li>
							{/each}
						</ol>
					</div>
				{/each}
			</div>
			<ul class="legend" aria-hidden="true">
				<li><span class="nav-q done key">1</span> answered</li>
				<li><span class="nav-q part key">1</span> partly</li>
				<li><span class="nav-q none key">1</span> not answered</li>
				<li><span class="nav-q none flagged key">1</span> flagged</li>
			</ul>
			<div class="nav-actions">
				<Button size="sm" onclick={() => ask('submit')}>Submit exam</Button>
				<Button size="sm" variant="ghost" onclick={() => ask('quit')}>End without submitting</Button
				>
			</div>
		</nav>

		<div class="page">
			{#if left !== null && left <= 0}
				<Callout tone="warn" title="The time limit has passed">
					<p class="callout-text">
						The exam stays open: submit it when ready. The results show how far past the limit it
						went.
					</p>
				</Callout>
			{/if}

			{#each shown as q, k (q.id)}
				<QuestionCard
					question={q}
					number={first + k + 1}
					order={attempt.exam.items[first + k]?.options ?? []}
					answer={attempt.answers[q.id]}
					onanswer={(answer) => onanswer(q.id, answer)}
					flagged={flagged.has(q.id)}
					onflag={(on) => onflag(q.id, on)}
				/>
			{/each}

			<div class="pager">
				<Button disabled={page === 0} onclick={() => go(page - 1)}>
					{#snippet icon()}<Icon name="chevron-left" />{/snippet}
					Previous page
				</Button>
				<span class="pager-where">Page {page + 1} of {pageCount}</span>
				{#if page < pageCount - 1}
					<Button variant="primary" onclick={() => go(page + 1)}>
						Next page
						<Icon name="chevron-right" />
					</Button>
				{:else}
					<Button variant="primary" bind:element={submitEl} onclick={() => ask('submit')}>
						Submit exam
					</Button>
				{/if}
			</div>

			{#if confirming}
				<div
					class="confirm"
					role="group"
					aria-labelledby="exam-confirm-title"
					tabindex="-1"
					bind:this={confirmEl}
				>
					{#if confirming === 'submit'}
						<h3 id="exam-confirm-title">Submit the exam?</h3>
						{#if open.length}
							<p>
								{open.length === 1 ? 'One question is' : `${open.length} questions are`} not fully answered:
							</p>
							<ul class="open-list">
								{#each open as number (number)}
									<li>
										<button
											class="jump"
											type="button"
											onclick={() => go(pageOfQuestion(number), number)}>Question {number}</button
										>
									</li>
								{/each}
							</ul>
						{:else}
							<p>Every question has an answer.</p>
						{/if}
						<p>After submitting, the answers are scored and can no longer be changed.</p>
						<div class="confirm-actions">
							<Button variant="primary" onclick={onsubmit}>Submit exam</Button>
							<Button onclick={cancel}>Keep working</Button>
						</div>
					{:else}
						<h3 id="exam-confirm-title">End the exam without submitting?</h3>
						<p>The answers given so far are discarded and nothing is scored.</p>
						<div class="confirm-actions">
							<Button variant="primary" onclick={onquit}>End the exam</Button>
							<Button onclick={cancel}>Keep working</Button>
						</div>
					{/if}
				</div>
			{/if}
		</div>
	</div>

	<p class="visually-hidden" role="status" aria-live="polite">{status}</p>
</section>

<style>
	.runner {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-width: 0;
	}
	/* Stays under the site header (56px) while the page scrolls. */
	.bar {
		position: sticky;
		top: 56px;
		z-index: 20;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-1) var(--space-5);
		padding: var(--space-2) var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}
	.where {
		margin: 0;
		font-size: var(--text-lg);
		scroll-margin-top: 5rem;
	}
	.count,
	.timer {
		margin: 0;
		color: var(--text-2);
		font-size: var(--text-sm);
	}
	.timer {
		display: inline-flex;
		align-items: baseline;
		gap: var(--space-2);
		margin-left: auto;
	}
	.timer-clock {
		color: var(--text);
		font-family: var(--font-mono);
		font-size: var(--text-base);
		font-variant-numeric: tabular-nums;
		font-weight: 600;
	}
	.timer.low .timer-clock,
	.timer.low .timer-label {
		color: var(--active-text);
	}
	.timer.over .timer-label {
		color: var(--reject);
		font-weight: 600;
	}
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
		align-items: start;
	}
	.navigator {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: var(--space-2) var(--space-4);
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		min-width: 0;
	}
	.nav-pages {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: var(--space-2) var(--space-4);
		min-width: 0;
	}
	.nav-page {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}
	.nav-page-name {
		align-self: flex-start;
		padding: 0 4px;
		border: 0;
		border-bottom: 2px solid transparent;
		background: none;
		color: var(--text-3);
		font-size: var(--text-xs);
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		cursor: pointer;
	}
	.nav-page-name:hover {
		color: var(--text);
	}
	.nav-page.current .nav-page-name {
		border-bottom-color: var(--accent);
		color: var(--text);
	}
	.nav-questions {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.nav-q {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2rem;
		height: 2rem;
		padding: 0;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--surface);
		color: var(--text-2);
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
		cursor: pointer;
	}
	.nav-q:hover {
		border-color: var(--text-3);
		color: var(--text);
	}
	.nav-q.done {
		border-color: var(--accent);
		background: var(--accent-soft);
		color: var(--text);
		font-weight: 600;
	}
	.nav-q.part {
		border-style: dashed;
		border-color: var(--accent);
		color: var(--text);
	}
	.nav-q.flagged::after {
		content: '';
		position: absolute;
		top: -4px;
		right: -4px;
		width: 10px;
		height: 10px;
		border: 2px solid var(--surface);
		border-radius: 50%;
		background: var(--active);
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-3);
		width: 100%;
		margin: 0;
		padding: 0;
		list-style: none;
		color: var(--text-3);
		font-size: var(--text-xs);
	}
	.legend li {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	.nav-q.key {
		width: 1.25rem;
		height: 1.25rem;
		font-size: 0.6875rem;
		cursor: default;
	}
	.nav-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		width: 100%;
	}
	.page {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-width: 0;
		max-width: 56rem;
	}
	.callout-text {
		margin: 0;
	}
	.pager {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-3);
	}
	.pager-where {
		color: var(--text-3);
		font-size: var(--text-sm);
	}
	.confirm {
		padding: var(--space-4) var(--space-5);
		border: 1px solid var(--accent);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow);
	}
	.confirm h3 {
		font-size: var(--text-lg);
	}
	.confirm p {
		margin: 0 0 var(--space-3);
		color: var(--text-2);
	}
	.open-list {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-2);
		margin: 0 0 var(--space-3);
		padding: 0;
		list-style: none;
	}
	.jump {
		padding: 1px 8px;
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		background: var(--surface);
		color: var(--accent);
		font-size: var(--text-sm);
		cursor: pointer;
	}
	.jump:hover {
		border-color: var(--accent);
	}
	.confirm-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	@media (min-width: 1000px) {
		.layout {
			grid-template-columns: 15rem minmax(0, 1fr);
			gap: var(--space-5);
		}
		.navigator {
			position: sticky;
			top: calc(56px + 4rem);
			flex-direction: column;
			max-height: calc(100dvh - 56px - 5rem);
			overflow-y: auto;
		}
		.nav-pages {
			flex-direction: column;
		}
		.bar :global(.nav-toggle) {
			display: none;
		}
	}
	/* Under that width the navigator opens from the bar's button. */
	@media (max-width: 999.98px) {
		.navigator.closed {
			display: none;
		}
	}
	@media (max-width: 480px) {
		.bar {
			padding: var(--space-2) var(--space-3);
			gap: 0 var(--space-3);
		}
		.where {
			font-size: var(--text-base);
		}
		.navigator {
			padding: var(--space-3);
		}
		.confirm {
			padding: var(--space-3) var(--space-4);
		}
	}
</style>
