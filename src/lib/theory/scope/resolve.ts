/**
 * Phase 1 of the simple semantic analyzer of Semantic Analysis and Symbol
 * Tables (slides 6–7): a walk of the tree that processes the declarations
 * (VarDecl, FunDecl, ParamDecl) into the symbol table, reporting names that
 * are multiply declared, and processes the statements, linking each use
 * (VarExpr, CallExpr) to its declaration and reporting undeclared names.
 * Both implementations (Method 1 and Method 2, `symtab.ts`) are run side by
 * side, and the trace holds both tables after every step.
 *
 * Scope rules (slides 12–14, 20, 29): static scoping; a name is declared
 * before it is used; one declaration of a name per scope; a function's
 * parameters and the variables of its body share one scope, one level below
 * the function's name; every other block is a scope of its own. Function
 * names are in the table of the scope around the function, globals at
 * level 0. Class members are visible in the whole class (Java and C++, slides
 * 18–19): entering a class scope enters all its members first.
 *
 * Under Java's rules (`rules: 'java'`): the top level is read as a class
 * body (its functions and variables are entered before the bodies), names of
 * different kinds may share a scope (slides 9–10), and a variable may not be
 * declared again in an inner scope of the same function (slide 12).
 *
 * `print` and `printf` are library functions: a use that no table holds
 * binds to them.
 */
import type { Diagnostic } from '../diagnostics';
import type { Span } from '../regex/ast';
import type { ClassDecl, Expr, FunDecl, ParamDecl, Program, Stmt, TypeRef, VarDecl } from './ast';
import { isTypeName, lineOf } from './syntax';
import {
	ListOfTables,
	TableOfLists,
	namespaceOf,
	type Entry,
	type NameKind,
	type Namespace,
	type Probe,
	type TableState
} from './symtab';
import { ERROR, INT, STRING, VOID, prim, type Rules, type Type } from './types';

/** Steps recorded in a trace; the analysis itself always runs to the end. */
export const MAX_STEPS = 4000;

export type DeclNodeClass = 'VarDecl' | 'ParamDecl' | 'FunDecl' | 'ClassDecl';
export type UseNodeClass = 'VarExpr' | 'CallExpr';

export interface Builtin {
	name: string;
	type: Type;
}

/** Library functions: `print (…)` (slide 16) and `printf (format, …)` (slide 4). */
export const BUILTINS: readonly Builtin[] = [
	{ name: 'print', type: { kind: 'function', params: [], ret: VOID, variadic: true } },
	{ name: 'printf', type: { kind: 'function', params: [STRING], ret: INT, variadic: true } }
];

export interface ScopeInfo {
	id: number;
	kind: 'global' | 'function' | 'class' | 'block';
	/** The function or class of a function or class scope. */
	name: string | null;
	/** The statement a block belongs to. */
	owner: 'while' | 'if' | 'else' | null;
	level: number;
	/** The node that opens the scope (null for the global scope). */
	node: number | null;
	span: Span | null;
	parent: number | null;
}

export interface Declaration {
	/** Id of the declaration node. */
	id: number;
	name: string;
	nameSpan: Span;
	/** The declaration node, whole. */
	span: Span;
	nodeClass: DeclNodeClass;
	kind: NameKind;
	type: Type;
	level: number;
	scope: number;
	/** In the symbol table; false for a name reported as multiply declared. */
	entered: boolean;
	/** The function it belongs to (null at the top level or in a class body). */
	fn: string | null;
	/** Entered with the other members of its class (or of the top level, under Java's rules) before the bodies. */
	ahead: boolean;
	/** Index of the step that processes it. */
	step: number;
}

export interface Use {
	/** Id of the use node. */
	id: number;
	name: string;
	/** The name's span. */
	span: Span;
	nodeClass: UseNodeClass;
	/** The declaration it binds to (a declaration id), or null. */
	decl: number | null;
	/** The library function it binds to, or null. */
	builtin: Builtin | null;
	level: number;
	fn: string | null;
	/** Index of the step that looks it up. */
	step: number;
}

