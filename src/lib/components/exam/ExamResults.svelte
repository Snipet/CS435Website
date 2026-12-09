<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import SegmentedControl from '$lib/components/ui/SegmentedControl.svelte';
	import QuestionReview from './QuestionReview.svelte';
	import { duration, secondsLeft, type Attempt } from './attempt';
	import { SCHEME_LABELS } from './draw';
	import { formatPoints, percent, total, type Mark, type SelfMark, type Total } from './grade';
	import type { ExamTopic, Question } from './types';

	interface Props {
		attempt: Attempt;
		/** The attempt's questions in exam order. */
		questions: readonly Question[];
		marks: ReadonlyMap<string, Mark>;
		topics: readonly ExamTopic[];
		/** Where a question's topic is on this site. */
		linksFor: (q: Question) => readonly { href: string; label: string }[];
		onself: (id: string, self: SelfMark) => void;
		/** Back to the settings, for another exam. */
		onnew: () => void;
		/** The same questions again, set out anew. */
		onretake: () => void;
		/** Shown under the score. */
		note?: Snippet;
		/** The heading, for the page to move the focus to. */
		heading?: HTMLElement;
	}

	let {
		attempt,
		questions,
		marks,
		topics,
		linksFor,
		onself,
		onnew,
		onretake,
		note,
		heading = $bindable()
	}: Props = $props();

	type Show = 'all' | 'lost' | 'unscored';
	let show = $state<Show>('all');
	/**
	 * The written answers that were still to score when that view was chosen: one
	 * stays in the view while its points are ticked, instead of leaving it (and
	 * taking focus with it) at the first tick.
	 */
	let toScore = $state<readonly string[]>([]);

	const NO_MARK: Mark = { points: 0, earned: 0, outcome: 'blank', parts: [] };
	const markOf = (q: Question) => marks.get(q.id) ?? NO_MARK;
	const lost = (m: Mark) => m.earned !== null && m.earned < m.points - 1e-9;

	const sum = $derived(total(marks.values()));
	const share = $derived(percent(sum));
	const flagged = $derived(new Set(attempt.flagged));
	const numbers = $derived(new Map(questions.map((q, i) => [q.id, i + 1])));
	const lostCount = $derived(questions.filter((q) => lost(markOf(q))).length);
	const unscored = $derived(questions.filter((q) => markOf(q).earned === null));
	// With nothing left to score, the list of answers to score gives way to the whole list.
	const filter = $derived(show === 'unscored' && toScore.length === 0 ? 'all' : show);
	const listed = $derived(
		questions.filter((q) => {
			const m = markOf(q);
			return filter === 'all' || (filter === 'lost' ? lost(m) : toScore.includes(q.id));
		})
	);

	const byTopic = $derived(
		topics
			.map((t) => {
				const own = questions.filter((q) => q.topic === t.id);
				return { topic: t, count: own.length, sum: total(own.map(markOf)) };
			})
			.filter((row) => row.count > 0)
	);
	const topicTitle = $derived(new Map(topics.map((t) => [t.id, t.title])));

	const taken = $derived(
		attempt.submittedAt === null ? 0 : (attempt.submittedAt - attempt.startedAt) / 1000
	);
	const left = $derived(secondsLeft(attempt, attempt.submittedAt ?? attempt.startedAt));

	const scored = (t: Total) => `${formatPoints(t.earned)} / ${formatPoints(t.points - t.pending)}`;
</script>

