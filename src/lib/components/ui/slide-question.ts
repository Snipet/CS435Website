import type { Citation } from '$lib/lectures';

/** A question posed on a slide, with its answer (shown by SlidePresetNote). */
export interface SlideQuestion {
	prompt: string;
	answer: string;
	cite: Citation;
}