/** A declaration of the name further on in an enclosing scope (a use before its declaration). */
export interface LaterDeclaration {
	node: number;
	nameSpan: Span;
	nodeClass: DeclNodeClass;
}

interface StepBase {
	/** Both tables after the step. */
	table: TableState;
	/** Errors this step finds. */
	diagnostics: Diagnostic[];
}

export interface EnterStep extends StepBase {
	kind: 'enter';
	scope: ScopeInfo;
}

export interface DeclareStep extends StepBase {
	kind: 'declare';
	decl: Declaration;
	/** added; multiple: the scope has the name already; hides: Java, a variable of an enclosing scope of the function. */
	outcome: 'added' | 'multiple' | 'hides';
	/** Method 1: what the last table holds for the name (before the step). */
	inLast: Entry | null;
	/** Method 2: the first item of the name's list (before the step). */
	first: Entry | null;
	/** Java: the tables looked at for a variable of the function's enclosing scopes. */
	probes: Probe[];
	/** The variable an inner declaration may not hide (Java). */
	hidden: Entry | null;
}

export interface UseStep extends StepBase {
	kind: 'use';
	use: Use;
	/** The entry found (Method 1 and Method 2 find the same one). */
	found: Entry | null;
	builtin: Builtin | null;
	/** Method 1: the tables looked at, last first. */
	probes: Probe[];
	/** A declaration of the name later in an enclosing scope, for an undeclared name. */
	later: LaterDeclaration | null;
}

export interface ExitStep extends StepBase {
	kind: 'exit';
	scope: ScopeInfo;
	/** Method 1: the entries of the table removed from the back. */
	removed: Entry[];
	/** Method 2: the lists scanned, the items removed, the names whose lists became empty. */
	scanned: number;
	removedItems: Entry[];
	emptied: string[];
}

export type ResolveStep = EnterStep | DeclareStep | UseStep | ExitStep;

export interface ClassInfo {
	name: string;
	decl: number;
	members: Map<string, Declaration[]>;
}

export interface Resolution {
	rules: Rules;
	steps: ResolveStep[];
	/** More steps were taken than MAX_STEPS; the trace stops there. */
	truncated: boolean;
	scopes: ScopeInfo[];
	declarations: Declaration[];
	declById: Map<number, Declaration>;
	uses: Use[];
	useById: Map<number, Use>;
	classes: Map<string, ClassInfo>;
	diagnostics: Diagnostic[];
}

interface OpenScope {
	info: ScopeInfo;
	/** The declarations written directly in the scope, for "used before its declaration". */
	written: {
		name: string;
		node: number;
		nameSpan: Span;
		nodeClass: DeclNodeClass;
		kind: NameKind;
	}[];
}

/** The type a TypeRef names (an unknown class name is an error, reported by the parser). */
export function typeOfRef(ref: TypeRef, classes: ReadonlySet<string>): Type {
	let t: Type = isTypeName(ref.name)
		? prim(ref.name)
		: classes.has(ref.name)
			? { kind: 'class', name: ref.name }
			: ERROR;
	for (let i = 0; i < ref.pointer && t.kind !== 'error'; i++) t = { kind: 'pointer', to: t };
	return t;
}

/** The declarations written directly in a list of statements (not in nested blocks). */
function writtenIn(stmts: readonly Stmt[], inClass: boolean): OpenScope['written'] {
	const out: OpenScope['written'] = [];
	for (const s of stmts) {
		if (s.kind === 'VarDeclList')
			for (const d of s.decls)
				out.push({
					name: d.name,
					node: d.id,
					nameSpan: d.nameSpan,
					nodeClass: 'VarDecl',
					kind: inClass ? 'field' : 'variable'
				});
		else if (s.kind === 'FunDecl')
			out.push({
				name: s.name,
				node: s.id,
				nameSpan: s.nameSpan,
				nodeClass: 'FunDecl',
				kind: inClass ? 'method' : 'function'
			});
	}
	return out;
}

