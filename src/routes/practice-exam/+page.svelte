<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { browserStorage, canWrite, storageKey, type KeyValueStore } from '$lib/checklist';
	import ExamResults from '$lib/components/exam/ExamResults.svelte';
	import ExamRunner from '$lib/components/exam/ExamRunner.svelte';
	import ExamSetup from '$lib/components/exam/ExamSetup.svelte';
	import {
		marksOf,
		newAttempt,
		parseAttempt,
		parsePast,
		parseSeen,
		parseSettings,
		pastOf,
		questionsOf,
		withPast,
		type Attempt,
		type PastAttempt
	} from '$lib/components/exam/attempt';
	import {
		DEFAULT_SETTINGS,
		cleanSettings,
		drawExam,
		redraw,
		withSeen,
		type ExamSettings
	} from '$lib/components/exam/draw';
	import { total, type Answer, type Mark, type SelfMark } from '$lib/components/exam/grade';
	import type { Question } from '$lib/components/exam/types';
	import Callout from '$lib/components/ui/Callout.svelte';
	import { pageTitle, toolHref } from '$lib/site';
	import { toolBySlug } from '$lib/tools/registry';
	import { bank } from './bank';
	import {
		AI_NOTE,
		AI_NOTE_SHORT,
		AI_NOTE_TITLE,
		SUMMARY,
		TITLE,
		topicById,
		topics
	} from './topics';

	const byId = new Map(bank.map((q) => [q.id, q]));

	/** Where the page keeps its state in the browser. */
	const KEYS = {
		attempt: storageKey('practice-exam-attempt', 1),
		settings: storageKey('practice-exam-settings', 1),
		seen: storageKey('practice-exam-seen', 1),
		past: storageKey('practice-exam-past', 1)
	};

	/*
	 * The page is prerendered on its settings, with no attempt; what the browser
	 * holds is read once the page is mounted.
	 */
	let phase = $state<'setup' | 'exam' | 'results'>('setup');
	let settings = $state<ExamSettings>({ ...DEFAULT_SETTINGS, topics: [] });
	let attempt = $state<Attempt | null>(null);
	let seen = $state.raw<Record<string, number>>({});
	let past = $state.raw<PastAttempt[]>([]);
	/** False when the browser does not keep what the page stores. */
	let saving = $state(true);
	/** True once the stored state is read: from then on changes are written back. */
	let loaded = $state(false);
	let now = $state(0);
	let store: KeyValueStore | null = null;

	let title: HTMLElement | undefined = $state();
	let resultsTitle: HTMLElement | undefined = $state();

	const questions = $derived(attempt ? questionsOf(attempt, byId) : []);
	const marks = $derived<ReadonlyMap<string, Mark>>(attempt ? marksOf(attempt, byId) : new Map());

	/** Stores a value as JSON under a key, or removes the key for null. */
	function put(key: string, value: unknown) {
		if (!store) return;
		try {
			if (value === null) store.removeItem(key);
			else store.setItem(key, JSON.stringify(value));
		} catch {
			saving = false;
		}
	}

	$effect(() => {
		const value = $state.snapshot(settings);
		if (loaded) put(KEYS.settings, value);
	});
	$effect(() => {
		const value = attempt ? $state.snapshot(attempt) : null;
		if (loaded) put(KEYS.attempt, value);
	});

	onMount(() => {
		store = browserStorage();
		saving = canWrite(store);
		const read = (key: string) => {
			try {
				return store?.getItem(key) ?? null;
			} catch {
				return null;
			}
		};
		settings = cleanSettings(parseSettings(read(KEYS.settings)), topics);
		seen = parseSeen(read(KEYS.seen));
		past = parsePast(read(KEYS.past));
		attempt = parseAttempt(read(KEYS.attempt), byId);
		now = Date.now();
		loaded = true;
		const timer = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(timer);
	});

	/** Shows a phase from its top, with the focus on its heading. */
	async function enter(next: typeof phase) {
		phase = next;
		await tick();
		const heading =
			next === 'results'
				? resultsTitle
				: next === 'exam'
					? document.getElementById('exam-page-title')
					: title;
		window.scrollTo({ top: 0 });
		heading?.focus({ preventScroll: true });
	}

	const newSeed = () => Math.floor(Math.random() * 0x100000000);

	function begin(exam: Attempt['exam']) {
		if (exam.items.length === 0) return;
		attempt = newAttempt(exam, Date.now());
		seen = withSeen(seen, exam);
		put(KEYS.seen, seen);
		void enter('exam');
	}

	function start() {
		begin(drawExam(bank, topics, $state.snapshot(settings), newSeed(), seen));
	}

	function retake() {
		if (attempt) begin(redraw($state.snapshot(attempt.exam), bank, topics, newSeed()));
	}

	function open() {
		if (attempt) void enter(attempt.submittedAt === null ? 'exam' : 'results');
	}

	/**
	 * Keeps the attempt's result in the list of earlier exams: added when it is
	 * submitted (`add`), and afterwards updated as written answers are scored,
	 * as long as the list still holds it (it may have been forgotten).
	 */
	function record(add = false) {
		if (!attempt) return;
		const entry = pastOf(attempt, total(marksOf(attempt, byId).values()));
		if (!entry) return;
		if (!add && !past.some((p) => p.at === entry.at)) return;
		past = withPast(past, entry);
		put(KEYS.past, past);
	}

	function submit() {
		if (!attempt) return;
		attempt.submittedAt = Date.now();
		record(true);
		void enter('results');
	}

	function quit() {
		attempt = null;
		void enter('setup');
	}

	function forget() {
		seen = {};
		past = [];
		put(KEYS.seen, null);
		put(KEYS.past, null);
	}

	function setAnswer(id: string, answer: Answer) {
		if (attempt && attempt.submittedAt === null) attempt.answers[id] = answer;
	}

	function setFlag(id: string, on: boolean) {
		if (!attempt) return;
		const rest = attempt.flagged.filter((f) => f !== id);
		attempt.flagged = on ? [...rest, id] : rest;
	}

	function setSelf(id: string, self: SelfMark) {
		if (!attempt) return;
		attempt.self[id] = self;
		record();
	}

	/** The review list's group of a question's topic, and the tool that works such a problem. */
	function linksFor(q: Question): { href: string; label: string }[] {
		const links: { href: string; label: string }[] = [];
		const topic = topicById.get(q.topic);
		if (topic) links.push({ href: `${resolve('/final')}#${topic.section}`, label: 'Final Review' });
		const tool = q.tool ? toolBySlug(q.tool) : undefined;
		if (tool) links.push({ href: toolHref(tool.slug), label: `Tool: ${tool.title}` });
		return links;
	}
