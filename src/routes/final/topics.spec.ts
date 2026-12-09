import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import { distinctions, linesUnder } from '$lib/components/review/checklist';
import { navLinks } from '$lib/site';
import {
	alignmentPreset,
	presets as activationPresets,
	programPreset
} from '$lib/tools/activation-records/presets';
import {
	isActivationHash,
	stateFromHash as activationState
} from '$lib/tools/activation-records/state';
import { presetFor as dataflowPresetFor } from '$lib/tools/dataflow/presets';
import { presetFor as igenPresetFor } from '$lib/tools/igen/presets';
import { isIgenHash, stateFromHash as igenState } from '$lib/tools/igen/state';
import { isDataflowHash, stateFromHash as dataflowState } from '$lib/tools/dataflow/state';
import { presetFor as localOptPresetFor } from '$lib/tools/local-opt/presets';
import { isLocalOptHash, stateFromHash as localOptState } from '$lib/tools/local-opt/state';
import { presetFor as allocationPresetFor } from '$lib/tools/register-allocation/presets';
import {
	isRegisterAllocationHash,
	stateFromHash as allocationState
} from '$lib/tools/register-allocation/state';
import { presetFor as sdtPresetFor } from '$lib/tools/sdt/presets';
import { isSdtHash, stateFromHash as sdtState } from '$lib/tools/sdt/state';
import { presetFor as symbolTablePresetFor } from '$lib/tools/symbol-table/presets';
import {
	isSymbolTableHash,
	stateFromHash as symbolTableState
} from '$lib/tools/symbol-table/state';
import { toolBySlug, tools } from '$lib/tools/registry';
import { presetFor as stackPresetFor } from '$lib/tools/stack-machine/presets';
import { isStackMachineHash, stateFromHash as stackState } from '$lib/tools/stack-machine/state';
import { decode } from '$lib/url-state';
import Home from '../+page.svelte';
import { lines as midtermLines } from '../midterm/checklist';
import { NOTATION_SECTIONS } from '../midterm/topics';
import Page from './+page.svelte';
import {
	BACKEND_NOTATION,
	REVISED,
	STAR_NOTE,
	SUMMARY,
	TITLE,
	allTopics,
	chipsFor,
	groups,
	lines,
	reusedIds,
	sections,
	type Topic,
	type TopicLink
} from './topics';

/**
 * The final review list as handed out, one line per line of the list: its
 * depth, its asterisks and its text (tidied as the module says).
 */
