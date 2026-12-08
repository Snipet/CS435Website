/**
 * Reads the C code of an action (Parsing with Bison, slides 8–10) into the
 * statements the interpreter runs:
 *
 *   $$ = $1 + $3;
 *   $$ = symTable.lookup ($1);
 *   $$ = new TreeNode (StmtK, CmpdK, $2, $3);
 *   syntaxTree = $1;                      (a %parse-param variable)
 *   printf ("%d\n", $1);  cout << $1 << endl;
 *
 * A statement is an expression and a `;`; expressions have numbers,
 * character and string constants, `$$`, `$n` and `$<type>n`, names, calls,
 * `new Name (args)`, the operators `+ - * / %`, comparisons, `&& || !`,
 * `?:`, parentheses, `<<` and assignment to `$$` or a %parse-param
 * variable. Anything else (`if`, loops, declarations, `++`, …) leaves the
 * action unread: it is shown but not run, and the reason is given.
 *
 * Every `$$` and `$n` is listed whether or not the code reads, so the
 * reader checks them as bison does.
 */
import type { Diagnostic } from '../diagnostics';
import type { Span } from '../regex/ast';
import type { BinaryOp, DollarRef, Expr, Stmt } from './types';

type TokKind = 'id' | 'num' | 'str' | 'chr' | 'dollar' | 'op' | 'end';

interface Tok {
	kind: TokKind;
	text: string;
	start: number;
	end: number;
	/** num: the value; str and chr: the characters. */
	value?: number | string;
	real?: boolean;
	ref?: DollarRef;
}

/** C keywords and macros that make an action unread. */
const STATEMENT_WORDS = new Set([
	'if',
	'else',
	'while',
	'for',
	'do',
	'switch',
	'case',
	'default',
	'break',
	'continue',
	'return',
	'goto',
	'delete',
	'sizeof',
	'int',
	'char',
	'double',
	'float',
	'long',
	'short',
	'unsigned',
	'signed',
	'bool',
	'void',
	'auto',
	'const',
	'static',
	'struct',
	'class',
	'typedef',
	'YYABORT',
	'YYACCEPT',
	'YYERROR',
	'YYRECOVERING'
]);

/** Operators, longest first. */
const OPERATORS = [
	'<<=',
	'>>=',
	'::',
	'->',
	'++',
	'--',
	'<<',
	'>>',
	'<=',
	'>=',
	'==',
	'!=',
	'&&',
	'||',
	'+=',
	'-=',
	'*=',
	'/=',
	'%=',
	'&=',
	'|=',
	'^=',
	'+',
	'-',
	'*',
	'/',
	'%',
	'<',
	'>',
	'=',
	'!',
	'?',
	':',
	'(',
	')',
	'{',
	'}',
	'[',
	']',
	',',
	';',
	'.',
	'&',
	'|',
	'^',
	'~',
	'#'
];

const ESCAPES: Record<string, string> = {
	n: '\n',
	t: '\t',
	r: '\r',
	'0': '\0',
	a: '\x07',
	b: '\b',
	f: '\f',
	v: '\v',
	'\\': '\\',
	"'": "'",
	'"': '"',
	'?': '?'
};

class Unread extends Error {
	constructor(
		message: string,
		readonly at: number
	) {
		super(message);
	}
}

interface Lexed {
	tokens: Tok[];
	refs: DollarRef[];
	/** Why the code cannot be read, at the first such place; null when it lexes. */
	problem: { message: string; at: number } | null;
}

/** Reads a quoted constant from `i` (at the quote); returns its characters and the index after it. */
function quoted(code: string, i: number): { value: string; end: number } | null {
	const q = code[i];
	let j = i + 1;
	let value = '';
	while (j < code.length && code[j] !== q) {
		if (code[j] === '\n') return null;
		if (code[j] === '\\' && j + 1 < code.length) {
			const e = code[j + 1];
			if (e === 'x') {
				const m = /^[0-9A-Fa-f]{1,2}/.exec(code.slice(j + 2));
				value += m ? String.fromCharCode(parseInt(m[0], 16)) : 'x';
				j += 2 + (m ? m[0].length : 0);
				continue;
			}
			value += ESCAPES[e] ?? e;
			j += 2;
			continue;
		}
		value += code[j];
		j++;
	}
	if (j >= code.length) return null;
	return { value, end: j + 1 };
}

