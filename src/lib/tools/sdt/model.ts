/**
 * What the page computes from its state, each part from the parts before it
 * (the page keeps each in a `$derived`, so typing the input does not rebuild
 * the parser): the grammar file read, bison's parser, the scanner and its
 * tokens, the symbol table, and the translation.
 */
import {
	buildParser,
	classCandidates,
	defaultClasses,
	lectureForm,
	lectureTokens,
	readBison,
	readSymbolTable,
	scanInput,
	scannerRules,
	translate,
	type BisonParser,
	type BisonRead,
	type BisonSpec,
	type InputScan,
	type ScanRule,
	type TokenClasses,
	type Translation,
	type Value
} from '$lib/theory/bison';
import type { Diagnostic } from '$lib/theory/diagnostics';
import type { SdtState } from './state';

/** The page builds no LR(1) automaton of more states (it is built as you type). */
export const MAX_STATES = 2000;

export function readSpec(text: string): BisonRead {
	return readBison(text);
}

export function makeParser(spec: BisonSpec): BisonParser {
	return buildParser(spec, { maxStates: MAX_STATES });
}

/** The tokens numbers and identifiers are: the page's choice, or the grammar's default. */
export function tokenClasses(
	spec: BisonSpec,
	chosen: Pick<SdtState, 'number' | 'identifier'>
): TokenClasses {
	const auto = defaultClasses(spec);
	const candidates = classCandidates(spec);
	const pick = (choice: string | null, fallback: string | null) =>
		choice === null
			? fallback
			: choice === ''
				? null
				: candidates.includes(choice)
					? choice
					: fallback;
	const number = pick(chosen.number, auto.number);
	let identifier = pick(chosen.identifier, auto.identifier);
	if (identifier === number) identifier = null;
	return { number, identifier };
}

export interface Scanner {
	classes: TokenClasses;
	rules: ScanRule[];
	scan: InputScan;
}

export function scanText(spec: BisonSpec, classes: TokenClasses, input: string): Scanner {
	return { classes, rules: scannerRules(spec, classes), scan: scanInput(spec, classes, input) };
}

export interface SymbolTable {
	entries: [string, Value][];
	diagnostics: Diagnostic[];
}

export const readSymbols = (text: string): SymbolTable => readSymbolTable(text);

/** The translation, when the parser is built and the input scans without errors. */
export function runTranslation(
	parser: BisonParser | null,
	scanner: Scanner | null,
	table: SymbolTable
): Translation | null {
	if (!parser?.table || !scanner || scanner.scan.diagnostics.some((d) => d.severity === 'error'))
		return null;
	return translate(parser, scanner.scan.tokens, { symbols: table.entries });
}

/** Whether an action calls `lookup`, so the symbol table is read. */
export function usesLookup(spec: BisonSpec | null): boolean {
	return !!spec?.rules.some((r) => r.action && /\blookup\s*\(/.test(r.action.code));
}

/**
 * The parsing tools' link state for the grammar: lecture notation, the
 * precedence lines bison's file declares, and the tokens of the input while
 * it scans without errors.
 */
export function lectureLink(
	spec: BisonSpec,
	scanner: Scanner | null
): { grammar: string; precedence: string; input: string | null } {
	const form = lectureForm(spec);
	const ok = scanner && !scanner.scan.diagnostics.some((d) => d.severity === 'error');
	const input =
		ok && scanner.scan.tokens.length > 0
			? lectureTokens(
					form,
					scanner.scan.tokens.map((t) => t.name)
				)
			: null;
	return { grammar: form.grammar, precedence: form.precedence, input };
}
