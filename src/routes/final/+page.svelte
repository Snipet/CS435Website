<script lang="ts">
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
/>
