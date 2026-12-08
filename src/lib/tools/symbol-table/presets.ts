/**
 * Presets from Semantic Analysis and Symbol Tables: the programs of its
 * slides (deck.ts), a program for the type rules of slides 38–41, and a
 * larger program. Each poses the slides' questions, with answers.
 */
import type { SlideQuestion } from '$lib/components/ui/slide-question';
import type { Preset } from '$lib/components/ui/types';
import * as deck from '$lib/theory/scope/deck';
import { DEFAULT_STATE, SLIDE_26_STEP, type SymbolTableState } from './state';

export type SymbolTablePresetValue = Pick<SymbolTableState, 'source'> &
	Partial<Omit<SymbolTableState, 'source'>>;

export interface SymbolTablePreset extends Preset<SymbolTablePresetValue> {
	questions?: readonly SlideQuestion[];
}

/** The type rules of slides 38–41 at work (on no slide). */
export const TYPE_CHECKING = `int total (int a, int b) {
  return a + b;
}

void show (String label, double value) {
  print (label, value);
}

int main () {
  int n = 3;
  double d = n + 1.5;
  int m = d;
  bool big = n > 2;
  String s = "sum";
  show (s, total (n, m));
  show (n, d);
  total (n);
  big ();
  n = s + 1;
  if (n) { ... }
  return d;
}
`;

/** Globals, shadowing, nested blocks, loops and recursion, without errors under C-. */
export const LARGER = `int scale = 10;
int count = 0;

int scaled (int v) {
  count = count + 1;
  return v * scale;
}

int max (int a, int b) {
  if (a > b) return a;
  return b;
}

int fact (int n) {
  if (n <= 1) return 1;
  return n * fact (n - 1);
}

void report (String label, int value) {
  print (label, value);
}

int main () {
  int scale = 2;
  int best = 0, i = 1;
  while (i <= 4) {
    int v = scaled (i) % 7;
    best = max (best, v);
    i = i + 1;
  }
  report ("best", best);
  {
    double scale = 0.5;
    report ("scaled", scaled (8));
  }
  report ("calls", count);
  report ("5!", fact (5));
  return 0;
}
`;

const SLIDES = 'Semantic Analysis and Symbol Tables';
const MORE = 'Other programs';

/** Steps the presets open on (checked by the presets' spec). */
export const PRESET_STEPS = {
	/** Slide 33: after the declarations inside the while loop. */
	slide33: 7,
	/** Slide 14: the k of the while body declared. */
	slide14: 7,
	/** Slide 10: the inner block entered, where `int Test = 2` is commented out. */
	slide10: 7,
	/** Slide 19: the use of x before its declaration. */
	slide19: 9
} as const;

