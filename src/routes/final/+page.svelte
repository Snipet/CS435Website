<script lang="ts">
	import { resolve } from '$app/paths';
	import ReviewList from '$lib/components/review/ReviewList.svelte';
	import { pageTitle } from '$lib/site';
	import { REVISED, STAR_NOTE, SUMMARY, TITLE, chipsFor, groups, lines } from './topics';
</script>

<svelte:head>
	<title>{pageTitle(TITLE)}</title>
	<meta name="description" content={SUMMARY} />
</svelte:head>

<ReviewList
	title={TITLE}
	summary={SUMMARY}
	facts={[{ label: 'Last revised', value: REVISED }]}
	starNote={STAR_NOTE}
	{groups}
	{lines}
	storage="final-checklist"
	chips={chipsFor}
>
	{#snippet more()}
		<p class="more">
			<a href={resolve('/practice-exam')}>Practice Exam</a>: a practice final drawn from a bank of
			AI-written questions on this list.
		</p>
	{/snippet}
</ReviewList>

<style>
	.more {
		margin: var(--space-3) 0 0;
		color: var(--text-2);
	}
</style>
