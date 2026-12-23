import { useLayoutEffect, useRef } from "react";

// Azi's movement. One curve for everything: it leaves fast and settles without a bounce.
const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";
const HEIGHT_MS = 280;
const SLIDE_MS = 260;
const STAGGER_MS = 35;

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The section eases to a new height when its content changes, so what is below glides instead of jumping. The ref goes
 * on a wrapper with one child: the child has its real size at once, the wrapper catches up. A change half-way
 * starts from the height on screen. A new width (the window resized) is followed without animation.
 */
export function useSmoothHeight() {
	const ref = useRef(null);
	useLayoutEffect(() => {
		const outer = ref.current;
		const inner = outer.firstElementChild;
		let { width, height } = inner.getBoundingClientRect();
		let running = null;
		const observer = new ResizeObserver(() => {
			const next = inner.getBoundingClientRect();
			if (next.width === width && next.height === height) return;
			const from = running ? outer.getBoundingClientRect().height : height;
			const resized = next.width !== width;
			({ width, height } = next);
			running?.cancel();
			running = null;
			if (resized || still() || Math.abs(from - height) < 1) return;
			// The arrows hang over the sides, so only the bottom is cut while it moves.
			const animation = outer.animate(
				[{ height: `${from}px`, overflowY: "clip" }, { height: `${height}px`, overflowY: "clip" }],
				{ duration: HEIGHT_MS, easing: EASE },
			);
			running = animation;
			animation.onfinish = () => {
				if (running === animation) running = null;
			};
		});
		observer.observe(inner);
		return () => {
			observer.disconnect();
			running?.cancel();
		};
	}, []);
	return ref;
}

/**
 * The selected category's background, one piece that slides to the next category. The ref goes on it, inside the list;
 * `query` finds the selected one. With none selected it is out of sight, and the next one finds it already in place.
 */
export function useTabMarker(selected, query = "[aria-selected=true]") {
	const ref = useRef(null);
	useLayoutEffect(() => {
		const marker = ref.current;
		const list = marker.parentElement;
		const place = () => {
			const tab = list.querySelector(query);
			marker.style.opacity = tab ? "" : "0";
			marker.style.width = tab ? `${tab.offsetWidth}px` : "";
			if (!tab) return;
			marker.style.height = `${tab.offsetHeight}px`;
			marker.style.translate = `${tab.offsetLeft}px ${tab.offsetTop}px`;
		};
		// When the sizes change, straight to its place: only a new choice is a movement.
		const jump = () => {
			marker.style.transition = "none";
			place();
			marker.getBoundingClientRect(); // applies it now; a bare `offsetWidth` is dropped by the build
			marker.style.transition = "";
		};
		if (marker.style.width) place();
		else jump();
		let first = true;
		const observer = new ResizeObserver(() => {
			if (!first) jump();
			first = false;
		});
		observer.observe(list);
		return () => observer.disconnect();
	}, [selected, query]);
	return ref;
}

/**
 * The cards of a carousel. A new set slides in from the side it was asked from (`direction`: 1 right, -1 left, 0 no
 * movement). Within the same set, cards slide to their new places when one is handled, and the new one fades in.
 * Goes on the track; every card has a `data-key`. It moves with `translate`, as the carousel itself uses `transform`.
 */
export function useCardMotion(direction) {
	const ref = useRef(null);
	const before = useRef(null);
	useLayoutEffect(() => {
		const cards = [...ref.current.children];
		const origin = cards[0]?.offsetLeft ?? 0;
		const width = ref.current.offsetWidth;
		const places = new Map(cards.map((card) => [card.dataset.key, { left: card.offsetLeft - origin, node: card }]));
		const old = before.current;
		before.current = { width, places };
		if (still()) return;
		if (!old) {
			if (!direction) return;
			cards.slice(0, 4).forEach((card, i) =>
				card.animate([{ opacity: 0, translate: `${direction * 32}px 0` }, { opacity: 1, translate: "0 0" }], {
					duration: SLIDE_MS,
					delay: i * STAGGER_MS,
					easing: EASE,
					fill: "backwards",
				}),
			);
			return;
		}
		if (old.width !== width) return;
		for (const [key, { left, node }] of places) {
			const was = old.places.get(key);
			if (was?.node !== node) node.animate([{ opacity: 0, scale: 0.97 }, { opacity: 1, scale: 1 }], { duration: SLIDE_MS, easing: EASE });
			else if (was.left !== left) node.animate([{ translate: `${was.left - left}px 0` }, { translate: "0 0" }], { duration: HEIGHT_MS, easing: EASE });
		}
	});
	return ref;
}

/** A counter gives a small beat when its number changes. */
export function useBeat(value) {
	const ref = useRef(null);
	const before = useRef(value);
	useLayoutEffect(() => {
		if (before.current === value) return;
		before.current = value;
		if (!still()) ref.current?.animate([{ scale: 1 }, { scale: 1.18, offset: 0.35 }, { scale: 1 }], { duration: 240, easing: "ease-out" });
	}, [value]);
	return ref;
}
