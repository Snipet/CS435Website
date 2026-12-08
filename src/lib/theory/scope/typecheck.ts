/**
 * Phase 2 of the simple semantic analyzer (Semantic Analysis and Symbol
 * Tables, slides 7 and 38–41): a second walk of every statement that uses the
 * declaration links of phase 1 to find the type of each expression, from the
 * leaves up, and the type errors:
 *
 * - operands of an operator: + - * / take numbers (an int and a double give
 *   a double, slide 39), % integers, comparisons numbers (== and != also two
 *   values of one type), && || ! bool; + also joins two Strings (in Java a
 *   String and any value);
 * - assignment: the left side is a variable, an element or a member (an
 *   l-value), and the value converts to its type; a double goes into an int
 *   in C and C++ but not in Java (slide 39);
 * - a call names a function, passes as many arguments as it has formals, and
 *   each actual converts to its formal, in order (slide 40);
 * - a condition is a bool (C and C++ also take a number);
 * - `return` matches the function's return type; a function that returns a
 *   value and can reach its end without `return` is an error in Java and a
 *   warning in C and C++;
 * - `break` and `continue` are inside a loop; `goto` names a label of its
 *   function; `.` takes a class and `->` a pointer to one, with a member of
 *   that name (slide 41); `[ ]` takes an array or a pointer and an integer
 *   index (a constant index past the end of an array is a warning).
 *
 * An expression whose type is `error` (already reported) or `?` (the
 * placeholder `...`) passes every check, so one mistake gives one message.
 */
import type { Diagnostic } from '../diagnostics';
import type { Span } from '../regex/ast';
import type { Expr, FunDecl, Program, Stmt, VarDecl } from './ast';
import { MAX_STEPS, type Resolution } from './resolve';
import {
	ANY,
	BOOL,
	CHAR,
	DOUBLE,
	ERROR,
	INT,
	STRING,
	convert,
	isIntegral,
	isNumeric,
	isOpen,
	printType,
	typeEquals,
	widen,
	type Type
} from './types';

export interface TypeStep {
	/** The node checked: an expression, or the statement or declaration a check belongs to. */
	node: number;
	/** The node class, e.g. `BinaryExpr`, `CallExpr`, `WhileStmt`. */
	nodeClass: string;
	/** What is marked in the program. */
	span: Span;
	/** The type of the expression (null for a statement check). */
	type: Type | null;
	/** The rule applied, e.g. `int + double → double`. */
	rule: string;
	diagnostics: Diagnostic[];
	/** The function being checked (null at the top level). */
	fn: string | null;
}

export interface TypeCheck {
	steps: TypeStep[];
	truncated: boolean;
	/** The type of every expression (by node id). */
	types: Map<number, Type>;
	diagnostics: Diagnostic[];
}

interface Context {
	fn: FunDecl | null;
	ret: Type | null;
	loops: number;
	labels: Set<string>;
}

const quote = (s: string) => (s.length <= 28 && !s.includes('\n') ? s : 'the expression');

function labelsOf(stmts: readonly Stmt[], into = new Set<string>()): Set<string> {
	for (const s of stmts) {
		switch (s.kind) {
			case 'LabeledStmt':
				into.add(s.label);
				labelsOf([s.stmt], into);
				break;
			case 'Block':
				labelsOf(s.stmts, into);
				break;
			case 'IfStmt':
				labelsOf(s.else ? [s.then, s.else] : [s.then], into);
				break;
			case 'WhileStmt':
				labelsOf([s.body], into);
				break;
		}
	}
	return into;
}

/** The statement can finish without returning (a conservative reading). */
function completes(s: Stmt): boolean {
	switch (s.kind) {
		case 'ReturnStmt':
			return false;
		case 'Block':
			return s.stmts.every(completes);
		case 'IfStmt':
			return s.else ? completes(s.then) || completes(s.else) : true;
		case 'WhileStmt':
			return !(s.cond.kind === 'BoolLit' && s.cond.value);
		case 'LabeledStmt':
			return completes(s.stmt);
		default:
			return true;
	}
}

