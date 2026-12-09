# Architecture and conventions

This document is the contract every part of the site is built against. Read it
before adding a tool or touching the engine.

## 1. Principles

1. **Everything runs in the browser.** The site is prerendered static HTML plus
   client-side Svelte 5. No backend, no network calls, no analytics.
2. **Engine and UI are separate.** Algorithms live in `src/lib/theory/` as pure,
   framework-free TypeScript with unit tests. Svelte components only render
   and orchestrate.
3. **Lecture fidelity.** Notation, naming and constructions follow the CS435
   lecture decks exactly (see §3). Where the decks are silent we pick one
   documented default (§3.9) and apply it everywhere.
4. **Algorithms expose their steps.** Every construction returns the final
   result _and_ a step trace, so any tool can play it forward and backward.
5. **Plain copy.** Pages say what a tool does and what the controls do. Copy
   never describes the site's teaching purpose or how it "helps" anyone. Avoid
   phrases like "helps you understand", "build intuition", "learn by
   exploring", "self-exploration", and labels like "common mistake" or
   "misconception". Questions from the slides may be posed as-is.
6. **Accessible and responsive.** Keyboard reachable controls, visible focus,
   labels on inputs, `aria-live` for step announcements, no horizontal page
   scroll at 360 px, light and dark themes via tokens in `src/app.css`.

## 2. Layout of the code

```
src/
  app.css                     design tokens (light/dark), base element styles
  lib/
    site.ts                   site name, nav links
    lectures.ts               deck catalog + formatCitation()
    theory/                   pure TS engine (no Svelte, no DOM)
      charset.ts              CharSet (sets of code points) + partitionCharSets
      chars.ts                showChar, formatString, formatStringSet, formatLabel, formatClass
      diagnostics.ts          Diagnostic, shared by every parser
      regex/                  AST, lecture + flex parsers, printer, analysis
      automata/               automaton model and algorithms
      grammar/                context-free grammars (§4.4)
        types.ts parse.ts     CFG model; lecture-notation and EBNF parsers and printers
        analyze.ts            nullable, FIRST/FOLLOW, useless symbols, recursion, cycles, Chomsky
                              type, sentence lengths
        derive.ts earley.ts   derivations and trees; Earley recognizer, parse trees, L(G)
        ll1.ts                First and Follow step by step, the LL(1) table, the LL(1) driver
        lr.ts                 augmenting, LR(1)/LR(0) items, Closure, Transition, LR(1), LR(0)
                              and LALR(1) automata
        lr-table.ts           action/goto tables (LR(0), SLR(1), LR(1)), conflicts, precedence
        lr-parse.ts           the LR driver, shift-reduce rows, configurations
        handles.ts            the handles of a bottom-up parse
        lr-classes.ts         LL(1), LR(0), SLR(1), LALR(1), LR(1) membership (slide 26)
      cminus/                 the C- compiler (§4.5): tokens, scanner, ast, parser, semantic, ir,
                              optimize, codegen, run, interpret, compile, runtime, samples;
                              courseAst.ts (the tree in the course's AST classes) and visitor.ts
                              (IVisitor, accept, and traces of three visitors)
      bison/                  bison grammar files and syntax-directed translation (§4.6): types (the
                              spec, values, action code), reader (scanBison, readBison: declarations,
                              rules, mid-rule rewrite, bison's checks), code (the C of actions),
                              interpret (runs an action: values, printf, lookup/insert, new), scan
                              (the Calculator.l-style scanner of the input), parser (the LR(1) parser
                              with bison's precedence and defaults, bison's conflict counts),
                              translate (the parse with the value stack, step by step), tree (a node
                              value as a tree), lecture (the grammar in lecture notation for links)
      scope/                  symbol tables and the semantic analyzer (§4.7): syntax (scanner), ast,
                              parse (its own recursive-descent parser for the C-like language), types
                              (Type, printType, convert), symtab (ListOfTables = Method 1,
                              TableOfLists = Method 2), resolve (phase 1 with its trace), typecheck
                              (phase 2 with its trace), dynamic (a run from main under dynamic
                              scoping), analyze (parse + both phases), deck (the decks' programs)
      activation/             activation records (§4.8): syntax (lexer, markers, parser), check
                              (types, arity, call sites and their markers, readProgram), run (the
                              interpreter and its trace), analyze (read, run, number the markers),
                              steps (tree, stack of ARs and the sentence of each step), alignment
                              (data, word-aligned layout, byte cells), samples
      stack-machine/          stack machines (§4.9): expr (parser, printer, values), codegen (the three
                              machines' code, each line tagged with its subexpression), machine (runs,
                              traces, formatStack), invariants (slide 50 at every subexpression), index
                              (compileExpression)
      igen/                   intermediate code generation (§4.10): ast (nodes, preorder ids, paths),
                              parse (scanner, parser, diagnostics, caps), print (expressions, short
                              forms with …), igen (the generator: code, calls, temporaries, trace;
                              both modes), rules (the slides' rule cards, bindings, line texts)
      tac/                    three-address code and optimization (§4.11): types, parse (scanner,
                              parser, printer), blocks (leaders, basic blocks, CFG, flow graph), local
                              (the local passes), peephole (the MIPS rules), constprop and liveness
                              (global dataflow), regalloc (RIG, coloring, spilling), samples (the
                              decks' programs)
      cache/                  a fully associative LRU cache (cache.ts) and the loop interchange
                              example of Register Allocation, slides 51–52 (loops.ts) (§4.12)
    components/
      layout/                 header, footer, theme toggle
      ui/                     generic UI kit (buttons, panels, tabs, inputs, stepper…)
      graph/                  AutomatonView, TransitionTable, layout
      grammar/                grammar views (§5.2a): GrammarEditor, ParseTreeView + tree-layout.ts,
                              DerivationChain, TokenStream, lr-item.ts + LrItem + LrState (LR items
                              and state boxes), grammar-classes.ts + GrammarClasses (slide 26)
      cfg/                    control-flow graphs and three-address code (§5.2b): CfgView +
                              cfg-layout.ts, TacListing, tac-highlight.ts, code.ts (reading code and
                              names typed in)
      review/                 review lists (the midterm's, the final's): list.ts (topics, groups,
                              chips), checklist.ts (line ids, views, tallies), ReviewList.svelte (the
                              page of a list, with its checklist)
      exam/                   the practice exam (§5.5): types.ts (a question), format.ts (marks in
                              its text), match.ts (a typed answer against a key), rng.ts + draw.ts
                              (an exam drawn from a bank by a seed), grade.ts, attempt.ts (an exam
                              under way, as stored), validate.ts (what a bank must satisfy), and the
                              components of the page (ExamSetup, ExamRunner, ExamResults, …)
    tools/
      types.ts                ToolMeta
      registry.ts             glob-imports catalog/*.ts
      links.ts                LinkStates and toolLink (§5.1a)
      catalog/<slug>.ts       one file per tool: `export const tool: ToolMeta`
      <slug>/                 a tool's own components, presets, state, views and workers
    url-state.ts              share-link state in the URL hash (re-exports url-state.svelte.ts,
                              which holds the code because syncToHash uses runes)
    checklist.ts              checklists kept in the browser (localStorage, versioned keys)
  routes/
    +page.svelte              home: tools grouped by compiler stage
    notation/+page.svelte     notation reference; examples in grammar-, parsing- and backend-notation.ts
    midterm/+page.svelte      midterm review list; topics.ts holds the list and its links,
                              checklist.ts its checklist (the shared one on this list)
    final/+page.svelte        final review list; topics.ts holds the list, its links and its checklist
    practice-exam/+page.svelte  practice final (§5.5); topics.ts holds its topics and its copy,
                              bank/<topic>.ts the questions, bank/<topic>.spec.ts their checks
    <slug>/+page.svelte       one route per tool
    <slug>/page.spec.ts       the page rendered on the server, opened on a link (linked-page.ts)
    linked-page.ts            for those specs: loads a state into a page as a link does, and
                              reads the links the page shows (not a route)
docs/ARCHITECTURE.md          this file
```

The tools, by route, in the order of the home page (`ToolMeta.stage`, then
`order`):

- `cminus` (C- Compiler): the phases of `theory/cminus` on a program, one tab
  each (`views.ts`), compiled and run in workers; the Visitor tab
  (`visitor-view.ts`, `Visitor*.svelte`) steps a visitor over the course tree;
  `grammar-links.ts` opens the BNF in the grammar tools.
- `phases` (Compiler Phases): one statement through every phase.
- `t-diagrams` (T-Diagrams): compilers drawn as T-diagrams and composed.
- `regex` (Regular Expressions): an RE's structure, its strings, tests and
  comparisons.
- `automata` (Finite Automata): an editable DFA or NFA and its runs.
- `thompson` (Thompson's Construction): the NFA of an RE, fragment by fragment.
- `subset` (Subset Construction): the DFA of an NFA, a table row at a time.
- `minimize` (DFA Minimization): partition refinement and distinguishing
  strings.
- `lexer` (Scanner Rules): token rules and maximal munch.
- `scanner-dfa` (Scanner DFAs): a scanner's DFA run by the table-driven loop or
  as switch statements.
- `flex` (Flex Playground): a flex specification and the matches of yylex().
- `grammar` (Context-Free Grammars): the four-tuple, derivations, membership and
  L(G) of a grammar; `parsing-links.ts` opens the parsing tools.
- `ambiguity` (Ambiguity and Precedence): every parse tree of a string, the
  rewrite and the declarations that remove the ambiguity; `conflicts-link.ts`
  opens Conflicts & Precedence.
- `rd-backtracking` (Recursive Descent with Backtracking): the backtracking
  parser, step by step.
- `rd-predictive` (Predictive Recursive Descent): the EBNF rewrite and the
  generated predictive parser; `links.ts` gives the rewrite in BNF for the LL(1)
  table.
- `ll1` (LL(1) Parsing Table): First and Follow stepped pass by pass or filled
  in and checked (`sets.ts`), the table in grammar order or an order typed in,
  why a grammar is not LL(1), a rewrite without EBNF (`rewrite.ts`), and the
  Stack | Input | Action trace beside the top-down tree (`trace.ts`); the
  analysis and the parse run in workers (`model.ts`).
- `shift-reduce` (Shift-Reduce Parsing): the parse with the canonical LR(1)
  table (in a worker, `model.ts`) as the trace with the divider I (`view.ts`),
  the forest over the tokens, the handles of the reductions beside the rightmost
  derivation, finding a handle by hand (`handle-check.ts`), and the table's
  conflicts with bison's default.
- `lr1` (LR(1) Parser Builder): Closure and Transition stepped over their
  pseudocode (`closure-steps.ts`), the DFA built state by state
  (`construction.ts`) and drawn as item-set boxes or circles (`box-layout.ts`,
  `diagram.ts`; a window of `WINDOW` states above `DRAW_ALL`, `range.ts`), the
  action/goto table (`table-view.ts`), and the LR parsing algorithm line by line
  (`parse-steps.ts`); LR(0), SLR(1) and LALR(1) for comparison; built in a
  worker.
- `conflicts` (Conflicts & Precedence): the LR(1) table with bison's
  declarations (`precedence.ts`), each conflict with its items, the ⇒ view and
  the stack where it arises (`context.ts`) and how it is settled
  (`resolution.ts`), the parse as resolved and with other actions chosen
  (`override.ts`), bison's Parser.output (`bison-report.ts`), reading a bison
  file (`bison-import.ts`), and the grammar's classes (`classes.ts`); computed
  in a worker.

- `sdt` (Syntax-Directed Translation): a bison grammar file (`.yy`) with
  semantic actions run on an input (Parsing with Bison). The scanner of the
  input is made from the grammar file's tokens, as Calculator.l is (slide 11),
  with the number and identifier tokens chosen on the page. The canonical
  LR(1) parser settles conflicts with %left/%right/%nonassoc and %prec, and
  then with bison's defaults. Each reduction runs its action on `$1` … `$n` to
  compute `$$`. The page has four tabs. Steps (`TracePanel`) has the stack
  with the value under each symbol, the input left with yylval, the action and
  `$$`, and the current step in full (`StepDetail`: the handle's cells as
  `$1` … `$n`, the action's effects). The rule reduced and its action are
  marked in the grammar file (`highlight.ts`, `focusSpans`). Result has the
  value, the %parse-param tree or the value tree drawn with `ParseTreeView`,
  the output and the symbol table. Rules lists the rules as bison numbers
  them, the conflicts and how they are settled, and the symbols with their
  numbers and types. Scanner shows the rules as flex writes them and the
  tokens of the input. The page links to LR(1) Parser Builder and to
  Conflicts & Precedence on the grammar in lecture notation (`lectureLink`).
  Everything is computed synchronously in `$derived` (the C- grammar's LR(1)
  automaton, 372 states, takes about 30 ms).

- `symbol-table` (Symbol Tables): the two-phase semantic analyzer of Semantic
  Analysis and Symbol Tables on a small C-like program, one tab per view.
  Phase 1 step by step (enter scope, declare, use, exit scope): the program
  with the step marked (`ProgramView`), the symbol table after the step as
  Method 1, a list of hash tables drawn back (current scope) to front as on
  slide 26 (`ListOfTables`), and as Method 2, a hash table of lists as on
  slide 33 (`TableOfLists`), each with the operations of the step in the words
  of slides 27–28 and 35–36 and the running times of slides 30 and 37
  (`view.ts`, `listOps`/`hashOps`); the uses linked and the declarations made
  so far; the errors with the step that finds each. Phase 2 step by step: each
  expression typed from the leaves up and each statement checked, with the
  rule applied (slides 38–41). Static against dynamic scoping: the program run
  from main, the active functions with their declarations, the output, and
  each use of a variable bound statically (phase 1) beside the declarations it
  bound to in the run (slides 15–17). Rules: C- and C++, or Java (slides 9–12,
  18, 39). The analysis runs on the main thread (`analyze` on every edit; the
  last program without syntax errors stays shown, dimmed).
- `igen` (Intermediate Code Generation): a program of expressions, one per line
  or separated by `;`, translated into three-address code with igen(e, t)
  (Code Generation, slides 12–21), step by step, a step per line of a rule (a
  `new_temp()`, a `new_label()`, a call of igen or igen_addr, an `emit`). The
  AST (`ParseTreeView`; nodes not reached yet dimmed, the node of the call in
  focus marked), the calls (`TraceList`, each with its e and t, indented under
  its caller and followed by the lines its rule runs), the code as it grows
  (`CodeList`, the instructions of the call in focus and of the calls under it
  marked) and the rule of the call in focus as the slide writes it
  (`RuleCard`, its line marked and its names bound: e1, t, t1, L_false, S).
  Selecting a node, a trace line or an instruction focuses the call it
  belongs to. Options: Mode (Rules / Operands in place), the form of while
  (top-test, slide 19 / loop inversion, slide 20) and S (slides 16–17); a
  table counts temporaries and instructions in both modes (slide 22).
  `generatedTac(state)` (`output.ts`) gives the code as text for the "Open in"
  links to Local Optimizations, Global Dataflow Analysis and Register
  Allocation.
- `local-opt` (Local Optimizations): three-address code with the variables
  live at its end; the passes of the deck applied one at a time or until none
  changes the code (`model.ts`), each shown as the code before and after with
  the instructions it changed; the leaders, basic blocks and control-flow graph
  of the code; the peephole rules on MIPS code, step by step.
- `dataflow` (Global Dataflow Analysis): constant propagation of one variable
  and liveness on the control-flow graph, one update at a time, with the values
  at the points of the graph and on its edges (`model.ts`), the table of
  values, and the rule each update used; the constants used where a variable
  is one, and the dead assignments removed.
- `stack-machine` (Stack Machines): an expression compiled for the stack
  machine, the stack machine with an accumulator and x86-64 (Run-time
  Environments, slides 42–53), one tab each, the code run step by step as the
  Code | Acc | Stack table of slide 52 (`TraceTable`); the expression tree and
  the table point at each other: the subexpression in focus (pointed at or
  selected) marks its code as e₁, e₂ and its own instructions (`view.ts`,
  `rowParts`), and `SubexpressionPanel` lists its code as the scheme of slide 50
  does, with the machine before and after it and the invariants checked; the
  two machines compared on the expression beside the slides' points
  (`ComparisonPanel`). `ExprTree.svelte` draws the tree with
  `layoutTree`/`treeSizing`/`neighborOf` from `components/grammar` (it needs
  hover, which `ParseTreeView` has not).
- `register-allocation` (Register Allocation): k registers for the temporaries
  of three-address code by graph coloring (`theory/tac/regalloc`): the live
  sets on the control-flow graph and per statement, the RIG drawn as slide 15
  draws it (`RigView.svelte`, `layoutRig` in `view.ts`) with each temporary's
  neighbors and the fewest colors, the coloring heuristic step by step with its
  stack (`coloringFrames`), where the next node to remove and the spill
  candidate can be picked (`choiceAt`, `chooseAt`, written into the state's
  `order` and `spill`), the rounds of `allocate` (spill code with the loads and
  stores marked, then liveness, RIG and coloring again), the code with
  registers, and a Memory and caches view (slide 3's hierarchy, slides 51–52
  through `theory/cache`); `model.ts` reads the inputs within the tool's
  limits, `links.ts` opens Global Dataflow Analysis and Local Optimizations on
  the code.
- `activation-records` (Activation Records): a program in the Cool-like
  notation of Run-time Environments (slides 14, 15, 25) run step by step, a
  step per call or return; four tabs. **Activations**: the activation tree as
  it grows (slides 17–20, `ParseTreeView`, the running activation marked, the
  one just returned marked as matched, finished ones dimmed; labels `f` as the
  slides write them or `f(3)` with the Arguments toggle) beside the stack of
  ARs (`StackView`: Main on top, each AR under its caller's, the fields of
  slide 25 in cells, control links as arrows into the caller's AR, the AR just
  popped drawn apart with its result in it, as on slide 29). **Lifetimes**: a
  bar per activation from its call to its return (slides 11–13,
  `LifetimeChart`). **Memory layout**: the pictures of slides 6, 21, 33 and 38
  with the live ARs in the stack and the growth arrows, what each part holds,
  and the ELF sections of slide 35 (`MemoryView`). **Alignment**: data, one
  per line, placed at word boundaries on 4- or 8-byte words, as a byte grid
  and a table of offsets and padding (slides 39–41, `AlignmentView`). The call
  site of the step shown is marked in the editor and in the list of return
  addresses (`CallSites`).
- `tiny-vm` (TINY Machine): TM programs, their registers and memory, step by
  step; `machine.ts` is the machine the C- compiler runs.

A tool owns `src/routes/<slug>/`, `src/lib/tools/catalog/<slug>.ts`, and (if
needed) `src/lib/tools/<slug>/` for tool-specific components, presets and
logic. Tools never edit each other's folders. Anything two tools need goes into
`theory/` or `components/`.

`notation/`, `midterm/`, `final/` and `practice-exam/` are reference pages,
not tools: no catalog entry, no `ToolPage`, no `syncToHash` state (their URL
hash is an in-page anchor; the practice exam has none). The
notation page ends each section of "LL(1) and bottom-up parsing" with a link
that opens the section's example in the tool that runs it (`sectionTools` in
`notation/parsing-notation.ts`, built with `toolLink` from `LinkStates` shapes
only), with a token string of the grammar's language, so that each tool
opens on a parse that succeeds; its spec checks each state against the tool's
validator and parses the string. The
midterm page links each topic of the review list to the tools and notation
sections that cover it. To open a tool on one of that tool's own presets or
views, `src/routes/midterm/topics.ts` imports from tool folders, read-only, and
only data: a tool's `presets.ts`, the phase table's `groupings.ts`, and the
types of a tool's `state.ts`. It imports no tool's components or engine code,
and a tool never imports from the page. Its spec checks every linked state
against the tool's own hash validator and loader, every tool slug against the
registry and `LinkStates`, and every notation anchor against the notation page.

The final page does the same for the final review list
(`src/routes/final/topics.ts`). A topic both lists have links where the
midterm page links it: `same(id)` takes the links of the midterm line with
that id (its spec checks that each such line is on the midterm list). Its
other links open the tools of the later decks on their presets, read from
those tools' `presets.ts`, and the sections of the notation page's last group
(`BACKEND_NOTATION`). The notation page ends each section of that group with
a link that opens its example in the tool that runs it (`backendLinks` in
`notation/backend-notation.ts`, built with `toolLink` and checked against
each tool's validator).

Both review pages draw their list with `ReviewList`
(`$lib/components/review/`), which takes the groups, the lines, the facts of
the list ("Exam", "Last revised"), the name its checks are stored under and a
function that turns a line's links into chips.

Every line of a review list has a checkbox. A line's id is its text and the
texts of the lines above it (`components/review/checklist.ts`), so an edit of the list
keeps the checks of the lines it leaves alone. The checks and the view options
are kept in `localStorage` through `$lib/checklist.ts`, which guards every
access (a blocked or full storage leaves the checks in memory, and the page
says so). The page reads them once it is mounted: the prerendered page shows
nothing checked. A `storage` event brings in checks made in another tab.

## 3. Notation canon

### 3.1 Sets, strings, languages

| Concept           | Render                                                                                                   | Source                          |
| ----------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Alphabet          | `Σ = { 0, 1 }` (spaces inside braces)                                                                    | Lexical Analysis, slide 19      |
| Empty string      | `ε` in REs and on edges; `""` inside sets                                                                | Lexical Analysis, slides 23, 26 |
| Empty language    | `ɸ` (U+0278), `L(ɸ) = { }`                                                                               | Lexical Analysis, slide 23      |
| Language of R / M | `L(R)`, `L(M)`                                                                                           |                                 |
| Strings           | double quotes: `"if"`, `"1110"`                                                                          |                                 |
| RE literals       | single quotes: `'if'`, `'\t'`, `' '`                                                                     |                                 |
| Token pairs       | `(Identifier, "f")` (Lexical Analysis II) or `<ID,'A'>` (Intro, compiler architecture); tools offer both |                                 |

Use `formatString`, `formatStringSet`, `showChar` from `theory/chars.ts`. Never
hand-roll quoting.

### 3.2 Lecture RE notation (default dialect)

- Literals: `'c'`, multi-character `'if'` (= `'i' 'f'`, treated as one unit, so
  `'ab'*` = `('a' 'b')*`). Escapes inside quotes: `\t \n \r \\ \' \"`. Curly
  quotes `‘ ’` are accepted as `'`. Double-quoted `"if"` is accepted as a
  literal with an info diagnostic.
- Bare single symbols: any character that is not an operator, quote, or
  whitespace, e.g. `(0 | 1)*00`. Digits and punctuation are symbols.
- Names: a run of letters/digits/underscores starting with a letter is a
  reference when it names a regular definition; otherwise it is read as a
  sequence of one-character symbols and an info diagnostic says so (e.g.
  `abb` → `a b b`).
- `ε` / `ϵ` / `\e` = epsilon; `ɸ` / `φ` / `ϕ` / `∅` / `\p` = empty language;
  `Σ` / `\S` = any single symbol of the alphabet.
- Operators, tightest first: postfix `*`, `+` (also `⁺`), `?`, `^n` (also
  superscript digits such as `³`); then concatenation (juxtaposition; spaces are
  cosmetic); then `|`. Parentheses group.
- Ranges: `'A' | … | 'Z'` (with `…` or `...`) between single-character literals
  is a range. `[a-z]`-style classes are also accepted.
- Regular definitions: one per line, `name = RE`. Lines starting with `//` are
  comments. Definitions may appear in any order; cycles are errors.
- Extensions so every AST prints and reads back: `A^{n,m}` / `A^{n,}` (bounded
  repetition), `\u{H…}` escapes, `A^*` / `A^+` as spellings of `A*` / `A+`.

### 3.3 Flex dialect (Scanning with Flex)

Full flex pattern syntax: `x`, `\.`, `"string"`, `.` (any char but `\n`), `^`,
`$`, `[xyz]`, `[^xyz]`, `[a-z]`, `r*`, `r+`, `r?`, `r{n}`, `r{n,}`, `r{n,m}`,
`r1r2`, `r1|r2`, `(r)`, `r1/r2` (trailing context), `{NAME}`. Definitions are
`NAME pattern` lines in the definitions section. The slide prints trailing
context as `r1 \ r2`; the site uses real flex syntax `r1/r2` and the notation
page notes the difference. As in flex, `^` / `$` anywhere but the very start /
end are ordinary characters, `""` is ε, only ASCII whitespace ends a pattern,
and classes accept `[:alpha:]`-style names (lowercase) and their complements
`[:^alpha:]`. `\u{H…}` is accepted as an escape (flex itself has none) so every
code point can be printed; a pattern that uses it gets an info note, and
`flexCaveats` lists what a flex printout writes that flex would read
differently.

### 3.4 Automata formalism

- DFA `M = (Σ, S, s0, F, T)`, `T: S × Σ → S` (total). NFA uses `Q` and
  `Δ : Q × (Σ ∪ { ε }) → P(Q)`.
- A transition is written `s1 →a s2` (symbol as superscript).
- "Accepting" and "final" are synonyms; outcomes are "accept" / "reject".
- A missing transition in a drawn DFA means the machine moves to a _trap_
  state or _crashes_ (Lexical Analysis III, slide 6).

### 3.5 Diagram conventions

- State = circle (ellipse for long names); accepting = double outline; start =
  arrow in from nowhere; trap = dashed outline. The trap state's outline and
  the edges into it are drawn in `--dead` (fainter than `--edge`), its name
  and their labels in `--dead-text`.
- Edges curve; parallel symbols merge into one label joined by commas (`0,1`).
- Self-loops above the state. ε-edges use the `--epsilon` color and label `ε`.
- Machines read left to right.
- Active states (simulation) are filled with `--active-soft` and stroked
  `--active`; the transition just taken is drawn in `--active`, its label in
  `--active-text`.

### 3.6 State naming

| Context       | Names                                                                                                                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Thompson NFA  | Letters `A, B, C, …` by final layout column, then top to bottom (reproduces the `(1 \| 0)*1` NFA A–J). After `Z`: `AA, AB, …`.                                                                               |
| Subset DFA    | Concatenated NFA names in discovery order (`ABCDHI`, `FGABCDHI`, `EJGABCDHI`). Falls back to `{AA, B}` set notation when any NFA name has more than one character. Alternatives: sorted set, or `D0, D1, …`. |
| Empty subset  | `∅`; omitted by default (trap convention) with an option to show it.                                                                                                                                         |
| Minimized DFA | The first member's name; `State.merged` lists all members (ids in the DFA that was minimized).                                                                                                               |
| Hand-built    | Whatever the user types; new states default to the next free letter.                                                                                                                                         |
| Relop         | `0`–`8` as on Lexical Analysis IV, slide 16.                                                                                                                                                                 |

### 3.7 Tables

Rows = states, columns = input symbols (symbol classes in ascending order),
cells = next state. Start row is marked `→`; accepting rows are marked with a
double-circle glyph `◎` (never `*`, which means _retract_ on the relop slide).
NFA tables have set-valued cells and an `ε` column.

### 3.8 Citations

Presets cite the deck and slide with `formatCitation({ deck: '06', slide: 8 })`
→ "Lexical Analysis III · slide 8". Never name the instructor or university.

### 3.9 Defaults where the decks are silent

- Precedence: postfix > concatenation > `|`.
- Thompson (lecture variant only): `A*` = new s, f; `s →ε A.start`,
  `A.final →ε s`, `s →ε f` (no `A.final →ε f`). Concatenation adds
  `A.final →ε B.start` (no merging). n-ary nodes fold left-associatively.
  `A+` = `A A*` (fresh copy), `A^n` = n fresh copies, `A{n,m}` = n copies then
  (m − n) copies of `A?`, `A{n,}` = n copies then `A*`, `A?` = `A | ε`,
  `ɸ` = s, f with no edge, a class = one edge labeled with the set, `Σ` = one
  edge labeled with the alphabet, definition references expand fresh per use.
- ε-closure order: seeds first (in given order), then additions in DFS preorder
  following ε-edges in creation order.
- Subset construction: FIFO worklist; symbols in ascending order; `move` scans
  the source subset's states in name order and follows edges in creation
  order; a DFA state accepts iff it contains an accepting NFA state; for
  scanner automata the reported token is the lowest rule index among them.
- Minimization: Moore-style partition refinement on the total DFA (explicit
  trap if needed). The initial partition separates non-accepting states from
  accepting states, and accepting states by token. Each split records a
  distinguishing string.
- Scanning: maximal munch (longest prefix, length ≥ 1), ties to the earliest
  rule. The optional Error rule matches exactly one character and is listed
  last. Skipped rules (e.g. Whitespace) are matched and then dropped.
  Lexical Analysis II, slide 7 scans `"f+3  +g"` (two spaces) but lists
  `(Whitespace, " ")`; presets and examples use the slide's input and the
  maximal-munch lexeme `"  "`.
- flex: longest match, ties to the earliest rule, unmatched characters are
  ECHOed.

### 3.10 Grammars and parsing

- Productions use `→` (input also accepts `->`): `E → T | T + E`. Alternatives
  are separated by `|`, on one line or on continuation lines that start with
  `|`. `ε` (also `epsilon`) is the empty right-hand side.
- **Derivation steps use the same arrow `→`** (Introduction to Parsing, slides
  12, 19–20), with `→*` for zero or more steps and `→+` for one or more. The
  decks never use `⇒` or lm/rm subscripts; say "leftmost derivation" in words.
  (`⇒` appears in the bottom-up decks only for one move of a shift-reduce
  parser and for a DFA transition between partial states, below.)
- A symbol is a non-terminal exactly when it appears on a left-hand side.
  By convention non-terminals are capitalized (`E`, `EXPR`, `NounPhrase`) and
  terminals are lower-case names or punctuation (`int`, `id`, `+`, `(`), but
  `OTHER` in the dangling-else grammar is a terminal. The start symbol is the
  left-hand side of the first production.
- Symbols are separated by spaces; each punctuation character is its own
  symbol (`E+E` reads as `E + E`). The hyphen is the one exception: between
  two name characters it belongs to the name (`if-stmt`, `var-declaration`),
  so a subtraction is written with spaces (`E - T`), and the parsers warn
  about an `E-T` whose parts are symbols of the grammar. Multi-character or
  multi-word terminals are quoted, in grammars and in token strings:
  `"the cat"`, `'=='`, `a "==" b`. New non-terminals made by a rewrite are
  primed: `S’` (input accepts `S'`).
- CFG four-tuple `(N, T, S, P)`; `L(G) = { a1a2 … an | S →* a1a2 … an and ai ∈ T }`;
  the successive strings of a derivation are _sentential forms_. Sets of
  symbols are written like every set (§3.1): `N = { E }`,
  `T = { int, +, *, (, ) }`; print them, and FIRST and FOLLOW sets
  (`{ +, ε }`, `{ ), $ }`), with `printSet`.
- `$` and `ε` are reserved for the end of the input and the empty string. A
  grammar that uses one of them as a symbol (`S’ → S $`, a quoted `"ε"`)
  still parses, with a warning: in FIRST and FOLLOW sets the symbol and the
  marker are the same string (`reservedSymbols` lists such symbols).
- EBNF (Top-Down Parsing, slides 24, 36–39): `{ α }` is zero or more α and
  `[ α ]` is optional α, with spaces inside the brackets: `E → T { + T }`,
  `E → T [ + E ]`.
- Token strings are space-separated: `int * int`. Predictive parsers end the
  input with `$`.
- Parse trees: root at the top, children left to right joined by plain
  straight lines, no boxes around labels, operator terminals drawn as children,
  leaves one level below their own parent (not on a common baseline). When two
  trees for one string are shown side by side they get two different colors;
  a rejected tree is crossed out with a large X in `--reject`. Bottom-up trees
  are drawn with the baseline layout instead (below).
- Recursive descent (Top-Down Parsing): instances of non-terminals in a tree
  may be numbered from 0 at the root (`E0 → T1 + E2`); functions for the i-th
  production are numbered from 1 (`E1`, `E2`, `T1` …). Status messages are
  exactly "Mismatch: int is not (", "Backtrack …", "Match! Advance input." and
  "End of input, accept". Code is C with a space before call parentheses
  (`match (PLUS)`), as on the slides.
- Disambiguating declarations use bison syntax, one per line, lowest
  precedence first: `%left +` then `%left *`.
- Chomsky hierarchy (Introduction to Parsing, slide 23): type 0 unrestricted /
  Turing machine; type 1 context sensitive / linear bounded automaton (ND);
  type 2 context free `V → α` / push-down automaton (ND); type 3 regular
  `V → w | wU` / NFA or DFA.

#### LL(1) and bottom-up parsing

The notation of Table-based Predictive Parsing and Bottom-Up Parsing I–III.
The notation page ("LL(1) and bottom-up parsing") shows each item below.

- **First and Follow** (Table-based Predictive Parsing, slides 18–23) are
  written `First(X)` and `Follow(X)` on pages and in tools, as the deck
  writes them (not FIRST, FOLLOW):
  `First(X) = { b | X →* bα } ∪ { ε | X →* ε }`,
  `Follow(X) = { b | S →* β X b ω }`, and `$` is in `Follow(S)`. A string
  argument is spaced as on slide 25: `First( *T ) = { * }`. Sets are printed
  with `printSet` in the site's order (§4.4: terminals in grammar order, then
  `$`, then `ε`), even where a slide lists them otherwise (slide 25 writes
  `Follow( Y ) = { $, +, ) }`).
- **LL(1) table** (slides 7–9, 24–26): LL(1) = left-to-right scan, leftmost
  derivation, 1 token of lookahead. Rows are non-terminals, columns are the
  terminals and then `$`; a cell holds only the right-hand side (`int Y`,
  `( E )`, `ε`), never `A → α`; a blank cell is an error. Cells are named
  `[E, int]`, and the algorithm looks up `T[N, a]`. A cell with two
  right-hand sides is _multiply defined_: the grammar is not LL(1). The table
  is filled by: for `A → α`, `T[A, b] = α` for each terminal `b ∈ First(α)`,
  and, if `α →* ε`, for each `b ∈ Follow(A)` (`$` included). Rows and
  columns are in grammar order (N; T, then `$`); the LL(1) Parsing Table also
  takes an order typed as symbols, the slides' being `T E X Y` and
  `int * + ( ) $`. Its rewrite for LL(1) without EBNF (slides 5–6) names a new
  non-terminal after the one it comes from, `E’`, `E’’`, …; the slides' `X`
  and `Y` are names given to them.
- **LL(1) traces** (slides 10–12): three columns headed Stack, Input, Action.
  The stack is written with its top on the left and `$` at the bottom
  (`int Y X $`); the input is the rest of the tokens ending with `$`. The
  action on a row is what is done to that row: the right-hand side pushed
  (`T X`), `terminal` for a match, `ε` for an ε-production, and `ACCEPT` on
  the last row (`$ | $`). In pseudocode the stack is `< S $ >`. Beside a
  trace the tree grows top-down, the non-terminals not yet expanded as leaves,
  with the matched prefix, the non-terminal on top of the stack and the next
  token marked (slides 14–17).
- **Handles** (Bottom-Up Parsing, slides 2–11): LR = tokens read left to
  right, a rightmost derivation built in reverse. The handle β satisfies
  `A → β` and `S →* α A γ → α β γ = sent`, and is drawn in red (`--reject`).
  A reduction sequence is listed from the input (top) down to the start
  symbol, with an upward arrow beside it: read upward it is a rightmost
  derivation. Sentential forms of bottom-up parses and their reductions are
  spaced as in these decks, with parentheses next to what they enclose:
  `E + (int) + (int)`, `red. E → E + (E)` (`joinSymbols(…, 'hug')`). Token
  input fields stay space-separated.
- **Bottom-up parse trees** use the _baseline layout_ (Bottom-Up Parsing,
  slides 5–10; Bottom-up Parsing II, slides 4–14): every leaf (terminal, ε
  leaf) sits on one bottom row in input order, evenly spaced; every interior
  node is centered over its first and last child, at least one row above its
  highest child, so the tree grows upward; a node is raised further when a
  line to one of its children would pass through or under another child's
  subtree (lines never cross and never pass through a label). A partial
  bottom-up parse is a forest over the same baseline (a subtree per stack
  symbol, then the tokens still to come as bare leaves), with an up-arrow
  `↑` under the leaves at the divider. Top-down trees keep the layout above.
- **Shift-reduce parsing** (Bottom-up Parsing II, slides 2–15): the divider
  is the decks' red bar `I`, drawn as a sans-serif `I` in `--reject`: left of
  it the stack (terminals and non-terminals), right of it the unexamined
  input; initially `I x1 x2 … xn`. The two actions: _shift_ ("Move I one
  place to the right", `E + ( I int ) ⇒ E + ( int I )`) and _reduce_ ("Apply
  an inverse production at the handle", the handle underlined), where `⇒` is
  one move of the parser. A trace has one configuration per row and the
  action to its right, written `shift`, `shift 3 times` (consecutive shifts
  in one row), `red. E → int`, `red. E → E + (E)` and `accept`. `$` follows
  the input without a space (`+ (int)$`), and after the divider when the input
  is used up (`E I $`). The symbols the row's action works on (the handle
  before a reduce, the tokens before a shift) are purple (`--tok-3`). Marks
  that are color only are also spoken: the divider's `I` is `aria-hidden`
  beside visually hidden text "divider", and visually hidden text frames a
  handle ("handle: …, end of handle") and the tokens of a shift ("to shift:
  …, end of shift"). Shift-Reduce Parsing can write the DFA state of each
  stack symbol under it, the bottom pair's `0` first (the pairs of the LR
  stack, below).
- **LR(1) items** (Bottom-up Parsing III, slides 5–14): `[X → α•β, a]`, the
  dot a red bullet (`--reject`) wherever an item is written, pseudocode
  included (`Closure`, `Transition`). Three forms (`formatItem`): bracketed, every
  symbol spaced, for definitions, algorithms and conflicts
  (`[E → E + • ( E ), +]`, `[S → •, $]`); the same without brackets in
  running text; compact inside a state box (`E → E+(•E), $/+`), where items
  that differ only in their lookahead share one line and their lookaheads are
  joined by `/` in order of first appearance (`$/+`, `)/+`). Closure and
  Transition (slides 10, 11 and 13) write their items with the dot against
  the symbol after it: `S → •E, $`, `E → •E + ( E ), $/+`, `[Y → •γ, b]`; at
  the end of a right-hand side the dot stands apart (`E → E + ( E ) •, +`,
  slide 8), and alone in an ε-production (`S → •, $`). The LR(1) Parser
  Builder writes the items of its Closure and Transition steps and item lists
  this way (`closureItemParts` in `tools/lr1/items.ts`). The grammar is
  augmented with a new start symbol `S` and `S → E` (`S’ → S` when `S` is
  taken, slide 25); the start state is `Closure({ S → •E, $ })`. States are
  numbered from 0 as Bottom-up Parsing II, slide 17 numbers them: breadth
  first, and from each state the terminal edges in the order of its items,
  then the non-terminal edges. A state box lists its items in a rectangle with
  the number in a small box beside it; a state with `[X → α•, b]` is labeled
  `E → int on $, +` (production spaced as above, lookaheads joined by `, `)
  and the state of `[S → E•, $]` is labeled `accept on $`. Only the complete
  item of a start symbol that never occurs on a right-hand side (the
  augmented `S`) accepts, and only on `$`; a start symbol that also occurs on
  a right-hand side is reduced like any other non-terminal (`S → id on $`,
  slide 25). DFA edges carry one grammar symbol each. The DFA is drawn as
  item-set boxes (Bottom-up Parsing III, slide 14) or as numbered circles
  (Bottom-up Parsing II, slide 17), each state's labels beside it.
- **LR tables** (Bottom-up Parsing II, slides 16–21): rows are states; the
  terminal columns and `$` form the _action_ table, then a vertical rule and
  the non-terminal columns, the _goto_ table. Cells: `sN` (shift, go to state
  N), `gN` (goto N), `r` with the production as a subscript (`rE→int`,
  `rE→E+(E)`, right-hand side compact), `accept`; blank is an error. Slide 19
  prints row 6 one column to the left; its entries are `+ s8` and `) s7`. The
  LR stack holds pairs `< sym, state >` and starts as `< dummy, 0 >`; the
  pseudocode names are `action[top_state(stack), I[j]]`,
  `Goto[top_state(stack), X]`, `shift k`, `reduce X → α`, `pop |α| pairs`,
  and a cell is named `action[4, int]` or `Goto[4, E]`. The action columns
  are the terminals in the order the DFA first shifts them (its edges in the
  order they are made), then any other terminal in grammar order, then `$`:
  `int + ( ) $` for `E → E + ( E ) | int`, as on slide 19, whichever order
  its alternatives are written in (`actionColumns` in
  `tools/lr1/table-view.ts`; the engine's `LrTable.terminals` keep grammar
  order). A cell with a conflict lists every action in it, the shift first,
  then the reductions in grammar order, and names the one the table keeps.
- **Conflicts** (Bottom-up Parsing III, slides 16–25): shift/reduce is
  `[X → α•aβ, b]` and `[Y → γ•, a]` in one state; reduce/reduce is
  `[X → α•, a]` and `[Y → β•, a]`. Part of a state and part of its successor
  are joined by `⇒` with the symbol as a superscript (`⇒E`, `⇒id`), with `…`
  for items left out. Where a conflict arises is the configuration with the
  next terminal and `…` for the rest of the input, `E * E I + …`, and the two
  moves from it, `⇒ E * E + I …` (shift) and `⇒ E I + …` (reduce).
- **Precedence in bison** (slides 19–22): `%left '+'` then `%left '*'` (bison
  quotes character terminals; these are the declarations `%left +`,
  `%left *` above). A later line binds tighter; a rule's precedence is that of
  its last terminal; a shift/reduce conflict is resolved with a shift if no
  precedence is declared for either rule or terminal, if the input terminal
  has higher precedence than the rule, or if the precedences are the same and
  right associative, and with a reduce otherwise (slide 20; `%nonassoc` is
  beyond the decks). A terminal in a declaration is written as bison writes
  it: one character other than a letter in single quotes (`'+'`), a longer
  terminal that is not a name in double quotes (`"=="`), a name bare (`then`,
  `INT`); a line that starts with `//` is turned off. bison's report
  (Parser.output, slide 28) is for the LALR(1) automaton, its states numbered
  as bison numbers them and rule 0 `$accept: E $end`.
- **Grammar classes** (slide 26): Unambiguous | Ambiguous Grammars;
  `LR(k) ⊃ LR(1) ⊃ LALR(1) ⊃ SLR ⊃ LR(0)`; `LL(k) ⊂ LR(k)`, `LL(1) ⊂ LR(1)`,
  `LL(0) ⊂ LR(0)`, the LL classes crossing the LR classes in between; "Simple
  LR (SLR)", "Look-ahead LR (LALR)".

### 3.11 Syntax-directed translation and symbol tables

- **bison names** are written as bison writes them: `$end` for the end of the
  input, rule 0 `$accept: exp $end`, rules numbered from 1 in file order,
  items `exp: exp • '+' term` (bison style, `:` and `•`), character tokens
  quoted (`'+'`), and the conflict messages
  `warning: 1 shift/reduce conflict [-Wconflicts-sr]` and
  `Conflict between rule 2 and token '+' resolved as reduce (%left '+').`
  (Parsing with Bison, slides 12–14; Parser.output, Bottom-up Parsing III,
  slide 28).
- **The stack** is written bottom first. The bottom pair (state 0) is `$`, as
  in the Stack column of the other parsing tools. Each symbol has its
  semantic value under it, and the value is blank when the symbol has none (a
  token without yylval, an empty rule without an action).
- **Mid-rule actions** are named as bison names them (slide 9). The rule
  `$@N: %empty` comes just before the rule the action is in, with N counted
  over the whole file. It is `@N` when the action's value is used (the action
  sets `$$`, or a later action of the rule reads its `$k`). The rule it is in
  numbers it as one of its symbols, so `A: B { m } C { f }` has `$1` = B,
  `$2` = the mid-rule action, `$3` = C.
