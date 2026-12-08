import { describe, expect, it } from 'vitest';
import { analyze } from './analyze';
import * as deck from './deck';

describe('analyze', () => {
	it('runs both phases on a program without syntax errors', () => {
		const a = analyze(deck.SEMANTIC_ERRORS);
		expect(a.program).not.toBeNull();
		expect(a.resolution?.steps.length).toBeGreaterThan(20);
		expect(a.types?.steps.length).toBeGreaterThan(10);
		// Phase 1 first (k, q), then phase 2.
		expect(a.diagnostics.slice(0, 2).map((d) => d.message.split(':')[0])).toEqual([
			'multiply declared variable k',
			'undeclared variable q.'
		]);
		expect(a.diagnostics.filter((d) => d.severity === 'error')).toHaveLength(8);
	});

	it('runs neither phase on a program with syntax errors', () => {
		const a = analyze('int f () { return 1 }');
		expect(a.program).toBeNull();
		expect(a.resolution).toBeNull();
		expect(a.types).toBeNull();
		expect(a.diagnostics).toHaveLength(1);
	});

	it('follows the rules asked for', () => {
		expect(analyze(deck.SCOPING_EXAMPLE, { rules: 'java' }).diagnostics).toEqual([]);
		expect(analyze(deck.SCOPING_EXAMPLE).diagnostics).toHaveLength(1);
		expect(analyze('').diagnostics).toEqual([]);
	});
});
