/**
 * The practice exam's question bank: one file per topic (`../topics.ts`), in
 * the topics' order.
 */
import type { Question } from '$lib/components/exam/types';
import { questions as bottomUp } from './bottom-up';
import { questions as codegen } from './codegen';
import { questions as globalOpt } from './global-opt';
import { questions as grammars } from './grammars';
import { questions as localOpt } from './local-opt';
import { questions as phases } from './phases';
import { questions as regalloc } from './regalloc';
import { questions as runtime } from './runtime';
import { questions as sdt } from './sdt';
import { questions as semantic } from './semantic';
import { questions as topDown } from './top-down';

export const bank: readonly Question[] = [
	...phases,
	...grammars,
	...topDown,
	...bottomUp,
	...sdt,
	...semantic,
	...runtime,
	...codegen,
	...localOpt,
	...globalOpt,
	...regalloc
];