<section class="results" aria-labelledby="exam-results-title">
	<header class="summary">
		<h2 id="exam-results-title" tabindex="-1" bind:this={heading}>Results</h2>
		<p class="score">
			<span class="earned">{formatPoints(sum.earned)}</span>
			<span class="of">of {formatPoints(sum.points - sum.pending)} points</span>
			{#if share !== null}<span class="percent">{share}%</span>{/if}
		</p>
		{#if unscored.length}
			<p class="pending">
				{unscored.length === 1 ? 'One written answer is' : `${unscored.length} written answers are`} not
				scored yet ({formatPoints(sum.pending)}
				{sum.pending === 1 ? 'point' : 'points'}, not in the total above). Each is scored by ticking
				the points it makes:
				{#each unscored as q, i (q.id)}{i > 0 ? ', ' : ' '}<a
						href="#question-{numbers.get(q.id)}"
						onclick={() => (show = 'all')}>question {numbers.get(q.id)}</a
					>{/each}.
			</p>
		{/if}
		<ul class="facts">
			<li>{sum.count} questions</li>
			<li>Submitted after {duration(taken)}</li>
			{#if left !== null}
				<li>
					{left >= 0
						? `Within the limit of ${duration(attempt.exam.settings.minutes * 60)}`
						: `${duration(-left)} past the limit of ${duration(attempt.exam.settings.minutes * 60)}`}
				</li>
			{/if}
			<li>Select-all scoring: {SCHEME_LABELS[attempt.exam.settings.scheme].toLowerCase()}</li>
		</ul>
		<div class="actions">
			<Button variant="primary" onclick={onnew}>New exam</Button>
			<Button onclick={onretake}>Retake these questions</Button>
		</div>
	</header>

	{@render note?.()}

	<!-- A table that scrolls sideways is reached by keyboard to do so. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="by-topic" role="region" aria-label="Points by topic" tabindex="0">
		<table>
			<thead>
				<tr>
					<th scope="col">Topic</th>
					<th scope="col" class="num">Questions</th>
					<th scope="col" class="num">Points</th>
				</tr>
			</thead>
			<tbody>
				{#each byTopic as row (row.topic.id)}
					<tr>
						<th scope="row">{row.topic.title}</th>
						<td class="num">{row.count}</td>
						<td class="num">
							{scored(row.sum)}
							{#if row.sum.pending > 0}
								<span class="pending">+{formatPoints(row.sum.pending)} to score</span>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>

	<div class="list-head">
		<h3>Answers and key</h3>
		<SegmentedControl
			label="Questions shown"
			size="sm"
			bind:value={show}
			onchange={(value) => {
				if (value === 'unscored') toScore = unscored.map((q) => q.id);
			}}
			options={[
				{ value: 'all', label: `All (${questions.length})` },
				{ value: 'lost', label: `Points lost (${lostCount})`, disabled: lostCount === 0 },
				{
					value: 'unscored',
					label: `To score (${unscored.length})`,
					disabled: unscored.length === 0
				}
			]}
		/>
	</div>

	<div class="reviews">
		{#each listed as q (q.id)}
			<QuestionReview
				question={q}
				number={numbers.get(q.id) ?? 0}
				order={attempt.exam.items.find((item) => item.id === q.id)?.options ?? []}
				answer={attempt.answers[q.id]}
				mark={markOf(q)}
				self={attempt.self[q.id]}
				onself={(self) => onself(q.id, self)}
				flagged={flagged.has(q.id)}
				topic={topicTitle.get(q.topic) ?? q.topic}
				links={linksFor(q)}
			/>
		{:else}
			<p class="none">No question lost points.</p>
		{/each}
	</div>
</section>

<style>
	.results {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
		min-width: 0;
		max-width: 56rem;
	}
	.summary {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: var(--space-4) var(--space-5);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		background: var(--surface);
	}
	.summary h2 {
		margin: 0;
		scroll-margin-top: 5rem;
	}
	.score {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-1) var(--space-3);
		margin: 0;
	}
	.earned {
		font-family: var(--font-serif);
		font-size: var(--text-3xl);
		font-weight: 700;
		line-height: 1;
	}
	.of {
		color: var(--text-2);
		font-size: var(--text-lg);
	}
	.percent {
		padding: 0 10px;
		border-radius: 999px;
		background: var(--accent-soft);
		color: var(--text);
		font-weight: 600;
	}
	.pending {
		margin: 0;
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--active);
		border-radius: var(--radius);
		background: var(--active-soft);
		color: var(--text);
		font-size: var(--text-sm);
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 2px var(--space-5);
		margin: 0;
		padding: 0;
		list-style: none;
		color: var(--text-2);
		font-size: var(--text-sm);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.by-topic {
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-sm);
	}
	th,
	td {
		padding: var(--space-2) var(--space-4);
		border-bottom: 1px solid var(--border);
		text-align: left;
		font-weight: 400;
	}
	thead th {
		color: var(--text-3);
		font-size: var(--text-xs);
		font-weight: 600;
		letter-spacing: 0.05em;
		text-transform: uppercase;
	}
	tbody tr:last-child th,
	tbody tr:last-child td {
		border-bottom: 0;
	}
	.num {
		text-align: right;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.pending {
		display: block;
		color: var(--text-3);
		font-size: var(--text-xs);
	}
	@media (max-width: 480px) {
		th,
		td {
			padding: var(--space-2) var(--space-3);
		}
	}
	.list-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-4);
	}
	.list-head h3 {
		margin: 0;
	}
	.reviews {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-width: 0;
	}
	.none {
		margin: 0;
		color: var(--text-2);
	}
	@media (max-width: 480px) {
		.summary {
			padding: var(--space-3) var(--space-4);
		}
		th,
		td {
			padding: var(--space-2) var(--space-3);
		}
	}
</style>
