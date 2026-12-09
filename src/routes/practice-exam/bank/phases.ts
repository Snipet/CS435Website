import type { Question } from '$lib/components/exam/types';

/** Four sample outputs of the slides' run of `A = B1 + C;`, out of order. */
const EXAMPLE_OUTPUTS = [
	'(a)  int2fp  B1  _     t1',
	'     +       t1  #2.3  A',
	'',
	'(b)  MOVF   #2.3,r1',
	'     ADDF2  r1,r2',
	'     MOVF   r2,A',
	'',
	'(c)  int2fp  B1  _  t1',
	'     +       t1  C  t2',
	'     :=      t2  _  A',
	'',
	'(d)  ADDF2  #2.3,r2',
	'     MOVF   r2,A'
].join('\n');

/** The three-address code of the same run, before and after the optimizer. */
const EXAMPLE_TAC = [
	'Intermediate code generator     Optimizer',
	'',
	'int2fp  B1  _  t1               int2fp  B1  _     t1',
	'+       t1  C  t2               +       t1  #2.3  A',
	':=      t2  _  A'
].join('\n');

/** The chain of tools around the compiler, with a blank for each term asked. */
const TOOLCHAIN = [
	'source program with #include and #define lines',
	'  → [[1]] → source program',
	'  → compiler → target [[2]] program',
	'  → [[3]] → [[4]] object code',
	'  → [[5]] → [[6]] machine code'
].join('\n');

const CALL_BEFORE_DEFINITION = [
	'1  int main() {',
	'2      return area(3, 4);',
	'3  }',
	'4',
	'5  int area(int w, int h) {',
	'6      return w * h;',
	'7  }'
].join('\n');

