/**
 * Syntax-directed translation of expressions into three-address code with
 * the inductive function igen(e, t) of Code Generation, slides 12–21: igen
 * evaluates e into the temporary t, igen_addr computes the address an l-value
 * denotes (slides 14, 17). The result is the code, every call with its e and
 * t, the temporaries and labels each rule asks for, and a trace with one line
 * per step of a rule (a new_temp(), a new_label(), a call, an emit), which a
 * page plays forward and back.
 *
 * Two modes:
 *
 * - `rules`: the rules as the slides write them. Temporaries are named t1,
 *   t2, … in new_temp() order, labels L1, L2, … in new_label() order. Where
 *   the slides are silent: an assignment to a variable stores with
 *   `x := t_val` (igen_addr is defined for array elements only, slide 17);
 *   `-e` is `t1 = new_temp(); igen(e, t1); emit(t := -t1)`; a block
 *   `{ e1; …; en }` evaluates e1 … en-1 each into a new temporary and en into
 *   t; `if e1 then e2` without else emits nothing between `L_false:` and
 *   `L_end:`; each expression of the program is translated with igen(e, t)
 *   for a new temporary t.
 * - `direct` (operands in place, the form of slide 13): the same rules, with
 *   these changes. (1) new_temp() gives a temporary its number when the first
 *   instruction that writes it is emitted, so temporaries are numbered in the
 *   order their instructions are emitted. (2) A copy `emit(t := a)` into a
 *   temporary not yet written emits nothing: a (a variable, a constant or
 *   another temporary) stands in place of t. This covers `t := c`, `t := x`,
 *   `t := t_val` and `t := 0`. (3) In an assignment to a variable x, t_val is
 *   x itself: igen(e2, x) writes x, `x := t_val` would be `x := x` and is
 *   left out, and t stands for x. (4) Not in place: a variable that an
 *   operand evaluated later in the same rule assigns (`x + (x := 1)`), which
 *   is copied (`t1 := x`); and the t of an if's branches, which both branches
 *   write. Labels are numbered as in the rules. An instruction `x := x` is
 *   never emitted.
 *
 * In both modes `S`, the size of an array element (slides 16–17), is an
 * option.
 */
import { constant, variable, type TacInstr, type TacOperand } from '../tac/types';
import {
	assignedVariables,
	type Expr,
	type IndexExpr,
	type SourceProgram,
	type VarExpr
} from './ast';

export type IgenMode = 'rules' | 'direct';
/** Code Generation, slide 19 (naive top-test) and slide 20 (loop inversion / bottom-test). */
export type LoopForm = 'top-test' | 'inverted';

export interface IgenOptions {
	mode: IgenMode;
	/** S, the size of an array element (slides 16–17). */
	size: number;
	loop: LoopForm;
}

export const DEFAULT_OPTIONS: IgenOptions = { mode: 'rules', size: 4, loop: 'top-test' };

/** The rule a call follows. */
export type RuleId =
	| 'program'
	| 'int'
	| 'var'
	| 'binary'
	| 'unary'
	| 'index'
	| 'addr'
	| 'assign'
	| 'assign-var'
	| 'if'
	| 'while'
	| 'while-inverted'
	| 'call'
	| 'block';

/** Where igen puts a value: a temporary, or (operands in place) the variable an assignment writes. */
export type IgenPlace = { kind: 'temp'; temp: number } | { kind: 'var'; name: string };

export interface IgenTemp {
	id: number;
	/** Its name in the rule that asked for it: t1, t_val, t (the program's). */
	meta: string;
	/** The call whose rule asked for it; null for the program. */
	owner: number | null;
	/** t1, t2, …; null when it stands in place for an operand. */
	name: string | null;
	/** Operands in place: what it stands for, when it is never written. */
	inPlace: TacOperand | null;
}

export interface IgenCall {
	id: number;
	fn: 'igen' | 'igen_addr';
	/** The AST node translated. */
	node: number;
	/** The t of igen(e, t). */
	target: IgenPlace;
	rule: RuleId;
	/** The caller; null for a call of the program. */
	parent: number | null;
	/** 0 for a call of the program. */
	depth: number;
	/** The rule's temporaries (and t_val when it is a variable), by their names in the rule. */
	temps: { meta: string; place: IgenPlace }[];
	/** The rule's labels: L_false = L1, … */
	labels: { meta: string; name: string }[];
	/** Instructions its own rule emits. */
	emits: number[];
	/** Instructions emitted while it runs, its sub-calls' included: [first, end). */
	first: number;
	end: number;
	/** Its lines of the trace, from the line that calls it: [line, lineEnd). */
	line: number;
	lineEnd: number;
}

