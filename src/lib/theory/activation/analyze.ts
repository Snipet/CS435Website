/**
 * Reads, checks and runs a program, as the tool does on every edit: the
 * program, its call sites with their return addresses (the unmarked ones
 * numbered in the order the run reaches them), the run, and every
 * diagnostic.
 */
import type { Diagnostic } from '../diagnostics';
import { numberSites, readProgram, type CallSite } from './check';
import { runProgram, type Run, type RunOptions } from './run';
import type { Program } from './syntax';

export interface Analysis {
	/** Null while the text has errors. */
	program: Program | null;
	sites: CallSite[];
	/** Null while the text has errors. */
	run: Run | null;
	/** The reader's, then the run's (a limit reached). */
	diagnostics: Diagnostic[];
}

export function analyzeProgram(text: string, opts: RunOptions = {}): Analysis {
	const read = readProgram(text);
	if (!read.program) return { ...read, run: null };
	const run = runProgram(read.program, read.sites, opts);
	const reached: number[] = [];
	for (const e of run.events) if (e.kind === 'call') reached.push(e.site);
	return {
		program: read.program,
		sites: numberSites(read.sites, reached),
		run,
		diagnostics: [...read.diagnostics, ...run.diagnostics]
	};
}