export const questions: Question[] = [
	{
		id: 'phases-example-outputs',
		kind: 'fill',
		topic: 'phases',
		group: 'phases-slide-example',
		tool: 'phases',
		prompt:
			'The slides run the statement `A = B1 + C;` through the seven phases of a compiler, assuming B1 is int, A and C are floats, and C is the constant 2.3. Four of the sample outputs are shown below, out of order. Three-address code is written as quadruples (op, arg1, arg2, result), with `_` for a field that is not used; the assembly code assumes, as the slide does, that `r2` already holds B1 as a float.\n\nName the phase that produces each output, as the table of the seven phases names it: (a) [[1]], (b) [[2]], (c) [[3]], (d) [[4]].\n\nThen write the four letters, separated by commas, in the order in which the phases run: [[5]].',
		code: EXAMPLE_OUTPUTS,
		blanks: [
			{
				label: 'Phase that produces (a)',
				answer: 'optimizer',
				accept: [
					'optimiser',
					'optimization',
					'optimisation',
					'code optimizer',
					'code optimiser',
					'code optimization',
					'code optimisation',
					'intermediate code optimizer',
					'intermediate code optimiser',
					'intermediate code optimization',
					'intermediate code optimisation',
					'IR optimizer',
					'IR optimiser',
					'IR optimization',
					'IR optimisation'
				]
			},
			{
				label: 'Phase that produces (b)',
				answer: 'code generator',
				accept: [
					'code generation',
					'codegen',
					'cgen',
					'target code generator',
					'target code generation',
					'target codegen'
				]
			},
			{
				label: 'Phase that produces (c)',
				answer: 'intermediate code generator',
				accept: [
					'intermediate code generation',
					'intermediate codegen',
					'intermediate cgen',
					'intermed. codegen',
					'intermed codegen',
					'intermed. cgen',
					'intermed cgen',
					'ICG',
					'IR generator',
					'IR generation',
					'IR gen',
					'IR code generator',
					'IR code generation',
					'IR codegen'
				],
				wide: true
			},
			{
				label: 'Phase that produces (d)',
				answer: 'peephole optimizer',
				accept: [
					'peephole optimiser',
					'peephole optimization',
					'peephole optimisation',
					'peephole',
					'target code optimizer',
					'target code optimiser',
					'target code optimization',
					'target code optimisation'
				],
				wide: true
			},
			{
				label: 'Letters in the order of the phases',
				answer: 'c, a, b, d',
				accept: [
					'cabd',
					'(c), (a), (b), (d)',
					'c → a → b → d',
					'c→a→b→d',
					'(c) → (a) → (b) → (d)',
					'(c)→(a)→(b)→(d)'
				],
				match: 'sequence'
			}
		],
		cite: { deck: '01', slide: 4 },
		explanation:
			'Output (c) is the three-address code of the intermediate code generator, with the temporaries t1 and t2 and a copy into A. The optimizer replaces the constant C by `#2.3` and writes A directly, which gives (a). The code generator turns that into assembly code, (b), and the peephole optimizer folds the load of `#2.3` into `ADDF2`, which gives (d). The phases run in the order c, a, b, d.'
	},
	{
		id: 'phases-example-assumptions',
		kind: 'select',
		topic: 'phases',
		group: 'phases-slide-example',
		tool: 'phases',
		prompt:
			'The slides run the statement `A = B1 + C;` through the seven phases of a compiler, assuming B1 is int, A and C are floats, and C is the constant 2.3. The assumptions are given to the compiler apart from the source string, which is the statement alone. The intermediate code generator and the optimizer then output the three-address code below, written as quadruples (op, arg1, arg2, result) with `_` for a field that is not used.\n\nNow one assumption is changed at a time, and the same source string is compiled again in the same way. Select every true statement.',
		code: EXAMPLE_TAC,
		options: [
			{
				text: 'If B1 is float instead of int, the scanner outputs the same tokens as before.',
				correct: true,
				why: 'The tokens and their lexemes depend only on the characters of the source string, which are the same, not on the types.'
			},
			{
				text: 'If B1 is float instead of int, the parser outputs the same abstract syntax tree as before.',
				correct: true,
				why: 'The abstract syntax tree records the structure of the statement; the types are added by the semantic analyzer.'
			},
			{
				text: 'If B1 is float instead of int, the semantic analyzer outputs the same annotated abstract syntax tree as before.',
				correct: false,
				why: 'The annotations change: B1 is now a float, and the tree no longer has the `int2fp` conversion on B1, which type checking inserted only because B1 was an int in a float operation.'
			},
			{
				text: 'If B1 is float instead of int, the intermediate code has no `int2fp` quadruple.',
				correct: true,
				why: 'With no conversion in the annotated tree there is nothing to translate into `int2fp`; the code is the addition and the copy into A.'
			},
			{
				text: 'If C is a float variable instead of a constant, the output of the intermediate code generator changes.',
				correct: false,
				why: 'The intermediate code names C either way; replacing a constant by its value is the work of the optimizer.'
			},
			{
				text: 'If C is a float variable instead of a constant, the output of the optimizer still contains `#2.3`.',
				correct: false,
				why: '`#2.3` is the value of the constant C put in its place; a variable has no value known to the compiler, so C stays.'
			},
			{
				text: 'If C is a float variable instead of a constant, `int2fp` is still applied to B1.',
				correct: true,
				why: 'B1 is still an int operand of a float addition, whether C is a constant or a variable.'
			}
		],
		cite: { deck: '01', slide: 4 },
		explanation:
			'`int2fp` is in the output only because the semantic analyzer finds the int B1 in a float addition, and `#2.3` only because the optimizer replaces the constant C by its value. Neither change touches the source string, so the scanner and the parser output what they did before. The type of B1 changes the outputs from the semantic analyzer onward. Whether C is a constant does not change the intermediate code, which names C either way; it changes the output of the optimizer, where C stands in place of `#2.3`, and the assembly code made from it.'
	},
	{
		id: 'phases-scan-count',
		kind: 'fill',
		topic: 'phases',
		tool: 'phases',
		prompt:
			"In the table of the seven phases, the scanner outputs tokens and their attributes (lexemes), written as pairs such as `<ID,'A'>`. Assume that whitespace separates lexemes and produces no token, that an identifier (`ID`) is a letter followed by letters or digits, that `=`, `+` and `;` are the tokens `ASSIGN`, `PLUS` and `SEMI`, and that the end of the string produces no token.\n\nFor the source string below, the scanner outputs [[1]] tokens in all. Of these, [[2]] are `ID` tokens, each occurrence of an identifier being a token of its own. The lexeme of the fifth token is [[3]].",
		code: 'sum1=  sum1 +x2  +  y ;',
		blanks: [
			{ label: 'Number of tokens', answer: '8', match: 'number' },
			{ label: 'Number of ID tokens', answer: '4', match: 'number' },
			{
				label: 'Lexeme of the fifth token',
				answer: 'x2',
				accept: ["<ID,'x2'>"],
				match: 'code'
			}
		],
		cite: { deck: '01', slide: 4 },
		explanation:
			"The scanner outputs `<ID,'sum1'>`, `<ASSIGN,'='>`, `<ID,'sum1'>`, `<PLUS,'+'>`, `<ID,'x2'>`, `<PLUS,'+'>`, `<ID,'y'>`, `<SEMI,';'>`: eight tokens, four of them `ID`, since each occurrence of `sum1` is a token of its own. The spacing produces no token and does not change the lexemes."
	},
	{
		id: 'phases-error-phase',
		kind: 'select',
		topic: 'phases',
		tool: 'cminus',
		prompt:
			'In the summary of the compiler so far on the slides, lexical analysis, parsing and semantic analysis each detect their own kind of error. Take a C-like language in which the characters `$` and `@` are part of no token. Each statement below names the **first** phase that detects the error in a fragment. Select every correct statement.',
		options: [
			{
				text: '`int total$ = 0;` is first detected by lexical analysis.',
				correct: true,
				why: '`$` is part of no token, so the input has an illegal token, which lexical analysis detects.'
			},
			{
				text: '`while (i < 10 { i = i + 1; }`, where a `)` is missing, is first detected by lexical analysis.',
				correct: false,
				why: 'Every token of the fragment is legal; the missing parenthesis makes the parse tree ill-formed, which parsing detects.'
			},
			{
				text: '`return 1 + ;` is first detected by parsing.',
				correct: true,
				why: 'The tokens are all legal, but no well-formed parse tree has the operand after `+` missing.'
			},
			{
				text: '`int a; a = b + 1;`, where `b` is declared nowhere, is first detected by parsing.',
				correct: false,
				why: 'The fragment has a well-formed parse tree; an undeclared variable is one of the remaining errors, which semantic analysis catches with the symbol table.'
			},
			{
				text: '`int f; float f;` in one scope is first detected by semantic analysis.',
				correct: true,
				why: 'Both declarations are well formed; that `f` is declared twice in a scope is found when the declarations are entered in the symbol table.'
			},
			{
				text: '`x = y @ 2;` is first detected by parsing, because the grammar has no operator `@`.',
				correct: false,
				why: '`@` is part of no token, so lexical analysis rejects the input before the parser sees it.'
			},
			{
				text: 'A type error in a fragment whose tokens are legal and whose parse tree is well formed is left for the code generator to detect.',
				correct: false,
				why: 'Semantic analysis is the last front-end phase and catches the remaining errors, type errors among them.'
			}
		],
		cite: { deck: '17', slide: 3 },
		explanation:
			'Lexical analysis detects inputs with illegal tokens; parsing detects inputs with ill-formed parse trees; semantic analysis, the last front-end phase, catches the remaining errors, such as undeclared or multiply declared names (found with the symbol table) and type errors. A missing parenthesis or operand leaves every token legal, so parsing is the first phase to detect it.'
	},
	{
		id: 'phases-analysis-synthesis',
		kind: 'select',
		topic: 'phases',
		tool: 'phases',
		prompt:
			'The slides divide compilation into an analysis part and a synthesis part and list names of phases under each. Select every statement that agrees with the two lists **as the slides give them**.',
		options: [
			{
				text: 'Lexical analysis, syntax analysis and semantic analysis are all listed under analysis.',
				correct: true,
				why: 'The analysis list is: lexical, syntax, semantic, optimization.'
			},
			{
				text: 'Optimization is listed under analysis.',
				correct: true,
				why: 'Optimization is the fourth entry of the analysis list.'
			},
			{
				text: 'Optimization is listed under synthesis.',
				correct: true,
				why: 'The synthesis list is: code generation, optimization.'
			},
			{
				text: 'Code generation is listed under analysis.',
				correct: false,
				why: 'Code generation is listed under synthesis only.'
			},
			{
				text: 'Semantic analysis is listed under synthesis.',
				correct: false,
				why: 'Semantic analysis is listed under analysis only.'
			},
			{
				text: 'Code generation and optimization are the only two entries under synthesis.',
				correct: true,
				why: 'The synthesis list has exactly these two entries.'
			},
			{
				text: 'No name appears in both lists.',
				correct: false,
				why: 'The name Optimization appears in both lists.'
			}
		],
		cite: { deck: '01', slide: 5 },
		explanation:
			'The slides list analysis as lexical, syntax, semantic, optimization, and synthesis as code generation, optimization. Optimization is the one name that stands in both lists.'
	},
	{
		id: 'phases-middle-end-tasks',
		kind: 'select',
		topic: 'phases',
		prompt:
			'The slides give the classical division of the compiler pipeline into a front end, a middle end and a back end. Select every task that this division places in the **middle end**.',
		options: [
			{
				text: 'Semantic analysis',
				correct: false,
				why: 'The front end is lexing, parsing and semantic analysis; semantic analysis is the last front-end phase.'
			},
			{
				text: 'Target-independent IR optimizations',
				correct: true,
				why: 'The middle end lowers the AST and performs the target-independent IR optimizations (LLVM passes, GCC GIMPLE).'
			},
			{
				text: 'Instruction selection',
				correct: false,
				why: 'Instruction selection is a back-end task.'
			},
			{
				text: 'Register allocation and assignment',
				correct: false,
				why: 'Register allocation and assignment are back-end tasks: they map values to the registers of the target.'
			},
			{
				text: 'Building the AST',
				correct: false,
				why: 'The AST is what the front end produces (lexing, parsing, semantic analysis → AST); the middle end starts from it, with AST lowering.'
			},
			{
				text: 'Producing target assembly',
				correct: false,
				why: 'Target assembly (x86, ARM, RISC-V) is what the back end produces.'
			}
		],
		cite: { deck: '19', slide: 2 },
		explanation:
			'Front end: lexing, parsing and semantic analysis, which produce an AST. Middle end: AST lowering, then target-independent IR optimizations. Back end: instruction selection and register allocation/assignment, which produce target assembly.'
	},
	{
		id: 'phases-new-source-language',
		kind: 'select',
		topic: 'phases',
		group: 'phases-ends-count',
		tool: 'phases',
		prompt:
			'A compiler is organized as the slides draw it: Source Code → Front End → Intermediate Code → Back End → Target Code. It compiles C to x86. It is now to compile Fortran to x86 as well, with the same organization and the same intermediate code as for C. Select every part that **must** be written new.',
		options: [
			{
				text: 'A front end for Fortran',
				correct: true,
				why: 'The front end is source dependent: it is the part that takes the source language and produces the intermediate code.'
			},
			{
				text: 'A second x86 back end, for the intermediate code that comes from Fortran programs',
				correct: false,
				why: 'The back end is source independent: it takes the intermediate code, whichever source language it came from.'
			},
			{
				text: 'A new front end for C, since the existing one was written for a compiler with one source language',
				correct: false,
				why: 'The C front end still takes C and produces the same intermediate code; a second front end beside it changes nothing in it.'
			},
			{
				text: 'A complete Fortran-to-x86 compiler, since the two ends of the C compiler cannot be separated',
				correct: false,
				why: 'The two ends meet only in the intermediate code, so the existing back end is kept.'
			}
		],
		cite: { deck: '01', slide: 6 },
		explanation:
			'The front end is source dependent and the back end is source independent, with the intermediate code as the glue between them. A new source language therefore takes a new front end that produces the same intermediate code; the existing back end is reused.'
	},
	{
		id: 'phases-mxn-count',
		kind: 'fill',
		topic: 'phases',
		group: 'phases-ends-count',
		tool: 't-diagrams',
		prompt:
			'A compiler project supports 5 source languages and 3 target architectures. By the count on the slides, without an IR this takes [[1]] complete compilers; with an IR it takes [[2]] front ends and back ends in all, which share one central optimizer.\n\nA sixth source language is added. Without an IR that takes [[3]] more complete compilers; with an IR it takes [[4]] more front end(s).\n\nAfter that, a fourth target architecture is added. Without an IR that takes [[5]] more complete compilers.',
		blanks: [
			{ label: 'Complete compilers without an IR', answer: '15', match: 'number' },
			{ label: 'Front ends and back ends with an IR', answer: '8', match: 'number' },
			{ label: 'More complete compilers for the sixth language', answer: '3', match: 'number' },
			{ label: 'More front ends for the sixth language', answer: '1', match: 'number' },
			{ label: 'More complete compilers for the fourth target', answer: '6', match: 'number' }
		],
		cite: { deck: '19', slide: 2 },
		explanation:
			'Without an IR, M source languages and N target architectures take M × N complete compilers: 5 × 3 = 15. With an IR they take M front ends + N back ends = M + N components sharing one central optimizer: 5 + 3 = 8. A sixth language takes one more compiler per target (3) without an IR and one more front end with it. A fourth target then takes one more compiler per language (6) without an IR.'
	},
	{
		id: 'phases-optimize-where',
		kind: 'select',
		topic: 'phases',
		group: 'phases-ir-optimization',
		prompt:
			'The slides ask when to perform optimizations and weigh three choices: on the AST, on assembly language, and on an intermediate language (IL). Select every statement that agrees with the pros and cons listed on the slides.',
		options: [
			{
				text: 'Optimizing on the AST is machine independent.',
				correct: true,
				why: 'Machine independence is the pro listed for the AST.'
			},
			{
				text: 'The AST is too high level, which is a con of optimizing on it.',
				correct: true,
				why: '“Too high level” is the first con listed for the AST.'
			},
			{
				text: 'Optimizations on the AST have to be implemented per language.',
				correct: true,
				why: '“Implement per language” is the second con listed for the AST.'
			},
			{
				text: 'Optimizing on assembly language exposes optimization opportunities.',
				correct: true,
				why: 'That is the pro listed for assembly language.'
			},
			{
				text: 'Optimizing on assembly language is machine independent.',
				correct: false,
				why: 'Machine dependence is a con listed for assembly language.'
			},
			{
				text: 'Optimizations on assembly language must be re-implemented when the compiler is retargeted.',
				correct: true,
				why: 'That is the second con listed for assembly language.'
			},
			{
				text: 'Optimizing on an IL is machine independent, and it exposes optimization opportunities.',
				correct: true,
				why: 'These are the two pros listed for an IL.'
			},
			{
				text: 'No con is listed for optimizing on an IL.',
				correct: false,
				why: 'The con listed for an IL is one more language to worry about.'
			}
		],
		cite: { deck: '19', slide: 8 },
		explanation:
			'AST: machine independent, but too high level and implemented per language. Assembly language: exposes optimization opportunities, but machine dependent, so the optimizations must be re-implemented when retargeting. IL: machine independent and exposes optimization opportunities, at the cost of one more language to worry about.'
	},
	{
		id: 'phases-il-statements',
		kind: 'select',
		topic: 'phases',
		prompt:
			'The slides describe an intermediate language (IL) as a high-level assembly language, and they name the intermediate representations of GCC and LLVM. Select every statement that agrees with the slides.',
		options: [
			{
				text: 'In the description as a high-level assembly language, an IL uses register names and has an unlimited number of them.',
				correct: true,
				why: 'The description says the IL uses register names, but has an unlimited number.'
			},
			{
				text: 'In the description as a high-level assembly language, an IL keeps the control structures of the source language, such as while loops, instead of using control structures like those of assembly language.',
				correct: false,
				why: 'The description says the IL uses control structures like assembly language.'
			},
			{
				text: 'In the description as a high-level assembly language, every op of an IL corresponds to exactly one assembly instruction.',
				correct: false,
				why: 'Most ops correspond directly to assembly ops, but some are higher level: `push` may translate to several assembly instructions.'
			},
			{
				text: 'GIMPLE is a lowered, simplified form of GENERIC in which expressions contain at most three operands.',
				correct: true,
				why: 'That is how the slides describe GIMPLE; its control flow is replaced with explicit labels and gotos.'
			},
			{
				text: 'RTL is the tree-based, language-independent representation that each GCC front end produces.',
				correct: false,
				why: 'That describes GENERIC; RTL is the low-level, hardware-oriented representation close to actual target assembly.'
			},
			{
				text: 'LLVM IR is strongly typed and based on Static Single Assignment (SSA) form.',
				correct: true,
				why: 'LLVM IR is a strongly-typed, infinite-register intermediate language based on SSA form.'
			}
		],
		cite: { deck: '19', slide: [5, 9] },
		explanation:
			'IL = high-level assembly language: register names in unlimited number, control structures like assembly language, and some higher-level ops. GCC uses GENERIC (tree-based, produced by each front end), GIMPLE (lowered, at most three operands per expression) and RTL (low-level, close to target assembly); LLVM IR is strongly typed, has infinitely many registers and is in SSA form.'
	},
	{
		id: 'phases-why-ir',
		kind: 'open',
		topic: 'phases',
		group: 'phases-ir-optimization',
		prompt:
			'Most real compilers translate the AST into an intermediate representation (IR) instead of generating target assembly from the AST directly. Explain why, with the two reasons the slides give for intermediate representations. Then say what optimizing on the intermediate language gains over optimizing on assembly language, and what it costs.',
		answer:
			'First, the IR is a higher-level target than assembly, which simplifies the translation of the AST. Second, an IR can be machine-independent enough to allow multiple back ends for different ISAs, so the same front end and optimizer serve every target. Optimizations on the intermediate language are machine independent and still expose optimization opportunities, while optimizations on assembly language are machine dependent and must be re-implemented when retargeting. The cost is one more language to worry about.',
		rubric: [
			'A higher-level target than assembly simplifies the translation of the AST.',
			'An IR can be machine-independent enough to allow multiple back ends for different ISAs.',
			'Optimizations on the intermediate language are machine independent, so they are not re-implemented when retargeting, as optimizations on assembly language are.',
			'The cost is one more language to worry about.'
		],
		cite: { deck: '19', slide: [7, 8] },
		explanation:
			'The slides give two reasons for intermediate representations: a higher-level target simplifies AST translation, and the IR can be sufficiently machine-independent to allow multiple back ends for different ISAs. For optimizing on an IL they list the pros machine independent and exposes optimization opportunities and the con one more language to worry about; for assembly language the cons are machine dependent and must re-implement optimizations when retargeting.'
	},
	{
		id: 'phases-pass-statements',
		kind: 'select',
		topic: 'phases',
		group: 'phases-passes',
		tool: 'phases',
		prompt:
			'Select every statement that agrees with what the slides say about passes and with the way the slides group the phases into passes.',
		options: [
			{
				text: 'A pass is the processing of the entire source program.',
				correct: true,
				why: 'That is what the slides call a pass.'
			},
			{
				text: 'Lexical analysis and syntax analysis are grouped into one pass.',
				correct: true,
				why: 'The grouping starts with lexical and syntax analysis together as its first pass.'
			},
			{
				text: 'Semantic analysis is grouped into the same pass as lexical and syntax analysis.',
				correct: false,
				why: 'Semantic analysis is a pass of its own, after the pass that does lexical and syntax analysis.'
			},
			{
				text: 'The grouping has two optimization passes, one before code generation and one after it.',
				correct: true,
				why: 'The passes are: lexical and syntax, semantic, intermediate code generation, optimization, code generation, optimization.'
			},
			{
				text: 'The slides say of a single-pass compiler that it requires everything to be defined before being used.',
				correct: true,
				why: 'That is what the slides say of a single-pass compiler: a use is processed when the one pass reaches it.'
			},
			{
				text: 'The slides say of a single-pass compiler that it may have to keep the entire program representation in memory.',
				correct: false,
				why: 'The slides say this of a multi-pass compiler, not of a single-pass compiler.'
			},
			{
				text: 'The slides say of a multi-pass compiler that it may have to keep the entire program representation in memory.',
				correct: true,
				why: 'That is the cost the slides name for a multi-pass compiler.'
			},
			{
				text: 'Each of the seven phases is a pass of its own.',
				correct: false,
				why: 'Lexical and syntax analysis share one pass, so the grouping has six passes for the seven phases.'
			}
		],
		cite: { deck: '01', slide: 10 },
		explanation:
			'A pass is the processing of the entire source program. The slides group the phases into the passes lexical and syntax analysis, semantic analysis, intermediate code generation, optimization, code generation, optimization. A single-pass compiler requires everything to be defined before being used; a multi-pass compiler may have to keep the entire program representation in memory.'
	},
	{
		id: 'phases-single-pass-call',
		kind: 'open',
		topic: 'phases',
		group: 'phases-passes',
		tool: 'phases',
		prompt:
			'In the program below, `main` calls `area` on line 2, and `area` is defined only on line 5; nothing before line 2 says anything about `area`, and the language has no implicit declarations.\n\nBy what the slides say about passes, explain why a single-pass compiler cannot compile this program as it stands, how a multi-pass compiler avoids the problem, and what the multi-pass compiler may have to pay for it.',
		code: CALL_BEFORE_DEFINITION,
		answer:
			'A pass is the processing of the entire source program, so a single-pass compiler goes over the program once and has to finish its work on line 2 when it gets there. At that point `area` has not been defined, and a single-pass compiler requires everything to be defined before being used, so the call cannot be checked or translated. A multi-pass compiler processes the whole program more than once: a later pass handles the call after an earlier pass has seen the definition on line 5. The price is that it may have to keep the entire program representation in memory.',
		rubric: [
			'When the single pass reaches the call on line 2, `area` is not yet defined, and a single-pass compiler requires everything to be defined before being used.',
			'A multi-pass compiler goes over the program again, so the definition on line 5 is known when the call is processed.',
			'A multi-pass compiler may have to keep the entire program representation in memory.'
		],
		cite: { deck: '01', slide: 10 },
		explanation:
			'A pass is the processing of the entire source program. A single-pass compiler requires everything to be defined before being used, and here `area` is used on line 2 before its definition on line 5. A multi-pass compiler can use what an earlier pass found, but it may have to keep the entire program representation in memory.'
	},
	{
		id: 'phases-toolchain-flow',
		kind: 'fill',
		topic: 'phases',
		group: 'phases-toolchain',
		tool: 'phases',
		prompt:
			'The slides draw the path from a source program to the code a machine runs as a chain of four tools, the compiler among them; each tool takes what the tool before it produces. Complete the chain below with the terms of the slide, one word per blank.',
		code: TOOLCHAIN,
		blanks: [
			{ label: 'First tool', answer: 'preprocessor', accept: ['C preprocessor', 'cpp'] },
			{
				label: 'Kind of program the compiler produces',
				answer: 'assembly',
				accept: ['assembler', 'assembly language', 'assembly code', 'asm']
			},
			{ label: 'Third tool', answer: 'assembler', accept: ['as'] },
			{ label: 'Kind of object code the third tool produces', answer: 'relocatable' },
			{
				label: 'Fourth tool',
				answer: 'linker',
				accept: ['linker/loader', 'linker and loader', 'link editor', 'linkage editor', 'ld']
			},
			{
				label: 'Kind of machine code the fourth tool produces',
				answer: 'absolute',
				accept: ['executable', 'target']
			}
		],
		cite: { deck: '01', slide: 11 },
		explanation:
			'The chain on the slide is: source program with preprocessor directives → preprocessor → source program → compiler → target assembly program → assembler → relocatable object code → linker → absolute machine code. The linker also takes libraries and relocatable object files.'
	},
	{
		id: 'phases-toolchain-build',
		kind: 'select',
		topic: 'phases',
		group: 'phases-toolchain',
		tool: 'phases',
		prompt:
			'A C program consists of `main.c` and `util.c`. `main.c` begins with `#include "util.h"`, uses a macro `MAX` defined with `#define`, and calls one function defined in `util.c` and one from a library. The program is built with the chain of tools on the slides: preprocessor, compiler, assembler, linker. Select every true statement.',
		options: [
			{
				text: 'The source program that the compiler receives for `main.c` no longer has the `#include` line: the text of `util.h` stands in its place.',
				correct: true,
				why: 'Textual inclusion is done by the preprocessor, and what the compiler receives is the output of the preprocessor, a source program without preprocessor directives.'
			},
			{
				text: 'The uses of `MAX` are expanded by the scanner of the compiler, which makes a token of each macro.',
				correct: false,
				why: 'Macros are expanded by the preprocessor, before the compiler and its scanner run.'
			},
			{
				text: 'The output of the compiler for `main.c` is a target assembly program.',
				correct: true,
				why: 'The compiler produces a target assembly program, which the assembler takes.'
			},
			{
				text: 'The output of the assembler for `main.c` is absolute machine code.',
				correct: false,
				why: 'The assembler produces relocatable object code; absolute machine code is the output of the linker.'
			},
			{
				text: 'The linker combines the relocatable object code of `main.c` with that of `util.c` and with libraries.',
				correct: true,
				why: 'The linker takes relocatable object code together with libraries and relocatable object files and produces absolute machine code.'
			},
			{
				text: 'The assembler is one of the seven phases in the table of the phases of a compiler.',
				correct: false,
				why: 'The seven phases run from the scanner to the peephole optimizer, all inside the compiler; the assembler is a separate tool after it.'
			}
		],
		cite: { deck: '01', slide: 11 },
		explanation:
			'The chain is: source program with preprocessor directives → preprocessor (macros and textual inclusion) → source program → compiler → target assembly program → assembler → relocatable object code → linker, which also takes libraries and relocatable object files → absolute machine code.'
	},
	{
		id: 'phases-times-zero',
		kind: 'open',
		topic: 'phases',
		tool: 'phases',
		prompt:
			'The slides ask whether `X = Y * 0` is the same as `X = 0`. Suppose X and Y are floats in IEEE 754 arithmetic, in which the product of 0 and NaN (not a number) and the product of 0 and an infinity are both NaN, and an optimizer is about to replace the first statement by the second. Is the replacement correct? Say what a replacement made by an optimizer has to preserve, and whether the same replacement would be correct if X and Y were ints, and why.',
		answer:
			'No. A replacement made by an optimizer has to preserve what the program computes: the new statement must leave in X the same value as the old one for every value Y can have. If Y is NaN or an infinity, `Y * 0` is NaN and not 0, so `X = 0` would leave a different value in X; for floats the multiplication has to stay. If X and Y were ints, the replacement would be correct: an int has no NaN or infinity, so every int times 0 is 0.',
		rubric: [
			'The replacement is not correct when X and Y are floats: for a Y that is NaN or an infinity, `Y * 0` is NaN, while `X = 0` stores 0 (a negative Y, for which the product is the negative zero, counts as well).',
			'A replacement has to preserve what the program computes: the same result as the original for every possible value of Y (said in any words: the meaning, the semantics, the behaviour of the program).',
			'For ints the replacement is correct, because an int has no NaN or infinity and every int times 0 is 0.'
		],
		cite: { deck: '03', slide: 16 },
		explanation:
			'For a float Y that is NaN or an infinity, `Y * 0` is NaN, not 0, and an optimization has to preserve what the program computes, so the multiplication is kept. The slides on local optimizations list `x := x * 0` → `x := 0` among the simplifications without naming a type; that rule holds for ints, which have no NaN or infinity, and fails for floats.'
	}
];
