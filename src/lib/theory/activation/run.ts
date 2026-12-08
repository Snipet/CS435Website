/**
 * Runs a checked program and records its activations (Run-time Environments,
 * slides 11–29). The program starts with the activation of main, which the
 * slides draw as `Main`; every call makes a new activation, and a step of the
 * run is one call or one return:
 *
 * - step 0: the program starts, Main is the only activation;
 * - a call: the arguments are evaluated (left to right), then the callee's
 *   activation starts, with its caller (the control link) and its call site
 *   (the return address);
 * - a return: the activation ends with its value (the result), and its caller
 *   resumes at the call site; Main's return ends the program.
 *
 * Ints are 32-bit and wrap around, as Cool's. A run stops early, with a
 * warning, when it would make more than `maxCalls` calls or put more than
 * `maxDepth` activations on the stack.
 */
import type { Diagnostic } from '../diagnostics';
import type { CallSite } from './check';
import type { Expr, Method, Program } from './syntax';

export type Value = number | boolean;

export interface Activation {
	/** 0 is Main; the others are numbered in the order they are called. */
	id: number;
	method: string;
	/** `Main` for main (as the slides label its activation), else the method name. */
	name: string;
	params: string[];
	args: Value[];
	/** The caller's activation: the control link. Null for Main. */
	caller: number | null;
	/** The call site (`CallSite.id`): the return address. Null for Main. */
	site: number | null;
	/** Activations below it on the stack: 0 for Main. */
	depth: number;
	/** The activations it calls, in order: its children in the activation tree. */
	children: number[];
	/** The step it starts at. */
	start: number;
	/** The step it returns at; null if the run stopped first. */
	end: number | null;
	/** Its value, from its return on; null before. */
	result: Value | null;
}

export type RunEvent =
	| { kind: 'start'; activation: 0 }
	| { kind: 'call'; caller: number; activation: number; site: number }
	| { kind: 'return'; activation: number; value: Value; caller: number | null; site: number | null }
	| {
			kind: 'stop';
			/** Too many calls, too many activations on the stack, or too deep for the browser. */
			reason: 'calls' | 'depth' | 'nesting';
			/** The activation that was about to call (the top of the stack). */
			activation: number;
			/** The call it was about to make; null when it is not known ('nesting'). */
			site: number | null;
	  };

export interface Run {
	activations: Activation[];
	/** One event per step. */
	events: RunEvent[];
	outcome: 'returned' | 'stopped';
	/** Main's value, once it returns. */
	value: Value | null;
	/** Why the run stopped, when it did. */
	diagnostics: Diagnostic[];
}

export interface RunOptions {
	/** Calls made before the run stops (Main's start is not a call). Default `MAX_CALLS`. */
	maxCalls?: number;
	/** Activations on the stack at most, Main included. Default `MAX_DEPTH`. */
	maxDepth?: number;
}

export const MAX_CALLS = 1000;
export const MAX_DEPTH = 100;

class Halt extends Error {}

const wrap = (n: number) => n | 0;

/** Runs `program` (checked by `readProgram`, so it has a `main`). */
export function runProgram(
	program: Program,
	sites: readonly CallSite[],
	opts: RunOptions = {}
): Run {
	const maxCalls = opts.maxCalls ?? MAX_CALLS;
	const maxDepth = opts.maxDepth ?? MAX_DEPTH;
	const methods = new Map(program.methods.map((m) => [m.name, m]));
	const main = methods.get('main')!;
	const activations: Activation[] = [];
	const events: RunEvent[] = [];
	const diagnostics: Diagnostic[] = [];

	const begin = (m: Method, args: Value[], caller: number | null, site: number | null) => {
		const a: Activation = {
			id: activations.length,
			method: m.name,
			name: m.name === 'main' && caller === null ? 'Main' : m.name,
			params: m.params.map((p) => p.name),
			args,
			caller,
			site,
			depth: caller === null ? 0 : activations[caller].depth + 1,
			children: [],
			start: events.length,
			end: null,
			result: null
		};
		activations.push(a);
		if (caller !== null) activations[caller].children.push(a.id);
		return a;
	};

	const finish = (a: Activation, value: Value) => {
		a.end = events.length;
		a.result = value;
		events.push({ kind: 'return', activation: a.id, value, caller: a.caller, site: a.site });
	};

	function evaluate(e: Expr, a: Activation): Value {
		switch (e.kind) {
			case 'int':
			case 'bool':
				return e.value;
			case 'var':
				return a.args[a.params.indexOf(e.name)];
			case 'call': {
				const args = e.args.map((x) => evaluate(x, a));
				const m = methods.get(e.name)!;
				const calls = activations.length - 1;
				if (calls >= maxCalls || a.depth + 1 >= maxDepth) {
					const reason = calls >= maxCalls ? 'calls' : 'depth';
					events.push({ kind: 'stop', reason, activation: a.id, site: e.site });
					diagnostics.push({
						severity: 'warning',
						message:
							reason === 'calls'
								? `The run stops after ${maxCalls.toLocaleString('en-US')} calls, the limit.`
								: `The run stops with ${maxDepth} activations on the stack, the limit: ${sites[e.site]?.text ?? e.name} would add one more.`
					});
					throw new Halt();
				}
				const callee = begin(m, args, a.id, e.site);
				events.push({ kind: 'call', caller: a.id, activation: callee.id, site: e.site });
				const value = evaluate(m.body, callee);
				finish(callee, value);
				return value;
			}
			case 'if':
				return evaluate(e.cond, a) === true ? evaluate(e.then, a) : evaluate(e.else, a);
			case 'block': {
				let v: Value = 0;
				for (const x of e.body) v = evaluate(x, a);
				return v;
			}
			case 'binary': {
				const l = evaluate(e.left, a);
				const r = evaluate(e.right, a);
				switch (e.op) {
					case '+':
						return wrap((l as number) + (r as number));
					case '-':
						return wrap((l as number) - (r as number));
					case '*':
						return Math.imul(l as number, r as number);
					case '=':
						return l === r;
					case '<':
						return (l as number) < (r as number);
					case '<=':
						return (l as number) <= (r as number);
				}
			}
		}
	}

	const root = begin(main, [], null, null);
	events.push({ kind: 'start', activation: 0 });
	let value: Value | null = null;
	let outcome: Run['outcome'] = 'returned';
	try {
		value = evaluate(main.body, root);
		finish(root, value);
	} catch (e) {
		if (e instanceof RangeError) {
			// The JavaScript stack gave out first (deep recursion through deep expressions).
			// An activation made just before it, without its call event, is dropped.
			const made = events.filter((x) => x.kind === 'call').length;
			while (activations.length - 1 > made) {
				const dropped = activations.pop()!;
				if (dropped.caller !== null) activations[dropped.caller].children.pop();
			}
			const top = activations.reduce((best, x) =>
				x.end === null && x.depth >= best.depth ? x : best
			);
			events.push({ kind: 'stop', reason: 'nesting', activation: top.id, site: null });
			diagnostics.push({
				severity: 'warning',
				message: 'The run stops: it nests too deeply for the browser to follow.'
			});
			outcome = 'stopped';
		} else if (e instanceof Halt) {
			outcome = 'stopped';
		} else throw e;
	}
	return { activations, events, outcome, value, diagnostics };
}