/** The statements contain `...` (which may stand for a return). */
function hasSkip(stmts: readonly Stmt[]): boolean {
	return stmts.some((s) => {
		switch (s.kind) {
			case 'SkipStmt':
				return true;
			case 'Block':
				return hasSkip(s.stmts);
			case 'IfStmt':
				return hasSkip(s.else ? [s.then, s.else] : [s.then]);
			case 'WhileStmt':
				return hasSkip([s.body]);
			case 'LabeledStmt':
				return hasSkip([s.stmt]);
			default:
				return false;
		}
	});
}

class Checker {
	readonly steps: TypeStep[] = [];
	truncated = false;
	readonly types = new Map<number, Type>();
	readonly diagnostics: Diagnostic[] = [];
	private ctx: Context = { fn: null, ret: null, loops: 0, labels: new Set() };

	constructor(
		private readonly res: Resolution,
		private readonly source: string
	) {}

	private get rules() {
		return this.res.rules;
	}

	private text(node: { span: Span }): string {
		return quote(this.source.slice(node.span.start, node.span.end));
	}

	private step(
		node: { id: number; kind: string; span: Span },
		type: Type | null,
		rule: string,
		problems: (Diagnostic | null)[] = [],
		span: Span = node.span
	): void {
		const diagnostics = problems.filter((d): d is Diagnostic => d !== null);
		this.diagnostics.push(...diagnostics);
		if (type) this.types.set(node.id, type);
		if (this.steps.length >= MAX_STEPS) {
			this.truncated = true;
			return;
		}
		this.steps.push({
			node: node.id,
			nodeClass: node.kind,
			span,
			type,
			rule,
			diagnostics,
			fn: this.ctx.fn?.name ?? null
		});
	}

	private error(message: string, span: Span): Diagnostic {
		return { severity: 'error', message, span };
	}

	// ── declarations and statements ────────────────────────────────────

	program(program: Program): void {
		for (const d of program.decls) {
			if (d.kind === 'ClassDecl') {
				for (const m of d.members) {
					if (m.kind === 'FunDecl') this.function(m);
					else for (const v of m.decls) this.varDecl(v);
				}
			} else if (d.kind === 'FunDecl') this.function(d);
			else for (const v of d.decls) this.varDecl(v);
		}
	}

	private declType(id: number): Type {
		return this.res.declById.get(id)?.type ?? ERROR;
	}

	private varDecl(v: VarDecl): void {
		const t = this.declType(v.id);
		const isVoid = t.kind === 'prim' && t.name === 'void';
		if (isVoid)
			this.step(v, null, `${v.name} is declared void`, [
				this.error(`variable ${v.name} cannot have type void.`, v.nameSpan)
			]);
		if (!v.init) return;
		const it = this.expr(v.init);
		if (isVoid) return;
		const c = convert(it, t, this.rules);
		const what = `initializer of ${v.name}: ${printType(it)} to ${printType(t)}`;
		this.step(
			v,
			null,
			c.ok ? `${what}${this.how(c.how, it, t)}` : what,
			c.ok
				? []
				: [
						this.error(
							`${v.name} is ${printType(t)}: it cannot be initialized with ${printType(it)}.`,
							v.init.span
						)
					],
			v.span
		);
	}

	/** Why a conversion is allowed, for the rule text. */
	private how(how: string, from: Type, to: Type): string {
		switch (how) {
			case 'widen':
				return ` (${printType(from)} widens to ${printType(to)})`;
			case 'narrow':
				return ` (C and C++ allow a ${printType(from)} in a ${printType(to)}; Java does not)`;
			case 'bool':
				return ' (bool and numbers mix in C and C++)';
			case 'decay':
				return ' (an array is a pointer to its first element)';
			case 'string':
				return ' (a string literal is a char*)';
			default:
				return '';
		}
	}

