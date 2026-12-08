/**
 * The memory hierarchy as Register Allocation, slide 3 gives it, and number
 * formats for the cache view.
 */
import type { LoopAccess } from '$lib/theory/cache/loops';

export interface MemoryLevel {
	name: string;
	detail: string;
	latency: string;
	capacity: string;
}

/** Slide 3: latency on a 5 GHz CPU and typical capacity. */
export const MEMORY_HIERARCHY: readonly MemoryLevel[] = [
	{
		name: 'Registers',
		detail: 'On-core SRAM storage',
		latency: '~1 cycle',
		capacity: '1 KB – 4 KB'
	},
	{
		name: 'Cache (L1 / L2 / L3)',
		detail: 'Multi-level on-die SRAM',
		latency: '4 – 50 cycles',
		capacity: '32 KB – 256 MB'
	},
	{
		name: 'Main Memory (DDR5)',
		detail: 'High-bandwidth system DRAM',
		latency: '150 – 300 cycles',
		capacity: '16 GB – 128+ GB'
	},
	{
		name: 'NVMe SSD Storage',
		detail: 'Non-volatile PCIe flash',
		latency: '50k – 200k cycles',
		capacity: '512 GB – 8+ TB'
	}
];

/** 4096 → "4 KB", 256 → "256 B". */
export function formatBytes(n: number): string {
	if (n >= 1024 && n % 1024 === 0) return `${n / 1024} KB`;
	return `${n} B`;
}

/** 26973 → "26,973". */
export const formatCount = (n: number): string => n.toLocaleString('en-US');

/** 0.04204 → "4.20%". */
export const formatRate = (r: number): string => `${(r * 100).toFixed(2)}%`;

/** `read b[1]`, `write a[1]`. */
export const accessText = (a: LoopAccess): string =>
	`${a.write ? 'write' : 'read'} ${a.array}[${a.index}]`;
