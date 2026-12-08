/**
 * Cross-tool links. Each tool accepts the state shape listed here in its URL
 * hash (its own saved state may add fields), so any tool can open another one
 * on a specific example: "Open in Thompson's construction", "Minimize this
 * DFA", and so on.
 */
import { encode } from '$lib/url-state';
import { toolHref } from '$lib/site';
import { toolBySlug } from './registry';

/** Rule rows shared by the scanner tools. */
export interface RuleState {
	name: string;
	/** Lecture-notation RE; may use the helper definitions. */
	re: string;
	/** Matched, then dropped (e.g. Whitespace). */
	drop?: boolean;
}

export interface LinkStates {
	regex: {
		re: string;
		defs?: string;
		dialect?: 'lecture' | 'flex';
		alphabet?: string;
		tests?: string[];
		compare?: string;
	};
	/** `text` uses the automaton text format (formatAutomatonText). */
	automata: { text: string; input?: string };
	thompson: { re: string; defs?: string };
	subset: { from: 're'; re: string; defs?: string } | { from: 'nfa'; text: string };
	minimize: { from: 're'; re: string; defs?: string } | { from: 'dfa'; text: string };
	lexer: { defs?: string; rules: RuleState[]; input: string; errorRule?: boolean };
	'scanner-dfa': { defs?: string; rules: RuleState[]; input: string };
	flex: { spec: string; input: string };
	/** `grammar` is grammar text in lecture notation; `input` is a space-separated token string. */
	grammar: { grammar: string; input?: string };
	ambiguity: { grammar: string; input?: string };
	'rd-backtracking': { grammar: string; input?: string };
	'rd-predictive': { grammar: string; input?: string };
	ll1: { grammar: string; input?: string };
	'shift-reduce': { grammar: string; input?: string };
	lr1: { grammar: string; input?: string };
	/**
	 * `precedence` holds bison declarations, one per line (`%left '+'`); a
	 * later line binds tighter. `choices` are the actions the other parse puts
	 * in conflicting entries: [conflict, action], the conflict by its index in
	 * the table's conflicts and the action 0 or 1 in the order of its items.
	 */
	conflicts: {
		grammar: string;
		input?: string;
		precedence?: string;
		choices?: [number, 0 | 1][];
	};
	/** `source` is C- program text; `input` is the program's input numbers, space-separated. */
	cminus: { source: string; input?: string };
	/** `program` is TM assembly text; `input` is the input queue, space-separated. */
	'tiny-vm': { program: string; input?: string };
	/**
	 * `spec` is a bison specification (theory/bison), `input` the text it
	 * parses; `symbols` the symbol values typed in for its tokens.
	 */
	sdt: { spec: string; input: string; symbols?: string };
	/**
	 * `source` is a program in the deck's C-like notation (theory/scope);
	 * absent `rules`: C's (declare before use).
	 */
	'symbol-table': {
		source: string;
		rules?: 'c' | 'java';
		view?: 'symbols' | 'types' | 'scoping';
		impl?: 'both' | 'list' | 'hash';
	};
	/**
	 * `source` is a program of expressions (theory/igen), one per line or
	 * separated by `;`; absent options: mode 'rules', S = 4, top-test loops,
	 * the last step.
	 */
	igen: {
		source: string;
		mode?: 'rules' | 'direct';
		size?: number;
		loop?: 'top-test' | 'inverted';
		step?: number | null;
	};
	/**
	 * The optimization tools share one shape: `code` is three-address code in
	 * the decks' notation (theory/tac), `live` the variables live after it
	 * (absent: every variable).
	 */
	'local-opt': { code: string; live?: string[] };
	dataflow: { code: string; live?: string[]; analysis?: 'constants' | 'liveness' };
	'register-allocation': { code: string; live?: string[]; k?: number };
	/** `expr` is an integer expression (`3 + (7 + 5)`); absent `machine`: the accumulator machine. */
	'stack-machine': { expr: string; machine?: 'stack' | 'accumulator' | 'x86' };
	/**
	 * `source` is a program in the deck's language (theory/activation); `data`
	 * the declarations the Alignment tab lays out in words of `word` bytes.
	 */
	'activation-records': {
		source: string;
		tab?: 'activations' | 'lifetimes' | 'memory' | 'alignment';
		data?: string;
		word?: 4 | 8;
	};
}

export type LinkSlug = keyof LinkStates;

/**
 * URL of `slug` opened on `state`, or null when that tool is not part of the
 * site (so callers can hide the link rather than point at a missing page).
 */
export function toolLink<S extends LinkSlug>(slug: S, state: LinkStates[S]): string | null {
	if (!toolBySlug(slug)) return null;
	return `${toolHref(slug)}#${encode(state)}`;
}