	private function(f: FunDecl): void {
		const outer = this.ctx;
		const ft = this.declType(f.id);
		const ret = ft.kind === 'function' ? ft.ret : ERROR;
		this.ctx = { fn: f, ret, loops: 0, labels: labelsOf(f.body.stmts) };
		for (const p of f.params) {
			const t = this.declType(p.id);
			if (t.kind === 'prim' && t.name === 'void')
				this.step(p, null, `${p.name} is declared void`, [
					this.error(`parameter ${p.name} cannot have type void.`, p.nameSpan)
				]);
		}
		for (const s of f.body.stmts) this.stmt(s);
		const returnsValue = !(ret.kind === 'prim' && ret.name === 'void') && !isOpen(ret);
		if (returnsValue && completes(f.body) && !hasSkip(f.body.stmts)) {
			const message = `${f.name} returns ${printType(ret)} but can reach its end without a return statement.`;
			this.step(
				f,
				null,
				`end of ${f.name}: a function returning ${printType(ret)} must return a value`,
				[
					this.rules === 'java'
						? this.error(`missing return statement: ${message}`, f.nameSpan)
						: { severity: 'warning', message, span: f.nameSpan }
				],
				f.nameSpan
			);
		}
		this.ctx = outer;
	}

	private stmt(s: Stmt): void {
		switch (s.kind) {
			case 'Block':
				for (const x of s.stmts) this.stmt(x);
				break;
			case 'VarDeclList':
				for (const v of s.decls) this.varDecl(v);
				break;
			case 'FunDecl':
				this.function(s);
				break;
			case 'IfStmt':
				this.condition(s, 'if');
				this.stmt(s.then);
				if (s.else) this.stmt(s.else);
				break;
			case 'WhileStmt':
				this.condition(s, 'while');
				this.ctx.loops++;
				this.stmt(s.body);
				this.ctx.loops--;
				break;
			case 'ReturnStmt':
				this.returnStmt(s);
				break;
			case 'BreakStmt':
			case 'ContinueStmt': {
				const word = s.kind === 'BreakStmt' ? 'break' : 'continue';
				this.step(
					s,
					null,
					this.ctx.loops > 0 ? `${word} inside a loop` : `${word} must be inside a loop`,
					this.ctx.loops > 0 ? [] : [this.error(`${word} is not inside a loop.`, s.span)]
				);
				break;
			}
			case 'GotoStmt': {
				const ok = this.ctx.labels.has(s.label);
				const where = this.ctx.fn ? this.ctx.fn.name : 'the program';
				this.step(
					s,
					null,
					ok ? `goto ${s.label}: a label of ${where}` : `goto needs a label ${s.label} in ${where}`,
					ok
						? []
						: [
								this.error(
									`goto ${s.label}: there is no label ${s.label} in ${where}.`,
									s.labelSpan
								)
							]
				);
				break;
			}
			case 'LabeledStmt':
				this.stmt(s.stmt);
				break;
			case 'ExprStmt':
				this.expr(s.expr);
				break;
		}
	}

	private condition(s: { id: number; kind: string; span: Span; cond: Expr }, word: string): void {
		const t = this.expr(s.cond);
		if (s.cond.kind === 'SkipExpr') return;
		const isBool = t.kind === 'prim' && t.name === 'bool';
		const cOk = this.rules === 'c' && (isNumeric(t, 'c') || t.kind === 'pointer');
		if (isBool || isOpen(t))
			this.step(s, null, `condition of ${word}: ${printType(t)}`, [], s.cond.span);
		else if (cOk)
			this.step(
				s,
				null,
				`condition of ${word}: ${printType(t)} (C and C++ read a nonzero value as true)`,
				[],
				s.cond.span
			);
		else
			this.step(
				s,
				null,
				`the condition of ${word} must be bool`,
				[this.error(`The condition of ${word} must be bool, not ${printType(t)}.`, s.cond.span)],
				s.cond.span
			);
	}

