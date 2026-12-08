/**
 * The whole analysis of a program: the parse, phase 1 (`resolve`) and
 * phase 2 (`typecheck`). Both phases run only on a program without syntax
 * errors. The dynamic-scoping run (`runDynamic`) is separate: it needs the
 * resolution and is computed when it is shown.
 */
import type { Diagnostic } from '../diagnostics';
import type { Program } from './ast';
import { parseProgram, type ParseResult } from './parse';
import { resolve, type Resolution } from './resolve';
import { typecheck, type TypeCheck } from './typecheck';
import type { Rules } from './types';

export interface Analysis {
	source: string;
	rules: Rules;
	parse: ParseResult;
	/** The tree, when the program has no syntax errors. */
	program: Program | null;
	resolution: Resolution | null;
	types: TypeCheck | null;
	/** Syntax errors, or the errors of phase 1 and then of phase 2, each in the order found. */
	diagnostics: Diagnostic[];
}

export function analyze(source: string, opts: { rules?: Rules } = {}): Analysis {
	const rules = opts.rules ?? 'c';
	const parse = parseProgram(source);
	if (!parse.program)
		return {
			source,
			rules,
			parse,
			program: null,
			resolution: null,
			types: null,
			diagnostics: parse.diagnostics
		};
	const resolution = resolve(parse.program, { rules, source });
	const types = typecheck(parse.program, resolution, source);
	return {
		source,
		rules,
		parse,
		program: parse.program,
		resolution,
		types,
		diagnostics: [...parse.diagnostics, ...resolution.diagnostics, ...types.diagnostics]
	};
}
