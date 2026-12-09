import { describe, expect, it } from 'vitest';
import { codeKey, itemsOf } from '$lib/components/exam/match';
import type { Question } from '$lib/components/exam/types';
import { buildCfg, leaders, unreachableBlocks, type CfgEdge } from '$lib/theory/tac/blocks';
import { constantPropagation } from '$lib/theory/tac/constprop';
import {
	applyPass,
	applyPasses,
	evaluate,
	PASS_TITLES,
	PASSES,
	type PassResult
} from '$lib/theory/tac/local';
import { parseTac, printInstr, printRhs } from '$lib/theory/tac/parse';
import { deadAfter, parseAsm, peephole, PEEPHOLE_RULES, printAsm } from '$lib/theory/tac/peephole';
import { defOf, usesOf, variablesOf, type TacInstr, type TacOperand } from '$lib/theory/tac/types';
import { fileProblems, kindCounts } from './check';
import { questions } from './local-opt';

describe('practice exam bank: local-opt', () => {
	it('has no question with a problem', () => {
		expect(fileProblems(questions, 'local-opt')).toEqual([]);
	});

	it('is mostly select-all and fill-in questions, with few multiple choice', () => {
		const counts = kindCounts(questions);
		expect(counts.select).toBeGreaterThanOrEqual(counts.choice * 3);
		expect(counts.select + counts.fill).toBeGreaterThanOrEqual(questions.length * 0.65);
		expect(counts.open).toBeGreaterThanOrEqual(2);
	});
});

/**
 * The keys below are results of computations that the engines of
 * `$lib/theory/tac` perform. Each test takes the question's own code, runs the
 * engine on it and compares the result with the key.
 */