class Resolver {
	readonly list = new ListOfTables();
	readonly hash = new TableOfLists();
	readonly steps: ResolveStep[] = [];
	truncated = false;
	private stepCount = 0;
	readonly scopes: ScopeInfo[] = [];
	readonly declarations: Declaration[] = [];
	readonly declById = new Map<number, Declaration>();
	readonly uses: Use[] = [];
	readonly useById = new Map<number, Use>();
	readonly classes = new Map<string, ClassInfo>();
	readonly diagnostics: Diagnostic[] = [];
	private open: OpenScope[] = [];
	/** The innermost function: its name and the level of its scope. */
	private fn: { name: string; level: number } | null = null;
	private classScope: ClassInfo | null = null;
	/** Declarations entered ahead of the walk (class members; the top level under Java's rules). */
	private ahead = new Set<number>();
	readonly classNames: Set<string>;

	constructor(
		readonly rules: Rules,
		program: Program,
		private readonly source: string | null
	) {
		this.classNames = new Set(
			program.decls.filter((d) => d.kind === 'ClassDecl').map((d) => d.name)
		);
	}

	get level(): number {
		return this.list.level;
	}

	private table(): TableState {
		return { level: this.level, list: this.list.snapshot(), hash: this.hash.snapshot() };
	}

	private record(step: ResolveStep): void {
		if (this.steps.length < MAX_STEPS) this.steps.push(step);
		else this.truncated = true;
		this.stepCount++;
	}

	/** Index the next step will have. */
	private get nextIndex(): number {
		return this.stepCount;
	}

	/** ", on line 3" when the source is known. */
	private onLine(span: Span): string {
		return this.source === null ? '' : `, on line ${lineOf(this.source, span.start)}`;
	}

	private report(d: Diagnostic, into: Diagnostic[]): void {
		this.diagnostics.push(d);
		into.push(d);
	}

	enterScope(
		kind: ScopeInfo['kind'],
		opts: {
			name?: string | null;
			owner?: ScopeInfo['owner'];
			node?: { id: number; span: Span } | null;
			written?: OpenScope['written'];
		} = {}
	): ScopeInfo {
		this.list.enter();
		this.hash.enter();
		const info: ScopeInfo = {
			id: this.scopes.length,
			kind,
			name: opts.name ?? null,
			owner: opts.owner ?? null,
			level: this.level,
			node: opts.node?.id ?? null,
			span: opts.node?.span ?? null,
			parent: this.open.length ? this.open[this.open.length - 1].info.id : null
		};
		this.scopes.push(info);
		this.open.push({ info, written: opts.written ?? [] });
		this.record({ kind: 'enter', scope: info, table: this.table(), diagnostics: [] });
		return info;
	}

	exitScope(): void {
		const scope = this.open.pop()!;
		const removed = this.list.exit();
		const m2 = this.hash.exit();
		this.record({
			kind: 'exit',
			scope: scope.info,
			removed,
			scanned: m2.scanned,
			removedItems: m2.removed,
			emptied: m2.emptied,
			table: this.table(),
			diagnostics: []
		});
	}

