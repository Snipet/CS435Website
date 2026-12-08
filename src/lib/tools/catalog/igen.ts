import type { ToolMeta } from '../types';

export const tool: ToolMeta = {
	slug: 'igen',
	title: 'Intermediate Code Generation',
	summary:
		'Translate expressions, assignments, arrays, if, while and calls into three-address code with igen(e, t), step by step: the AST, every call of igen and igen_addr, and the code each emits.',
	stage: 'intermediate',
	order: 10,
	cites: [{ deck: '19', slide: [10, 22] }],
	keywords: [
		'igen',
		'igen_addr',
		'intermediate code',
		'intermediate representation',
		'IR',
		'IL',
		'three-address code',
		'TAC',
		'syntax-directed translation',
		'new_temp',
		'new_label',
		'temporaries',
		'l-value',
		'r-value',
		'array addressing',
		'if-then-else',
		'while',
		'loop inversion',
		'param',
		'call'
	]
};
