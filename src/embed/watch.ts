import { EMBED_CLASS } from './placeholder';
import { mountEmbeds, type MountOptions } from './mount';

export interface WatchOptions extends MountOptions {
	/** How long calls to `schedule` are let gather before the page is mounted, in milliseconds. */
	debounceMs?: number;
}

/**
 * Mounts a page again when the host says it has changed. What tells that the page has changed is the host's: an event
 * (VS Code's preview), a router, a mutation observer. This turns however many of those arrive into mountings that do not
 * pile up, and keeps what the drawing itself changes from asking for another.
 */
export interface Watcher {
	/** Asks for the page to be mounted. Calls that come within `debounceMs` of one another are one mounting. */
	schedule(): void;
	/** Watches `root` for new blocks and calls `schedule` when one appears. Only a placeholder arriving counts: what a drawing puts inside a block does not. */
	observe(): void;
	/** Resolves when the mounting that is waiting or running has finished. */
	settled(): Promise<void>;
	/** Drops the mounting that is waiting, stops watching, and ignores `schedule` from then on. */
	stop(): void;
}

const hasPlaceholder = (node: Node): boolean =>
	node.nodeType === 1 && ((node as Element).classList.contains(EMBED_CLASS) || (node as Element).querySelector(`.${EMBED_CLASS}`) !== null);

/** The window the page is in, which is not always the one this script runs in (a frame, a pop-out). */
function windowOf(root: ParentNode): Window & typeof globalThis {
	const node = root as Partial<Node>;
	// A document has no owner, and is its own; anything else is in the document that owns it. Not `instanceof`: a node of
	// another window is not an instance of this window's `Node`.
	const doc = node.ownerDocument ?? (root as Document);
	return doc.defaultView ?? window;
}

export function watchEmbeds(root: ParentNode = document, options: WatchOptions = {}): Watcher {
	const wait = options.debounceMs ?? 50;
	let timer: number | null = null;
	let running: Promise<unknown> = Promise.resolve();
	let observer: MutationObserver | null = null;
	let stopped = false;
	const win = windowOf(root);

	const run = () => {
		timer = null;
		if (stopped) return;
		running = running.then(() => (stopped ? undefined : mountEmbeds(root, options))).catch(err => { console.error('Rich Table: mounting the page failed.', err); });
	};

	return {
		schedule() {
			if (stopped) return;
			if (timer !== null) win.clearTimeout(timer);
			timer = win.setTimeout(run, wait);
		},
		observe() {
			if (stopped || observer) return;
			observer = new win.MutationObserver(records => {
				if (records.some(r => Array.from(r.addedNodes).some(hasPlaceholder))) this.schedule();
			});
			observer.observe(root, { childList: true, subtree: true });
		},
		async settled() {
			// A call that is still waiting its turn is let run: whoever waits wants the page as it will be.
			while (timer !== null) await new Promise<void>(r => win.setTimeout(r, wait + 5));
			await running;
		},
		stop() {
			stopped = true;
			if (timer !== null) win.clearTimeout(timer);
			timer = null;
			observer?.disconnect();
			observer = null;
		},
	};
}