- **Values** are written as C writes them: `11`, `2.5`, `'a'`, `"x"`. A node
  made by `new Name (args)` is written `Name #id` in cells, and its tree is
  drawn with the deck's node names (`If` over `E1` and `If`, slide 14), with
  strings and characters unquoted in the leaves. A value the interpreter does
  not compute is written as code (`StmtK`, `f (2)`, `nullptr`).
- **Step texts**: `Shift ID, with yylval = "x": action[0, ID] = shift 2.`,
  `Reduce by rule 8, factor: ID. The action gives $$ = 3. factor is pushed
with it; goto state 6.`, `… No action: $$ = 3, bison’s default $$ = $1.`,
  `Accept: the input is an exp, and its value is 11.`, and
  `Syntax error: action[s, t] is blank. yyparse calls yyerror ("syntax
error") and returns 1.` State numbers are those of the canonical LR(1)
  automaton (`lr1Automaton`), the numbering the LR(1) Parser Builder shows.
  bison's own LALR(1) numbers are not used.
- **In lecture notation** (links to the parsing tools), character literals
  become their character (`'+'` → `+`), string literals become their string,
  and `$@N` / `@N` become `M1`, `M2`, … A name the notation would read
  differently is primed until it is new.
- Deck 16 (Parsing with Bison) has no printed slide numbers. Its citations
  count pages 1–14.
- **Symbol-table entries** are written `name: type, level` (`x: int, 2`,
  `f: (int, int) → void, 0`), Method 2 list items `type, level` joined by `→`
  innermost first (`x: int, 2 → double, 1`); function types are the parameter
  types, `→`, the return type, with the parentheses dropped for one parameter
  (`int → void`, Semantic Analysis and Symbol Tables, slide 33).
- Method 1 is drawn as slide 26 draws it: the back of the list (the current
  scope) on the left, arrows toward the front (the global scope).
- Declaration and use nodes keep the slides' class names: VarDecl, FunDecl,
  ParamDecl; VarExpr, CallExpr (slides 6–7). Kinds of names as slide 9 names
  them: variable, function or class-member function, class name, member of a
  class.
- Scope rules where the deck is silent are listed with the engine (§4.7):
  static scoping, declare before use, one declaration of a name per scope, a
  function's parameters and body in one scope.

### 3.12 Three-address code, flow graphs and dataflow

