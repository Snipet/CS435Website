/**
 * The tools the page opens on its code: Dataflow Analysis (on liveness) and
 * Local Optimizations, each with the variables live at the end (none in the
 * link when every variable is live, which is what a link without `live`
 * means). A tool that is not part of the site is left out.
 */
import { toolLink } from '$lib/tools/links';
import { toolBySlug } from '$lib/tools/registry';

export interface OpenInLink {
	slug: 'dataflow' | 'local-opt';
	title: string;
	href: string;
}

export function openInLinks(code: string, live: readonly string[] | null): OpenInLink[] {
	const liveField = live === null ? {} : { live: [...live] };
	const links: OpenInLink[] = [];
	const add = (slug: OpenInLink['slug'], href: string | null) => {
		const title = toolBySlug(slug)?.title;
		if (title && href) links.push({ slug, title, href });
	};
	add('dataflow', toolLink('dataflow', { code, ...liveField, analysis: 'liveness' }));
	add('local-opt', toolLink('local-opt', { code, ...liveField }));
	return links;
}