interface LineBase {
	/** The call whose rule this line is a line of; null for the program's. */
	owner: number | null;
	/** Index of the line in the owner's rule (rules.ts). */
	ruleLine: number;
	/** Indentation: the depth of the call it makes, or one more than the owner's depth. */
	depth: number;
	/** Instructions emitted once this line is done. */
	emitted: number;
	/** Calls made once this line is done. */
	started: number;
}

/** What a line does: call, new_temp(), new_label() or emit. */
type LineContent =
	| { kind: 'call'; call: number }
	/** `t2 = new_temp()`; operands in place: right before the temporary's first instruction. */
	| { kind: 'temp'; temp: number }
	| { kind: 'label'; meta: string; name: string }
	/** `copy`: a variable copied because a later operand assigns it (operands in place). */
	| { kind: 'emit'; instr: number; copy: boolean };

/** One step of the translation: one line of a rule, with its values. */
export type IgenLine = LineBase & LineContent;

export interface IgenResult {
	options: IgenOptions;
	program: SourceProgram;
	instrs: TacInstr[];
	/** The call that emitted each instruction. */
	emitter: number[];
	calls: IgenCall[];
	temps: IgenTemp[];
	lines: IgenLine[];
	/** The call that translates each node, by node id; null for a variable an assignment writes. */
	callOf: (number | null)[];
	/** Temporaries with a name (every new_temp() in the rules). */
	tempCount: number;
	labelCount: number;
}

interface Slot extends IgenTemp {
	/** Written on two paths (an if's t): never in place. */
	fixed: boolean;
	/** Variables a later operand of the same rule assigns. */
	hazard: ReadonlySet<string>;
}

const NONE: ReadonlySet<string> = new Set();
const temp = (id: number): IgenPlace => ({ kind: 'temp', temp: id });

class Generator {
	readonly instrs: TacInstr[] = [];
	readonly emitter: number[] = [];
	readonly calls: IgenCall[] = [];
	readonly slots: Slot[] = [];
	readonly lines: IgenLine[] = [];
	readonly callOf: (number | null)[];
	readonly assigned: ReadonlySet<string>[];
	tempCount = 0;
	labelCount = 0;

	constructor(
		readonly program: SourceProgram,
		readonly options: IgenOptions
	) {
		this.callOf = program.nodes.map(() => null);
		this.assigned = assignedVariables(program);
	}

	get direct(): boolean {
		return this.options.mode === 'direct';
	}

	private depthOf(owner: number | null): number {
		return owner === null ? 0 : this.calls[owner].depth + 1;
	}

	private line(owner: number | null, ruleLine: number, rest: LineContent): void {
		this.lines.push({
			owner,
			ruleLine,
			depth: this.depthOf(owner),
			emitted: this.instrs.length,
			started: this.calls.length,
			...rest
		});
	}

	private nextTempName(): string {
		return `t${++this.tempCount}`;
	}

	/** `meta = new_temp()`. */
	newTemp(owner: number | null, meta: string, ruleLine: number, hazard = NONE): number {
		const id = this.slots.length;
		const slot: Slot = { id, meta, owner, name: null, inPlace: null, fixed: false, hazard };
		this.slots.push(slot);
		if (owner !== null) this.calls[owner].temps.push({ meta, place: temp(id) });
		if (!this.direct) {
			slot.name = this.nextTempName();
			this.line(owner, ruleLine, { kind: 'temp', temp: id });
		}
		return id;
	}

	/** `meta = new_label()`. */
	newLabel(owner: number, meta: string, ruleLine: number): string {
		const name = `L${++this.labelCount}`;
		this.calls[owner].labels.push({ meta, name });
		this.line(owner, ruleLine, { kind: 'label', meta, name });
		return name;
	}

	/** The operand that holds a place's value. */
	operand(place: IgenPlace): TacOperand {
		if (place.kind === 'var') return variable(place.name);
		const slot = this.slots[place.temp];
		if (slot.inPlace) return slot.inPlace;
		// Every rule writes its t before its caller reads it; a name is given just in case.
		slot.name ??= this.nextTempName();
		return variable(slot.name);
	}

	/** The name an instruction writes; a temporary gets its number here (operands in place). */
	private dst(owner: number, place: IgenPlace, ruleLine: number): string {
		if (place.kind === 'var') return place.name;
		const slot = this.slots[place.temp];
		slot.inPlace = null;
		if (slot.name === null) {
			slot.name = this.nextTempName();
			this.line(owner, ruleLine, { kind: 'temp', temp: slot.id });
		}
		return slot.name;
	}

