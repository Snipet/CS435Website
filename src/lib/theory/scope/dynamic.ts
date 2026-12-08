/**
 * Dynamic scoping (Semantic Analysis and Symbol Tables, slides 15–17): the
 * program runs from `main`, and a use of a name binds to the most recent
 * declaration of that name that is still active, in the same function or in
 * the most recently called function that has not returned. Static scoping
 * binds each use once, from the program text (phase 1, `resolve.ts`); here
 * one use can bind to many declarations, with different types (slide 17).
 *
 * The run: the top-level declarations are made first (globals with their
 * initial values, functions), then `main` is called. A call activates the
 * callee's declarations as it runs (its parameters, then each declaration it
 * reaches); a declaration in a block is active until the block ends, and a
 * function's until it returns. Statements run in order with the values they
 * compute: an `if` takes the branch its condition selects, a `while` repeats
 * while its condition holds. A condition with no known value (`...`, or a
 * variable without a value) is not guessed: that `if` or `while` is skipped,
 * with a note. `print` writes its arguments on a line; `printf` fills `%d`,
 * `%s`, `%f`, `%g`, `%c`. Classes and `goto` are not run.
 *
 * Caps: MAX_DEPTH calls deep, MAX_WORK statements and expressions in all,
 * MAX_LOOP turns of one loop; MAX_EVENTS events are recorded.
 */
import type { Span } from '../regex/ast';
import type { Expr, FunDecl, Program, Stmt, VarDecl } from './ast';
import { childrenOf } from './parse';
import type { DeclNodeClass, Resolution, UseNodeClass } from './resolve';
import type { NameKind } from './symtab';
import { lineOf } from './syntax';
import { ANY, ERROR, printType, type Type } from './types';

export const MAX_DEPTH = 40;
export const MAX_WORK = 20000;
export const MAX_LOOP = 1000;
export const MAX_EVENTS = 2000;

export type Value =
	| { kind: 'num'; type: 'int' | 'double' | 'float' | 'char'; v: number }
	| { kind: 'string'; v: string }
	| { kind: 'bool'; v: boolean }
	| { kind: 'array'; items: Value[] }
	| { kind: 'fn'; decl: number; name: string }
	| { kind: 'builtin'; name: string }
	| { kind: 'unknown' }
	| { kind: 'void' };

const UNKNOWN: Value = { kind: 'unknown' };
const VOID_VALUE: Value = { kind: 'void' };

/** A value as `print` writes it: `10`, `30.5`, `2.0`, `hello`, `true`, `?` (unknown). */
export function valueText(v: Value): string {
	switch (v.kind) {
		case 'num':
			if (v.type === 'char') return String.fromCodePoint(v.v);
			if (v.type === 'int') return String(v.v);
			return Number.isInteger(v.v) ? v.v.toFixed(1) : String(v.v);
		case 'string':
			return v.v;
		case 'bool':
			return String(v.v);
		case 'array':
			return `{${v.items.map(valueText).join(', ')}}`;
		case 'fn':
			return v.name;
		case 'builtin':
			return v.name;
		case 'unknown':
			return '?';
		case 'void':
			return '';
	}
}

/** A declaration made active by the run. */
export interface Binding {
	name: string;
	/** Id of the declaration node. */
	decl: number;
	nodeClass: DeclNodeClass;
	kind: NameKind;
	type: Type;
	value: Value;
}

/** A function's activation (or the global declarations, `fn` null) with its active declarations. */
export interface Activation {
	fn: string | null;
	fnDecl: number | null;
	/** The call that activated it. */
	call: number | null;
	bindings: Binding[];
}

/** Where a use was bound: the declaration and the activation it belongs to. */
export interface Bound {
	decl: number;
	/** Index of the activation in the stack (0 = globals). */
	activation: number;
	fn: string | null;
	type: Type;
	nodeClass: DeclNodeClass;
}

interface EventBase {
	/** The activations after the event, oldest first. */
	stack: Activation[];
	/** Length of the output written so far. */
	outputLength: number;
}

