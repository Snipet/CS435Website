import type { ToolMeta } from '../types';

export const tool: ToolMeta = {
	slug: 'activation-records',
	title: 'Activation Records',
	summary:
		'Run a small program in the slides’ Cool-like notation and step through its activations: the activation tree, the stack of activation records with result, arguments, control link and return address, lifetimes, the memory layout, and data alignment.',
	stage: 'runtime',
	order: 5,
	cites: [
		{ deck: '18', slide: [11, 29] },
		{ deck: '18', slide: [33, 41] }
	],
	keywords: [
		'activation',
		'activation record',
		'AR',
		'frame',
		'stack frame',
		'activation tree',
		'lifetime',
		'control link',
		'return address',
		'run-time stack',
		'call stack',
		'memory layout',
		'heap',
		'static data',
		'.text',
		'.rodata',
		'.data',
		'.bss',
		'alignment',
		'padding',
		'word boundary'
	]
};