const LIST = `
0 ** Phases of Compilation
1 Preprocessor — macros and textual inclusion
1 Lexer
1 Parser
1 Semantic Analyzer
2 Type Checking
2 Symbol Table
1 Intermed. Codegen
1 Optimizer
1 Code Generator
1 Target Code Optimizer
1 Assembler
1 Linker
0 Analysis/Synthesis Model
0 Front/Middle/Back end
0 Role of IR
0 Passes
0 Parsing
1 Grammars
1 Formal defn of CFG (N, T, S, P)
1 * Derivations
2 leftmost
2 rightmost
2 mixed
1 Parse trees and relation to derivations
2 Derivation defines parse tree
2 One tree can have many derivations
1 * Syntax-directed Translation (SDT)
2 Grammar + Translation rules/Semantic actions
2 Semantic values
2 ** Bison
1 ** ASTs
1 Parsing Algorithms
2 Top-Down
3 RD with backtracking
3 Predictive RD
3 Table Driven LL(1)
2 Bottom-Up
3 Reduce string to start symbol
2 Parsing Algorithms
3 All produce rightmost derivation in reverse
3 LR(0)
3 ** LR(1)
4 * LR(1) Items
4 * Closure(Items)
4 * Constructing DFA and table
0 Semantic Analyzer
1 * Semantic errors
1 * Two-phase semantic analyzer
2 Phase 1: Bind uses to decls
2 Phase 2: Typecheck
2 Which are Declaration nodes?
2 Which are Use Nodes?
1 * Kinds of names (object, function, method, type, etc.)
1 * Nest level
1 * Scoping
2 Static vs Dynamic
1 * Symbol Table
2 Possible implementations
2 * implementation as vector of scope tables (unordered_set)
2 * bind uses to decls, then unneeded
1 Type Checking
2 agreement in number, order, type for actuals and formals in call
2 type propagation
2 operations valid for types
0 Runtime Environments
1 * Static vs Dynamic
1 * Memory Layout
2 Segments: code, static data, heap, stack
2 Segments of memory vs sections in ELF file (.text, .rodata, .data, .bss)
1 Call Graph
1 Activation Records
1 ** Contents of AR
2 Return value
2 actuals
2 control link
2 registers and PC
2 locals
1 Alignment
1 ** CodeGen
2 Stack machine
2 Accumulator
2 Advantages of each.
2 How I did x86 cgen using accumulator variation
0 Code Generation
1 Tree traversals
1 Recursive structure
1 Handling
2 * declarations (var and function)
2 * arrays?
2 * expressions
3 binary and unary
2 * statements
3 loops
3 if/then/else
3 return
0 Optimization
1 Source Level
1 Target Level
1 Peephole
2 Windows and replacement rules
1 * Local
2 * Basic Blocks
1 * Global
2 * CFG
2 * Dataflow analyses
3 * Program points
3 * Transfer functions
3 Control flow or confluence/merge operations
3 * Least Upper Bound computed via Join
3 * Fixed point convergence
1 Interprocedural
0 The Optimizations
1 * Constant Folding
1 * Constant Propagation
1 Common Subexpression Elimination
1 * Strength Reduction and Algebraic Simplification
1 * Dead Code Removal
0 Register Allocation
1 * Memory Hierarchy
2 registers
2 L1/L2/L3… caches
2 RAM
2 SSD
1 * Register allocation problem
1 t1 and t2 live at same time ⇒ cannot share register
1 * Liveness computation example
1 * RIG
1 * k-coloring for graph
1 Problem is NP-hard so use heuristics
1 * Algorithm with reduction heuristic
2 Remove node with degree less than k
2 Use stack
1 Can fail (as in class example)
2 Pick spill candidate and hope we’ll be okay (optimistic coloring)
2 Didn’t work so truly had to spill (requires load/store insertion)
1 Cache Optimizations
2 Not as good as register management
2 But still can do optimizations like loop interchange
`
	.trim()
	.split('\n')
	.map((l) => {
		const m = /^(\d) (?:(\*{1,2}) )?(.*)$/.exec(l)!;
		return { depth: Number(m[1]), stars: m[2]?.length ?? 0, text: m[3] };
	});

const toolLinks = (t: Topic) =>
	t.links.filter((l): l is Extract<TopicLink, { kind: 'tool' }> => l.kind === 'tool');
/** The line with this text, or (for a text two lines share) this id. */
const line = (text: string) => {
	const found = lines.find((l) => l.id === text) ?? lines.find((l) => l.topic.text === text);
	if (!found) throw new Error(`no line ${text}`);
	return found.topic;
};
/** Labels of the Activation Records presets on a program. */
const presetsWith = (source: string) =>
	activationPresets
		.filter((p) => 'source' in p.value && p.value.source === source)
		.map((p) => p.label);
/** The state a chip's URL opens its tool on. */
const stateOf = (href: string) => decode(href.slice(href.indexOf('#') + 1));

describe('the list', () => {
	it('keeps every line of the list, its nesting and its asterisks', () => {
		expect(
			allTopics().map(({ topic, depth }) => ({ depth, stars: topic.stars, text: topic.text }))
		).toEqual(LIST);
	});

	it('has nine groups, each with an anchor of its own', () => {
		expect(sections.map((s) => s.id)).toEqual([
			'phases',
			'structure',
			'parsing',
			'semantic-analyzer',
			'runtime',
			'code-generation',
			'optimization',
			'optimizations',
			'register-allocation'
		]);
	});

	it('gives every checkbox a name of its own', () => {
		const apart = distinctions(lines);
		const names = lines.map((l) => [l.topic.text, apart.get(l.id)].filter(Boolean).join(' '));
		expect(new Set(names).size).toBe(names.length);
		expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
		expect(apart.get('Parsing › Parsing Algorithms › Parsing Algorithms')).toBe(
			'under Parsing Algorithms'
		);
	});

	it('keeps the revision date and the note on the asterisks', () => {
		expect(REVISED).toBe('12/07/2026');
		expect(STAR_NOTE).toBe('Asterisks (*’s) are used to mark particularly important concepts');
	});
});

