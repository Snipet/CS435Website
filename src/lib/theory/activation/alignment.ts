/**
 * Data alignment (Run-time Environments, slides 39–41). Data is word aligned
 * when it begins at a word boundary; to word align the next datum, padding
 * follows a datum up to the next boundary. The string "Hello" takes five
 * characters (without a terminating \0), and 3 padding characters follow it
 * (slide 41), on 4-byte and on 8-byte words alike.
 *
 * Input, one datum per line:
 * - a string in double quotes, one byte per character, ASCII only, with the
 *   escapes `\0` `\n` `\t` `\\` `\"` (`"Hello\0"` writes the terminating \0);
 * - a field and its size in bytes: `x : 4`.
 * Blank lines are skipped. Every datum starts at a word boundary.
 */
import type { Diagnostic } from '../diagnostics';
import { showChar } from '../chars';

export type Datum =
	| {
			kind: 'string';
			/** As written, with its quotes. */
			text: string;
			/** One character per byte. */
			chars: string[];
			size: number;
			line: number;
	  }
	| { kind: 'field'; name: string; text: string; size: number; line: number };

export interface DataResult {
	data: Datum[];
	diagnostics: Diagnostic[];
}

/** Word sizes offered: slide 41's count works on either. */
export const WORD_SIZES = [4, 8] as const;
export type WordSize = (typeof WORD_SIZES)[number];

/** At most this many data. */
export const MAX_DATA = 32;
/** At most this many bytes in one datum. */
export const MAX_DATUM = 64;

const ESCAPES: Record<string, string> = { '0': '\0', n: '\n', t: '\t', '\\': '\\', '"': '"' };

const span = (start: number, end: number) => ({ start, end, source: null });

/** Reads the data, one per line. */
export function parseData(text: string): DataResult {
	const data: Datum[] = [];
	const diagnostics: Diagnostic[] = [];
	let offset = 0;
	let full = false;
	const lines = text.split('\n');
	lines.forEach((raw, index) => {
		const start = offset;
		offset += raw.length + 1;
		const lead = raw.length - raw.trimStart().length;
		const line = raw.trim();
		if (!line) return;
		const from = start + lead;
		const to = from + line.length;
		const error = (message: string, s = span(from, to)) =>
			diagnostics.push({ severity: 'error', message, span: s });
		if (full) return;
		if (data.length >= MAX_DATA) {
			full = true;
			return void error(`At most ${MAX_DATA} data: the lines from here on are left out.`);
		}
		if (line.startsWith('"')) {
			const chars: string[] = [];
			let i = 1;
			let closed = false;
			let bad = false;
			while (i < line.length) {
				const c = line[i];
				if (c === '"') {
					closed = true;
					i++;
					break;
				}
				if (c === '\\') {
					const e = ESCAPES[line[i + 1]];
					if (e === undefined) {
						error(
							`Unknown escape \\${line[i + 1] ?? ''}: the escapes are \\0 \\n \\t \\\\ \\".`,
							span(from + i, from + i + 2)
						);
						bad = true;
						i += 2;
						continue;
					}
					chars.push(e);
					i += 2;
					continue;
				}
				const cp = line.codePointAt(i)!;
				if (cp > 0x7f) {
					const ch = String.fromCodePoint(cp);
					error(
						`${ch} is not ASCII: it takes more than one byte. Strings here hold ASCII characters, one byte each.`,
						span(from + i, from + i + ch.length)
					);
					bad = true;
					i += ch.length;
					continue;
				}
				chars.push(line[i]);
				i++;
			}
			if (!closed) return void error('This string has no closing ".');
			if (i < line.length)
				return void error('Nothing may follow the string on its line.', span(from + i, to));
			if (bad) return;
			if (chars.length === 0) return void error('An empty string takes no bytes.');
			if (chars.length > MAX_DATUM)
				return void error(`A string here holds at most ${MAX_DATUM} characters.`);
			data.push({ kind: 'string', text: line, chars, size: chars.length, line: index + 1 });
			return;
		}
		const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(\d+)$/.exec(line);
		if (!m)
			return void error(
				'Write a string in double quotes ("Hello") or a field and its size in bytes (x : 4).'
			);
		const size = Number(m[2]);
		if (size < 1 || size > MAX_DATUM)
			return void error(`A field takes from 1 to ${MAX_DATUM} bytes.`);
		data.push({ kind: 'field', name: m[1], text: line, size, line: index + 1 });
	});
	return { data, diagnostics };
}

export interface Placed {
	index: number;
	datum: Datum;
	/** First byte, a multiple of the word size. */
	offset: number;
	size: number;
	/** Bytes of padding after it, up to the next word boundary. */
	padding: number;
}

export interface DataLayout {
	word: number;
	items: Placed[];
	/** Bytes in all, padding included: a whole number of words. */
	total: number;
	dataBytes: number;
	paddingBytes: number;
	words: number;
}

/** Rounds `n` up to a multiple of `word`. */
export const alignUp = (n: number, word: number): number => Math.ceil(n / word) * word;

/** Places the data one after another, each at a word boundary. */
export function layoutData(data: readonly Datum[], word: number): DataLayout {
	let at = 0;
	const items = data.map((datum, index): Placed => {
		const offset = alignUp(at, word);
		const end = offset + datum.size;
		const padding = alignUp(end, word) - end;
		at = end + padding;
		return { index, datum, offset, size: datum.size, padding };
	});
	const dataBytes = items.reduce((n, p) => n + p.size, 0);
	return {
		word,
		items,
		total: at,
		dataBytes,
		paddingBytes: at - dataBytes,
		words: at / word
	};
}

export interface ByteCell {
	offset: number;
	/** The datum the byte belongs to or pads. */
	item: number;
	kind: 'data' | 'padding';
	/** A string's character as shown (`H`, `\0`, `␣`); '' for a field's byte or padding. */
	text: string;
}

/** Every byte of the layout, in address order. */
export function byteCells(layout: DataLayout): ByteCell[] {
	const cells: ByteCell[] = [];
	for (const p of layout.items) {
		for (let i = 0; i < p.size; i++)
			cells.push({
				offset: p.offset + i,
				item: p.index,
				kind: 'data',
				text: p.datum.kind === 'string' ? showChar(p.datum.chars[i], 'label') : ''
			});
		for (let i = 0; i < p.padding; i++)
			cells.push({ offset: p.offset + p.size + i, item: p.index, kind: 'padding', text: '' });
	}
	return cells;
}