/** Splits the code into tokens; `base` is the code's offset in the file. */
function lex(code: string, base: number): Lexed {
	const tokens: Tok[] = [];
	const refs: DollarRef[] = [];
	let problem: Lexed['problem'] = null;
	const fail = (message: string, at: number) => {
		if (!problem) problem = { message, at };
	};
	const span = (a: number, b: number): Span => ({ start: base + a, end: base + b, source: null });
	let i = 0;
	let lineStart = true;
	const n = code.length;
	while (i < n) {
		const c = code[i];
		if (c === '\n') {
			lineStart = true;
			i++;
			continue;
		}
		if (/\s/.test(c)) {
			i++;
			continue;
		}
		if (code.startsWith('//', i)) {
			while (i < n && code[i] !== '\n') i++;
			continue;
		}
		if (code.startsWith('/*', i)) {
			const close = code.indexOf('*/', i + 2);
			i = close < 0 ? n : close + 2;
			continue;
		}
		if (c === '#' && lineStart) {
			fail('a preprocessor line', i);
			while (i < n && code[i] !== '\n') i++;
			continue;
		}
		lineStart = false;
		if (c === '$' || c === '@') {
			// $$, $<type>$, $n, $<type>n, $-n; @$ and @n (locations); $name and $[name].
			let j = i + 1;
			let tag: string | null = null;
			if (c === '$' && code[j] === '<') {
				const close = code.indexOf('>', j);
				if (close > j) {
					tag = code.slice(j + 1, close).trim();
					j = close + 1;
				}
			}
			if (code[j] === '$') {
				const ref: DollarRef = { kind: 'dollar', n: null, tag, span: span(i, j + 1) };
				if (c === '@') fail('a location (@$)', i);
				else refs.push(ref);
				tokens.push({ kind: 'dollar', text: code.slice(i, j + 1), start: i, end: j + 1, ref });
				i = j + 1;
				continue;
			}
			const m = /^-?[0-9]+/.exec(code.slice(j));
			if (m) {
				const end = j + m[0].length;
				const ref: DollarRef = { kind: 'dollar', n: Number(m[0]), tag, span: span(i, end) };
				if (c === '@') fail(`a location (@${m[0]})`, i);
				else refs.push(ref);
				tokens.push({ kind: 'dollar', text: code.slice(i, end), start: i, end, ref });
				i = end;
				continue;
			}
			const named = /^(\[[^\]]*\]|[A-Za-z_][A-Za-z0-9_.]*)/.exec(code.slice(j));
			fail(
				named ? `a named reference (${c}${named[0]}); write $n` : `a ${c} that is not a reference`,
				i
			);
			i = j + (named ? named[0].length : 0);
			continue;
		}
		if (/[A-Za-z_]/.test(c)) {
			let j = i + 1;
			while (j < n && /[A-Za-z0-9_]/.test(code[j])) j++;
			tokens.push({ kind: 'id', text: code.slice(i, j), start: i, end: j });
			i = j;
			continue;
		}
		if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(code[i + 1] ?? ''))) {
			const hex = /^0[xX][0-9A-Fa-f]+[uUlL]*/.exec(code.slice(i));
			if (hex) {
				tokens.push({
					kind: 'num',
					text: hex[0],
					start: i,
					end: i + hex[0].length,
					value: parseInt(hex[0].replace(/[uUlL]+$/, ''), 16),
					real: false
				});
				i += hex[0].length;
				continue;
			}
			const m =
				/^([0-9]*\.[0-9]+([eE][-+]?[0-9]+)?|[0-9]+\.([eE][-+]?[0-9]+)?|[0-9]+[eE][-+]?[0-9]+|[0-9]+)([fFlLuU]*)/.exec(
					code.slice(i)
				)!;
			const body = m[1];
			const real = /[.eE]/.test(body) || /[fF]/.test(m[4]);
			const value = real ? Number(body) : /^0[0-7]+$/.test(body) ? parseInt(body, 8) : Number(body);
			tokens.push({ kind: 'num', text: m[0], start: i, end: i + m[0].length, value, real });
			i += m[0].length;
			continue;
		}
		if (c === '"' || c === "'") {
			const q = quoted(code, i);
			if (!q) {
				fail(c === '"' ? 'a string that is not closed' : 'a character that is not closed', i);
				i = n;
				continue;
			}
			if (c === "'" && [...q.value].length !== 1)
				fail('a character constant of more than one character', i);
			// Adjacent string constants are one string, as in C.
			const prev = tokens[tokens.length - 1];
			if (c === '"' && prev?.kind === 'str') {
				prev.value = (prev.value as string) + q.value;
				prev.end = q.end;
				prev.text = code.slice(prev.start, q.end);
			} else
				tokens.push({
					kind: c === '"' ? 'str' : 'chr',
					text: code.slice(i, q.end),
					start: i,
					end: q.end,
					value: q.value
				});
			i = q.end;
			continue;
		}
		const op = OPERATORS.find((o) => code.startsWith(o, i));
		if (op) {
			tokens.push({ kind: 'op', text: op, start: i, end: i + op.length });
			i += op.length;
			continue;
		}
		fail(`the character ${c}`, i);
		i++;
	}
	tokens.push({ kind: 'end', text: '', start: n, end: n });
	return { tokens, refs, problem };
}

