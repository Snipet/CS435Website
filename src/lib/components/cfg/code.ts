/**
 * Reading the inputs of the optimization tools: three-address code (with a
 * size cap, so every keystroke stays cheap) and lists of variable names.
 */
import type { Diagnostic } from '$lib/theory/diagnostics';
import { parseTac } from '$lib/theory/tac/parse';
import type { TacInstr } from '$lib/theory/tac/types';

export const MAX_INSTRUCTIONS = 400;

export interface CodeRead {
	instrs: TacInstr[] | null;
	diagnostics: Diagnostic[];
	/** The code reads, but is longer than MAX_INSTRUCTIONS. */
	tooLong: boolean;
}

export function readCode(code: string): CodeRead {
	const r = parseTac(code);
	const n = r.program?.instrs.length ?? 0;
	const tooLong = n > MAX_INSTRUCTIONS;
	return {
		instrs: r.program && !tooLong ? r.program.instrs : null,
		diagnostics: r.diagnostics,
		tooLong
	};
}

/** Names typed in a field, separated by spaces or commas. */
export function readNames(text: string): string[] {
	return [...new Set(text.split(/[\s,]+/).filter(Boolean))];
}

/** Names that are not names of three-address code. */
export function badNames(names: readonly string[]): string[] {
	return names.filter((n) => !/^[A-Za-z_][A-Za-z0-9_]*['’]*$/.test(n));
}
