import type { ToolMeta } from '../types';

export const tool: ToolMeta = {
	slug: 'local-opt',
	title: 'Local Optimizations',
	summary:
		'Split three-address code into basic blocks, apply local optimizations one pass at a time, and rewrite assembly with peephole rules.',
	stage: 'intermediate',
	order: 20,
	cites: [{ deck: '20', slide: [3, 35] }],
	keywords: [
		'basic block',
		'leader',
		'control-flow graph',
		'CFG',
		'algebraic simplification',
		'strength reduction',
		'constant folding',
		'copy propagation',
		'common subexpression elimination',
		'CSE',
		'dead code elimination',
		'SSA',
		'single assignment',
		'peephole'
	]
};
