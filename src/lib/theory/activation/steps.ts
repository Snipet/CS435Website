/**
 * The state of a run at a step: the activation tree so far (slides 14–20),
 * the stack of activation records with their fields (slides 25–29), and the
 * activations that are live.
 *
 * An AR has the fields of slide 25, top to bottom: result, the arguments,
 * control link, return address. The result reads `(result)` until the
 * activation returns, as on slide 26, and then holds its value (slide 29).
 * Main's AR has no fields: main has no argument or local variables and its
 * result is never used (slide 27). At a return step the AR just popped is
 * still shown under the top, with its result: the caller finds the value
 * there (slides 29–30).
 */
import type { CallSite } from './check';
import type { Activation, Run, RunEvent, Value } from './run';

export type FieldKind = 'result' | 'argument' | 'control link' | 'return address';

export interface ArField {
	kind: FieldKind;
	/** For an argument: the parameter's name. */
	param?: string;
	/** What the field holds as text: `(result)`, `3`, `(*)`; for a control link the caller's label. */
	text: string;
	/** The value of a result or an argument; null while a result is not known. */
	value: Value | null;
	/** For a control link: the activation of the caller, whose AR it points to. */
	target?: number;
	/** The field was written at this step (a result at a return). */
	fresh: boolean;
}

export interface ArView {
	activation: number;
	/** `Main`, `f`, as the slides label ARs. */
	name: string;
	/** `f(3)`, `g()`, `Main`. */
	label: string;
	fields: ArField[];
	/** The AR at the top of the stack: the activation running. */
	top: boolean;
	/** The AR popped at this step (a return), drawn under the top. */
	popped: boolean;
	/** The AR pushed at this step (a call). */
	pushed: boolean;
}

export interface TreeNode {
	activation: number;
	name: string;
	label: string;
	children: TreeNode[];
}

export const formatValue = (v: Value): string => String(v);

/** `f(3)`, `g()`, `fib(2, true)`; `Main` for main's activation. */
export function activationLabel(a: Activation): string {
	if (a.caller === null) return a.name;
	return `${a.name}(${a.args.map(formatValue).join(', ')})`;
}

/** The activations live at `step` (started, not yet returned), bottom of the stack first. */
export function liveAt(run: Run, step: number): number[] {
	const live: number[] = [];
	for (const a of run.activations) {
		if (a.start > step) break;
		if (a.end === null || a.end > step) live.push(a.id);
	}
	return live.sort((x, y) => run.activations[x].depth - run.activations[y].depth);
}

/** The activation that runs at `step`: the top of the stack; null once main has returned. */
export function currentAt(run: Run, step: number): number | null {
	const live = liveAt(run, step);
	return live.length ? live[live.length - 1] : null;
}

/** How many activations have started by `step`: ids below it. */
export function startedBy(run: Run, step: number): number {
	let n = 0;
	for (const a of run.activations) {
		if (a.start > step) break;
		n++;
	}
	return n;
}

/** The activation tree at `step`: every activation started by then. */
export function treeAt(run: Run, step: number): TreeNode {
	const started = startedBy(run, step);
	const build = (id: number): TreeNode => {
		const a = run.activations[id];
		return {
			activation: id,
			name: a.name,
			label: activationLabel(a),
			children: a.children.filter((c) => c < started).map(build)
		};
	};
	return build(0);
}

/** The path (child indices) of an activation in the tree. */
export function treePath(run: Run, id: number): number[] {
	const path: number[] = [];
	let a = run.activations[id];
	while (a.caller !== null) {
		const parent = run.activations[a.caller];
		path.unshift(parent.children.indexOf(a.id));
		a = parent;
	}
	return path;
}

function fieldsOf(run: Run, sites: readonly CallSite[], a: Activation, step: number): ArField[] {
	if (a.caller === null) return [];
	const returned = a.end !== null && a.end <= step;
	const fields: ArField[] = [
		{
			kind: 'result',
			text: returned ? formatValue(a.result!) : '(result)',
			value: returned ? a.result : null,
			fresh: returned && a.end === step
		}
	];
	a.args.forEach((v, i) =>
		fields.push({
			kind: 'argument',
			param: a.params[i],
			text: formatValue(v),
			value: v,
			fresh: false
		})
	);
	fields.push({
		kind: 'control link',
		text: activationLabel(run.activations[a.caller]),
		value: null,
		target: a.caller,
		fresh: false
	});
	fields.push({
		kind: 'return address',
		text: sites[a.site!]?.marker ?? '',
		value: null,
		fresh: false
	});
	return fields;
}

/**
 * The stack at `step`, bottom (Main) first, as slides 26 and 29 draw it; at a
 * return, the AR just popped comes last, marked `popped`.
 */
export function stackAt(run: Run, sites: readonly CallSite[], step: number): ArView[] {
	const event = run.events[step];
	const live = liveAt(run, step);
	const ids = event?.kind === 'return' ? [...live, event.activation] : live;
	const top = live[live.length - 1];
	return ids.map((id) => {
		const a = run.activations[id];
		return {
			activation: id,
			name: a.name,
			label: activationLabel(a),
			fields: fieldsOf(run, sites, a, step),
			top: id === top,
			popped: event?.kind === 'return' && event.activation === id,
			pushed: event?.kind === 'call' && event.activation === id
		};
	});
}

/** What happens at a step, in a sentence or two. */
export function describeStep(run: Run, sites: readonly CallSite[], step: number): string {
	const event: RunEvent | undefined = run.events[step];
	if (!event) return '';
	const act = (id: number) => activationLabel(run.activations[id]);
	switch (event.kind) {
		case 'start':
			return 'The program starts: the OS calls main, and Main’s AR is the only one on the stack.';
		case 'call': {
			const a = run.activations[event.activation];
			const marker = sites[event.site]?.marker ?? '';
			const args = a.args.length
				? `${a.args.length === 1 ? 'argument' : 'arguments'} ${a.args.map(formatValue).join(', ')}, `
				: '';
			return `${act(event.caller)} calls ${act(a.id)} at ${marker}. The AR of ${act(a.id)} is pushed: ${args}a control link to the AR of ${act(event.caller)}, return address ${marker}.`;
		}
		case 'return': {
			const v = formatValue(event.value);
			if (event.caller === null) return `Main returns ${v}, and the program ends.`;
			const marker = sites[event.site!]?.marker ?? '';
			return `${act(event.activation)} returns ${v}. Its AR is popped with the result ${v} in it, and ${act(event.caller)} resumes at ${marker}.`;
		}
		case 'stop': {
			const who = act(event.activation);
			const call = event.site === null ? null : sites[event.site];
			if (event.reason === 'calls')
				return `The run stops: ${who} would call ${call?.text ?? 'again'}, one call more than the limit.`;
			if (event.reason === 'depth')
				return `The run stops: ${who} would call ${call?.text ?? 'again'}, one AR more than the stack holds here.`;
			return 'The run stops: it nests too deeply for the browser to follow.';
		}
	}
}
