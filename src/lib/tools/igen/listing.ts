/**
 * Helpers of the two listings (the calls of igen, the code): one tab stop per
 * list, arrow keys to move between rows, and scrolling a row into view inside
 * the list's own box.
 */

/** The row the key moves to from row `at` of `count`, or null for other keys. */
export function rowKey(key: string, at: number, count: number): number | null {
	if (count <= 0) return null;
	switch (key) {
		case 'ArrowDown':
			return Math.min(count - 1, at + 1);
		case 'ArrowUp':
			return Math.max(0, at - 1);
		case 'Home':
			return 0;
		case 'End':
			return count - 1;
		case 'PageDown':
			return Math.min(count - 1, at + 10);
		case 'PageUp':
			return Math.max(0, at - 10);
		default:
			return null;
	}
}

/** Scrolls `box` (not the page) so that `el` is inside it, with a little room. */
export function revealInBox(box: HTMLElement, el: Element | null): void {
	if (!el) return;
	const pad = 8;
	const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientTop;
	const bottom = top + el.getBoundingClientRect().height;
	if (top < pad) box.scrollTop += top - pad;
	else if (bottom > box.clientHeight - pad) box.scrollTop += bottom - box.clientHeight + pad;
}