The notation page shows these in its last group ("Run time, code generation
and optimization").

- **Three-address code** as Code Generation, slide 10 gives its grammar:
  `x := y op z`, `x := op y`, `x := y`, `x := *y`, `*x := y`, `param x`,
  `call f`, `return [ x ]`, `if x relop y goto L`, `L:`, `goto L`; constants
  may stand where an id is read. The decks also write `t := call f, n` (Code
  Generation, slide 21), `f := load fa` and `store f, fa` (Register
  Allocation, slide 42), and branches without a condition (Register
  Allocation, slide 13): `if … goto L` (`...` is read as `…`). `=` is read as
  `:=` with an info diagnostic. One instruction per line or `;`; a label stands
  alone at the margin or in front of an instruction; `#` and `//` start
  comments. Printed code puts labels at the margin and indents the rest by two
  spaces when there are labels.
- **Operators.** `+ - * / % ** << >>`, the relops `< <= > >= == !=`, unary
  `-` and `!`. Arithmetic is on integers; `/` truncates toward zero.
- **igen rules** are quoted as on Code Generation, slides 12–21:
  `igen(e1 + e2, t) =`, then `t1 = new_temp()`, `igen(e1, t1)` and
  `emit(t := t1 + t2)`, with the slide comments (`# base address`,
  `# effective address`, `# Address only!`, `# 0 represents void`) and the
  slide titles ("Naive top-test", "Loop inversion / bottom-test", "Function
  call"). Temporaries are `t1, t2, …` and labels `L1, L2, …`; the rules' own
  names (`t_val`, `t_addr`, `L_false`, `L_end`, `L_test`, `L_exit`, `L_body`)
  appear beside their values ("L_false = L1"), never in the code. The element
  size is `S` (slides 16–17). "Operands in place" names the slide-13 form,
  "Rules" the slide-12 discipline of one temporary per operand.
- **Flow graphs** as the decks draw them (Local Optimizations, slide 6; Global
  Optimizations, slides 4–16; Register Allocation, slide 13): a box per basic
  block, its instructions top to bottom, without labels and `goto`, a branch
  shown as its condition (`B > 0`); `entry` and `exit` nodes; blocks named
  B1, B2, … in program order (the site's names). A leader is the first
  instruction, a label, or an instruction after a jump; a call does not end a
  block. Labels after the last instruction stand for the exit.
- **Dataflow values.** `C(x, s, in)`, `C(x, s, out)` with ⊥, a constant, ⊤
  (Global Optimizations, slide 15), drawn `X = 3` at the points between
  statements and on the edges into a block with several predecessors.
  Liveness `L(x, s, in)`, `L(x, s, out)`, drawn as the set of live variables
  `{a,c,f}` (Register Allocation, slide 13), on the edges out of a block with
  several successors. Rules are numbered as the slides number them (1–8 and
  1–4).
- **Registers** are `r1`, `r2`, … (Register Allocation, slides 19–21); a RIG
  node is labeled with its register on the outer side (`r1 f`, `a r2`), and a
  node whose neighbors use all k registers with `?` (slide 41). The stack of
  the coloring heuristic is written `Stack: {f, e, b, c, d, a}`, top first,
  names separated by `, ` (slides 25–41); live sets have no spaces,
  `{b,c,e,f}` (slide 13). Spill code is `f := load fa` before each
  instruction that reads f and `store f, fa` after each that writes it; the
  memory location of f is `fa` (slide 42).
- **Memory hierarchy** as slide 3 of Register Allocation gives it: Registers
  ~1 cycle, 1 KB – 4 KB; Cache (L1 / L2 / L3) 4 – 50 cycles, 32 KB – 256 MB;
  Main Memory (DDR5) 150 – 300 cycles, 16 GB – 128+ GB; NVMe SSD Storage
  50k – 200k cycles, 512 GB – 8+ TB (latency on a 5 GHz CPU).

Defaults where the decks are silent:

- Constant propagation analyzes one variable at a time, as the slides do, so
  rule 7 covers every right-hand side but a constant (`x := y` gives ⊤ even
  where y is a constant).
- Liveness needs the variables live when the code ends; a tool asks for them
  (absent: every variable). An assignment whose temporary is never read still
  interferes with the temporaries live right after it.
- Coloring removes the node with the fewest neighbors first (ties in name
  order, `t2` before `t10`); the spill candidate is the node with the most
  neighbors. A slide's own order can be replayed.

### 3.13 Run time and stack machines

- **Activation records** (Run-time Environments, slide 25): the fields result,
  argument (one per parameter), control link, return address, in that order.
  A result not yet known is written `(result)`. Return addresses are named by
  markers `(*)`, `(**)`, `(***)`, … written after a call, never by code
  addresses.
- **Activation trees** (slides 14–20): the root and its AR are labeled
  `Main`; other activations take the method's name (`f`, `g`). The labels
  `f(3)` with arguments are the site's (the Arguments toggle).
- **Memory pictures** follow slide 7: low address at the top, high address at
  the bottom. The parts are named `Code`, `Other Space`, `Static Data`,
  `Stack` and `Heap`, with the slides' titles ("Memory Layout", "Revised
  Memory Layout", "Memory Layout with Static Data", "Memory Layout with
  Heap"). The stack grows down the page toward the heap, and the heap grows up
  toward the stack. A stack of ARs is drawn the same way, as slides 26 and 29
  draw it: Main on top, each AR under its caller's. ELF sections as slide 35
  names them: `.text`, `.rodata`, `.data`, `.bss` (the .data/.bss split,
  initialized vs zero-filled, is the usual ELF one; the slide only says "or").
- **Stack-machine code** (slides 42–47): `push i` and `add`; `sub` and `mul`
  are the site's names for `-` and `*`, the element under the top (pushed
  first) being the left operand. **Accumulator code** as slides 49–52 write
  it: `acc ← 3`, `push acc`, `acc ← acc + tos`, `pop` (the arrow is U+2190);
  the long form `acc ← acc + top_of_stack (tos)` is slide 49's. With `-` the
  operation is `acc ← tos - acc` (tos is e₁, the accumulator e₂).
- A stack is written top first with `<init>` (what was on the stack before
  the code) at the bottom: `7, 3, <init>`; an empty one is `<init>`. A trace
  has one row per instruction with the machine _after_ it (slide 52).
- The scheme's operands are `e₁`, `e₂` and the operator `op`, as slide 50
  writes `op(e₁, …, eₙ)`; slides 42–53 do not write `cgen`, so the tools do
  not either.

## 4. Engine API (src/lib/theory)

All functions are pure; inputs are never mutated. Errors in user input are
reported as `Diagnostic`s, never thrown. Programming errors may throw.

### 4.1 Shared

```ts
// charset.ts
class CharSet { EMPTY; ANY; of(...); single(c); range(lo, hi); fromRanges(); fromCodePoints();
  isEmpty; size; isSingleton; first(); firstChar(); has(c); union; intersect; subtract;
  complement; overlaps; isSubsetOf; equals; key(); codePoints(limit); chars(limit) }
function partitionCharSets(sets): CharSet[]
// chars.ts
showChar(c, ctx), formatString(s), formatStringSet(strings, { more }),
formatLabel(set, { names, separator }), formatClass(set)
```

### 4.2 Regex (`theory/regex/`)

```ts
// ast.ts — see file. Node kinds: empty epsilon chars any concat alt star plus optional repeat ref.
// Builders: empty() eps() any() sym(text) chars(set) cat(...) alt(...) star() plus() opt() pow(n) repeat(min,max) ref(name, body)
// clauseName(node), children(node)

// ../diagnostics.ts (theory/diagnostics.ts, shared with automata)
interface Diagnostic {
	severity: 'error' | 'warning' | 'info';
	message: string;
	span?: Span;
}

// lecture.ts
type ParseResult =
	{ ok: true; regex: Regex; diagnostics: Diagnostic[] } | { ok: false; diagnostics: Diagnostic[] };
function parseRegex(
	text: string,
	// invalid: names of definitions that failed; a use is an error, not symbols
	opts?: {
		defs?: ReadonlyMap<string, Regex>;
		source?: string | null;
		invalid?: ReadonlySet<string>;
	}
): ParseResult;
interface DefinitionEntry {
	name: string;
	line: number;
	text: string;
	nameSpan: Span;
	exprSpan: Span;
	regex: Regex | null;
}
interface DefinitionsResult {
	defs: Map<string, Regex>;
	invalid: Set<string>; // written but not built; pass { defs, invalid } to the parsers
	entries: DefinitionEntry[];
	diagnostics: Diagnostic[];
}
function parseDefinitions(text: string): DefinitionsResult; // lines "name = RE"
// Both parsers report trees deeper than 500 levels (parentheses, chained postfix
// operators, and definition bodies all count) as an error, so recursion over any
// parsed AST is safe.

// flex.ts
interface FlexPattern {
	regex: Regex;
	bol: boolean;
	eol: boolean;
	trailing: Regex | null;
}
type FlexParseResult =
	| { ok: true; pattern: FlexPattern; diagnostics: Diagnostic[] }
	| { ok: false; diagnostics: Diagnostic[] };
function parseFlexPattern(
	text: string,
	opts?: { defs?: ReadonlyMap<string, Regex>; invalid?: ReadonlySet<string> }
): FlexParseResult;
// Spans are relative to each `text`, or absolute when textStart/nameStart are given.
function parseFlexDefinitions(
	lines: { name: string; text: string; line: number; textStart?: number; nameStart?: number }[]
): DefinitionsResult;
const FLEX_DOT: CharSet; // `.` = every character except \n

// print.ts
function printRegex(
	r: Regex,
	opts?: {
		dialect?: 'lecture' | 'flex';
		expandRefs?: boolean;
		parens?: 'minimal' | 'full';
		symbols?: 'quoted' | 'bare'; // lecture: 0 instead of '0'
		names?: Iterable<string>; // bare: definition names in scope; such letters stay quoted
	}
): string;
function printFlexPattern(p: FlexPattern, opts?): string; // ^, regex, /trailing, $
function flexCaveats(r: Regex): string[]; // ɸ and \u{…} in the flex printout (and its definitions)

// analyze.ts — each distinct node (e.g. a shared definition body) is handled once,
// except by walk, which visits a definition once per use.
function nullable(r: Regex): boolean;
function symbolsOf(r: Regex): CharSet; // union of every chars node (refs expanded)
function containsAny(r: Regex): boolean; // uses Σ
function resolveAny(r: Regex, alphabet: CharSet): Regex;
function refsIn(r: Regex): string[];
function walk(r: Regex, visit: (node: Regex, path: number[], depth: number) => void): void;
function nodeAtPath(r: Regex, path: number[]): Regex | undefined;
function expandRefs(r: Regex): Regex;
function regexEquals(a: Regex, b: Regex): boolean; // structure only (no spans/text)
```

### 4.3 Automata (`theory/automata/`)

```ts
// types.ts — Automaton, State, Transition, AcceptInfo, Positions (see file)

// core.ts
function alphabetOf(a): CharSet; // union of labels, plus the declared Σ when there is one
function labelUnion(a): CharSet; // union of labels only
function symbolClasses(a, extra?: CharSet[]): CharSet[]; // disjoint classes covering every label (ascending)
function isLabeled(t): boolean; // a non-ε transition with a non-empty label
function outgoing(a, s): Transition[];
function incoming(a, s): Transition[];
function outgoingIndex(a): Transition[][]; // [state] = outgoing transitions by creation id
function letterName(i: number): string; // 0→A … 25→Z, 26→AA …
function compareNames(x: string, y: string): number; // total "name order": q2 < q10, Z < AA
function sortByName(a, ids: Iterable<StateId>): StateId[];
interface DeterminismReport {
	kind: 'dfa' | 'partial-dfa' | 'nfa';
	epsilonMoves: Transition[];
	conflicts: { state: StateId; symbols: CharSet; transitions: Transition[] }[];
	missing: { state: StateId; symbols: CharSet }[];
}
function analyzeDeterminism(a): DeterminismReport;
function complete(a, opts?: { trapName?: string }): { automaton: Automaton; trap: StateId | null };
function reachableStates(a): Set<StateId>;
function removeUnreachable(a): {
	automaton: Automaton;
	removed: StateId[];
	map: Map<StateId, StateId>;
};
interface TableRow {
	state: StateId;
	cells: StateId[][];
	epsilon: StateId[];
} // cells[classIndex] = targets
function transitionTable(a, classes?: CharSet[]): { classes: CharSet[]; rows: TableRow[] };
// Unions of the classes whose columns in transitionTable(a, classes) are identical (same targets
// in every state's row; ε-moves play no part), ascending by first code point, empty classes dropped:
// [A-Z] and [a-z] become one class when every state moves to the same states on both. Distinct but
// equivalent targets keep classes apart. subsetConstruction and minimize do not use it. With
// names, a union that is not a named set splits back into the named sets made of its classes
// (largest first, disjoint) plus one class for the rest: digit ∪ _ stays [digit, _] unless named.
function mergeEquivalentClasses(a, classes: CharSet[], opts?: { names?: NamedSet[] }): CharSet[];
function parseAutomatonText(text: string): {
	automaton: Automaton | null;
	diagnostics: Diagnostic[];
};
function formatAutomatonText(a): string; // repeated names (and '' on several states) get fresh names
// Text format:  "start: A" / "accept: B C" / "A 0,1 B" / "A ε B" / "A 'x' B" / "A [a-z] B"; "#" comments.
// Also "A -0,1-> B", "states: A B C" (fixes id order), "alphabet: 0,1", and "double-quoted" state names.
// Quotes and brackets open only at the start of a word or comma item, so q0' is a bare name.

// thompson.ts
interface ThompsonFragment {
	path: number[];
	node: Regex;
	start: StateId;
	final: StateId;
	states: StateId[];
}
interface ThompsonStep {
	path: number[];
	node: Regex;
	clause: string;
	fragment: ThompsonFragment;
	newStates: StateId[];
	newTransitions: number[];
	demoted: StateId[];
	stateCount: number;
	transitionCount: number;
	note?: string;
}
interface ThompsonResult {
	nfa: Automaton;
	steps: ThompsonStep[];
	positions: Positions;
	fragments: ThompsonFragment[];
}
function thompson(r: Regex, opts?: { alphabet?: CharSet }): ThompsonResult;
// Golden: (1 | 0)*1 → A–J with exactly the slide's 11 edges; states are named by layout.
// State ids follow the names (A = 0); transition ids follow creation order. States created
// through step i: thompsonStatesThrough(result, i). Layout: every fragment's start and final
// sit on its vertical center, so concatenated parts share one axis (slides 4, 6).

// closure.ts
interface ClosureEvent {
	kind: 'seed' | 'follow' | 'skip';
	state: StateId;
	via?: number;
}
function epsilonClosure(a, seeds: Iterable<StateId>): StateId[]; // ordered per §3.9
function epsilonClosureTrace(
	a,
	seeds: Iterable<StateId>
): { order: StateId[]; events: ClosureEvent[] };
function move(
	a,
	states: Iterable<StateId>,
	symbol: CharSet | string
): { targets: StateId[]; via: number[] }; // a CharSet moves on each of its symbols (union)
// The same operations with lookup tables built once, for many calls on one automaton:
class ClosureIndex {
	constructor(a);
	closure(seeds);
	closureTrace(seeds);
	move(states, symbol);
}

// subset.ts
type SubsetNaming = 'discovery' | 'sorted-set' | 'numbered';
type SubsetStep =
	| { kind: 'start'; dstate: StateId; closure: { order: StateId[]; events: ClosureEvent[] } }
	| { kind: 'move'; from: StateId; symbol: CharSet; targets: StateId[]; via: number[] }
	| { kind: 'closure'; from: StateId; symbol: CharSet; order: StateId[]; events: ClosureEvent[] }
	| {
			kind: 'target';
			from: StateId;
			symbol: CharSet;
			to: StateId | null;
			isNew: boolean;
			transition: number | null;
	  }
	| { kind: 'done' };
// every step also carries { dfaStates: number; dfaTransitions: number } (cumulative, for partial rendering)
interface SubsetResult {
	dfa: Automaton;
	steps: (SubsetStep & { dfaStates: number; dfaTransitions: number })[];
	classes: CharSet[];
	empty: StateId | null;
}
function subsetConstruction(
	nfa,
	opts?: { naming?: SubsetNaming; includeEmpty?: boolean }
): SubsetResult;
// Golden: Thompson((1 | 0)*1) → ABCDHI, FGABCDHI, EJGABCDHI with the slide's edges.
const EMPTY_SUBSET_NAME = '∅';
function subsetAccept(nfa, subset: Iterable<StateId>): AcceptInfo | undefined; // lowest rule wins

// minimize.ts
interface MinimizeRound {
	blocks: StateId[][];
	splits: {
		block: StateId[];
		parts: StateId[][];
		symbol: CharSet;
		// A witness is accepted from exactly one part, or (splitting by token) from both with different tokens.
		witness: string /* separates parts[0] and parts[1] */;
		witnesses: { part: number; symbol: CharSet; witness: string }[] /* parts[0] vs each part */;
	}[];
}
interface MinimizeResult {
	dfa: Automaton /* State.merged = ids of the machine passed in (ascending); an added trap is not listed */;
	rounds: MinimizeRound[];
	blockOf: Map<StateId, number>;
	input: Automaton /* total, trimmed machine that was partitioned; rounds and blockOf use its ids */;
	trap: StateId | null;
	removed: StateId[];
	map: Map<StateId, StateId> /* original id → input id */;
}
function minimize(dfa, opts?: { splitByToken?: boolean }): MinimizeResult;
type Distinction =
	| { equivalent: true }
	| {
			equivalent: false;
			witness: string;
			accepts: StateId /* p when both accept */;
			tokens?: { p: string; q: string } /* both accept, different tokens */;
	  };
function distinguish(
	dfa,
	p: StateId,
	q: StateId,
	opts?: { byToken?: boolean /* default true */ }
): Distinction;
// minimize and distinguish throw on NFAs: check analyzeDeterminism(a).kind !== 'nfa' first (or use toDfa).

// simulate.ts
interface DfaStep {
	pos: number;
	state: StateId | null;
	via?: number;
	char?: string;
}
interface DfaRun {
	steps: DfaStep[];
	accepted: boolean;
	outcome: 'accept' | 'reject' | 'stuck';
	stuckAt?: number;
}
function runDfa(a, input: string): DfaRun; // partial DFAs allowed; missing edge → 'stuck'
interface NfaStep {
	pos: number;
	char?: string;
	moved: StateId[];
	active: StateId[];
	taken: number[];
	closure: number[];
}
interface NfaRun {
	steps: NfaStep[];
	accepted: boolean;
}
function runNfa(a, input: string): NfaRun; // steps[0] = ε-closure(start), pos 0
interface PathNode {
	state: StateId;
	pos: number;
	via?: number;
	children: PathNode[];
	accepting: boolean;
	dead: boolean;
}
function pathTree(
	a,
	input: string,
	opts?: { maxNodes?: number }
): { root: PathNode; truncated: boolean };
function accepts(a, input: string): boolean;

// language.ts
function regexToNfa(r: Regex, opts?: { alphabet?: CharSet }): Automaton;
function regexToDfa(r: Regex, opts?: { alphabet?: CharSet; minimal?: boolean }): Automaton;
function toDfa(a): Automaton; // determinize if needed
function enumerate(
	a,
	opts: { maxLength: number; limit: number }
): { strings: string[]; truncated: boolean }; // shortlex
function isEmptyLanguage(a): boolean;
function isFiniteLanguage(a): boolean;
function countByLength(a, maxLength: number): bigint[];
function shortestAccepted(a): string | null;
interface Comparison {
	equivalent: boolean;
	onlyA: string | null;
	onlyB: string | null;
	examples: { onlyA: string[]; onlyB: string[]; both: string[] };
}
function compareLanguages(a, b, opts?: { exampleLimit?: number; maxLength?: number }): Comparison;

// scanner.ts
interface TokenRule {
	name: string;
	regex: Regex;
	skip?: boolean;
}
interface MatchMatrix {
	pos: number;
	maxLen: number;
	matches: boolean[][] /* [rule][len - 1] */;
	length: number | null;
	rule: number | null;
}
interface ScanToken {
	rule: number;
	name: string;
	lexeme: string;
	start: number;
	end: number;
	skipped: boolean;
	error: boolean;
}
interface ScanResult {
	tokens: ScanToken[];
	steps: MatchMatrix[];
	stuck: number | null;
	cutoff?: number; // set only when opts.maxReads stopped the scan: offset of the next, unscanned token
}
// Σ in a rule means any symbol of opts.alphabet; all three default to scannerAlphabet(rules).
function scannerAlphabet(rules: TokenRule[], extra?: CharSet): CharSet; // symbols the rules use ∪ extra
function scan(
	rules: TokenRule[],
	input: string,
	opts?: {
		errorRule?: boolean;
		alphabet?: CharSet;
		maxReads?: number; /* total of the steps' maxLen */
	}
): ScanResult;
function scannerNfa(
	rules: TokenRule[],
	opts?: { alphabet?: CharSet }
): {
	nfa: Automaton;
	starts: StateId[];
	positions: Positions /* rules' Thompson layouts stacked */;
};
function scannerDfa(
	rules: TokenRule[],
	opts?: { minimal?: boolean; alphabet?: CharSet }
): Automaton; // accept tags carry the token
const ERROR_TOKEN = 'Error';
const ERROR_RULE = -1; // ScanToken.rule of Error tokens (scan and driveScanner)
interface DriverStep {
	pos: number;
	state: StateId | null;
	char?: string;
	lastAccept: { state: StateId; pos: number } | null;
}
function longestMatchRun(
	dfa,
	input: string,
	start: number
): { steps: DriverStep[]; token: { state: StateId; end: number } | null };
// Whole input with longestMatchRun; same tokens as scan(rules) for scannerDfa(rules) with the same alphabet.
function driveScanner(
	dfa,
	input: string,
	opts?: { errorRule?: boolean; skip?: ReadonlySet<string> /* token names */ }
): {
	tokens: ScanToken[];
	runs: { start: number; steps: DriverStep[]; token: { state: StateId; end: number } | null }[];
	stuck: number | null;
};

// serialize.ts — plain-data forms for postMessage (structured clone drops class
// prototypes: a cloned CharSet is a bare { ranges }). Each …FromPlain rebuilds engine objects.
type PlainCharSet = [lo: number, hi: number][];
function charSetToPlain(set): PlainCharSet;
function charSetFromPlain(p: PlainCharSet | { ranges }): CharSet; // also revives a cloned CharSet
class CharSetInterner {
	constructor(seed?: Iterable<CharSet>);
	add(set);
	get(plain);
} // one object per distinct set
function automatonToPlain(a): PlainAutomaton; // labels and alphabet as ranges
function automatonFromPlain(p, intern?): Automaton;
function closureEventsToPlain(events): number[]; // flat (kind, state, via) triples
function closureEventsFromPlain(p): ClosureEvent[];
function subsetResultToPlain(r): PlainSubsetResult; // step symbols as class indices, events flat
function subsetResultFromPlain(p): SubsetResult; // step symbols and DFA labels are the `classes` objects again
```

### 4.4 Grammars (`theory/grammar/`)

```ts
// types.ts — Grammar, Production, Ebnf, EbnfRule, EbnfGrammar, ParseNode,
// SententialForm, DerivationStep, Derivation, END_MARKER, EPSILON (see file)

// parse.ts
function parseGrammar(text: string): { grammar: Grammar | null; diagnostics: Diagnostic[] };
function parseEbnf(text: string): { grammar: EbnfGrammar | null; diagnostics: Diagnostic[] };
// Notation per §3.10. In parseGrammar, { } [ ] are ordinary terminals; in parseEbnf
// they are metasymbols (quote them to use them as terminals). Lines starting
// with // and /* … */ comments are ignored.
function makeGrammar(
	productions: readonly { lhs: string; rhs: readonly string[]; span?: Span }[],
	opts?: { terminals?: readonly string[] } // these terminals first, in this order
): Grammar; // a grammar built in code: S = first lhs, N = the lhs, ids in order, repeats dropped
function printGrammar(
	g: Grammar,
	opts?: { perLine?: 'nonterminal' | 'production' | 'alternative' }
): string; // 'alternative': each further alternative on its own line, under the arrow, after |
function printEbnf(g: EbnfGrammar): string;
function printSymbols(symbols: readonly string[], opts?: { ebnf?: boolean }): string; // "E + T", "ε" for []
function printSet(symbols: Iterable<string>): string; // "{ int, +, ε }", "{ }"; for N, T, FIRST, FOLLOW
function tokenizeInput(
	text: string,
	terminals: readonly string[],
	opts?: { nonterminals?: readonly string[] } // only for the message "E is a non-terminal"
): { tokens: string[]; spans: Span[]; diagnostics: Diagnostic[] }; // same lexing as grammar symbols
function ebnfToGrammar(e: EbnfGrammar): Grammar; // plain CFG for the same language
type GrammarTokenKind =
	'nonterminal' | 'terminal' | 'arrow' | 'bar' | 'epsilon' | 'bracket' | 'comment';
interface GrammarToken {
	kind: GrammarTokenKind;
	span: Span;
	name?: string; /* symbols only */
}
function scanGrammar(text: string, opts?: { ebnf?: boolean }): GrammarToken[]; // for highlighting

// analyze.ts
function nullable(g: Grammar): Set<string>;
function firstSets(g: Grammar): Map<string, Set<string>>; // ε is listed as EPSILON
function followSets(g: Grammar): Map<string, Set<string>>; // END_MARKER in FOLLOW(S)
function firstOfSequence(
	g: Grammar,
	symbols: readonly string[],
	first?: Map<string, Set<string>>
): Set<string>;
function reservedSymbols(g: Grammar): string[]; // symbols of g named like END_MARKER or EPSILON
function unreachable(g: Grammar): string[];
function unproductive(g: Grammar): string[];
interface LeftRecursion {
	nonterminal: string;
	immediate: boolean;
	chain: number[]; /* production ids of V →+ V α */
}
function leftRecursion(g: Grammar): LeftRecursion[];
function cycles(g: Grammar): string[][]; // groups of non-terminals with A →+ A, e.g. A → A | a
interface ChomskyReport {
	type: 2 | 3;
	regular: boolean[]; /* per production: has the form V → w | wU */
}
function chomskyType(g: Grammar): ChomskyReport;
function sentenceLengths(g: Grammar): { min: number; max: number } | null; // max Infinity; null: L(G) = { }
function isEmptyLanguage(g: Grammar): boolean;
function isFiniteLanguage(g: Grammar): boolean;

// derive.ts
function applyStep(form: SententialForm, index: number, p: Production): SententialForm;
function nonterminalPositions(g: Grammar, form: SententialForm): number[];
function derivationFromTree(
	g: Grammar,
	tree: ParseNode,
	order: 'leftmost' | 'rightmost'
): Derivation;
function treeFromDerivation(g: Grammar, d: Derivation): ParseNode; // partial trees allowed
function yieldOf(tree: ParseNode): string[];
function treeEquals(a: ParseNode, b: ParseNode): boolean;
function bracketForm(tree: ParseNode): string; // "E( E(int) + E( E(int) + E(int) ) )", "S(ε)"

// earley.ts
const DEFAULT_MAX_STEPS = 10_000_000; // work limit in Earley items: about a second
function recognizes(g: Grammar, tokens: readonly string[]): boolean;
function parseTrees(
	g: Grammar,
	tokens: readonly string[],
	opts?: { limit?: number } // default 50
): { trees: ParseNode[]; truncated: boolean }; // every parse tree, up to limit
function enumerateLanguage(
	g: Grammar,
	opts: { maxLength: number; limit: number; maxSteps?: number }
): { strings: string[][]; truncated: boolean; limited: boolean }; // by length, then terminal order
function compareGrammars(
	a: Grammar,
	b: Grammar,
	opts: { maxLength: number; maxSentences?: number; maxSteps?: number } // defaults 20000, DEFAULT_MAX_STEPS
): { onlyA: string[][]; onlyB: string[][]; checkedUpTo: number };
```

- **Diagnostics of the parsers.** Errors (no grammar is returned): empty text,
  a line without `→`, a left-hand side that is not one symbol, an empty
  alternative (write `ε`), an unclosed quote or comment, and for EBNF
  unbalanced or empty `{ }` `[ ]`. Warnings: a repeated production (listed
  once), `ε` next to other symbols, an unreachable non-terminal, a
  non-terminal that derives no terminal string, a symbol named `$` or `ε`, a
  hyphenated name whose parts are all symbols of the grammar (`E-T`,
  `int-int`). Notes (`info`): one per non-terminal that does not start with a
  capital letter, at its first left-hand side; a hyphenated name with a
  non-terminal among its parts.
- **Token strings.** `tokenizeInput` reports each symbol that is not in
  `terminals`. A terminal that needs quotes and is written bare is read as
  several symbols; when they are not all terminals, one error covers them
  (`== is read as 2 symbols. Write "==" in quotes.`). Pass
  `[...g.terminals, END_MARKER]` to allow the closing `$`.
- **`$` and `ε` in sets.** FIRST and FOLLOW sets hold EPSILON and END_MARKER as
  plain strings. A tool that shows these sets or builds a predictive parser
  checks `reservedSymbols(g)` first; when it is not empty the sets are
  ambiguous for that grammar. Print a set with `printSet` (`printSymbols`
  quotes `ε`, because there it is the name of a symbol).
- **Order.** Sets and lists follow the grammar: N and T in order of first
  appearance, then `$`, then `ε`. `parseTrees` lists earlier productions
  first and, within a production, shorter spans for the symbols on the left
  first, so `int + int + int` under `E → E + E | int` gives the right-nested
  tree `E( E(int) + E( E(int) + E(int) ) )` before the left-nested one (the
  slides draw the left-nested tree first; a tool that follows a slide picks
  the tree it needs with `bracketForm` or `treeEquals`). `enumerateLanguage`
  lists shorter sentences first and orders one length by the order of T, so
  `S → 1 A ; A → 0 | 1` gives `1 1` before `1 0`.
- **Cyclic grammars.** `A → A | a` has infinitely many derivations of `a`
  (`cycles(g)` is not empty). `parseTrees` leaves out trees in which a node
  repeats the non-terminal and token range of one of its ancestors, which
  keeps the list finite.
- **`truncated` and `limited`.** `parseTrees(…).truncated` says there are more
  trees than `limit`. `enumerateLanguage(…).truncated` says L(G) has sentences
  that are not listed, which includes sentences longer than `maxLength` (as
  for `enumerate` on automata: `S → 1 A ; A → 0 | 1 A` with `maxLength: 4` is
  truncated); `limited` says the list itself was cut, by `limit` or by the
  work limit. `compareGrammars(…).checkedUpTo` is `maxLength` unless a
  language passes `maxSentences` or the work passes `maxSteps`; then it is the
  last length that was compared completely.
- **Cost.** No function throws or runs out of stack because its input is
  long or deep: `parseTrees` builds a tree of 20000 nested parentheses, and
  `yieldOf`, `treeEquals` and `bracketForm` take it (a `Derivation` holds
  every sentential form, so its size grows with the square of the sentence
  length). The analyses follow the productions with worklists and take a
  fraction of a second on a grammar of 20000 rules. `recognizes` and
  `parseTrees` take up to about the cube of the number of tokens for an
  ambiguous grammar (`E → E + E | E * E | ( E ) | int` on 1000 tokens: a
  fraction of a second), and `parseTrees` then a time per tree that grows
  with the size of the tree, also for grammars with cycles. Listing a
  language costs about the cube of the sentence length per sentence: call
  `enumerateLanguage` and `compareGrammars` from a worker (§5.4) with a
  `maxLength` of a few dozen at most; `maxSteps` bounds the time whatever the
  bounds are.

#### LL(1) and LR parsing

Table-driven LL(1) parsing as Table-based Predictive Parsing presents it, and
bottom-up LR parsing as Bottom-Up Parsing, Bottom-up Parsing II and Bottom-up
Parsing III present it. Every result is plain data (objects, arrays, Maps), so
it survives a structured clone and can come from a worker (§5.4); the drivers
keep their trees at most `MAX_TREE_DEPTH` levels deep for that (a structured
clone copies nested objects recursively, and Chrome's workers run out of stack
at about 900 levels of `ParseNode`).

```ts
// ll1.ts
function displayOrder(g: Grammar, symbols: Iterable<string>): string[]; // $, T in grammar order, ε: { $, +, ) }
function terminalRanks(g: Grammar): Map<string, number>;
function sortForDisplay(ranks: ReadonlyMap<string, number>, symbols: Iterable<string>): string[];
function printTight(symbols: readonly string[]): string; // *T, (E), int Y: as in First( *T )
type FirstFollowRule =
	| 'first-terminal' // First(b) = { b }
	| 'first-add' // Add First(Ai) – { ε } to First(X)
	| 'first-self' // ignore Ai if it is X
	| 'first-stop' // Stop: ε ∉ First(Ai)
	| 'first-epsilon' // Add ε to First(X)
	| 'follow-end' // Add $ to Follow(S)
	| 'follow-add' // Add First(Ai) – { ε } to Follow(X)
	| 'follow-stop' // Stop: ε ∉ First(Ai)
	| 'follow-follow'; // Add Follow(Y) to Follow(X)
interface FirstFollowStep {
	rule: FirstFollowRule;
	pass: number; // 0: the rules applied once; 1, 2, …: passes over the productions
	production: number | null;
	position: number | null; // Follow: where X is in the right-hand side
	index: number | null; // i of Ai, from 1
	symbol: string | null; // Ai; Y for follow-follow
	target: string; // X
	added: string[]; // members new to the set (display order)
	text: string; // "Add First( T ) – { ε } to First( E )", "Stop: ε ∉ First( T )", "Add ε to First( X )"
}
interface FirstFollow {
	first: Map<string, string[]>; // every symbol: N, then T; display order
	follow: Map<string, string[]>; // terminals too: Follow( int ) (slide 23)
	firstSteps: FirstFollowStep[];
	followSteps: FirstFollowStep[];
	firstPasses: number; // the last pass changes nothing
	followPasses: number;
	diagnostics: Diagnostic[]; // a warning per symbol named $ or ε
}
function firstFollow(g: Grammar): FirstFollow;
function firstOfString(ff: FirstFollow, g: Grammar, symbols: readonly string[]): string[];
interface LL1Placement {
	production: number;
	rule: 'first' | 'follow';
	set: string[]; // First(α) (with ε when α →* ε) or Follow(A)
	columns: string[]; // set without ε
	text: string; // "in columns of First( *T ) = { * }", "in columns of Follow( Y ) = { $, +, ) }"
}
interface LL1Cell {
	productions: number[]; // T[A, b]; none: blank (error); two or more: multiply defined
	placements: LL1Placement[];
}
interface LL1Table {
	grammar: Grammar;
	rows: string[]; // N in grammar order
	columns: string[]; // T in grammar order, then $
	cells: LL1Cell[][]; // [row][column]
	placements: LL1Placement[]; // grammar order
	conflicts: { nonterminal: string; terminal: string; productions: number[] }[];
	ll1: boolean;
	firstFollow: FirstFollow;
	diagnostics: Diagnostic[];
}
function ll1Table(g: Grammar, ff?: FirstFollow): LL1Table;
function ll1Cell(t: LL1Table, nonterminal: string, terminal: string): LL1Cell | null;
type LL1Action =
	| { kind: 'expand'; production: number }
	| { kind: 'match'; terminal: string }
	| { kind: 'accept' }
	| { kind: 'blank'; nonterminal: string; terminal: string }
	| { kind: 'mismatch'; expected: string; found: string }
	| { kind: 'limit' };
interface LL1Row {
	stack: string[]; // top first, $ last: int Y X $
	input: string[]; // the rest of the input with the trailing $
	action: LL1Action;
	text: string; // "T X", "ε", "terminal", "ACCEPT", "[E,*] is blank", "Mismatch: $ is not )"
	tree: ParseNode; // the tree of this row's stack: its non-terminals are unexpanded leaves
	focus: number[] | null; // path of the node on top of the stack
	cell: { row: number; column: number } | null; // the entry looked up
}
function ll1Parse(
	t: LL1Table,
	tokens: readonly string[], // with or without the closing $
	opts?: { maxSteps?: number }
): {
	rows: LL1Row[];
	outcome: 'accept' | 'error' | 'limit';
	tree: ParseNode | null;
	diagnostics: Diagnostic[];
};
const DEFAULT_PARSE_STEPS = 20_000; // rows, for ll1Parse and lrParse
const PARSE_STACK_BUDGET = 4_000_000; // stack entries (and copied tree paths) kept by all the rows of a run
const MAX_TREE_DEPTH = 500; // levels of the deepest tree a driver builds; deeper: outcome 'limit'
const TREE_DEPTH_TEXT = 'stopped: the parse tree would be more than 500 levels deep'; // that row's text
function endInput(
	g: Grammar,
	tokens: readonly string[]
): { input: string[]; diagnostics: Diagnostic[] }; // I = w $
function replaceAt(
	root: ParseNode,
	path: readonly number[],
	change: (n: ParseNode) => ParseNode
): ParseNode;
function withRanges(root: ParseNode): ParseNode; // a copy with every node's token range

// lr.ts
interface Augmented {
	grammar: Grammar;
	start: string; // S, or S’, S’’, … when S is a symbol of the grammar
	production: Production; // S → E, id = g.productions.length
	productions: Production[]; // indexed by id
}
function augment(g: Grammar): Augmented;
interface LrItem {
	production: number;
	dot: number;
	lookahead: string | null; // null: an LR(0) item
}
interface MergedItem {
	production: number;
	dot: number;
	lookaheads: string[] | null;
}
const ITEM_DOT = '•';
function mergeItems(items: readonly LrItem[]): MergedItem[];
function printItem(
	aug: Augmented,
	item: LrItem | MergedItem,
	opts?: { brackets?: boolean }
): string; // E → •E + ( E ), $/+
function printProduction(p: Production): string; // E → E + ( E )
interface LrClosureStep {
	from: number; // the item [X → α•Yβ, a] extended
	production: number; // Y → γ
	first: string[]; // First(βa)
	item: LrItem; // [Y → •γ, b]
	index: number;
	added: boolean;
}
interface LrClosureOptions {
	closureOrder?: readonly number[]; // production ids Closure takes first, in this order; the rest in grammar order
}
function lrClosure(
	aug: Augmented,
	items: readonly LrItem[],
	opts?: LrClosureOptions
): { items: LrItem[]; steps: LrClosureStep[] };
function lrTransition(
	aug: Augmented,
	state: readonly LrItem[],
	y: string,
	opts?: LrClosureOptions
): { moved: { from: number; item: LrItem }[]; items: LrItem[]; steps: LrClosureStep[] };
interface LrState {
	id: number;
	items: LrItem[]; // the kernel, then the closure in the order it was added
	kernel: number;
	transitions: { symbol: string; to: number }[];
	reduces: { production: number; lookaheads: string[] | null }[];
	accept: boolean; // [S → E•, $]: accept on $
	merged?: number[]; // LALR(1): the LR(1) states merged
}
type LrBuildStep =
	| {
			kind: 'start';
			state: number;
			seed: LrItem[];
			steps: LrClosureStep[];
			states: number;
			edges: number;
	  }
	| {
			kind: 'transition';
			from: number;
			symbol: string;
			moved: { from: number; item: LrItem }[];
			steps: LrClosureStep[];
			to: number;
			isNew: boolean;
			states: number; // made through this step
			edges: number;
	  };
interface LrAutomaton {
	kind: 'lr0' | 'lr1' | 'lalr1';
	augmented: Augmented;
	states: LrState[];
	edges: { from: number; symbol: string; to: number }[]; // in the order made
	steps: LrBuildStep[];
	truncated: boolean;
	diagnostics: Diagnostic[];
}
const DEFAULT_MAX_STATES = 5000;
interface LrAutomatonOptions extends LrClosureOptions {
	trace?: boolean; // default true
	maxStates?: number; // default DEFAULT_MAX_STATES
}
function lr1Automaton(g: Grammar, opts?: LrAutomatonOptions): LrAutomaton;
function lr0Automaton(g: Grammar, opts?: LrAutomatonOptions): LrAutomaton;
function lalr1Automaton(lr1: LrAutomaton): LrAutomaton;
function reduceLabel(aug: Augmented, reduce: LrState['reduces'][number]): string; // E → int on $, +

// lr-table.ts
type Assoc = 'left' | 'right' | 'nonassoc';
interface PrecedenceDeclaration {
	assoc: Assoc;
	terminals: string[];
} // one line, lowest first
interface Precedence {
	level: number; // the line, from 1
	assoc: Assoc;
}
function readPrecedence(
	g: Grammar,
	declarations: readonly PrecedenceDeclaration[]
): { terminals: Map<string, Precedence>; diagnostics: Diagnostic[] };
function rulePrecedence(
	g: Grammar,
	terminals: ReadonlyMap<string, Precedence>,
	production: number
): { terminal: string | null; precedence: Precedence | null }; // its last terminal
type LrAction =
	| { kind: 'shift'; state: number }
	| { kind: 'reduce'; production: number }
	| { kind: 'accept' }
	| { kind: 'error' }; // made by %nonassoc
interface LrConflict {
	state: number;
	terminal: string;
	kind: 'shift/reduce' | 'reduce/reduce';
	items: [LrItem, LrItem]; // [X → α•aβ, b] and [Y → γ•, a]; [X → α•, a] and [Y → β•, a]
	actions: [LrAction, LrAction];
	resolution: { action: LrAction; by: 'precedence' | 'default'; reason: string }; // action: what wins between the two
}
type LrMethod = 'lr0' | 'slr1' | 'lr1';
interface LrTable {
	method: LrMethod;
	augmented: Augmented;
	terminals: string[]; // action columns: T, then $
	nonterminals: string[]; // goto columns: N
	action: (LrAction | null)[][]; // [state][column]; null: blank
	goto: (number | null)[][];
	conflicts: LrConflict[];
	unresolved: number; // conflicts left to bison's defaults
	diagnostics: Diagnostic[];
}
function lrTable(
	a: LrAutomaton,
	opts?: { method?: LrMethod; precedence?: readonly PrecedenceDeclaration[] }
): LrTable;
function printAction(aug: Augmented, a: LrAction, opts?: { style?: 'short' | 'long' }): string; // s4, r(E → int) | shift 4, reduce E → int

// lr-parse.ts
interface LrStackEntry {
	symbol: string | null; // null: the bottom < dummy, 0 >
	state: number;
}
const STACK_BOTTOM = 'dummy';
interface LrParseRow {
	stack: LrStackEntry[]; // before the action, bottom first (entries are shared between rows)
	j: number;
	lookup: { state: number; terminal: string }; // action[top_state(stack), I[j]]
	action: LrAction | null; // null: blank
	popped: LrStackEntry[];
	goto: { state: number; nonterminal: string; to: number | null } | null; // Goto[top_state(stack), X]
	pushed: LrStackEntry | null;
	forest: ParseNode[]; // the stack's subtrees after the action
	text: string; // "shift 1", "reduce E → int", "accept", "error: action[3, $] is blank"
}
interface LrParse {
	grammar: Grammar;
	input: string[]; // I = w $
	rows: LrParseRow[];
	outcome: 'accept' | 'error' | 'limit';
	tree: ParseNode | null;
	diagnostics: Diagnostic[];
}
function lrParse(t: LrTable, tokens: readonly string[], opts?: { maxSteps?: number }): LrParse;
interface ShiftReduceRow {
	stack: string[];
	input: string[];
	action: 'shift' | 'reduce' | 'accept' | 'error' | 'limit';
	production: number | null;
	count: number; // tokens shifted
	text: string; // "shift", "shift 3 times", "red. E → E + (E)", "accept"
	rows: number[]; // the LrParse rows
}
function shiftReduceRows(p: LrParse): ShiftReduceRow[];
function collapseShifts(rows: readonly ShiftReduceRow[]): ShiftReduceRow[];
function printConfiguration(
	stack: readonly string[],
	input: readonly string[],
	opts?: { compact?: boolean; divider?: string } // defaults true, 'I'
): string; // E + (int I ) + (int)$
function printCompact(symbols: readonly string[]): string; // int + (int) + (int)$
function printStack(stack: readonly LrStackEntry[]): string; // < dummy, 0 > < E, 2 >

// handles.ts
interface HandleStep {
	form: SententialForm;
	handle: { start: number; end: number } | null; // null for the start symbol
	production: number | null;
}
function handlesFromParse(p: LrParse): HandleStep[] | null; // null unless accepted
function handlesFromTree(g: Grammar, tree: ParseNode): HandleStep[];

// lr-classes.ts
interface LrClass {
	member: boolean | null; // null: the automaton was cut off
	conflicts: LrConflict[];
	states: number;
}
interface GrammarClasses {
	ll1: { member: boolean; conflicts: LL1Table['conflicts'] };
	lr0: LrClass;
	slr1: LrClass;
	lalr1: LrClass;
	lr1: LrClass;
	string: { tokens: string[]; trees: number; ambiguous: boolean } | null;
	ambiguity: 'unambiguous' | 'ambiguous' | 'unknown';
	diagnostics: Diagnostic[];
}
function grammarClasses(
	g: Grammar,
	opts?: { tokens?: readonly string[]; maxStates?: number }
): GrammarClasses;
```

- **First and Follow (slides 20 and 22).** `firstFollow` applies the deck's
  rules pass by pass, productions in grammar order, until a pass changes
  nothing (that pass is in the trace too). Pass 0 holds First(b) = { b } for
  each terminal and Add $ to Follow(S). An Ai that is X is ignored (its add
  changes nothing) but still stops when ε ∉ First(X). Follow is computed for
  every occurrence of every symbol, so terminals get Follow sets too
  (Follow( int ) = { $, +, ), * } for the left-factored grammar). The sets agree
  with `firstSets` and `followSets`, which remain the way to compute them for
  large grammars (the trace has a step per symbol per production per pass).
- **The LL(1) table (slides 24–26).** A production A → α goes in the columns of
  First(α) – { ε }, and when α →* ε also in the columns of Follow(A). Cells hold
  production ids (the slides print only the right-hand side), with the
  placements that put them there. An entry with two productions is a
  conflict and `ll1` is false. Rows and columns follow N and T; the slide's
  T, E, X, Y and int * + ( ) $ order is a tool's choice.
- **The LL(1) driver (slides 11–12).** The stack starts as < S $ >; a row shows
  the stack (top first), the input with its `$`, and what is done to them.
  On the slide 12 input `int * int` it reproduces the ten rows exactly. Errors
  are a blank entry (`[E,*] is blank`) or a terminal that does not match
  (`Mismatch: $ is not )`). With multiply-defined entries the first
  production is used (with a warning); only then can a run loop, and it stops
  with outcome `'limit'` (a left-recursive production stops at
  `MAX_TREE_DEPTH`).
- **Augmenting and numbering (Bottom-up Parsing III, slides 7–14).** The start
  production is always added, named S unless the grammar uses S (then S’,
  S’’, …), and given the id after the grammar's last production, so every
  production id in tables, conflicts, trees and handles is the grammar's own.
  State 0 is Closure({ [S → •E, $] }); states are processed in the order they
  are made; a state's transitions on terminals come before those on
  non-terminals, each in the order the symbols first appear after • in its
  items; a Transition result with an existing state's items is that state.
  Both `E → E + ( E ) | int` and `E → int | E + ( E )` give the 12 states and
  edges of Bottom-up Parsing II, slide 17.
- **Item order.** A state lists its kernel, then the items Closure added, in
  the order it added them (each item is extended once; a second pass would
  add nothing). `mergeItems` keeps the first appearance of each core and puts
  `$` first among the lookaheads, then the order of appearance, which gives
  the slides' `$/+` and `)/+`. Closure takes a non-terminal's productions in
  grammar order unless `closureOrder` lists production ids to take first.
  `E → E + ( E ) | int` gives slide 11's order exactly
  (`S → •E, $ ; E → •E + ( E ), $/+ ; E → •int, $/+`, and the five items in
  full) and the item lists of slide 14. Bottom-up Parsing III writes its
  grammar `E → int | E + ( E )` (slide 4): in grammar order the int items come
  first, as on slide 9, and `closureOrder: [1, 0]` gives the lists of slides 11
  and 14 from it, with the same states, edges and production ids.
- **Conflicts and precedence (slides 16–23).** A cell with a shift and a
  reduce, or two reduces, is a conflict, recorded with the two items (the
  shift item with the conflict's terminal as lookahead when there is one, as
  on slide 18). Declarations come one line each, lowest first; a rule's
  precedence is that of its last terminal. A shift/reduce conflict becomes a
  shift when no precedence is declared for the rule or the terminal (reported
  as unresolved: bison's default), when the terminal is higher, or when they
  are equal and `%right`; a reduce when the rule is higher or they are equal
  and `%left`; an error entry when they are equal and `%nonassoc`. A
  reduce/reduce conflict is reported and the earlier rule wins. An entry with
  a shift and several reduces is settled as bison settles it: the
  declarations first, rule by rule (a reduce that wins removes the shift for
  the later rules; `%nonassoc` makes the entry an error whatever else is in
  it), then what is left is reported, once against the shift and once per
  further rule against the earliest. `conflicts` and `unresolved` therefore
  count what bison reports (`S → A x | B x | c x x ; A → c ; B → c`: 1
  shift/reduce and 1 reduce/reduce conflict on x), and a resolution's
  `action` is what wins between its two actions. The table holds what won
  overall, so `lrParse` behaves as bison's parser:
  `E → E + E | E * E | int` with `%left +` then `%left *` parses
  `int + int * int` as `E( E(int) + E( E(int) * E(int) ) )`.
- **The LR driver (Bottom-up Parsing II, slides 20–21).** Rows record the
  lookup action[top_state(stack), I[j]], the pairs popped, the Goto lookup and
  the forest of subtrees on the stack after the step; trees and stack pairs
  are shared between rows. `shiftReduceRows` gives the I-divider view of
  slides 4–14, `collapseShifts` merges consecutive shifts (`shift 3 times`),
  and `printConfiguration` writes a row as on slide 14.
- **Limits of the drivers.** Both drivers stop with outcome `'limit'` after
  `maxSteps` rows, when their rows hold `PARSE_STACK_BUDGET` stack entries in
  all (each row keeps its stack, so the memory of a run grows with steps
  times depth), or before a step that would make a tree deeper than
  `MAX_TREE_DEPTH` levels; the last row says why (`stopped after 5 steps`,
  `TREE_DEPTH_TEXT`). Every tree in their results (rows, forests, the final
  tree) is at most `MAX_TREE_DEPTH` levels deep, so a result survives the
  structured clone of a worker. They accept a sentence whose tree fits: a
  list of up to 499 items (`S → id S | ε`; for lrParse also `S → S id | ε`),
  165 nested parentheses in `E → E + T | T ; T → T * F | F ; F → int | ( E )`
  (and in its left-factored form for ll1Parse). With a
  conflict-free table only a long input, or the LR(0) table of a grammar with
  a non-terminal that derives nothing, gets to a limit.
- **Handles (Bottom-Up Parsing, slides 4–11).** From the reductions of an
  accepted LR parse, or from a tree's rightmost derivation reversed; each
  form but the last has the handle that the next reduction replaces, and
  what lies right of it is all terminals.
- **Not in the decks.** LR(0), SLR(1) and LALR(1) are only named, on the Venn
  diagram of Bottom-up Parsing III, slide 26. `lr0Automaton`, the `'lr0'` and
  `'slr1'` table methods and `lalr1Automaton` build them the standard way so
  that `grammarClasses` can place a grammar in that diagram. Its inclusions
  hold for grammars whose non-terminals are all reachable and productive.
- **Cost.** Canonical LR(1) automata can be large: the 29 rules of C- (66
  productions, with the for loop and `++`/`--`) give 372 states in a few tens
  of milliseconds; `maxStates` (default 5000) cuts the construction off
  with an error and `truncated`, and `trace: false` skips the steps.

### 4.5 C- compiler (`theory/cminus/`)

A compiler for C- (the language of Appendix A of the course text) that keeps
the result of every phase: characters → tokens → abstract syntax tree → symbol
tables and types → three-address code → optimized three-address code → TINY
Machine (TM) code. Two extensions of the language definition, the ones the
course's C- AST classes imply (`ForStatementNode`, `UnaryExpressionNode`), are
part of every phase: the `for` loop and the prefix operators `++` and `--`. `run.ts`, `codegen.ts` and `interpret.ts` import the
machine, its instruction type and its memory sizes from
`$lib/tools/tiny-vm/machine` (pure TypeScript); nothing else in `theory/`
imports from a tool.

```ts
// tokens.ts
interface SourceSpan extends Span {
	line: number; // 1-based, of `start`
	column: number; // 1-based, UTF-16 code units
}
interface SourceDiagnostic extends Diagnostic {
	span?: SourceSpan; // every phase sets it; Compilation.diagnostics requires it
}
// TokenType, in the course's upper-case names: ELSE FOR IF INT RETURN VOID WHILE ID NUM
// PLUS MINUS TIMES OVER LT LTE GT GTE EQ NEQ ASSIGN SEMI COMMA LPAREN RPAREN
// LBRACKET RBRACKET LBRACE RBRACE INCREMENT DECREMENT ENDFILE ERROR
interface Token {
	type: TokenType;
	lexeme: string;
	span: SourceSpan;
	value?: number; /* NUM */
}
interface Trivia {
	kind: 'whitespace' | 'comment';
	text: string;
	span: SourceSpan;
}
const KEYWORDS, SYMBOLS, TOKEN_TYPES;
function spellingOf(type: TokenType): string | null; // "while", "<="; null for ID NUM ENDFILE ERROR
function joinSpans(a: SourceSpan, b: SourceSpan): SourceSpan;

// scanner.ts
type IdentifierMode = 'letters' | 'extended'; // letter letter*  |  letter (letter | digit | _)*
function scan(
	source: string,
	opts?: { identifiers?: IdentifierMode }
): { tokens: Token[] /* ENDFILE last */; trivia: Trivia[]; diagnostics: SourceDiagnostic[] };

// ast.ts — nodes { id, span, kind, … }; ids are preorder numbers from 0 (Program).
// Kinds: Program VarDecl FunDecl Param Compound If While For Return ExprStmt
//        Assign Binary Unary Var Index Call Num. Parentheses leave no node.
// For { init, test, update: Expr | null; body; headSpan }
// Unary { op: '++' | '--'; opSpan; target: Var | Index }
type Decl = VarDecl | FunDecl;
type Stmt = Compound | If | While | For | Return | ExprStmt;
type Expr = Assign | Binary | Unary | Var | Index | Call | Num;
type AstNode = Program | Decl | Param | Stmt | Expr;
function childrenOf(node: AstNode): AstNode[];
function walk(
	root: AstNode,
	visit: (node: AstNode, depth: number, parent: AstNode | null) => void
): void;
function allNodes(root: AstNode): AstNode[]; // preorder: allNodes(program)[id].id === id
function findNode(root: AstNode, id: number): AstNode | null;
function nodeAt(root: AstNode, offset: number): AstNode | null; // innermost node at a source offset
function nodeLabel(node: AstNode): string; // "VarDecl int a[10]", "Binary +", "Unary ++", "Var x"
function astLines(root: AstNode): { id: number; depth: number; label: string; span: SourceSpan }[];
function printAst(root: AstNode, opts?: { indent?: string }): string; // one node per line
function printExpr(e: Expr): string; // C- text with the fewest parentheses

// courseAst.ts — the tree in the node classes and fields of the course's C- AST header.
type CourseClass =
	| 'ProgramNode'
	| 'FunctionDeclarationNode'
	| 'VariableDeclarationNode'
	| 'ArrayDeclarationNode'
	| 'ParameterNode'
	| 'CompoundStatementNode'
	| 'IfStatementNode'
	| 'WhileStatementNode'
	| 'ForStatementNode'
	| 'ReturnStatementNode'
	| 'ExpressionStatementNode'
	| 'AssignmentExpressionNode'
	| 'VariableExpressionNode'
	| 'SubscriptExpressionNode'
	| 'CallExpressionNode'
	| 'AdditiveExpressionNode'
	| 'MultiplicativeExpressionNode'
	| 'RelationalExpressionNode'
	| 'UnaryExpressionNode'
	| 'IntegerLiteralExpressionNode';
type CourseValue =
	| { kind: 'node'; node: CourseNode } // a pointer
	| { kind: 'list'; nodes: CourseNode[] } // a vector
	| { kind: 'null' } // nullptr
	| { kind: 'enum'; type: CourseEnum; value: string } // ValueType INT, AdditiveOperatorType PLUS, …
	| { kind: 'string'; value: string }
	| { kind: 'int'; value: number }
	| { kind: 'bool'; value: boolean }
	| { kind: 'unset'; phase: 'semantic' | 'codegen' } // set by a phase the compilation did not reach
	| { kind: 'global'; offset: number }; // framePointerOffset of a global: none; its offset from gp
interface CourseNode {
	id: number; // the engine node's id: same preorder, same span
	node: CourseClass;
	span: SourceSpan;
	fields: { name: string; value: CourseValue }[]; // the header's order, base class first
}
const COURSE_FIELDS: Record<CourseClass, readonly string[]>;
function courseAst(
	program: Program,
	opts?: { semantic?: SemanticResult | null; codegen?: CodegenResult | null }
): CourseNode;
function courseClass(node: AstNode): CourseClass;
function courseLabel(node: AstNode): string; // "FunctionDeclarationNode gcd", "AdditiveExpressionNode PLUS"
function courseChildren(node: CourseNode): { field: string; node: CourseNode }[]; // "statements[2]"
function courseAttributes(node: CourseNode): { name: string; value: CourseValue }[]; // the other fields
function courseValueText(value: CourseValue): string; // "INT", "gcd", "nullptr", "empty", "not set"
function walkCourse(root: CourseNode, visit: (node, depth, field: string | null) => void): void;
function printCourseAst(root: CourseNode, opts?: { indent?: string }): string;

// visitor.ts — the Visitor design pattern on the course tree (IVisitor and accept of the header).
type HeaderClass = CourseClass | 'Node' | 'DeclarationNode' | 'StatementNode' | 'ExpressionNode';
const BASE_CLASS: Record<HeaderClass, HeaderClass | null>; // the header's inheritance
function isA(cls: HeaderClass, type: HeaderClass): boolean; // a type* can point to a cls
const VISIT_OVERLOADS: HeaderClass[]; // IVisitor's 23 overloads, header order
const CONCRETE_CLASSES: CourseClass[]; // the 20 classes a node can have
interface ChildField {
	name: string;
	type: HeaderClass; // the pointer (element) type the header declares
	kind: 'pointer' | 'optional' | 'vector'; // optional: may be nullptr
	item?: string; // loop variable of a vector: decl, param, stmt, arg
}
const CHILD_FIELDS: Record<CourseClass, ChildField[]>; // header order
interface CodeLine {
	id: string | null;
	text: string;
} // C++ as data
const IVISITOR_CODE: CodeLine[]; // class IVisitor; each overload's line has its class as id
function acceptCode(cls: CourseClass): CodeLine[]; // void X::accept (IVisitor* visitor) { visitor->visit (this); }
function nodeSummary(node: CourseNode): string; // "FunctionDeclarationNode INT gcd", "AdditiveExpressionNode PLUS"
function withArticle(word: string): string; // "an IfStatementNode", "a StatementNode*"
const VISITOR_IDS = ['print', 'symbols', 'fold'] as const;
interface VisitorInfo {
	id: VisitorId;
	name: string; // PrintVisitor, SymbolTableVisitor, ConstantFolder
	title: string;
	summary: string;
	driver: string; // printTree, buildSymbolTable, foldConstants
	instance: string; // printer, builder, folder
	members: string[]; // names of VisitEvent.members: level | scopes.size (), functionBody, errors.size () | isConstant, value, folded.size ()
	code: CodeLine[];
}
const VISITORS: Record<VisitorId, VisitorInfo>;
type VisitorOutput =
	// records, in the order made
	| { kind: 'print'; node; level; text } // a line of PrintVisitor's out
	| { kind: 'scope'; scope; level; node: number | null } // enterScope (null: the global scope)
	| { kind: 'declare'; node: number | null; name; nodeClass; level; scope } // null: input, output
	| { kind: 'use'; node; name; declaration: number | null; level: number | null }
	| { kind: 'error'; node; message } // "y is not declared", "a is already declared in this scope"
	| { kind: 'fold'; node; op; left; right; value }; // left op right = value
interface VisitEvent {
	kind: 'accept' | 'visit' | 'line' | 'return';
	node: number;
	nodeClass: CourseClass;
	pointer: HeaderClass | null; // accept: the pointer's type; visit: the type of this (the overload)
	field: string | null; // accept, visit: "IfStatementNode::thenStatement", "CompoundStatementNode::statements[1]"
	depth: number; // the node's depth: calls of accept open below it
	lines: string[]; // ids of the lines that run (accept: the call, then its loop or null check)
	helper: string[]; // lines of a helper it runs (print, declare, use, enterScope, exitScope)
	text: string; // what it does, in words
	top: number; // event that opened the innermost open call after it; -1: none
	below: number; // accept, visit: event that opened the call under this one
	members: string[]; // the visitor's member variables after it
	locals: VisitorValue[]; // locals of the innermost visit method after it ({ name, value })
	output: number; // records of VisitTrace.output made by then
	scopes: number[]; // SymbolTableVisitor: the open scopes
}
interface VisitTrace {
	visitor: VisitorId;
	events: VisitEvent[];
	output: VisitorOutput[];
	initial: number; // records before the first event
	members: string[]; // before the first event
	truncated: boolean;
}
const DEFAULT_MAX_EVENTS = 200_000;
function traceVisitor(
	tree: CourseNode,
	visitor: VisitorId,
	opts?: { maxEvents?: number }
): VisitTrace;
function printedText(trace: VisitTrace, through?: number): string; // PrintVisitor's out
function nestLevels(trace: VisitTrace): Map<number, number>; // SymbolTableVisitor: declaration node → nestLevel

// parser.ts — predictive recursive descent, one function per non-terminal of CMINUS_EBNF.
const CMINUS_BNF: string; // the 29 rules (16 and 26 with the extensions), readable by parseGrammar
const CMINUS_EBNF: string; // the grammar the parser follows, readable by parseEbnf
const MAX_NESTING = 200, // statements and parenthesized expressions
	MAX_TREE_DEPTH = 500, // levels of the tree; a + a + a + … is a level per operator
	MAX_SYNTAX_ERRORS = 50;
interface ParseResult {
	program: Program; // what parsed; a statement or declaration with a syntax error is left out
	diagnostics: SourceDiagnostic[];
	ok: boolean;
}
function parse(tokens: readonly Token[]): ParseResult;
function parseSource(source: string, opts?: { identifiers?: IdentifierMode }): ParseResult;

// semantic.ts
type CType =
	| { kind: 'int' }
	| { kind: 'void' }
	| { kind: 'array' }
	| { kind: 'error' }
	| { kind: 'function'; returns: 'int' | 'void'; params: ('int' | 'array')[] };
function typeText(t: CType): string; // "int", "int[]", "(int, int[]) → int", "error"
interface SymbolInfo {
	id: number;
	name: string;
	kind: 'variable' | 'array' | 'function' | 'parameter' | 'array-parameter';
	type: CType;
	scope: number; // id of the declaring scope
	depth: number; // 0 global, 1 function, 2+ nested blocks
	declSpan: SourceSpan | null; // null for input and output
	node: number | null;
	uses: SourceSpan[];
	size: number | null; // arrays
	params: { name: string; type: 'int' | 'array' }[] | null; // functions
	builtin: boolean;
	location: { base: 'gp' | 'fp'; offset: number } | null; // null for functions
}
interface Scope {
	id: number;
	kind: 'global' | 'function' | 'block';
	name: string; // "global", "gcd", "main.1", "main.1.2"
	depth: number;
	parent: number | null;
	children: number[];
	symbols: number[];
	function: number | null;
	node: number | null;
	span: SourceSpan | null;
}
interface FunctionInfo {
	name: string;
	symbol: number;
	node: number;
	scope: number;
	returns: 'int' | 'void';
	params: number[];
	locals: number[]; // every local, nested blocks included
	frameSize: number; // cells before the temporaries
}
interface SemanticResult {
	symbols: SymbolInfo[]; // input and output first
	scopes: Scope[]; // scopes[0] is global
	functions: FunctionInfo[];
	types: Map<number, CType>; // expression node id → type
	refs: Map<number, number>; // Var/Index/Call and VarDecl/Param/FunDecl node id → symbol id
	globalsSize: number;
	diagnostics: SourceDiagnostic[];
	ok: boolean; // no error (warnings allowed)
}
function analyze(program: Program): SemanticResult; // for a tree without syntax errors
function visibleSymbols(result: SemanticResult, scopeId: number): SymbolInfo[];

// ir.ts — quads in the layout of the phases tool: `#5`, `t1`, `L1`, `_`.
// QuadOp: + - * / < <= > >= == != := =[] []= param call return label goto if_false begin end
type Operand =
	| { kind: 'const'; value: number }
	| { kind: 'var'; name: string; symbol: number }
	| { kind: 'temp'; name: string }
	| { kind: 'label'; name: string }
	| { kind: 'function'; name: string; symbol: number }
	| { kind: 'count'; value: number };
interface Quad {
	id: number; // index in the generated code; kept by the optimizer
	op: QuadOp;
	arg1: Operand | null;
	arg2: Operand | null;
	result: Operand | null;
	node: number | null;
	span: SourceSpan | null;
	changed?: ('op' | 'arg1' | 'arg2' | 'result')[]; // optimized code only
}
interface IrProgram {
	quads: Quad[];
	functions: {
		name: string;
		symbol: number;
		from: number;
		to: number;
		names: Map<number, string>;
	}[];
}
function generateIr(program: Program, semantic: SemanticResult): IrProgram;
function quadColumns(q: Quad): [string, string, string, string];
function formatQuad(q: Quad): string; // "+ x #1 t1"
function quadText(q: Quad): string; // "t1 := x + 1", "a[i] := t2", "L1:"
function printQuads(quads: readonly Quad[]): string; // four aligned columns
function printCode(quads: readonly Quad[]): string; // one-line forms, labels at the margin
function operandText(o: Operand | null): string;
function sameOperand(a: Operand | null, b: Operand | null): boolean;
function temporariesOf(quads: readonly Quad[]): string[];
function functionRanges(quads: readonly Quad[]): { name; symbol; from; to }[];

// optimize.ts
// OptimizePass: constant copy fold identity branch retarget dead-temp jump label keep
interface OptimizeLogEntry {
	pass: OptimizePass;
	round: number;
	function: string;
	quad: number; // Quad.id
	before: string;
	after: string | null; // null: removed
	text: string;
}
function optimize(
	ir: IrProgram,
	semantic: SemanticResult
): { program: IrProgram; log: OptimizeLogEntry[]; rounds: number; removed: number[] };
function basicBlocks(quads: readonly Quad[]): { from: number; to: number }[];
function isLeader(quads: readonly Quad[], i: number): boolean;

// codegen.ts
interface TmInstruction {
	addr: number;
	instr: Instruction; // tiny-vm: { op, a1, a2, a3 }
	comment: string;
	quad: number | null; // index in the quads the code was generated from
	span: SourceSpan | null;
	function: string | null;
	header: string[]; // comment lines above it in the listing
	line: number; // 1-based line in the listing
	origin: number; // address before the peephole pass
}
interface TmCode {
	instructions: TmInstruction[];
	listing: string; // parseTM reads it back
	entries: Map<string, number>;
	haltAddress: number;
	negativeSubscriptAddress: number;
}
interface FrameLayout {
	function: string;
	size: number;
	slots: { name: string; kind: SlotKind; offset: number; size: number; symbol: number | null }[];
}
interface CodegenResult {
	code: TmCode; // straight from the quads; may be longer than instruction memory (isLoadable)
	peephole: {
		code: TmCode; // the code to run
		changes: {
			rule: 'store-load' | 'jump-to-next';
			addr: number;
			instruction: string;
			text: string;
		}[];
	};
	globals: { size: number; slots: { name; kind; offset; address; size; symbol }[] };
	frames: FrameLayout[]; // input, output, then the program's functions
	diagnostics: SourceDiagnostic[]; // what does not fit the machine, each with a span
	ok: boolean;
}
function generateCode(ir: IrProgram, semantic: SemanticResult): CodegenResult;
function formatListing(instructions: readonly TmInstruction[], trailer?: readonly string[]): string;

// run.ts, interpret.ts
type StopReason =
	| 'halted'
	| 'input-exhausted'
	| 'step-budget'
	| 'memory-error'
	| 'zero-divide'
	| 'negative-subscript'
	| 'subscript-out-of-range' /* interpreter only */;
function runTM(
	code: TmCode,
	inputs: readonly number[],
	opts?: { maxSteps?: number } // default DEFAULT_STEP_BUDGET = 1 000 000 instructions
): { outputs: number[]; stop: StopReason; steps: number; pc: number | null; machine: Machine };
function isLoadable(code: TmCode): boolean; // fits in instruction memory: runTM runs only such code
function instructionMemory(code: TmCode): InstructionMemory;
function interpret(
	program: Program,
	semantic: SemanticResult,
	inputs: readonly number[],
	opts?: { maxSteps?: number; maxCallDepth?: number } // defaults 1 000 000 and 512
): {
	outputs: number[];
	stop: StopReason;
	steps: number;
	node: number | null; // where it stopped; main when the program does not fit before it starts
	span: SourceSpan | null;
};

// compile.ts
type Phase = 'scanner' | 'parser' | 'semantic' | 'ir' | 'optimizer' | 'codegen';
interface Compilation {
	source: string;
	options: { identifiers: IdentifierMode; optimize: boolean };
	scan: ScanResult;
	parse: ParseResult | null;
	semantic: SemanticResult | null;
	ir: IrProgram | null;
	optimized: OptimizeResult | null; // null when the optimizer is off
	codegen: CodegenResult | null;
	stoppedAt: Phase | null;
	diagnostics: PhaseDiagnostic[]; // SourceDiagnostic & { phase: Phase; span: SourceSpan }
}
function compile(
	source: string,
	opts?: { identifiers?: IdentifierMode; optimize?: boolean } // defaults 'letters', true
): Compilation;
function codeQuads(c: Compilation): IrProgram | null; // the quads the code came from
function finalCode(c: Compilation): TmCode | null; // null unless the program compiled
function codeBeforePeephole(c: Compilation): TmCode | null; // codegen.code when it can run too
function runCompilation(c, inputs, opts?): RunResult | null;
function interpretCompilation(c, inputs, opts?): InterpretResult | null;

// runtime.ts — AC AC1 FP GP PC, registerName, frame offsets, INT_MIN, INT_MAX,
// arith(op, a, b) (null for a division by zero) and compare(op, a, b).
// samples.ts — SAMPLES (counting-sort uses for, ++ and --), sampleById, UNDECLARED_SOURCE.
```

- **Phases stop at the first error.** `compile` fills the results in order and
  leaves every phase after an error `null`; `stoppedAt` names the phase.
  Warnings (an int function that may reach its end without a return) do not
  stop it. The one exception to "later phases are null": when the code or its
  data does not fit the machine, `stoppedAt` is `'codegen'` and `codegen` is
  still there to show (`finalCode` is `null`). Every entry of
  `Compilation.diagnostics` has a span.
- **Fitting the machine.** The code generator reports three things, as
  errors. The code after the peephole pass is longer than the 1024
  instruction cells (span: the name of main). The global variables and the
  record of one function, temporaries included, are more than the 1024 data
  cells (span: the name of the function). A function is called, and on the
  shortest chain of calls from main to it the global variables and the
  records on the stack are more than the data cells (span: the call that
  ends the chain; the message lists the records; one report per function).
  Recursion is not counted, so a program that compiles can still run out of
  stack: `memory-error`. `codegen.code`, from before the peephole pass, may be
  longer than instruction memory in a program that compiles; `runTM` does not
  run such code (`memory-error`, 0 steps, `pc: null`). `isLoadable(code)`
  tells, and `codeBeforePeephole(c)` is that code only when it can run.
- **Scanner.** Maximal munch; a reserved word wins over ID (`for` included).
  `++` is INCREMENT and `--` DECREMENT, so `a+++b` is ID INCREMENT PLUS ID,
  while `a+ +b` is still ID PLUS PLUS ID. An illegal
  character and a `!` without `=` are one ERROR token each; a comment that is
  never closed is one ERROR token to the end of the text (and no trivia
  entry). Tokens and trivia together cover the whole text.
- **Parser.** The EBNF is the BNF with left recursion written as repetition.
  Three choices take more than one token: a declaration is a variable or a
  function by the token after `type-specifier ID`; `void` alone is the empty
  parameter list; for `expression` the parser reads a var (or call) and then
  looks for `=`, and without one hands what it read to `simple-expression` as
  its first factor (nothing is rewound). Recovery is panic mode: the statement
  or declaration is dropped, tokens are skipped through the next `;` or up to
  a `}`. `a < b < c`, an assignment whose left side is not a var, and `()`
  for a parameter list are reported without dropping anything. Nesting
  deeper than `MAX_NESTING`, a tree deeper than `MAX_TREE_DEPTH` and more
  than `MAX_SYNTAX_ERRORS` errors end the parse, so every later walk of the
  tree may recurse (and a `Compilation` can be cloned). These are limits of
  the parser, not of the grammar: `a + b + c` is a level of the tree per
  operator, so a flat expression of about 500 operators in a row is refused,
  with a message that calls it too long rather than nested. Within the
  limits the parser accepts exactly the token strings that `CMINUS_BNF`
  derives (a spec checks it with `recognizes` on mutated programs and random
  token strings, with and without `for`, `++` and `--`).
- **Extensions: grammar.** Rule 16 is
  `iteration-stmt → while ( expression ) statement | for ( expression-stmt expression-stmt ) statement | for ( expression-stmt expression-stmt expression ) statement`
  (in the EBNF `for ( [ expression ] ; [ expression ] ; [ expression ] ) statement`;
  the initializer and the condition are each an `expression-stmt`, with its
  `;`, and the update is an optional `expression`, which keeps the BNF at 29
  rules), and
  rule 26 is `factor → ( expression ) | var | call | NUM | "++" var | "--" var`.
  The tokens are FOR, INCREMENT and DECREMENT. The operators are prefix
  only: a var followed by `++` or `--` (`i++`) is a syntax error whose
  message suggests the prefix form ("write ++i, not i++"); `++` before
  anything but a var (a number, a parenthesis, a call) is an error too, and
  `++i = 1` is reported as a left side of `=` that is not a var. A
  declaration as the initializer (`for (int i = 0; …)`) is a syntax error
  that says where C- declares variables ("declare i there and write
  for (i = …; …)"). A syntax error in a for head skips to its `)` before the
  statement is dropped, so the head gives one message.
- **Extensions: meaning.** `for (e1; e2; e3) s` evaluates `e1` once, tests
  `e2` before every round (a missing `e2` is true, so the loop ends only by
  `return`), and evaluates `e3` after `s`. The analyzer checks `e2` as a
  condition and `e1`, `e3` as expression statements (an array or a function
  name is an error, a void call is not); a for loop never counts as
  returning. `++v` / `--v` adds or subtracts 1 (32-bit wrap-around), stores
  the result in `v` and has it as its value; `v` follows the rule of the
  left side of `=` (an int variable or parameter, or an array element; a
  whole array or a function is an error: "Cannot increment the array a:
  increment an element, as in ++a[0]."). Three-address code: `e1 · label L1
