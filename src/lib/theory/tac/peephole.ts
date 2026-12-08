/**
 * Peephole optimization of assembly code (Local Optimizations, slides 33–35).
 *
 * Rules i₁, …, iₙ → j₁, …, jₘ replace a short window of instructions with an
 * equivalent one, and are applied over and over until none applies:
 *
 * - `move $a $b, move $b $a → move $a $b`, when the second move is not the
 *   target of a jump (no label between them);
 * - `addiu $a $b k, lw $c ($a) → lw $c k($b)`, when $a is dead after the
 *   load (an offset m on the load gives k+m);
 * - `addiu $a $b 0 → move $a $b`;
 * - `move $a $a →` (deleted).
 *
 * $a is dead after an instruction when the code that follows, up to the end
 * of the block, writes $a before reading it. A jump, a branch, a call or the
 * end of the code ends the search with $a taken as live. Three-register
 * instructions (`addu $d $s $t`) and loads of constants and memory (`li`,
 * `lb`, `addi` …) write their first register and read the others; any other
 * instruction is taken to read every register it names.
 * Operands may be separated by spaces or commas; the result is written as the
 * slides write it, without commas.
 */
import type { Diagnostic } from '../diagnostics';

export type AsmLine =
	| { kind: 'move'; dst: string; src: string }
	| { kind: 'addiu'; dst: string; src: string; imm: number }
	| { kind: 'lw' | 'sw'; reg: string; offset: number; base: string; written: boolean }
	| { kind: 'label'; name: string }
	| { kind: 'other'; op: string; reads: string[]; writes: string[]; text: string };

export interface PeepholeRule {
	id: 'move-move' | 'addiu-lw' | 'addiu-0' | 'move-self';
	text: string;
	condition?: string;
}

export const PEEPHOLE_RULES: PeepholeRule[] = [
	{
		id: 'move-move',
		text: 'move $a $b, move $b $a → move $a $b',
		condition: 'move $b $a is not the target of a jump'
	},
	{ id: 'addiu-lw', text: 'addiu $a $b k, lw $c ($a) → lw $c k($b)', condition: '$a is dead' },
	{ id: 'addiu-0', text: 'addiu $a $b 0 → move $a $b' },
	{ id: 'move-self', text: 'move $a $a →' }
];

export interface PeepholeStep {
	rule: PeepholeRule['id'];
	/** Index of the window's first line in the code before the step. */
	at: number;
	before: string[];
	after: string[];
	code: string[];
}

const REG = /^\$[A-Za-z0-9_]+$/;
/** Three-register instructions that write their first register. */
const ALU = /^(add|addu|sub|subu|and|or|xor|nor|slt|sltu|mul|sll|srl|sra|sllv|srlv)$/;
/** Instructions that write their first register from a constant or an address. */
const LOADS = /^(li|la|lui|addi|andi|ori|slti|lb|lbu|lh|lhu)$/;
const JUMPS = /^(j|jal|jr|jalr|b|beq|bne|beqz|bnez|blt|bgt|ble|bge|bltz|bgtz|blez|bgez|syscall)$/;

