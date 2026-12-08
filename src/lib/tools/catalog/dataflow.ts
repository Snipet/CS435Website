import type { ToolMeta } from '../types';

export const tool: ToolMeta = {
	slug: 'dataflow',
	title: 'Global Dataflow Analysis',
	summary:
		'Run global constant propagation and liveness analysis on a control-flow graph, one update at a time, with the rule behind each value.',
	stage: 'intermediate',
	order: 30,
	cites: [{ deck: '21', slide: [1, 54] }],
	keywords: [
		'global optimization',
		'constant propagation',
		'liveness',
		'live variables',
		'dead code',
		'lattice',
		'lub',
		'least upper bound',
		'bottom',
		'top',
		'transfer function',
		'fixed point',
		'forward analysis',
		'backward analysis'
	]
};
