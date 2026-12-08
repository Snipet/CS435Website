/**
 * The rules of igen as Code Generation, slides 12–21, write them, one entry
 * per line (the trace's `ruleLine` indexes these lines), the values of a
 * call's names (e1, t, t1, L_false, …), and the text of the trace's lines.
 * Rules the decks do not give (unary minus, an assignment to a variable, a
 * block, `if` without `else`, the program) are written in the same style.
 */
import { printInstr } from '../tac/parse';
import { children, type Expr } from './ast';
import { isInPlace, placeText, type IgenLine, type IgenResult, type RuleId } from './igen';
import { printExprShort } from './print';

export interface RuleCard {
	rule: RuleId;
	/** The slide of Code Generation that gives the rule; null where the decks are silent. */
	slide: number | null;
	header: string;
	lines: string[];
	/** What the site adds to the slide's rule, if anything. */
	note: string | null;
}

/** Length of an expression written in a trace line or a binding. */
export const EXPR_TEXT_LENGTH = 44;

const temps = (names: string[]) => names.map((t) => `${t} = new_temp()`).join('; ');

/**
 * The rule for `e` (null: the program's rule). Rules that depend on the
 * expression are written for it: the operator of a binary expression, the
 * number of arguments of a call and of expressions in a block, whether an if
 * has an else.
 */
export function ruleCard(rule: RuleId, e: Expr | null): RuleCard {
	switch (rule) {
		case 'program':
			return {
				rule,
				slide: null,
				header: 'for each expression e of the program:',
				lines: ['t = new_temp()', 'igen(e, t)'],
				note: null
			};
		case 'int':
			return { rule, slide: 12, header: 'igen(c, t) =', lines: ['emit(t := c)'], note: null };
		case 'var':
			return { rule, slide: 12, header: 'igen(x, t) =', lines: ['emit(t := x)'], note: null };
		case 'binary': {
			const op = e?.kind === 'binary' ? e.op : '+';
			return {
				rule,
				slide: 12,
				header: `igen(e1 ${op} e2, t) =`,
				lines: [
					't1 = new_temp()',
					't2 = new_temp()',
					'igen(e1, t1)',
					'igen(e2, t2)',
					`emit(t := t1 ${op} t2)`
				],
				note: null
			};
		}
		case 'unary':
			return {
				rule,
				slide: null,
				header: 'igen(-e1, t) =',
				lines: ['t1 = new_temp()', 'igen(e1, t1)', 'emit(t := -t1)'],
				note: null
			};
		case 'index':
			return {
				rule,
				slide: 16,
				header: 'igen(e1[e2], t) =',
				lines: [
					't1 = new_temp(); t2 = new_temp()',
					't3 = new_temp(); t4 = new_temp()',
					'igen(e1, t1)              # base address',
					'igen(e2, t2)',
					'emit(t3 := t2 * S)',
					'emit(t4 := t1 + t3)       # effective address',
					'emit(t := *t4)'
				],
				note: null
			};
		case 'addr':
			return {
				rule,
				slide: 17,
				header: 'igen_addr(e1[e2], t) =',
				lines: [
					't1 = new_temp(); t2 = new_temp()',
					't3 = new_temp()',
					'igen(e1, t1)',
					'igen(e2, t2)',
					'emit(t3 := t2 * S)',
					'emit(t := t1 + t3)      # Address only!'
				],
				note: null
			};
		case 'assign':
			return {
				rule,
				slide: 15,
				header: 'igen(e1 := e2, t) =',
				lines: [
					't_val = new_temp()',
					't_addr = new_temp()',
					'igen(e2, t_val)',
					'igen_addr(e1, t_addr)',
					'emit(*t_addr := t_val)',
					'emit(t := t_val)'
				],
				note: null
			};
		case 'assign-var':
			return {
				rule,
				slide: null,
				header: 'igen(x := e2, t) =',
				lines: ['t_val = new_temp()', 'igen(e2, t_val)', 'emit(x := t_val)', 'emit(t := t_val)'],
				note: 'The rule of slide 15 for a variable target: x is stored to directly, without igen_addr (which slide 17 gives for array elements).'
			};
		case 'if': {
			const withElse = e?.kind !== 'if' || e.else !== null;
			const lines = [
				't1 = new_temp()',
				'L_false = new_label()',
				'L_end = new_label()',
				'igen(e1, t1)',
				'emit(if t1 == 0 goto L_false)',
				'igen(e2, t)',
				'emit(goto L_end)',
				'emit(L_false:)',
				...(withElse ? ['igen(e3, t)'] : []),
				'emit(L_end:)'
			];
			return {
				rule,
				slide: 18,
				header: withElse ? 'igen(if e1 then e2 else e3, t) =' : 'igen(if e1 then e2, t) =',
				lines,
				note: withElse ? null : 'Without else: nothing is emitted between L_false: and L_end:.'
			};
		}
		case 'while':
			return {
				rule,
				slide: 19,
				header: 'igen(while e1 do e2, t) =',
				lines: [
					't1 = new_temp()',
					't2 = new_temp()',
					'L_test = new_label()',
					'L_exit = new_label()',
					'emit(L_test:)',
					'igen(e1, t1)',
					'emit(if t1 == 0 goto L_exit)',
					'igen(e2, t2)',
					'emit(goto L_test)',
					'emit(L_exit:)',
					'emit(t := 0)         # 0 represents void'
				],
				note: null
			};
		case 'while-inverted':
			return {
				rule,
				slide: 20,
				header: 'igen(while e1 do e2, t) =',
				lines: [
					't1 = new_temp()',
					't2 = new_temp()',
					'L_body = new_label()',
					'L_test = new_label()',
					'emit(goto L_test)',
					'emit(L_body:)',
					'igen(e2, t2)',
					'emit(L_test:)',
					'igen(e1, t1)',
					'emit(if t1 != 0 goto L_body)',
					'emit(t := 0)'
				],
				note: null
			};
		case 'call': {
			const f = e?.kind === 'call' ? e.callee : 'f';
			const n = e?.kind === 'call' ? e.args.length : 2;
			const es = Array.from({ length: n }, (_, i) => `e${i + 1}`);
			const ts = Array.from({ length: n }, (_, i) => `t${i + 1}`);
			return {
				rule,
				slide: 21,
				header: `igen(call ${f}(${es.join(', ')}), t) =`,
				lines: [
					...(n > 0 ? [temps(ts)] : []),
					...es.map((x, i) => `igen(${x}, ${ts[i]})`),
					...ts.map((x) => `emit(param ${x})`),
					`emit(t := call ${f}, ${n})`
				],
				note: null
			};
		}
		case 'block': {
			const n = e?.kind === 'block' ? e.body.length : 2;
			const es = Array.from({ length: n }, (_, i) => `e${i + 1}`);
			return {
				rule,
				slide: null,
				header: `igen({ ${es.join('; ')} }, t) =`,
				lines: es.flatMap((x, i) =>
					i === n - 1 ? [`igen(${x}, t)`] : [`t${i + 1} = new_temp()`, `igen(${x}, t${i + 1})`]
				),
				note: 'Each expression but the last into a new temporary, the last into t.'
			};
		}
	}
}