· e2 → t · if_false t _ L2 · s · e3 · goto _ _ L1 · label L2` (no
  `if_false` and no `L2` without `e2`; the jumps and labels carry the head's
  span and the For node, as those of `while` do), `++x` is the one quad
  `+ x #1 x` (its value is `x`), and `--a[i]` is
  `=[] a i t1 · - t1 #1 t2 · []= t2 i a` with the subscript computed once
  (its value is `t2`). For the order of evaluation a `++` or `--` of a
  variable counts as an assignment to it, so `x + ++x` copies `x` first. The
  optimizer and the code generator need nothing new; the interpreter runs
  the loop and the operators itself, and a spec compares it with the TM code
  on random programs that use them.
- **Course AST.** `courseAst` maps the tree, node for node, to the classes and
  fields of the course's C- AST header: Program → ProgramNode (declarations),
  FunDecl → FunctionDeclarationNode (valueType, identifier, nestLevel,
  parameters, functionBody), VarDecl → VariableDeclarationNode (valueType,
  identifier, nestLevel, framePointerOffset) or ArrayDeclarationNode (the
  same, then size), Param → ParameterNode (valueType, identifier, nestLevel,
  isArray, framePointerOffset), Compound → CompoundStatementNode
  (localDeclarations, statements), If → IfStatementNode
  (conditionalExpression, thenStatement, elseStatement), While →
  WhileStatementNode (conditionalExpression, body), For → ForStatementNode
  (initializer, condition, updater, body), Return → ReturnStatementNode
  (expression), ExprStmt → ExpressionStatementNode (expression), Assign →
  AssignmentExpressionNode (variable, expression), Var →
  VariableExpressionNode (identifier), Index → SubscriptExpressionNode
  (identifier, index), Call → CallExpressionNode (identifier, arguments),
  Binary → AdditiveExpressionNode (addOperator PLUS/MINUS, left, right),
  MultiplicativeExpressionNode (multOperator TIMES/DIVIDE, left, right) or
  RelationalExpressionNode (relationalOperator LT/LTE/GT/GTE/EQ/NEQ, left,
  right), Unary → UnaryExpressionNode (unaryOperator INCREMENT/DECREMENT,
  variable), Num → IntegerLiteralExpressionNode (value). ValueType is VOID or
  INT for a return type, a variable and a parameter, and ARRAY for an int
  array declaration or array parameter (a `void` one keeps VOID; the
  analyzer rejects it). A missing optional part is `nullptr`. The engine
  keeps its own short kinds, which every phase and spec uses; the mapping is
  pure and keeps ids, spans and preorder, so the selection carries over
  unchanged. Two fields are set by later phases: `nestLevel` (the depth of
  the declaring scope: 0 global, 1 the parameters and the top-level locals of
  a function, 2 and up nested blocks) once the semantic analyzer has built
  the symbol table, and `framePointerOffset` (the offset from fp the TM code
  generator gives a local or a parameter, of element 0 for an array) once
  code generation ran. The header declares framePointerOffset on
  VariableDeclarationNode only; its comment places parameters at fp offsets
  too, so ParameterNode carries it here as well. A global variable has no
  frame offset: its value is `global`, with its offset from gp. Until a
  compilation reaches the phase, the field is `unset`. The C- Compiler's
  Syntax tree tab (and the typed tree of its Semantics tab) shows this tree,
  one row per node: the field that holds it, its class and its other fields;
  its drawings label nodes with `courseLabel`.
