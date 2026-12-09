import { describe, expect, it } from 'vitest';
import { itemsOf } from '$lib/components/exam/match';
import type { Question } from '$lib/components/exam/types';
import { compile as compileCminus, type Phase } from '$lib/theory/cminus/compile';
import { quadText } from '$lib/theory/cminus/ir';
import { compile } from '$lib/tools/phases/pipeline';
import { SLIDE_4_DECLS } from '$lib/tools/phases/presets';
import { scan } from '$lib/tools/phases/scanner';
import type { Decl } from '$lib/tools/phases/semantic';
import { formatQuad } from '$lib/tools/phases/tac';
import { formatInstr } from '$lib/tools/phases/vax';
import { counts } from '$lib/tools/t-diagrams/architecture';
import { fileProblems, kindCounts } from './check';
import { questions } from './phases';

describe('practice exam bank: phases', () => {
	it('has no question with a problem', () => {
		expect(fileProblems(questions, 'phases')).toEqual([]);
	});

	it('is mostly select-all and fill-in questions, with few multiple choice', () => {
		const counts = kindCounts(questions);
		expect(counts.select).toBeGreaterThanOrEqual(counts.choice * 3);
		expect(counts.select + counts.fill).toBeGreaterThanOrEqual(questions.length * 0.65);
		expect(counts.open).toBeGreaterThanOrEqual(2);
	});
});

/** The question of the file with this id, which is of this kind. */
function question<K extends Question['kind']>(id: string, kind: K): Extract<Question, { kind: K }> {
	const q = questions.find((x) => x.id === id);
	if (!q || q.kind !== kind) throw new Error(`no ${kind} question ${id}`);
	return q as Extract<Question, { kind: K }>;
}

/** A line with each run of spaces as one space and none at its ends. */
const squeeze = (line: string) => line.trim().replace(/\s+/g, ' ');

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