	private emit(owner: number, ruleLine: number, instr: TacInstr, copy = false): void {
		const index = this.instrs.length;
		this.instrs.push(instr);
		this.emitter.push(owner);
		this.calls[owner].emits.push(index);
		this.line(owner, ruleLine, { kind: 'emit', instr: index, copy });
	}

	/** `emit(t := a)`; with operands in place, a stands for t when it can. */
	private copy(owner: number, ruleLine: number, place: IgenPlace, a: TacOperand): void {
		let hazard = false;
		if (this.direct && place.kind === 'temp') {
			const slot = this.slots[place.temp];
			if (!slot.fixed && slot.name === null) {
				hazard = a.kind === 'var' && slot.hazard.has(a.name);
				if (!hazard) {
					slot.inPlace = a;
					return;
				}
			}
		}
		const dst = this.dst(owner, place, ruleLine);
		if (a.kind === 'var' && a.name === dst) return;
		this.emit(owner, ruleLine, { kind: 'copy', dst, src: a }, hazard);
	}

	/** Calls igen(e, place) or igen_addr(e, place) from line `ruleLine` of the owner's rule. */
	call(
		fn: 'igen' | 'igen_addr',
		e: Expr,
		place: IgenPlace,
		owner: number | null,
		ruleLine: number
	): void {
		const id = this.calls.length;
		const c: IgenCall = {
			id,
			fn,
			node: e.id,
			target: place,
			rule: fn === 'igen_addr' ? 'addr' : ruleOf(e, this.options),
			parent: owner,
			depth: this.depthOf(owner),
			temps: [],
			labels: [],
			emits: [],
			first: this.instrs.length,
			end: this.instrs.length,
			line: this.lines.length,
			lineEnd: this.lines.length
		};
		this.calls.push(c);
		this.callOf[e.id] = id;
		this.line(owner, ruleLine, { kind: 'call', call: id });
		if (fn === 'igen_addr') this.addr(id, e as IndexExpr, place);
		else this.igen(id, e, place);
		c.end = this.instrs.length;
		c.lineEnd = this.lines.length;
	}

