/**
 * The invariants of Run-time Environments, slide 50, checked on a run at
 * every subexpression: after its code the result of the expression is in the
 * accumulator, and its evaluation preserves the stack (slide 53: the stack
 * before and after 7 + 5 is `3, <init>`). On the stack machine the result is
 * on top of the stack instead, over the stack as it was before.
 */
import { nodesOf, valuesOf, type Expr } from './expr';
import type { Code } from './codegen';
import { stateAt, wrap64, type MachineState, type Trace } from './machine';

export interface SubexpressionCheck {
	node: number;
	/** Its code: lines `[start, end)`. */
	start: number;
	end: number;
	/** Its value; on x86-64 wrapped to 64 bits. */
	value: bigint;
	/** The machine before its first instruction and after its last (null: the run stopped first). */
	before: MachineState;
	after: MachineState | null;
	/** The result is in the accumulator (stack machine: on top of the stack). */
	result: boolean;
	/** The stack is as before (stack machine: under the result). */
	preserved: boolean;
}

const sameStack = (a: readonly bigint[], b: readonly bigint[]) =>
	a.length === b.length && a.every((v, i) => v === b[i]);

/** The checks of every subexpression, by node id. */
export function checkSubexpressions(expr: Expr, code: Code, trace: Trace): SubexpressionCheck[] {
	const values = valuesOf(expr);
	return nodesOf(expr).map((node) => {
		const { start, end } = code.ranges[node.id];
		const value = code.machine === 'x86' ? wrap64(values[node.id]) : values[node.id];
		const before = stateAt(trace, start);
		const after = end <= trace.rows.length ? stateAt(trace, end) : null;
		let result = false;
		let preserved = false;
		if (after) {
			if (code.machine === 'stack') {
				result = after.stack[0] === value;
				preserved = sameStack(after.stack.slice(1), before.stack);
			} else {
				result = after.acc === value;
				preserved = sameStack(after.stack, before.stack);
			}
		}
		return { node: node.id, start, end, value, before, after, result, preserved };
	});
}
