/**
 * The final review list, and for each of its topics the tools and notation
 * sections of this site that cover it.
 *
 * The list is kept as it was handed out, in the way the midterm list is
 * (`../midterm/topics.ts`): its groups, their order, its nesting and the
 * wording of every line; an asterisk is a star. Lines nest as the list
 * indents them, a tab counting as eight spaces: so "Closure(Items)" and
 * "Constructing DFA and table", tabbed in as far as "LR(1) Items", stand next
 * to it under "LR(1)", and the second "Parsing Algorithms", indented as far as
 * "Top-Down" and "Bottom-Up", stands next to them. The typing is tidied up as
 * on the midterm page: bullets ("o", "--") are left out, "--" between words is
 * a dash, "=>" an arrow, "..." an ellipsis, quotes and apostrophes curly, and
 * blank lines inside a group are dropped. A list in parentheses after a topic
 * ("Derivations (leftmost, rightmost, mixed)"), or on a line of its own under
 * it ("Return value, actuals, …"), gives the topic's points.
 *
 * The topics the two lists share link where the midterm page links them
 * (`same`, by the line's id on that page); the spec checks that each of those
 * lines is on the midterm list.
 */
import { lines as midtermLines } from '../midterm/checklist';
import {
	chipFor as midtermChip,
	type LinkedToolLink,
	type TopicLink as MidtermLink
} from '../midterm/topics';
import { resolve } from '$app/paths';
import { groupsOf, type Group, type Line } from '$lib/components/review/checklist';
import {
	allTopics as allTopicsOf,
	topicOf,
	type Chip,
	type Section as AnySection,
	type Stars,
	type Topic as AnyTopic,
	type TopicOptions
} from '$lib/components/review/list';
import { presets as activationPresets } from '$lib/tools/activation-records/presets';
import { presets as dataflowPresets } from '$lib/tools/dataflow/presets';
import { presets as igenPresets } from '$lib/tools/igen/presets';
import type { LinkSlug, LinkStates } from '$lib/tools/links';
import { presets as localOptPresets } from '$lib/tools/local-opt/presets';
import { presets as allocationPresets } from '$lib/tools/register-allocation/presets';
import { presets as sdtPresets } from '$lib/tools/sdt/presets';
import { presets as symbolTablePresets } from '$lib/tools/symbol-table/presets';

// ---------------------------------------------------------------------------
// Copy
// ---------------------------------------------------------------------------

export const TITLE = 'Final Review';
export const SUMMARY =
	'The final review list, with the tools and notation sections on this site for each topic.';
/** The list: "Last Revised: 12/07/2026". */
export const REVISED = '12/07/2026';
/** The list's own note on its asterisks. */
export const STAR_NOTE = 'Asterisks (*’s) are used to mark particularly important concepts';

// ---------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------

/**
 * Sections of the notation page's last group that topics link to: anchor id →
 * heading, as in `src/routes/notation/+page.svelte` (the spec compares the
 * two). The other sections are the midterm page's (`NOTATION_SECTIONS`).
 */
export const BACKEND_NOTATION = {
	'activation-records': 'Activation records',
	'stack-code': 'Stack-machine code',
	'three-address': 'Three-address code',
	'flow-graphs': 'Basic blocks and flow graphs',
	'dataflow-values': 'Dataflow values',
	liveness: 'Liveness',
	interference: 'Register interference graphs'
} as const;

export type BackendNotation = keyof typeof BACKEND_NOTATION;

/** A link of a line: as on the midterm page, or to a section of the notation page's last group. */
export type TopicLink = MidtermLink | { kind: 'notation'; section: BackendNotation };
export type Topic = AnyTopic<TopicLink>;
export type Section = AnySection<TopicLink>;
export type { Stars };

const topic = (text: string, options: TopicOptions<TopicLink> = {}): Topic =>
	topicOf<TopicLink>(text, options);

