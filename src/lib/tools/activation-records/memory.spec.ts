import { describe, expect, it } from 'vitest';
import { formatCitation } from '$lib/lectures';
import { PART_NOTES, PICTURES, PIC, SECTIONS, layoutPicture, stackEntries } from './memory';
import { LAYOUT_IDS } from './state';

describe('the memory pictures', () => {
	it('are the four of the slides, low address first', () => {
		expect(PICTURES.map((p) => p.id)).toEqual(LAYOUT_IDS);
		expect(PICTURES.map((p) => [p.id, p.title, p.parts.join(' ')])).toEqual([
			[6, 'Memory Layout', 'code other'],
			[21, 'Revised Memory Layout', 'code stack free'],
			[33, 'Memory Layout with Static Data', 'code static stack free'],
			[38, 'Memory Layout with Heap', 'code static stack free heap']
		]);
	});

	it('say what every named part holds, with a slide', () => {
		const named = new Set(PICTURES.flatMap((p) => p.parts).filter((p) => p !== 'free'));
		expect(new Set(PART_NOTES.map((n) => n.id))).toEqual(named);
		for (const n of PART_NOTES) expect(formatCitation(n.cite)).toMatch(/^Run-time Environments/);
	});

	it('list the sections of slide 35', () => {
		expect(SECTIONS.map((s) => [s.name, s.part, s.writable])).toEqual([
			['.text', 'Code', false],
			['.rodata', 'Static Data', false],
			['.data', 'Static Data', true],
			['.bss', 'Static Data', true]
		]);
	});
});

describe('layoutPicture', () => {
	it('stacks the parts from low address to high with no gaps', () => {
		for (const id of LAYOUT_IDS) {
			const l = layoutPicture(id, ['Main', 'f']);
			let y: number = PIC.top;
			for (const b of l.boxes) {
				expect(b.y).toBe(y);
				y += b.h;
			}
			expect(l.height).toBe(y + PIC.top);
		}
	});

	it('draws the ARs in the stack, the top last', () => {
		const l = layoutPicture(38, ['Main', 'f', 'f']);
		const stack = l.boxes.find((b) => b.id === 'stack')!;
		expect(l.entries.map((e) => [e.label, e.top])).toEqual([
			['Main', false],
			['f', false],
			['f', true]
		]);
		for (const e of l.entries) {
			expect(e.y).toBeGreaterThan(stack.y);
			expect(e.y + PIC.entry).toBeLessThanOrEqual(stack.y + stack.h);
		}
		expect(layoutPicture(6, ['Main']).entries).toEqual([]);
	});

	it('grows the stack toward the heap and the heap toward the stack (slides 37–38)', () => {
		const heap = layoutPicture(38, ['Main']);
		const free = heap.boxes.find((b) => b.id === 'free')!;
		const [down, up] = heap.arrows;
		expect([down.part, up.part]).toEqual(['stack', 'heap']);
		expect(down.y2).toBeGreaterThan(down.y1);
		expect(up.y2).toBeLessThan(up.y1);
		for (const a of heap.arrows)
			for (const y of [a.y1, a.y2]) {
				expect(y).toBeGreaterThan(free.y);
				expect(y).toBeLessThan(free.y + free.h);
			}
		expect(layoutPicture(21, ['Main']).arrows.map((a) => a.part)).toEqual(['stack']);
		expect(layoutPicture(6, []).arrows).toEqual([]);
	});
});

describe('stackEntries', () => {
	it('leaves out the middle of a deep stack', () => {
		const labels = Array.from({ length: 12 }, (_, i) => `f(${i})`);
		const e = stackEntries(labels);
		expect(e.map((x) => x.label || `⋮ ${x.gap}`)).toEqual([
			'f(0)',
			'f(1)',
			'f(2)',
			'⋮ 6',
			'f(9)',
			'f(10)',
			'f(11)'
		]);
		expect(e.filter((x) => x.top).map((x) => x.label)).toEqual(['f(11)']);
		expect(stackEntries(labels.slice(0, PIC.maxEntries))).toHaveLength(PIC.maxEntries);
	});
});
