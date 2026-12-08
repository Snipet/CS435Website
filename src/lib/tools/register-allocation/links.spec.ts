import { describe, expect, it } from 'vitest';
import { toolBySlug } from '$lib/tools/registry';
import { decode } from '$lib/url-state';
import { openInLinks } from './links';

const state = (href: string) => decode(href.slice(href.indexOf('#')));

describe('openInLinks', () => {
	it('opens the registered optimization tools on the code and the live variables', () => {
		const links = openInLinks('a := b + c', ['a']);
		const want = (['dataflow', 'local-opt'] as const).filter((s) => toolBySlug(s));
		expect(links.map((l) => l.slug)).toEqual(want);
		for (const l of links) {
			expect(l.title).toBe(toolBySlug(l.slug)!.title);
			expect(l.href.startsWith(`/${l.slug}#`)).toBe(true);
			expect(state(l.href)).toEqual(
				l.slug === 'dataflow'
					? { code: 'a := b + c', live: ['a'], analysis: 'liveness' }
					: { code: 'a := b + c', live: ['a'] }
			);
		}
	});

	it('leaves live out when every variable is live', () => {
		for (const l of openInLinks('a := 1', null)) {
			expect(state(l.href)).not.toHaveProperty('live');
		}
	});
});
