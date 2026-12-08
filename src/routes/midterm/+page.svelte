<script lang="ts">
	import ReviewList from '$lib/components/review/ReviewList.svelte';
	import { pageTitle } from '$lib/site';
	import { groups, lines } from './checklist';
	import { EXAM, STAR_NOTE, SUMMARY, TITLE, chipsFor } from './topics';
</script>

<svelte:head>
	<title>{pageTitle(TITLE)}</title>
	<meta name="description" content={SUMMARY} />
</svelte:head>

<ReviewList
	title={TITLE}
	summary={SUMMARY}
	facts={[{ label: 'Exam', value: EXAM }]}
	starNote={STAR_NOTE}
	{groups}
	{lines}
	storage="midterm-checklist"
	chips={chipsFor}
/>