/** What happens at an event of the run. */
export type RunEventData =
	| { kind: 'start' }
	| { kind: 'call'; fn: string; call: number | null; span: Span }
	| { kind: 'declare'; binding: Binding; span: Span }
	| {
			kind: 'use';
			use: number;
			name: string;
			span: Span;
			nodeClass: UseNodeClass;
			write: boolean;
			bound: Bound | null;
			value: Value;
	  }
	| { kind: 'print'; text: string; span: Span }
	| { kind: 'return'; fn: string; value: Value; span: Span }
	| { kind: 'skip'; what: 'if' | 'while' | 'goto'; span: Span; reason: string }
	| { kind: 'stop'; reason: string; span: Span | null };

export type RunEvent = EventBase & RunEventData;

/** The declarations one use bound to during the run. */
export interface DynamicUse {
	use: number;
	name: string;
	span: Span;
	nodeClass: UseNodeClass;
	bindings: {
		decl: number;
		fn: string | null;
		type: Type;
		nodeClass: DeclNodeClass;
		count: number;
		/** Values seen (distinct, at most 4). */
		values: string[];
	}[];
	/** Times no declaration was active. */
	unbound: number;
}

export interface DynamicRun {
	/** A function main was found and called. */
	ran: boolean;
	events: RunEvent[];
	/** More events happened than MAX_EVENTS. */
	truncated: boolean;
	output: string;
	uses: Map<number, DynamicUse>;
	notes: string[];
}

class Stop extends Error {
	constructor(
		readonly reason: string,
		readonly span: Span | null
	) {
		super(reason);
	}
}

type Signal = { kind: 'break' } | { kind: 'continue' } | { kind: 'return'; value: Value } | null;

function truth(v: Value): boolean | null {
	if (v.kind === 'bool') return v.v;
	if (v.kind === 'num') return v.v !== 0;
	return null;
}

function num(v: Value): number | null {
	return v.kind === 'num' ? v.v : v.kind === 'bool' ? (v.v ? 1 : 0) : null;
}

const RANK = { char: 1, int: 2, float: 3, double: 4 } as const;

/** A value stored into a declaration of type `t`: numbers take the declared type (an int truncates). */
function coerce(v: Value, t: Type): Value {
	if (v.kind !== 'num' || t.kind !== 'prim') return v;
	if (t.name === 'int' || t.name === 'char')
		return { kind: 'num', type: t.name, v: Math.trunc(v.v) };
	if (t.name === 'double' || t.name === 'float') return { kind: 'num', type: t.name, v: v.v };
	if (t.name === 'bool') return { kind: 'bool', v: v.v !== 0 };
	return v;
}