const BINARY_LEVELS: readonly (readonly BinaryOp[])[] = [
	['||'],
	['&&'],
	['==', '!='],
	['<', '<=', '>', '>='],
	['<<'],
	['+', '-'],
	['*', '/', '%']
];

class Parser {
	private i = 0;
	constructor(
		private readonly toks: Tok[],
		private readonly base: number,
		/** %parse-param variables, the names an action may assign besides $$. */
		private readonly params: ReadonlySet<string>
	) {}

	private get tok(): Tok {
		return this.toks[this.i];
	}

	private atEnd(): boolean {
		return this.toks[this.i].kind === 'end';
	}

	private span(a: number, b: number): Span {
		return { start: this.base + a, end: this.base + b, source: null };
	}

	private isOp(text: string): boolean {
		return this.tok.kind === 'op' && this.tok.text === text;
	}

	private expect(text: string, what: string): Tok {
		if (!this.isOp(text)) this.unexpected(what);
		return this.toks[this.i++];
	}

	private unexpected(what: string): never {
		const t = this.tok;
		if (t.kind === 'end') throw new Unread(`the code ends where ${what} is expected`, t.start);
		if (t.kind === 'id' && STATEMENT_WORDS.has(t.text)) throw new Unread(`${t.text}`, t.start);
		if (t.kind === 'op' && ['++', '--'].includes(t.text)) throw new Unread(t.text, t.start);
		if (t.kind === 'op' && /^[-+*/%&|^]=$|^<<=$|^>>=$/.test(t.text))
			throw new Unread(`${t.text} (only = assigns)`, t.start);
		throw new Unread(`${t.text || t.kind} where ${what} is expected`, t.start);
	}

	/** The statements up to the end; `missingSemicolon` is set when the last one has no `;`. */
	statements(): { statements: Stmt[]; missingSemicolon: number | null } {
		const out: Stmt[] = [];
		let missingSemicolon: number | null = null;
		while (this.tok.kind !== 'end') {
			if (this.isOp(';')) {
				this.i++;
				continue;
			}
			if (this.isOp('{') || this.isOp('}')) {
				// A block is read as its statements.
				this.i++;
				continue;
			}
			const start = this.tok.start;
			if (this.tok.kind === 'id' && STATEMENT_WORDS.has(this.tok.text))
				this.unexpected('a statement');
			const expr = this.expression();
			const end = this.toks[this.i - 1].end;
			out.push({ expr, span: this.span(start, end) });
			if (this.isOp(';')) this.i++;
			else if (this.atEnd()) missingSemicolon = end;
			else if (!this.isOp('}')) this.unexpected(';');
		}
		return { statements: out, missingSemicolon };
	}

