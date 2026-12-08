import type { ToolMeta } from '../types';

export const tool: ToolMeta = {
	slug: 'sdt',
	title: 'Syntax-Directed Translation',
	summary:
		'Run a bison grammar file with semantic actions on an input: the scanner sets yylval, the LR(1) parser shifts and reduces, and each reduction runs its action on $1 … $n to compute $$, step by step, up to the value or syntax tree of the input.',
	stage: 'syntax',
	order: 90,
	cites: [{ deck: '16', slide: [2, 14] }],
	keywords: [
		'bison',
		'yacc',
		'syntax-directed translation',
		'semantic actions',
		'semantic values',
		'attribute values',
		'$$',
		'%union',
		'%token',
		'%type',
		'%left',
		'%right',
		'%nonassoc',
		'%prec',
		'%parse-param',
		'yylval',
		'mid-rule action',
		'shift/reduce conflict',
		'reduce/reduce conflict',
		'dangling else',
		'syntax tree',
		'calculator'
	]
};
