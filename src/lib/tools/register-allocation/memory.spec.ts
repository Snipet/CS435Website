import { describe, expect, it } from 'vitest';
import { MEMORY_HIERARCHY, accessText, formatBytes, formatCount, formatRate } from './memory';

describe('the memory hierarchy of slide 3', () => {
	it('lists the four levels with their latency and capacity', () => {
		expect(MEMORY_HIERARCHY.map((l) => [l.name, l.latency, l.capacity])).toEqual([
			['Registers', '~1 cycle', '1 KB – 4 KB'],
			['Cache (L1 / L2 / L3)', '4 – 50 cycles', '32 KB – 256 MB'],
			['Main Memory (DDR5)', '150 – 300 cycles', '16 GB – 128+ GB'],
			['NVMe SSD Storage', '50k – 200k cycles', '512 GB – 8+ TB']
		]);
	});
});

describe('formats', () => {
	it('writes sizes, counts, rates and accesses', () => {
		expect(formatBytes(4096)).toBe('4 KB');
		expect(formatBytes(256)).toBe('256 B');
		expect(formatCount(26973)).toBe('26,973');
		expect(formatRate(1134 / 26973)).toBe('4.20%');
		expect(accessText({ array: 'b', index: 1, write: false, address: 4036, outer: 0 })).toBe(
			'read b[1]'
		);
		expect(accessText({ array: 'a', index: 2, write: true, address: 8, outer: 0 })).toBe(
			'write a[2]'
		);
	});
});
