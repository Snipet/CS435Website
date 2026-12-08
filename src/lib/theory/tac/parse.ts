/**
 * Reader and printer of three-address code (types.ts).
 *
 * One instruction per line; `;` also ends an instruction, and a label may
 * stand in front of one (`L: x := 1`). `#` and `//` start a comment. Names are
 * letters, digits and `_`, and may end in primes (`L’`, Local Optimizations,
 * slide 4). `goto`, `if`, `param`, `call`, `return`, `load` and `store` are
 * reserved. A `-` directly before a number is its sign (`x := -1`,
 * `e := e + -1`); before a name it is the unary operator (`d := -a`).
 */
import type { Diagnostic } from '../diagnostics';
import type { Span } from '../regex/ast';
import {
	ARITH_OPS,
	RELOPS,
	isRelop,
	type BinaryOp,
	type TacInstr,
	type TacOperand,
	type TacProgram,
	type TacTest
} from './types';

export const TAC_KEYWORDS = ['goto', 'if', 'param', 'call', 'return', 'load', 'store'] as const;
/** How a branch without a condition is written: `if … goto L`. */
export const ELLIPSIS = '…';
export const ASSIGN = ':=';

export type TacTokenKind =
	| 'name'
	| 'keyword'
	| 'number'
	| 'operator'
	| 'assign'
	| 'punct'
	| 'ellipsis'
	| 'comment'
	| 'newline'
	| 'unknown';

export interface TacToken {
	kind: TacTokenKind;
	text: string;
	span: Span;
	line: number;
}

const OPERATORS = [':=', '**', '<<', '>>', '<=', '>=', '==', '!=', '...', '//'] as const;
const NAME_START = /[A-Za-z_]/;
const NAME_PART = /[A-Za-z0-9_]/;
const isKeyword = (text: string) => (TAC_KEYWORDS as readonly string[]).includes(text);

/** The tokens of a text, comments and line ends included; for the parser and for highlighting. */
export function scanTac(text: string): TacToken[] {
	const tokens: TacToken[] = [];
	let line = 1;
	let i = 0;
	const push = (kind: TacTokenKind, start: number, end: number) =>
		tokens.push({ kind, text: text.slice(start, end), span: { start, end, source: null }, line });
	while (i < text.length) {
		const c = text[i];
		if (c === '\n') {
			push('newline', i, i + 1);
			line++;
			i++;
			continue;
		}
		if (c === ' ' || c === '\t' || c === '\r') {
			i++;
			continue;
		}
		if (c === '#' || text.startsWith('//', i)) {
			let j = i;
			while (j < text.length && text[j] !== '\n') j++;
			push('comment', i, j);
			i = j;
			continue;
		}
		if (NAME_START.test(c)) {
			let j = i + 1;
			while (j < text.length && NAME_PART.test(text[j])) j++;
			while (j < text.length && (text[j] === '’' || text[j] === "'")) j++;
			push(isKeyword(text.slice(i, j)) ? 'keyword' : 'name', i, j);
			i = j;
			continue;
		}
		if (c >= '0' && c <= '9') {
			let j = i + 1;
			while (j < text.length && text[j] >= '0' && text[j] <= '9') j++;
			push('number', i, j);
			i = j;
			continue;
		}
		if (c === ELLIPSIS) {
			push('ellipsis', i, i + 1);
			i++;
			continue;
		}
		const two = OPERATORS.find((op) => text.startsWith(op, i));
		if (two === '...') {
			push('ellipsis', i, i + 3);
			i += 3;
			continue;
		}
		if (two) {
			push(two === ':=' ? 'assign' : 'operator', i, i + two.length);
			i += two.length;
			continue;
		}
		if ('+-*/%<>!'.includes(c)) {
			push('operator', i, i + 1);
			i++;
			continue;
		}
		if (c === '=') {
			push('assign', i, i + 1);
			i++;
			continue;
		}
		if (c === ',' || c === ':' || c === ';') {
			push('punct', i, i + 1);
			i++;
			continue;
		}
		push('unknown', i, i + 1);
		i++;
	}
	return tokens;
}

