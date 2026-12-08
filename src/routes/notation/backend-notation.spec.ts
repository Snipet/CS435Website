import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import { formatCitation } from '$lib/lectures';
import { isActivationHash } from '$lib/tools/activation-records/state';
import { isDataflowHash } from '$lib/tools/dataflow/state';
import { isLocalOptHash } from '$lib/tools/local-opt/state';
import { isRegisterAllocationHash } from '$lib/tools/register-allocation/state';
import { isStackMachineHash } from '$lib/tools/stack-machine/state';
import { decode } from '$lib/url-state';
import { buildCfg } from '$lib/theory/tac/blocks';
import { parseTac } from '$lib/theory/tac/parse';
import Page from './+page.svelte';
import {
	ACCUMULATOR_TRACE,
	LOOP_CFG,
	TAC_GRAMMAR,
	backendLinks,
	type BackendSectionId
} from './backend-notation';

const validators: Record<string, (v: unknown) => boolean> = {
	'activation-records': isActivationHash,
	'stack-machine': isStackMachineHash,
	'local-opt': isLocalOptHash,
	dataflow: isDataflowHash,
	'register-allocation': isRegisterAllocationHash
};

describe('the last group of the notation page', () => {
	const { body } = render(Page);
	const ids = Object.keys(backendLinks) as BackendSectionId[];

	it('has a section for every id, each ending with a link to the tool that runs its example', () => {
		for (const id of ids) {
			const at = body.indexOf(`<section aria-labelledby="${id}"`);
			expect(at, id).toBeGreaterThan(0);
			const section = body.slice(at, body.indexOf('</section>', at));
			const link = backendLinks[id]!;
			expect(section, id).toContain(`<p class="open-line`);
			expect(section, id).toContain(`href="${link.href}"`);
		}
		expect(body.match(/<p class="open-line/g)).toHaveLength(ids.length);
	});

	it('opens each tool on a state its validator accepts', () => {
		for (const id of ids) {
			const link = backendLinks[id];
			expect(link, id).not.toBeNull();
			const state = decode(link!.href.slice(link!.href.indexOf('#') + 1));
			expect(validators[link!.slug](state), id).toBe(true);
		}
	});

	it('writes the grammar of Code Generation, slide 10, which the TAC parser reads', () => {
		expect(TAC_GRAMMAR.split('\n')).toHaveLength(12);
		expect(formatCitation({ deck: '19', slide: 10 })).toBe('Code Generation · slide 10');
		const sample =
			'x := y + z\nx := - y\nx := y\nx := *y\n*x := y\nparam x\ncall f\nreturn x\nif x < y goto L\nL:\ngoto L';
		expect(parseTac(sample).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
	});

	it('ends the accumulator table of slide 52 at 15 with the stack as it was', () => {
		expect(ACCUMULATOR_TRACE.at(-1)).toEqual({ code: 'pop', acc: '15', stack: '<init>' });
	});

	it('draws the loop of Local Optimizations, slide 6, as two blocks', () => {
		expect(LOOP_CFG.blocks).toHaveLength(2);
		expect(LOOP_CFG.edges.some((e) => e.from === 1 && e.to === 1)).toBe(true);
		expect(buildCfg(LOOP_CFG.instrs).blocks).toEqual(LOOP_CFG.blocks);
	});
});