- **Visitors.** The header declares `IVisitor` with a `visit` overload per
  class (the three abstract bases included) and `Node::accept (IVisitor*)`,
  which every class defines as `visitor->visit (this)`. `visitor.ts` holds
  three visitors written for the site in the header's style (`struct X :
IVisitor`, `void visit (XNode* node) override`, `node->field->accept
(this)`, a driver function that runs `program->accept (&visitor)`), as
  `CodeLine`s whose ids the events name: `X.sig` and `X.end` for the
  signature and closing brace of the visit method of class X, `X.field` for
  the accept call of a child field (`X.field.if` its null check,
  `X.field.for` its loop), `main.accept` for the driver's call. Every
  visitor visits every node, the children of a node field by field in the
  header's order, so the visit events are the preorder of `walkCourse`; a
  null pointer and an empty vector are a step of their own ("node->elseStatement
  is nullptr: nothing to visit."). `PrintVisitor` prints a line per node,
  `nodeSummary` indented two spaces per level. `SymbolTableVisitor` keeps a
  `map<string, DeclarationNode*>` per open scope (the global one starts with
  `input` and `output`), sets `nestLevel` to the number of open scopes less
  one, opens a scope per function (its parameters) and per nested block (a
  function body stays in the scope of its parameters, through the flag
  `functionBody`), and reports a name used outside every open scope and a
  name declared again in its scope; its `nestLevel`s, scopes and lookups are
  the semantic analyzer's (a spec checks them on every sample program).
  `ConstantFolder` keeps `isConstant` and `value` for the expression just
  visited, keeps the left operand in the locals `leftConstant` and `left`
  while it visits the right one, and records `left op right = value` for an
  operator node whose operands are constants (32-bit wrap-around, as the
  optimizer; a division by 0 is not folded). `value` is an `int`, as
  `node->value` is: a literal too large for one (the semantic analyzer
  reports it) is loaded wrapped around at 32 bits, and its step says so
  (`4294967296 + 1` folds as `0 + 1 = 1`). A trace has an event per accept
  call, per visit call (the two dispatches: the accept event names the
  pointer type it calls through, the visit event the overload the type of
  `this` picks), per stretch of lines between calls, and per return; each
  carries the visitor's members after it, the locals of the innermost
  visit, the number of output records made, and `top` / `below` links from
  which the call stack at any step follows. A trace is linear in the size
  of the tree (about 10–20 ms and 27 000 events for a program of
  `MAX_SOURCE` characters, less than a structured clone of it takes), so the
  C- Compiler's Visitor tab computes it on the page, once per program and
  visitor, from the parser's tree (`courseAst` without the later phases).
  The tab needs a program the parser accepted; it shows the scanner's or the
  parser's diagnostics otherwise. Its view helpers are in
  `tools/cminus/visitor-view.ts`. A node picked in its tree moves the run to
  the node's visit; a frame of its call stack or a line number of its output
  selects the node in the source and leaves the run at its step
  (`selectionKey` tells the tab's own selection from one made elsewhere,
  which moves the run to the visit of its first node, `selectionStep`). A
  tree of more than `ROW_LIMIT` nodes lists a window of `ROW_LIMIT` rows
  around the current node (`rowWindow`, moving half the limit at a time)
  until "List all". The preset "Constant expressions" opens the tab with
  `ConstantFolder` (`CminusPresetValue.visitor`).
- **Semantic analyzer.** Errors: undeclared name (once per use; the
  expression gets the type `error`, which is accepted everywhere, so one
  mistake gives one message); redeclaration in a scope (`input` and `output`
  are in the global scope); void variable or parameter; main missing, not
  last, or not `void main(void)`; a call of something that is not a function;
  wrong number of arguments; an array where an int parameter is and the
  reverse; an array, a void call or a function name where an int is needed
  (operand, condition, right side of `=`, returned value, subscript,
  statement); indexing something that is not an array; assigning to an array
  or a function; `return` with a value in a void function and without one in
  an int function; a number or array size that does not fit in 32 bits; an
  array of size 0. Diagnostics come in source order.
- **Three-address code.** Evaluation is left to right. Where a later operand
  can change a variable an earlier operand named (an assignment to it, or for
  a global any call), the earlier value is first copied to a temporary. The
  `param` quads of a call directly precede it: every argument is computed
  first. Temporaries are numbered per function, labels through the program.
  In quad text a variable has its source name, except that the local of a
  nested block that hides or repeats another name is `x.2`, `x.3`, …, and so
  is a variable spelled like a temporary or a label (`t1.2`, `L1.2`; only
  `extended` identifiers can be); the operand's `symbol` is what identifies
  it.
- **Optimizer.** Passes: constant and copy propagation, folding (32-bit
  wrap-around; never a division by zero), the identities `x + 0`, `0 + x`,
  `x − 0`, `x * 1`, `1 * x`, `x / 1`, `x * 0`, `0 * x`, and `if_false` on a
  constant, all within a basic block; then `t := a op b · x := t` becomes
  `x := a op b` when t has no other use, unused temporaries go, and so do
  jumps to the next quad and labels nothing jumps to. Rounds repeat until
  nothing changes. A call, a division whose divisor may be zero and an array
  read whose subscript may be negative are never removed (of an unused call
  only the result is dropped), so the optimized program stops where the
  original does. Unreachable code is left in place.
- **Run-time conventions** (the header of `runtime.ts` has the full text).
  ac = 0, ac1 = 1, fp = 5, gp = 6, pc = 7. Globals start at `0(gp)` (gp is
  1023, read from dMem[0]) and go down; activation records lie below them and
  grow toward address 0: `0(fp)` the caller's fp, `-1(fp)` the return address,
  then parameters, locals, temporaries. Element 0 of an array has the lowest
  address; an array parameter holds the address of element 0. Code: the
  prelude (0–4), `HALT` (5, main returns here), a second `HALT` (6, the target
  of a negative subscript), `input` (7), `output` (10), then the functions.
  Every quad is translated on its own through ac and ac1; jumps are
  pc-relative. Ordering comparisons test the signs before subtracting, so
  they are exact for every pair of 32-bit values.
- **Agreement.** `interpret` and the TM code print the same and stop for the
  same reason, with the optimizer on or off and before or after the peephole
  pass; specs check it on the sample programs and on random programs. Outside
  that agreement, because the language leaves them undefined: reading a local
  variable before assigning it and the value of an int function that ends
  without `return` (the interpreter gives 0, the machine whatever the cell or
  ac holds), a subscript past the end of an array (the interpreter stops with
  `subscript-out-of-range`, compiled code reads or writes the cell that is
  there), and running out of memory. The machine has 1024 data cells for the
  globals and every record on the stack, temporaries included. The
  interpreter keeps no such count. It stops with `memory-error` in three
  cases: the global variables and one record without temporaries (of main
  at the start, of a function at its call) are more than 1024 cells, which
  the code generator refuses as well; calls nest more than 512 deep, which
  is more records than the machine holds; the JavaScript stack gives out
  first (deep recursion through deeply nested statements). It gives a
  variable its storage when the variable is first used, and no array larger
  than the machine's memory ever gets any, so a run costs time and memory in
  proportion to its steps, whatever sizes the program declares.
- **Plain data.** A `Compilation` holds objects, arrays and Maps only, so it
  survives a structured clone (§5.4).

### 4.6 Bison grammar files and syntax-directed translation (`theory/bison/`)

```ts
// types.ts
type Value = { kind: 'int'; value } | { kind: 'real'; value } | { kind: 'char'; value }
  | { kind: 'string'; value } | { kind: 'node'; id; name; args: Value[] }
  | { kind: 'symbolic'; text; prec } | { kind: 'stream'; name } | { kind: 'unset' };
UNSET
interface ActionCode { code; span; start; statements: Stmt[] | null; unread: string | null;
  refs: DollarRef[]; setsResult }
interface BisonRule { id /* bison: id + 1 */; lhs; rhs; rhsSpans; action: ActionCode | null;
  midrule: { parent; position } | null; prec; span; lhsSpan; empty }
