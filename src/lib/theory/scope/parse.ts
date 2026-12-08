/**
 * The parser of the symbol-table language: hand-written recursive descent
 * over the tokens of `scan`, building the tree of `ast.ts`.
 *
 * Grammar (EBNF; `{ }` repeat, `[ ]` optional):
 *
 *     program    → { class | type ID fun-rest | type ID var-rest }
 *     class      → class ID { { type ID fun-rest | type ID var-rest } } [ ; ]
 *     type       → ( int | double | float | char | bool | String | void | ID ) { * }
 *     fun-rest   → ( [ void | param { , param } ] ) block
 *     param      → type ID [ [ ] ]
 *     var-rest   → declarator { , ID declarator } ;
 *     declarator → [ [ [ INT ] ] ] [ = expr ]
 *     block      → { { stmt } }
 *     stmt       → block | type ID fun-rest | type ID var-rest
 *                | if ( expr ) stmt [ else stmt ] | while ( expr ) stmt
 *                | return [ expr ] ; | break ; | continue ; | goto ID ; | ID : stmt
 *                | ... [ ; ] | ; | expr ;
 *     expr       → or [ = expr ]
 *     or → and { || and }      and → eq { && eq }      eq → rel { (== | !=) rel }
 *     rel → add { (< | <= | > | >=) add }      add → mul { (+ | -) mul }
 *     mul → unary { (* | / | %) unary }      unary → (- | + | !) unary | postfix
 *     postfix    → primary { [ expr ] | . ID | -> ID }
 *     primary    → INT | DOUBLE | STRING | CHAR | true | false | ... | ID [ ( [ expr { , expr } ] ) ] | ( expr )
 *
 * A function may be declared inside a block (slide 33 declares g inside f).
 * An ID is a type when a class of that name is declared anywhere in the
 * program, or when another ID follows it (an unknown type is an error).
 *
 * A syntax error is a diagnostic; recovery skips to the next `;` or `}`, so
 * one program can report several errors. Statements and expressions nest at
 * most MAX_NESTING deep (a chain of binary operators counts one level per
 * operator), so everything that walks the tree may recurse.
 */
import type { Diagnostic } from '../diagnostics';
import type { Span } from '../regex/ast';
import type {
	BinaryOp,
	Block,
	ClassDecl,
	Expr,
	FunDecl,
	Node,
	ParamDecl,
	Program,
	Stmt,
	TopDecl,
	TypeRef,
	UnaryOp,
	VarDecl,
	VarDeclList
} from './ast';
import { isTypeName, scan, span, type Token } from './syntax';

/** Deepest nesting of statements and expressions the parser accepts. */
export const MAX_NESTING = 200;
/** The parse stops after this many syntax errors. */
export const MAX_SYNTAX_ERRORS = 25;

export interface ParseResult {
	/** The tree; null when the program has syntax errors. */
	program: Program | null;
	/** The tree as far as it was read, also when there are errors. */
	partial: Program;
	diagnostics: Diagnostic[];
	comments: Span[];
	tokens: Token[];
}

/** A syntax error: reported, then the parser recovers. */
class SyntaxFault extends Error {}
/** The parse gives up (too many errors, or too deep). */
class GiveUp extends Error {}

const BINARY_LEVELS: readonly (readonly BinaryOp[])[] = [
	['||'],
	['&&'],
	['==', '!='],
	['<', '<=', '>', '>='],
	['+', '-'],
	['*', '/', '%']
];

const join = (a: Span, b: Span): Span => span(a.start, b.end);

/** A token as an error message names it. */
function describeToken(t: Token): string {
	if (t.kind === 'eof') return 'the end of the program';
	return `"${t.text}"`;
}

class Parser {
	private pos = 0;
	private depth = 0;
	private errors = 0;
	readonly classNames: Set<string>;

	constructor(
		private readonly tokens: Token[],
		private readonly diagnostics: Diagnostic[]
	) {
		// Classes may be used as types before their declaration.
		this.classNames = new Set();
		for (let i = 0; i + 1 < tokens.length; i++)
			if (tokens[i].text === 'class' && tokens[i + 1].kind === 'id')
				this.classNames.add(tokens[i + 1].text);
	}

	private peek(k = 0): Token {
		return this.tokens[Math.min(this.pos + k, this.tokens.length - 1)];
	}

	private next(): Token {
		const t = this.peek();
		if (t.kind !== 'eof') this.pos++;
		return t;
	}