describe('local-opt: keys the engines compute', () => {
	type Kind = Question['kind'];
	function question<K extends Kind>(id: string, kind: K): Extract<Question, { kind: K }> {
		const q = questions.find((x) => x.id === id);
		if (!q || q.kind !== kind) throw new Error(`no ${kind} question ${id}`);
		return q as Extract<Question, { kind: K }>;
	}

	/** Three-address code as the engine reads it; a text that does not parse fails the test. */
	function tac(text: string): TacInstr[] {
		const { program, diagnostics } = parseTac(text);
		const errors = diagnostics.filter((d) => d.severity === 'error');
		if (!program || errors.length) throw new Error(`does not parse: ${text}`);
		return program.instrs;
	}

	/** A question's code without the numbers in front of its lines: line n of the text is line n. */
	const unnumbered = (code: string) =>
		code
			.split('\n')
			.map((l) => l.replace(/^\s*\d+\.\s+/, ''))
			.join('\n');

	/** The pieces of a text that stand between backticks. */
	const quoted = (text: string) => [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]);

	const print = (instrs: readonly TacInstr[]) => instrs.map(printInstr);
	const ascending = (xs: readonly number[]) => [...xs].sort((a, b) => a - b);
	const lineNumbers = (key: string) => ascending(itemsOf(key).map(Number));

	/** A blank's key with the marks of the other blanks filled in: `[[n]]` becomes the key of blank n. */
	const filled = (text: string, q: Extract<Question, { kind: 'fill' }>) =>
		text.replace(/\[\[(\d+)\]\]/g, (_, n: string) => q.blanks[Number(n) - 1].answer);

	/** Runs assignments one after the other from the given values, with the engine's arithmetic. */
	function run(instrs: readonly TacInstr[], values: Record<string, number>) {
		const env = { ...values };
		const value = (o: TacOperand) => (o.kind === 'const' ? o.value : env[o.name]);
		for (const s of instrs) {
			if (s.kind === 'copy') env[s.dst] = value(s.src);
			else if (s.kind === 'binary') env[s.dst] = evaluate(s.op, value(s.left), value(s.right))!;
			else throw new Error(`not an assignment: ${printInstr(s)}`);
		}
		return env;
	}

	/** Values to try a rewriting on. */
	const SAMPLES = [-7, -2, -1, 0, 1, 2, 3, 5, 11];
	const pairs = SAMPLES.flatMap((p) => SAMPLES.map((r) => [p, r] as const));

	const blockToBlock = (e: CfgEdge): e is CfgEdge & { from: number; to: number } =>
		typeof e.from === 'number' && typeof e.to === 'number';

	it('local-opt-leaders-and-edges: leaders, edges and blocks with two outgoing edges', () => {
		const q = question('local-opt-leaders-and-edges', 'fill');
		const instrs = tac(unnumbered(q.code!));
		const cfg = buildCfg(instrs);
		const edges = cfg.edges.filter(blockToBlock);

		const leaderLines = leaders(instrs).map((l) => instrs[l.index].line!);
		expect(leaderLines).toEqual(lineNumbers(q.blanks[0].answer));
		expect(edges.length).toBe(Number(q.blanks[1].answer));
		const two = cfg.blocks.filter((b) => edges.filter((e) => e.from === b.id).length === 2);
		expect(two.length).toBe(Number(q.blanks[2].answer));
	});

	it('local-opt-cfg-edges: the edges between the blocks the prompt names', () => {
		const q = question('local-opt-cfg-edges', 'select');
		const instrs = tac(unnumbered(q.code!));
		const cfg = buildCfg(instrs);
		const firstLine = (id: number) => instrs[cfg.blocks[id].start].line!;
		// "lines 1–2, lines 3–4, line 5, lines 6–7 and line 8"
		expect(cfg.blocks.map((b) => firstLine(b.id))).toEqual([1, 3, 5, 6, 8]);

		const edges = new Set(
			cfg.edges.filter(blockToBlock).map((e) => `${firstLine(e.from)} → ${firstLine(e.to)}`)
		);
		let correct = 0;
		for (const o of q.options) {
			// "From the block of lines 3–4 to the block of line 5.", "… to itself."
			const [from, to = from] = [...o.text.matchAll(/lines? (\d+)/g)].map((m) => Number(m[1]));
			expect(edges.has(`${from} → ${to}`), o.text).toBe(o.correct);
			if (o.correct) correct++;
		}
		expect(correct).toBe(edges.size);
	});

	it('local-opt-algebraic-rewrites: which rewritings keep the values, and which the pass makes', () => {
		const q = question('local-opt-algebraic-rewrites', 'select');
		for (const o of q.options) {
			// "`x := x * 0` is deleted.", "`x := x * 15` becomes `t := x << 4` followed by `x := t - x`."
			const [original, ...rest] = quoted(o.text).map((text) => tac(text)[0]);
			const same = pairs.every(([x, y]) => {
				const a = run([original], { x, y });
				const b = run(rest, { x, y });
				return a.x === b.x && a.y === b.y;
			});
			expect(same, o.text).toBe(o.correct);
			if (o.correct)
				expect(print(applyPass([original], 'algebraic').after), o.text).toEqual(print(rest));
		}
	});

	it('local-opt-algebraic-shift-amounts: the rewritings of the algebraic pass', () => {
		const q = question('local-opt-algebraic-shift-amounts', 'fill');
		for (const line of filled(q.code!, q).split('\n')) {
			const [left, right] = line.split('⇒');
			expect(print(applyPass(tac(left), 'algebraic').after), line).toEqual(print(tac(right)));
		}
	});

	it('local-opt-folding-branches: what folding makes of the branches, and what it leaves unreachable', () => {
		const q = question('local-opt-folding-branches', 'select');
		const before = tac(unnumbered(q.code!));
		const folded = applyPass(before, 'fold');
		/** What stands in the place of a line the pass changed; nothing when it is deleted. */
		const now = new Map(
			folded.changes.map((c) => [before[c.index].line!, c.output.map((i) => folded.after[i])])
		);
		expect([...now.keys()]).toEqual([1, 3]);

		const cfg = buildCfg(folded.after);
		const unreachable = new Set(
			unreachableBlocks(cfg).flatMap((id) =>
				folded.after.slice(cfg.blocks[id].start, cfg.blocks[id].end).map((s) => s.line)
			)
		);
		// The value of x where the result returns it, by constant propagation over the result.
		const cp = constantPropagation(folded.after);
		const returns = cp.flow.stmts.findIndex((i) => folded.after[i].kind === 'return');

		for (const o of q.options) {
			const line = Number(/line (\d+)/i.exec(o.text)?.[1]);
			let holds: boolean;
			if (/is deleted\.$/.test(o.text)) holds = now.get(line)!.length === 0;
			else if (/is replaced by/.test(o.text))
				holds = print(now.get(line)!).join() === quoted(o.text)[0];
			else if (/no path from the initial node/.test(o.text)) holds = unreachable.has(line);
			else if (/returns 1\.$/.test(o.text)) holds = cp.in[returns].x === 1;
			else throw new Error(`no check for: ${o.text}`);
			expect(holds, o.text).toBe(o.correct);
		}
	});

	it('local-opt-single-assignment-rewrite: the block in single assignment form', () => {
		const q = question('local-opt-single-assignment-rewrite', 'fill');
		const before = tac(unnumbered(q.code!));
		// `s` is the block's result, so no name is copied back at the end of the block.
		const after = applyPass(before, 'ssa', { liveOnExit: ['s'] }).after;
		expect(after).toHaveLength(before.length);
		expect(codeKey(printInstr(after[1]))).toBe(codeKey(q.blanks[0].answer));
		expect(codeKey(printInstr(after[4]))).toBe(codeKey(q.blanks[1].answer));
		const old = new Set(variablesOf(before));
		const fresh = variablesOf(after).filter((name) => !old.has(name));
		expect(fresh.length).toBe(Number(q.blanks[2].answer));
	});

	/** The options "… line N by `statement` …" of a question: whether line N then assigns the same value. */
	function replacements(q: Extract<Question, { kind: 'select' }>, inputs: readonly string[]) {
		const before = tac(unnumbered(q.code!));
		return q.options.flatMap((o) => {
			const m = /line (\d+) by `([^`]+)`/i.exec(o.text);
			if (!m) return [];
			const at = Number(m[1]) - 1;
			const statement = tac(m[2])[0];
			const target = defOf(before[at])!;
			expect(defOf(statement), o.text).toBe(target);
			const changed = [...before.slice(0, at), statement];
			const same = pairs.every(([p, r]) => {
				const values = Object.fromEntries(inputs.map((name, i) => [name, [p, r][i]]));
				return run(before.slice(0, at + 1), values)[target] === run(changed, values)[target];
			});
			return [{ option: o, at, statement: printInstr(statement), same }];
		});
	}

	it('local-opt-cse-without-single-assignment: the replacements that keep the value', () => {
		const q = question('local-opt-cse-without-single-assignment', 'select');
		const eliminated = print(applyPass(tac(unnumbered(q.code!)), 'cse').after);
		const checked = replacements(q, ['b', 'c']);
		expect(checked).toHaveLength(q.options.length);
		for (const { option, at, statement, same } of checked) {
			expect(same, option.text).toBe(option.correct);
			// The pass makes exactly the replacements that are keyed as correct.
			expect(eliminated[at] === statement, option.text).toBe(option.correct);
		}
	});

	it('local-opt-copy-propagation-reassigned: where the copies hold', () => {
		const q = question('local-opt-copy-propagation-reassigned', 'select');
		const before = tac(unnumbered(q.code!));
		const propagated = print(applyPass(before, 'copy').after);
		const checked = replacements(q, ['b']);
		expect(checked).toHaveLength(4);
		for (const { option, at, statement, same } of checked) {
			expect(same, option.text).toBe(option.correct);
			expect(propagated[at] === statement, option.text).toBe(option.correct);
		}

		// In single assignment form (line 3 assigns b1, line 5 a1), no use of `a` is left after line 1.
		const [ssa, copy] = applyPasses(before, ['ssa', 'copy'], { liveOnExit: ['e'] });
		expect(print(ssa.after).filter((s) => /^(b1|a1) :=/.test(s))).toHaveLength(2);
		const usesLeft = copy.after.slice(1).some((s) => usesOf(s).includes('a'));
		const inForm = q.options.find((o) => /single assignment form/.test(o.text))!;
		expect(!usesLeft).toBe(inForm.correct);

		// Copy propagation keeps the copy itself.
		const deletes = q.options.find((o) => /deletes the copy/.test(o.text))!;
		expect(propagated.length < before.length).toBe(deletes.correct);
		expect(propagated[0]).toBe('a := b');
	});

	it('local-opt-copy-and-fold-trace: copy propagation and constant folding until neither changes the block', () => {
		const q = question('local-opt-copy-and-fold-trace', 'fill');
		// Two columns: the block on the left, the final block with its blanks on the right.
		const columns = q.code!.split('\n').map((l) => l.split(/\s{2,}/));
		let code = tac(columns.map((c) => c[0]).join('\n'));
		for (let changed = true; changed;) {
			changed = false;
			for (const pass of ['copy', 'fold'] as const) {
				const r = applyPass(code, pass);
				if (r.changes.length) changed = true;
				code = r.after;
			}
		}
		const final = filled(columns.map((c) => c[c.length - 1]).join('\n'), q);
		expect(print(code)).toEqual(print(tac(final)));
	});

	const SLIDE_STEPS = ['algebraic', 'copy', 'fold', 'cse', 'copy', 'dead'] as const;

	it('local-opt-worked-example-trace: the block after each step of the slides', () => {
		const q = question('local-opt-worked-example-trace', 'fill');
		const steps = applyPasses(tac(q.code!), SLIDE_STEPS, { liveOnExit: ['g'] }).map((r) => r.after);
		const rhs = (step: number, statement: number) => printRhs(steps[step][statement])!;
		// The prompt gives the algebraic step.
		expect(print(steps[0])[0]).toBe('a := x * x');
		expect(print(steps[0])[4]).toBe('e := b + b');
		const computed = [
			rhs(1, 3),
			rhs(1, 4),
			rhs(2, 4),
			rhs(3, 3),
			rhs(4, steps[4].length - 1),
			String(steps[5].length)
		];
		expect(computed.map(codeKey)).toEqual(q.blanks.map((b) => codeKey(b.answer)));
	});

	it('local-opt-worked-example-constant: the step that turns e := b + b into e := 3 + 3', () => {
		const q = question('local-opt-worked-example-constant', 'choice');
		// The worked example is the code of the trace question; this question shows none of its own.
		const example = tac(question('local-opt-worked-example-trace', 'fill').code!);
		const algebraic = applyPass(example, 'algebraic').after;
		expect(print(algebraic)[4]).toBe('e := b + b');
		const makers = PASSES.filter(
			(pass) => print(applyPass(algebraic, pass, { liveOnExit: ['g'] }).after)[4] === 'e := 3 + 3'
		);
		expect(makers).toEqual(['copy']);
		expect(q.options.filter((o) => o.correct).map((o) => o.text)).toEqual([PASS_TITLES.copy]);
	});

	it('local-opt-dead-code-rounds: the lines dead code elimination removes, alone and after copy propagation', () => {
		const q = question('local-opt-dead-code-rounds', 'fill');
		const before = tac(unnumbered(q.code!));
		// The engine decides by liveness, with `f` live at the end of the block. On this block that
		// removes the same statements as the slides' rule (w appears nowhere else), applied repeatedly.
		const removed = (r: PassResult) => r.changes.map((c) => c.index + 1);
		const alone = applyPass(before, 'dead', { liveOnExit: ['f'] });
		expect(removed(alone)).toEqual(lineNumbers(q.blanks[0].answer));
		const [copy, dead] = applyPasses(before, ['copy', 'dead'], { liveOnExit: ['f'] });
		expect(copy.after).toHaveLength(before.length);
		expect(removed(dead)).toEqual(lineNumbers(q.blanks[1].answer));
	});

	it('local-opt-one-pass-applies: the passes that change the block when applied alone', () => {
		const q = question('local-opt-one-pass-applies', 'select');
		const before = tac(q.code!);
		for (const o of q.options) {
			const pass = PASSES.find((p) => PASS_TITLES[p] === o.text);
			if (!pass) throw new Error(`no pass is called ${o.text}`);
			const changes = applyPass(before, pass, { liveOnExit: ['d'] }).changes;
			expect(changes.length > 0, o.text).toBe(o.correct);
		}
	});

	it('local-opt-peephole-apply: the rules applied until none applies', () => {
		const q = question('local-opt-peephole-apply', 'fill');
		const [rules, code] = q
			.code!.split('\n\n')
			.map((part) => part.split('\n').map((l) => l.replace(/^(Rules|Code):/, '').trim()));
		// The rules of the question are the engine's four rules.
		const squeezed = (text: string) => text.replace(/\s+/g, ' ');
		expect(rules.map((r) => squeezed(r.replace(/\s{2,}\(.*\)$/, '')))).toEqual(
			PEEPHOLE_RULES.map((r) => r.text)
		);
		// The engine runs on the question's code as it stands: the last instruction overwrites $t4,
		// which is what makes $t4 dead after the load for the engine, as the prompt says it is.
		const { lines, diagnostics } = parseAsm(code.join('\n'));
		expect(diagnostics).toEqual([]);
		expect(deadAfter(lines, code.indexOf('lw $t5 ($t4)'), '$t4')).toBe(true);
		const { steps, result } = peephole(lines);
		const left = result.map(printAsm);
		expect(steps.map((s) => s.rule).sort()).toEqual(PEEPHOLE_RULES.map((r) => r.id).sort());
		expect(steps.length).toBe(Number(q.blanks[0].answer));
		expect(left.length).toBe(Number(q.blanks[1].answer));
		expect(left.filter((l) => l.startsWith('lw $t5')).map(codeKey)).toEqual([
			codeKey(q.blanks[2].answer)
		]);
		// No rule applies to what is left, and the count of applications does not depend on the
		// order: the three windows the rules match do not overlap.
		expect(peephole(result).steps).toEqual([]);
	});
});