const tool = (slug: LinkSlug): TopicLink => ({ kind: 'tool', slug });
const notation = (section: BackendNotation): TopicLink => ({ kind: 'notation', section });

function linked<S extends LinkSlug>(
	slug: S,
	state: LinkStates[S],
	example: string,
	code = false
): TopicLink {
	return { kind: 'tool', slug, open: 'link', state, example, code } as LinkedToolLink;
}

/** Ids of the midterm lines whose links a line here repeats. */
export const reusedIds = new Set<string>();

/** The links of a line of the midterm list (by its id there), for the same topic here. */
function same(id: string): readonly TopicLink[] {
	reusedIds.add(id);
	return midtermLines.find((l) => l.id === id)?.topic.links ?? [];
}

/**
 * The Local Optimizations tool on one of its presets: the preset's code, the
 * variables live after it, the passes applied and the view, by which the tool
 * knows the preset and shows its note. The chip names what the preset shows.
 */
function localOptOn(id: string, example: string): TopicLink {
	const preset = localOptPresets.find((p) => p.id === id);
	if (!preset) return tool('local-opt');
	const { code, live, passes, view, asm } = preset.value;
	const state = { code, ...(live ? { live } : {}), passes, view, ...(asm ? { asm } : {}) };
	return linked('local-opt', state, example);
}

/**
 * The Global Dataflow Analysis tool on one of its presets: its code, the
 * analysis, the variable shown and the variables live at the exit.
 */
function dataflowOn(id: string, example: string): TopicLink {
	const preset = dataflowPresets.find((p) => p.id === id);
	if (!preset) return tool('dataflow');
	const { code, live, analysis, variable } = preset.value;
	const state = { code, ...(live ? { live } : {}), analysis, ...(variable ? { variable } : {}) };
	return linked('dataflow', state, example);
}

/**
 * The Activation Records tool on one of its presets: its program, view and
 * step, or (for the alignment presets) its data and word size, with the
 * program of the first preset.
 */
function activationOn(id: string, example: string): TopicLink {
	const preset = activationPresets.find((p) => p.id === id);
	const program = activationPresets.find((p) => 'source' in p.value)?.value;
	if (!preset || !program || !('source' in program)) return tool('activation-records');
	const value = preset.value;
	const state = 'source' in value ? { ...value } : { source: program.source, ...value };
	return linked('activation-records', state, example);
}

/**
 * The Register Allocation tool on one of its presets: its code, k, the
 * variables live at the end, the order of the slides and the view.
 */
function allocationOn(id: string, example: string): TopicLink {
	const preset = allocationPresets.find((p) => p.id === id);
	if (!preset) return tool('register-allocation');
	const { live, ...rest } = preset.value;
	return linked('register-allocation', { ...rest, ...(live ? { live } : {}) }, example);
}

/** The Syntax-Directed Translation tool on one of its presets: its grammar file, input, symbols and view. */
function sdtOn(id: string, example: string): TopicLink {
	const preset = sdtPresets.find((p) => p.id === id);
	if (!preset) return tool('sdt');
	return linked('sdt', { ...preset.value }, example);
}

/** The Symbol Tables tool on one of its presets: its program, rules, view and step. */
function symbolTableOn(id: string, example: string): TopicLink {
	const preset = symbolTablePresets.find((p) => p.id === id);
	if (!preset) return tool('symbol-table');
	return linked('symbol-table', { ...preset.value }, example);
}

/** The Intermediate Code Generation tool on one of its presets: its program and options. */
function igenOn(id: string, example: string): TopicLink {
	const preset = igenPresets.find((p) => p.id === id);
	if (!preset) return tool('igen');
	return linked('igen', { ...preset.value }, example);
}

/** The Stack Machines tool on an expression, compiled for one of its machines. */
const stackMachine = (
	expr: string,
	machine: NonNullable<LinkStates['stack-machine']['machine']>,
	example: string
): TopicLink => linked('stack-machine', { expr, machine }, example);