interface BisonSymbol { name; kind: 'token' | 'nonterminal'; literal; type; number; span; midrule }
interface BisonSpec { prologue; union: { fields: UnionField[]; span } | null; symbols; precedence:
  PrecedenceLine[] /* level 1 lowest */; start; params: ParseParam[]; expect: { sr; rr };
  rules /* bison's order */; epilogue; grammar: Grammar /* production ids = rule ids */ }
interface BisonRead { spec: BisonSpec | null; diagnostics }

// reader.ts
scanBison(text): { tokens: YyToken[]; diagnostics }    // the editor's highlighter uses it
readBison(text): BisonRead
ruleText(rule)                     // `exp: exp '+' term`, `@1: %empty`
charLiteralName(c), stringLiteralName(s)

// code.ts
readAction(code, start, params?): ActionRead   // { statements | null, unread, unreadSpan, refs,
                                               //   setsResult, diagnostics }

// interpret.ts
runAction(statements, ctx: ActionContext): ActionRun   // { result, effects, diagnostics, failed }
type Effect = output | lookup | insert | call | param | node   // each with its span
formatValue(v), formatReal(x), formatNode(v), printf(format, args, warn)
DEFAULT_NODE_LIMIT = 20_000, DEFAULT_OUTPUT_LIMIT = 100_000, SYMBOLIC_LIMIT = 160

// scan.ts
interface TokenClasses { number: string | null; identifier: string | null }
defaultClasses(spec), classCandidates(spec), scannerRules(spec, classes): ScanRule[]
scanInput(spec, classes, text): { tokens: InputToken[]; diagnostics }   // InputToken: name, lexeme,
                                                                        // value (yylval), span, rule
MAX_INPUT_TOKENS = 2000

// parser.ts
buildParser(spec, { maxStates? }): BisonParser   // { spec, automaton, table, conflicts:
                                                 //   ConflictReport[], unresolved: { sr, rr },
                                                 //   summary, diagnostics }
interface ConflictReport { states; token; kind; items: [string, string]; rules; chosen;
  chosenRule; by: 'precedence' | 'default'; text }
bisonTable(automaton, spec), settleAll(…), bisonItem(aug, item), tokenName(t)
END_NAME = '$end', ACCEPT_NAME = '$accept'

// translate.ts
translate(parser, tokens, { symbols?, maxSteps? }): Translation
interface Translation { tokens; steps: TranslationStep[]; outcome: 'accept' | 'error' | 'limit';
  value; params; symbols; output: OutputChunk[]; tree: ParseNode | null; diagnostics }
interface TranslationStep { kind: 'shift' | 'reduce' | 'accept' | 'error' | 'limit';
  stack: StackCell[] /* before the step, bottom first */; next; lookup: { state; token };
  shift; rule; goto; refs: { cell; n }[] /* $n → stack cell */; result;
  source: 'action' | 'default' | 'empty' | 'unread' | null; effects; diagnostics; failed; text;
  symbols | null; params | null /* after the step, when it changed them */ }
readSymbolTable(text)              // `name = value` lines: numbers, 'c', "s"
symbolsAt(t, i, initial), paramsAt(t, i), outputAt(t, i), resultText(step)
TRACE_CELL_BUDGET = 1_000_000

// tree.ts
valueTree(v, maxNodes = MAX_TREE_NODES /* 400 */): { tree: ParseNode; nodes; truncated } | null
treeText(tree)                     // `If(E1, If(E2, S1, S2))`; leafText(v)

// lecture.ts
lectureForm(spec): { grammar /* lecture notation */; precedence /* bison lines */; names }
lectureTokens(form, tokenNames)    // `ID + NUM`
```

- **The grammar file** (slides 2–11): the prologue `%{ … %}`, the declarations
  (`%token` with types and aliases, `%type`, `%union`, `%left`, `%right`,
  `%nonassoc`, `%start`, `%parse-param`, `%expect`, `%expect-rr`;
  `%precedence`, `%glr-parser`, `%define api.value.type` and other
  directives get a warning that they are not read), `%%`, the rules
  (alternatives, `%empty`, `%prec`, character and string literals, actions at
  the end and in the middle), and the epilogue. Tokens are numbered as bison
  numbers them: a character literal by its code, named tokens from 258 in
  order of declaration. The checks use bison's wording where bison has one: a
  symbol used but not defined as a token and with no rules, a rule for a
  token, `$n` out of range, `$$` or `$n` without a declared type when there
  is a `%union`, a type clash on a default action, a start symbol that derives
  no sentence. Every diagnostic has the span of the text it is about.
- **Actions** are read as C expression statements: constants, `$$`, `$n`,
  `$<type>n`, names, member calls (`symTable.lookup ($1)`),
  `new Name (args)`, arithmetic, comparisons, `&& || !`, `?:`, `<<` to
  `cout`/`cerr`, and assignment to `$$` or a `%parse-param` variable. Code
  with anything else (`if`, loops, declarations, `++`) is shown but not run.
  The step says why, and `$$ = $1` as bison's default. ints are 32 bits
  (wrapping, with a note), division truncates, and doubles follow C.
  `lookup`/`insert` use the page's symbol table. `printf`, `puts`,
  `putchar` and `cout <<` write output. A call the interpreter does not know
  gives a symbolic value written as code. An error in an action stops that
  action, and the parse goes on.
- **The scanner** (slide 11) is made from the grammar file's tokens. A
  character literal matches its character, a string literal or alias its
  string, and a named token its name in lower case (`IF` by `if`). The
  number token (`[0-9]+`, or with a fraction when its type is a double) sets
  yylval with `atoi`/`atof`. The identifier token sets yylval with `strdup`.
  Which tokens these are is chosen by name (NUM, INT, … / ID, NAME, …) and by
  the `%union` type, and the page can change it. The longest match wins, and
  on a tie a literal or keyword beats a number or identifier. White space is
  skipped unless the grammar uses it as a literal.
- **The parser** is the canonical LR(1) table of `theory/grammar` (the state
  numbers of LR(1) Parser Builder). Shift/reduce conflicts are settled with
  the precedence lines (a later line binds tighter, and a rule's precedence is
  its last token's or its `%prec` token's). What is left is settled by
  bison's defaults: shift, and the rule written first for reduce/reduce
  (slides 12–14). `summary` counts the conflicts left in bison's LALR(1)
  table, as bison reports them: `warning: 1 shift/reduce conflict
[-Wconflicts-sr]`, or with `%expect n` and a different count
  `error: shift/reduce conflicts: 2 found, 1 expected` (and with `%expect`
  alone, reduce/reduce conflicts are expected to be 0). The page cap is
  `MAX_STATES = 2000` LR(1) states.
- **The translation** (slides 7–10): a value stack beside the parse stack.
  bison sets `$$ = $1` before the action runs, and an empty rule without an
  action leaves `$$` unset. The action of `$@N` reads the values below it
  on the stack. A syntax error ends the run as `yyparse` does, with no error
  recovery. Caps: `DEFAULT_PARSE_STEPS` steps, `TRACE_CELL_BUDGET` stack cells
  over the trace, `DEFAULT_NODE_LIMIT` nodes, `DEFAULT_OUTPUT_LIMIT`
  characters of output, and `MAX_INPUT_TOKENS` tokens. Each cap that is hit
  is reported as a diagnostic.
- **Golden specs**: Calculator.yy gives 11 on `x + 2 * (y - 1)` with x = 3,
  y = 5 (slides 10–11). The mid-rule example numbers the action `@1` and
  prints `$1 = 4, $2 = 40, $3 = 2` (slide 9). Slide 12 gives
  `Plus(X, Plus(X, X))`, and with `%left '+'` it gives `Plus(Plus(X, X), X)`.
  Slide 13 reduces X to A. Slide 14 gives `If(E1, If(E2, S1, S2))`. The
  precedence example (slide 4) gives
  `Minus(Plus(Power(Negate(2), Power(3, 2)), 4), 1)`.

### 4.7 Symbol tables and semantic analysis (`theory/scope/`)

The analyzer of Semantic Analysis and Symbol Tables: phase 1 walks the tree,
processes the declarations (VarDecl, FunDecl, ParamDecl; slides 6–7) into the
symbol table and links each use (VarExpr, CallExpr) to its declaration; phase 2
type-checks (slides 38–41). Both symbol-table implementations run side by side
and the trace holds both after every step. Every user-input problem is a
`Diagnostic` with a span; nothing throws.

```ts
// syntax.ts
type TokenKind = 'id' | 'keyword' | 'int' | 'double' | 'string' | 'char' | 'punct' | 'ellipsis' | 'eof';
interface Token { kind; text; span: Span; value?: number | string }
TYPE_NAMES = ['int', 'double', 'float', 'char', 'bool', 'String', 'void']; KEYWORDS; isTypeName(s)
span(start, end); lineOf(source, offset)            // 1-based line
scan(source): { tokens; comments: Span[]; diagnostics }
// // and /* */ comments; `...` and `…` are one token (the slides' placeholder); errors for an
// unknown character, an unclosed string, char or comment, a multi-character char, `3abc`.

// ast.ts — every node has `id` (preorder, numbered after the parse) and `span`
Program { decls: TopDecl[]; nodeCount }   TopDecl = ClassDecl | FunDecl | VarDeclList
FunDecl { returnType: TypeRef; name; nameSpan; params: ParamDecl[]; body: Block }
ParamDecl { type; name; nameSpan; array }   VarDeclList { type; decls: VarDecl[] }
VarDecl { type; name; nameSpan; size: number | null; array; init: Expr | null }
ClassDecl { name; nameSpan; members: (VarDeclList | FunDecl)[] }
Stmt = Block | VarDeclList | FunDecl /* nested, slide 33 */ | IfStmt | WhileStmt | ReturnStmt
     | BreakStmt | ContinueStmt | GotoStmt | LabeledStmt | ExprStmt | SkipStmt /* ... */ | EmptyStmt
Expr = IntLit | DoubleLit | StringLit | CharLit | BoolLit | VarExpr | CallExpr | BinaryExpr
     | UnaryExpr | AssignExpr | IndexExpr | MemberExpr (. and ->) | SkipExpr /* ... */
nodeText(source, node)

// parse.ts
MAX_NESTING = 200; MAX_SYNTAX_ERRORS = 25
parseProgram(source): { program: Program | null /* null with syntax errors */; partial: Program;
                        diagnostics; comments; tokens }
childrenOf(node): Node[]
// Recursive descent with panic-mode recovery at ; and }. `id id` starts a declaration; a class
// name declared anywhere in the program is a type (`Foo is not a type: no class Foo is declared.`).
// Precedence: = (right) < || < && < == != < < <= > >= < + - < * / % < unary - + ! < postfix () [] . ->

// types.ts
type Type = prim(int | double | float | char | bool | String | void) | pointer | array(size?)
          | function { params; ret; variadic } | class | any /* `...` */ | error /* reported */
printType(t)      // int, char*, int[3], (int, int) → void, int → void, () → void, (String, ...) → int
typeEquals, isOpen (any/error: every check passes), isNumeric(t, rules), isIntegral, widen
type Rules = 'c' | 'java'
convert(from, to, rules): { ok: true; how: 'same' | 'open' | 'widen' | 'narrow' | 'decay'
                          | 'string' | 'bool' } | { ok: false }
// int → double widens; double → int narrows in C/C++ only (slide 39); bool mixes with numbers in
// C/C++ only; an array decays to a pointer; a string literal (String) goes to char*.

// symtab.ts
type NameKind = 'variable' | 'parameter' | 'function' | 'class' | 'field' | 'method';   // slide 9
type Namespace = 'name' | 'variable' | 'method' | 'type'
namespaceOf(kind, rules)   // C-: one namespace (slide 20); Java: variables, methods, types (slide 10)
interface Entry { name; type; level; decl /* node id */; kind; namespace }
entryText(e)   // `x: int, 2`        itemText(e)   // `int, 2`
interface TableState {
	level: number;                          // −1 before the global scope is entered
	list: Entry[][];                        // Method 1: list[0] = front (level 0), last = back
	hash: { name; items: Entry[] }[];       // Method 2: innermost declaration first
}
class ListOfTables  // Method 1 (slides 25–30): enter() adds a table at the back; lookupLast(name, ns);
                    // lookup(name, ns, downTo?) → { found, probes: { level, found }[] } (back to front);
                    // insert(e); exit() → the removed table's entries; snapshot()
class TableOfLists  // Method 2 (slides 31–37): enter() only counts; first(name, ns); insert(e) at the
                    // front of the name's list; exit() → { scanned, removed, emptied }; snapshot()

// resolve.ts — phase 1
MAX_STEPS = 4000
type DeclNodeClass = 'VarDecl' | 'ParamDecl' | 'FunDecl' | 'ClassDecl'; type UseNodeClass = 'VarExpr' | 'CallExpr'
BUILTINS: print (any arguments → void, slide 16), printf ((String, ...) → int, slide 4)
interface ScopeInfo { id; kind: 'global' | 'function' | 'class' | 'block'; name; owner: 'while' | 'if'
                      | 'else' | null; level; node; span; parent }
interface Declaration { id; name; nameSpan; span; nodeClass; kind; type; level; scope; entered; fn;
                        ahead /* entered with its class's members before the bodies */; step }
interface Use { id; name; span; nodeClass; decl: number | null; builtin; level; fn; step }
type ResolveStep =                                     // every step: table (after), diagnostics
	| { kind: 'enter'; scope }
	| { kind: 'declare'; decl; outcome: 'added' | 'multiple' | 'hides'; inLast /* Method 1 */;
	    first /* Method 2 */; probes /* Java */; hidden }
	| { kind: 'use'; use; found; builtin; probes /* Method 1, back to front */; later }
	| { kind: 'exit'; scope; removed /* Method 1 */; scanned; removedItems; emptied /* Method 2 */ };
interface Resolution { rules; steps; truncated; scopes; declarations; declById; uses; useById;
                       classes: Map<string, { name; decl; members }>; diagnostics }
resolve(program, { rules?: Rules = 'c', source? }): Resolution
// Messages: `multiply declared variable k: k is already declared in this scope (level 1, on line 1).`,
// `undeclared variable q.`, `undeclared function f1: it is used before its declaration, on line 3.`,
// Java: `variable k is already defined in f (Java: an inner scope cannot define a variable of an
// outer scope).` A trace longer than MAX_STEPS stops (truncated) with an info diagnostic; the
// analysis itself goes on to the end.

// typecheck.ts — phase 2
interface TypeStep { node; nodeClass; span; type: Type | null /* statement checks */; rule; diagnostics; fn }
interface TypeCheck { steps; truncated; types: Map<number, Type>; diagnostics }
typecheck(program, res, source): TypeCheck
// Rules (`rule`): `an int literal`, `the type of its VarDecl (level 1)`, `int + double → double (the
// narrower operand is converted, slide 39)`, `f: (int, String) → void applied to (int, String) →
// void`, `initializer of m: double to int (C and C++ allow a double in a int; Java does not)`.
// Errors: arity, argument order/type (`Argument 2 of foo: int cannot convert to char* (parameter
// s).`), calling a non-function, a function used as a value, operand types, l-values, assignment
// and initializer types, conditions (bool; C/C++ also take a number), return against the return
// type, break/continue outside a loop, goto without its label, member access (. needs a class, ->
// a pointer to one; undefined field), index type; warnings: a constant index out of bounds, and
// (C/C++) a function returning a value that can reach its end (an error in Java).

// dynamic.ts — the run under dynamic scoping (slide 15)
MAX_DEPTH = 40; MAX_WORK = 20000; MAX_LOOP = 1000; MAX_EVENTS = 2000
type Value = num { type; v } | string | bool | array | fn | builtin | unknown /* `...` */ | void
valueText(v)   // 10, 30.5, 2.0, hello, true, ?
interface Binding { name; decl; nodeClass; kind; type; value }      bindingText(b)  // int x = 10, g: () → void
interface Activation { fn: string | null /* null: the globals */; fnDecl; call; bindings }
interface Bound { decl; activation; fn; type; nodeClass }
type RunEvent = { stack: Activation[] /* after the event */; outputLength } & (
	| start | call { fn; call; span } | declare { binding; span }
	| use { use; name; span; nodeClass; write; bound: Bound | null; value }
	| print { text; span } | return { fn; value; span } | skip { what; span; reason }
	| stop { reason; span });
interface DynamicUse { use; name; span; nodeClass; bindings: { decl; fn; type; nodeClass; count;
                       values /* ≤ 4 distinct */ }[]; unbound }
interface DynamicRun { ran; events; truncated; output; uses: Map<number, DynamicUse>; notes: string[] }
runDynamic(program, res, source): DynamicRun

// analyze.ts
analyze(source, { rules? }): { source; rules; parse; program; resolution; types; diagnostics }
// both phases run only without syntax errors; diagnostics: syntax, or phase 1 then phase 2

// deck.ts — the programs as the slides write them
SEMANTIC_ERRORS (slide 4), SCOPING_EXAMPLE (slide 10), SCOPE_LEVELS (slide 14),
DYNAMIC_SCOPING (slide 16), USE_BEFORE_DECLARED (slide 19), LIST_OF_TABLES (slide 26),
TABLE_OF_LISTS (slide 33)
```

Golden specs: the Method 1 list after each of the 16 steps of slide 26's
program (step 8: `[x: int, 2; y: int, 2] → [a: int, 1; b: int, 1; x: double, 1]
→ [f: (int, int) → void, 0]`) and the Method 2 table after each of the 15 steps
of slide 33's (step 7: `f: int → void, 0`, `a: int, 1`, `x: int, 2 → double, 1`,
`y: int, 2`); the scope levels and legal declarations of slide 14 under C++ and
Java; slide 10 and slide 19; the errors of slide 4 (phase 1 and phase 2); the
output `10`, `hello` of slides 16–17 with x bound to f1's int x and then f2's
String x; the type rules of slides 38–41.

Defaults where the decks are silent:

- Scope rules (slides 12–14, 20, 29): static scoping; declare before use; one
  declaration of a name per scope; a function's parameters and its body share
  one scope, one level below the function's name; every other block (a while
  body, the branches of an if, `{ }`) is a scope of its own; the global scope
  is level 0 and is entered and exited as steps of its own.
- Class members (slides 18–19): entering a class scope enters all its members
  before the bodies of its methods. Under Java's rules the top level is read
  the same way, so functions may be called before their declaration; under C-
  (slide 20) they may not, which is why the C- rules report the calls of
  slide 16's program as used before declaration.
- Names of different kinds share one namespace under C- and C++; Java keeps
  variables, methods and types apart (slide 10's `Test`). Java also refuses a
  variable declared again in an inner scope of the same method (slide 12).
- `print` and `printf` are library functions outside both tables: a use that
  no table holds binds to them, so slide 4's printf is no error and the tables
  of slides 26 and 33 are exactly the slides'.
- A function without parameters is `() → void`; a string literal has type
  `String`, which converts to `char*`.
- Missing return: a warning under C and C++, an error under Java. A constant
  index beyond an array's size: a warning.
- The dynamic run follows values: an if or while whose condition has no known
  value (`...`, an unknown variable) is skipped, with a note; a loop stops
  after MAX_LOOP turns, calls at MAX_DEPTH, the whole run after MAX_WORK
  statements and expressions; values are coerced to the declared types. A
  block's declarations are active only while it runs. A function returns
  before its `return` event, so the event's stack no longer holds it.

### 4.8 Activation records (`theory/activation/`)

```ts
// syntax.ts
type TypeName = 'Int' | 'Bool';
type BinaryOp = '+' | '-' | '*' | '=' | '<' | '<=';
type Expr = int | bool | var | call { name, nameSpan, args, site } | if { cond, then, else }
          | block { body } | binary { op, left, right, opSpan };          // each with a span
interface Method { name; nameSpan; params: Param[]; returnType; typeSpan; body; span }
interface Program { className: string | null; methods: Method[] }      // bare methods allowed
interface MarkerToken { stars; span; after /* index of the token before it */ }
lex(text): { tokens; markers; diagnostics }
parseProgram(text): { program | null; calls; callEnds; tokens; markers; diagnostics }
MAX_SOURCE = 20_000, MAX_NESTING = 40, MAX_INT = 2³¹ − 1

// check.ts
interface CallSite { id /* source order */; marker: '(*)' | '(**)' | …; stars; written;
  markerSpan; method /* caller */; callee; span; text /* `f(x - 1)` */ }
checkProgram(program): Diagnostic[]
callSites(text, parsed, program): { sites; diagnostics }
numberSites(sites, first): CallSite[]      // unwritten markers renumbered in the order `first`
readProgram(text): { program | null; sites; diagnostics }   // program null while there are errors
markerText(stars)                          // `(**)`

// run.ts
type Value = number | boolean;
interface Activation { id; method; name /* 'Main' for main */; params; args; caller: id | null;
  site: CallSite id | null; depth; children: id[]; start: step; end: step | null; result }
type RunEvent = { kind: 'start' }
  | { kind: 'call'; caller; activation; site }
  | { kind: 'return'; activation; value; caller; site }
  | { kind: 'stop'; reason: 'calls' | 'depth' | 'nesting'; activation; site | null };
interface Run { activations; events; outcome: 'returned' | 'stopped'; value; diagnostics }
runProgram(program, sites, { maxCalls?, maxDepth? }): Run
MAX_CALLS = 1000, MAX_DEPTH = 100

// analyze.ts
analyzeProgram(text, opts?): { program; sites; run: Run | null; diagnostics }
// readProgram, then runProgram, then numberSites in the order the run first reaches the calls

// steps.ts — a step is an index into run.events
type FieldKind = 'result' | 'argument' | 'control link' | 'return address';
interface ArField { kind; param?; text /* `(result)`, `3`, `(*)` */; value; target?; fresh }
interface ArView { activation; name /* `f` */; label /* `f(3)` */; fields; top; popped; pushed }
interface TreeNode { activation; name; label; children }
liveAt(run, step): id[]           // the stack, Main first
currentAt(run, step): id | null   // the running activation (null after main returns)
startedBy(run, step), treeAt(run, step), treePath(run, id)
stackAt(run, sites, step): ArView[]
describeStep(run, sites, step): string
activationLabel(a), formatValue(v)

// alignment.ts
type Datum = { kind: 'string'; text; chars; size; line } | { kind: 'field'; name; text; size; line };
parseData(text): { data; diagnostics }          // one datum per line
layoutData(data, word): { word; items: { index; datum; offset; size; padding }[];
  total; dataBytes; paddingBytes; words }
byteCells(layout): { offset; item; kind: 'data' | 'padding'; text }[]
WORD_SIZES = [4, 8], MAX_DATA = 32, MAX_DATUM = 64, alignUp(n, word)

// samples.ts
EXAMPLE (slide 14), EXAMPLE_2 (slide 15), EXAMPLE_2_MARKED (slide 25), FIBONACCI
```

- **Language.** What the deck's examples use, as Cool writes it: methods
  `name(x : Int, …) : Int { body };`, optionally inside `Class Main { … }`;
  integer literals, `true`/`false`, parameters, calls, `if … then … else … fi`,
  blocks `{ e; e; }` (the value of the last), `+ - *`, `= < <=`, parentheses.
  Types `Int` and `Bool`; types are checked (arguments, branches, `=` on two
  values of one type, body against the return type). `main` takes no
  arguments and starts the run. Comments `-- …` and `(* … *)`, nested.
  Other Cool syntax (`let`, `<-`, `while`, `new`, `.`, `@`, …) is an error that
  says it is Cool syntax the tool does not run. A missing `;` after a method or
  a block expression is a warning. Ints wrap around at 32 bits.
- **Trace.** Event 0 is `start` (the OS calls main; Main's AR is the only one).
  Then one event per call and one per return, in execution order, arguments
  evaluated left to right before the call. A `return` carries the value. The
  run either ends with Main's return or with one `stop` event.
- **Caps.** 1000 calls (`MAX_CALLS`) and 100 activations on the stack
  (`MAX_DEPTH`). Hitting one ends the run with a `stop` event,
  `outcome: 'stopped'`, and a warning diagnostic ("The run stops after 1000
  calls, the limit." / "The run stops with 100 activations on the stack, the
  limit: `f(x + 1)` would add one more."). Expressions nest at most 40 deep;
  the source holds at most 20 000 characters.
- **Markers.** A marker `(*)`, `(**)`, … written right after a call's `)`, or
  after the `;` that follows it (`{ f(3); (*) }`), names that call site's return address, as slide 25
  writes them. Writing the same marker on two call sites is an error. A second
  marker on one call is a warning and is left out. A marker that follows no
  call is a warning. Unmarked call sites get the next free markers, in the
  order the run first reaches them; sites the run never reaches come after
  (main's calls first, then the other methods' in source order). The page marks the given ones with † ("Not marked in the
  source").
- **ARs** (slide 25): result, one argument per parameter, control link,
  return address, in that order. The result reads `(result)` until the
  activation returns. Main's AR has no fields: the slides draw it empty
  (slides 26–29). At a return step, the popped AR is still drawn, under the
  top, with its result filled in. That is slide 29's "result 1": the caller
  finds it at a fixed offset from its own frame (slide 30). Control links
  point at the caller's AR.
- **Activation tree** (slides 14–20): Main at the root, a child per call in
  call order. The labels are `Main` and the method name, as the slides write
  them; with arguments, `f(3)`.
- **Alignment** (slides 39–41). Strings take one byte per character, with no
  terminating `\0` unless it is written: slide 41's "Hello" is five
  characters. Escapes: `\0 \n \t \\ \"`, ASCII only. A field is `name : N`,
  with N from 1 to 64 bytes. Each datum starts at a word boundary, with padding
  after it up to the next one. "Hello" is therefore 5 bytes plus 3 padding on
  either word size.

### 4.9 Stack machines (`theory/stack-machine/`)

