/**
 * The tool's user-editable state, kept in the URL hash. A link from another
 * page needs only the grammar file and the input (`SdtLink`); the saved
 * shape adds the symbol table, the tokens the scanner reads numbers and
 * identifiers as, the view and the step shown. Extra fields are ignored.
 */

/** The views of the translation. */
export type ViewId = 'steps' | 'result' | 'rules' | 'scanner';

export const VIEWS: readonly ViewId[] = ['steps', 'result', 'rules', 'scanner'];

export interface SdtState {
	/** The bison grammar file (.yy). */
	spec: string;
	/** The text the scanner reads. */
	input: string;
	/** The symbol table `lookup` reads: one `name = value` per line. */
	symbols: string;
	/** The token numbers are returned as; null: chosen from the grammar file; '': none. */
	number: string | null;
	/** The token identifiers are returned as; null: chosen from the grammar file; '': none. */
	identifier: string | null;
	view: ViewId;
	/** Step of the translation shown (from 0); null shows the last. */
	step: number | null;
}

/** What another page may open the tool on. */
export interface SdtLink {
	spec: string;
	input: string;
	symbols?: string;
}

/** What the hash may hold: a link, or a saved view. */
export type SdtHash = SdtLink & Partial<Omit<SdtState, 'spec' | 'input' | 'symbols'>>;

/** Calculator.yy (Parsing with Bison, slide 10), with NUM as Calculator.l returns it (slide 11). */
export const CALCULATOR_SPEC = `%{
  #include "SymbolTable.h"
%}

%union {
  int    value;
  char*  symbol;
}

%token<value>  NUM
%token<symbol> ID
%type<value>   exp term factor

%%

exp    : exp '+' term     { $$ = $1 + $3; }
       | exp '-' term     { $$ = $1 - $3; }
       | term
       ;

term   : term '*' factor  { $$ = $1 * $3; }
       | term '/' factor  { $$ = $1 / $3; }
       | factor
       ;

factor : NUM
       | ID               { $$ = symTable.lookup ($1); }
       | '(' exp ')'      { $$ = $2; }
       ;

%%
`;

export const CALCULATOR_INPUT = 'x + 2 * (y - 1)';
export const CALCULATOR_SYMBOLS = 'x = 3\ny = 5';

/** The calculator, its last step shown. */
export const DEFAULT_STATE: SdtState = {
	spec: CALCULATOR_SPEC,
	input: CALCULATOR_INPUT,
	symbols: CALCULATOR_SYMBOLS,
	number: null,
	identifier: null,
	view: 'steps',
	step: null
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);

const isStep = (v: unknown): boolean =>
	v === undefined || v === null || (typeof v === 'number' && Number.isInteger(v) && v >= 0);

const isToken = (v: unknown): boolean => v === undefined || v === null || typeof v === 'string';

/**
 * Accepts `{ spec, input, symbols?, number?, identifier?, view?, step? }`;
 * extra fields are ignored.
 */
export function isSdtHash(value: unknown): value is SdtHash {
	if (!isRecord(value)) return false;
	if (typeof value.spec !== 'string' || typeof value.input !== 'string') return false;
	if (value.symbols !== undefined && typeof value.symbols !== 'string') return false;
	if (value.view !== undefined && !VIEWS.includes(value.view as ViewId)) return false;
	return isToken(value.number) && isToken(value.identifier) && isStep(value.step);
}

/**
 * The state a hash value describes. A link opens on the last step of the
 * translation, with an empty symbol table unless it brings one.
 */
export function stateFromHash(value: SdtHash): SdtState {
	return {
		spec: value.spec,
		input: value.input,
		symbols: value.symbols ?? '',
		number: typeof value.number === 'string' ? value.number : null,
		identifier: typeof value.identifier === 'string' ? value.identifier : null,
		view: value.view ?? 'steps',
		step: typeof value.step === 'number' ? value.step : null
	};
}
