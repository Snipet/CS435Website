/**
 * Runs the statements of an action (code.ts) on the values of a reduction:
 * `$1` … `$n` of the handle, `$$` (bison sets it to `$1` before the action
 * runs), the %parse-param variables and a symbol table.
 *
 * C semantics where they matter: int arithmetic in 32 bits (division
 * truncates, an overflow wraps and is reported), a double when either operand
 * is one, comparisons and `!`, `&&`, `||` give 0 or 1. What the interpreter
 * does not compute stays symbolic, written as code: an enum constant
 * (`StmtK`), `nullptr`, a call it does not know (`f (2)`), and arithmetic on
 * such a value. Calls it knows:
 *
 * - `lookup (name)` on any object (`symTable.lookup ($1)`): the value of the
 *   name in the symbol table; a name not in it gives the symbolic value of
 *   the call, with a note.
 * - `insert (name, value)`: puts the name in the symbol table.
 * - `printf`, `puts`, `putchar`, `cout << … << endl` and `cerr <<`: output.
 * - `yyerror (msg)` (also with the %parse-param before it): an error line.
 * - `atoi`, `atof`, `strdup`, `strlen`, `strcmp`, `pow`, `sqrt`, `abs`, `fabs`.
 *
 * Every other call is recorded as an effect and gives a symbolic value.
 * Errors (division by zero, an operator on a value it does not take, a
 * value that is not set) stop the action and become diagnostics: `$$` keeps
 * the value it had then.
 */
import type { Diagnostic } from '../diagnostics';
import type { Span } from '../regex/ast';
import { UNSET, type BinaryOp, type Expr, type Stmt, type Value } from './types';

/** What an action did besides computing `$$`, in order. */
export type Effect =
	| { kind: 'output'; stream: 'stdout' | 'stderr'; text: string; span: Span }
	| { kind: 'lookup'; name: string; value: Value | null; span: Span }
	| { kind: 'insert'; name: string; value: Value; span: Span }
	| { kind: 'call'; text: string; result: Value; span: Span }
	| { kind: 'param'; name: string; value: Value; span: Span }
	| { kind: 'node'; value: Value; span: Span };

/** Limits shared by all the actions of one parse. */
export interface RunBudget {
	/** Nodes `new` may still make. */
	nodes: number;
	/** Characters of output still allowed. */
	output: number;
}

export const DEFAULT_NODE_LIMIT = 20_000;
export const DEFAULT_OUTPUT_LIMIT = 100_000;
/** Longest text of a symbolic value; longer ones are cut with `…`. */
export const SYMBOLIC_LIMIT = 160;

export interface ActionContext {
	/** `$n` for n from 1; undefined when out of range (the reader reports those). */
	dollar(n: number): Value | undefined;
	/** What `$n` is, for messages: `$2 ('+')`. */
	describe(n: number): string;
	/** `$$` when the action starts: `$1`, or unset for an empty rule. */
	result: Value;
	/** %parse-param variables; assignments change the map. */
	params: Map<string, Value>;
	/** The symbol table; `insert` changes the map. */
	symbols: Map<string, Value>;
	/** Id of the next node `new` makes; the counter is advanced. */
	nodeIds: { next: number };
	budget: RunBudget;
}

export interface ActionRun {
	/** `$$` after the action. */
	result: Value;
	effects: Effect[];
	diagnostics: Diagnostic[];
	/** The action stopped at an error. */
	failed: boolean;
}

class RunError extends Error {
	constructor(
		message: string,
		readonly span: Span
	) {
		super(message);
	}
}

// ───────────────────────────── formatting ─────────────────────────────

const C_ESCAPES: Record<string, string> = {
	'\n': '\\n',
	'\t': '\\t',
	'\r': '\\r',
	'\0': '\\0',
	'\\': '\\\\'
};

function escape(text: string, quote: string): string {
	let out = '';
	for (const c of text) {
		if (c === quote) out += `\\${c}`;
		else if (C_ESCAPES[c]) out += C_ESCAPES[c];
		else if (c < ' ') out += `\\x${c.charCodeAt(0).toString(16).padStart(2, '0')}`;
		else out += c;
	}
	return out;
}

