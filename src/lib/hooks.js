"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/** `?id=` of detail pages (static export cannot know ids at build time). */
export function useQueryId() {
	return useSearchParams().get("id");
}

/** Writes choices into the address without a navigation (useSearchParams follows the history API). One with no value, or with its value in `defaults`, is left out. */
export function writeQuery(changes, defaults = {}) {
	const params = new URLSearchParams(window.location.search);
	for (const [key, value] of Object.entries(changes)) {
		if (!value || value === defaults[key]) params.delete(key);
		else params.set(key, value);
	}
	const query = params.toString();
	window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
}

const noopSubscribe = () => () => {};

/** False during server render and hydration, true after — without an effect + setState. */
export function useHydrated() {
	return useSyncExternalStore(
		noopSubscribe,
		() => true,
		() => false,
	);
}

const preferenceListeners = new Set();

/**
 * A per-device UI choice (calendar view, board vs list) kept in localStorage.
 * The server and the first client render use `fallback`, so hydration matches.
 */
export function useLocalPreference(key, fallback, allowed) {
	const value = useSyncExternalStore(
		(listener) => {
			preferenceListeners.add(listener);
			window.addEventListener("storage", listener);
			return () => {
				preferenceListeners.delete(listener);
				window.removeEventListener("storage", listener);
			};
		},
		() => {
			try {
				const stored = localStorage.getItem(key);
				return stored != null && (!allowed || allowed.includes(stored)) ? stored : fallback;
			} catch {
				return fallback;
			}
		},
		() => fallback,
	);
	const set = useCallback(
		(next) => {
			try {
				localStorage.setItem(key, next);
			} catch {
				// Private mode: the choice lasts for this page only.
			}
			preferenceListeners.forEach((listener) => listener());
		},
		[key],
	);
	return [value, set];
}

/**
 * Local editable copy of an entity with a debounced commit. External changes
 * (another tab) replace the copy only when there are no local edits pending.
 */
export function useDraft(source, commit, delay = 400) {
	const [draft, setDraft] = useState(source);
	const [base, setBase] = useState(source);
	const [dirty, setDirty] = useState(false);
	const latest = useRef({ draft: source, commit, timer: null, pending: false });

	if (source !== base) {
		setBase(source);
		if (!dirty) setDraft(source);
	}

	useEffect(() => {
		latest.current.commit = commit;
		if (!latest.current.pending) latest.current.draft = draft;
	});

	const flush = useCallback(() => {
		const state = latest.current;
		if (!state.pending) return;
		clearTimeout(state.timer);
		state.pending = false;
		setDirty(false);
		state.commit(state.draft);
	}, []);

	const update = useCallback(
		(patchOrFn) => {
			const state = latest.current;
			const next = typeof patchOrFn === "function" ? patchOrFn(state.draft) : { ...state.draft, ...patchOrFn };
			state.draft = next;
			state.pending = true;
			clearTimeout(state.timer);
			state.timer = setTimeout(flush, delay);
			setDraft(next);
			setDirty(true);
		},
		[delay, flush],
	);

	useEffect(() => flush, [flush]);

	return [draft, update, flush];
}

/** Prints the current page with the browser's dialog (the document title names the PDF). */
export async function printPage(name) {
	const previous = document.title;
	if (name) document.title = name;
	try {
		window.print();
	} finally {
		document.title = previous;
	}
}

/** Native share sheet when available; clipboard otherwise. Returns "shared" | "copied" | "failed". */
/**
 * Copies text: the clipboard API, or (it can be refused: no permission, an older web view) the
 * old way through a hidden field. True when it worked.
 */
export async function copyText(text) {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		const field = document.createElement("textarea");
		field.value = text;
		field.setAttribute("readonly", "");
		field.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
		document.body.appendChild(field);
		field.select();
		let done = false;
		try {
			done = document.execCommand("copy");
		} catch {
			done = false;
		}
		field.remove();
		return done;
	}
}

export async function shareText({ title, text }) {
	try {
		if (navigator.share) {
			await navigator.share({ title, text });
			return "shared";
		}
		await navigator.clipboard.writeText(text);
		return "copied";
	} catch (error) {
		if (error?.name === "AbortError") return "cancelled";
		try {
			await navigator.clipboard.writeText(text);
			return "copied";
		} catch {
			return "failed";
		}
	}
}

/** True while a CSS media query matches. False on the server and on the first client render, so hydration matches. */
export function useMediaQuery(query) {
	return useSyncExternalStore(
		(listener) => {
			const media = window.matchMedia(query);
			media.addEventListener("change", listener);
			return () => media.removeEventListener("change", listener);
		},
		() => window.matchMedia(query).matches,
		() => false,
	);
}

/** Local minutes since midnight, refreshed every minute; null until mounted. */
export function useNowMinute() {
	const [now, setNow] = useState(null);
	useEffect(() => {
		const tick = () => {
			const d = new Date();
			setNow(d.getHours() * 60 + d.getMinutes());
		};
		tick();
		const timer = setInterval(tick, 60_000);
		return () => clearInterval(timer);
	}, []);
	return now;
}
