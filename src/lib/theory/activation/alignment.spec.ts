import { describe, expect, it } from 'vitest';
import {
	MAX_DATA,
	MAX_DATUM,
	WORD_SIZES,
	alignUp,
	byteCells,
	layoutData,
	parseData
} from './alignment';

const layout = (text: string, word: number) => {
	const r = parseData(text);
	expect(r.diagnostics).toEqual([]);
	return layoutData(r.data, word);
};

const errors = (text: string) =>
	parseData(text).diagnostics.map((d) => [d.message, text.slice(d.span!.start, d.span!.end)]);

describe('alignment (slides 39–41)', () => {
	it('pads "Hello" with 3 characters, on 4-byte and on 8-byte words', () => {
		expect(WORD_SIZES).toEqual([4, 8]);
		for (const word of WORD_SIZES) {
			const l = layout('"Hello"', word);
			expect(l.items.map((p) => [p.offset, p.size, p.padding])).toEqual([[0, 5, 3]]);
			expect([l.total, l.dataBytes, l.paddingBytes]).toEqual([8, 5, 3]);
			expect(l.words).toBe(8 / word);
		}
	});

	it('starts every datum at a word boundary', () => {
		const text = '"Hello"\nx : 4\nc : 1\n"Hi\\0"';
		expect(layout(text, 4).items.map((p) => [p.offset, p.size, p.padding])).toEqual([
			[0, 5, 3],
			[8, 4, 0],
			[12, 1, 3],
			[16, 3, 1]
		]);
		expect(layout(text, 8).items.map((p) => [p.offset, p.size, p.padding])).toEqual([
			[0, 5, 3],
			[8, 4, 4],
			[16, 1, 7],
			[24, 3, 5]
		]);
		expect(layout(text, 8).total).toBe(32);
		expect(alignUp(9, 8)).toBe(16);
		expect(alignUp(16, 8)).toBe(16);
	});

	it('lists every byte with its character or as padding', () => {
		const cells = byteCells(layout('"Hello"\nn : 2', 4));
		expect(cells.map((c) => (c.kind === 'padding' ? '-' : c.text || '#')).join('')).toBe(
			'Hello---##--'
		);
		expect(cells.map((c) => c.offset)).toEqual([...Array(12).keys()]);
		expect(cells[5]).toEqual({ offset: 5, item: 0, kind: 'padding', text: '' });
		expect(byteCells(layout('"a b\\0"', 4)).map((c) => c.text)).toEqual(['a', '␣', 'b', '\\0']);
	});
});

describe('parseData', () => {
	it('reads strings with escapes and fields with sizes, skipping blank lines', () => {
		const r = parseData('  "tab\\there"\n\nx : 8\n"say \\"hi\\""');
		expect(r.diagnostics).toEqual([]);
		expect(r.data.map((d) => [d.kind, d.size, d.line])).toEqual([
			['string', 8, 1],
			['field', 8, 3],
			['string', 8, 4]
		]);
		expect(r.data[0]).toMatchObject({ text: '"tab\\there"', chars: [...'tab\there'] });
		expect(r.data[1]).toMatchObject({ name: 'x' });
	});

	it('reports what it cannot read', () => {
		expect(errors('"open')).toEqual([['This string has no closing ".', '"open']]);
		expect(errors('"a" b')).toEqual([['Nothing may follow the string on its line.', ' b']]);
		expect(errors('""')).toEqual([['An empty string takes no bytes.', '""']]);
		expect(errors('"\\q"')).toEqual([
			['Unknown escape \\q: the escapes are \\0 \\n \\t \\\\ \\".', '\\q']
		]);
		expect(errors('"é"')).toEqual([
			[
				'é is not ASCII: it takes more than one byte. Strings here hold ASCII characters, one byte each.',
				'é'
			]
		]);
		expect(errors('x = 4')).toEqual([
			[
				'Write a string in double quotes ("Hello") or a field and its size in bytes (x : 4).',
				'x = 4'
			]
		]);
		expect(errors('x : 0')).toEqual([[`A field takes from 1 to ${MAX_DATUM} bytes.`, 'x : 0']]);
		expect(errors(`"${'a'.repeat(MAX_DATUM + 1)}"`)[0][0]).toBe(
			`A string here holds at most ${MAX_DATUM} characters.`
		);
	});

	it('reads at most MAX_DATA data', () => {
		const r = parseData(Array.from({ length: MAX_DATA + 3 }, (_, i) => `x${i} : 1`).join('\n'));
		expect(r.data).toHaveLength(MAX_DATA);
		expect(r.diagnostics.map((d) => d.message)).toEqual([
			`At most ${MAX_DATA} data: the lines from here on are left out.`
		]);
	});
});
