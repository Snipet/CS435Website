/**
 * The midterm review list as a checklist: the shared checklist of a review
 * list (`$lib/components/review/checklist`, which says how lines get their
 * ids, what a view shows and when a line is complete), on this page's list.
 */
import * as shared from '$lib/components/review/checklist';
import type { Group as AnyGroup, Line as AnyLine } from '$lib/components/review/checklist';
import { sections, type TopicLink } from './topics';

export {
	DEFAULT_VIEW,
	ID_SEPARATOR,
	announcement,
	counts,
	linesUnder,
	matches,
	tally,
	tallyText,
	withCheck,
	type Shown,
	type Tally,
	type View
} from '$lib/components/review/checklist';

export type Line = AnyLine<TopicLink>;
export type Group = AnyGroup<TopicLink>;

export const groupsOf = shared.groupsOf<TopicLink>;

/** The groups of the review list. */
export const groups: readonly Group[] = groupsOf(sections);

/** Every line of the review list, top to bottom. */
export const lines: readonly Line[] = groups.flatMap((g) => g.lines);

/** The ids that name a line of the list, in the list's order. Others are left out. */
export const knownIds = (ids: Iterable<string>, list: readonly Line[] = lines) =>
	shared.knownIds(ids, list);

export const shownLines = (
	checked: ReadonlySet<string>,
	view: shared.View,
	list: readonly Group[] = groups
) => shared.shownLines(checked, view, list);

/** Ids of the complete lines: checked, with every line under them checked. */
export const completeLines = (checked: ReadonlySet<string>, list: readonly Group[] = groups) =>
	shared.completeLines(checked, list);

/** For lines that share their text: what tells them apart ("under Top-Down"), by line id. */
export const distinctions = (list: readonly Line[] = lines) => shared.distinctions(list);