	private returnStmt(s: Extract<Stmt, { kind: 'ReturnStmt' }>): void {
		const ret = this.ctx.ret;
		const fn = this.ctx.fn?.name ?? 'the program';
		if (!ret) {
			if (s.value) this.expr(s.value);
			this.step(s, null, 'return outside a function', [
				this.error('return is outside every function.', s.span)
			]);
			return;
		}
		const isVoid = ret.kind === 'prim' && ret.name === 'void';
		if (!s.value) {
			this.step(
				s,
				null,
				isVoid ? `return from ${fn}, which returns void` : `${fn} returns ${printType(ret)}`,
				isVoid || isOpen(ret)
					? []
					: [this.error(`${fn} returns ${printType(ret)}: this return needs a value.`, s.span)]
			);
			return;
		}
		const t = this.expr(s.value);
		if (isVoid) {
			this.step(s, null, `${fn} returns void`, [
				this.error(`${fn} returns void: this return cannot have a value.`, s.value.span)
			]);
			return;
		}
		const c = convert(t, ret, this.rules);
		const rule = `return ${printType(t)} from ${fn}, which returns ${printType(ret)}`;
		this.step(
			s,
			null,
			c.ok ? `${rule}${this.how(c.how, t, ret)}` : rule,
			c.ok
				? []
				: [
						this.error(
							`${fn} returns ${printType(ret)}: it cannot return ${printType(t)}.`,
							s.value.span
						)
					]
		);
	}

	// ── expressions ────────────────────────────────────────────────────

	expr(e: Expr): Type {
		switch (e.kind) {
			case 'IntLit':
				this.step(e, INT, 'an int literal');
				return INT;
			case 'DoubleLit':
				this.step(e, DOUBLE, 'a double literal');
				return DOUBLE;
			case 'StringLit':
				this.step(e, STRING, 'a string literal');
				return STRING;
			case 'CharLit':
				this.step(e, CHAR, 'a char literal');
				return CHAR;
			case 'BoolLit':
				this.step(e, BOOL, 'a bool literal');
				return BOOL;
			case 'SkipExpr':
				this.types.set(e.id, ANY);
				return ANY;
			case 'VarExpr':
				return this.varExpr(e);
			case 'CallExpr':
				return this.callExpr(e);
			case 'BinaryExpr':
				return this.binary(e);
			case 'UnaryExpr':
				return this.unary(e);
			case 'AssignExpr':
				return this.assign(e);
			case 'IndexExpr':
				return this.index(e);
			case 'MemberExpr':
				return this.member(e);
		}
	}

	/** A use of a name as a value; `target`: the left side of `=`, whose check reports a function there. */
	private varExpr(e: Extract<Expr, { kind: 'VarExpr' }>, target = false): Type {
		const use = this.res.useById.get(e.id);
		const decl =
			use?.decl !== null && use?.decl !== undefined ? this.res.declById.get(use.decl) : undefined;
		if (!decl) {
			const t = ERROR;
			this.step(
				e,
				t,
				use?.builtin
					? `${e.name} is a library function`
					: `${e.name} has no declaration (phase 1 reported it)`,
				use?.builtin && !target
					? [this.error(`${e.name} is a function: it is used here as a value.`, e.span)]
					: []
			);
			return t;
		}
		if (decl.kind === 'function' || decl.kind === 'method' || decl.kind === 'class') {
			const what = decl.kind === 'class' ? 'a class' : 'a function';
			this.step(
				e,
				ERROR,
				`${e.name} is bound to a ${decl.nodeClass}: ${what}, not a variable`,
				target ? [] : [this.error(`${e.name} is ${what}: it is used here as a value.`, e.span)]
			);
			return ERROR;
		}
		this.step(e, decl.type, `the type of its ${decl.nodeClass} (level ${decl.level})`);
		return decl.type;
	}

