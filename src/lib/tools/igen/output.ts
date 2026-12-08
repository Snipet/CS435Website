/**
 * The three-address code the tool generates for a state, as text other tools
 * can open (parseTac reads it back).
 */
import { TEMP_NAME, generate, parseSource, placeText, type IgenResult } from '$lib/theory/igen';
import { printTac } from '$lib/theory/tac/parse';
import { sortVariables, variablesOf } from '$lib/theory/tac/types';
import type { IgenState } from './state';

type Source = Pick<IgenState, 'source'> & Partial<Pick<IgenState, 'mode' | 'size' | 'loop'>>;

function generated(state: Source): IgenResult | null {
	const { program } = parseSource(state.source);
	if (!program) return null;
	const result = generate(program, { mode: state.mode, size: state.size, loop: state.loop });
	return result.instrs.length ? result : null;
}

/**
 * The generated code as printTac writes it (labels at the margin), or null
 * when the program has errors or emits nothing.
 */
export function generatedTac(state: Source): string | null {
	const result = generated(state);
	return result ? printTac(result.instrs) : null;
}

/**
 * The generated code and the variables live after it, for the optimization
 * tools: the program's own variables and the temporary that holds the value
 * of the last expression; the other temporaries are dead once the code ends.
 */
export function generatedCode(state: Source): { code: string; live: string[] } | null {
	const result = generated(state);
	if (!result) return null;
	const names = variablesOf(result.instrs);
	const live = sortVariables(names.filter((v) => !TEMP_NAME.test(v)));
	const last = result.calls.findLast((c) => c.parent === null);
	const value = last ? placeText(result, last.target) : null;
	if (value !== null && TEMP_NAME.test(value) && names.includes(value)) live.push(value);
	return { code: printTac(result.instrs), live };
}
