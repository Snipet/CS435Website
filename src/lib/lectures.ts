/**
 * Lecture decks the site's presets cite. Citations use the deck title plus a
 * slide number, e.g. "Lexical Analysis III · slide 8".
 */
export type DeckId =
	| '00'
	| '01'
	| '02'
	| '03'
	| '04'
	| '05'
	| '06'
	| '07'
	| '08'
	| '09'
	| '10'
	| '11'
	| '12'
	| '13'
	| '14'
	| '15'
	| '16'
	| '17'
	| '18'
	| '19'
	| '20'
	| '21'
	| '22';

export interface Deck {
	id: DeckId;
	title: string;
	/** Short topic line shown under the title. */
	topic: string;
}

export const decks: Record<DeckId, Deck> = {
	'00': { id: '00', title: 'Intro', topic: 'Compilers, interpreters, and language processors' },
	'01': { id: '01', title: 'Intro (cont’d)', topic: 'Compiler architecture' },
	'02': { id: '02', title: 'Intro (cont’d)', topic: 'Preprocessors, bootstrapping, history' },
	'03': { id: '03', title: 'Intro (cont’d)', topic: 'Compiler structure with examples' },
	'04': { id: '04', title: 'Lexical Analysis', topic: 'Tokens, lexemes, regular expressions' },
	'05': { id: '05', title: 'Lexical Analysis II', topic: 'Using regular expressions' },
	'06': { id: '06', title: 'Lexical Analysis III', topic: 'Finite automata' },
	'07': { id: '07', title: 'Lexical Analysis III (cont’d)', topic: 'Scanning with flex' },
	'08': { id: '08', title: 'Lexical Analysis IV', topic: 'Regular expressions to finite automata' },
	'09': { id: '09', title: 'Introduction to Parsing', topic: 'Context-free grammars' },
	'10': {
		id: '10',
		title: 'Ambiguity, Precedence, Associativity & Top-Down Parsing',
		topic: 'Ambiguity and how to resolve it'
	},
	'11': { id: '11', title: 'Top-Down Parsing', topic: 'Recursive descent' },
	'12': { id: '12', title: 'Table-based Predictive Parsing', topic: 'LL(1) parsing tables' },
	'13': { id: '13', title: 'Bottom-Up Parsing', topic: 'Handles and reductions' },
	'14': {
		id: '14',
		title: 'Bottom-up Parsing II',
		topic: 'Shift-reduce parsing and LR tables'
	},
	'15': { id: '15', title: 'Bottom-up Parsing III', topic: 'LR(1) items, conflicts, precedence' },
	'16': { id: '16', title: 'Parsing with Bison', topic: 'Grammar files and semantic values' },
	'17': {
		id: '17',
		title: 'Semantic Analysis and Symbol Tables',
		topic: 'Scopes, symbol tables, type checking'
	},
	'18': {
		id: '18',
		title: 'Run-time Environments',
		topic: 'Activation records, memory layout, stack machines'
	},
	'19': { id: '19', title: 'Code Generation', topic: 'Intermediate code and its translation' },
	'20': { id: '20', title: 'Local Optimizations', topic: 'Basic blocks and local optimizations' },
	'21': {
		id: '21',
		title: 'Global Optimizations',
		topic: 'Constant propagation and liveness analysis'
	},
	'22': { id: '22', title: 'Register Allocation', topic: 'Interference graphs and graph coloring' }
};

export interface Citation {
	deck: DeckId;
	/** A single slide (8) or an inclusive range ([17, 19]). */
	slide?: number | readonly [number, number];
}

/**
 * A citation's two parts: the deck ("Lexical Analysis III", or "Intro (cont’d):
 * Compiler architecture" for the Intro decks, whose titles repeat) and the
 * slides ("slide 8", "slides 17–19"; null when none are given).
 */
export function citationParts(c: Citation): { deck: string; slides: string | null } {
	const d = decks[c.deck];
	// "Intro" and "Intro (cont’d)", not "Introduction to Parsing".
	const intro = d.title === 'Intro' || d.title.startsWith('Intro (');
	const deck = intro ? `${d.title}: ${d.topic}` : d.title;
	if (c.slide === undefined) return { deck, slides: null };
	if (typeof c.slide === 'number') return { deck, slides: `slide ${c.slide}` };
	return { deck, slides: `slides ${c.slide[0]}–${c.slide[1]}` };
}

/** "Lexical Analysis III · slide 8", "Intro (cont’d): Compiler architecture · slides 17–19". */
export function formatCitation(c: Citation): string {
	const { deck, slides } = citationParts(c);
	return slides ? `${deck} · ${slides}` : deck;
}
