/**
 * The memory layouts of Run-time Environments as the slides draw them, low
 * address at the top and high address at the bottom (slide 7): Memory Layout
 * (slide 6), Revised Memory Layout (21), Memory Layout with Static Data (33)
 * and Memory Layout with Heap (38); what each part holds (slides 8, 32–37);
 * the ELF sections of slide 35. Plain data for the Memory layout view, and
 * the geometry of its picture.
 */
import type { Citation } from '$lib/lectures';
import type { LayoutId } from './state';

export type PartId = 'code' | 'other' | 'static' | 'stack' | 'free' | 'heap';

export interface Picture {
	id: LayoutId;
	/** The slide's title. */
	title: string;
	/** The parts from low address to high; 'free' is the unlabeled space the slides leave. */
	parts: PartId[];
}

export const PICTURES: readonly Picture[] = [
	{ id: 6, title: 'Memory Layout', parts: ['code', 'other'] },
	{ id: 21, title: 'Revised Memory Layout', parts: ['code', 'stack', 'free'] },
	{ id: 33, title: 'Memory Layout with Static Data', parts: ['code', 'static', 'stack', 'free'] },
	{ id: 38, title: 'Memory Layout with Heap', parts: ['code', 'static', 'stack', 'free', 'heap'] }
];

export const pictureOf = (id: LayoutId): Picture => PICTURES.find((p) => p.id === id)!;

/** Names as the slides write them. */
export const PART_NAMES: Record<PartId, string> = {
	code: 'Code',
	other: 'Other Space',
	static: 'Static Data',
	stack: 'Stack',
	free: '',
	heap: 'Heap'
};

export interface PartNote {
	id: Exclude<PartId, 'free'>;
	holds: string;
	cite: Citation;
}

/** What each part holds, as the slides say. */
export const PART_NOTES: readonly PartNote[] = [
	{
		id: 'code',
		holds: 'Object code. For most languages fixed size and read only (.text).',
		cite: { deck: '18', slide: 35 }
	},
	{
		id: 'other',
		holds:
			'Space for data. The compiler generates the code and orchestrates the use of the data area.',
		cite: { deck: '18', slide: 8 }
	},
	{
		id: 'static',
		holds:
			'Data (not code) with fixed addresses, e.g. global data: every reference to a global points to the same object, so a global cannot be stored in an AR. Fixed size, read-only (.rodata) or writable (.data or .bss).',
		cite: { deck: '18', slide: [32, 35] }
	},
	{
		id: 'stack',
		holds:
			'An AR for each currently active procedure; each AR is usually fixed size and contains the locals. Grows toward the heap.',
		cite: { deck: '18', slide: [36, 37] }
	},
	{
		id: 'heap',
		holds:
			'All other data: a value that outlives the procedure that creates it, such as the Bar made by method foo() { new Bar }, which must survive the deallocation of foo’s AR. Grows toward the stack.',
		cite: { deck: '18', slide: [34, 37] }
	}
];

export interface Section {
	name: '.text' | '.rodata' | '.data' | '.bss';
	part: 'Code' | 'Static Data';
	holds: string;
	writable: boolean;
}

/**
 * The sections of slide 35. The slide puts read-only static data in .rodata
 * and writable static data in .data or .bss; which of those two is the usual
 * ELF split: initialized data in .data, data that starts as zeros in .bss.
 */
export const SECTIONS: readonly Section[] = [
	{ name: '.text', part: 'Code', holds: 'The object code: machine instructions.', writable: false },
	{
		name: '.rodata',
		part: 'Static Data',
		holds: 'Read-only static data: constants such as string literals.',
		writable: false
	},
	{
		name: '.data',
		part: 'Static Data',
		holds: 'Writable static data with an initial value: initialized globals.',
		writable: true
	},
	{
		name: '.bss',
		part: 'Static Data',
		holds:
			'Writable static data without an initial value: zero-filled when the program is loaded, so it takes no room in the file.',
		writable: true
	}
];

/** Geometry of the picture, in user units. */
export const PIC = {
	width: 352,
	/** The memory column. */
	x: 74,
	w: 176,
	top: 14,
	/** Height of a stack entry (an AR, by its label). */
	entry: 20,
	/** Stack entries drawn before the middle ones are left out. */
	maxEntries: 8
} as const;

export interface PartBox {
	id: PartId;
	name: string;
	y: number;
	h: number;
}

export interface StackEntry {
	label: string;
	top: boolean;
	/** "⋮ 5 more", standing for the ARs left out. */
	gap: number;
	y: number;
}

export interface PictureLayout {
	width: number;
	height: number;
	boxes: PartBox[];
	/** The ARs drawn in the stack. */
	entries: StackEntry[];
	/** Arrows of growth: the stack's down from its end, the heap's up from its start. */
	arrows: { part: 'stack' | 'heap'; x: number; y1: number; y2: number }[];
}

const HEIGHTS: Record<PartId, number> = {
	code: 64,
	other: 200,
	static: 52,
	stack: 60,
	free: 96,
	heap: 60
};

/** The ARs on the stack, by label, Main first; the middle left out past `maxEntries`. */
export function stackEntries(labels: readonly string[]): Omit<StackEntry, 'y'>[] {
	const n = labels.length;
	const all = labels.map((label, i) => ({ label, top: i === n - 1, gap: 0 }));
	if (n <= PIC.maxEntries) return all;
	const keep = Math.floor((PIC.maxEntries - 1) / 2);
	return [
		...all.slice(0, keep),
		{ label: '', top: false, gap: n - 2 * keep },
		...all.slice(n - keep)
	];
}

/** Lays out a picture; `stack` lists the ARs on the stack, Main first. */
export function layoutPicture(id: LayoutId, stack: readonly string[]): PictureLayout {
	const pic = pictureOf(id);
	const entries = pic.parts.includes('stack') ? stackEntries(stack) : [];
	let y: number = PIC.top;
	const boxes: PartBox[] = [];
	const placed: StackEntry[] = [];
	for (const part of pic.parts) {
		let h = HEIGHTS[part];
		if (part === 'stack') {
			h = Math.max(h, 26 + entries.length * PIC.entry + 6);
			entries.forEach((e, i) => placed.push({ ...e, y: y + 26 + i * PIC.entry }));
		}
		boxes.push({ id: part, name: PART_NAMES[part], y, h });
		y += h;
	}
	const cx = PIC.x + PIC.w / 2;
	const arrows: PictureLayout['arrows'] = [];
	const free = boxes.find((b) => b.id === 'free');
	if (free && boxes.some((b) => b.id === 'stack'))
		arrows.push({
			part: 'stack',
			x: cx - (boxes.some((b) => b.id === 'heap') ? 28 : 0),
			y1: free.y + 8,
			y2: free.y + 40
		});
	if (free && boxes.some((b) => b.id === 'heap'))
		arrows.push({ part: 'heap', x: cx + 28, y1: free.y + free.h - 8, y2: free.y + free.h - 40 });
	return { width: PIC.width, height: y + PIC.top, boxes, entries: placed, arrows };
}