export const presets: readonly SymbolTablePreset[] = [
	{
		id: 'list-of-tables',
		label: 'Method 1: a list of hash tables',
		group: SLIDES,
		description:
			'The example of slides 26–29, shown after the declarations inside the while loop. Each scope has its own hash table: the list runs from the back (the current scope) to the front (the global scope), and f is in the outermost table, so the use of f in g finds it there. Phase 2 then finds that f () passes no arguments to f’s two formals.',
		cite: { deck: '17', slide: [25, 30] },
		value: { source: deck.LIST_OF_TABLES, view: 'symbols', step: SLIDE_26_STEP },
		questions: [
			{
				prompt: 'Appropriate data type to implement in C++?',
				answer:
					'A std::vector (or std::list) of hash tables, such as std::unordered_map from a name to its entry: one hash table for each currently visible scope (slide 25).',
				cite: { deck: '17', slide: [25, 26] }
			},
			{
				prompt: 'What about a stack?',
				answer:
					'Scope entry and exit work at the back, like push and pop. But a use looks up the name in the last table and then in each prior table, and std::stack gives access to its top only; a vector or a list can also be scanned from the back to the front.',
				cite: { deck: '17', slide: 25 }
			},
			{
				prompt: 'Look up a name in the current scope only. Why?',
				answer:
					'For a declaration: if the name is already in the current scope, it is multiply declared (slide 21, question 1). Method 1 looks in the last table only (slide 27).',
				cite: { deck: '17', slide: [21, 23] }
			},
			{
				prompt: 'Look up a name in the current and enclosing scopes. Why?',
				answer:
					'For a use: it corresponds to the declaration in the most closely enclosing scope, if any (slide 21, question 2). Method 1 looks in the last table, then in each prior table (slide 28).',
				cite: { deck: '17', slide: [21, 23] }
			}
		]
	},
	{
		id: 'table-of-lists',
		label: 'Method 2: a hash table of lists',
		group: SLIDES,
		description:
			'The example of slides 33–37 (g is declared inside f), after the declarations inside the while loop. One hash table maps each name to a list, the most closely enclosing declaration first: x maps to int, 2 and then double, 1. Scope entry only increments the level number; scope exit scans every list.',
		cite: { deck: '17', slide: [31, 37] },
		value: {
			source: deck.TABLE_OF_LISTS,
			view: 'symbols',
			step: PRESET_STEPS.slide33
		},
		questions: [
			{
				prompt: 'To process a declaration of “x”?',
				answer:
					'Look up x. If found, take the level number of the first list item: if it equals the current level, issue a “multiply declared variable” error; otherwise add a new item, with the type and the current level, to the front of the list.',
				cite: { deck: '17', slide: 35 }
			},
			{
				prompt: 'On scope exit?',
				answer:
					'Scan all lists in the table, looking at the first item of each: if its level number is the current level number, remove it from its list. Then decrement the current level number. The time is proportional to the number of names in the table (slide 37).',
				cite: { deck: '17', slide: [36, 37] }
			}
		]
	},
	{
		id: 'scope-levels',
		label: 'Scope levels: void f (int k)',
		group: SLIDES,
		description:
			'The scope-level example of slide 14, at the declaration of k in the while body. The parameter k and the body’s int k = 2 share f’s scope (level 1), as in C- (slides 13 and 20): the second k is multiply declared. Switch the rules to Java to see the while body’s k refused too.',
		cite: { deck: '17', slide: [12, 14] },
		value: { source: deck.SCOPE_LEVELS, view: 'symbols', step: PRESET_STEPS.slide14 },
		questions: [
			{
				prompt: 'And possibly additional scopes in the function, like ?',
				answer:
					'Blocks: a loop body, the branches of an if, a nested { }. Here the body of the while loop is a scope at level 2.',
				cite: { deck: '17', slide: 13 }
			},
			{
				prompt: 'How many scopes?',
				answer:
					'With the parameters and the body in one scope, as for C-: f’s scope (level 1) and the while body (level 2), inside the global scope (level 0) that holds f. With a separate scope for the parameters, f has three scopes.',
				cite: { deck: '17', slide: [13, 14] }
			},
			{
				prompt: 'Which are legal declarations in C++ and Java?',
				answer:
					'The parameter k is legal in both. int k = 2 is illegal in both: it declares k again in the scope of the parameter. int k = 1 in the while body is legal in C++ (it hides the parameter: the most closely nested rule) and illegal in Java, where inner scopes cannot define variables defined in outer scopes (slide 12).',
				cite: { deck: '17', slide: [12, 14] }
			}
		]
	},
	{
		id: 'semantic-errors',
		label: 'Semantic errors',
		group: SLIDES,
		description:
			'The program of slide 4. Phase 1 finds the names declared twice and the names not declared; phase 2 finds the type errors. printf is a library function here, as if <stdio.h> were included.',
		cite: { deck: '17', slide: 4 },
		value: { source: deck.SEMANTIC_ERRORS, view: 'types' },
		questions: [
			{
				prompt: 'What are the semantic errors (at least 8)?',
				answer:
					'k is declared twice in one scope (float k); foo is called with 3 arguments for 2 parameters; 10 is passed for the char* s; f[6] is out of the bounds of int f[3]; break is not inside a loop; i->val uses -> on an int, which is not a pointer to a record; foo, a function, is assigned as a value; q is not declared; there is no label town for goto; and bar, which returns int, never returns a value (an error in Java, a warning in C and C++).',
				cite: { deck: '17', slide: 4 }
			}
		]
	},
	{
		id: 'kinds-of-names',
		label: 'Kinds of names: class Test',
		group: SLIDES,
		description:
			'The Java example of slide 10: the class Test, the field Test, the method Test and the local variable Test. Under Java’s rules different kinds of names may share a name in one scope. Under the rules of C- (slide 20) the field and the method clash.',
		cite: { deck: '17', slide: [9, 10] },
		value: {
			source: deck.SCOPING_EXAMPLE,
			rules: 'java',
			view: 'symbols',
			step: PRESET_STEPS.slide10
		},
		questions: [
			{
				prompt: 'Kind of name, like ?',
				answer:
					'A variable, a function or class-member function, a class (structure, union) name, a member of a class, an enumerated type, a typedef name, a label, a macro or a macro parameter (slide 9).',
				cite: { deck: '17', slide: [8, 9] }
			},
			{
				prompt: 'In most languages, the same name can be declared multiple times if ?',
				answer:
					'Its declarations occur in different scopes, and/or its declarations involve different kinds of names.',
				cite: { deck: '17', slide: 9 }
			}
		]
	},
	{
		id: 'dynamic-scoping',
		label: 'Dynamic scoping',
		group: SLIDES,
		description:
			'The example of slides 16–17, run from main. Under dynamic scoping the x in g is f1’s int x when f1 calls g, and f2’s String x when f2 calls g. Under static scoping g’s x has no declaration, and the C- rules also need f1, f2, f3 and g declared before main and f2 call them.',
		cite: { deck: '17', slide: [15, 17] },
		value: { source: deck.DYNAMIC_SCOPING, view: 'scoping' },
		questions: [
			{
				prompt: 'Dynamic scoping ?',
				answer:
					'A use of a variable that has no corresponding declaration in the same function corresponds to the declaration in the most-recently-called still active function.',
				cite: { deck: '17', slide: 15 }
			},
			{
				prompt: 'What’s the output of the following code?',
				answer:
					'10, then hello. f1 declares int x = 10 and calls g, whose x is f1’s. f2 declares String x = "hello" and calls f3, whose double x is no longer active once f3 returns; then f2 calls g, whose x is f2’s. One use, two declarations, two types (slide 17).',
				cite: { deck: '17', slide: [16, 17] }
			}
		]
	},
	{
		id: 'use-before-declared',
		label: 'Use before declared',
		group: SLIDES,
		description:
			'The class of slide 19, at the use of x. The members of a class are entered before the bodies of its methods, so f can use the field val_ and the method g declared after it. The local variable x is not declared until after its use.',
		cite: { deck: '17', slide: [18, 19] },
		value: {
			source: deck.USE_BEFORE_DECLARED,
			view: 'symbols',
			step: PRESET_STEPS.slide19
		},
		questions: [
			{
				prompt: 'Can a name be used before declaration?',
				answer:
					'In Java a method or field name can be used before its definition appears, but not a variable (slide 18). In C++ a class member can be used in a member function before its declaration; any other name is declared first. C- requires every name to be declared before use (slide 20).',
				cite: { deck: '17', slide: [18, 20] }
			},
			{
				prompt: 'For C++? For Java?',
				answer:
					'In both, val_ = 0 and g () are legal: val_ and g are members of Test. x = 1 is an error in both: x is a local variable, declared after the use.',
				cite: { deck: '17', slide: 19 }
			}
		]
	},
	{
		id: 'type-checking',
		label: 'Type checking',
		group: SLIDES,
		description:
			'The type rules of slides 38–41 at work: int + double gives a double, a double goes into an int in C++ but not in Java, calls agree with the formals in number, order and type, operators take operands of the right types, conditions are bool in Java, and return matches the return type. Switch the rules to Java to compare.',
		cite: { deck: '17', slide: [38, 41] },
		value: { source: TYPE_CHECKING, view: 'types' },
		questions: [
			{
				prompt: 'Type of LHS of assignment should be compatible with type of RHS (why not same?)',
				answer:
					'Values convert: an int can be assigned to a double, and C++ also assigns a double to an int (Java considers that an error, slide 39). Requiring the same type would refuse double d = n + 1;',
				cite: { deck: '17', slide: [5, 39] }
			}
		]
	},
	{
		id: 'larger',
		label: 'A larger program',
		group: MORE,
		description:
			'Globals, a local scale in main and a double scale in a nested block, a loop, recursion and library calls. Statically, scaled uses the global scale; under dynamic scoping it uses the scale of main, or of the block while the block runs. Under Java’s rules the block’s scale is refused.',
		value: { source: LARGER, view: 'scoping' },
		questions: [
			{
				prompt: 'Process the declarations (which node types?)',
				answer: 'VarDecl, FunDecl, ParamDecl.',
				cite: { deck: '17', slide: 6 }
			},
			{
				prompt:
					'Update the “ID” use nodes of AST to point to appropriate “decl” nodes (examples of use nodes?)',
				answer: 'VarExpr, CallExpr.',
				cite: { deck: '17', slide: 7 }
			}
		]
	}
];

export const DEFAULT_PRESET_ID = 'list-of-tables';

/** The state a preset opens: the last step of each trace, unless it says otherwise. */
export function presetState(p: Preset<SymbolTablePresetValue>): SymbolTableState {
	return {
		...DEFAULT_STATE,
		...p.value,
		step: p.value.step ?? null,
		typeStep: p.value.typeStep ?? null,
		runStep: p.value.runStep ?? null
	};
}

const sameText = (a: string, b: string) =>
	a.trim().replace(/\s+/g, ' ') === b.trim().replace(/\s+/g, ' ');

/** The preset the program is: `loaded` while the program is still its own, else the first with it. */
export function presetFor(
	state: Pick<SymbolTableState, 'source'>,
	loaded: string | null = null
): SymbolTablePreset | null {
	const fits = (p: SymbolTablePreset) => sameText(p.value.source, state.source);
	const current = presets.find((p) => p.id === loaded);
	if (current && fits(current)) return current;
	return presets.find(fits) ?? null;
}
