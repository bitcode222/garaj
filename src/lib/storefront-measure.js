import { useCallback, useState } from "react";
import { todayISO } from "@/domain/dates";

// The public page measured where it is served (docs/STOREFRONT.md, "How the page does, on Azi"): opened in a hidden frame the
// size of Google's test phone, then of its test computer, and read with the browser's own timings. Nothing leaves the device,
// and embed=1 keeps it out of the visits. The rules over the numbers are in domain/storefront-health.js.

const PAGE = "/service/?embed=1";
const SCREENS = { phone: [412, 823], computer: [1350, 940] };
const PICTURE = /\.(avif|webp|png|jpe?g|gif|svg)$/i;

const pause = (ms) => new Promise((done) => setTimeout(done, ms));

/** The pictures the first screen waits for, by path: what it shows (<img>, backgrounds), and a sprite of marks, loaded at once even while hidden. */
function shownPictures(win, height) {
	const shown = new Set();
	const add = (url) => url && shown.add(new URL(url, win.location.href).pathname);
	for (const mark of win.document.querySelectorAll("use")) add(mark.getAttribute("href"));
	for (const el of win.document.body.querySelectorAll("*")) {
		const box = el.getBoundingClientRect();
		if (!box.width || !box.height || box.top >= height || box.bottom <= 0) continue;
		if (el.localName === "img") add(el.currentSrc);
		for (const part of [null, "::before", "::after"]) for (const [, url] of win.getComputedStyle(el, part).backgroundImage.matchAll(/url\("([^"]+)"\)/g)) if (!url.startsWith("data:")) add(url);
	}
	return shown;
}

/** Waits until the page has drawn itself and asks for nothing more. */
async function settled(win) {
	let files = -1;
	for (let calm = 0, tries = 0; calm < 2; tries++) {
		if (tries > 40) throw new Error("The public page did not settle");
		await pause(200);
		const now = win.performance.getEntriesByType("resource").length;
		calm = now === files && win.document.querySelector("h1") ? calm + 1 : 0;
		files = now;
	}
}

/**
 * What the files weigh on their way here, by path, into `weights`. A file the browser kept from an earlier opening reports
 * no weight, so it is asked for once more.
 */
async function weigh(win, paths, weights) {
	const note = () => {
		for (const entry of [...win.performance.getEntriesByType("navigation"), ...win.performance.getEntriesByType("resource")]) {
			const { pathname } = new URL(entry.name);
			weights.set(pathname, Math.max(weights.get(pathname) ?? 0, entry.encodedBodySize));
		}
	};
	note();
	const unknown = paths.filter((path) => !weights.get(path));
	if (!unknown.length) return;
	await Promise.all(unknown.map(async (path) => (await win.fetch(path, { cache: "reload" })).arrayBuffer()));
	// The browser writes a file's weight down a moment after the file is here.
	for (let tries = 0; tries < 20 && !unknown.every((path) => weights.get(path)); tries++) {
		await pause(50);
		note();
	}
}

/** Opens the page (or `html` in its place) in a hidden frame, hands its window to `look`, and takes the frame away. */
async function open([width, height], look, html) {
	const frame = document.createElement("iframe");
	frame.title = "Măsurarea paginii publice";
	frame.tabIndex = -1;
	frame.setAttribute("aria-hidden", "true");
	// Clipped, not display: none or off the screen: the browser has to lay the page out as for a customer.
	frame.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:${height}px;border:0;clip-path:inset(50%);pointer-events:none`;
	try {
		await new Promise((done, fail) => {
			frame.onload = done;
			setTimeout(() => fail(new Error("The public page did not open")), 15_000);
			if (html) frame.srcdoc = html;
			else frame.src = PAGE;
			document.body.append(frame);
		});
		return await look(frame.contentWindow);
	} finally {
		frame.remove();
	}
}

const titleTop = (win) => win.document.querySelector("h1")?.getBoundingClientRect().top;

/**
 * How far the first screen moves once the page's code runs, as a share of the screen: its title in the page as it was sent,
 * then in the finished one. Google's layout shift, without its luck: on a fast line nobody sees the first of the two.
 */
async function jump(screen, top) {
	const page = new DOMParser().parseFromString(await (await fetch(PAGE)).text(), "text/html");
	for (const code of page.querySelectorAll("script, noscript")) code.remove();
	const sentTop = await open(screen, titleTop, page.documentElement.outerHTML);
	return sentTop == null ? null : Math.abs(sentTop - top) / screen[1];
}

const read = (screen, weights) =>
	open(screen, async (win) => {
		await settled(win);
		const [width, height] = screen;
		const doc = win.document;
		const shown = shownPictures(win, height);
		// The page and all its files, without the pictures further down and the shop's data, which the Worker sends in the page.
		const asked = win.performance.getEntriesByType("resource").map((entry) => new URL(entry.name).pathname);
		const paths = [...new Set([win.location.pathname, ...asked])].filter((path) => !path.startsWith("/api/") && (!PICTURE.test(path) || shown.has(path)));
		await weigh(win, paths, weights);
		const files = paths.map((path) => ({ path, bytes: weights.get(path) ?? 0 }));
		const heaviest = files.reduce((a, b) => (b.bytes > a.bytes ? b : a));
		// The Worker sends the page with its texts in it (#sent). Elsewhere the page draws them itself, so its title is not the
		// one a customer gets.
		const sent = doc.getElementById("sent") ? { title: doc.title, description: doc.querySelector('meta[name="description"]')?.content ?? "" } : null;
		return {
			bytes: files.reduce((sum, { bytes }) => sum + bytes, 0),
			heaviest: { name: heaviest.path.split("/").pop().replace(/\.\w+$/, ""), bytes: heaviest.bytes },
			fits: doc.documentElement.scrollWidth <= width,
			jump: sent && (await jump(screen, titleTop(win))),
			sent,
		};
	});

// Kept while the app is open, so going back to Azi does not open the page again.
let last = null;
let running = null;

const measure = () =>
	(running ??= (async () => {
		try {
			const weights = new Map();
			const phone = await read(SCREENS.phone, weights);
			const computer = await read(SCREENS.computer, weights);
			return (last = { phone, computer, at: new Date().toISOString(), day: todayISO() });
		} finally {
			running = null;
		}
	})());

/** { result, busy, failed, start, again }: `start` measures once a day, `again` whenever it is asked. */
export function useStorefrontMeasure() {
	const [state, setState] = useState({ result: last, busy: false, failed: false });
	const again = useCallback(async () => {
		setState((was) => ({ ...was, busy: true, failed: false }));
		try {
			setState({ result: await measure(), busy: false, failed: false });
		} catch {
			setState({ result: null, busy: false, failed: true });
		}
	}, []);
	const start = useCallback(() => {
		if (last?.day !== todayISO()) again();
	}, [again]);
	return { ...state, start, again };
}