export interface TacParseResult {
	/** Null when the text has an error. */
	program: TacProgram | null;
	diagnostics: Diagnostic[];
}

class Failure {
	constructor(
		readonly message: string,
		readonly span: Span
	) {}
}

/** One statement's tokens, read left to right. */
class Reader {
	at = 0;
	constructor(
		readonly tokens: readonly TacToken[],
		/** Where an error about a missing token points: the end of the statement. */
		readonly end: Span
	) {}
	get peek(): TacToken | undefined {
		return this.tokens[this.at];
	}
	get done(): boolean {
		return this.at >= this.tokens.length;
	}
	is(text: string, ahead = 0): boolean {
		return this.tokens[this.at + ahead]?.text === text;
	}
	take(): TacToken {
		return this.tokens[this.at++];
	}
	fail(message: string, token: TacToken | undefined = this.peek): never {
		throw new Failure(message, token?.span ?? this.end);
	}
	name(what: string): string {
		const t = this.peek;
		if (t?.kind === 'keyword') this.fail(`${t.text} is a reserved word: it cannot name ${what}.`);
		if (t?.kind !== 'name') this.fail(`Expected ${what}${t ? `, found ${t.text}` : ''}.`);
		return this.take().text;
	}
	expect(text: string, after: string): void {
		if (!this.is(text)) {
			this.fail(`Expected ${text} after ${after}${this.peek ? `, found ${this.peek.text}` : ''}.`);
		}
		this.at++;
	}
	/** An id or a constant, with its sign. */
	operand(what = 'a name or a number'): TacOperand {
		const t = this.peek;
		if (t?.kind === 'number') {
			this.at++;
			return { kind: 'const', value: Number(t.text) };
		}
		if (t?.text === '-' && this.tokens[this.at + 1]?.kind === 'number') {
			this.at += 2;
			return { kind: 'const', value: -Number(this.tokens[this.at - 1].text) };
		}
		if (t?.kind === 'name') {
			this.at++;
			return { kind: 'var', name: t.text };
		}
		if (t?.kind === 'keyword') this.fail(`${t.text} is a reserved word: it cannot name a value.`);
		return this.fail(`Expected ${what}${t ? `, found ${t.text}` : ''}.`);
	}
	finish(): void {
		const t = this.peek;
		if (t) this.fail(`Unexpected ${t.text}: an instruction has at most one operator.`);
	}
}

const BINARY: readonly string[] = [...ARITH_OPS, ...RELOPS];

function callRest(r: Reader): { callee: string; args: number | null } {
	const callee = r.name('the function called');
	let args: number | null = null;
	if (r.is(',')) {
		r.take();
		const n = r.peek;
		if (n?.kind !== 'number') r.fail('Expected the number of arguments after the comma.');
		args = Number(r.take().text);
	}
	return { callee, args };
}

function test(r: Reader): TacTest {
	const left = r.operand();
	const op = r.peek;
	if (!op || !isRelop(op.text)) {
		r.fail(
			`Expected a comparison (${RELOPS.join(', ')}) after ${printOperand(left)}${op ? `, found ${op.text}` : ''}.`
		);
	}
	r.take();
	return { left, relop: op!.text as TacTest['relop'], right: r.operand() };
}

type Bare = TacInstr extends infer I
	? I extends unknown
		? Omit<I, 'span' | 'line'>
		: never
	: never;