	private igen(c: number, e: Expr, t: IgenPlace): void {
		const S = this.options.size;
		switch (e.kind) {
			// Slide 12.
			case 'int':
				return this.copy(c, 0, t, constant(e.value));
			case 'var':
				return this.copy(c, 0, t, variable(e.name));
			case 'binary': {
				const t1 = this.newTemp(c, 't1', 0, this.assigned[e.right.id]);
				const t2 = this.newTemp(c, 't2', 1);
				this.call('igen', e.left, temp(t1), c, 2);
				this.call('igen', e.right, temp(t2), c, 3);
				const left = this.operand(temp(t1));
				const right = this.operand(temp(t2));
				const dst = this.dst(c, t, 4);
				return this.emit(c, 4, { kind: 'binary', dst, op: e.op, left, right });
			}
			case 'unary': {
				const t1 = this.newTemp(c, 't1', 0);
				this.call('igen', e.arg, temp(t1), c, 1);
				const arg = this.operand(temp(t1));
				const dst = this.dst(c, t, 2);
				return this.emit(c, 2, { kind: 'unary', dst, op: '-', arg });
			}
			// Slide 16.
			case 'index': {
				const t1 = this.newTemp(c, 't1', 0, this.assigned[e.index.id]);
				const t2 = this.newTemp(c, 't2', 0);
				const t3 = this.newTemp(c, 't3', 1);
				const t4 = this.newTemp(c, 't4', 1);
				this.call('igen', e.array, temp(t1), c, 2);
				this.call('igen', e.index, temp(t2), c, 3);
				const scaled = this.dst(c, temp(t3), 4);
				this.emit(c, 4, {
					kind: 'binary',
					dst: scaled,
					op: '*',
					left: this.operand(temp(t2)),
					right: constant(S)
				});
				const address = this.dst(c, temp(t4), 5);
				this.emit(c, 5, {
					kind: 'binary',
					dst: address,
					op: '+',
					left: this.operand(temp(t1)),
					right: variable(scaled)
				});
				const dst = this.dst(c, t, 6);
				return this.emit(c, 6, { kind: 'load', dst, addr: address });
			}
			// Slide 15; a variable target as chosen in the module comment.
			case 'assign':
				return e.target.kind === 'var'
					? this.assignVar(c, e.target, e.value, t)
					: this.assignElement(c, e.target, e.value, t);
			// Slide 18.
			case 'if': {
				const t1 = this.newTemp(c, 't1', 0);
				const lFalse = this.newLabel(c, 'L_false', 1);
				const lEnd = this.newLabel(c, 'L_end', 2);
				this.call('igen', e.cond, temp(t1), c, 3);
				const test = { left: this.operand(temp(t1)), relop: '==' as const, right: constant(0) };
				this.emit(c, 4, { kind: 'branch', test, target: lFalse });
				if (t.kind === 'temp') this.slots[t.temp].fixed = true;
				this.call('igen', e.then, t, c, 5);
				this.emit(c, 6, { kind: 'goto', target: lEnd });
				this.emit(c, 7, { kind: 'label', name: lFalse });
				if (e.else) this.call('igen', e.else, t, c, 8);
				return this.emit(c, e.else ? 9 : 8, { kind: 'label', name: lEnd });
			}
			case 'while':
				return this.options.loop === 'inverted'
					? this.whileInverted(c, e.cond, e.body, t)
					: this.whileTopTest(c, e.cond, e.body, t);
			// The program's rule, inside braces.
			case 'block': {
				const n = e.body.length;
				e.body.forEach((x, i) => {
					if (i === n - 1) return this.call('igen', x, t, c, 2 * i);
					const ti = this.newTemp(c, `t${i + 1}`, 2 * i);
					this.call('igen', x, temp(ti), c, 2 * i + 1);
				});
				return;
			}
			// Slide 21.
			case 'call': {
				const n = e.args.length;
				const ts = e.args.map((_, i) => {
					const later = new Set(e.args.slice(i + 1).flatMap((a) => [...this.assigned[a.id]]));
					return this.newTemp(c, `t${i + 1}`, 0, later);
				});
				e.args.forEach((a, i) => this.call('igen', a, temp(ts[i]), c, 1 + i));
				ts.forEach((ti, i) =>
					this.emit(c, n + 1 + i, { kind: 'param', arg: this.operand(temp(ti)) })
				);
				const last = n === 0 ? 0 : 2 * n + 1;
				const dst = this.dst(c, t, last);
				return this.emit(c, last, { kind: 'call', dst, callee: e.callee, args: n });
			}
		}
	}

	/** Slide 17. */
	private addr(c: number, e: IndexExpr, t: IgenPlace): void {
		const t1 = this.newTemp(c, 't1', 0, this.assigned[e.index.id]);
		const t2 = this.newTemp(c, 't2', 0);
		const t3 = this.newTemp(c, 't3', 1);
		this.call('igen', e.array, temp(t1), c, 2);
		this.call('igen', e.index, temp(t2), c, 3);
		const scaled = this.dst(c, temp(t3), 4);
		this.emit(c, 4, {
			kind: 'binary',
			dst: scaled,
			op: '*',
			left: this.operand(temp(t2)),
			right: constant(this.options.size)
		});
		const dst = this.dst(c, t, 5);
		this.emit(c, 5, {
			kind: 'binary',
			dst,
			op: '+',
			left: this.operand(temp(t1)),
			right: variable(scaled)
		});
	}

	/** Slide 15. */
	private assignElement(c: number, target: IndexExpr, value: Expr, t: IgenPlace): void {
		const tVal = this.newTemp(c, 't_val', 0, this.assigned[target.id]);
		const tAddr = this.newTemp(c, 't_addr', 1);
		this.call('igen', value, temp(tVal), c, 2);
		this.call('igen_addr', target, temp(tAddr), c, 3);
		const addr = this.operand(temp(tAddr));
		// igen_addr always writes its t: the address is a temporary.
		const name = addr.kind === 'var' ? addr.name : String(addr.value);
		this.emit(c, 4, { kind: 'store', addr: name, src: this.operand(temp(tVal)) });
		this.copy(c, 5, t, this.operand(temp(tVal)));
	}

	/** An assignment to a variable: `x := t_val` stores (operands in place: t_val is x). */
	private assignVar(c: number, target: VarExpr, value: Expr, t: IgenPlace): void {
		const x: IgenPlace = { kind: 'var', name: target.name };
		if (this.direct) {
			this.calls[c].temps.push({ meta: 't_val', place: x });
			this.call('igen', value, x, c, 1);
			return this.copy(c, 3, t, variable(target.name));
		}
		const tVal = this.newTemp(c, 't_val', 0);
		this.call('igen', value, temp(tVal), c, 1);
		this.copy(c, 2, x, this.operand(temp(tVal)));
		this.copy(c, 3, t, this.operand(temp(tVal)));
	}