// The topics' links, by tool.
const SDT = [sdtOn('calculator', 'Calculator.yy')];
const SCOPES = [tool('symbol-table')];
const CODEGEN = [tool('igen'), tool('cminus')];
const METHOD_1 = symbolTableOn('list-of-tables', 'Method 1: a list of hash tables');
const EXPRESSION = igenOn('slide-13', 'x + y * z');
const LOCAL = [localOptOn('basic-block', 'A basic block'), notation('flow-graphs')];
const GLOBAL = [dataflowOn('example-2', 'X := 4 on one path'), notation('dataflow-values')];
const FIXED_POINT = [dataflowOn('loop', 'A loop: why ⊥'), notation('dataflow-values')];
const ALLOCATE = [allocationOn('k4', 'The example, k = 4'), notation('interference')];
const SPILL = [allocationOn('k3', 'The example, k = 3'), notation('interference')];
const CACHES = [allocationOn('cache', 'Loop interchange')];

// ---------------------------------------------------------------------------
// The list
// ---------------------------------------------------------------------------

export const sections: readonly Section[] = [
	{
		id: 'phases',
		heads: [topic('Phases of Compilation', { stars: 2, links: same('Phases of Compilation') })],
		topics: [
			topic('Preprocessor — macros and textual inclusion', {
				links: same('Phases of Compilation › Preprocessor — macros and textual inclusion')
			}),
			topic('Lexer', { links: same('Phases of Compilation › Lexer') }),
			topic('Parser', { links: same('Phases of Compilation › Parser') }),
			topic('Semantic Analyzer', {
				links: [...same('Phases of Compilation › Semantic Analyzer'), ...SCOPES],
				sub: ['Type Checking', 'Symbol Table']
			}),
			topic('Intermed. Codegen', {
				links: [
					...same('Phases of Compilation › Intermed. Codegen'),
					tool('igen'),
					notation('three-address')
				]
			}),
			topic('Optimizer', {
				links: [...same('Phases of Compilation › Optimizer'), tool('local-opt'), tool('dataflow')]
			}),
			topic('Code Generator', {
				links: [...same('Phases of Compilation › Code Generator'), tool('stack-machine')]
			}),
			topic('Target Code Optimizer', {
				links: [
					...same('Phases of Compilation › Target Code Optimizer'),
					localOptOn('peephole', 'Peephole rules')
				]
			}),
			topic('Assembler', { links: same('Phases of Compilation › Assembler') }),
			topic('Linker', { links: same('Phases of Compilation › Linker') })
		]
	},
	{
		id: 'structure',
		heads: [
			topic('Analysis/Synthesis Model', { links: same('Analysis/Synthesis Model') }),
			topic('Front/Middle/Back end', { links: same('Front/Middle/Back end') }),
			topic('Role of IR', { links: [...same('Role of IR'), tool('igen')] }),
			topic('Passes', { links: same('Passes') })
		],
		topics: []
	},
	{
		id: 'parsing',
		heads: [topic('Parsing')],
		topics: [
			topic('Grammars', { links: same('Parsing › Grammars') }),
			topic('Formal defn of CFG (N, T, S, P)', {
				links: same('Parsing › Formal defn of CFG (N, T, S, P)')
			}),
			topic('Derivations', {
				stars: 1,
				links: same('Parsing › Derivations'),
				sub: ['leftmost', 'rightmost', 'mixed']
			}),
			topic('Parse trees and relation to derivations', {
				links: same('Parsing › Parse trees and relation to derivations'),
				sub: ['Derivation defines parse tree', 'One tree can have many derivations']
			}),
			topic('Syntax-directed Translation (SDT)', {
				stars: 1,
				links: SDT,
				sub: [
					topic('Grammar + Translation rules/Semantic actions', { links: SDT }),
					topic('Semantic values', {
						links: [sdtOn('mid-rule', 'An action in the middle of a rule')]
					}),
					topic('Bison', {
						stars: 2,
						links: [sdtOn('precedence', '%left, %right and %nonassoc'), ...same('Parsing › Bison')]
					})
				]
			}),
			topic('ASTs', {
				stars: 2,
				links: [sdtOn('tree', 'A syntax tree with %union'), ...same('Parsing › ASTs')]
			}),
			topic('Parsing Algorithms', {
				links: same('Parsing › Parsing Algorithms'),
				sub: [
					topic('Top-Down', {
						sub: [
							topic('RD with backtracking', {
								links: same('Parsing › Parsing Algorithms › Top-Down › RD with backtracking')
							}),
							topic('Predictive RD', {
								links: same('Parsing › Parsing Algorithms › Top-Down › Predictive RD')
							}),
							topic('Table Driven LL(1)', {
								links: same('Parsing › Parsing Algorithms › Top-Down › Table Driven LL(1)')
							})
						]
					}),
					topic('Bottom-Up', {
						sub: [
							topic('Reduce string to start symbol', {
								links: same('Parsing › Bottom-Up › Reduce string to start symbol')
							})
						]
					}),
					topic('Parsing Algorithms', {
						sub: [
							topic('All produce rightmost derivation in reverse', {
								links: same('Parsing › Bottom-Up › Produce rightmost derivation in reverse')
							}),
							topic('LR(0)', {
								links: [tool('conflicts'), { kind: 'notation', section: 'grammar-classes' }]
							}),
							topic('LR(1)', {
								stars: 2,
								links: same('Parsing › Bottom-Up › LR(1)'),
								sub: [
									topic('LR(1) Items', {
										stars: 1,
										links: same('Parsing › Bottom-Up › LR(1) › LR(1) Items')
									}),
									topic('Closure(Items)', {
										stars: 1,
										links: same('Parsing › Bottom-Up › LR(1) › Closure(Items)')
									}),
									topic('Constructing DFA and table', {
										stars: 1,
										links: same('Parsing › Bottom-Up › LR(1) › Constructing DFA and table')
									})
								]
							})
						]
					})
				]
			})
		]
	},
	{
		id: 'semantic-analyzer',
		heads: [topic('Semantic Analyzer', { links: SCOPES })],
		topics: [
			topic('Semantic errors', {
				stars: 1,
				links: [symbolTableOn('semantic-errors', 'Semantic errors')]
			}),
			topic('Two-phase semantic analyzer', {
				stars: 1,
				links: [METHOD_1, symbolTableOn('type-checking', 'Type checking')],
				sub: [
					'Phase 1: Bind uses to decls',
					'Phase 2: Typecheck',
					'Which are Declaration nodes?',
					'Which are Use Nodes?'
				]
			}),
			topic('Kinds of names (object, function, method, type, etc.)', {
				stars: 1,
				links: [symbolTableOn('kinds-of-names', 'Kinds of names: class Test')]
			}),
			topic('Nest level', {
				stars: 1,
				links: [symbolTableOn('scope-levels', 'Scope levels: void f (int k)')]
			}),
			topic('Scoping', {
				stars: 1,
				links: [symbolTableOn('dynamic-scoping', 'Dynamic scoping')],
				sub: ['Static vs Dynamic']
			}),
			topic('Symbol Table', {
				stars: 1,
				links: [METHOD_1, symbolTableOn('table-of-lists', 'Method 2: a hash table of lists')],
				sub: [
					'Possible implementations',
					topic('implementation as vector of scope tables (unordered_set)', {
						stars: 1,
						links: [METHOD_1]
					}),
					topic('bind uses to decls, then unneeded', { stars: 1 })
				]
			}),
			topic('Type Checking', {
				links: [symbolTableOn('type-checking', 'Type checking')],
				sub: [
					'agreement in number, order, type for actuals and formals in call',
					'type propagation',
					'operations valid for types'
				]
			})
		]
	},
	{
		id: 'runtime',
		heads: [topic('Runtime Environments', { links: [activationOn('example', 'Example')] })],
		topics: [
			topic('Static vs Dynamic', {
				stars: 1,
				links: [activationOn('lifetimes', 'Lifetimes of Example')]
			}),
			topic('Memory Layout', {
				stars: 1,
				links: [activationOn('memory', 'Memory layout with heap'), notation('activation-records')],
				sub: [
					'Segments: code, static data, heap, stack',
					'Segments of memory vs sections in ELF file (.text, .rodata, .data, .bss)'
				]
			}),
			topic('Call Graph', { links: [activationOn('fibonacci', 'Fibonacci')] }),
			topic('Activation Records', {
				links: [activationOn('example-2', 'Example 2: stack after two calls')]
			}),
			topic('Contents of AR', {
				stars: 2,
				links: [
					activationOn('slide-29', 'Example 2: after the second f returns'),
					notation('activation-records')
				],
				sub: ['Return value', 'actuals', 'control link', 'registers and PC', 'locals']
			}),
			topic('Alignment', { links: [activationOn('hello', '"Hello" on 4-byte words')] }),
			topic('CodeGen', {
				stars: 2,
				links: [tool('stack-machine'), notation('stack-code')],
				sub: [
					topic('Stack machine', { links: [stackMachine('7 + 5', 'stack', '7 + 5')] }),
					topic('Accumulator', {
						links: [stackMachine('3 + (7 + 5)', 'accumulator', '3 + (7 + 5)')]
					}),
					topic('Advantages of each.', { links: [tool('stack-machine')] }),
					topic('How I did x86 cgen using accumulator variation', {
						links: [stackMachine('3 - (7 - 5)', 'x86', '3 - (7 - 5)')]
					})
				]
			})
		]
	},
	{
		id: 'code-generation',
		heads: [topic('Code Generation', { links: CODEGEN })],
		topics: [
			topic('Tree traversals', { links: [EXPRESSION] }),
			topic('Recursive structure', { links: [EXPRESSION] }),
			topic('Handling', {
				links: CODEGEN,
				sub: [
					topic('declarations (var and function)', {
						stars: 1,
						links: [igenOn('slide-21', 'f(x + 1, y)'), tool('cminus')]
					}),
					topic('arrays?', { stars: 1, links: [igenOn('slides-16-17', 'a[i] := a[i] + b[j]')] }),
					topic('expressions', {
						stars: 1,
						links: [EXPRESSION, igenOn('slides-14-15', 'x := x + 1')],
						sub: ['binary and unary']
					}),
					topic('statements', {
						stars: 1,
						links: CODEGEN,
						sub: [
							topic('loops', {
								links: [
									igenOn('slide-19', 'while, naive top-test'),
									igenOn('slide-20', 'while, loop inversion')
								]
							}),
							topic('if/then/else', { links: [igenOn('slide-18', 'if a < b then a else b')] }),
							topic('return', { links: [tool('cminus')] })
						]
					})
				]
			})
		]
	},
	{
		id: 'optimization',
		heads: [topic('Optimization')],
		topics: [
			topic('Source Level'),
			topic('Target Level'),
			topic('Peephole', {
				links: [localOptOn('peephole', 'Peephole rules')],
				sub: ['Windows and replacement rules']
			}),
			topic('Local', {
				stars: 1,
				links: [localOptOn('worked-example', 'The worked example')],
				sub: [topic('Basic Blocks', { stars: 1, links: LOCAL })]
			}),
			topic('Global', {
				stars: 1,
				links: GLOBAL,
				sub: [
					topic('CFG', {
						stars: 1,
						links: [localOptOn('cfg', 'A control-flow graph'), GLOBAL[0], notation('flow-graphs')]
					}),
					topic('Dataflow analyses', {
						stars: 1,
						links: [
							GLOBAL[0],
							dataflowOn('register-allocation', 'Live variables at each point'),
							notation('dataflow-values'),
							notation('liveness')
						],
						sub: [
							topic('Program points', { stars: 1, links: GLOBAL }),
							topic('Transfer functions', { stars: 1, links: GLOBAL }),
							topic('Control flow or confluence/merge operations', { links: GLOBAL }),
							topic('Least Upper Bound computed via Join', { stars: 1, links: FIXED_POINT }),
							topic('Fixed point convergence', { stars: 1, links: FIXED_POINT })
						]
					})
				]
			}),
			topic('Interprocedural')
		]
	},
	{
		id: 'optimizations',
		heads: [topic('The Optimizations')],
		topics: [
			topic('Constant Folding', { stars: 1, links: [localOptOn('folding', 'Constant folding')] }),
			topic('Constant Propagation', {
				stars: 1,
				links: [
					dataflowOn('example-1', 'X := 3 on every path'),
					localOptOn('copy', 'Copy propagation')
				]
			}),
			topic('Common Subexpression Elimination', {
				links: [localOptOn('cse', 'Common subexpressions')]
			}),
			topic('Strength Reduction and Algebraic Simplification', {
				stars: 1,
				links: [localOptOn('algebraic', 'Algebraic simplification')]
			}),
			topic('Dead Code Removal', {
				stars: 1,
				links: [localOptOn('dead', 'Dead code'), dataflowOn('live-dead', 'Live and dead')]
			})
		]
	},
	{
		id: 'register-allocation',
		heads: [topic('Register Allocation', { links: ALLOCATE })],
		topics: [
			topic('Memory Hierarchy', {
				stars: 1,
				links: CACHES,
				sub: ['registers', 'L1/L2/L3… caches', 'RAM', 'SSD']
			}),
			topic('Register allocation problem', { stars: 1, links: ALLOCATE }),
			topic('t1 and t2 live at same time ⇒ cannot share register', { links: ALLOCATE }),
			topic('Liveness computation example', {
				stars: 1,
				links: [
					dataflowOn('register-allocation', 'Live variables at each point'),
					notation('liveness')
				]
			}),
			topic('RIG', { stars: 1, links: ALLOCATE }),
			topic('k-coloring for graph', { stars: 1, links: ALLOCATE }),
			topic('Problem is NP-hard so use heuristics', { links: ALLOCATE }),
			topic('Algorithm with reduction heuristic', {
				stars: 1,
				links: ALLOCATE,
				sub: ['Remove node with degree less than k', 'Use stack']
			}),
			topic('Can fail (as in class example)', {
				links: SPILL,
				sub: [
					'Pick spill candidate and hope we’ll be okay (optimistic coloring)',
					'Didn’t work so truly had to spill (requires load/store insertion)'
				]
			}),
			topic('Cache Optimizations', {
				links: CACHES,
				sub: [
					'Not as good as register management',
					'But still can do optimizations like loop interchange'
				]
			})
		]
	}
];

// ---------------------------------------------------------------------------
// Views of the list
// ---------------------------------------------------------------------------

/** Every line of the list, top to bottom, with its depth (0 for a group's top-level lines). */
export const allTopics = (list: readonly Section[] = sections) => allTopicsOf(list);

/** The groups of the list, as lines of the checklist. */
export const groups: readonly Group<TopicLink>[] = groupsOf(sections);

/** Every line of the list, top to bottom. */
export const lines: readonly Line<TopicLink>[] = groups.flatMap((g) => g.lines);

/** The chips of a topic's links, in order, without the tools that are not registered. */
export function chipsFor(links: readonly TopicLink[]): Chip[] {
	return links.map(chipFor).filter((c): c is Chip => c !== null);
}

/** The chip of a link, or null when its tool is not part of the site. */
export function chipFor(link: TopicLink): Chip | null {
	if (link.kind === 'notation' && link.section in BACKEND_NOTATION) {
		const section = link.section as BackendNotation;
		return {
			kind: 'notation',
			name: BACKEND_NOTATION[section],
			href: `${resolve('/notation')}#${section}`
		};
	}
	return midtermChip(link as MidtermLink);
}
