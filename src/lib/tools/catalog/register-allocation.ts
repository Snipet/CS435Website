import type { ToolMeta } from '../types';

export const tool: ToolMeta = {
	slug: 'register-allocation',
	title: 'Register Allocation',
	summary:
		'Allocate k registers to the temporaries of three-address code by graph coloring: the live sets at every point, the register interference graph, the coloring heuristic step by step with its stack, spilling, and the code with registers; plus the memory hierarchy and a cache simulation of loop interchange.',
	stage: 'codegen',
	order: 20,
	cites: [
		{ deck: '22', slide: [11, 42] },
		{ deck: '22', slide: [50, 52] }
	],
	keywords: [
		'register allocation',
		'register interference graph',
		'RIG',
		'graph coloring',
		'k-colorable',
		'liveness',
		'live variables',
		'simplify',
		'stack',
		'spilling',
		'spill',
		'optimistic coloring',
		'load',
		'store',
		'memory hierarchy',
		'cache',
		'cache miss',
		'LRU',
		'loop interchange'
	]
};
