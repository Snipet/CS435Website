/**
 * Stack machines (Run-time Environments, slides 42–53): expressions, their
 * code on the stack machine, the stack machine with an accumulator and x86-64,
 * the runs of that code, and the invariants of slide 50 at each subexpression.
 */
import { evaluate, nodesOf, type Expr } from './expr';
import { generateAll, type Code, type MachineId } from './codegen';
import { checkSubexpressions, type SubexpressionCheck } from './invariants';
import { run, type Trace } from './machine';

export * from './expr';
export * from './codegen';
export * from './machine';
export * from './invariants';

/** One machine's code for an expression, its run, and the checks of slide 50. */
export interface MachineRun<M extends MachineId = MachineId> {
	code: Code<M>;
	trace: Trace;
	checks: SubexpressionCheck[];
}

export interface Compiled {
	expr: Expr;
	/** Every subexpression in preorder (index = node id). */
	nodes: Expr[];
	/** The value in exact integer arithmetic. */
	value: bigint;
	runs: { [M in MachineId]: MachineRun<M> };
}

/** The code of an expression on the three machines, run. */
export function compileExpression(expr: Expr): Compiled {
	const codes = generateAll(expr);
	const runOf = <M extends MachineId>(code: Code<M>): MachineRun<M> => {
		const trace = run(code);
		return { code, trace, checks: checkSubexpressions(expr, code, trace) };
	};
	return {
		expr,
		nodes: nodesOf(expr),
		value: evaluate(expr),
		runs: {
			stack: runOf(codes.stack),
			accumulator: runOf(codes.accumulator),
			x86: runOf(codes.x86)
		}
	};
}
