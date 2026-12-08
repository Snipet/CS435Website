/**
 * What the page computes from its state: the code read, the passes applied,
 * the blocks, and the peephole rewrites. Pure; cheap enough for every
 * keystroke on code of up to MAX_INSTRUCTIONS instructions.
 */
import type { Diagnostic } from '$lib/theory/diagnostics';
import { buildCfg, leaders, unreachableBlocks } from '$lib/theory/tac/blocks';
import {
	applyPasses,
	optimizeToFixpoint,
	type PassId,
	type PassResult
} from '$lib/theory/tac/local';
import { printTac } from '$lib/theory/tac/parse';
import { parseAsm, peephole, printAsm, type PeepholeStep } from '$lib/theory/tac/peephole';
import type { TacInstr } from '$lib/theory/tac/types';

export { MAX_INSTRUCTIONS, readCode } from '$lib/components/cfg/code';

/** The passes applied in order, and the variables live at the end after each one renamed some. */
export function runPasses(
	instrs: readonly TacInstr[],
	passes: readonly PassId[],
	live: readonly string[] | null
): { results: PassResult[]; live: string[] | null } {
	const results = applyPasses(instrs, passes, { liveOnExit: live });
	let names = live ? [...live] : null;
	for (const r of results) if (r.renamed && names) names = names.map((x) => r.renamed![x] ?? x);
	return { results, live: names };
}

/** The passes that take the code to where none changes it (Local Optimizations, slide 19). */
export function fixpointPasses(
	instrs: readonly TacInstr[],
	live: readonly string[] | null
): PassId[] {
	return optimizeToFixpoint(instrs, { liveOnExit: live }).map((r) => r.pass);
}

export function blocksOf(instrs: readonly TacInstr[]) {
	const cfg = buildCfg(instrs);
	return { cfg, leaders: leaders(instrs), unreachable: unreachableBlocks(cfg) };
}

export const LEADER_REASONS = {
	first: 'the first instruction',
	label: 'a label: a jump may land here',
	'after-jump': 'follows a jump'
} as const;

export interface PeepholeRun {
	diagnostics: Diagnostic[];
	lines: string[] | null;
	steps: PeepholeStep[];
}

export function runPeephole(asm: string): PeepholeRun {
	const r = parseAsm(asm);
	if (r.diagnostics.length) return { diagnostics: r.diagnostics, lines: null, steps: [] };
	const p = peephole(r.lines);
	return { diagnostics: [], lines: r.lines.map(printAsm), steps: p.steps };
}

export { printTac };