	/** Slide 19. */
	private whileTopTest(c: number, cond: Expr, body: Expr, t: IgenPlace): void {
		const t1 = this.newTemp(c, 't1', 0);
		const t2 = this.newTemp(c, 't2', 1);
		const lTest = this.newLabel(c, 'L_test', 2);
		const lExit = this.newLabel(c, 'L_exit', 3);
		this.emit(c, 4, { kind: 'label', name: lTest });
		this.call('igen', cond, temp(t1), c, 5);
		const test = { left: this.operand(temp(t1)), relop: '==' as const, right: constant(0) };
		this.emit(c, 6, { kind: 'branch', test, target: lExit });
		this.call('igen', body, temp(t2), c, 7);
		this.emit(c, 8, { kind: 'goto', target: lTest });
		this.emit(c, 9, { kind: 'label', name: lExit });
		this.copy(c, 10, t, constant(0));
	}

	/** Slide 20. */
	private whileInverted(c: number, cond: Expr, body: Expr, t: IgenPlace): void {
		const t1 = this.newTemp(c, 't1', 0);
		const t2 = this.newTemp(c, 't2', 1);
		const lBody = this.newLabel(c, 'L_body', 2);
		const lTest = this.newLabel(c, 'L_test', 3);
		this.emit(c, 4, { kind: 'goto', target: lTest });
		this.emit(c, 5, { kind: 'label', name: lBody });
		this.call('igen', body, temp(t2), c, 6);
		this.emit(c, 7, { kind: 'label', name: lTest });
		this.call('igen', cond, temp(t1), c, 8);
		const test = { left: this.operand(temp(t1)), relop: '!=' as const, right: constant(0) };
		this.emit(c, 9, { kind: 'branch', test, target: lBody });
		this.copy(c, 10, t, constant(0));
	}

	run(): IgenResult {
		for (const e of this.program.exprs) {
			const t = this.newTemp(null, 't', 0);
			this.call('igen', e, temp(t), null, 1);
		}
		return {
			options: this.options,
			program: this.program,
			instrs: this.instrs,
			emitter: this.emitter,
			calls: this.calls,
			temps: this.slots.map(({ id, meta, owner, name, inPlace }) => ({
				id,
				meta,
				owner,
				name,
				inPlace
			})),
			lines: this.lines,
			callOf: this.callOf,
			tempCount: this.tempCount,
			labelCount: this.labelCount
		};
	}
}

/** The rule igen follows for an expression. */
export function ruleOf(e: Expr, options: Pick<IgenOptions, 'loop'>): RuleId {
	switch (e.kind) {
		case 'assign':
			return e.target.kind === 'var' ? 'assign-var' : 'assign';
		case 'while':
			return options.loop === 'inverted' ? 'while-inverted' : 'while';
		default:
			return e.kind;
	}
}

/** Translates a program (from parseSource) into three-address code. */
export function generate(program: SourceProgram, options: Partial<IgenOptions> = {}): IgenResult {
	const size = options.size;
	const opts: IgenOptions = {
		mode: options.mode ?? DEFAULT_OPTIONS.mode,
		size: size !== undefined && Number.isInteger(size) && size >= 1 ? size : DEFAULT_OPTIONS.size,
		loop: options.loop ?? DEFAULT_OPTIONS.loop
	};
	return new Generator(program, opts).run();
}

/** The value of t in igen(e, t) as the code writes it: a temporary, a variable, or (in place) an operand. */
export function placeText(result: IgenResult, place: IgenPlace): string {
	if (place.kind === 'var') return place.name;
	const t = result.temps[place.temp];
	if (t.name !== null) return t.name;
	if (t.inPlace) return t.inPlace.kind === 'var' ? t.inPlace.name : String(t.inPlace.value);
	return '?';
}

/** Whether a place stands in place for an operand (operands in place): nothing is written to it. */
export function isInPlace(result: IgenResult, place: IgenPlace): boolean {
	return place.kind === 'temp' && result.temps[place.temp].inPlace !== null;
}

/** Temporaries and instructions (labels not counted) of a translation. */
export function codeSize(result: IgenResult): { temps: number; instrs: number; labels: number } {
	const labels = result.instrs.filter((i) => i.kind === 'label').length;
	return { temps: result.tempCount, instrs: result.instrs.length - labels, labels };
}