function formatPrintf(fmt: string, args: Value[]): string {
	let i = 0;
	return fmt.replace(/%(%|[-+ 0#]*\d*(?:\.\d+)?[disfgc])/g, (m, spec: string) => {
		if (spec === '%') return '%';
		const arg = args[i++];
		if (!arg) return m;
		const conv = spec[spec.length - 1];
		const n = num(arg);
		if ((conv === 'd' || conv === 'i') && n !== null) return String(Math.trunc(n));
		if (conv === 'f' && n !== null) {
			const prec = /\.(\d+)/.exec(spec);
			return n.toFixed(prec ? Number(prec[1]) : 6);
		}
		if (conv === 'g' && n !== null) return String(n);
		if (conv === 'c' && n !== null) return String.fromCodePoint(n);
		return valueText(arg);
	});
}

class Machine {
	readonly stack: Activation[] = [];
	output = '';
	readonly events: RunEvent[] = [];
	truncated = false;
	readonly uses = new Map<number, DynamicUse>();
	readonly notes: string[] = [];
	private work = 0;
	private readonly functions = new Map<number, FunDecl>();
	private readonly skipped = new Set<number>();

	constructor(
		private readonly program: Program,
		private readonly res: Resolution,
		private readonly source: string
	) {
		const collect = (node: Parameters<typeof childrenOf>[0]) => {
			if (node.kind === 'FunDecl') this.functions.set(node.id, node);
			for (const c of childrenOf(node)) collect(c);
		};
		collect(program);
	}

	private snapshot(): Activation[] {
		return this.stack.map((a) => ({ ...a, bindings: a.bindings.map((b) => ({ ...b })) }));
	}

	private emit(e: RunEventData): void {
		if (this.events.length >= MAX_EVENTS) {
			this.truncated = true;
			return;
		}
		this.events.push({ ...e, stack: this.snapshot(), outputLength: this.output.length });
	}

	private tick(span: Span): void {
		if (++this.work > MAX_WORK)
			throw new Stop(`The run stops after ${MAX_WORK} statements and expressions.`, span);
	}

	private get top(): Activation {
		return this.stack[this.stack.length - 1];
	}

	private declType(id: number): Type {
		return this.res.declById.get(id)?.type ?? ERROR;
	}

	private bind(
		node: { id: number; name: string; span: Span },
		value: Value,
		span: Span = node.span
	): void {
		const d = this.res.declById.get(node.id);
		const type = d?.type ?? ANY;
		const binding: Binding = {
			name: node.name,
			decl: node.id,
			nodeClass: d?.nodeClass ?? 'VarDecl',
			kind: d?.kind ?? 'variable',
			type,
			value: coerce(value, type)
		};
		this.top.bindings.push(binding);
		this.emit({ kind: 'declare', binding: { ...binding }, span });
	}

	/** The most recent active declaration of `name`. */
	private lookup(name: string): { binding: Binding; activation: number } | null {
		for (let a = this.stack.length - 1; a >= 0; a--) {
			const bs = this.stack[a].bindings;
			for (let i = bs.length - 1; i >= 0; i--)
				if (bs[i].name === name) return { binding: bs[i], activation: a };
		}
		return null;
	}

	private noteUse(
		node: { id: number; name: string },
		span: Span,
		nodeClass: UseNodeClass,
		found: { binding: Binding; activation: number } | null,
		value: Value,
		write: boolean
	): void {
		let u = this.uses.get(node.id);
		if (!u) {
			u = { use: node.id, name: node.name, span, nodeClass, bindings: [], unbound: 0 };
			this.uses.set(node.id, u);
		}
		const bound: Bound | null = found
			? {
					decl: found.binding.decl,
					activation: found.activation,
					fn: this.stack[found.activation].fn,
					type: found.binding.type,
					nodeClass: found.binding.nodeClass
				}
			: null;
		if (!bound) u.unbound++;
		else {
			let b = u.bindings.find((x) => x.decl === bound.decl);
			if (!b) {
				b = {
					decl: bound.decl,
					fn: bound.fn,
					type: bound.type,
					nodeClass: bound.nodeClass,
					count: 0,
					values: []
				};
				u.bindings.push(b);
			}
			b.count++;
			const text = valueText(value);
			if (nodeClass === 'VarExpr' && !b.values.includes(text) && b.values.length < 4)
				b.values.push(text);
		}
		this.emit({ kind: 'use', use: node.id, name: node.name, span, nodeClass, write, bound, value });
	}

	run(): boolean {
		const main = this.program.decls.find(
			(d): d is FunDecl => d.kind === 'FunDecl' && d.name === 'main'
		);
		if (!main) {
			this.notes.push('The program has no function main, where the run starts.');
			return false;
		}
		if (this.program.decls.some((d) => d.kind === 'ClassDecl'))
			this.notes.push('Classes are not run: main calls functions declared outside classes.');
		this.stack.push({ fn: null, fnDecl: null, call: null, bindings: [] });
		try {
			for (const d of this.program.decls) {
				if (d.kind === 'FunDecl')
					this.top.bindings.push({
						name: d.name,
						decl: d.id,
						nodeClass: 'FunDecl',
						kind: 'function',
						type: this.declType(d.id),
						value: { kind: 'fn', decl: d.id, name: d.name }
					});
				else if (d.kind === 'VarDeclList') for (const v of d.decls) this.varDecl(v);
			}
			this.emit({ kind: 'start' });
			this.call(main, [], null, main.nameSpan);
		} catch (e) {
			if (!(e instanceof Stop)) throw e;
			this.notes.push(e.reason);
			this.emit({ kind: 'stop', reason: e.reason, span: e.span });
		}
		return true;
	}

	private call(f: FunDecl, args: Value[], call: number | null, span: Span): Value {
		if (this.stack.length > MAX_DEPTH)
			throw new Stop(`The run stops at a call depth of ${MAX_DEPTH}.`, span);
		this.stack.push({ fn: f.name, fnDecl: f.id, call, bindings: [] });
		this.emit({ kind: 'call', fn: f.name, call, span });
		f.params.forEach((p, i) => this.bind(p, args[i] ?? UNKNOWN));
		let value: Value = VOID_VALUE;
		for (const s of f.body.stmts) {
			const sig = this.exec(s);
			if (sig?.kind === 'return') {
				value = sig.value;
				break;
			}
			if (sig) break;
		}
		const ret = this.declType(f.id);
		if (ret.kind === 'function') value = coerce(value, ret.ret);
		// The event shows the stack without the function: its declarations are no longer active.
		this.stack.pop();
		this.emit({ kind: 'return', fn: f.name, value, span: f.nameSpan });
		return value;
	}

	private varDecl(v: VarDecl): void {
		let value: Value = UNKNOWN;
		if (v.init) value = this.eval(v.init);
		else if (v.array && v.size !== null && v.size <= 1000)
			value = { kind: 'array', items: Array.from({ length: v.size }, () => UNKNOWN) };
		this.bind(v, value, v.span);
	}

	private skip(s: { id: number; span: Span }, what: 'if' | 'while' | 'goto', reason: string) {
		this.emit({ kind: 'skip', what, span: s.span, reason });
		if (!this.skipped.has(s.id)) {
			this.skipped.add(s.id);
			this.notes.push(reason);
		}
	}

	private exec(s: Stmt): Signal {
		this.tick(s.span);
		switch (s.kind) {
			case 'Block': {
				const top = this.top;
				const mark = top.bindings.length;
				let sig: Signal = null;
				for (const x of s.stmts) {
					sig = this.exec(x);
					if (sig) break;
				}
				// The block's declarations are no longer active.
				top.bindings.length = mark;
				return sig;
			}
			case 'VarDeclList':
				for (const v of s.decls) this.varDecl(v);
				return null;
			case 'FunDecl':
				this.top.bindings.push({
					name: s.name,
					decl: s.id,
					nodeClass: 'FunDecl',
					kind: 'function',
					type: this.declType(s.id),
					value: { kind: 'fn', decl: s.id, name: s.name }
				});
				this.emit({ kind: 'declare', binding: { ...this.top.bindings.at(-1)! }, span: s.nameSpan });
				return null;
			case 'IfStmt': {
				const c = truth(this.eval(s.cond));
				if (c === null) {
					this.skip(
						s,
						'if',
						`The if on ${this.where(s.span)} is skipped: its condition has no known value.`
					);
					return null;
				}
				if (c) return this.exec(s.then);
				return s.else ? this.exec(s.else) : null;
			}
			case 'WhileStmt': {
				for (let turn = 0; ; turn++) {
					const c = truth(this.eval(s.cond));
					if (c === null) {
						if (turn === 0)
							this.skip(
								s,
								'while',
								`The while on ${this.where(s.span)} is skipped: its condition has no known value.`
							);
						else
							this.skip(
								s,
								'while',
								`The while on ${this.where(s.span)} stops: its condition has no known value.`
							);
						return null;
					}
					if (!c) return null;
					if (turn >= MAX_LOOP)
						throw new Stop(
							`The run stops: the while on ${this.where(s.span)} turns more than ${MAX_LOOP} times.`,
							s.span
						);
					const sig = this.exec(s.body);
					if (sig?.kind === 'break') return null;
					if (sig?.kind === 'return') return sig;
				}
			}
			case 'ReturnStmt':
				return { kind: 'return', value: s.value ? this.eval(s.value) : VOID_VALUE };
			case 'BreakStmt':
				return { kind: 'break' };
			case 'ContinueStmt':
				return { kind: 'continue' };
			case 'GotoStmt':
				this.skip(s, 'goto', `goto ${s.label} on ${this.where(s.span)} is not run.`);
				return null;
			case 'LabeledStmt':
				return this.exec(s.stmt);
			case 'ExprStmt':
				this.eval(s.expr);
				return null;
			default:
				return null;
		}
	}

	/** "line 3", for notes. */
	private where(span: Span): string {
		return `line ${lineOf(this.source, span.start)}`;
	}

	private eval(e: Expr): Value {
		this.tick(e.span);
		switch (e.kind) {
			case 'IntLit':
				return { kind: 'num', type: 'int', v: e.value };
			case 'DoubleLit':
				return { kind: 'num', type: 'double', v: e.value };
			case 'StringLit':
				return { kind: 'string', v: e.value };
			case 'CharLit':
				return { kind: 'num', type: 'char', v: e.value.codePointAt(0) ?? 0 };
			case 'BoolLit':
				return { kind: 'bool', v: e.value };
			case 'SkipExpr':
				return UNKNOWN;
			case 'VarExpr': {
				const found = this.lookup(e.name);
				const value = found ? found.binding.value : UNKNOWN;
				this.noteUse(e, e.span, 'VarExpr', found, value, false);
				return value;
			}
			case 'CallExpr':
				return this.callExpr(e);
			case 'UnaryExpr': {
				const v = this.eval(e.operand);
				if (e.op === '!') {
					const t = truth(v);
					return t === null ? UNKNOWN : { kind: 'bool', v: !t };
				}
				if (v.kind !== 'num') return UNKNOWN;
				return e.op === '-' ? { ...v, type: v.type === 'char' ? 'int' : v.type, v: -v.v } : v;
			}
			case 'BinaryExpr':
				return this.binary(e);
			case 'AssignExpr':
				return this.assign(e);
			case 'IndexExpr': {
				const a = this.eval(e.array);
				const i = num(this.eval(e.index));
				if (a.kind !== 'array' || i === null) return UNKNOWN;
				return a.items[i] ?? UNKNOWN;
			}
			case 'MemberExpr':
				this.eval(e.object);
				return UNKNOWN;
		}
	}

	private callExpr(e: Extract<Expr, { kind: 'CallExpr' }>): Value {
		const found = this.lookup(e.name);
		const builtin = !found && (e.name === 'print' || e.name === 'printf') ? e.name : null;
		const fnValue = found?.binding.value;
		this.noteUse(
			e,
			e.nameSpan,
			'CallExpr',
			found,
			fnValue ?? (builtin ? { kind: 'builtin', name: builtin } : UNKNOWN),
			false
		);
		const args = e.args.map((a) => this.eval(a));
		if (builtin === 'print') {
			const text = args.map(valueText).join(' ');
			this.output += `${text}\n`;
			this.emit({ kind: 'print', text, span: e.span });
			return VOID_VALUE;
		}
		if (builtin === 'printf') {
			const fmt = args[0]?.kind === 'string' ? args[0].v : args.map(valueText).join(' ');
			const text = formatPrintf(fmt, args.slice(1));
			this.output += text;
			this.emit({ kind: 'print', text, span: e.span });
			return { kind: 'num', type: 'int', v: text.length };
		}
		if (fnValue?.kind === 'fn') {
			const f = this.functions.get(fnValue.decl);
			if (f) return this.call(f, args, e.id, e.nameSpan);
		}
		return UNKNOWN;
	}

	private binary(e: Extract<Expr, { kind: 'BinaryExpr' }>): Value {
		if (e.op === '&&' || e.op === '||') {
			const l = truth(this.eval(e.left));
			if (l === null) {
				this.eval(e.right);
				return UNKNOWN;
			}
			if (e.op === '&&' ? !l : l) return { kind: 'bool', v: l };
			const r = truth(this.eval(e.right));
			return r === null ? UNKNOWN : { kind: 'bool', v: r };
		}
		const l = this.eval(e.left);
		const r = this.eval(e.right);
		if (e.op === '+' && (l.kind === 'string' || r.kind === 'string')) {
			if (l.kind === 'unknown' || r.kind === 'unknown') return UNKNOWN;
			return { kind: 'string', v: valueText(l) + valueText(r) };
		}
		if ((e.op === '==' || e.op === '!=') && l.kind === 'string' && r.kind === 'string')
			return { kind: 'bool', v: (l.v === r.v) === (e.op === '==') };
		const a = num(l);
		const b = num(r);
		if (a === null || b === null) return UNKNOWN;
		const ta = l.kind === 'num' ? l.type : 'int';
		const tb = r.kind === 'num' ? r.type : 'int';
		const wide = RANK[ta] >= RANK[tb] ? ta : tb;
		const type = wide === 'char' ? 'int' : wide;
		const integral = type === 'int';
		const n = (v: number): Value => ({ kind: 'num', type, v: integral ? Math.trunc(v) : v });
		switch (e.op) {
			case '+':
				return n(a + b);
			case '-':
				return n(a - b);
			case '*':
				return n(a * b);
			case '/':
				return b === 0 ? UNKNOWN : n(a / b);
			case '%':
				return b === 0 ? UNKNOWN : n(a % b);
			case '<':
				return { kind: 'bool', v: a < b };
			case '<=':
				return { kind: 'bool', v: a <= b };
			case '>':
				return { kind: 'bool', v: a > b };
			case '>=':
				return { kind: 'bool', v: a >= b };
			case '==':
				return { kind: 'bool', v: a === b };
			case '!=':
				return { kind: 'bool', v: a !== b };
		}
	}

	private assign(e: Extract<Expr, { kind: 'AssignExpr' }>): Value {
		const t = e.target;
		if (t.kind === 'VarExpr') {
			const value = this.eval(e.value);
			const found = this.lookup(t.name);
			const stored = found ? coerce(value, found.binding.type) : value;
			if (found) found.binding.value = stored;
			this.noteUse(t, t.span, 'VarExpr', found, stored, true);
			return stored;
		}
		if (t.kind === 'IndexExpr' && t.array.kind === 'VarExpr') {
			const i = num(this.eval(t.index));
			const value = this.eval(e.value);
			const found = this.lookup(t.array.name);
			const arr = found?.binding.value;
			if (found && arr?.kind === 'array' && i !== null && i >= 0 && i < arr.items.length) {
				const items = [...arr.items];
				const elem = found.binding.type.kind === 'array' ? found.binding.type.of : ANY;
				items[i] = coerce(value, elem);
				found.binding.value = { kind: 'array', items };
			}
			this.noteUse(t.array, t.array.span, 'VarExpr', found, found?.binding.value ?? UNKNOWN, true);
			return value;
		}
		this.eval(t);
		return this.eval(e.value);
	}
}

/** Runs a program (without syntax errors) from main under dynamic scoping. */
export function runDynamic(program: Program, res: Resolution, source: string): DynamicRun {
	const m = new Machine(program, res, source);
	const ran = m.run();
	if (m.truncated)
		m.notes.push(
			`The trace of the run stops after ${MAX_EVENTS} events; the run goes on to the end without events.`
		);
	return {
		ran,
		events: m.events,
		truncated: m.truncated,
		output: m.output,
		uses: m.uses,
		notes: m.notes
	};
}

/** An active declaration: `int x = 10`, or a function as `g: () → void`. */
export const bindingText = (b: Binding): string =>
	b.kind === 'function' || b.kind === 'method'
		? `${b.name}: ${printType(b.type)}`
		: `${printType(b.type)} ${b.name} = ${valueText(b.value)}`;