	declare(
		node: { id: number; name: string; nameSpan: Span; span: Span },
		nodeClass: DeclNodeClass,
		kind: NameKind,
		type: Type,
		ahead = false
	): Declaration {
		const ns = namespaceOf(kind, this.rules);
		const decl: Declaration = {
			id: node.id,
			name: node.name,
			nameSpan: node.nameSpan,
			span: node.span,
			nodeClass,
			kind,
			type,
			level: this.level,
			scope: this.open[this.open.length - 1].info.id,
			entered: false,
			fn: this.fn?.name ?? null,
			ahead,
			step: this.nextIndex
		};
		this.declarations.push(decl);
		this.declById.set(decl.id, decl);
		if (ahead) this.ahead.add(decl.id);

		const inLast = this.list.lookupLast(node.name, ns);
		const first = this.hash.first(node.name, ns);
		const diagnostics: Diagnostic[] = [];
		let outcome: DeclareStep['outcome'] = 'added';
		let probes: Probe[] = [];
		let hidden: Entry | null = null;
		if (inLast) {
			outcome = 'multiple';
			this.report(
				{
					severity: 'error',
					message: `multiply declared ${kind} ${node.name}: ${node.name} is already declared in this scope (level ${this.level}${this.onLine(this.declById.get(inLast.decl)?.nameSpan ?? node.nameSpan)}).`,
					span: node.nameSpan
				},
				diagnostics
			);
		} else if (
			this.rules === 'java' &&
			(kind === 'variable' || kind === 'parameter') &&
			this.fn &&
			this.level > this.fn.level
		) {
			const search = this.list.lookup(node.name, ns, this.fn.level);
			probes = search.probes.slice(1);
			const outer = search.found;
			if (outer && (outer.kind === 'variable' || outer.kind === 'parameter')) {
				outcome = 'hides';
				hidden = outer;
				this.report(
					{
						severity: 'error',
						message: `variable ${node.name} is already defined in ${this.fn.name} (Java: an inner scope cannot define a variable of an outer scope).`,
						span: node.nameSpan
					},
					diagnostics
				);
			}
		}
		if (outcome === 'added') {
			const entry: Entry = {
				name: node.name,
				type,
				level: this.level,
				decl: node.id,
				kind,
				namespace: ns
			};
			this.list.insert(entry);
			this.hash.insert(entry);
			decl.entered = true;
		}
		this.record({
			kind: 'declare',
			decl,
			outcome,
			inLast,
			first,
			probes,
			hidden,
			table: this.table(),
			diagnostics
		});
		return decl;
	}

	use(
		node: { id: number; name: string; span: Span },
		nameSpan: Span,
		nodeClass: UseNodeClass
	): void {
		const ns: Namespace =
			this.rules === 'c' ? 'name' : nodeClass === 'CallExpr' ? 'method' : 'variable';
		const { found, probes } = this.list.lookup(node.name, ns);
		const diagnostics: Diagnostic[] = [];
		const builtin = found ? null : (BUILTINS.find((b) => b.name === node.name) ?? null);
		let later: LaterDeclaration | null = null;
		if (!found && !builtin) {
			later = this.laterDeclaration(node.name, nameSpan.start, ns);
			const what = nodeClass === 'CallExpr' ? 'function' : 'variable';
			this.report(
				{
					severity: 'error',
					message: later
						? `undeclared ${what} ${node.name}: it is used before its declaration${this.onLine(later.nameSpan)}.`
						: `undeclared ${what} ${node.name}.`,
					span: nameSpan
				},
				diagnostics
			);
		}
		const use: Use = {
			id: node.id,
			name: node.name,
			span: nameSpan,
			nodeClass,
			decl: found?.decl ?? null,
			builtin,
			level: this.level,
			fn: this.fn?.name ?? null,
			step: this.nextIndex
		};
		this.uses.push(use);
		this.useById.set(use.id, use);
		this.record({
			kind: 'use',
			use,
			found,
			builtin,
			probes,
			later,
			table: this.table(),
			diagnostics
		});
	}

	private laterDeclaration(name: string, at: number, ns: Namespace): LaterDeclaration | null {
		for (let i = this.open.length - 1; i >= 0; i--) {
			const hit = this.open[i].written.find(
				(w) =>
					w.name === name &&
					w.nameSpan.start > at &&
					(ns === 'name' || namespaceOf(w.kind, this.rules) === ns)
			);
			if (hit) return { node: hit.node, nameSpan: hit.nameSpan, nodeClass: hit.nodeClass };
		}
		return null;
	}