	expression(): Expr {
		const left = this.ternary();
		if (this.isOp('=')) {
			const eq = this.tok;
			if (left.kind === 'dollar') {
				if (left.n !== null)
					throw new Unread(`an assignment to ${this.toks[this.i - 1].text}`, eq.start);
			} else if (left.kind === 'name') {
				if (!this.params.has(left.name))
					throw new Unread(
						`an assignment to ${left.name}, which is not $$ or a %parse-param variable`,
						eq.start
					);
			} else throw new Unread('an assignment to something other than $$', eq.start);
			this.i++;
			const value = this.expression();
			return {
				kind: 'assign',
				target: left,
				value,
				span: { ...left.span, end: value.span.end }
			};
		}
		if (this.tok.kind === 'op' && /^([-+*/%&|^]|<<|>>)=$/.test(this.tok.text)) this.unexpected('');
		return left;
	}

	private ternary(): Expr {
		const test = this.binary(0);
		if (!this.isOp('?')) return test;
		this.i++;
		const then = this.expression();
		this.expect(':', ':');
		const otherwise = this.ternary();
		return {
			kind: 'ternary',
			test,
			then,
			else: otherwise,
			span: { ...test.span, end: otherwise.span.end }
		};
	}

	private binary(level: number): Expr {
		if (level === BINARY_LEVELS.length) return this.unary();
		let left = this.binary(level + 1);
		for (;;) {
			const op = BINARY_LEVELS[level].find((o) => this.isOp(o));
			if (!op) return left;
			this.i++;
			const right = this.binary(level + 1);
			left = { kind: 'binary', op, left, right, span: { ...left.span, end: right.span.end } };
		}
	}

	private unary(): Expr {
		const t = this.tok;
		if (t.kind === 'op' && (t.text === '-' || t.text === '+' || t.text === '!')) {
			this.i++;
			const operand = this.unary();
			return {
				kind: 'unary',
				op: t.text as '-' | '+' | '!',
				operand,
				span: { ...this.span(t.start, t.end), end: operand.span.end }
			};
		}
		if (t.kind === 'op' && (t.text === '*' || t.text === '&'))
			throw new Unread(`the pointer operator ${t.text}`, t.start);
		return this.postfix();
	}

	private postfix(): Expr {
		let e = this.primary();
		for (;;) {
			if (this.isOp('(')) {
				this.i++;
				const args = this.arguments();
				const close = this.expect(')', ')');
				e = { kind: 'call', callee: e, args, span: { ...e.span, end: this.base + close.end } };
				continue;
			}
			if (this.isOp('.') || this.isOp('->')) {
				const arrow = this.tok.text === '->';
				this.i++;
				const name = this.tok;
				if (name.kind !== 'id') this.unexpected('a member name');
				this.i++;
				e = {
					kind: 'member',
					object: e,
					name: name.text,
					arrow,
					span: { ...e.span, end: this.base + name.end }
				};
				continue;
			}
			if (this.isOp('[')) throw new Unread('[ ] (indexing)', this.tok.start);
			if (this.isOp('++') || this.isOp('--')) this.unexpected('');
			return e;
		}
	}

	private arguments(): Expr[] {
		const args: Expr[] = [];
		if (this.isOp(')')) return args;
		for (;;) {
			args.push(this.expression());
			if (!this.isOp(',')) return args;
			this.i++;
		}
	}

