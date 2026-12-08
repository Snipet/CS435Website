import { describe, expect, it } from 'vitest';
import { parseGrammar } from '$lib/theory/grammar/parse';
import {
	MAX_STATES,
	lectureLink,
	makeParser,
	readSpec,
	readSymbols,
	runTranslation,
	scanText,
	tokenClasses,
	usesLookup
} from './model';
import { DANGLING_ELSE_SPEC, PRECEDENCE_SPEC, TREE_SPEC } from './presets';
import { CALCULATOR_SPEC } from './state';

const spec = (text: string) => readSpec(text).spec!;

describe('tokenClasses', () => {
	const calc = spec(CALCULATOR_SPEC);

	it('takes the grammar file’s tokens unless the page chooses', () => {
		expect(tokenClasses(calc, { number: null, identifier: null })).toEqual({
			number: 'NUM',
			identifier: 'ID'
		});
		expect(tokenClasses(calc, { number: '', identifier: null })).toEqual({
			number: null,
			identifier: 'ID'
		});
		expect(tokenClasses(calc, { number: 'ID', identifier: null })).toEqual({
			number: 'ID',
			identifier: null
		});
	});

	it('falls back to the default for a token the file does not have', () => {
		expect(tokenClasses(calc, { number: 'GONE', identifier: 'ID' })).toEqual({
			number: 'NUM',
			identifier: 'ID'
		});
	});
});

describe('runTranslation', () => {
	const calc = spec(CALCULATOR_SPEC);
	const parser = makeParser(calc);
	const classes = tokenClasses(calc, { number: null, identifier: null });

	it('runs on an input that scans', () => {
		const t = runTranslation(parser, scanText(calc, classes, '1 + 2'), readSymbols(''));
		expect(t?.outcome).toBe('accept');
	});

	it('does not run on an input with characters no token matches', () => {
		expect(runTranslation(parser, scanText(calc, classes, '1 # 2'), readSymbols(''))).toBeNull();
	});

	it('reads the symbol table, keeping the lines it can read', () => {
		const table = readSymbols('x = 3\noops');
		expect(table.entries).toEqual([['x', { kind: 'int', value: 3 }]]);
		expect(table.diagnostics).toHaveLength(1);
	});

	it('builds no automaton past the page’s limit', () => {
		expect(MAX_STATES).toBe(2000);
	});
});

describe('usesLookup', () => {
	it('is true when an action looks a name up', () => {
		expect(usesLookup(spec(CALCULATOR_SPEC))).toBe(true);
		expect(usesLookup(spec(TREE_SPEC))).toBe(false);
		expect(usesLookup(null)).toBe(false);
	});
});

describe('lectureLink', () => {
	it('writes the grammar in lecture notation with the tokens of the input', () => {
		const s = spec(DANGLING_ELSE_SPEC);
		const classes = tokenClasses(s, { number: null, identifier: null });
		const link = lectureLink(s, scanText(s, classes, 'if (E1) S1'));
		expect(link).toEqual({
			grammar: 'S → IF ( E ) S | IF ( E ) S ELSE S | ID\nE → ID',
			precedence: '',
			input: 'IF ( ID ) ID'
		});
		expect(parseGrammar(link.grammar).grammar).not.toBeNull();
		expect(lectureLink(s, scanText(s, classes, 'if # x')).input).toBeNull();
		expect(lectureLink(s, scanText(s, classes, '')).input).toBeNull();
	});

	it('brings the precedence lines of the tokens the rules use', () => {
		const s = spec(PRECEDENCE_SPEC);
		const link = lectureLink(s, null);
		expect(link.precedence).toBe('%left PLUS_TOKEN MINUS_TOKEN\n%right EXPONENT_TOKEN');
		expect(link.input).toBeNull();
	});
});