	/** The current token is the punctuation, keyword or ellipsis `text`. */
	private at(text: string, k = 0): boolean {
		const t = this.peek(k);
		return t.kind !== 'string' && t.kind !== 'char' && t.kind !== 'id' && t.text === text;
	}

	private eat(text: string): Token | null {
		return this.at(text) ? this.next() : null;
	}

	private fail(message: string, where: Span): never {
		this.diagnostics.push({ severity: 'error', message, span: where });
		if (++this.errors >= MAX_SYNTAX_ERRORS) {
			this.diagnostics.push({
				severity: 'info',
				message: `The parse stops after ${MAX_SYNTAX_ERRORS} syntax errors.`
			});
			throw new GiveUp();
		}
		throw new SyntaxFault();
	}

	private expect(text: string, after?: string): Token {
		const t = this.eat(text);
		if (t) return t;
		const found = this.peek();
		return this.fail(
			`Expected "${text}"${after ? ` ${after}` : ''} but found ${describeToken(found)}.`,
			found.span
		);
	}

	private expectId(what: string): Token {
		const t = this.peek();
		if (t.kind === 'id') return this.next();
		return this.fail(`Expected ${what} but found ${describeToken(t)}.`, t.span);
	}

	private enter(where: Token): void {
		if (++this.depth > MAX_NESTING) {
			this.diagnostics.push({
				severity: 'error',
				message: `The program nests more than ${MAX_NESTING} levels deep.`,
				span: where.span
			});
			throw new GiveUp();
		}
	}

	private leave(): void {
		this.depth--;
	}

	/** Skips to the end of the statement in error: past the next `;`, or up to a `}`. */
	private sync(start: number): void {
		let braces = 0;
		while (this.peek().kind !== 'eof') {
			const t = this.peek();
			if (t.text === '{' && t.kind === 'punct') braces++;
			if (t.text === '}' && t.kind === 'punct') {
				if (braces === 0) {
					// Never stop where the statement started: that would loop.
					if (this.pos === start) this.next();
					return;
				}
				braces--;
			}
			this.next();
			if (t.text === ';' && t.kind === 'punct' && braces === 0) return;
		}
	}

	/** The current token starts a declaration: a type, then a name. */
	private atDeclaration(): boolean {
		const t = this.peek();
		if (t.kind === 'keyword' && isTypeName(t.text)) return true;
		if (t.kind !== 'id') return false;
		const after = this.peek(1);
		if (after.kind === 'id') return true;
		return this.classNames.has(t.text) && after.text === '*' && after.kind === 'punct';
	}

	program(): { decls: TopDecl[]; end: number } {
		const decls: TopDecl[] = [];
		try {
			while (this.peek().kind !== 'eof') {
				const start = this.pos;
				try {
					decls.push(this.topDecl());
				} catch (e) {
					if (!(e instanceof SyntaxFault)) throw e;
					this.depth = 0;
					this.sync(start);
				}
			}
		} catch (e) {
			if (!(e instanceof GiveUp)) throw e;
		}
		return { decls, end: this.peek().span.end };
	}

	private topDecl(): TopDecl {
		if (this.at('class')) return this.classDecl();
		if (!this.atDeclaration()) {
			const t = this.peek();
			this.fail(
				`Expected a declaration (a type, then a name) but found ${describeToken(t)}.`,
				t.span
			);
		}
		return this.declaration();
	}

	private classDecl(): ClassDecl {
		const start = this.next();
		const name = this.expectId('the name of the class');
		this.expect('{', 'after the name of the class');
		const members: (FunDecl | VarDeclList)[] = [];
		const depth = this.depth;
		while (!this.at('}') && this.peek().kind !== 'eof') {
			const at = this.pos;
			try {
				if (!this.atDeclaration()) {
					const t = this.peek();
					this.fail(
						`Expected a member (a type, then a name) but found ${describeToken(t)}.`,
						t.span
					);
				}
				members.push(this.declaration());
			} catch (e) {
				if (!(e instanceof SyntaxFault)) throw e;
				this.depth = depth;
				this.sync(at);
			}
		}
		const end = this.expect('}', 'at the end of the class');
		const semi = this.eat(';');
		return {
			kind: 'ClassDecl',
			id: -1,
			span: join(start.span, (semi ?? end).span),
			name: name.text,
			nameSpan: name.span,
			members
		};
	}