	// ── types of declarations ───────────────────────────────────────────

	typeOf(ref: TypeRef): Type {
		return typeOfRef(ref, this.classNames);
	}

	varType(d: VarDecl): Type {
		const base = this.typeOf(d.type);
		return d.array && base.kind !== 'error' ? { kind: 'array', of: base, size: d.size } : base;
	}

	paramType(p: ParamDecl): Type {
		const base = this.typeOf(p.type);
		return p.array && base.kind !== 'error' ? { kind: 'array', of: base, size: null } : base;
	}

	funType(f: FunDecl): Type {
		return {
			kind: 'function',
			params: f.params.map((p) => this.paramType(p)),
			ret: this.typeOf(f.returnType),
			variadic: false
		};
	}

	// ── the walk ───────────────────────────────────────────────────────

	program(program: Program): void {
		this.enterScope('global', {
			written: [
				...program.decls
					.filter((d) => d.kind === 'ClassDecl')
					.map((d) => ({
						name: d.name,
						node: d.id,
						nameSpan: d.nameSpan,
						nodeClass: 'ClassDecl' as const,
						kind: 'class' as const
					})),
				...writtenIn(
					program.decls.filter((d): d is Exclude<typeof d, ClassDecl> => d.kind !== 'ClassDecl'),
					false
				)
			].sort((a, b) => a.nameSpan.start - b.nameSpan.start)
		});
		if (this.rules === 'java') {
			// The top level reads as a class body: every name is entered first.
			for (const d of program.decls) {
				if (d.kind === 'ClassDecl') this.declareClass(d, true);
				else if (d.kind === 'FunDecl')
					this.declare(d, 'FunDecl', 'function', this.funType(d), true);
				else for (const v of d.decls) this.declare(v, 'VarDecl', 'variable', this.varType(v), true);
			}
		}
		for (const d of program.decls) {
			if (d.kind === 'ClassDecl') this.classDecl(d);
			else if (d.kind === 'FunDecl') {
				if (!this.ahead.has(d.id)) this.declare(d, 'FunDecl', 'function', this.funType(d));
				this.function(d);
			} else this.varDecls(d.decls, 'variable');
		}
		this.exitScope();
	}

	private declareClass(c: ClassDecl, ahead: boolean): void {
		const decl = this.declare(c, 'ClassDecl', 'class', { kind: 'class', name: c.name }, ahead);
		if (!this.classes.has(c.name))
			this.classes.set(c.name, { name: c.name, decl: decl.id, members: new Map() });
	}

	private classDecl(c: ClassDecl): void {
		if (!this.ahead.has(c.id)) this.declareClass(c, false);
		const info = this.classes.get(c.name)!;
		const outer = this.classScope;
		const outerFn = this.fn;
		this.classScope = info.decl === c.id ? info : null;
		this.fn = null;
		this.enterScope('class', {
			name: c.name,
			node: c,
			written: writtenIn(c.members, true)
		});
		// Members are visible in the whole class: enter them all before the bodies.
		for (const m of c.members) {
			if (m.kind === 'FunDecl')
				this.member(this.declare(m, 'FunDecl', 'method', this.funType(m), true));
			else
				for (const v of m.decls)
					this.member(this.declare(v, 'VarDecl', 'field', this.varType(v), true));
		}
		for (const m of c.members) {
			if (m.kind === 'FunDecl') this.function(m);
			else for (const v of m.decls) if (v.init) this.expr(v.init);
		}
		this.exitScope();
		this.classScope = outer;
		this.fn = outerFn;
	}

	private member(d: Declaration): void {
		if (!this.classScope) return;
		const list = this.classScope.members.get(d.name);
		if (list) list.push(d);
		else this.classScope.members.set(d.name, [d]);
	}

