import type { ToolMeta } from '../types';

export const tool: ToolMeta = {
	slug: 'symbol-table',
	title: 'Symbol Tables',
	summary:
		'Run the two-phase semantic analyzer on a small C-like program, step by step: the symbol table as a list of hash tables and as a hash table of lists, the declaration each use binds to, the type of each expression, and static against dynamic scoping.',
	stage: 'semantic',
	order: 10,
	cites: [
		{ deck: '17', slide: [6, 7] },
		{ deck: '17', slide: [12, 20] },
		{ deck: '17', slide: [24, 41] }
	],
	keywords: [
		'symbol table',
		'semantic analysis',
		'scope',
		'nesting level',
		'static scoping',
		'dynamic scoping',
		'list of hash tables',
		'hash table of lists',
		'multiply declared',
		'undeclared variable',
		'type checking',
		'VarDecl',
		'FunDecl',
		'ParamDecl',
		'VarExpr',
		'CallExpr'
	]
};