export function parseAsm(text: string): { lines: AsmLine[]; diagnostics: Diagnostic[] } {
	const lines: AsmLine[] = [];
	const diagnostics: Diagnostic[] = [];
	let offset = 0;
	for (const raw of text.split('\n')) {
		const start = offset;
		offset += raw.length + 1;
		const line = raw.replace(/#.*$/, '').trim();
		if (!line) continue;
		const span = { start, end: start + raw.length, source: null };
		const label = /^([A-Za-z_.$][\w.$]*):\s*(.*)$/.exec(line);
		let body = line;
		if (label) {
			lines.push({ kind: 'label', name: label[1] });
			body = label[2].trim();
			if (!body) continue;
		}
		const [op, ...rest] = body.split(/[\s,]+/).filter(Boolean);
		const args = rest.join(' ');
		const regs = rest.filter((r) => REG.test(r));
		const err = (message: string) => diagnostics.push({ severity: 'error', message, span });
		if (op === 'move') {
			if (rest.length !== 2 || regs.length !== 2) err('move takes two registers: move $a $b.');
			else lines.push({ kind: 'move', dst: rest[0], src: rest[1] });
		} else if (op === 'addiu') {
			const imm = Number(rest[2]);
			if (rest.length !== 3 || !REG.test(rest[0]) || !REG.test(rest[1]) || !Number.isInteger(imm)) {
				err('addiu takes two registers and a number: addiu $a $b k.');
			} else lines.push({ kind: 'addiu', dst: rest[0], src: rest[1], imm });
		} else if (op === 'lw' || op === 'sw') {
			const m = /^(\$\w+)\s+(-?\d*)\s*\(\s*(\$\w+)\s*\)$/.exec(args);
			if (!m) err(`${op} takes a register and an address: ${op} $c k($b).`);
			else {
				lines.push({
					kind: op,
					reg: m[1],
					offset: m[2] ? Number(m[2]) : 0,
					base: m[3],
					written: m[2] !== ''
				});
			}
		} else {
			const named = [...args.matchAll(/\$\w+/g)].map((x) => x[0]);
			const writesFirst =
				(ALU.test(op) && regs.length === 3) || (LOADS.test(op) && REG.test(rest[0] ?? ''));
			lines.push({
				kind: 'other',
				op,
				reads: writesFirst ? named.slice(1) : named,
				writes: writesFirst ? [named[0]] : [],
				text: body
			});
		}
	}
	return { lines, diagnostics };
}

export function printAsm(l: AsmLine): string {
	switch (l.kind) {
		case 'move':
			return `move ${l.dst} ${l.src}`;
		case 'addiu':
			return `addiu ${l.dst} ${l.src} ${l.imm}`;
		case 'lw':
		case 'sw':
			return `${l.kind} ${l.reg} ${l.written || l.offset ? l.offset : ''}(${l.base})`;
		case 'label':
			return `${l.name}:`;
		case 'other':
			return l.text;
	}
}

/** Registers a line reads and writes (an unknown instruction reads all it names and writes none). */
function effects(l: AsmLine): { reads: string[]; writes: string[]; ends: boolean } {
	switch (l.kind) {
		case 'move':
			return { reads: [l.src], writes: [l.dst], ends: false };
		case 'addiu':
			return { reads: [l.src], writes: [l.dst], ends: false };
		case 'lw':
			return { reads: [l.base], writes: [l.reg], ends: false };
		case 'sw':
			return { reads: [l.reg, l.base], writes: [], ends: false };
		case 'label':
			return { reads: [], writes: [], ends: true };
		case 'other':
			return { reads: l.reads, writes: l.writes, ends: JUMPS.test(l.op) };
	}
}

/** Whether `reg` is dead after line `i`: written before it is read, before the block ends. */
export function deadAfter(lines: readonly AsmLine[], i: number, reg: string): boolean {
	for (let j = i + 1; j < lines.length; j++) {
		const e = effects(lines[j]);
		if (e.reads.includes(reg)) return false;
		if (e.writes.includes(reg)) return true;
		if (e.ends) return false;
	}
	return false;
}

function tryAt(
	lines: readonly AsmLine[],
	i: number
): { rule: PeepholeRule['id']; n: number; out: AsmLine[] } | null {
	const a = lines[i];
	const b = lines[i + 1];
	if (a.kind === 'move' && a.dst === a.src) return { rule: 'move-self', n: 1, out: [] };
	if (a.kind === 'addiu' && a.imm === 0) {
		return { rule: 'addiu-0', n: 1, out: [{ kind: 'move', dst: a.dst, src: a.src }] };
	}
	if (a.kind === 'move' && b?.kind === 'move' && b.dst === a.src && b.src === a.dst) {
		return { rule: 'move-move', n: 2, out: [a] };
	}
	if (a.kind === 'addiu' && b?.kind === 'lw' && b.base === a.dst && a.src !== a.dst) {
		if (b.reg === a.dst || deadAfter(lines, i + 1, a.dst)) {
			return {
				rule: 'addiu-lw',
				n: 2,
				out: [{ kind: 'lw', reg: b.reg, offset: a.imm + b.offset, base: a.src, written: true }]
			};
		}
	}
	return null;
}

/** Applies the rules, first match from the top each time, until none applies (at most `limit` steps). */
export function peephole(
	lines: readonly AsmLine[],
	limit = 200
): { steps: PeepholeStep[]; result: AsmLine[] } {
	let code = [...lines];
	const steps: PeepholeStep[] = [];
	for (let n = 0; n < limit; n++) {
		let applied = false;
		for (let i = 0; i < code.length && !applied; i++) {
			const m = tryAt(code, i);
			if (!m) continue;
			const before = code.slice(i, i + m.n).map(printAsm);
			code = [...code.slice(0, i), ...m.out, ...code.slice(i + m.n)];
			steps.push({
				rule: m.rule,
				at: i,
				before,
				after: m.out.map(printAsm),
				code: code.map(printAsm)
			});
			applied = true;
		}
		if (!applied) break;
	}
	return { steps, result: code };
}
