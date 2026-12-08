/**
 * Geometry of the lifetime chart (Run-time Environments, slides 11–13): one
 * row per activation in the order of the calls (the preorder of the
 * activation tree, each label indented by its depth), and a bar from the step
 * of its call to the step of its return. Lifetimes are properly nested: a
 * bar lies within its caller's. A vertical line marks the step shown.
 */
import type { Run } from '$lib/theory/activation/run';
import { activationLabel, currentAt } from '$lib/theory/activation/steps';

export const ROW_H = 22;
export const HEADER = 26;
export const INDENT = 12;
/** Width of a label character, in user units, at the chart's font size. */
export const CHAR_W = 7.2;
/** Width the steps take at most; a step's column is between MIN_STEP and MAX_STEP wide. */
export const PLOT_W = 720;
export const MIN_STEP = 4;
export const MAX_STEP = 28;
export const MAX_LABEL_W = 240;

export interface LifetimeRow {
	activation: number;
	label: string;
	depth: number;
	/** Where the label starts: indented by depth. */
	labelX: number;
	y: number;
	x1: number;
	x2: number;
	/** The run stopped before the activation returned. */
	open: boolean;
	/** Called by the step shown. */
	started: boolean;
	/** Live at the step shown: called and not yet returned. */
	live: boolean;
	/** The activation running at the step shown. */
	current: boolean;
}

export interface LifetimeLayout {
	width: number;
	height: number;
	labelW: number;
	stepW: number;
	rows: LifetimeRow[];
	/** Step numbers along the top. */
	ticks: { step: number; x: number }[];
	/** x of the line at the step shown. */
	marker: number;
}

/** A tick every 1, 2, 5, 10, 20, 50, … steps, at least `gap` units apart. */
export function tickEvery(stepW: number, gap = 26): number {
	for (let k = 1; ; k *= 10) for (const m of [1, 2, 5]) if (m * k * stepW >= gap) return m * k;
}

export function layoutLifetimes(run: Run, step: number): LifetimeLayout {
	const steps = run.events.length;
	const last = steps - 1;
	const stepW = Math.max(MIN_STEP, Math.min(MAX_STEP, PLOT_W / Math.max(1, steps)));
	const longest = run.activations.reduce((w, a) => Math.max(w, activationLabel(a).length), 0);
	const deepest = run.activations.reduce((d, a) => Math.max(d, a.depth), 0);
	// Deep runs indent less, so that every label fits.
	const room = MAX_LABEL_W - 16 - longest * CHAR_W;
	const indent = deepest ? Math.max(0, Math.min(INDENT, room / deepest)) : INDENT;
	const labelW = Math.min(MAX_LABEL_W, 16 + deepest * indent + longest * CHAR_W);
	const xOf = (s: number) => labelW + s * stepW + stepW / 2;
	const current = currentAt(run, step);
	const rows = run.activations.map((a, i): LifetimeRow => ({
		activation: a.id,
		label: activationLabel(a),
		depth: a.depth,
		labelX: 6 + a.depth * indent,
		y: HEADER + i * ROW_H,
		x1: xOf(a.start),
		x2: xOf(a.end ?? last),
		open: a.end === null,
		started: a.start <= step,
		live: a.start <= step && (a.end === null || a.end > step),
		current: a.id === current
	}));
	const every = tickEvery(stepW);
	const ticks: { step: number; x: number }[] = [];
	for (let s = 0; s < steps; s += every) ticks.push({ step: s, x: xOf(s) });
	return {
		width: labelW + steps * stepW + 8,
		height: HEADER + rows.length * ROW_H + 6,
		labelW,
		stepW,
		rows,
		ticks,
		marker: xOf(Math.min(Math.max(0, step), last))
	};
}