/** The rule card of a call; null for the program's rule. */
export function callRuleCard(result: IgenResult, call: number | null): RuleCard {
	if (call === null) return ruleCard('program', null);
	const c = result.calls[call];
	return ruleCard(c.rule, result.program.nodes[c.node]);
}

export interface Binding {
	/** The rule's name: e1, t, t_val, L_false, S. */
	name: string;
	value: string;
	/** A temporary that stands for an operand (operands in place). */
	inPlace?: boolean;
}

const exprText = (e: Expr) => printExprShort(e, EXPR_TEXT_LENGTH);

/** The rule's names e1, e2, … (c, x, e1 and x for the target of an assignment) and their expressions. */
function exprBindings(e: Expr, fn: 'igen' | 'igen_addr'): Binding[] {
	if (fn === 'igen_addr' || e.kind === 'index') {
		const [a, i] = children(e);
		return [
			{ name: 'e1', value: exprText(a) },
			{ name: 'e2', value: exprText(i) }
		];
	}
	switch (e.kind) {
		case 'int':
			return [{ name: 'c', value: String(e.value) }];
		case 'var':
			return [{ name: 'x', value: e.name }];
		case 'assign':
			return [
				{ name: e.target.kind === 'var' ? 'x' : 'e1', value: exprText(e.target) },
				{ name: 'e2', value: exprText(e.value) }
			];
		default:
			return children(e).map((c, i) => ({ name: `e${i + 1}`, value: exprText(c) }));
	}
}

/**
 * What the names of a call's rule stand for: its expressions, t, the
 * temporaries and labels it asked for, and S. `call` null: the program's
 * rule for its top-level call `top`.
 */
export function ruleBindings(result: IgenResult, call: number | null, top?: number): Binding[] {
	if (call === null) {
		if (top === undefined) return [];
		const c = result.calls[top];
		return [
			{ name: 'e', value: exprText(result.program.nodes[c.node]) },
			{ name: 't', value: placeText(result, c.target), inPlace: isInPlace(result, c.target) }
		];
	}
	const c = result.calls[call];
	const e = result.program.nodes[c.node];
	const out = exprBindings(e, c.fn);
	out.push({ name: 't', value: placeText(result, c.target), inPlace: isInPlace(result, c.target) });
	for (const t of c.temps) {
		out.push({
			name: t.meta,
			value: placeText(result, t.place),
			inPlace: isInPlace(result, t.place)
		});
	}
	for (const l of c.labels) out.push({ name: l.meta, value: l.name });
	if (c.rule === 'index' || c.rule === 'addr') {
		out.push({ name: 'S', value: String(result.options.size) });
	}
	return out;
}

/** A trace line as the rule writes it, with its values: `igen(x, t2)`, `t2 = new_temp()`, `emit(t2 := x)`. */
export function lineText(result: IgenResult, line: IgenLine): string {
	switch (line.kind) {
		case 'call': {
			const c = result.calls[line.call];
			const e = result.program.nodes[c.node];
			return `${c.fn}(${exprText(e)}, ${placeText(result, c.target)})`;
		}
		case 'temp':
			return `${result.temps[line.temp].name} = new_temp()`;
		case 'label':
			return `${line.name} = new_label()`;
		case 'emit':
			return `emit(${printInstr(result.instrs[line.instr])})`;
	}
}