describe('phases: keys the engines compute', () => {
	/** The statement of Intro (cont’d): Compiler architecture, slide 4, under the given assumptions. */
	function run(decls: readonly Decl[]) {
		const c = compile('A = B1 + C;', decls);
		expect(c.stoppedAt).toBeNull();
		return {
			tokens: c.scan.tokens.map((t) => `${t.kind} ${t.lexeme}`),
			tree: c.parse!.program,
			annotated: c.semantic!.stmts,
			tac: c.tac!.map(formatQuad),
			optimized: c.optimized!.quads.map(formatQuad),
			code: c.code!.map(formatInstr),
			peephole: c.peephole!.code.map(formatInstr)
		};
	}
	/** The slide's assumptions with one declaration changed. */
	const withDecl = (name: string, change: Partial<Decl>): Decl[] =>
		SLIDE_4_DECLS.map((d) => (d.name === name ? { ...d, ...change } : { ...d }));

	it('phases-example-outputs: the output of each phase, and the order of the phases', () => {
		const q = question('phases-example-outputs', 'fill');
		// The blocks (a) to (d) of the code block, each as its lines.
		const blocks = new Map<string, string[]>();
		let letter = '';
		for (const line of q.code!.split('\n')) {
			const head = /^\((\w)\)(.*)$/.exec(line);
			if (head) letter = head[1];
			const text = squeeze(head ? head[2] : line);
			if (text) blocks.set(letter, [...(blocks.get(letter) ?? []), text]);
		}
		const slide = run(SLIDE_4_DECLS);
		// The slide's assembly code assumes that r2 already holds B1 as a float, and the question
		// says so. The engine's code starts with that conversion (CVTLF B1,r2), left out here.
		const afterConversion = (code: string[]) => code.filter((i) => !i.startsWith('CVTLF'));
		// The four phases in the order they run, with the output of each.
		const outputs: [string, string[]][] = [
			['intermediate code generator', slide.tac],
			['optimizer', slide.optimized],
			['code generator', afterConversion(slide.code)],
			['peephole optimizer', afterConversion(slide.peephole)]
		];
		// Blanks 1 to 4 name the phase of (a) to (d).
		const letters = ['a', 'b', 'c', 'd'];
		const letterOf = (phase: string) => letters.find((_, i) => q.blanks[i].answer === phase);
		for (const [phase, output] of outputs) {
			const l = letterOf(phase);
			expect(l, phase).toBeDefined();
			expect(blocks.get(l!), phase).toEqual(output);
		}
		expect(itemsOf(q.blanks[4].answer)).toEqual(outputs.map(([phase]) => letterOf(phase)));
	});

	it('phases-example-assumptions: what a changed assumption changes', () => {
		const q = question('phases-example-assumptions', 'select');
		const slide = run(SLIDE_4_DECLS);
		const b1Float = run(withDecl('B1', { type: 'float' }));
		const cVariable = run(withDecl('C', { value: '' }));

		// The code block: the intermediate code on the left, the optimizer's output on the right.
		const [head, ...rows] = q.code!.split('\n');
		const right = head.indexOf('Optimizer');
		const column = (from: number, to?: number) =>
			rows.map((r) => squeeze(r.slice(from, to))).filter((r) => r !== '');
		expect(column(0, right)).toEqual(slide.tac);
		expect(column(right)).toEqual(slide.optimized);

		// Each option, by words of its text, with what the engine finds.
		const found: [RegExp, boolean][] = [
			[/B1 is float.* scanner outputs the same tokens/, same(b1Float.tokens, slide.tokens)],
			[
				/B1 is float.* parser outputs the same abstract syntax tree/,
				same(b1Float.tree, slide.tree)
			],
			[
				/B1 is float.* semantic analyzer outputs the same annotated abstract syntax tree/,
				same(b1Float.annotated, slide.annotated)
			],
			[
				/B1 is float.* intermediate code has no `int2fp` quadruple/,
				!b1Float.tac.some((quad) => quad.startsWith('int2fp'))
			],
			[
				/C is a float variable.* output of the intermediate code generator changes/,
				!same(cVariable.tac, slide.tac)
			],
			[
				/C is a float variable.* output of the optimizer still contains `#2\.3`/,
				cVariable.optimized.some((quad) => quad.includes('#2.3'))
			],
			[
				/C is a float variable.* `int2fp` is still applied to B1/,
				cVariable.tac.some((quad) => quad.startsWith('int2fp B1 '))
			]
		];
		expect(q.options.length).toBe(found.length);
		q.options.forEach((o, i) => {
			expect(o.text).toMatch(found[i][0]);
			expect(o.correct, o.text).toBe(found[i][1]);
		});

		// The explanation, sentence by sentence. Neither change reaches the scanner or the parser.
		expect(q.explanation).toMatch(/scanner and the parser output what they did before/);
		for (const changed of [b1Float, cVariable]) {
			expect(changed.tokens).toEqual(slide.tokens);
			expect(same(changed.tree, slide.tree)).toBe(true);
		}
		// The type of B1 changes every output from the semantic analyzer onward.
		expect(q.explanation).toMatch(
			/type of B1 changes the outputs from the semantic analyzer onward/
		);
		expect(same(b1Float.annotated, slide.annotated)).toBe(false);
		for (const phase of ['tac', 'optimized', 'code', 'peephole'] as const)
			expect(b1Float[phase], phase).not.toEqual(slide[phase]);
		// Whether C is a constant: the intermediate code is the same, and the optimizer's output
		// and the assembly code have C where they had #2.3. The explanation says nothing of the
		// annotated tree here: the tool marks the constant in it (C [float const]), and what the
		// slide's own tree shows is not recorded.
		expect(q.explanation).toMatch(
			/does not change the intermediate code.* changes the output of the optimizer.* and the assembly code/
		);
		expect(q.explanation).not.toMatch(/phase that uses the assumption onward/);
		expect(cVariable.tac).toEqual(slide.tac);
		const cForConstant = (lines: string[]) => lines.map((l) => l.replace('#2.3', 'C'));
		for (const phase of ['optimized', 'code', 'peephole'] as const) {
			expect(cVariable[phase], phase).not.toEqual(slide[phase]);
			expect(cVariable[phase], phase).toEqual(cForConstant(slide[phase]));
		}
	});

	it('phases-scan-count: the tokens of the source string', () => {
		const q = question('phases-scan-count', 'fill');
		const { tokens, diagnostics } = scan(q.code!);
		expect(diagnostics).toEqual([]);
		expect(tokens.length).toBe(Number(q.blanks[0].answer));
		expect(tokens.filter((t) => t.kind === 'ID').length).toBe(Number(q.blanks[1].answer));
		expect(tokens[4].lexeme).toBe(q.blanks[2].answer);
	});

	it('phases-error-phase: the first phase that reports each error', () => {
		const q = question('phases-error-phase', 'select');
		// The C- compiler stops at the first phase that reports an error. As in the question, `$`
		// and `@` are part of no token of C-. A fragment stands in a function here, since C- has
		// no statement outside one.
		const name: Partial<Record<Phase, string>> = {
			scanner: 'lexical analysis',
			parser: 'parsing',
			semantic: 'semantic analysis'
		};
		const programs: Record<string, string> = {
			'int total$ = 0;': 'void main(void) { int total$ = 0; }',
			'while (i < 10 { i = i + 1; }': 'void main(void) { int i; while (i < 10 { i = i + 1; } }',
			'return 1 + ;': 'int main(void) { return 1 + ; }',
			'int a; a = b + 1;': 'void main(void) { int a; a = b + 1; }',
			// C- has no float: the second declaration of f is restated as an int.
			'int f; float f;': 'void main(void) { int f; int f; }',
			'x = y @ 2;': 'void main(void) { int x; int y; x = y @ 2; }'
		};
		const firstPhase = (program: string) => {
			const stopped = compileCminus(program).stoppedAt;
			return stopped === null ? undefined : name[stopped];
		};
		const fragments: string[] = [];
		for (const o of q.options) {
			const m =
				/^`([^`]+)`.* is first detected by (lexical analysis|parsing|semantic analysis)/.exec(
					o.text
				);
			if (!m) continue;
			fragments.push(m[1]);
			expect(programs[m[1]], o.text).toBeDefined();
			expect(o.correct, o.text).toBe(firstPhase(programs[m[1]]) === m[2]);
		}
		expect(fragments.sort()).toEqual(Object.keys(programs).sort());

		// The one option without a fragment leaves a type error to the code generator. In C-, the
		// value of a void function assigned to an int is a type error in a well-formed program.
		const typeError = q.options.filter((o) => /type error/.test(o.text));
		expect(typeError.length).toBe(1);
		expect(typeError[0].text).toMatch(/left for the code generator to detect/);
		const first = firstPhase('void f(void) { } void main(void) { int x; x = f(); }');
		expect(typeError[0].correct).toBe(first !== 'semantic analysis');
	});

	it('phases-mxn-count: complete compilers without an IR, components with one', () => {
		const q = question('phases-mxn-count', 'fill');
		const sizes = /(\d+) source languages and (\d+) target architectures/.exec(q.prompt);
		expect(sizes).not.toBeNull();
		const [m, n] = [Number(sizes![1]), Number(sizes![2])];
		// `counts` follows Intro (cont’d), slide 6, where the common optimizer is a component too
		// (m + 1 + n). The question counts front ends and back ends alone (Code Generation,
		// slide 2: M + N components sharing one central optimizer), so one is taken off.
		const start = counts(m, n);
		const sixthLanguage = counts(m + 1, n);
		const fourthTarget = counts(m + 1, n + 1);
		expect(q.blanks.map((b) => Number(b.answer))).toEqual([
			start.separate,
			start.components - 1,
			sixthLanguage.separate - start.separate,
			sixthLanguage.components - start.components,
			fourthTarget.separate - sixthLanguage.separate
		]);
	});

	it('phases-times-zero: the multiplication of floats by 0 is kept, that of ints is not', () => {
		const q = question('phases-times-zero', 'open');
		const float = (name: string): Decl => ({ name, type: 'float', value: '' });
		const c = compile('X = Y * 0;', [float('X'), float('Y')]);
		expect(c.stoppedAt).toBeNull();
		// The optimizer of the phases tool does not make the replacement the question asks about.
		expect(c.optimized!.quads.map(formatQuad)).toEqual(['* Y #0.0 X']);
		expect(q.rubric[0]).toMatch(/is not correct when X and Y are floats/);
		// The values the prompt and the key name, in IEEE 754 arithmetic.
		expect(q.prompt).toMatch(
			/product of 0 and NaN.* and the product of 0 and an infinity are both NaN/
		);
		expect(q.rubric[0]).toMatch(/NaN or an infinity.*NaN.*negative zero/);
		for (const y of [Number.NaN, Infinity, -Infinity]) expect(y * 0).toBeNaN();
		expect(Object.is(-1.5 * 0, -0)).toBe(true);
		// For ints the replacement is correct: the C- optimizer, whose variables are ints, makes it.
		expect(q.rubric[2]).toMatch(/For ints the replacement is correct/);
		const ints = compileCminus('void main(void) { int x; int y; x = y * 0; }');
		expect(ints.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		const { program } = ints.optimized!;
		const main = program.functions[program.functions.length - 1];
		expect(program.quads.slice(main.from + 1, main.to - 1).map(quadText)).toEqual(['x := 0']);
	});
});