	private primary(): Expr {
		const t = this.tok;
		const span = this.span(t.start, t.end);
		switch (t.kind) {
			case 'num':
				this.i++;
				return { kind: 'number', value: t.value as number, real: !!t.real, span };
			case 'str':
				this.i++;
				return { kind: 'string', value: t.value as string, span };
			case 'chr':
				this.i++;
				return { kind: 'char', value: t.value as string, span };
			case 'dollar':
				this.i++;
				return t.ref!;
			case 'id': {
				if (t.text === 'new') {
					this.i++;
					const name = this.qualifiedName();
					let args: Expr[] = [];
					let end = name.end;
					if (this.isOp('(')) {
						this.i++;
						args = this.arguments();
						end = this.expect(')', ')').end;
					}
					return { kind: 'new', name: name.text, args, span: this.span(t.start, end) };
				}
				if (STATEMENT_WORDS.has(t.text)) this.unexpected('an expression');
				const name = this.qualifiedName();
				return { kind: 'name', name: name.text, span: this.span(t.start, name.end) };
			}
			case 'op':
				if (t.text === '(') {
					this.i++;
					// A cast such as (int) is not read.
					if (this.tok.kind === 'id' && STATEMENT_WORDS.has(this.tok.text))
						throw new Unread(`a cast (${this.tok.text})`, this.tok.start);
					const inner = this.expression();
					const close = this.expect(')', ')');
					return { ...inner, span: this.span(t.start, close.end) } as Expr;
				}
				if (t.text === '::') {
					const name = this.qualifiedName();
					return { kind: 'name', name: name.text, span: this.span(t.start, name.end) };
				}
				return this.unexpected('an expression');
			default:
				return this.unexpected('an expression');
		}
	}

	/** `a`, `std::cout`, `::f`. */
	private qualifiedName(): { text: string; end: number } {
		let text = '';
		if (this.isOp('::')) {
			text = '::';
			this.i++;
		}
		for (;;) {
			const t = this.tok;
			if (t.kind !== 'id') this.unexpected('a name');
			text += t.text;
			this.i++;
			if (!this.isOp('::')) return { text, end: t.end };
			text += '::';
			this.i++;
		}
	}
}

export interface ActionRead {
	/** null when the code is not run. */
	statements: Stmt[] | null;
	/** Why the code is not run. */
	unread: string | null;
	/** Where the part that is not read starts (a point in the file). */
	unreadSpan: Span | null;
	/** Every $$ and $n written, in order. */
	refs: DollarRef[];
	/** Some statement assigns $$. */
	setsResult: boolean;
	diagnostics: Diagnostic[];
}

/** Whether `e` (or a part of it) assigns `$$`. */
function assignsResult(e: Expr): boolean {
	switch (e.kind) {
		case 'assign':
			return (e.target.kind === 'dollar' && e.target.n === null) || assignsResult(e.value);
		case 'binary':
			return assignsResult(e.left) || assignsResult(e.right);
		case 'unary':
			return assignsResult(e.operand);
		case 'ternary':
			return assignsResult(e.test) || assignsResult(e.then) || assignsResult(e.else);
		case 'call':
			return assignsResult(e.callee) || e.args.some(assignsResult);
		case 'new':
			return e.args.some(assignsResult);
		case 'member':
			return assignsResult(e.object);
		default:
			return false;
	}
}

/**
 * Reads action code. `start` is the offset of the code in the grammar file
 * (spans are offsets into the file); `params` are the %parse-param variables.
 */
export function readAction(
	code: string,
	start: number,
	params: ReadonlySet<string> = new Set()
): ActionRead {
	const { tokens, refs, problem } = lex(code, start);
	const diagnostics: Diagnostic[] = [];
	const setsResultText = refs.some((r) => r.n === null);
	const at = (offset: number): Span => ({
		start: start + offset,
		end: start + offset,
		source: null
	});
	if (problem)
		return {
			statements: null,
			unread: `The action is not run: it has ${problem.message}.`,
			unreadSpan: at(problem.at),
			refs,
			setsResult: setsResultText,
			diagnostics
		};
	try {
		const parser = new Parser(tokens, start, params);
		const { statements, missingSemicolon } = parser.statements();
		if (missingSemicolon !== null)
			diagnostics.push({
				severity: 'warning',
				message: "a ';' might be needed at the end of action code",
				span: { start: start + missingSemicolon, end: start + missingSemicolon, source: null }
			});
		return {
			statements,
			unread: null,
			unreadSpan: null,
			refs,
			setsResult: statements.some((s) => assignsResult(s.expr)),
			diagnostics
		};
	} catch (e) {
		if (!(e instanceof Unread)) throw e;
		return {
			statements: null,
			unread: `The action is not run: the interpreter does not read ${e.message}.`,
			unreadSpan: at(e.at),
			refs,
			setsResult: setsResultText,
			diagnostics
		};
	}
}