describe('links', () => {
	it('repeat the links of lines that are on the midterm list', () => {
		expect(reusedIds.size).toBeGreaterThan(20);
		const ids = new Set(midtermLines.map((l) => l.id));
		for (const id of reusedIds) expect(ids.has(id), id).toBe(true);
	});

	it('point at registered tools and at sections of the notation page', () => {
		for (const { topic } of allTopics()) {
			for (const l of toolLinks(topic)) expect(toolBySlug(l.slug), l.slug).toBeDefined();
			for (const l of topic.links) {
				if (l.kind === 'notation') {
					expect([...Object.keys(NOTATION_SECTIONS), ...Object.keys(BACKEND_NOTATION)]).toContain(
						l.section
					);
				}
			}
		}
	});

	it('give each line a chip per link, none twice', () => {
		for (const { topic } of allTopics()) {
			const chips = chipsFor(topic.links);
			expect(chips.length, topic.text).toBe(topic.links.length);
			expect(new Set(chips.map((c) => c.href)).size, topic.text).toBe(chips.length);
		}
	});

	it('cover the topics of the new decks', () => {
		const slugs = (text: string) => toolLinks(line(text)).map((l) => l.slug);
		expect(slugs('Syntax-directed Translation (SDT)')).toEqual(['sdt']);
		expect(slugs('Bison')).toContain('sdt');
		expect(slugs('Semantic Analyzer › Symbol Table')).toEqual(['symbol-table', 'symbol-table']);
		expect(slugs('Nest level')).toEqual(['symbol-table']);
		expect(slugs('loops')).toEqual(['igen', 'igen']);
		expect(slugs('Cache Optimizations')).toEqual(['register-allocation']);
		expect(slugs('Contents of AR')).toEqual(['activation-records']);
		expect(slugs('Alignment')).toEqual(['activation-records']);
		expect(slugs('CodeGen')).toEqual(['stack-machine']);
		expect(slugs('Handling')).toContain('igen');
		expect(slugs('Basic Blocks')).toEqual(['local-opt']);
		expect(slugs('Dataflow analyses')).toEqual(['dataflow', 'dataflow']);
		expect(slugs('RIG')).toEqual(['register-allocation']);
	});

	it('open the tools of the later decks on presets they recognize', () => {
		let seen = 0;
		for (const { topic } of allTopics()) {
			for (const chip of chipsFor(topic.links)) {
				if (!chip.href.includes('#')) continue;
				const state = stateOf(chip.href);
				if (chip.href.startsWith('/local-opt#')) {
					expect.assert(isLocalOptHash(state));
					expect(localOptPresetFor(localOptState(state))?.label, chip.example).toBe(chip.example);
					seen++;
				} else if (chip.href.startsWith('/dataflow#')) {
					expect.assert(isDataflowHash(state));
					expect(dataflowPresetFor(dataflowState(state))?.label, chip.example).toBe(chip.example);
					seen++;
				} else if (chip.href.startsWith('/stack-machine#')) {
					expect.assert(isStackMachineHash(state));
					expect(stackPresetFor(stackState(state)), chip.example).not.toBeNull();
					seen++;
				} else if (chip.href.startsWith('/activation-records#')) {
					expect.assert(isActivationHash(state));
					const loaded = activationState(state);
					const preset =
						loaded.tab === 'alignment' ? alignmentPreset(loaded) : programPreset(loaded);
					expect(preset, chip.example).not.toBeNull();
					expect(chip.example, chip.example).toBe(
						loaded.tab === 'alignment'
							? preset!.label
							: [preset!.label, ...presetsWith(loaded.source)].find((l) => l === chip.example)
					);
					seen++;
				} else if (chip.href.startsWith('/register-allocation#')) {
					expect.assert(isRegisterAllocationHash(state));
					expect(allocationPresetFor(allocationState(state))?.label, chip.example).toBe(
						chip.example
					);
					seen++;
				} else if (chip.href.startsWith('/symbol-table#')) {
					expect.assert(isSymbolTableHash(state));
					expect(symbolTablePresetFor(symbolTableState(state))?.label, chip.example).toBe(
						chip.example
					);
					seen++;
				} else if (chip.href.startsWith('/sdt#')) {
					expect.assert(isSdtHash(state));
					expect(sdtPresetFor(sdtState(state))?.label, chip.example).toBe(chip.example);
					seen++;
				} else if (chip.href.startsWith('/igen#')) {
					expect.assert(isIgenHash(state));
					expect(igenPresetFor(igenState(state))?.label, chip.example).toBe(chip.example);
					seen++;
				}
			}
		}
		expect(seen).toBeGreaterThan(40);
	});
});