	private type(): TypeRef {
		const t = this.peek();
		if (!(t.kind === 'keyword' && isTypeName(t.text)) && t.kind !== 'id')
			this.fail(`Expected a type but found ${describeToken(t)}.`, t.span);
		this.next();
		if (t.kind === 'id' && !this.classNames.has(t.text))
			this.diagnostics.push({
				severity: 'error',
				message: `${t.text} is not a type: no class ${t.text} is declared.`,
				span: t.span
			});
		let pointer = 0;
		let end = t.span;
		while (this.at('*')) {
			end = this.next().span;
			pointer++;
		}
		return { name: t.text, pointer, span: join(t.span, end) };
	}

	/** `type ID fun-rest` or `type ID var-rest`. */
	private declaration(): FunDecl | VarDeclList {
		const type = this.type();
		const name = this.expectId('a name after the type');
		if (this.at('(')) return this.funRest(type, name);
		return this.varRest(type, name);
	}

	private funRest(returnType: TypeRef, name: Token): FunDecl {
		this.expect('(');
		const params: ParamDecl[] = [];
		if (this.at('void') && this.at(')', 1)) this.next();
		else if (!this.at(')')) {
			do params.push(this.param());
			while (this.eat(','));
		}
		this.expect(')', 'after the parameters');
		if (!this.at('{')) {
			const t = this.peek();
			this.fail(`Expected the body of ${name.text}, "{", but found ${describeToken(t)}.`, t.span);
		}
		const body = this.block();
		return {
			kind: 'FunDecl',
			id: -1,
			span: join(returnType.span, body.span),
			returnType,
			name: name.text,
			nameSpan: name.span,
			params,
			body
		};
	}

	private param(): ParamDecl {
		const type = this.type();
		const name = this.expectId('the name of the parameter');
		let end = name.span;
		let array = false;
		if (this.eat('[')) {
			end = this.expect(']', 'after "[" in an array parameter').span;
			array = true;
		}
		return {
			kind: 'ParamDecl',
			id: -1,
			span: join(type.span, end),
			type,
			name: name.text,
			nameSpan: name.span,
			array
		};
	}

	private varRest(type: TypeRef, first: Token): VarDeclList {
		const decls = [this.declarator(type, first)];
		while (this.eat(',')) decls.push(this.declarator(type, this.expectId('a name after ","')));
		const semi = this.expect(';', 'after the declaration');
		return { kind: 'VarDeclList', id: -1, span: join(type.span, semi.span), type, decls };
	}

	private declarator(type: TypeRef, name: Token): VarDecl {
		let size: number | null = null;
		let array = false;
		let end = name.span;
		if (this.eat('[')) {
			array = true;
			const t = this.peek();
			if (t.kind === 'int') {
				size = Number(t.value);
				this.next();
			} else if (!this.at(']'))
				this.fail(`Expected the size of the array but found ${describeToken(t)}.`, t.span);
			end = this.expect(']', 'after the size of the array').span;
		}
		let init: Expr | null = null;
		if (this.eat('=')) {
			init = this.expr();
			end = init.span;
		}
		return {
			kind: 'VarDecl',
			id: -1,
			span: join(name.span, end),
			type,
			name: name.text,
			nameSpan: name.span,
			size,
			array,
			init
		};
	}

	private block(): Block {
		const open = this.expect('{');
		this.enter(open);
		const stmts: Stmt[] = [];
		const depth = this.depth;
		while (!this.at('}') && this.peek().kind !== 'eof') {
			const at = this.pos;
			try {
				stmts.push(this.stmt());
			} catch (e) {
				if (!(e instanceof SyntaxFault)) throw e;
				this.depth = depth;
				this.sync(at);
			}
		}
		const close = this.expect('}', 'to close the block');
		this.leave();
		return { kind: 'Block', id: -1, span: join(open.span, close.span), stmts };
	}

	private stmt(): Stmt {
		const t = this.peek();
		if (t.kind === 'punct' && t.text === '{') return this.block();
		this.enter(t);
		try {
			return this.simpleStmt(t);
		} finally {
			this.leave();
		}
	}