</script>

<svelte:head>
	<title>{pageTitle(TITLE)}</title>
	<meta name="description" content={SUMMARY} />
</svelte:head>

<div class={['practice', phase]}>
	<header class="page-head">
		<h1 tabindex="-1" bind:this={title}>{TITLE}</h1>
		{#if phase === 'setup'}
			<p class="lede">{SUMMARY}</p>
		{/if}
	</header>

	{#if phase === 'setup' || !attempt}
		<Callout tone="warn" title={AI_NOTE_TITLE} class="ai-note">
			{#each AI_NOTE as paragraph (paragraph)}
				<p>{paragraph}</p>
			{/each}
		</Callout>
		<ExamSetup
			bind:settings
			{topics}
			{bank}
			{seen}
			{past}
			stored={attempt}
			{now}
			{saving}
			onstart={start}
			onopen={open}
			ondiscard={() => (attempt = null)}
			onforget={forget}
		/>
	{:else if phase === 'exam'}
		<ExamRunner
			{attempt}
			{questions}
			onanswer={setAnswer}
			onflag={setFlag}
			onpage={(page) => {
				if (attempt) attempt.page = page;
			}}
			onsubmit={submit}
			onquit={quit}
		/>
	{:else}
		<ExamResults
			{attempt}
			{questions}
			{marks}
			{topics}
			{linksFor}
			onself={setSelf}
			onnew={() => enter('setup')}
			onretake={retake}
			bind:heading={resultsTitle}
		>
			{#snippet note()}
				<Callout tone="warn" class="ai-note">
					<p>{AI_NOTE_SHORT}</p>
				</Callout>
			{/snippet}
		</ExamResults>
	{/if}
</div>

<style>
	.practice {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
		padding-bottom: var(--space-7);
		min-width: 0;
	}
	.page-head {
		max-width: var(--content-width);
	}
	h1 {
		margin: 0;
	}
	h1:focus-visible {
		outline-offset: 4px;
		border-radius: var(--radius-sm);
	}
	.practice:not(.setup) h1 {
		font-size: var(--text-2xl);
	}
	.lede {
		margin: var(--space-3) 0 0;
		color: var(--text-2);
		font-size: var(--text-lg);
		line-height: 1.55;
		text-wrap: balance;
	}
	.practice :global(.ai-note) {
		max-width: 56rem;
	}
	.practice :global(.ai-note p) {
		margin: 0;
	}
	.practice :global(.ai-note p + p) {
		margin-top: var(--space-2);
	}
</style>