```ts
// expr.ts
type BinaryOp = '+' | '-' | '*';
type Expr = { kind: 'int'; id; value: bigint; range } | { kind: 'binary'; id; op; left; right; range };
// id: preorder number (0 = the whole expression); range: [start, end) of the source, parentheses
// written around the subexpression included.
parseExpression(text): { expr: Expr | null; diagnostics }   // empty text: null, no diagnostics
MAX_OPERATORS = 100, MAX_NESTING = 50, INT_MIN/INT_MAX (64-bit literals)
nodesOf(e) (preorder, nodesOf(e)[n.id] === n), parentsOf(e), operatorCount(e)
printExpr(e)              // `3 + (7 + 5)`: spaced operators, only the parentheses the tree needs
applyOp, evaluate(e), valuesOf(e)   // exact integers (bigint)

// codegen.ts
type MachineId = 'stack' | 'accumulator' | 'x86';
StackInstr = push i | op;  AccInstr = load i | push | apply op | pop;
X86Instr = mov i | push | add | imul | neg | pop
interface CodeLine<I> { instr; text; node; role: 'value' | 'push' | 'apply' | 'pop'; source? }
interface Code<M> { machine; lines: CodeLine[]; ranges: { start, end }[] /* by node id */ }
stackCode(e), accumulatorCode(e), x86Code(accCode), generateAll(e)
stackText(i), accText(i), x86Text(i), x86Of(accInstr), STACK_OP, ACC_APPLY
codeParts(code, e, id): { kind: 'e1' | 'e2' | 'own'; start; end; node }[]

// machine.ts
interface MachineState { acc: bigint | null; stack: readonly bigint[] /* above <init>, top first */ }
interface TraceRow extends MachineState { line; reads; writes; pushes; pops }
interface Trace { machine; initial; rows; fault: { line; message } | null;
  totals: { instructions; reads; writes; pushes; pops; maxDepth } }
runStack(instrs), runAccumulator(instrs), runX86(instrs), run(code), stateAt(trace, executed)
INIT = '<init>'; formatStack(stack, format?) // `7, 3, <init>`; wrap64(v)

// invariants.ts
checkSubexpressions(e, code, trace): SubexpressionCheck[]   // by node id
interface SubexpressionCheck { node; start; end; value; before; after | null; result; preserved }

// index.ts
compileExpression(e): Compiled  // { expr, nodes, value, runs: { stack, accumulator, x86 } }
interface MachineRun { code; trace; checks }
```

- **Expressions.** Integers, `+ - *`, parentheses; `*` binds tighter than
  `+` and `-`, each level groups to the left. A `-` directly before an integer
  makes a negative literal (`-5`); a `-` before anything else is an error that
  says to write `0 - ( … )`, so the schemes need no instruction beyond the
  binary operators. `−` reads as `-`, `×` and `·` as `*`. The first syntax
  error ends the reading. Literals are 64-bit signed integers. Caps: 100
  operators, parentheses 50 deep; going over either is an error diagnostic at
  the operator or parenthesis that goes over.
- **Stack machine** (slides 42–47): `push i`, and `add` "pop two elements, add
  them and put result back on the stack" (slide 44). The decks name only
  `add`; `sub` and `mul` are the site's names for `-` and `*`, the element
  under the top (pushed first) being the left operand. Code for op(e₁, e₂):
  e₁'s code, e₂'s code, the operator.
- **Accumulator** (slides 48–53), exactly as slides 51–52 write it:
  `acc ← i`, `push acc`, `acc ← acc + tos`, `pop` (the arrow is U+2190).
  Code for op(e₁, e₂) by slide 50: e₁'s code, `push acc`, e₂'s code, the
  operation, `pop`. When the operation runs, tos is e₁ and the accumulator e₂,
  so `-` is `acc ← tos - acc`; `*` is `acc ← acc * tos`, like `+`.
  `accumulatorCode(parse('3 + (7 + 5)'))` run gives the table of slide 52
  exactly (golden spec in `machine.spec.ts`).