	private simpleStmt(t: Token): Stmt {
		const base = { id: -1 };
		if (t.kind === 'keyword') {
			switch (t.text) {
				case 'if': {
					this.next();
					this.expect('(', 'after if');
					const cond = this.expr();
					this.expect(')', 'after the condition');
					const then = this.stmt();
					const otherwise = this.eat('else') ? this.stmt() : null;
					return {
						...base,
						kind: 'IfStmt',
						span: join(t.span, (otherwise ?? then).span),
						cond,
						then,
						else: otherwise
					};
				}
				case 'while': {
					this.next();
					this.expect('(', 'after while');
					const cond = this.expr();
					this.expect(')', 'after the condition');
					const body = this.stmt();
					return { ...base, kind: 'WhileStmt', span: join(t.span, body.span), cond, body };
				}
				case 'return': {
					this.next();
					const value = this.at(';') ? null : this.expr();
					const semi = this.expect(';', 'after return');
					return { ...base, kind: 'ReturnStmt', span: join(t.span, semi.span), value };
				}
				case 'break':
				case 'continue': {
					this.next();
					const semi = this.expect(';', `after ${t.text}`);
					return {
						...base,
						kind: t.text === 'break' ? 'BreakStmt' : 'ContinueStmt',
						span: join(t.span, semi.span)
					};
				}
				case 'goto': {
					this.next();
					const label = this.expectId('a label after goto');
					const semi = this.expect(';', 'after the label');
					return {
						...base,
						kind: 'GotoStmt',
						span: join(t.span, semi.span),
						label: label.text,
						labelSpan: label.span
					};
				}
				case 'class':
					return this.fail('A class is declared at the top level, not inside a block.', t.span);
				case 'else':
					return this.fail('This else has no if before it.', t.span);
			}
		}
		if (t.kind === 'ellipsis' && !this.isExpressionAfterEllipsis()) {
			this.next();
			const semi = this.eat(';');
			return { ...base, kind: 'SkipStmt', span: join(t.span, (semi ?? t).span) };
		}
		if (t.kind === 'punct' && t.text === ';') {
			this.next();
			return { ...base, kind: 'EmptyStmt', span: t.span };
		}
		if (t.kind === 'id' && this.at(':', 1)) {
			this.next();
			this.next();
			const stmt = this.stmt();
			return {
				...base,
				kind: 'LabeledStmt',
				span: join(t.span, stmt.span),
				label: t.text,
				labelSpan: t.span,
				stmt
			};
		}
		if (this.atDeclaration()) return this.declaration();
		const expr = this.expr();
		const semi = this.expect(';', 'after the expression');
		return { ...base, kind: 'ExprStmt', span: join(expr.span, semi.span), expr };
	}

	/** `...` followed by an operator is an expression (`... + 1;`), not a statement. */
	private isExpressionAfterEllipsis(): boolean {
		const after = this.peek(1);
		if (after.kind !== 'punct') return false;
		return !['}', ';', '{', ')', ']', ','].includes(after.text);
	}

	expr(): Expr {
		const left = this.binary(0);
		if (this.at('=')) {
			const op = this.next();
			this.enter(op);
			const value = this.expr();
			this.leave();
			return {
				kind: 'AssignExpr',
				id: -1,
				span: join(left.span, value.span),
				opSpan: op.span,
				target: left,
				value
			};
		}
		return left;
	}

	private binary(level: number): Expr {
		if (level === BINARY_LEVELS.length) return this.unary();
		const ops = BINARY_LEVELS[level];
		let left = this.binary(level + 1);
		let chain = 0;
		while (ops.some((op) => this.at(op))) {
			const op = this.next();
			chain++;
			this.enter(op);
			const right = this.binary(level + 1);
			left = {
				kind: 'BinaryExpr',
				id: -1,
				span: join(left.span, right.span),
				op: op.text as BinaryOp,
				opSpan: op.span,
				left,
				right
			};
		}
		this.depth -= chain;
		return left;
	}

	private unary(): Expr {
		if (this.at('-') || this.at('+') || this.at('!')) {
			const op = this.next();
			this.enter(op);
			const operand = this.unary();
			this.leave();
			return {
				kind: 'UnaryExpr',
				id: -1,
				span: join(op.span, operand.span),
				op: op.text as UnaryOp,
				opSpan: op.span,
				operand
			};
		}
		return this.postfix();
	}