	private callExpr(e: Extract<Expr, { kind: 'CallExpr' }>): Type {
		const args = e.args.map((a) => this.expr(a));
		const use = this.res.useById.get(e.id);
		const decl =
			use?.decl !== null && use?.decl !== undefined ? this.res.declById.get(use.decl) : undefined;
		const ft = use?.builtin?.type ?? decl?.type;
		const argText = `(${args.map(printType).join(', ')})`;
		if (!ft) {
			this.step(e, ERROR, `${e.name} has no declaration (phase 1 reported it)`, [], e.span);
			return ERROR;
		}
		if (ft.kind !== 'function') {
			if (isOpen(ft)) {
				this.step(e, ERROR, `${e.name} has no known type`);
				return ERROR;
			}
			this.step(e, ERROR, `${e.name} is a ${decl?.kind ?? 'name'} of type ${printType(ft)}`, [
				this.error(
					`${e.name} is not a function: its type is ${printType(ft)}, and it cannot be called.`,
					e.nameSpan
				)
			]);
			return ERROR;
		}
		const problems: Diagnostic[] = [];
		const n = ft.params.length;
		const arityOk = ft.variadic ? args.length >= n : args.length === n;
		if (!arityOk) {
			const want = `${ft.variadic ? 'at least ' : ''}${n} argument${n === 1 ? '' : 's'}`;
			problems.push(
				this.error(`${e.name} takes ${want}, but the call passes ${args.length}.`, e.nameSpan)
			);
		}
		const params = decl?.nodeClass === 'FunDecl' ? this.paramNames(decl.id) : [];
		for (let i = 0; i < Math.min(n, args.length); i++) {
			const c = convert(args[i], ft.params[i], this.rules);
			if (!c.ok) {
				const formal = params[i] ? ` (parameter ${params[i]})` : '';
				problems.push(
					this.error(
						`Argument ${i + 1} of ${e.name}: ${printType(args[i])} cannot convert to ${printType(ft.params[i])}${formal}.`,
						e.args[i].span
					)
				);
			}
		}
		this.step(
			e,
			ft.ret,
			`${e.name}: ${printType(ft)} applied to ${argText} → ${printType(ft.ret)}`,
			problems
		);
		return ft.ret;
	}

	private paramNames(fnId: number): string[] {
		return this.res.declarations
			.filter((d) => d.nodeClass === 'ParamDecl' && d.scope === this.scopeOfFunction(fnId))
			.map((d) => d.name);
	}

	private scopeOfFunction(fnId: number): number {
		return this.res.scopes.find((s) => s.kind === 'function' && s.node === fnId)?.id ?? -1;
	}