function statement(r: Reader): Bare {
	const t = r.peek!;
	if (t.kind === 'keyword') {
		r.take();
		switch (t.text) {
			case 'goto':
				return { kind: 'goto', target: r.name('a label') };
			case 'if': {
				let cond: TacTest | null = null;
				if (r.peek?.kind === 'ellipsis') r.take();
				else cond = test(r);
				r.expect('goto', 'the condition');
				return { kind: 'branch', test: cond, target: r.name('a label') };
			}
			case 'param':
				return { kind: 'param', arg: r.operand() };
			case 'call':
				return { kind: 'call', dst: null, ...callRest(r) };
			case 'return':
				return { kind: 'return', value: r.done ? null : r.operand() };
			case 'store': {
				const src = r.name('the temporary stored');
				r.expect(',', src);
				return { kind: 'spill', src, slot: r.name('a memory location') };
			}
			default:
				return r.fail(`${t.text} cannot start an instruction.`, t);
		}
	}
	if (t.text === '*') {
		r.take();
		const addr = r.name('the temporary that holds the address');
		if (r.peek?.kind !== 'assign') r.fail(`Expected ${ASSIGN} after *${addr}.`);
		r.take();
		return { kind: 'store', addr, src: r.operand() };
	}
	if (t.kind !== 'name') r.fail(`An instruction cannot start with ${t.text}.`, t);
	const dst = r.take().text;
	if (r.peek?.kind !== 'assign') {
		r.fail(`Expected ${ASSIGN} after ${dst}${r.peek ? `, found ${r.peek.text}` : ''}.`);
	}
	r.take();
	const first = r.peek;
	if (!first) r.fail(`Expected a value after ${ASSIGN}.`);
	if (first!.text === 'call') {
		r.take();
		return { kind: 'call', dst, ...callRest(r) };
	}
	if (first!.text === 'load') {
		r.take();
		return { kind: 'reload', dst, slot: r.name('a memory location') };
	}
	if (first!.text === '*') {
		r.take();
		return { kind: 'load', dst, addr: r.name('the temporary that holds the address') };
	}
	if (first!.text === '!' || (first!.text === '-' && r.tokens[r.at + 1]?.kind !== 'number')) {
		r.take();
		return { kind: 'unary', dst, op: first!.text as '-' | '!', arg: r.operand() };
	}
	const left = r.operand('a value');
	if (r.done) return { kind: 'copy', dst, src: left };
	const op = r.take();
	if (!BINARY.includes(op.text)) {
		r.fail(`Expected an operator after ${printOperand(left)}, found ${op.text}.`, op);
	}
	return { kind: 'binary', dst, op: op.text as BinaryOp, left, right: r.operand() };
}

/** Reads three-address code. Errors: a malformed instruction, a jump to a label that is not there, a label written twice. */
export function parseTac(text: string): TacParseResult {
	const diagnostics: Diagnostic[] = [];
	const instrs: TacInstr[] = [];
	const error = (message: string, span: Span) =>
		diagnostics.push({ severity: 'error', message, span });

	// Statements: runs of tokens between line ends and semicolons.
	const groups: TacToken[][] = [[]];
	let assignNoted = false;
	for (const t of scanTac(text)) {
		if (t.kind === 'comment') continue;
		if (t.kind === 'newline' || t.text === ';') groups.push([]);
		else groups[groups.length - 1].push(t);
	}

	for (let tokens of groups) {
		// Labels in front: `L:` on its own, or before an instruction.
		while (tokens.length >= 2 && tokens[1].text === ':') {
			const [name, colon] = tokens;
			const span = { start: name.span.start, end: colon.span.end, source: null };
			if (name.kind === 'keyword') {
				error(`${name.text} is a reserved word: it cannot name a label.`, name.span);
			} else if (name.kind !== 'name') {
				error(`Expected a label before the colon, found ${name.text}.`, name.span);
			} else {
				instrs.push({ kind: 'label', name: name.text, span, line: name.line });
			}
			tokens = tokens.slice(2);
		}
		if (tokens.length === 0) continue;
		const unknown = tokens.find((t) => t.kind === 'unknown');
		if (unknown) {
			error(`${unknown.text} is not a symbol of three-address code.`, unknown.span);
			continue;
		}
		const first = tokens[0];
		const last = tokens[tokens.length - 1];
		const span = { start: first.span.start, end: last.span.end, source: null };
		const reader = new Reader(tokens, { start: last.span.end, end: last.span.end, source: null });
		try {
			const bare = statement(reader);
			reader.finish();
			instrs.push({ ...bare, span, line: first.line } as TacInstr);
			const eq = tokens.find((t) => t.kind === 'assign' && t.text === '=');
			if (eq && !assignNoted) {
				assignNoted = true;
				diagnostics.push({
					severity: 'info',
					message: `= is read as ${ASSIGN}, the assignment of three-address code.`,
					span: eq.span
				});
			}
		} catch (e) {
			if (!(e instanceof Failure)) throw e;
			error(e.message, e.span);
		}
	}

	if (instrs.length === 0 && diagnostics.every((d) => d.severity !== 'error')) {
		error('Write at least one instruction.', { start: 0, end: text.length, source: null });
	}

	// Labels: each written once, every jump to one that is there.
	const labels = new Map<string, TacInstr>();
	for (const i of instrs) {
		if (i.kind !== 'label') continue;
		if (labels.has(i.name)) error(`The label ${i.name} is already defined.`, i.span!);
		else labels.set(i.name, i);
	}
	for (const i of instrs) {
		if ((i.kind === 'goto' || i.kind === 'branch') && !labels.has(i.target)) {
			error(`There is no label ${i.target}.`, i.span!);
		}
	}

	const failed = diagnostics.some((d) => d.severity === 'error');
	return { program: failed ? null : { instrs }, diagnostics };
}