	private postfix(): Expr {
		let e = this.primary();
		let chain = 0;
		for (;;) {
			if (this.at('[')) {
				const open = this.next();
				chain++;
				this.enter(open);
				const index = this.expr();
				const close = this.expect(']', 'after the index');
				e = { kind: 'IndexExpr', id: -1, span: join(e.span, close.span), array: e, index };
			} else if (this.at('.') || this.at('->')) {
				const op = this.next();
				chain++;
				this.enter(op);
				const field = this.expectId(`a member name after "${op.text}"`);
				e = {
					kind: 'MemberExpr',
					id: -1,
					span: join(e.span, field.span),
					object: e,
					field: field.text,
					fieldSpan: field.span,
					arrow: op.text === '->'
				};
			} else if (this.at('(')) {
				this.fail('Only a name can be called: write name (arguments).', this.peek().span);
			} else break;
		}
		this.depth -= chain;
		return e;
	}

	private primary(): Expr {
		const t = this.peek();
		const base = { id: -1, span: t.span };
		switch (t.kind) {
			case 'int':
				this.next();
				return { ...base, kind: 'IntLit', value: Number(t.value), text: t.text };
			case 'double':
				this.next();
				return { ...base, kind: 'DoubleLit', value: Number(t.value), text: t.text };
			case 'string':
				this.next();
				return { ...base, kind: 'StringLit', value: String(t.value), text: t.text };
			case 'char':
				this.next();
				return { ...base, kind: 'CharLit', value: String(t.value), text: t.text };
			case 'ellipsis':
				this.next();
				return { ...base, kind: 'SkipExpr' };
			case 'keyword':
				if (t.text === 'true' || t.text === 'false') {
					this.next();
					return { ...base, kind: 'BoolLit', value: t.text === 'true' };
				}
				break;
			case 'id': {
				this.next();
				if (!this.at('(')) return { ...base, kind: 'VarExpr', name: t.text };
				this.next();
				const args: Expr[] = [];
				if (!this.at(')')) {
					do args.push(this.expr());
					while (this.eat(','));
				}
				const close = this.expect(')', 'after the arguments');
				return {
					kind: 'CallExpr',
					id: -1,
					span: join(t.span, close.span),
					name: t.text,
					nameSpan: t.span,
					args
				};
			}
			case 'punct':
				if (t.text === '(') {
					this.next();
					this.enter(t);
					const e = this.expr();
					this.expect(')', 'to close "("');
					this.leave();
					return e;
				}
				break;
		}
		return this.fail(`Expected an expression but found ${describeToken(t)}.`, t.span);
	}
}

/** The children of a node, in source order. */
export function childrenOf(node: Node): Node[] {
	switch (node.kind) {
		case 'Program':
			return node.decls;
		case 'ClassDecl':
			return node.members;
		case 'FunDecl':
			return [...node.params, node.body];
		case 'VarDeclList':
			return node.decls;
		case 'VarDecl':
			return node.init ? [node.init] : [];
		case 'Block':
			return node.stmts;
		case 'IfStmt':
			return node.else ? [node.cond, node.then, node.else] : [node.cond, node.then];
		case 'WhileStmt':
			return [node.cond, node.body];
		case 'ReturnStmt':
			return node.value ? [node.value] : [];
		case 'LabeledStmt':
			return [node.stmt];
		case 'ExprStmt':
			return [node.expr];
		case 'CallExpr':
			return node.args;
		case 'BinaryExpr':
			return [node.left, node.right];
		case 'UnaryExpr':
			return [node.operand];
		case 'AssignExpr':
			return [node.target, node.value];
		case 'IndexExpr':
			return [node.array, node.index];
		case 'MemberExpr':
			return [node.object];
		default:
			return [];
	}
}

/** Gives every node of the tree its id, in source order (preorder). Returns the count. */
function numberNodes(root: Program): number {
	let next = 0;
	const visit = (node: Node) => {
		if (node.kind !== 'Program') (node as { id: number }).id = next++;
		for (const child of childrenOf(node)) visit(child);
	};
	visit(root);
	return next;
}

/** Parses a program. The tree is returned only when there are no errors. */
export function parseProgram(source: string): ParseResult {
	const scanned = scan(source);
	const diagnostics = [...scanned.diagnostics];
	const parser = new Parser(scanned.tokens, diagnostics);
	const { decls } = parser.program();
	const partial: Program = {
		kind: 'Program',
		decls,
		span: span(0, source.length),
		nodeCount: 0
	};
	partial.nodeCount = numberNodes(partial);
	const failed = diagnostics.some((d) => d.severity === 'error');
	return {
		program: failed ? null : partial,
		partial,
		diagnostics,
		comments: scanned.comments,
		tokens: scanned.tokens
	};
}
