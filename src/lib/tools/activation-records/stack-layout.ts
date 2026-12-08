/**
 * Geometry of the stack of activation records, drawn as slides 26 and 29
 * draw it: Main at the top, each AR under its caller's (the stack grows down
 * the page, toward higher addresses), the AR's name at its left, one cell per
 * field, and the field names at the right as slide 25 lists them. A control
 * link is a dot in its cell with an arrow to the caller's AR; the arrow comes
 * into the caller's AR at its last row, so the arrows of successive ARs never
 * overlap. At a return, the AR just popped is drawn under the top, apart.
 */
import type { ArField, ArView } from '$lib/theory/activation/steps';

export const ROW = 28;
export const LABEL_W = 64;
export const CELL_X = LABEL_W;
export const CELL_W = 92;
/** x of the vertical part of the control-link arrows. */
export const LANE_X = CELL_X + CELL_W + 14;
/** x where the field names start. */
export const NAME_X = LANE_X + 14;
export const WIDTH = NAME_X + 100;
export const PAD = 8;
/** Space above the AR just popped. */
export const POP_GAP = 16;

export interface StackRow {
	y: number;
	field: ArField | null;
	/** Text in the cell ('' for a control link, drawn as a dot, and for Main's empty row). */
	text: string;
	/** Field name at the right: `result`, `argument`, `control link`, `return address`. */
	name: string;
}

export interface StackBox {
	ar: ArView;
	y: number;
	h: number;
	rows: StackRow[];
}

export interface StackLink {
	/** The AR whose control link it is. */
	activation: number;
	/** The caller's AR it points to. */
	target: number;
	/** SVG path from the dot to the arrow's tip. */
	d: string;
	dot: { x: number; y: number };
	tip: { x: number; y: number };
}

export interface StackLayout {
	width: number;
	height: number;
	boxes: StackBox[];
	links: StackLink[];
}

/** The name of a field as slide 25 lists them; arguments by parameter when there are several. */
export function fieldName(field: ArField, args: number): string {
	if (field.kind === 'argument') return args > 1 ? `argument ${field.param}` : 'argument';
	return field.kind;
}

export function layoutStack(ars: readonly ArView[]): StackLayout {
	const boxes: StackBox[] = [];
	let y = PAD;
	for (const ar of ars) {
		if (ar.popped) y += POP_GAP;
		const args = ar.fields.filter((f) => f.kind === 'argument').length;
		const rows: StackRow[] = ar.fields.length
			? ar.fields.map((field, i) => ({
					y: y + i * ROW,
					field,
					text: field.kind === 'control link' ? '' : field.text,
					name: fieldName(field, args)
				}))
			: [{ y, field: null, text: '', name: '' }];
		const box = { ar, y, h: rows.length * ROW, rows };
		boxes.push(box);
		y += box.h;
	}
	const byId = new Map(boxes.map((b) => [b.ar.activation, b]));
	const links: StackLink[] = [];
	for (const b of boxes) {
		for (const r of b.rows) {
			if (r.field?.kind !== 'control link' || r.field.target === undefined) continue;
			const caller = byId.get(r.field.target);
			if (!caller) continue;
			const dot = { x: CELL_X + CELL_W / 2, y: r.y + ROW / 2 };
			const tip = { x: CELL_X + CELL_W + 3, y: caller.y + caller.h - ROW / 2 };
			links.push({
				activation: b.ar.activation,
				target: r.field.target,
				dot,
				tip,
				d: `M ${dot.x} ${dot.y} H ${LANE_X} V ${tip.y} H ${tip.x}`
			});
		}
	}
	return { width: WIDTH, height: y + PAD, boxes, links };
}