/** A double as a C program would write it with enough digits: `2.5`, `3.0`, `inf`. */
export function formatReal(x: number): string {
	if (Number.isNaN(x)) return 'nan';
	if (!Number.isFinite(x)) return x > 0 ? 'inf' : '-inf';
	if (Number.isInteger(x) && Math.abs(x) < 1e16) return `${x}.0`;
	return String(x);
}

/**
 * A value as the page writes it: `7`, `2.5`, `'+'`, `"x"`, `TreeNode #3`,
 * the text of a symbolic value, `cout`, and `—` for no value.
 */
export function formatValue(v: Value): string {
	switch (v.kind) {
		case 'int':
			return String(v.value);
		case 'real':
			return formatReal(v.value);
		case 'char':
			return `'${escape(v.value, "'")}'`;
		case 'string':
			return `"${escape(v.value, '"')}"`;
		case 'node':
			return `${v.name} #${v.id}`;
		case 'symbolic':
			return v.text;
		case 'stream':
			return v.name;
		case 'unset':
			return '—';
	}
}

/** A node value as code: `new TreeNode (StmtK, CmpdK, …)`, nodes inside it by name and number. */
export function formatNode(v: Extract<Value, { kind: 'node' }>): string {
	return `new ${v.name} (${v.args.map(formatValue).join(', ')})`;
}

// ───────────────────────────── values ─────────────────────────────

const int = (value: number): Value => ({ kind: 'int', value });
const real = (value: number): Value => ({ kind: 'real', value });

/** C precedence levels, for the parentheses of symbolic text (higher binds tighter). */
const PREC: Record<BinaryOp, number> = {
	'||': 3,
	'&&': 4,
	'==': 8,
	'!=': 8,
	'<': 9,
	'<=': 9,
	'>': 9,
	'>=': 9,
	'<<': 10,
	'+': 11,
	'-': 11,
	'*': 12,
	'/': 12,
	'%': 12
};
const PRIMARY = 15;
const UNARY = 13;

function symbolic(text: string, prec: number): Value {
	const chars = [...text];
	return {
		kind: 'symbolic',
		text: chars.length > SYMBOLIC_LIMIT ? `${chars.slice(0, SYMBOLIC_LIMIT - 1).join('')}…` : text,
		prec
	};
}

/** The value as an operand of an operator of precedence `prec`. */
function operand(v: Value, prec: number, right = false): string {
	const text = formatValue(v);
	const own = v.kind === 'symbolic' ? v.prec : v.kind === 'int' && v.value < 0 ? UNARY : PRIMARY;
	return own < prec || (right && own === prec) ? `(${text})` : text;
}

function numeric(v: Value): number | null {
	if (v.kind === 'int' || v.kind === 'real') return v.value;
	if (v.kind === 'char') return v.value.codePointAt(0) ?? 0;
	return null;
}

const KIND_NAME: Record<Value['kind'], string> = {
	int: 'an int',
	real: 'a double',
	char: 'a character',
	string: 'a string',
	node: 'a node',
	symbolic: 'a value',
	stream: 'a stream',
	unset: 'no value'
};

/** C truth: 0 is false, a pointer (string, node) is true; null when it is not known. */
function truth(v: Value): boolean | null {
	const x = numeric(v);
	if (x !== null) return x !== 0;
	if (v.kind === 'string' || v.kind === 'node' || v.kind === 'stream') return true;
	if (v.kind === 'symbolic' && (v.text === 'nullptr' || v.text === 'NULL')) return false;
	return null;
}

const INT_MIN = -2147483648;
const INT_MAX = 2147483647;

// ───────────────────────────── printf ─────────────────────────────