	private binary(e: Extract<Expr, { kind: 'BinaryExpr' }>): Type {
		const l = this.expr(e.left);
		const r = this.expr(e.right);
		const op = e.op;
		const both = `${printType(l)} ${op} ${printType(r)}`;
		const bad = (why: string) => {
			this.step(e, ERROR, `${op} is not defined for ${printType(l)} and ${printType(r)}`, [
				this.error(`Operand type mismatch: ${both}: ${why}.`, e.opSpan)
			]);
			return ERROR;
		};
		const ok = (t: Type, note = '') => {
			this.step(e, t, `${both} → ${printType(t)}${note}`);
			return t;
		};
		if (isOpen(l) || isOpen(r)) {
			const t = ['+', '-', '*', '/', '%'].includes(op)
				? isOpen(l) && isOpen(r)
					? ANY
					: isOpen(l)
						? r
						: l
				: BOOL;
			return ok(t.kind === 'error' ? ANY : t);
		}
		const isString = (t: Type) => t.kind === 'prim' && t.name === 'String';
		switch (op) {
			case '+':
				if (isString(l) && isString(r)) return ok(STRING);
				if (this.rules === 'java' && (isString(l) || isString(r)))
					return ok(STRING, ' (Java joins a String and any value)');
			// falls through
			case '-':
			case '*':
			case '/':
				if (isNumeric(l, this.rules) && isNumeric(r, this.rules)) {
					const t = widen(l, r);
					const mixed = !typeEquals(l, r);
					return ok(t, mixed ? ' (the narrower operand is converted, slide 39)' : '');
				}
				return bad(`${op} takes two numbers`);
			case '%':
				if (isIntegral(l, this.rules) && isIntegral(r, this.rules)) return ok(INT);
				return bad('% takes two integers');
			case '<':
			case '<=':
			case '>':
			case '>=':
				if (isNumeric(l, this.rules) && isNumeric(r, this.rules)) return ok(BOOL);
				return bad(`${op} compares two numbers`);
			case '==':
			case '!=':
				if (
					(isNumeric(l, this.rules) && isNumeric(r, this.rules)) ||
					(typeEquals(l, r) && l.kind !== 'function' && !(l.kind === 'prim' && l.name === 'void'))
				)
					return ok(BOOL);
				return bad(`${op} compares two numbers or two values of one type`);
			case '&&':
			case '||': {
				const takes = (t: Type) =>
					(t.kind === 'prim' && t.name === 'bool') ||
					(this.rules === 'c' && (isNumeric(t, 'c') || t.kind === 'pointer'));
				if (takes(l) && takes(r)) return ok(BOOL);
				return bad(`${op} takes two bools`);
			}
		}
	}

	private unary(e: Extract<Expr, { kind: 'UnaryExpr' }>): Type {
		const t = this.expr(e.operand);
		if (isOpen(t)) {
			const out = e.op === '!' ? BOOL : t.kind === 'error' ? ANY : t;
			this.step(e, out, `${e.op}${printType(t)} → ${printType(out)}`);
			return out;
		}
		if (e.op === '!') {
			const ok =
				(t.kind === 'prim' && t.name === 'bool') || (this.rules === 'c' && isNumeric(t, 'c'));
			if (ok) {
				this.step(e, BOOL, `!${printType(t)} → bool`);
				return BOOL;
			}
		} else if (isNumeric(t, this.rules)) {
			const out = widen(t, INT);
			this.step(e, out, `${e.op}${printType(t)} → ${printType(out)}`);
			return out;
		}
		this.step(e, ERROR, `${e.op} is not defined for ${printType(t)}`, [
			this.error(
				`Operand type mismatch: ${e.op} ${e.op === '!' ? 'takes a bool' : 'takes a number'}, not ${printType(t)}.`,
				e.opSpan
			)
		]);
		return ERROR;
	}

	/** An l-value: a variable, a parameter, a field, an element or a member. */
	private lvalue(e: Expr): boolean {
		if (e.kind === 'IndexExpr' || e.kind === 'MemberExpr') return true;
		if (e.kind !== 'VarExpr') return false;
		const use = this.res.useById.get(e.id);
		if (!use || use.decl === null) return true; // undeclared: already reported
		const decl = this.res.declById.get(use.decl);
		return !decl || decl.kind === 'variable' || decl.kind === 'parameter' || decl.kind === 'field';
	}

