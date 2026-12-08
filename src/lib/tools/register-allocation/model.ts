/**
 * What the page computes from its inputs: the code read with its
 * diagnostics, the variables live at the end, and the rounds of the
 * allocation (`allocate` of theory/tac/regalloc), within the tool's limits.
 */
import { MAX_INSTRUCTIONS, badNames, readCode, readNames } from '$lib/components/cfg/code';
import type { Diagnostic } from '$lib/theory/diagnostics';
import { allocate, chromaticNumber, type Allocation, type Rig } from '$lib/theory/tac/regalloc';
import { sortVariables, variablesOf, type TacInstr } from '$lib/theory/tac/types';
import { MAX_K } from './state';

/** Temporaries the tool works on at most (and MAX_INSTRUCTIONS instructions). */
export const MAX_TEMPS = 40;
/** Rounds of liveness, RIG and coloring before the allocation gives up. */
export const MAX_ROUNDS = 4;
/** The fewest colors are found for graphs of up to this many nodes. */
export const CHROMATIC_LIMIT = 10;

/** The names of the "live at the end" field (separated by spaces or commas), and the words that are not names. */
export function parseLiveText(text: string): { names: string[]; bad: string[] } {
	const words = readNames(text);
	const bad = badNames(words);
	return { names: words.filter((w) => !bad.includes(w)), bad };
}

/** The field's text for a list of names. */
export const liveText = (names: readonly string[]): string => names.join(' ');

export interface AllocationRequest {
	code: string;
	k: number;
	live: readonly string[] | null;
	order: readonly string[] | null;
	spill: readonly string[] | null;
}

export interface AllocationModel {
	diagnostics: Diagnostic[];
	/** The code read, or null when it has errors. */
	instrs: TacInstr[] | null;
	/** Temporaries of the code, sorted. */
	vars: string[];
	/** Variables live at the end, among the code's. */
	liveOnExit: string[];
	/** Names given as live at the end that the code does not have. */
	unknownLive: string[];
	/** Null when the code has errors or is over the limits. */
	allocation: Allocation | null;
	/** Why there is no allocation for code without errors. */
	limit: string | null;
}

export function computeAllocation(req: AllocationRequest): AllocationModel {
	const read = readCode(req.code);
	const instrs = read.instrs;
	const vars = instrs ? sortVariables(variablesOf(instrs)) : [];
	const wanted = req.live ?? vars;
	const liveOnExit = sortVariables(wanted.filter((v) => vars.includes(v)));
	const unknownLive = instrs ? wanted.filter((v) => !vars.includes(v)) : [];
	const base = {
		diagnostics: read.diagnostics,
		instrs,
		vars,
		liveOnExit,
		unknownLive,
		allocation: null,
		limit: null
	};
	if (read.tooLong) {
		return {
			...base,
			limit: `The code has more than ${MAX_INSTRUCTIONS} instructions; the tool allocates registers for up to ${MAX_INSTRUCTIONS}.`
		};
	}
	if (!instrs) return base;
	if (vars.length > MAX_TEMPS) {
		return {
			...base,
			limit: `The code has ${vars.length} temporaries; the tool allocates registers for up to ${MAX_TEMPS}.`
		};
	}
	const k = Math.max(1, Math.min(MAX_K, Math.trunc(req.k) || 1));
	const allocation = allocate(instrs, k, {
		liveOnExit,
		order: req.order ?? undefined,
		spill: req.spill ?? undefined,
		maxRounds: MAX_ROUNDS
	});
	return { ...base, allocation };
}

const chromaticCache = new Map<string, number | null>();

/** The fewest colors the RIG needs, or null for a graph over CHROMATIC_LIMIT nodes. */
export function fewestColors(rig: Rig): number | null {
	if (rig.nodes.length > CHROMATIC_LIMIT) return null;
	const key = `${rig.nodes.join(' ')}|${rig.edges.map((e) => e.join('-')).join(' ')}`;
	if (!chromaticCache.has(key)) {
		if (chromaticCache.size > 200) chromaticCache.clear();
		chromaticCache.set(key, chromaticNumber(rig, CHROMATIC_LIMIT));
	}
	return chromaticCache.get(key)!;
}