describe('notation links', () => {
	const page = readFileSync(new URL('../notation/+page.svelte', import.meta.url), 'utf8');

	it('name sections of the notation page by their anchor and heading', () => {
		for (const [id, title] of Object.entries(BACKEND_NOTATION)) {
			expect(page, id).toContain(`{ id: '${id}', title: '${title}' }`);
			expect(page, id).toContain(`{@render sectionHead('${id}', '${title}')}`);
		}
	});

	it('use every section that is listed', () => {
		const used = new Set(
			allTopics().flatMap(({ topic }) =>
				topic.links.flatMap((l) => (l.kind === 'notation' ? [l.section] : []))
			)
		);
		for (const id of Object.keys(BACKEND_NOTATION)) expect(used, id).toContain(id);
	});
});

describe('the page', () => {
	const { body, head } = render(Page);
	const text = body.replace(/<!--[^]*?-->/g, '').replace(/\s+/g, ' ');

	it('has the title, the summary, the revision date and the legend', () => {
		expect(body).toContain(`<h1>${TITLE}</h1>`);
		expect(body).toContain(SUMMARY);
		expect(text).toMatch(/Last revised:<\/span>\s*12\/07\/2026/);
		expect(body).toContain(STAR_NOTE);
		expect(head).toContain('<title>Final Review · CS435</title>');
	});

	it('has a checkbox for every line and a section for every group', () => {
		expect(text.match(/<input type="checkbox"/g)?.length).toBe(lines.length);
		for (const g of groups) expect(body).toContain(`<section id="${g.section.id}"`);
		expect(text).toContain(`0 of ${lines.length} lines checked`);
		for (const l of lines.filter((l) => l.sub.length > 0)) {
			const n = linesUnder(l).length;
			expect(text).toContain(
				`id="under-${l.index}">0 of ${n} ${n === 1 ? 'line' : 'lines'} under it checked`
			);
		}
	});

	it('links only to this page, the notation page, the practice exam and registered tools', () => {
		const routes = new Set(['/practice-exam', ...tools.map((t) => `/${t.slug}`)]);
		const hrefs = [...body.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)].map((m) => m[1]);
		for (const href of hrefs.filter((h) => !h.startsWith('#'))) {
			const [path] = href.split('#');
			if (path === '/notation') {
				const [, hash] = href.split('#');
				expect([...Object.keys(NOTATION_SECTIONS), ...Object.keys(BACKEND_NOTATION)]).toContain(
					hash
				);
			} else expect(routes.has(path), href).toBe(true);
		}
	});
});

describe('the site', () => {
	it('lists Final after Midterm in the header', () => {
		const labels = navLinks.map((l) => l.label);
		expect(labels.indexOf('Final')).toBe(labels.indexOf('Midterm') + 1);
		expect(navLinks.find((l) => l.label === 'Final')?.href).toBe('/final');
	});

	it('has a card for the page after the midterm card, with starred lines of the list', () => {
		const home = render(Home).body.replace(/\s+/g, ' ');
		const reference = home.slice(home.indexOf('id="reference"'));
		const cards = [...reference.matchAll(/<a class="card[^"]*" href="([^"]*)"/g)].map((m) => m[1]);
		expect(cards.indexOf('/final')).toBe(cards.indexOf('/midterm') + 1);
		expect(reference).toContain(SUMMARY);
		const samples = [
			...reference.matchAll(/<span class="card-sample[^"]*"[^>]*>(★[^<]*)<\/span>/g)
		];
		const items = samples.at(-1)![1].trim().split(' · ');
		for (const item of items) {
			const [stars, ...words] = item.split(' ');
			expect(line(words.join(' ')).stars, item).toBe(stars.length);
		}
	});
});

describe('copy', () => {
	const forbidden =
		/helps? you|\blearn|study (aid|guide)|intuition|explor(e|ing)|discover|common mistake|misconception|understand/i;
	const here = fileURLToPath(new URL('.', import.meta.url));
	const sources = readdirSync(here)
		.filter((f) => !f.endsWith('.spec.ts'))
		.map((f) => here + f);

	it('has no teaching-purpose wording', () => {
		for (const { topic } of allTopics()) expect(topic.text).not.toMatch(forbidden);
		for (const file of sources) expect(readFileSync(file, 'utf8'), file).not.toMatch(forbidden);
		const { body, head } = render(Page);
		expect(body + head).not.toMatch(forbidden);
	});

	it('names neither the university nor an instructor', () => {
		for (const file of sources) {
			expect(readFileSync(file, 'utf8'), file).not.toMatch(
				/universit|professor|instructor|\bDr\.|CS ?435/i
			);
		}
	});
});