	private assign(e: Extract<Expr, { kind: 'AssignExpr' }>): Type {
		const target = e.target.kind === 'VarExpr' ? this.varExpr(e.target, true) : this.expr(e.target);
		const value = this.expr(e.value);
		const both = `${printType(target)} = ${printType(value)}`;
		if (!this.lvalue(e.target)) {
			this.step(e, ERROR, `the left side of = must be a variable`, [
				this.error(`Invalid l-value: ${this.text(e.target)} cannot be assigned to.`, e.target.span)
			]);
			return ERROR;
		}
		if (target.kind === 'array') {
			this.step(e, ERROR, 'an array cannot be assigned', [
				this.error(
					`${this.text(e.target)} is an array (${printType(target)}): it cannot be assigned to.`,
					e.opSpan
				)
			]);
			return ERROR;
		}
		const c = convert(value, target, this.rules);
		if (!c.ok) {
			this.step(e, ERROR, `${both}: no conversion`, [
				this.error(
					`Type mismatch: a ${printType(value)} cannot be assigned to ${this.text(e.target)} (${printType(target)}).`,
					e.opSpan
				)
			]);
			return ERROR;
		}
		this.step(e, target, `${both} → ${printType(target)}${this.how(c.how, value, target)}`);
		return target;
	}

	private index(e: Extract<Expr, { kind: 'IndexExpr' }>): Type {
		const a = this.expr(e.array);
		const i = this.expr(e.index);
		const problems: (Diagnostic | null)[] = [];
		let t: Type = ERROR;
		if (a.kind === 'array') t = a.of;
		else if (a.kind === 'pointer') t = a.to;
		else if (isOpen(a)) t = ANY;
		else
			problems.push(
				this.error(
					`${this.text(e.array)} is not an array: its type is ${printType(a)}.`,
					e.array.span
				)
			);
		if (!isOpen(i) && !isIntegral(i, this.rules))
			problems.push(this.error(`An index is an int, not ${printType(i)}.`, e.index.span));
		if (
			a.kind === 'array' &&
			a.size !== null &&
			e.index.kind === 'IntLit' &&
			(e.index.value >= a.size || e.index.value < 0)
		)
			problems.push({
				severity: 'warning',
				message: `Index ${e.index.value} is out of bounds: ${this.text(e.array)} has ${a.size} element${a.size === 1 ? '' : 's'} (${printType(a)}).`,
				span: e.index.span
			});
		const out = problems.some((p) => p?.severity === 'error') ? ERROR : t;
		this.step(e, out, `${printType(a)}[${printType(i)}] → ${printType(out)}`, problems);
		return out;
	}

	private member(e: Extract<Expr, { kind: 'MemberExpr' }>): Type {
		const o = this.expr(e.object);
		const op = e.arrow ? '->' : '.';
		if (isOpen(o)) {
			this.step(e, ANY, `${printType(o)}${op}${e.field} → ?`);
			return ANY;
		}
		const cls =
			e.arrow && o.kind === 'pointer' && o.to.kind === 'class'
				? o.to.name
				: !e.arrow && o.kind === 'class'
					? o.name
					: null;
		if (!cls) {
			const want = e.arrow ? 'a pointer to a class' : 'a class';
			this.step(e, ERROR, `${op} takes ${want}`, [
				this.error(
					`Member access on a non-record: ${op} needs ${want}, but ${this.text(e.object)} has type ${printType(o)}.`,
					e.arrow ? e.fieldSpan : e.object.span
				)
			]);
			return ERROR;
		}
		const member = this.res.classes
			.get(cls)
			?.members.get(e.field)
			?.find((d) => d.kind === 'field');
		if (!member) {
			this.step(e, ERROR, `${cls} has no field ${e.field}`, [
				this.error(`Undefined field: ${cls} has no field ${e.field}.`, e.fieldSpan)
			]);
			return ERROR;
		}
		this.step(e, member.type, `field ${e.field} of ${cls}: ${printType(member.type)}`);
		return member.type;
	}
}

/** Phase 2 on a program and its phase-1 resolution. */
export function typecheck(program: Program, res: Resolution, source: string): TypeCheck {
	const c = new Checker(res, source);
	c.program(program);
	if (c.truncated)
		c.diagnostics.push({
			severity: 'info',
			message: `The trace of phase 2 stops after ${MAX_STEPS} steps; the rest of the program is checked without steps.`
		});
	return { steps: c.steps, truncated: c.truncated, types: c.types, diagnostics: c.diagnostics };
}