/** printf's formatting of `args` by `format`; problems go to `warn`. */
export function printf(format: string, args: readonly Value[], warn: (m: string) => void): string {
	let out = '';
	let k = 0;
	const re = /%([-+ #0]*)(\*|\d+)?(?:\.(\*|\d+))?(hh|h|ll|l|L|z|j|t)?([diouxXeEfFgGcsp%])/g;
	let last = 0;
	for (let m = re.exec(format); m; m = re.exec(format)) {
		out += format.slice(last, m.index);
		last = m.index + m[0].length;
		const [, flags, widthSpec, precSpec, , conv] = m;
		if (conv === '%') {
			out += '%';
			continue;
		}
		let missing = false;
		const take = (): Value => {
			const v = args[k++];
			if (v === undefined && !missing) {
				warn(`printf has more conversions than arguments (${m![0]})`);
				missing = true;
			}
			return v ?? UNSET;
		};
		/** A conversion given the wrong kind of value (not reported again for a missing one). */
		const mismatch = (v: Value) => {
			if (!missing) warn(`%${conv} is given ${KIND_NAME[v.kind]}`);
		};
		const width = widthSpec === '*' ? (numeric(take()) ?? 0) : widthSpec ? Number(widthSpec) : 0;
		const prec =
			precSpec === '*' ? (numeric(take()) ?? 0) : precSpec !== undefined ? Number(precSpec) : null;
		const v = take();
		let text: string;
		const x = numeric(v);
		switch (conv) {
			case 'd':
			case 'i':
			case 'u':
				if (x === null || v.kind === 'real') mismatch(v);
				text = x === null ? formatValue(v) : String(Math.trunc(x));
				if (flags.includes('+') && x !== null && x >= 0) text = `+${text}`;
				break;
			case 'x':
			case 'X':
			case 'o':
				text =
					x === null
						? formatValue(v)
						: (Math.trunc(x) >>> 0)
								.toString(conv === 'o' ? 8 : 16)
								[conv === 'X' ? 'toUpperCase' : 'toLowerCase']();
				break;
			case 'f':
			case 'F':
			case 'e':
			case 'E':
			case 'g':
			case 'G': {
				if (x === null || v.kind !== 'real') mismatch(v);
				if (x === null) {
					text = formatValue(v);
					break;
				}
				const p = prec ?? 6;
				if (conv === 'f' || conv === 'F') text = x.toFixed(p);
				else if (conv === 'e' || conv === 'E')
					text = x.toExponential(p).replace(/e([-+])(\d)$/, 'e$10$2');
				else {
					const g = Number(x.toPrecision(Math.max(1, p)));
					text = String(g);
				}
				if (conv === 'E' || conv === 'G') text = text.toUpperCase();
				break;
			}
			case 'c':
				text = v.kind === 'char' ? v.value : x !== null ? String.fromCodePoint(x) : formatValue(v);
				break;
			case 's':
				if (v.kind !== 'string') mismatch(v);
				text = v.kind === 'string' ? v.value : formatValue(v);
				if (prec !== null) text = text.slice(0, prec);
				break;
			default:
				text = formatValue(v);
		}
		if (text.length < width) {
			const pad = width - text.length;
			if (flags.includes('-')) text += ' '.repeat(pad);
			else if (flags.includes('0') && /[diouxXeEfFgG]/.test(conv) && x !== null) {
				const sign = /^[-+]/.test(text) ? text[0] : '';
				text = sign + '0'.repeat(pad) + text.slice(sign.length);
			} else text = ' '.repeat(pad) + text;
		}
		out += text;
	}
	out += format.slice(last);
	if (k < args.length) warn('printf has more arguments than conversions');
	return out;
}

// ───────────────────────────── the interpreter ─────────────────────────────

class Run {
	result: Value;
	effects: Effect[] = [];
	diagnostics: Diagnostic[] = [];

	constructor(private readonly ctx: ActionContext) {
		this.result = ctx.result;
	}

	private warn(message: string, span: Span) {
		this.diagnostics.push({ severity: 'warning', message, span });
	}

	private note(message: string, span: Span) {
		this.diagnostics.push({ severity: 'info', message, span });
	}

	private output(text: string, stream: 'stdout' | 'stderr', span: Span) {
		if (text.length > this.ctx.budget.output)
			throw new RunError(
				`Stopped: the actions write more than ${DEFAULT_OUTPUT_LIMIT} characters.`,
				span
			);
		this.ctx.budget.output -= text.length;
		const last = this.effects[this.effects.length - 1];
		if (last?.kind === 'output' && last.stream === stream) last.text += text;
		else this.effects.push({ kind: 'output', stream, text, span });
	}

	run(statements: readonly Stmt[]): void {
		for (const s of statements) this.eval(s.expr);
	}

	private need(v: Value, span: Span, what: string): number {
		const x = numeric(v);
		if (x !== null) return x;
		if (v.kind === 'unset') throw new RunError(`${what} has no value.`, span);
		throw new RunError(`${what} is ${KIND_NAME[v.kind]}, not a number.`, span);
	}

	eval(e: Expr): Value {
		switch (e.kind) {
			case 'number':
				return e.real ? real(e.value) : int(e.value | 0);
			case 'string':
				return { kind: 'string', value: e.value };
			case 'char':
				return { kind: 'char', value: e.value };
			case 'dollar': {
				if (e.n === null) return this.result;
				const v = this.ctx.dollar(e.n);
				if (v === undefined) throw new RunError(`$${e.n} is out of range.`, e.span);
				if (v.kind === 'unset') this.warn(`${this.ctx.describe(e.n)} has no value.`, e.span);
				return v;
			}
			case 'name':
				return this.name(e.name);
			case 'member': {
				const object = this.eval(e.object);
				return symbolic(`${operand(object, PRIMARY)}${e.arrow ? '->' : '.'}${e.name}`, PRIMARY);
			}
			case 'new': {
				const args = e.args.map((a) => this.eval(a));
				if (this.ctx.budget.nodes <= 0)
					throw new RunError(
						`Stopped: the actions make more than ${DEFAULT_NODE_LIMIT} nodes.`,
						e.span
					);
				this.ctx.budget.nodes--;
				const node: Value = { kind: 'node', id: this.ctx.nodeIds.next++, name: e.name, args };
				this.effects.push({ kind: 'node', value: node, span: e.span });
				return node;
			}
			case 'call':
				return this.call(e);
			case 'unary': {
				const v = this.eval(e.operand);
				if (v.kind === 'symbolic') return symbolic(`${e.op}${operand(v, UNARY)}`, UNARY);
				if (e.op === '!') {
					const t = truth(v);
					if (t === null) throw new RunError(`! is given ${KIND_NAME[v.kind]}.`, e.span);
					return int(t ? 0 : 1);
				}
				const x = this.need(v, e.operand.span, `The operand of unary ${e.op}`);
				if (v.kind === 'real') return real(e.op === '-' ? -x : x);
				if (e.op === '+') return int(x);
				if (x === INT_MIN) this.warn('The negation overflows int and wraps.', e.span);
				return int(-x | 0);
			}
			case 'binary':
				return this.binary(e);
			case 'ternary': {
				const test = this.eval(e.test);
				const t = truth(test);
				if (t === null) {
					if (test.kind !== 'symbolic')
						throw new RunError(`The test of ?: is ${KIND_NAME[test.kind]}.`, e.test.span);
					const a = this.eval(e.then);
					const b = this.eval(e.else);
					return symbolic(`${operand(test, 3)} ? ${formatValue(a)} : ${operand(b, 2)}`, 2);
				}
				return this.eval(t ? e.then : e.else);
			}
			case 'assign': {
				const value = this.eval(e.value);
				if (e.target.kind === 'dollar') this.result = value;
				else {
					this.ctx.params.set(e.target.name, value);
					this.effects.push({ kind: 'param', name: e.target.name, value, span: e.span });
				}
				return value;
			}
		}
	}

	private name(name: string): Value {
		const bare = name.replace(/^(::|std::)/, '');
		if (this.ctx.params.has(name)) return this.ctx.params.get(name)!;
		switch (bare) {
			case 'true':
				return int(1);
			case 'false':
				return int(0);
			case 'cout':
			case 'cerr':
				return { kind: 'stream', name };
			default:
				return symbolic(name, PRIMARY);
		}
	}

	private binary(e: Extract<Expr, { kind: 'binary' }>): Value {
		const { op } = e;
		const left = this.eval(e.left);
		if (op === '&&' || op === '||') {
			const a = truth(left);
			if (a !== null && (op === '&&' ? !a : a)) return int(op === '||' ? 1 : 0);
			const right = this.eval(e.right);
			const b = truth(right);
			if (a !== null && b !== null) return int(b ? 1 : 0);
			if (left.kind !== 'symbolic' && a === null)
				throw new RunError(`${op} is given ${KIND_NAME[left.kind]}.`, e.left.span);
			if (right.kind !== 'symbolic' && b === null)
				throw new RunError(`${op} is given ${KIND_NAME[right.kind]}.`, e.right.span);
			return symbolic(
				`${operand(left, PREC[op])} ${op} ${operand(right, PREC[op], true)}`,
				PREC[op]
			);
		}
		const right = this.eval(e.right);
		if (op === '<<' && left.kind === 'stream') {
			this.output(this.streamText(right), left.name.endsWith('cerr') ? 'stderr' : 'stdout', e.span);
			return left;
		}
		if (left.kind === 'symbolic' || right.kind === 'symbolic') {
			for (const [v, side] of [
				[left, e.left],
				[right, e.right]
			] as const)
				if (v.kind === 'unset' || v.kind === 'stream')
					throw new RunError(`The operand of ${op} has ${KIND_NAME[v.kind]}.`, side.span);
			return symbolic(
				`${operand(left, PREC[op])} ${op} ${operand(right, PREC[op], true)}`,
				PREC[op]
			);
		}
		if (op === '==' || op === '!=') {
			if (left.kind === 'node' && right.kind === 'node')
				return int((left.id === right.id) === (op === '==') ? 1 : 0);
			if (left.kind === 'string' || right.kind === 'string')
				throw new RunError(
					`${op} on strings compares pointers; compare their text with strcmp.`,
					e.span
				);
		}
		const a = this.need(left, e.left.span, `The left operand of ${op}`);
		const b = this.need(right, e.right.span, `The right operand of ${op}`);
		const isReal = left.kind === 'real' || right.kind === 'real';
		switch (op) {
			case '<':
				return int(a < b ? 1 : 0);
			case '<=':
				return int(a <= b ? 1 : 0);
			case '>':
				return int(a > b ? 1 : 0);
			case '>=':
				return int(a >= b ? 1 : 0);
			case '==':
				return int(a === b ? 1 : 0);
			case '!=':
				return int(a !== b ? 1 : 0);
		}
		if (isReal) {
			switch (op) {
				case '+':
					return real(a + b);
				case '-':
					return real(a - b);
				case '*':
					return real(a * b);
				case '/':
					if (b === 0) this.warn('Division by zero gives inf (or nan) for a double.', e.span);
					return real(a / b);
				default:
					throw new RunError(`${op} needs int operands, not a double.`, e.span);
			}
		}
		let exact: number;
		let wrapped: number;
		switch (op) {
			case '+':
				exact = a + b;
				wrapped = (a + b) | 0;
				break;
			case '-':
				exact = a - b;
				wrapped = (a - b) | 0;
				break;
			case '*':
				exact = a * b;
				wrapped = Math.imul(a, b);
				break;
			case '/':
			case '%':
				if (b === 0) throw new RunError(`Division by zero: ${formatValue(left)} ${op} 0.`, e.span);
				exact = op === '/' ? Math.trunc(a / b) : a % b;
				wrapped = exact | 0;
				break;
			case '<<':
				exact = a * 2 ** (b & 31);
				wrapped = a << b;
				break;
			default:
				throw new RunError(`${op} is not run.`, e.span);
		}
		if (exact !== wrapped && exact >= INT_MIN && exact <= INT_MAX) wrapped = exact;
		if (exact !== wrapped)
			this.warn(`${a} ${op} ${b} overflows int: it wraps to ${wrapped}.`, e.span);
		return int(wrapped);
	}

	/** What `<<` writes of a value. */
	private streamText(v: Value): string {
		switch (v.kind) {
			case 'string':
				return v.value;
			case 'char':
				return v.value;
			case 'real':
				return String(Number(v.value.toPrecision(6)));
			case 'symbolic':
				return v.text === 'endl' || v.text === 'std::endl' ? '\n' : v.text;
			default:
				return formatValue(v);
		}
	}

	private call(e: Extract<Expr, { kind: 'call' }>): Value {
		const callee =
			e.callee.kind === 'name'
				? e.callee.name
				: e.callee.kind === 'member'
					? `${this.calleeText(e.callee.object)}${e.callee.arrow ? '->' : '.'}${e.callee.name}`
					: null;
		if (callee === null)
			throw new RunError('The call is not run: call a name or a method.', e.span);
		const fn = (
			e.callee.kind === 'member' ? e.callee.name : callee.replace(/^(::)?(std::)?/, '')
		) as string;
		const args = e.args.map((a) => this.eval(a));
		const arity = (n: number) => {
			if (args.length !== n)
				throw new RunError(
					`${fn} takes ${n} argument${n === 1 ? '' : 's'}, not ${args.length}.`,
					e.span
				);
		};
		const text = (v: Value, at: Expr): string => {
			if (v.kind === 'string' || v.kind === 'char') return v.value;
			if (v.kind === 'symbolic') return v.text;
			throw new RunError(`${fn} needs a string, not ${KIND_NAME[v.kind]}.`, at.span);
		};
		const num = (i: number) => this.need(args[i], e.args[i].span, `The argument of ${fn}`);
		switch (fn) {
			case 'lookup': {
				arity(1);
				const name = text(args[0], e.args[0]);
				const found = this.ctx.symbols.get(name);
				this.effects.push({ kind: 'lookup', name, value: found ?? null, span: e.span });
				if (found) return found;
				this.note(`${name} is not in the symbol table: ${callee} gives a symbolic value.`, e.span);
				return symbolic(`${callee} (${args.map(formatValue).join(', ')})`, PRIMARY);
			}
			case 'insert': {
				arity(2);
				const name = text(args[0], e.args[0]);
				this.ctx.symbols.set(name, args[1]);
				this.effects.push({ kind: 'insert', name, value: args[1], span: e.span });
				return UNSET;
			}
			case 'printf': {
				if (args.length === 0 || args[0].kind !== 'string')
					throw new RunError('printf needs a format string first.', e.span);
				const out = printf(args[0].value, args.slice(1), (m) => this.warn(m, e.span));
				this.output(out, 'stdout', e.span);
				return int(out.length);
			}
			case 'puts':
				arity(1);
				this.output(`${text(args[0], e.args[0])}\n`, 'stdout', e.span);
				return int(0);
			case 'putchar': {
				arity(1);
				const c = args[0].kind === 'char' ? args[0].value : String.fromCodePoint(num(0));
				this.output(c, 'stdout', e.span);
				return int(c.codePointAt(0) ?? 0);
			}
			case 'yyerror': {
				if (args.length === 0) throw new RunError('yyerror needs a message.', e.span);
				const message = args[args.length - 1];
				this.output(`${text(message, e.args[e.args.length - 1])}\n`, 'stderr', e.span);
				return UNSET;
			}
			case 'atoi': {
				arity(1);
				const m = /^\s*[-+]?\d+/.exec(text(args[0], e.args[0]));
				return int(m ? Number(m[0]) | 0 : 0);
			}
			case 'atof': {
				arity(1);
				const x = parseFloat(text(args[0], e.args[0]));
				return real(Number.isNaN(x) ? 0 : x);
			}
			case 'strdup':
				arity(1);
				return { kind: 'string', value: text(args[0], e.args[0]) };
			case 'strlen':
				arity(1);
				return int([...text(args[0], e.args[0])].length);
			case 'strcmp': {
				arity(2);
				const a = text(args[0], e.args[0]);
				const b = text(args[1], e.args[1]);
				return int(a < b ? -1 : a > b ? 1 : 0);
			}
			case 'pow':
				arity(2);
				return real(num(0) ** num(1));
			case 'sqrt':
				arity(1);
				return real(Math.sqrt(num(0)));
			case 'fabs':
				arity(1);
				return real(Math.abs(num(0)));
			case 'abs':
				arity(1);
				return args[0].kind === 'real' ? real(Math.abs(num(0))) : int(Math.abs(num(0)) | 0);
		}
		const result = symbolic(`${callee} (${args.map(formatValue).join(', ')})`, PRIMARY);
		this.effects.push({
			kind: 'call',
			text: result.kind === 'symbolic' ? result.text : '',
			result,
			span: e.span
		});
		return result;
	}

	/** The object of a method call as code: `symTable`, `$1`'s value. */
	private calleeText(object: Expr): string {
		if (object.kind === 'name') return object.name;
		return operand(this.eval(object), PRIMARY);
	}
}

/** Runs the statements of an action; see the module comment. */
export function runAction(statements: readonly Stmt[], ctx: ActionContext): ActionRun {
	const run = new Run(ctx);
	try {
		run.run(statements);
		return {
			result: run.result,
			effects: run.effects,
			diagnostics: run.diagnostics,
			failed: false
		};
	} catch (e) {
		if (!(e instanceof RunError)) throw e;
		run.diagnostics.push({ severity: 'error', message: e.message, span: e.span });
		return { result: run.result, effects: run.effects, diagnostics: run.diagnostics, failed: true };
	}
}