- **x86-64** (no slide; labeled "the accumulator code written in x86-64
  assembly (AT&T syntax)"): one or two instructions per accumulator
  instruction, each line's `source` the accumulator line it belongs to.
  `acc ← i` → `movq $i, %rax` (`movabsq` outside the signed 32-bit range);
  `push acc` → `pushq %rax`; `acc ← acc + tos` → `addq (%rsp), %rax`;
  `acc ← acc * tos` → `imulq (%rsp), %rax`; `acc ← tos - acc` →
  `negq %rax`, `addq (%rsp), %rax`; `pop` → `addq $8, %rsp` (chosen over
  `popq` into a scratch register so that every accumulator instruction keeps
  its order and `%rax` is the only register). `%rsp` is shown relative to its
  value S before the code (`S - 16`).
- **Arithmetic.** The stack machine and the accumulator compute with exact
  integers; x86-64 wraps around at 64 bits (two's complement). The page says
  so when the value does not fit.
- **Traces.** One row per instruction with the machine _after_ it (slide 52);
  `initial` is the machine before the first (no accumulator value, nothing
  above `<init>`). Stacks hold the values pushed above `<init>`, top first.
  A step that cannot run (only possible with hand-made code) stops the run
  with `fault`; generated code never faults.
- **Memory operations** (defaults where the decks are silent, after slides
  48–49): reads and writes of stack cells. `push i` writes 1; `add`/`sub`/`mul`
  read 2 and write 1 (slide 48); `push acc` writes 1; `acc ← acc op tos`
  reads 1 (slide 49); `pop` reads and writes nothing (it only moves the top);
  `acc ← i` uses none. x86-64 counts the same way. `maxDepth` is the most
  values above `<init>` at once.
- **Invariants** (slide 50, checked at every subexpression on the run): after
  its code the accumulator (`%rax`) holds its value (wrapped to 64 bits on
  x86-64), and the stack is as it was before its code. On the stack machine the
  check is that its value is on top of the stack, over the stack as before (not
  a slide claim; labeled without the slide 50 citation).

The tool (`tools/stack-machine/`):

- `state.ts`: `{ expr, machine: 'stack' | 'accumulator' | 'x86', step, node }`;
  `step` = instructions executed (null = the whole run), `node` = selected
  subexpression by preorder id (null = the whole expression). A link needs
  only `{ expr }` and opens on the accumulator machine.
- `view.ts`: `formatValue` (values over 24 characters shortened),
  `stackCell`, `rspText`, `exprTree` (the tree as a `ParseNode` for
  `layoutTree`, ids by path), `treeMarks`, `rowParts`, `schemeLines`,
  `rowsText`, `describeStep` (the sentence of each step, with the end of an
  operation's code and its invariants), `invariantCount`, `comparisonRows`.
- `ExprTree.svelte` draws the tree with `layoutTree`/`treeSizing`/`neighborOf`
  from `components/grammar` (it needs hover, which `ParseTreeView` has not).

### 4.10 Intermediate code generation (`theory/igen/`)

The generated code uses the shared TAC model (`theory/tac/`: `TacInstr`,
`printInstr`, `printTac`, `parseTac`). The generator emits only `binary`
(arithmetic and comparisons), `unary`, `copy`, `load` (`t := *a`), `store`
(`*a := t`), `branch` (`if t == 0 goto L`, `if t != 0 goto L`), `goto`,
`label`, `param` and `call`. Its output round-trips through `parseTac`.

```ts
// ast.ts
type SourceOperator = '+' | '-' | '*' | '/' | '%' | '<' | '<=' | '>' | '>=' | '==' | '!=';
type Expr = int { value } | var { name } | binary { op, left, right } | unary { op: '-', arg }
          | index { array, index } | assign { target: VarExpr | IndexExpr, value }
          | if { cond, then, else: Expr | null, fi: boolean } | while { cond, body, od: boolean }
          | block { body: Expr[] } | call { callee, args };   // each with id (preorder) and span
interface SourceProgram { exprs: Expr[]; nodes: Expr[] /* by id */ }
children(e)               // if: [cond, then, else?]; index: [array, index]; assign: [target, value]
numberNodes(exprs), depthOf(e), nodePaths(program), assignedVariables(program)

// parse.ts
scanSource(text): SourceToken[]   // number | name | keyword | operator | assign | bracket | punct
                                  // | newline | comment | unknown, each with a span
parseSource(text): { program: SourceProgram | null; diagnostics }   // null while any error
preorder(e)
SOURCE_KEYWORDS = if then else fi while do od
TAC_RESERVED = goto param call return load store     // not variable names
TEMP_NAME = /^t\d+$/                                  // not variable names: the generator's
MAX_NODES = 500, MAX_DEPTH = 150 (AST depth); the parser nests at most 100 levels

// print.ts
printExpr(e)                      // fewest parentheses; fi / od kept as written
printExprShort(e, maxLength)      // larger subtrees replaced by …  (ELIDED) until it fits

// igen.ts
type IgenMode = 'rules' | 'direct';  type LoopForm = 'top-test' | 'inverted';
interface IgenOptions { mode; size /* S */; loop }
DEFAULT_OPTIONS = { mode: 'rules', size: 4, loop: 'top-test' }
type RuleId = 'program' | 'int' | 'var' | 'binary' | 'unary' | 'index' | 'addr' | 'assign'
            | 'assign-var' | 'if' | 'while' | 'while-inverted' | 'call' | 'block';
type IgenPlace = { kind: 'temp'; temp } | { kind: 'var'; name };   // what a t stands for
interface IgenTemp { id; meta /* t1, t_val, t */; owner: call | null; name: 't3' | null;
  inPlace: TacOperand | null /* direct mode: the operand it stands for */ }
interface IgenCall { id; fn: 'igen' | 'igen_addr'; node; target: IgenPlace; rule: RuleId;
  parent; depth; temps: { meta; place }[]; labels: { meta /* L_false */; name /* L1 */ }[];
  emits: number[]; first; end /* instructions [first, end), sub-calls included */;
  line; lineEnd /* its trace lines */ }
type IgenLine = { owner: call | null; ruleLine; depth; emitted; started } &
  ( { kind: 'call'; call } | { kind: 'temp'; temp } | { kind: 'label'; meta; name }
  | { kind: 'emit'; instr; copy: boolean } );
interface IgenResult { options; program; instrs: TacInstr[]; emitter: call[] /* per instr */;
  calls; temps; lines; callOf: (call | null)[] /* per node */; tempCount; labelCount }
generate(program, options?): IgenResult          // missing or bad options take the defaults
ruleOf(e, { loop }): RuleId
placeText(result, place), isInPlace(result, place)
codeSize(result): { temps; instrs /* labels excluded */; labels }

// rules.ts
interface RuleCard { rule; slide: number | null /* null: the page's default */; header;
  lines: string[]; note: string | null }
ruleCard(rule, e | null), callRuleCard(result, call | null)
ruleBindings(result, call | null, top?): { name; value; inPlace? }[]   // e1 = x, t = t1, S = 4
lineText(result, line)       // `igen(x, t2)`, `t2 = new_temp()`, `L1 = new_label()`, `emit(t2 := x)`
EXPR_TEXT_LENGTH = 44
```

- **Language.** Integer literals, variables, `+ - * / %`, comparisons
  `< <= > >= == !=` (value 0 or 1), unary `-`, parentheses, `a[e]` (read, and
  as an assignment target), `lvalue := e`, `if e then e else e` (`else`
  optional, `fi` optional), `while e do e` (`od` optional), blocks
  `{ e; …; e }`, and calls `f(e1, …, en)`. A program is expressions separated
  by `;` or new lines. A new line ends an expression where it can end. Inside
  `( )` and `[ ]`, and after an operator, the expression continues on the next
  line; `then`, `else`, `do`, `fi` and `od` may start a line. `//` and `#`
  start comments. `:=` is right-associative and has the lowest precedence;
  if and while extend as far right as they can. A minus before an integer
  literal is its sign. `=` and `!` get diagnostics that name `:=`, `==` and
  `!=`. Variables may not be named `t1`, `t2`, … or with a TAC reserved word.
- **Rules mode** (default), exactly the slide rules:
  - binary: `t1 = new_temp(); t2 = new_temp(); igen(e1, t1); igen(e2, t2); emit(t := t1 op t2)` (slide 12);
  - constants and variables: `emit(t := c)`, `emit(t := x)`;
  - assignment to an array element: slide 15 with igen_addr from slide 17;
  - array read: slide 16, with S the element size;
  - if: slide 18, using `L_false` and `L_end`;
  - while: slide 19 (top-test: `L_test`, `L_exit`) or slide 20 (loop inversion: `L_body`, `L_test`);
  - call: slide 21.

  Temporaries are named in `new_temp()` order and labels in `new_label()` order.

- **Defaults where the slides are silent.**
  - Program: each expression is translated with `t = new_temp(); igen(e, t)`.
  - Assignment to a variable (rule `assign-var`): `t_val = new_temp(); igen(e2, t_val); emit(x := t_val); emit(t := t_val)`. There is no igen_addr for a variable, since slide 17 defines it for array elements only.
  - Unary minus: `t1 = new_temp(); igen(e, t1); emit(t := -t1)`.
  - Block: e1 … en−1 each go into a new temporary, and en goes into t.
  - `if` without else: nothing between `L_false:` and `L_end:`.
- **Direct mode** ("Operands in place", the form of slide 13): the same rules
  and the same trace, with these changes.
  1. A temporary gets its number when the first instruction that writes it is emitted. Its `new_temp()` line then moves to just before that instruction, so temporaries are numbered in emission order.
  2. A copy `emit(t := a)` into a temporary not yet written emits nothing; a (a variable, constant or temporary) stands in for t. This covers `t := c`, `t := x`, `t := t_val` and `t := 0`.
  3. In an assignment to a variable x, t_val is x: `igen(e2, x)`, and `x := x` is never emitted.
  4. Two cases stay out of place. An if's t is never in place, since both branches write it. A variable that a later operand of the same rule assigns (`x + (x := 1)`) is copied into a temporary first, and that emit line is marked `copy`.

  Labels are numbered as in rules mode. `x + y * z` gives `t1 := y * z`,
  `t2 := x + t1`; `x := x + 1` gives `x := x + 1`.

- **Trace.** One line per step of a rule, in execution order. A call line
  belongs to its caller's rule (`owner`, `ruleLine`) and opens the callee's
  lines, which run up to `lineEnd`. `emitted` and `started` count the
  instructions and calls once a line is done. A page shows the code as
  `instrs.slice(0, line.emitted)`. Rule-line indices match `ruleCard(...).lines`.
- **Caps.** 500 AST nodes and depth 150. Larger programs get a diagnostic
  ("The program has N nodes; programs of up to 500 are translated.") and no
  translation.

### 4.11 Three-address code and optimization (`theory/tac/`)

Three-address code (TAC) as Code Generation (slide 10), Local Optimizations,
Global Optimizations and Register Allocation write it, and what those decks do
with it: basic blocks and control-flow graphs, the local passes and the
peephole rules, constant propagation and liveness, and register allocation by
graph coloring. Each module's header lists its rules with their slides; the
defaults where the decks are silent are in §3.12.

```ts
// types.ts
type TacOperand = { kind: 'var'; name } | { kind: 'const'; value: number };
ARITH_OPS = + - * / % ** << >>;  RELOPS = < <= > >= == !=;  UNARY_OPS = - !
interface TacTest { left; relop; right }
type TacInstr = { span?, line? } & (
  | { kind: 'binary'; dst; op; left; right } | { kind: 'unary'; dst; op; arg }
  | { kind: 'copy'; dst; src } | { kind: 'load'; dst; addr }      // x := *y
  | { kind: 'store'; addr; src }                                  // *x := y
  | { kind: 'param'; arg } | { kind: 'call'; dst: string | null; callee; args: number | null }
  | { kind: 'return'; value: TacOperand | null }
  | { kind: 'branch'; test: TacTest | null; target }              // test null: `if … goto L`
  | { kind: 'label'; name } | { kind: 'goto'; target }
  | { kind: 'reload'; dst; slot } | { kind: 'spill'; src; slot }) // f := load fa, store f, fa
defOf(i), usesOf(i), operandsOf(i), variablesOf(instrs), compareVariables, sortVariables,
isRelop, isArithOp, variable(name), constant(value)

// parse.ts
scanTac(text): TacToken[]          // for highlighting: names, keywords, numbers, operators, comments
parseTac(text): { program: TacProgram | null; diagnostics }
printOperand, printTest, printRhs, printInstr, printTac(instrs, { indent }), sameInstr
TAC_KEYWORDS = goto if param call return load store;  ASSIGN = ':=';  ELLIPSIS = '…'

// blocks.ts
leaders(instrs): { index; reason: 'first' | 'label' | 'after-jump' }[]
interface BasicBlock { id; start; end /* exclusive */; reason }
type CfgNode = number /* block id */ | 'entry' | 'exit'
interface CfgEdge { from; to; kind: 'entry' | 'fall' | 'jump' | 'return' }
buildCfg(instrs): Cfg { instrs; blocks; edges; codeEnd }; blockName(id) → B1, B2, …
successors, predecessors, unreachableBlocks(cfg)
flowGraph(instrs): FlowGraph { stmts; succ; pred; exit }   // statement level, for the analyses
blockStatements(cfg, flow)

// local.ts
PASSES = algebraic copy fold cse dead ssa;  PASS_TITLES
applyPass(instrs, pass, { liveOnExit }): PassResult { pass; before; after; changes; renamed? }
applyPasses(instrs, passes, opts): PassResult[]
optimizeToFixpoint(instrs, opts): PassResult[]   // the passes, repeated until none changes the code
evaluate(op, l, r), freshName(base, taken)

// peephole.ts
type AsmLine = move | addiu | lw | sw | label | other { op; reads; writes; text }
PEEPHOLE_RULES   // move-move, addiu-lw, addiu-0, move-self (Local Optimizations, slides 33–35)
parseAsm(text): { lines; diagnostics }, printAsm(line), deadAfter(lines, i, reg)
peephole(lines, limit = 200): { steps: { rule; at; before; after; code }[]; result }

// constprop.ts
BOTTOM = '⊥'; TOP = '⊤'; type CpValue = '⊥' | '⊤' | number;  lub(a, b)
inRule(predOuts): 1 | 2 | 3 | 4;  transferConst(s, x, in): { value; rule: 5 | 6 | 7 | 8 }
constantPropagation(instrs, { vars? }): ConstProp {
  flow; vars; initial; in: CpTable; out: CpTable;
  steps: { stmt; pass; changes: { var; point: 'in' | 'out'; from; to; rule }[] }[]; passes }
constPropAt(cp, count): { in; out }      // the values after `count` updates
applyConstants(instrs, cp): { instrs; changed }   // uses of x where C(x, s, in) = c read c
replaceOperands(s, f), formatCpValue(v)

// liveness.ts
liveness(instrs, { liveOnExit }): Liveness {
  flow; vars; in: string[][]; out: string[][]; liveOnExit;
  steps: { stmt; pass; before: { in; out }; in; out }[]; passes }
transferLive(s, out), liveInRule(s, x): 2 | 3 | 4, livenessAt(l, count)
deadAssignments(instrs, l): number[]    // assignments whose variable is dead after them (not calls)
formatLiveSet(vars) → {a,c,f}

// regalloc.ts
buildRig(instrs, live): Rig { nodes; edges }   // a clique per live set, and a definition with
                                               // the temporaries live after it
neighbors(rig, node), registerName(n) → r1, r2, …
colorRig(rig, k, { order?, spill? }): Coloring {
  k; simplify: SimplifyStep[] /* remove | spill-candidate | stuck, with the stack */;
  color: ColorStep[] /* color | spill, with the registers taken */;
  registers: Record<string, number>; spilled: string[]; ignored: string[] }
spillSlot(name, taken) → fa;  insertSpillCode(instrs, spilled): { instrs; slots; inserted }
assignRegisters(instrs, registers)
allocate(instrs, k, { liveOnExit, order?, spill?, maxRounds = 4 }): { rounds; result; gaveUp }
isProperColoring(rig, registers), chromaticNumber(rig, limit = 12)

// samples.ts: the programs of the decks (BASIC_BLOCK, CFG_LOOP, LOCAL_EXAMPLE, SSA_EXAMPLE,
// COPY_EXAMPLE, FOLD_EXAMPLE, GLOBAL_EXAMPLE_1, GLOBAL_EXAMPLE_2, GLOBAL_LOOP, LIVE_AND_DEAD,
// SHARE_ONE_REGISTER, ALLOCATION_EXAMPLE)
```

- **Goldens.** The worked example of Local Optimizations (slides 22–32) ends
  at `a := x * x`, `f := a + a`, `g := 6 * f`. Constant propagation gives the
  values of Global Optimizations slide 16 and X = 3 at `A := 2 * X` in
  Example 1 (slides 4–6), and breaks the cycle of slides 31–37 with ⊥.
  Liveness gives the live sets of Register Allocation slide 13 and finds the
  dead `X := 3` of Global Optimizations slides 42–43. The RIG is that of
  Register Allocation slide 15 (4 colors, slide 19); coloring it with k = 4
  in the slides' order gives slides 25–37 and the code of slide 21, and with
  k = 3 spills f as slides 38–42 do.
- **Order.** Slide 17's result (copy propagation and dead code on the worked
  example) does not follow from one consistent pass order, and the slides'
  removal orders for coloring are made by hand: `colorRig` replays a given
  `order` while it is allowed and then continues with its own rule.

### 4.12 Caches (`theory/cache/`)

```ts
// cache.ts
interface CacheConfig { capacity: number; lineSize: number }    // bytes
interface CacheCounts { accesses: number; hits: number; misses: number }
missRate(counts): number                     // misses / accesses, 0 without accesses
checkCacheConfig(config): Diagnostic[]       // whole positive sizes; at least one line (error);
                                             // a capacity that is not whole lines (warning)
lineOf(address, lineSize): number
class LruCache { lines; lineSize; access(address): boolean /* hit */; contents(): number[]
                 /* LRU first */; counts }
simulate(addresses, config): CacheCounts     // a fresh cache over byte addresses

// loops.ts
ELEMENT_SIZE = 4
interface LoopBounds { i: { from; to }; j: { from; to } }      // for (v = from; v < to; v++)
SLIDE_BOUNDS                                  // i 1 … 999, j 1 … 9 (slides 51–52)
type LoopOrder = 'j-outer' /* slide 51 */ | 'i-outer' /* slide 52, interchanged */
MAX_ACCESSES = 2_000_000                      // over both loops
placeArrays(bounds, lineSize): ArrayPlacement[]   // { name, base, length, size, lines }
loopAccesses(order, bounds, arrays): Generator<LoopAccess>  // { array, index, write, address, outer }
accessCount(bounds), loopText(order, bounds?), checkBounds(bounds): Diagnostic[]
runLoop(order, config, bounds?, { first? }): LoopRun
          // CacheCounts + order, outerMisses (misses per iteration of the outer loop),
          // first (the first accesses, each with hit)
interchange(config, { bounds?, first? }): { arrays, runs /* slide 51, slide 52 */, lines, diagnostics }
```

Defaults where the decks are silent: each `a[i] *= b[i]` reads b[i], reads a[i], then
writes a[i]; a write is an access like a read (a write miss brings the line in, write-back
is not counted); the arrays have `i.to` elements (a[0] … a[999]); a starts at address 0 and
b at the first line boundary after a, so they never share a line. With the slide's bounds,
64-byte lines and a 4 KB cache (the tool's default) slide 51 makes 26,973 accesses and
1,134 misses (126 on each of the 9 passes over i), slide 52 the same accesses and 126
misses; with 32 KB both miss 126 times.

Register Allocation (`tools/register-allocation/`) uses `theory/tac/regalloc` and
`theory/cache` this way:

- `computeAllocation({ code, k, live, order, spill })` (`model.ts`): `readCode`
  (`components/cfg/code.ts`, at most `MAX_INSTRUCTIONS`), at most `MAX_TEMPS` = 40
  temporaries, k clamped to 1 … `MAX_K` = 16, `live` null = every variable of the code,
  names not in the code left out (`unknownLive`), then
  `allocate(instrs, k, { liveOnExit, order, spill, maxRounds: 4 })`.
  `fewestColors(rig)` is `chromaticNumber` for graphs of up to 10 nodes, memoized
  (the exhaustive search takes up to ~200 ms at 10–12 nodes).
- Live sets on the graph (`livenessNotes`): after each statement its live-out set, on each
  arrow the live-in set of the block it enters (`{b}` into the exit), as slide 13 labels
  its arrows; a block no arrow enters gets its live-in set at its top. Sets print with
  `formatLiveSet` (`{a,c,f}`).
- RIG layout (`layoutRig`): nodes in `compareVariables` order on a circle, clockwise from
  the top, which puts a … f where slide 15 draws them; radius grows so that neighbors stay
  ≥ 47 units apart. Labels outside the circle: `a r2`, `b r3` on the right and at the
  top and bottom, `r1 f` on the left (slide 19); a spilled node is `? f` (slide 41).
  Register rN takes `--tok-(N−1 mod 6)` and its name is always written.
- Coloring frames (`coloringFrames`): frame 0 is the start (slide 25), frame i + 1 the
  graph after simplify step i (removal, stuck, spill candidate), then one frame per pop.
  The nodes on the stack are drawn faint (removed during simplification, not yet popped
  while coloring). The stack is written top first, `Stack: {d, a}` (`stackText`).
  For the k = 4 example in the slides' order the 13 frames are slides 25–37.
- Picks (`choiceAt`, `chooseAt`): at a frame whose next step is a removal, the nodes with
  fewer than k neighbors; after getting stuck, every node left. A pick writes `order`
  (the removals shown so far, then the pick) or `spill` (the candidates so far, then the
  pick); the steps after it follow colorRig's default rule. Picks apply to round 1
  (`allocate` passes `order` and `spill` to the first round only); `coloring.ignored` is
  shown as a warning.

## 5. UI contracts

### 5.1 Tool pages

Every tool page renders inside `ToolPage` (`$lib/components/ui/ToolPage.svelte`)
with its `ToolMeta`, and keeps its user-editable state in the URL hash through
`$lib/url-state.ts` so the "Copy link" button reproduces the exact view:

```ts
let state = $state({ regex: '(1 | 0)*1', input: '' }); // JSON-serializable
syncToHash(() => state, { onLoad: (v) => Object.assign(state, v), validate });
```

The hash is read on mount and on `hashchange`, and written (debounced, hash
only) when the state changes; an untouched page keeps a clean URL. When an
in-page anchor (e.g. the skip link) replaces the hash, the state is put back,
and `flushHash()` (called by Copy link) makes `location.href` carry the current
state. One `syncToHash` per page. Link to a tool with `toolHref(slug)` from
`$lib/site`.

### 5.1a Cross-tool links

`$lib/tools/links.ts` lists the state each tool accepts in its URL hash
(`LinkStates`). Build a link with `toolLink('thompson', { re, defs })`; it
returns `null` when the target tool is not registered, so hide the link in that
case (prerendering fails on links to pages that do not exist). A tool's own
saved state must accept its `LinkStates` shape (extra fields are allowed).

`phases` and `t-diagrams` have no `LinkStates` entry: no tool links to them on
a state (`tiny-vm` has one: the C- compiler opens its generated code there). Link to them with `toolHref(slug)`, behind
`toolBySlug(slug)` for the same reason. The midterm page (§2) is the one caller
that opens two of them on a view: it appends `encode(state)` to
`toolHref('phases')` and `toolHref('t-diagrams')`, where `state` has the shape
the tool saves in its own hash (`Partial<PhasesState>`, `TDiagramsHash`), and
its spec holds each of these states against the tool's validator. A tool that
other tools start to link to on a state gets a `LinkStates` entry.

The parsing tools share one shape: `{ grammar, input? }`, where `grammar` is
grammar text in lecture notation (§3.10) and `input` a space-separated token
string. `conflicts` adds `precedence`, bison declarations one per line
(`%left '+'`, later lines binding tighter, as in Bottom-up Parsing III), and
`choices`, the actions the other parse puts in conflicting entries
(`[conflict, action]`, as a preset's `choices`), so that a link opening one of
its presets can show that preset's other parse.

The parsing tools open each other on their grammar, and on their token string
while it has no errors (an "Open in …" line under the grammar, or a link
beside the result it is about):

- Shift-Reduce Parsing, LR(1) Parser Builder and Conflicts & Precedence link
  to each other and to LL(1) Parsing Table, which links to the first two, to
  Context-Free Grammars and Predictive Recursive Descent, and, for a string
  with two parse trees, to Ambiguity and Precedence.
- Context-Free Grammars links to the four of them (`grammar/parsing-links.ts`).
- Recursive Descent with Backtracking and Predictive Recursive Descent link to
  LL(1) Parsing Table with BNF only, which is all it reads: the grammar as
  written, and the predictive tool's rewrite, written in BNF by
  `ebnfToGrammar` when it has `{ }` or `[ ]` (`rd-predictive/links.ts`).
- Ambiguity and Precedence opens Conflicts & Precedence with its declarations
  written as bison writes them, lines without operators left out
  (`ambiguity/conflicts-link.ts`).
- The C- Compiler opens its BNF (`CMINUS_BNF`, which `parseGrammar` reads as
  it is) in Context-Free Grammars, and in LR(1) Parser Builder and Conflicts &
  Precedence on the token strings of those tools' C- presets, so that each
  opens on its preset (`cminus/grammar-links.ts`).
- Syntax-Directed Translation opens LR(1) Parser Builder and Conflicts &
  Precedence on its grammar in lecture notation (`lectureForm`). It adds the
  input's tokens when the input scans, and adds the precedence lines of the
  tokens the rules use. `%prec` cannot be carried, because Conflicts &
  Precedence has no `%prec`. A rule with `%prec` then takes its last token's
  precedence there, and the Rules tab says so. Its own `LinkStates` entry is
  `{ spec, input, symbols? }` (the final review page opens it on presets).

The spec of each of these modules decodes its links and checks them with the
target tool's hash validator. A link that opens one of the target tool's
presets opens it as the preset does: its spec compares the state the tool
makes of the link with the preset's state, not only the preset's id. Each
page decides when it shows a link and what the link carries (a grammar
without errors, a token string without errors, declarations that have
operators). The page specs (`src/routes/<slug>/page.spec.ts`) check those
rules: they render the page on the server opened on a link and read the links
it shows. `src/routes/linked-page.ts` stands in for `syncToHash` there and
puts the state the tool makes of the link into the page.

The tools of the later decks:

- Local Optimizations, Global Dataflow Analysis and Register Allocation share
  `{ code, live? }`: three-address code (§3.12) and the variables live after
  it (absent: every variable); `dataflow` adds `analysis`
  (`'constants' | 'liveness'`), `register-allocation` adds `k`. Each opens
  its code in the other two (Local Optimizations the code after its passes;
  `register-allocation/links.ts`).
- Intermediate Code Generation opens its translation in those three
  (`generatedCode` in `igen/output.ts`), with the program's variables and the
  temporary that holds the value of the last expression live at the end, and
  only while the program has no errors.
- `igen` takes `{ source, mode?, size?, loop?, step? }`, `symbol-table`
  `{ source, rules?, view?, impl? }`, `stack-machine` `{ expr, machine? }`
  (absent: the accumulator machine) and `activation-records`
  `{ source, tab?, data?, word? }`; the final review page and the notation
  page open them on presets and examples.

### 5.2 Graph components (`$lib/components/graph/`)

- `AutomatonView.svelte` — SVG renderer following §3.5. Props: `automaton`,
  `positions?` (pinned; otherwise automatic left-to-right layout),
  `highlight?: { active?, taken?, dim?, dimTransitions?, tone? }` (`taken` and
  `dimTransitions` hold transition ids; `tone` maps a state to `'accept'`,
  `'reject'` or `'info'`), `groups?: { id, label?, states, tone?, faint? }[]`
  (fragment outlines, partition blocks; `tone` is a palette index 0–5; `faint`
  draws a lighter, dashed outline), `extent?` (a box, in user units, that
  "fit" always includes, so a machine drawn step by step keeps its scale),
  `names?: NamedSet[]` for labels, `editable?`, `selected?` (bindable:
  `{ kind: 'state', id } | { kind: 'edge', key } | null`), callbacks
  `onchange(automaton, positions)`, `onstateclick(id)`,
  `ontransitionclick(transitionIds, edgeKey)`, plus `height` (px or `'auto'`),
  `ariaLabel`, `startLabel` (text on the start arrow, e.g. `start`),
  `viewKey?`, `hideNames?` (draw states without names, as on unlabeled slide
  drawings) and `selectionActions?` (default true; false keeps only "Add state"
  and the hints in the bar under an editable drawing, for pages with their own
  inspector). Supports pan/zoom (arrow keys pan from the drawing or the zoom
  buttons) and "fit"; `fit()` is also a component export (`bind:this`).
  Passing a machine the view did not just report through `onchange` (compared
  by object, then by `layoutKey`) refits the view, clears the selection and
  drops a drag or label edit in progress; an echo of its own edit, with or
  without the positions, keeps the view. With `viewKey` set, only a change of
  `viewKey` refits (a stepper passes a constant key to keep the user's zoom).
  Types are in `graph/types.ts`.
- `TransitionTable.svelte` — table per §3.7: `automaton`, `classes?` (used as
  given), `names?`, `highlight?: { state?, states?, cell?: { state, column } }`
  (`states` marks several rows, e.g. an NFA's active set; the ε column comes
  last), `onCellClick?(state, column, symbols)` (`symbols` is null
  for ε), `compact?`, `caption?` (visually hidden). Default columns come from
  `tableColumns` in `table.ts`: classes of Σ and every label, with classes that
  every state treats alike merged into one column (`mergeEquivalentClasses`, so
  separate `[A-Z]` and `[a-z]` transitions to the same states share a column,
  headed by a named set such as `letter` when the merged class is one; with
  `names`, a named set never goes into an unnamed column, so `digit` and `_`
  stay apart unless their union is named, at any alphabet size), one column
  per symbol when there are at most 16 symbols (named sets stay whole), and a
  class only reached through `display` labels headed by that text (`other`),
  never merged, and listed last. Given `classes` are used as they are. The
  scanner-dfa tool's table T merges its label classes the same way, names
  included (its `other` column is never merged, so EOF keeps its entry).
- `layout.ts` — pure layout (`layoutAutomaton(a, { positions?, names?,
startLabel? })`) returning node geometry, one edge per (from, to, ε) keyed by
  `edgeKey`, the start arrow, and bounds; unit-tested. The start state ranks
  first even when other states have no way in, and the start arrow comes in
  from the left or the first side clear of states, edges and labels. Results
  are cached by `layoutKey(a, opts)` (structure only) and shared, so treat
  them as read-only; rebuilding the same machine as a new object is cheap.
  Machines up to 10 states try several dagre alignments; larger ones take
  one pass. To keep states in place while a construction grows (and to skip
  dagre while stepping), lay out the final machine once and pass its node
  centers as `positions`.
- `label-text.ts` — `parseLabelText` / `labelText`: the editable text form of a
  transition label (`0,1`, `a-z`, `ε`, `' '`, `[^\n]`, named sets). A spaced
  range (`a - z`) is an error; symbols spelled like a name are quoted.
- `edit.ts` — immutable editing operations used by the editor (add or remove
  states with renumbering, set edge labels, …). New symbols on an edge never
  merge into a transition with a `display` override.

### 5.2a Grammar components (`$lib/components/grammar/`)

- `ParseTreeView.svelte` — draws a `ParseNode` per §3.10 (root on top, plain
  lines, unboxed labels). Props: `tree`, `tone?` (color of the whole tree),
  `highlight?` (paths of nodes to mark as current / new / matched),
  `rejected?` (draw the X), `labels?` (per-node label override, e.g. instance
  subscripts `E0`, `T1`), `onnodeclick?`, `ariaLabel`. Scales to its container
  and scrolls inside its own box when very wide; with `maxHeight?` (a CSS
  length) a taller tree scrolls up and down in that same box, and `reveal?`
  (a path) scrolls the box to that node (centered across, near the top) whenever the tree or
  the path changes (`revealScroll` in `tree-layout.ts`).
  Bottom-up options: `layout?: 'tree' | 'baseline'` (default `'tree'`; §3.10
  baseline layout), `forest?` in place of `tree` (several trees over one
  baseline, always baseline; paths in `highlight`, `labels` and `onnodeclick`
  then start with the tree's index, `[2, 0]` = first child of the third
  tree), `marker?` (an up-arrow under the leaves after that many leaves, ε
  leaves counted; 0 = before the first; room for it is kept at both ends so
  moving it never resizes the drawing) and `minRows?` (least number of rows,
  so a tree built step by step keeps its height: pass the finished tree's
  `rows`). In a baseline layout a node's key is the range of leaves it covers,
  so nodes keep their place and move smoothly while a parse grows the tree;
  the marker slides too. The accessible name spells out a forest tree by
  tree and says where the marker stands (`↑ between int and )`).
- `tree-layout.ts` — pure layouts behind `ParseTreeView`. `layoutTree` takes
  `layout?`, `marker?` and `minRows?` besides `labels?`, `gap?`,
  `levelHeight?` and `padding?`; `layoutForest(roots, opts)` is always
  baseline. A `TreeLayout` has `kind`, `nodes`, `edges`, `leaves` (node
  indices left to right), `rows`, `baseline` (y of the leaves, null for
  `'tree'`), `marker` (`{ leaves, x, y1, y2 }` or null), `width` and
  `height`; each node has `row`
  (visual row from the top; the depth in a `'tree'` layout) and `root` (its
  tree in a forest). `neighborOf` moves along rows; `describeTree` /
  `describeForest` give the text form. The specs check, on lecture and random
  trees and forests: leaves on the last row in input order and evenly spaced,
  parents centered over their first and last child and above all of them,
  labels of a row at least `LABEL_GAP` apart, no line through another label,
  and no two lines crossing.
- `lr-item.ts` — LR items as the decks write them (§3.10). `ItemView` is
  `{ lhs, rhs, dot, lookaheads }` (several lookaheads for a merged item, none
  for an LR(0) item); an engine's item type maps onto it.
  `formatItem(item, 'bracketed' | 'spaced' | 'compact')` and `itemParts`
  (the same text in pieces, the dot its own piece); `mergeLookaheads`
  (`$/+`; `opts.order` fixes the order of the lookaheads) and
  `splitLookaheads`; `stateAnnotations` (`opts.start` names the augmented
  start symbol, which must not occur on a right-hand side: its complete item
  gives `accept on $` for the `$` lookahead and a reduction for any other,
  and an LR(0) item of it gives `accept`) and `annotationText`
  (`E → int on $, +`, `accept on $`);
  `joinSymbols(symbols, 'spaced' | 'compact' | 'hug')`, `symbolSeparators`,
  `productionText` (`E → E + (E)` with `'hug'`), `lookaheadText`.
- `LrItem.svelte` — one item inline (`item`, `style?` default `'bracketed'`),
  the dot as a red bullet (`--reject`).
- `LrState.svelte` — an item-set state box (Bottom-up Parsing III, slide 14):
  `number`, `items`, `style?` (default `'compact'`), `merge?` (default true:
  one line per item core, lookaheads `$/+`), `start?` (the augmented start
  symbol, whose complete item reads `accept on $`), `annotations?` (default:
  `stateAnnotations(items, { start })`), `highlight?` (line indices after
  merging) with `tone?` and `highlightName?` (default `'marked'`), `current?`
  (marks the whole state), `numberSide?`. Its accessible name lists the
  state, its items and its labels, and speaks the marks:
  `State 4, current; E → E+(•E), $/+; marked: E → •int, )/+; …`.
- `GrammarClasses.svelte` — the Venn diagram of grammar classes (Bottom-up
  Parsing III, slide 26), on the notation page and in tools. The optional
  `highlight` (a `GrammarPlace`, `{ lr, ll, ambiguous }`: the smallest LR and
  LL class a grammar is in) draws a marker where the grammar falls and names
  it in the accessible name. `ll` is `ll0`, `ll1`, `llk` (LL(k) but not
  LL(1)), `none` (no LL(k)), or null when the grammar is not LL(1) and its
  LL(k) membership is not decided: the marker is then a bar across the LL(k)
  border. `grammar-classes.ts` holds the regions, `classPoint` (null where the
  diagram has no region: not LR(1) and not known to be ambiguous; `x2` for the
  bar) and `placeText`. The drawing scales with its box (larger labels in a
  box under 480 px) and never scrolls.
- `GrammarEditor.svelte` — `CodeEditor` for grammar text with a `→ | ε` palette,
  highlighting of non-terminals / terminals / metasymbols, and diagnostics.
- `TokenStream.svelte` — a token string with an input pointer (`↑` under the
  next token), consumed tokens muted, and optional highlight ranges.
- `DerivationChain.svelte` — sentential forms joined by `→`, with the replaced
  non-terminal and its replacement marked, wrapping across lines.

### 5.2b Control-flow graph components (`$lib/components/cfg/`)

- `CfgView.svelte` — draws a `Cfg` (`theory/tac/blocks`) per §3.12 with
  dagre: blocks top to bottom in program order, a jump back to an earlier
  block routed back up (dashed), a jump to the block itself as a loop on its
  right side (`layoutCfg` in `cfg-layout.ts`). Props: `cfg`, `style?: 'slide' | 'code'`
  (`code` shows every instruction), `notes?: CfgAnnotations` (text before an
  instruction, after it and on edges, keyed by `edgeKey`), `current?` (the
  instruction being updated), `changed?`, `struck?` (dead code), `faint?`,
  `emphasize?` (note keys just changed), `blockNames?`, `ariaLabel`,
  `maxHeight?`. Its text form for screen readers is `describeCfg`.
- `TacListing.svelte` — numbered code with the same marks (`current`,
  `changed`, `struck`) and optional notes per instruction.
- `highlightTac` (CodeEditor highlighting from `scanTac`), and `code.ts`:
  `readCode(text)` (the instructions or the diagnostics, capped at
  `MAX_INSTRUCTIONS` = 400), `readNames(text)` and `badNames(names)` for the
  fields that take variable names.

### 5.3 UI kit (`$lib/components/ui/`)

`Button`, `IconButton`, `Toggle`, `SegmentedControl`, `Tabs`, `Panel`,
`Callout`, `Badge`, `Kbd`, `Select`, `NumberField`, `TextField`,
`CodeEditor` (monospace textarea with line numbers and diagnostic markers),
`RegexField` (single-line RE input with ε/ɸ/Σ/|/*/+ palette, inline
diagnostics, and an optional `highlight` range), `StepControls` + `Stepper` class (`stepper.svelte.ts`),
`PresetMenu` (grouped presets with citations), `CitationTag`, `CharStream`
(input characters with visible whitespace and highlight ranges), `StringSetView`,
`TokenPairs` (token output in either lecture format), `CopyLinkButton`,
`ToolPage`, `Disclosure` (for slide questions' answers), `SlidePresetNote`
(a preset's description and its slide questions, `SlideQuestion` in
`slide-question.ts`, each answer behind a `Disclosure`), `Updating` (a
delayed "Updating…" mark for results being recomputed) and the `WorkerTask`
class (§5.4).

### 5.4 Heavy work off the main thread

A computation that can take long enough to be felt while typing (building,
minimizing and comparing automata; enumerating languages; derivations; the
subset construction and its layouts) runs in a module Web Worker through
`WorkerTask` (`$lib/components/ui/worker-task.svelte.ts`). Parsing and
diagnostics stay on the page so they follow every keystroke.

```ts
// x.worker.ts: the worker's side
import { serveTask } from '$lib/components/ui/worker-protocol';
serveTask(computeViews); // (input) => output, pure; plain data in and out

// worker.ts (kept apart from the computation so the worker bundle does not include itself)
export const createWorker = () =>
	new Worker(new URL('./x.worker.ts', import.meta.url), { type: 'module' });

// the page
const task = new WorkerTask<Input, Output>({
	compute: computeViews, // also the fallback on the main thread
	worker: createWorker, // called on the first run, from an effect: never while prerendering
	initial: untrack(() => request), // computed at once, so the prerendered page shows it
	timeLimit, // default 5000 ms
	key, // request identity (default JSON.stringify)
	onresult // (output, input) => void, untracked
});
$effect(() => task.run(request));
```

- `task.output` / `task.input` are the newest finished result and the input it
  was computed for; `task.status` is `'idle' | 'working' | 'timed-out' |
'error'` (`task.error` holds the message).
- The latest request wins: one request runs at a time and at most one waits
  (a newer one replaces it); answers to older requests are dropped by id. A
  running request that a newer one has replaced is abandoned once it has run
  `restartAfter` ms (default 300): the worker restarts with the waiting
  request, so the newest request never waits long behind older work.
- A request still running after `timeLimit` ms is abandoned (the worker is
  terminated and a new one starts with the next request); the page shows a
  `Callout` saying the input takes too long. The clock starts once the worker
  has loaded (it posts `READY`).
- Without a worker (prerendering, tests, a worker that fails to load) the
  computation runs synchronously on the main thread.
- Inputs and outputs are copied with the structured clone algorithm: send
  plain data, and use `theory/automata/serialize.ts` (or a tool's own plain
  types) for engine objects, reviving them on the page so rendering code keeps
  working on CharSets.
- Never show a result as current when it is for other inputs: compare
  `task.input` with the current request, mark stale views with the global
  `stale-data` class (dimmed after a short pause), `aria-busy` and
  `<Updating />`, and show a result that belongs to something else (another
  test string, another tree node) only if it is drawn with what it is for.
  A note shown instead of a result ("the DFA has more than 300 states") that
  came from an earlier result is marked stale the same way. A placeholder that
  is the only content while a result is computed ("Comparing…") is an
  `<Updating standalone />`, which screen readers read as a status.

### 5.5 Practice exam (`$lib/components/exam/`, `routes/practice-exam/`)

The page draws an exam from a bank of questions, shows it on pages, and after
it is submitted scores it against the key. The engine is pure TS with specs
(`types`, `format`, `match`, `rng`, `draw`, `grade`, `attempt`, `validate`);
it knows nothing of this site's topics, which the route passes in.

**Questions** (`types.ts`). A `Question` is one of four kinds:

| Kind     | Shown as              | Key                                                        |
| -------- | --------------------- | ---------------------------------------------------------- |
| `select` | Select all that apply | 4–10 `options`, each `{ text, correct, why }`, ≥ 1 correct |
| `choice` | Multiple choice       | 3–6 options, exactly one correct                           |
| `fill`   | Fill in the blank     | 1–8 `blanks`, each `{ answer, accept?, match?, label? }`   |
| `open`   | Written answer        | a model `answer` and a `rubric` of 2–6 points              |

Every question has an `id` (`<topic>-<words>`), a `topic`, a `prompt`, an
optional `code` block, a `cite` (the slide its key rests on) and an
`explanation`; `group` ties questions of which an exam takes at most one, and
`tool` names the tool that works such a problem. Text carries three marks
(`format.ts`): `` `code` ``, `**strong**` and `[[n]]`, the place of blank _n_
in a prompt or a code block (a blank without a mark is listed under the prompt
with its `label`). A code block stands before the first paragraph of the
prompt that holds a blank (`aroundCode`), otherwise after the prompt.
`pointsOf` gives a question its own `points` or its kind's (choice 2, fill 2
a blank up to 6, select and open 4).

**The bank** (`routes/practice-exam/bank/`). One file per topic of
`topics.ts`, in the order of the final review list, each exporting
`questions: Question[]` as plain data with a type import only. A file's spec
runs `fileProblems` (`bank/check.ts`): the rules of `validate.ts` (ids,
lengths, option counts, exactly one correct choice, blank marks that match the
blanks, a key its own blank accepts, citations in the deck catalog, a tool in
the registry, no wording the site's copy never uses, no person, place or course
named), the file's topic and id prefix, and a cited deck among the topic's
decks. Where a key is something an engine of `theory/` computes (FIRST and
FOLLOW sets, a parse table, an LR automaton, a liveness or constant
propagation result, a coloring, a stack machine run), the spec computes it and
compares, so a key cannot drift from the tools. `bank.spec.ts` checks the bank
as a whole: its size, its mix of kinds, and that default exams hold every
topic.

Writing rules for a question: its key follows from the slide it cites and
from its wording alone, with every assumption stated (the convention, the
program point, "by the rules of the slides"); a word the key turns on is
marked `**strong**`; options are each true or false on their own, never refer
to each other or to their position (they are shuffled), and each has a `why`;
a blank has one short answer, with other spellings in `accept`; notation is
the decks' (§3). Select-all is the main kind, multiple choice the rare one.

**Drawing** (`draw.ts`). `drawExam(bank, topics, settings, seed, seen)` is a
pure function of its arguments (`rng.ts` is a seeded generator): the same seed
and settings give the same exam. `ExamSettings` holds `count` (5–40, default
18), `pages` (1–8, default 5), `order` (`random` or `topics`),
`shuffleOptions`, `topics` (none chosen means all), `minutes` (0 for no
limit, default 120), `preferUnseen` and the select-all `scheme`. Questions
are shared out over the chosen topics by their `weight` and over the kinds by
`KIND_SHARE` (largest remainders, `quotas`, capped by what the bank holds,
where a `group` counts once: `drawable`); the seed decides which of two topics
of equal weight gets a share left over between them. Each pick takes a
question drawn fewer times before (`seen`, when `preferUnseen`), then one that
fills a topic and a kind still under quota, a rarer kind before a commoner
one, one per `group`. `pageSizes` spreads the
questions over the pages (18 on 5 pages: 4, 4, 4, 3, 3). `redraw` gives the
same questions in a new order.

**Scoring** (`grade.ts`). `grade(question, answer, scheme, self)` gives a
`Mark`: points, points earned (`null` for a written answer not scored yet),
an outcome and which parts were right. Select-all schemes carry the names
quiz software gives them: `right-minus-wrong` (the default: options marked
rightly minus options marked wrongly, over the number of options, not below
zero), `correct-answers` (the share of options marked rightly) and
`all-or-nothing`; a select-all question with nothing selected earns nothing.
A blank earns its share when `matches` accepts what was typed (`match.ts`:
`text` ignores case, spacing, hyphens and a leading article, but keeps a
minus or slash next to a digit (`-2` is not `2`) and the case of a lone letter
(`b` is not `B`); `number` reads decimals, fractions and hex and drops a unit;
`set` and `sequence` split lists and compare items as `code` does, again
ignoring case except in a lone letter; `code` ignores spacing only; `->`, `epsilon`, `<=`, `bottom`, `top` and
subscript digits read as the decks' symbols). The results let the writer
count a typed answer the key did not accept, and score a written answer by
ticking the rubric points it makes (`SelfMark`); the page never scores free
text itself. The "To score" view lists the questions that were unscored when
it was opened, so a question stays in view while its points are ticked.

**An attempt** (`attempt.ts`) is the exam, the answers, the flags, the page,
and the start and submit times. The page keeps four values in `localStorage`
through `$lib/checklist.ts` (guarded as the review lists' are): the attempt,
the settings, how often each question was drawn, and the last 20 results.
`parseAttempt` and its siblings take stored text apart field by field and
drop what does not fit the bank as it is now (a question that has left the
bank ends a stored attempt). The prerendered page is the setup form with the
default settings; stored values come in after mount.

**Components.** `ExamSetup` (settings, the plan in words, a stored exam to
resume, earlier results), `ExamRunner` (a page of `QuestionCard`s; a bar that
stays in view with the page, the count answered and the clock; a navigator
with one button per question, marked answered, partly answered or flagged,
beside the page from 1000 px up and opened from the bar's "Questions" button
below that; previous and next page; submitting behind a panel that lists what
is not answered), `ExamResults` (the score, points by topic, each question as a
`QuestionReview`: every option with whether it is a correct answer, whether
it was selected, and why; typed answers beside the key; the model answer and
its rubric; the explanation, the citation as a `CitationTag`, and links to
the topic on the final review list and to the tool). Contracts:

- Moving between setup, exam and results, and between pages, moves focus to
  the heading of what is now shown. Every question has a heading
  (`#question-n`), so the navigator's buttons and the results' links are jumps
  a screen reader announces.
- The navigator's buttons are one tab stop (a toolbar with a roving
  `tabindex`: the arrow keys, Home and End move between them), so Tab goes
  from the bar to the questions without passing every number. Escape closes
  the panel that asks before submitting or ending, and focus returns to the
  button that opened it.
- The clock is a `role="timer"`; a polite status says when 10 minutes and 1
  minute are left and when time is up. Time running out never submits or
  locks the exam: a note says so and the exam stays open.
- Nothing about the key is in the DOM before the exam is submitted.
- The page says that its questions and keys were written by an AI model and
  not checked by anyone who teaches the course, above the settings and again
  above the key; the links to the page (home, final review list) say
  "AI-written". `page.spec.ts` checks all three.

## 6. Quality bar

- `npm run lint`, `npm run check`, `npm test`, `npm run build` all pass.
- Engine: unit tests for every exported function, including golden tests that
  reproduce the slide artifacts exactly.
- UI: works at 360 px wide and on desktop, in light and dark themes, with
  keyboard only. No console errors.
- Contrast (WCAG AA) in both themes: text 4.5:1, large text and meaningful
  graphics 3:1. The color tokens are chosen for it (`ui/tokens.spec.ts`):
  `--text-3` and the semantic and token colors read as text on `--bg`,
  `--surface`, `--surface-2`, `--surface-3` and every `-soft` fill; `--active`
  and `--dead` are for strokes and fills (3:1), and text in those colors takes
  `--active-text` and `--dead-text` (`toneStyle` sets `--tone-text` for text in
  a tone). Dim text with a quieter token, not with `opacity`. With a build in
  `vite preview` on port 5193, `node scripts/contrast-audit.mjs` measures every
  text node of every page, in every tab, preset and step (the practice exam
  through an exam and its results), in both themes, and fails on a
  complementary landmark inside another landmark.
- Landmarks: no `<aside>` (`tools/landmarks.spec.ts`). A note beside a tool's
  input is a named group (`<div role="group" aria-label>`); a side table of
  contents is a plain `<div>` around its `<nav>`.
- Prerendering: every route must prerender (no `window` access at module top
  level; read the URL hash in `onMount`/`$effect`).