	private varDecls(decls: readonly VarDecl[], kind: NameKind): void {
		for (const v of decls) {
			if (!this.ahead.has(v.id)) this.declare(v, 'VarDecl', kind, this.varType(v));
			if (v.init) this.expr(v.init);
		}
	}

	/** A function's scope: its parameters and the declarations of its body, one level down (slides 13, 20). */
	private function(f: FunDecl): void {
		const outerFn = this.fn;
		const outerClass = this.classScope;
		this.classScope = null;
		this.enterScope('function', {
			name: f.name,
			node: f,
			written: [
				...f.params.map((p) => ({
					name: p.name,
					node: p.id,
					nameSpan: p.nameSpan,
					nodeClass: 'ParamDecl' as const,
					kind: 'parameter' as const
				})),
				...writtenIn(f.body.stmts, false)
			]
		});
		this.fn = { name: f.name, level: this.level };
		for (const p of f.params) this.declare(p, 'ParamDecl', 'parameter', this.paramType(p));
		for (const s of f.body.stmts) this.stmt(s);
		this.exitScope();
		this.fn = outerFn;
		this.classScope = outerClass;
	}

	private block(
		stmts: readonly Stmt[],
		node: { id: number; span: Span },
		owner: ScopeInfo['owner']
	) {
		this.enterScope('block', { owner, node, written: writtenIn(stmts, false) });
		for (const s of stmts) this.stmt(s);
		this.exitScope();
	}

	private owned(s: Stmt, owner: ScopeInfo['owner']): void {
		if (s.kind === 'Block') this.block(s.stmts, s, owner);
		else this.stmt(s);
	}

	private stmt(s: Stmt): void {
		switch (s.kind) {
			case 'Block':
				this.block(s.stmts, s, null);
				break;
			case 'VarDeclList':
				this.varDecls(s.decls, 'variable');
				break;
			case 'FunDecl':
				this.declare(s, 'FunDecl', 'function', this.funType(s));
				this.function(s);
				break;
			case 'IfStmt':
				this.expr(s.cond);
				this.owned(s.then, 'if');
				if (s.else) this.owned(s.else, 'else');
				break;
			case 'WhileStmt':
				this.expr(s.cond);
				this.owned(s.body, 'while');
				break;
			case 'ReturnStmt':
				if (s.value) this.expr(s.value);
				break;
			case 'LabeledStmt':
				this.stmt(s.stmt);
				break;
			case 'ExprStmt':
				this.expr(s.expr);
				break;
		}
	}

	private expr(e: Expr): void {
		switch (e.kind) {
			case 'VarExpr':
				this.use(e, e.span, 'VarExpr');
				break;
			case 'CallExpr':
				this.use(e, e.nameSpan, 'CallExpr');
				for (const a of e.args) this.expr(a);
				break;
			case 'BinaryExpr':
				this.expr(e.left);
				this.expr(e.right);
				break;
			case 'UnaryExpr':
				this.expr(e.operand);
				break;
			case 'AssignExpr':
				this.expr(e.target);
				this.expr(e.value);
				break;
			case 'IndexExpr':
				this.expr(e.array);
				this.expr(e.index);
				break;
			case 'MemberExpr':
				this.expr(e.object);
				break;
		}
	}
}

/** Phase 1 on a program without syntax errors. */
export function resolve(
	program: Program,
	opts: { rules?: Rules; source?: string } = {}
): Resolution {
	const r = new Resolver(opts.rules ?? 'c', program, opts.source ?? null);
	r.program(program);
	if (r.truncated)
		r.diagnostics.push({
			severity: 'info',
			message: `The trace of phase 1 stops after ${MAX_STEPS} steps; the rest of the program is analyzed without steps.`
		});
	return {
		rules: r.rules,
		steps: r.steps,
		truncated: r.truncated,
		scopes: r.scopes,
		declarations: r.declarations,
		declById: r.declById,
		uses: r.uses,
		useById: r.useById,
		classes: r.classes,
		diagnostics: r.diagnostics
	};
}