export function printOperand(o: TacOperand): string {
	return o.kind === 'const' ? String(o.value) : o.name;
}

export function printTest(t: TacTest): string {
	return `${printOperand(t.left)} ${t.relop} ${printOperand(t.right)}`;
}

/** The right-hand side of an assignment as written (`b + c`, `-a`, `*p`, `call f, 2`), or null for other instructions. */
export function printRhs(i: TacInstr): string | null {
	switch (i.kind) {
		case 'binary':
			return `${printOperand(i.left)} ${i.op} ${printOperand(i.right)}`;
		case 'unary':
			return `${i.op}${printOperand(i.arg)}`;
		case 'copy':
			return printOperand(i.src);
		case 'load':
			return `*${i.addr}`;
		case 'reload':
			return `load ${i.slot}`;
		case 'call':
			return i.dst === null ? null : callText(i);
		default:
			return null;
	}
}

const callText = (i: Extract<TacInstr, { kind: 'call' }>) =>
	`call ${i.callee}${i.args === null ? '' : `, ${i.args}`}`;

/** One instruction as the decks write it: `a := b + c`, `if i < 10 goto L`, `L:`. */
export function printInstr(i: TacInstr): string {
	switch (i.kind) {
		case 'binary':
		case 'unary':
		case 'copy':
		case 'load':
		case 'reload':
			return `${i.dst} ${ASSIGN} ${printRhs(i)}`;
		case 'store':
			return `*${i.addr} ${ASSIGN} ${printOperand(i.src)}`;
		case 'param':
			return `param ${printOperand(i.arg)}`;
		case 'call':
			return i.dst === null ? callText(i) : `${i.dst} ${ASSIGN} ${callText(i)}`;
		case 'return':
			return i.value ? `return ${printOperand(i.value)}` : 'return';
		case 'branch':
			return `if ${i.test ? printTest(i.test) : ELLIPSIS} goto ${i.target}`;
		case 'label':
			return `${i.name}:`;
		case 'goto':
			return `goto ${i.target}`;
		case 'spill':
			return `store ${i.src}, ${i.slot}`;
	}
}

/**
 * The instructions one per line. With a label among them the labels stand at
 * the margin and the other instructions are indented (`indent`, two spaces
 * unless given); without one nothing is indented.
 */
export function printTac(instrs: readonly TacInstr[], opts: { indent?: string } = {}): string {
	const labeled = instrs.some((i) => i.kind === 'label');
	const indent = opts.indent ?? (labeled ? '  ' : '');
	return instrs.map((i) => (i.kind === 'label' ? '' : indent) + printInstr(i)).join('\n');
}

/** Whether two instructions are the same instruction (spans and lines aside). */
export function sameInstr(a: TacInstr, b: TacInstr): boolean {
	return a.kind === b.kind && printInstr(a) === printInstr(b);
}
