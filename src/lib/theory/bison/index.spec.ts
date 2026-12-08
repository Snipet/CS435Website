import { describe, expect, it } from 'vitest';
import * as bison from './index';

describe('bison index', () => {
	it('exports the reader, the parser, the scanner and the translation', () => {
		for (const name of [
			'readBison',
			'readAction',
			'runAction',
			'buildParser',
			'scanInput',
			'scannerRules',
			'defaultClasses',
			'translate',
			'readSymbolTable',
			'valueTree',
			'lectureForm',
			'formatValue',
			'ruleText'
		])
			expect(typeof (bison as Record<string, unknown>)[name]).toBe('function');
	});
});
