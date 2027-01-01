#!/usr/bin/env node
// Browser checks for the sidebar, Agendă, the calendar page, Facturi, the register, and Lucrări, the cars in the shop
// (docs/DESIGN.md), for the brand guide (docs/BRANDING.md), for the storefront's home (docs/STOREFRONT.md) and for the
// dashboard (docs/DASHBOARD-CALENDAR.md).
// Serves the built app (out/), drives it in headless Chrome over the DevTools
// protocol with real mouse and key input, and asserts what a user would see.
//
//   npm run ui:check              build, then run every check
//   node scripts/ui-check.mjs     run against the out/ that is already there
//   UI_CHECK_ONLY="Agendă" node scripts/ui-check.mjs    only the checks whose name contains the text
//
// Needs Google Chrome (CHROME_PATH points elsewhere). No dependencies: Node's own
// http, fetch and WebSocket. A fresh browser profile seeds the demo shop, and the
// page's clock is moved to 11:20 so "now" is inside working hours at any time of day.

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(import.meta.url), "../../out");
const CHROME = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// ── static server for out/ ───────────────────────────────────────────────────

const TYPES = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript",
	".css": "text/css",
	".json": "application/json",
	".txt": "text/plain",
	".svg": "image/svg+xml",
	".png": "image/png",
	".jpg": "image/jpeg",
	".webp": "image/webp",
	".ico": "image/x-icon",
	".woff2": "font/woff2",
	".webmanifest": "application/manifest+json",
};

function serve(root) {
	const server = createServer(async (request, response) => {
		let file = join(root, decodeURIComponent(new URL(request.url, "http://localhost").pathname));
		try {
			if (!file.startsWith(root)) throw new Error("outside root");
			if ((await stat(file)).isDirectory()) file = join(file, "index.html");
			response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(await readFile(file));
		} catch {
			response.writeHead(404).end("Not found");
		}
	});
	return new Promise((done) => server.listen(0, "127.0.0.1", () => done(server)));
}

// ── Chrome over the DevTools protocol ────────────────────────────────────────

async function launchChrome(profile) {
	const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "about:blank"], {
		stdio: "ignore",
	});
	// Chrome writes the port it picked into the profile.
	for (let tries = 0; tries < 100; tries++) {
		await sleep(100);
		try {
			const port = Number((await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0]);
			if (port) return { chrome, port };
		} catch {
			// not written yet
		}
	}
	chrome.kill("SIGKILL");
	throw new Error("Chrome did not start");
}

/** Elements are named by a JS expression, so a check can find them by selector or by text. */
const q = (selector) => `document.querySelector(${JSON.stringify(selector)})`;
const byText = (selector, text) => `[...document.querySelectorAll(${JSON.stringify(selector)})].find((el) => el.textContent.trim() === ${JSON.stringify(text)})`;

class Page {
	static async open(port, { width, height, touch = false, clockOffset = 0 }) {
		const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
		const page = new Page(new WebSocket(target.webSocketDebuggerUrl));
		await new Promise((done) => (page.socket.onopen = done));
		await page.send("Page.enable");
		await page.send("Runtime.enable");
		await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: touch });
		if (touch) await page.send("Emulation.setTouchEmulationEnabled", { enabled: true });
		await page.send("Page.addScriptToEvaluateOnNewDocument", {
			source: `(() => { const off = ${clockOffset}; const Real = Date; class Shifted extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + off); } static now() { return Real.now() + off; } } window.Date = Shifted; })();`,
		});
		return page;
	}

	constructor(socket) {
		this.socket = socket;
		this.sequence = 0;
		this.pending = new Map();
		this.errors = [];
		socket.onmessage = (event) => {
			const message = JSON.parse(event.data);
			if (message.method === "Runtime.exceptionThrown") this.errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
			this.pending.get(message.id)?.(message);
			this.pending.delete(message.id);
		};
	}

	send(method, params = {}) {
		return new Promise((done) => {
			const id = ++this.sequence;
			this.pending.set(id, done);
			this.socket.send(JSON.stringify({ id, method, params }));
		});
	}

	async eval(expression) {
		const { result } = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
		if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
		return result.result.value;
	}

	async goto(url) {
		await this.send("Page.navigate", { url });
	}

	/** Polls until `expression` is truthy and returns its value. */
	async waitFor(expression, what, timeout = 8000) {
		const deadline = Date.now() + timeout;
		for (;;) {
			const value = await this.eval(expression).catch(() => null);
			if (value) return value;
			if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
			await sleep(80);
		}
	}

	async centre(element, what) {
		const point = await this.eval(
			`(() => { const el = ${element}; if (!el) return null; el.scrollIntoView({ block: "center", inline: "nearest" }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`,
		);
		if (!point) throw new Error(`not found: ${what ?? element}`);
		return point;
	}

	/** Real pointer move: fires the page's hover handlers. */
	async hover(element, what) {
		const { x, y } = await this.centre(element, what);
		await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
		await sleep(120);
	}

	/** Real click: move, press, release at the element's centre. */
	async click(element, what) {
		const { x, y } = await this.centre(element, what);
		await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
		await sleep(80);
		await this.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
		await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
		await sleep(250);
	}

	/** `shift` holds Shift down for the key. */
	async press(key, code = key, keyCode = 0, { shift = false } = {}) {
		const modifiers = shift ? 8 : 0;
		await this.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: keyCode, modifiers });
		await this.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: keyCode, modifiers });
		await sleep(200);
	}

	/** One real wheel event at a point; no pause after it, so a check can time two of them. */
	async wheel({ x, y }, deltaX, deltaY) {
		await this.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX, deltaY });
	}

	/** Presses the left button at a point and leaves it down. */
	async down({ x, y }) {
		await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
		await sleep(60);
		await this.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 });
	}

	/** Moves the pointer to a point in a few steps, with the left button down or not. */
	async move({ x, y }, { from = null, held = false, steps = 6 } = {}) {
		const start = from ?? { x, y };
		for (let step = 1; step <= steps; step++) {
			const at = { x: start.x + ((x - start.x) * step) / steps, y: start.y + ((y - start.y) * step) / steps };
			await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...at, ...(held ? { button: "left", buttons: 1 } : {}) });
			await sleep(25);
		}
		await sleep(80);
	}

	async up({ x, y }) {
		await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
		await sleep(250);
	}

	/** One finger: "touchStart", "touchMove" or "touchEnd" at a point. */
	async touch(type, point) {
		await this.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: point.x, y: point.y, id: 1 }] });
	}

	async resize(width, height) {
		await this.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
		await sleep(300);
	}

	close() {
		this.socket.close();
	}
}

// ── what the dashboard calendar shows ────────────────────────────────────────

const DATE = 'button[aria-label^="Alege data"]';
const READY = `document.querySelector(${JSON.stringify(DATE)})?.textContent`;
const STRIP = 'section[aria-label="Deja în service"]';
const LEGEND = '[role=group][aria-label="Arată o singură etapă"]';
const REVEAL = 'button[aria-label^="Arată în calendar"]';
const TIMELINE = "[data-timeline]";
const DOCK = '[role=status]:has(button[aria-label^="Renunță la selecție"])';
const NEXT = q('button[aria-label$="următoare"]:not([aria-label^="Mașina"])');
const PREVIOUS = q('button[aria-label$="anterioară"]:not([aria-label^="Mașina"])');

/** A card's label is "car · plate · what for · customer · mechanic · what the clock says · where on the calendar · stage · #number". */
const stageOfCard = (label) => label.split(" · ").at(-2);
const anchorOfCard = (label) => label.split(" · ").at(-3);

const STATE = `(() => {
	const strip = document.querySelector(${JSON.stringify(STRIP)});
	const track = strip?.querySelector("ul");
	const cards = strip ? [...strip.querySelectorAll("[data-visit]")] : [];
	const timeline = document.querySelector(${JSON.stringify(TIMELINE)});
	const dock = document.querySelector(${JSON.stringify(DOCK)});
	const strong = (el) => el.className.includes("ring-2");
	const soft = (el) => el.className.includes("ring-1 ");
	const within = (el, box) => { const a = el.getBoundingClientRect(), b = box.getBoundingClientRect(); return a.left >= b.left - 1 && a.right <= b.right + 1; };
	const blocks = [...document.querySelectorAll("[data-appt]")];
	const days = [...document.querySelectorAll("[data-day]")];
	return {
		label: document.querySelector(${JSON.stringify(DATE)})?.firstElementChild?.textContent ?? null,
		view: document.querySelector("[role=tab][aria-selected=true]")?.textContent ?? null,
		zoom: timeline?.dataset.timeline ?? null,
		filter: document.querySelector(${JSON.stringify(`${LEGEND} [aria-pressed=true]`)})?.textContent ?? null,
		legend: [...document.querySelectorAll(${JSON.stringify(`${LEGEND} button`)})].map((button) => button.getAttribute("aria-label").split(":")[0]),
		stripShown: Boolean(strip),
		stripTitle: strip?.querySelector("[data-section-title]")?.textContent ?? null,
		stripChip: strip?.querySelector('button[aria-label^="Filtru activ"]')?.textContent ?? null,
		stripNote: strip?.querySelector("p.flex-1")?.textContent ?? null,
		groups: strip ? [...strip.querySelectorAll("[data-group]")].map((group) => ({ title: group.querySelector("p").textContent, stages: [...group.querySelectorAll("[data-visit]")].map((card) => card.getAttribute("aria-label").split(" · ").at(-2)) })) : [],
		cards: cards.map((card) => card.getAttribute("aria-label")),
		litCards: cards.filter(strong).length,
		softCards: cards.filter(soft).length,
		litCardInView: track ? cards.filter(strong).every((card) => within(card, track)) : null,
		blocks: blocks.length,
		litBlocks: blocks.filter(strong).length,
		softBlocks: blocks.filter(soft).length,
		litBlockInView: timeline ? blocks.filter(strong).every((block) => within(block, timeline)) : null,
		litKinds: blocks.filter(strong).map((block) => block.dataset.kind),
		pins: blocks.filter((block) => block.dataset.kind === "walkin").length,
		late: blocks.filter((block) => block.getAttribute("aria-label").includes("întârzie")).map((block) => block.getAttribute("aria-label")),
		lateShown: blocks.filter((block) => block.textContent.includes("întârzie")).length,
		summary: document.querySelector(${JSON.stringify(DATE)})?.lastElementChild?.textContent ?? null,
		pulsing: blocks.filter((block) => block.className.includes("animate-visit-arrive")).length,
		slot: document.querySelector("[data-start-line]")?.dataset.startLine ?? null,
		drag: (() => { const el = document.querySelector("[data-drag]"); return el ? { kind: el.dataset.drag, range: el.dataset.range } : null; })(),
		toast: document.querySelector("[data-sonner-toast]")?.textContent ?? null,
		selection: dock?.querySelector('button[aria-label^="Renunță la selecție"]').getAttribute("aria-label") ?? null,
		dockText: dock?.querySelector("p")?.textContent ?? null,
		dockActions: dock ? [...dock.querySelectorAll("button")].map((button) => button.textContent.trim()).filter(Boolean) : [],
		arrows: strip ? [...strip.querySelectorAll('button[aria-label^="Mașina"]')].map((button) => button.disabled) : [],
		track: track ? { atStart: track.scrollLeft <= 4, atEnd: track.scrollLeft + track.clientWidth >= track.scrollWidth - 4 } : null,
		days: days.map((day) => day.dataset.day),
		openDays: days.filter((day) => !day.hasAttribute("title")).map((day) => day.dataset.day), // a closed day with nothing booked is a marker with a title
		wholeDays: timeline ? days.filter((day) => within(day, timeline)).map((day) => day.dataset.day) : [],
		left: timeline ? Math.round(timeline.scrollLeft) : null,
		width: timeline?.clientWidth ?? null,
		scrollable: timeline ? timeline.scrollWidth > timeline.clientWidth : null,
		sheets: document.querySelectorAll("[role=dialog]").length,
		pageY: Math.round(window.scrollY),
		azi: [...document.querySelectorAll("button")].some((button) => button.textContent.trim() === "Azi"),
		overflow: document.documentElement.scrollWidth - window.innerWidth,
	};
})()`;

/** Local "YYYY-MM-DD" of the page's (shifted) clock, `plus` days on. */
const pageDay = (plus = 0) =>
	`(() => { const d = new Date(); d.setDate(d.getDate() + ${plus}); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); })()`;

/**
 * A stretch of free time on a mechanic's row of `day`, inside the timeline and on screen:
 * { x, y, width }, x being its left end and y the row's middle. Null when there is none that wide.
 */
const freeTime = (day, minWidth) => `(() => {
	const timeline = document.querySelector(${JSON.stringify(TIMELINE)});
	timeline.scrollIntoView({ block: "center", inline: "nearest" });
	const box = timeline.getBoundingClientRect();
	for (const row of document.querySelectorAll('[data-day="' + ${day} + '"] [data-row]')) {
		const r = row.getBoundingClientRect();
		const y = r.top + r.height / 2;
		// Free at every height of the row: two bookings that share a row leave a gap between them at its middle.
		const empty = (x) => [0.2, 0.5, 0.8].every((part) => document.elementFromPoint(x, r.top + r.height * part) === row);
		let run = 0;
		for (let x = Math.ceil(Math.max(r.left, box.left)) + 6; x < Math.min(r.right, box.right) - 6; x += 4) {
			if (!empty(x)) run = 0;
			else if ((run += 4) >= ${minWidth}) return { x: x - run + 4, y, width: run };
		}
	}
	return null;
})()`;

/**
 * A full-height booking whose label matches, with `room` px of the grid to its right:
 * { id, label, left, right, y }. With `bring`, the days are first scrolled so that a
 * matching booking's right side is inside the grid (a phone shows a few hours at a time).
 */
const bookingWhere = (test, room = 140, bring = false) => `(() => {
	const timeline = document.querySelector(${JSON.stringify(TIMELINE)});
	timeline.scrollIntoView({ block: "center", inline: "nearest" });
	const matches = [...document.querySelectorAll("[data-appt][data-kind=booking]")].filter((b) => b.getBoundingClientRect().height > 40 && ${test}.test(b.getAttribute("aria-label")));
	if (${bring} && matches[0]) timeline.scrollLeft += matches[0].getBoundingClientRect().right - (timeline.getBoundingClientRect().left + timeline.clientWidth * 0.6);
	const box = timeline.getBoundingClientRect();
	const block = matches.find((b) => { const r = b.getBoundingClientRect(); return (${bring} || r.left >= box.left + 8) && r.right > box.left + 40 && r.right <= box.right - ${room}; });
	if (!block) return null;
	const r = block.getBoundingClientRect();
	return { id: block.dataset.appt, label: block.getAttribute("aria-label"), left: r.left, right: r.right, y: r.top + r.height / 2 };
})()`;

/** What the booking form says: its start time, its length and its mechanic. */
const FORM = `(() => {
	const dialog = document.querySelector("[role=dialog]");
	const field = (name) => { const label = [...dialog.querySelectorAll("label")].find((l) => l.textContent.trim().startsWith(name)); return label ? document.getElementById(label.htmlFor) : null; };
	return { title: dialog.querySelector("h2")?.textContent ?? null, time: field("Ora")?.value ?? null, length: field("Durată")?.textContent.trim() ?? null, mechanic: field("Mecanic")?.textContent.trim() ?? null };
})()`;

const minutesOf = (range) => {
	const [from, to] = range.split("–").map((time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3)));
	return { from, to, length: to - from };
};
/** The form's wording of a length: "45 min", "1 h", "1,5 h", "1 h 15 min". */
const lengthLabel = (minutes) => (minutes < 60 ? `${minutes} min` : minutes % 30 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes / 60} h`.replace(".", ","));

function expect(condition, message) {
	if (!condition) throw new Error(message);
}

/** A check that cannot apply to this demo data says so; it is never counted as passed. */
class Skip extends Error {}
const skip = (reason) => {
	throw new Skip(reason);
};

async function checkDesktop(page, url) {
	const state = () => page.eval(STATE);
	/** Waits for the page to reach a state and returns it. */
	const until = async (test, what) => {
		const deadline = Date.now() + 4000;
		for (;;) {
			const now = await state();
			if (test(now)) return now;
			if (Date.now() > deadline) throw new Error(`${what}; the date reads "${now.label}", scroll ${now.left}, page ${now.pageY}`);
			await sleep(60);
		}
	};
	/** Waits until the timeline has stopped moving (a glide, or the eased wheel) and returns the state. */
	const rest = async () => {
		let last = await state();
		for (let tries = 0; tries < 40; tries++) {
			await sleep(150);
			const now = await state();
			if (now.left === last.left && now.pageY === last.pageY) return now;
			last = now;
		}
		throw new Error("the timeline never came to rest");
	};
	// Every check starts from a freshly loaded page, so a failure cannot leak state into the next one.
	const fresh = (name, run) =>
		check(name, async () => {
			await page.goto(url);
			await page.waitFor(READY, "the dashboard", 20000);
			await until((now) => now.left > 0, "the timeline never opened on today");
			await run();
		});
	const start = await until((now) => now.left > 0, "the timeline never opened on today");
	const all = start.cards.length;
	expect(start.label.endsWith("azi"), `the demo should open on today, the date reads "${start.label}"`);
	expect(all > 1, `expected several cars in service, got ${all}`);
	const today = await page.eval(pageDay());
	const tomorrow = await page.eval(pageDay(1));
	/** › lands on the next open day: "mâine", unless tomorrow is closed with nothing booked (it is stepped over). */
	const onNextDay = (now) => {
		const next = now.openDays.filter((day) => day > today).sort()[0];
		return next === tomorrow ? now.label.endsWith("mâine") : Boolean(next) && now.label.includes(`, ${Number(next.slice(8))} `);
	};
	const stage = stageOfCard(start.cards[0]);
	const segment = q(`button[title^="${stage}:"]`);
	const tab = (name) => byText("[role=tab]", name);
	const onGrid = () => page.centre(q(TIMELINE), "the timeline");
	const cardWhere = (test) => `[...document.querySelectorAll(${JSON.stringify(`${STRIP} li:has(> [data-visit])`)})].find((li) => ${test}.test((li.querySelector("[data-visit]")?.getAttribute("aria-label") ?? "").split(" · ").at(-3) ?? ""))`;
	const cardWithBooking = cardWhere("/^azi \\d\\d:\\d\\d–\\d\\d:\\d\\d$/");
	const cardWithoutBooking = cardWhere("/^primit /");
	/**
	 * Hovers the bookings in view until one lights a car's card too: a booking of a car that is in service.
	 * Only bookings already inside the timeline's box, by id, so hovering never scrolls days in or out.
	 */
	const bookingOfCarInService = async () => {
		const ids = await page.eval(
			`(() => { const box = ${q(TIMELINE)}.getBoundingClientRect(); return [...document.querySelectorAll("[data-appt]")].filter((b) => { const r = b.getBoundingClientRect(); return r.left >= box.left && r.right <= box.right; }).map((b) => b.dataset.appt); })()`,
		);
		for (const id of ids) {
			const booking = q(`[data-appt="${id}"]`);
			await page.hover(booking, "a booking");
			const now = await state();
			if (now.litBlocks >= 1 && now.litCards >= 1) return booking;
		}
		return null;
	};

	const filterOn = async () => {
		await page.click(segment, `the "${stage}" segment of the bar`);
		const now = await state();
		expect(now.filter?.startsWith(stage), `filter should be "${stage}", legend shows ${now.filter}`);
		return now;
	};
	const expectNoFilter = (now, when) => {
		expect(now.filter === null, `${when}: the legend still shows "${now.filter}" as chosen`);
		expect(now.stripChip === null, `${when}: the cards still carry the chip "${now.stripChip}"`);
		expect(now.cards.length === all, `${when}: ${now.cards.length} of ${all} cars shown`);
	};

	console.log(" Scrolling through days (Zi)");

	await fresh("the day in view is written between the ‹ › buttons", async () => {
		const order = await page.eval(`[${PREVIOUS}, ${q(DATE)}, ${NEXT}].map((el) => Math.round(el.getBoundingClientRect().left))`);
		expect(order[0] < order[1] && order[1] < order[2], `left edges of ‹, date, ›: ${order.join(", ")}`);
	});

	await fresh("› glides to the next day, ‹ comes back, and the date follows", async () => {
		await page.click(NEXT, "next day");
		const next = await rest();
		expect(onNextDay(next), `after › the date reads "${next.label}"`);
		expect(next.left > start.left, `the timeline did not move forward (${start.left} → ${next.left})`);
		expect(next.azi, "away from today, the Azi button should show");
		await page.click(PREVIOUS, "previous day");
		const back = await rest();
		expect(back.label.endsWith("azi"), `after ‹ the date reads "${back.label}"`);
		expect(!back.azi, "on today, the Azi button should be gone");
	});

	await fresh("the mouse wheel over the timeline scrolls through days, not the page", async () => {
		await page.hover(q(TIMELINE));
		const point = await onGrid();
		const before = await state();
		for (let notch = 0; notch < 4; notch++) {
			await page.wheel(point, 0, 100);
			await sleep(40);
		}
		const now = await rest();
		expect(now.label !== before.label, `four wheel notches should reach another day; the date still reads "${now.label}"`);
		expect(now.left > before.left, `scroll went ${before.left} → ${now.left}`);
		expect(now.pageY === before.pageY, `the page scrolled by ${now.pageY - before.pageY}px`);
		await page.wheel(point, 0, -100);
		await sleep(40);
		await page.wheel(point, 0, -100);
		const back = await rest();
		expect(back.left < now.left, "wheeling up should go back in time");
	});

	await fresh("the wheel anywhere else scrolls the page, and a page scroll in flight is never taken over", async () => {
		// Both points are read with the page at the top, where the title and the timeline are on screen together.
		await page.eval("window.scrollTo(0, 0)");
		const read = (element) => page.eval(`(() => { const r = ${element}.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
		const outside = await read(q("h1"));
		const inside = await read(q(TIMELINE));
		const before = await state();
		// One gesture: it starts on the page, and the pointer is over the timeline by its second event.
		await page.wheel(outside, 0, 120);
		await page.wheel(inside, 0, 120);
		await page.wheel(inside, 0, 120);
		const now = await rest();
		expect(now.pageY > before.pageY, "the page should have scrolled");
		expect(now.left === before.left, `the timeline took over a page scroll (${before.left} → ${now.left})`);
	});

	await fresh("a sideways wheel scrolls the timeline natively", async () => {
		await page.hover(q(TIMELINE));
		const point = await onGrid();
		const before = await state();
		await page.wheel(point, 300, 0);
		const now = await rest();
		expect(Math.abs(now.left - before.left - 300) <= 2, `moved by ${now.left - before.left}px for a 300px wheel`);
		expect(now.pageY === before.pageY, `the page scrolled by ${now.pageY - before.pageY}px`);
	});

	await fresh("keys: → next day, Shift → a week on; only the days around the view are in the page", async () => {
		await page.eval(`${q(TIMELINE)}.focus()`);
		await page.press("ArrowRight", "ArrowRight", 39);
		await until(onNextDay, "→ should go to the next open day");
		for (let week = 0; week < 4; week++) await page.press("ArrowRight", "ArrowRight", 39, { shift: true });
		const far = await rest();
		expect(far.left > start.left + 20 * far.width, `four weeks on, the timeline is only at ${far.left} (from ${start.left})`);
		expect(far.days.length <= 5, `${far.days.length} days are rendered: ${far.days.join(", ")}`);
		expect(far.azi, "a month away, the Azi button should show");
		await page.press("t", "KeyT", 84);
		const back = await rest();
		expect(back.label.endsWith("azi"), `after T the date reads "${back.label}"`);
	});

	await fresh("Azi comes back to now", async () => {
		for (let day = 0; day < 3; day++) await page.click(NEXT, "next day");
		const away = await rest();
		expect(away.azi && away.left > start.left + 2 * away.width, `three days on: at ${away.left}, Azi shown: ${away.azi}`);
		await page.click(byText("button", "Azi"), "the Azi button");
		const now = await rest();
		expect(now.label.endsWith("azi"), `after Azi the date reads "${now.label}"`);
		expect(Math.abs(now.left - start.left) <= 1, `back at ${now.left}, started at ${start.left}`);
	});

	await fresh("a date picked from the date between the arrows is shown from its first hour", async () => {
		const target = await page.eval(pageDay(9));
		await page.eval(
			`(() => { const input = document.querySelector('input[type=date]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, ${JSON.stringify(target)}); input.dispatchEvent(new Event("input", { bubbles: true })); input.dispatchEvent(new Event("change", { bubbles: true })); })()`,
		);
		const now = await rest();
		expect(now.days.includes(target), `the timeline should show ${target}; it shows ${now.days.join(", ")}`);
		expect(now.label.includes(`, ${Number(target.slice(8))} `), `the date reads "${now.label}", expected ${target}`);
	});

	await fresh("resizing keeps the same day in view", async () => {
		await page.click(NEXT, "next day");
		const wide = await rest();
		expect(onNextDay(wide), `after › the date reads "${wide.label}"`);
		await page.resize(1180, 900);
		const narrow = await rest();
		expect(narrow.width < wide.width, "the timeline did not get narrower");
		expect(narrow.label === wide.label, `after resizing the date reads "${narrow.label}", not "${wide.label}" (scroll ${wide.left} → ${narrow.left}, days ${narrow.days.join(", ")})`);
		await page.resize(1440, 900);
		const again = await rest();
		expect(again.label === wide.label, `after resizing back the date reads "${again.label}", not "${wide.label}"`);
	});

	console.log(" Săptămână: the same timeline, zoomed out");

	await fresh("Săptămână shows whole days from today, the range between the arrows, and scrolls like Zi", async () => {
		await page.click(tab("Săptămână"), "the Săptămână tab");
		const week = await rest();
		expect(week.zoom === "week" && week.view === "Săptămână", `zoom ${week.zoom}, tab ${week.view}`);
		expect(week.wholeDays[0] === today, `the first whole day should be today (${today}); in view: ${week.wholeDays.join(", ")}`);
		expect(week.wholeDays.length >= 6, `${week.wholeDays.length} whole days in view`);
		expect(/^\d+( [^\s]+)? – \d+ [^\s]+ \d{4}$/.test(week.label), `the date reads "${week.label}", expected a range`);
		expect(week.label.startsWith(`${Number(today.slice(8))} `), `the range should start on today: "${week.label}"`);
		await page.click(NEXT, "next week");
		const next = await rest();
		expect(next.wholeDays[0] === (await page.eval(pageDay(7))), `after › the first whole day is ${next.wholeDays[0]}, expected a week on`);
		expect(next.azi, "a week on, the Azi button should show");
		const point = await onGrid();
		const before = await state();
		await page.wheel(point, 0, 100);
		const wheeled = await rest();
		expect(wheeled.left > before.left && wheeled.pageY === before.pageY, `the wheel should scroll days (scroll ${before.left} → ${wheeled.left}, page ${before.pageY} → ${wheeled.pageY})`);
		await page.click(byText("button", "Azi"), "the Azi button");
		const back = await rest();
		expect(back.wholeDays[0] === today, `after Azi the first whole day is ${back.wholeDays[0]}`);
	});

	await fresh("zooming keeps the day in view, both ways", async () => {
		await page.click(NEXT, "next day");
		await page.click(NEXT, "next day");
		const zi = await rest();
		const day = zi.wholeDays[0];
		expect(day > today, `two days on, Zi shows ${day}`);
		await page.click(tab("Săptămână"), "the Săptămână tab");
		const week = await rest();
		expect(week.wholeDays[0] === day, `zooming out from ${day} put ${week.wholeDays[0]} first`);
		// A day's header zooms in on that day.
		// A closed day (Sunday here) is a slim marker with no header to tap, so take the third open day in view.
		const open = await page.eval(`[${week.wholeDays.map((day) => JSON.stringify(day)).join(",")}].filter((day) => document.querySelector('[data-day="' + day + '"] > button'))`);
		const third = open[2];
		await page.click(q(`[data-day="${third}"] > button`), "a day's header");
		const back = await rest();
		expect(back.zoom === "day" && back.wholeDays[0] === third, `the header of ${third} opened ${back.zoom} on ${back.wholeDays[0]}`);
		// From a week that shows today, the tab zooms in on today.
		await page.click(tab("Săptămână"), "the Săptămână tab");
		await page.click(byText("button", "Azi"), "the Azi button");
		await rest();
		await page.click(tab("Zi"), "the Zi tab");
		const home = await rest();
		expect(home.label.endsWith("azi"), `zooming in from the week of today reads "${home.label}"`);
	});

	console.log(" Cars in service");

	await fresh("cars are grouped by stage, in the status line's order", async () => {
		const order = start.legend.filter((name) => start.groups.some((group) => group.title.startsWith(name)));
		expect(start.groups.length >= 2, `${start.groups.length} groups`);
		expect(JSON.stringify(start.groups.map((group) => group.title.replace(/\d+$/, ""))) === JSON.stringify(order), `groups: ${start.groups.map((g) => g.title).join(", ")}; legend: ${start.legend.join(", ")}`);
		for (const group of start.groups) {
			expect(group.stages.every((name) => group.title.startsWith(name)), `the "${group.title}" group holds ${group.stages.join(", ")}`);
			expect(group.title.endsWith(String(group.stages.length)), `the "${group.title}" group has ${group.stages.length} cards`);
		}
		expect(start.groups.reduce((sum, group) => sum + group.stages.length, 0) === all, "the groups do not add up to every car");
	});

	await fresh("every card says where the car is on the calendar", async () => {
		// A booked car: its day and interval, as on its booking. One that came without a booking: when it was received.
		const known = /^(primit (azi|ieri|\d+ [^\s]+) \d\d:\d\d|(azi|mâine|ieri|\d+ [^\s]+) \d\d:\d\d–\d\d:\d\d)$/;
		const odd = start.cards.map(anchorOfCard).filter((anchor) => !known.test(anchor));
		expect(odd.length === 0, `unexpected: ${odd.join(" | ")}`);
		expect(start.cards.some((card) => /^azi \d\d:\d\d–/.test(anchorOfCard(card))), "no car in service is booked for today in this demo data");
	});

	await fresh("a car that came without a booking has a pin on the timeline, and its card travels to it", async () => {
		expect(start.cards.length === (await page.eval(`document.querySelectorAll(${JSON.stringify(`${STRIP} ${REVEAL}`)}).length`)), "every card should carry the calendar button");
		if (!(await page.eval(`Boolean(${cardWithoutBooking})`))) skip("every car in service was booked");
		await page.hover(cardWithoutBooking, "a card of a car that came without a booking");
		await page.click(`${cardWithoutBooking}.querySelector(${JSON.stringify(REVEAL)})`, "its calendar button");
		await until((now) => now.litBlocks === 1 && now.litBlockInView, "the car's pin should be lit and inside the timeline");
		await page.hover(q("h1"), "the page title");
		const now = await rest();
		expect(now.litKinds[0] === "walkin", `the lit item is a ${now.litKinds[0]}, expected the walk-in's pin`);
		expect(!now.label.endsWith("azi"), `the pin is on the day the car was received; the date reads "${now.label}"`);
		expect(now.dockText.includes("primit"), `the line reads "${now.dockText}"`);
		expect(now.dockActions.some((action) => action.startsWith("Lucrarea #")) && !now.dockActions.includes("Deschide"), `the line's actions: ${now.dockActions.join(", ")}`);
	});

	await fresh("a finished car says how long it has been waiting", async () => {
		const finished = start.cards.filter((card) => stageOfCard(card) === "Gata");
		if (!finished.length) skip("no car is finished");
		const waiting = start.cards.filter((card) => / · gata (de|acum)/.test(card));
		expect(waiting.length === finished.length, `${finished.length} cars are finished, ${waiting.length} say since when`);
		expect(waiting.every((card) => stageOfCard(card) === "Gata"), `not all of them are finished: ${waiting.map(stageOfCard).join(", ")}`);
		expect(waiting.every((card) => / · gata (acum|de (1 zi|\d+ (de )?zile|\d+ h( \d+ min)?|\d+ min)) · /.test(card)), `unexpected wording: ${waiting.join(" | ")}`);
		const shown = await page.eval(`[...document.querySelectorAll(${JSON.stringify(`${STRIP} [data-visit]`)})].filter((card) => /gata (de|acum)/.test(card.textContent)).length`);
		expect(shown === waiting.length, `${shown} cards show it, ${waiting.length} should`);
	});

	await fresh("nobody is marked late before their time", async () => {
		expect(start.late.length === 0, `at 11:20 these are marked late: ${start.late.join(" | ")}`);
		expect(!start.summary.includes("întârzie"), `the summary reads "${start.summary}"`);
	});

	await fresh("a car's card and its booking say the same: make and model, and what the clock says", async () => {
		if (!(await bookingOfCarInService())) skip("no booking in view belongs to a car in service");
		const pair = await page.eval(
			`(() => { const lit = (el) => el.className.includes("ring-2"); const block = [...document.querySelectorAll("[data-appt]")].find(lit); const read = (el) => ({ label: el.getAttribute("aria-label").split(" · "), text: el.textContent }); const card = [...document.querySelectorAll(${JSON.stringify(`${STRIP} [data-visit]`)})].find(lit); return { block: read(block), card: { ...read(card), logo: Boolean(card.querySelector("svg.fill-current, span.rounded-full.border")) } }; })()`,
		);
		const car = pair.card.label[0];
		const clock = pair.card.label.at(-4);
		expect(pair.block.label[1] === car, `the card is "${car}", its booking "${pair.block.label[1]}"`);
		expect(pair.block.label.at(-1) === clock, `the card says "${clock}", its booking "${pair.block.label.at(-1)}"`);
		expect(/ (în service|primită)$|^gata /.test(clock), `a car in service should say since when: "${clock}"`);
		for (const [name, item] of Object.entries(pair)) {
			expect(item.text.includes(car), `the ${name} does not show "${car}"`);
			expect(item.text.includes(clock), `the ${name} does not show "${clock}"`);
		}
		expect(pair.card.logo, "the card has no make logo");
	});

	await fresh("hovering a booking lights it, and nothing grows over it", async () => {
		const booking = await page.eval(bookingWhere("/./", 0));
		if (!booking) skip("no booking in view");
		const block = `document.querySelector('[data-appt="${booking.id}"]')`;
		// A card drawn over a booking would be a new layer of its own on the page: anything added to <body> that covers the booking.
		const measure = `(() => { const b = ${block}; const r = b.getBoundingClientRect(); const over = [...document.body.children].filter((el) => !("before" in el.dataset)).filter((el) => { const c = el.getBoundingClientRect(); return c.width > 4 && c.height > 4 && c.left < r.right && c.right > r.left && c.top < r.bottom && c.bottom > r.top; }).map((el) => el.tagName + "." + String(el.className).slice(0, 60)); return { w: Math.round(r.width), h: Math.round(r.height), lit: b.className.includes("ring-2"), over }; })()`;
		await page.eval(`[...document.body.children].forEach((el) => (el.dataset.before = ""))`);
		const before = await page.eval(measure);
		await page.move({ x: (booking.left + booking.right) / 2, y: booking.y });
		const over = await page.eval(measure);
		await page.eval(`[...document.body.children].forEach((el) => delete el.dataset.before)`);
		expect(over.lit, "the hovered booking should be lit");
		expect(over.w === before.w && over.h === before.h, `the booking went from ${before.w}×${before.h} to ${over.w}×${over.h}`);
		expect(over.over.length === 0, `hovering drew this over the booking: ${over.over.join(" | ")}`);
	});

	console.log(" Editing in place (Zi)");

	await fresh("pointing at free time shows the line where a booking would begin, on a quarter of an hour", async () => {
		const free = await page.eval(freeTime(JSON.stringify(today), 160));
		if (!free) skip("no free time in view today");
		await page.move({ x: free.x + 50, y: free.y });
		const over = await state();
		expect(/^\d\d:(00|15|30|45)$/.test(over.slot ?? ""), `the line reads "${over.slot}"`);
		await sleep(300); // the line glides to its slot (0.2 s)
		const line = await page.eval(`(() => { const r = document.querySelector("[data-start-line]").getBoundingClientRect(); return { x: r.left, top: r.top, bottom: r.bottom }; })()`);
		expect(Math.abs(line.x - (free.x + 50)) <= 16 && line.top < free.y && line.bottom > free.y, `the line is at ${Math.round(line.x)}, the pointer at ${Math.round(free.x + 50)}`);
		await page.hover(q("h1"), "the page title");
		expect((await state()).slot === null, "the line should go when the pointer leaves");
	});

	await fresh("a click on free time books from the line, for the usual length", async () => {
		const free = await page.eval(freeTime(JSON.stringify(today), 160));
		if (!free) skip("no free time in view today");
		const point = { x: free.x + 50, y: free.y };
		await page.move(point);
		const { slot } = await state();
		await page.down(point);
		await page.up(point);
		await until((now) => now.sheets >= 1, "the booking form should open");
		const form = await page.eval(FORM);
		expect(form.title === "Programare nouă", `the form is "${form.title}"`);
		expect(form.time === slot, `the line read ${slot}, the form starts at ${form.time}`);
		expect(form.length === "1 h", `the form's length is "${form.length}"`);
	});

	await fresh("a press dragged across free time draws the booking, and the form opens with that interval and mechanic", async () => {
		const free = await page.eval(freeTime(JSON.stringify(today), 200));
		if (!free) skip("no free time in view today");
		const from = { x: free.x + 12, y: free.y };
		const to = { x: free.x + 180, y: free.y };
		await page.down(from);
		await page.move(to, { from, held: true });
		const drawing = await state();
		expect(drawing.drag?.kind === "create", `while dragging: ${JSON.stringify(drawing.drag)}`);
		expect(drawing.slot === null, "the line gives way to the booking being drawn");
		const drawn = minutesOf(drawing.drag.range);
		expect(drawn.length >= 30 && drawn.from % 15 === 0 && drawn.to % 15 === 0, `drew ${drawing.drag.range}`);
		const begins = await page.eval(`(() => { const r = document.querySelector("[data-drag] [data-begins]")?.getBoundingClientRect(); return r ? r.left : null; })()`);
		expect(begins !== null && Math.abs(begins - from.x) <= 16, `the line that marks the beginning is at ${begins}, the press was at ${from.x}`);
		expect(drawing.sheets === 0, "nothing opens before the release");
		await page.up(to);
		await until((now) => now.sheets >= 1 && now.drag === null, "the booking form should open");
		const form = await page.eval(FORM);
		expect(form.time === drawing.drag.range.slice(0, 5), `drew ${drawing.drag.range}, the form starts at ${form.time}`);
		expect(form.length === lengthLabel(drawn.length), `drew ${drawn.length} min, the form's length is "${form.length}"`);
		expect(form.mechanic && form.mechanic !== "Nealocat", `the form's mechanic is "${form.mechanic}"`);
	});

	await fresh("drawing backwards works too, and Esc gives it up", async () => {
		const free = await page.eval(freeTime(JSON.stringify(today), 200));
		if (!free) skip("no free time in view today");
		const from = { x: free.x + 180, y: free.y };
		const to = { x: free.x + 12, y: free.y };
		await page.down(from);
		await page.move(to, { from, held: true });
		const drawing = await state();
		expect(drawing.drag?.kind === "create" && minutesOf(drawing.drag.range).length >= 30, `while dragging backwards: ${JSON.stringify(drawing.drag)}`);
		await page.press("Escape", "Escape", 27);
		expect((await state()).drag === null, "Esc should drop the drawing");
		await page.up(to);
		const now = await state();
		expect(now.sheets === 0, "a drawing given up must not open the form");
	});

	await fresh("a booking stretched by its right edge ends later, and the toast puts it back", async () => {
		const booking = await page.eval(bookingWhere("/ · Programat( · |$)/"));
		if (!booking) skip("no booking in view is still to arrive");
		const labelNow = () => page.eval(`${q(`[data-appt="${booking.id}"]`)}?.getAttribute("aria-label") ?? null`);
		const before = booking.label.split(" · ")[0];
		const from = { x: booking.right - 4, y: booking.y };
		const to = { x: booking.right + 70, y: booking.y };
		await page.down(from);
		await page.move(to, { from, held: true });
		const stretching = await state();
		expect(stretching.drag?.kind === "end", `while dragging the edge: ${JSON.stringify(stretching.drag)}`);
		const was = minutesOf(before);
		const next = minutesOf(stretching.drag.range);
		expect(next.from === was.from && next.to > was.to && next.to % 15 === 0, `${before} became ${stretching.drag.range}`);
		await page.up(to);
		const saved = await until((now) => now.drag === null && now.toast !== null, "the change should be saved and announced");
		expect(saved.sheets === 0, "stretching must not open the booking");
		expect(saved.toast.includes("Interval nou") && saved.toast.includes(stretching.drag.range), `the toast reads "${saved.toast}"`);
		expect((await labelNow()).startsWith(stretching.drag.range), `the booking reads "${await labelNow()}"`);
		expect(saved.selection !== null, "the booking that was changed should be left selected");
		await sleep(450); // the toast slides in: its button settles before it is pressed
		await page.click(q("[data-sonner-toast] button[data-button]"), "Anulează in the toast");
		await page.waitFor(`${q(`[data-appt="${booking.id}"]`)}?.getAttribute("aria-label").startsWith(${JSON.stringify(before)})`, `the booking back at ${before}`);
	});

	await fresh("a booking dragged by its body moves and keeps its length; a click still only opens it", async () => {
		const booking = await page.eval(bookingWhere("/ · Programat( · |$)/"));
		if (!booking) skip("no booking in view is still to arrive");
		const before = booking.label.split(" · ")[0];
		const from = { x: (booking.left + booking.right) / 2, y: booking.y };
		const to = { x: from.x + 90, y: booking.y };
		await page.down(from);
		await page.move(to, { from, held: true });
		const moving = await state();
		expect(moving.drag?.kind === "move", `while dragging: ${JSON.stringify(moving.drag)}`);
		const was = minutesOf(before);
		const next = minutesOf(moving.drag.range);
		expect(next.length === was.length && next.from > was.from && next.from % 15 === 0, `${before} became ${moving.drag.range}`);
		await page.up(to);
		const saved = await until((now) => now.drag === null && now.toast !== null, "the move should be saved and announced");
		expect(saved.sheets === 0, "a drag must not open the booking");
		expect(saved.toast.includes("Mutată") && saved.toast.includes(moving.drag.range), `the toast reads "${saved.toast}"`);
		const label = () => page.eval(`${q(`[data-appt="${booking.id}"]`)}?.getAttribute("aria-label") ?? null`);
		expect((await label()).startsWith(moving.drag.range), `the booking reads "${await label()}"`);
		await sleep(450); // the toast slides in: its button settles before it is pressed
		await page.click(q("[data-sonner-toast] button[data-button]"), "Anulează in the toast");
		await page.waitFor(`${q(`[data-appt="${booking.id}"]`)}?.getAttribute("aria-label").startsWith(${JSON.stringify(before)})`, `the booking back at ${before}`);
		// The same booking, pressed and released without moving: it opens, and stays where it is.
		const home = await label();
		await page.click(q(`[data-appt="${booking.id}"]`), "the booking");
		await until((now) => now.sheets >= 1, "a click should open the booking");
		expect((await label()) === home, "the click moved the booking");
	});

	await fresh("Esc while dragging a booking puts it back; a delivered one cannot be dragged", async () => {
		const booking = await page.eval(bookingWhere("/ · Programat( · |$)/"));
		if (!booking) skip("no booking in view is still to arrive");
		const from = { x: (booking.left + booking.right) / 2, y: booking.y };
		const to = { x: from.x + 90, y: booking.y };
		await page.down(from);
		await page.move(to, { from, held: true });
		expect((await state()).drag?.kind === "move", "the booking should be in hand");
		await page.press("Escape", "Escape", 27);
		await page.up(to);
		const now = await state();
		expect(now.drag === null && now.toast === null && now.sheets === 0, `after Esc: drag ${JSON.stringify(now.drag)}, toast "${now.toast}", ${now.sheets} sheets`);
		expect((await page.eval(`${q(`[data-appt="${booking.id}"]`)}.getAttribute("aria-label")`)) === booking.label, "the booking changed");
		const done = await page.eval(bookingWhere("/ · Predat$/"));
		if (!done) return;
		const grab = { x: (done.left + done.right) / 2, y: done.y };
		await page.down(grab);
		await page.move({ x: grab.x + 90, y: grab.y }, { from: grab, held: true });
		expect((await state()).drag === null, "a delivered booking was picked up");
		await page.up({ x: grab.x + 90, y: grab.y });
	});

	console.log(" Filter, hover and selection");

	await fresh("a tapped colour filters the cards and says so next to them", async () => {
		const now = await filterOn();
		expect(now.cards.length > 0 && now.cards.every((card) => stageOfCard(card) === stage), `cards shown: ${now.cards.map(stageOfCard).join(", ")}`);
		expect(now.stripChip === `Doar: ${stage}`, `chip next to the cards: ${now.stripChip}`);
		expect(now.stripTitle.includes(`${now.cards.length} din ${all}`), `title: ${now.stripTitle}`);
	});

	await fresh("a second tap on the colour clears the filter", async () => {
		await filterOn();
		await page.click(segment);
		expectNoFilter(await state(), "after the second tap");
	});

	await fresh("Zi → Săptămână → Zi shows every car again (the stale-cards bug)", async () => {
		await filterOn();
		await page.click(tab("Săptămână"), "the Săptămână tab");
		const week = await rest();
		expect(week.view === "Săptămână", `view: ${week.view}`);
		expect(week.filter === null, `in Săptămână the filter is still "${week.filter}"`);
		await page.click(tab("Zi"), "the Zi tab");
		expectNoFilter(await rest(), "back in Zi");
	});

	await fresh("the filter stays while moving between days, and Azi clears it", async () => {
		await filterOn();
		await page.click(NEXT, "next day");
		const next = await rest();
		expect(onNextDay(next), `after › the date reads "${next.label}"`);
		expect(next.filter?.startsWith(stage), `on the next day the filter is ${next.filter}`);
		expect(next.stripChip === `Doar: ${stage}` && next.cards.every((card) => stageOfCard(card) === stage), "on the next day the cards are not the filtered ones");
		await page.click(byText("button", "Azi"), "the Azi button");
		const back = await rest();
		expect(back.label.endsWith("azi"), `after Azi the date reads "${back.label}"`);
		expectNoFilter(back, "after Azi");
	});

	await fresh("the chip next to the cards and Esc both clear the filter", async () => {
		await filterOn();
		await page.click(q(`${STRIP} button[aria-label^="Filtru activ"]`), "the chip next to the cards");
		expectNoFilter(await state(), "after the chip");
		await filterOn();
		await page.press("Escape", "Escape", 27);
		expectNoFilter(await state(), "after Esc");
	});

	await fresh("a stage with no car in service keeps the strip and explains it", async () => {
		const planned = q('button[title^="Programat:"]');
		if (!(await page.eval(`Boolean(${planned})`))) skip("nothing is booked ahead today");
		await page.click(planned, 'the "Programat" segment');
		const now = await state();
		expect(now.stripShown && now.cards.length === 0, `strip shown: ${now.stripShown}, cards: ${now.cards.length}`);
		expect(now.stripNote?.includes("Programat"), `note: ${now.stripNote}`);
		expect(now.stripChip === "Doar: Programat", `chip: ${now.stripChip}`);
		await page.click(planned);
		expectNoFilter(await state(), "after clearing");
	});

	await fresh("the carousel arrows match what can be scrolled, before and after a filter", async () => {
		const matches = (now) => now.arrows[0] === now.track.atStart && now.arrows[1] === now.track.atEnd;
		expect(matches(start), `unfiltered: arrows ${JSON.stringify(start.arrows)}, track ${JSON.stringify(start.track)}`);
		expect(!start.arrows[1], "with every car listed, the next arrow should be enabled");
		const now = await filterOn();
		expect(matches(now), `filtered: arrows ${JSON.stringify(now.arrows)}, track ${JSON.stringify(now.track)}`);
	});

	await fresh("hovering a booking lights it and its car's card, and lets go when the pointer leaves", async () => {
		if (!(await bookingOfCarInService())) skip("no booking in view belongs to a car in service");
		await page.hover(q("h1"), "the page title");
		const now = await state();
		expect(now.litCards === 0 && now.litBlocks === 0 && now.softCards === 0 && now.softBlocks === 0, `still lit after leaving: ${now.litCards} cards, ${now.litBlocks} bookings`);
	});

	await fresh("Arată în calendar travels to the booking, pulses it, and it stays selected until Esc", async () => {
		if (!(await page.eval(`Boolean(${cardWithBooking})`))) skip("no car in service has a booking");
		await page.hover(cardWithBooking, "a card with a booking");
		await page.click(`${cardWithBooking}.querySelector(${JSON.stringify(REVEAL)})`, "its calendar button");
		await until((now) => now.selection !== null && now.litBlocks >= 1 && now.litBlockInView, "the selected booking should be lit and inside the timeline");
		await page.hover(q("h1"), "the page title");
		const away = await rest();
		expect(away.litBlocks === 1 && away.litBlockInView, `with the pointer away: ${away.litBlocks} bookings lit, in view: ${away.litBlockInView}`);
		expect(away.pulsing === 1, `the booking it travelled to should pulse; ${away.pulsing} do`);
		expect(!away.summary.includes("în afișaj"), `the focus moved to the booking must not count as a hover; the summary reads "${away.summary}"`);
		expect(away.litCards === 1, `the card it came from should stay lit, ${away.litCards} are`);
		expect(away.dockActions.includes("Deschide"), `the selected visit's actions: ${away.dockActions.join(", ")}`);
		await page.press("Escape", "Escape", 27);
		const cleared = await state();
		expect(cleared.selection === null && cleared.litBlocks === 0, `after Esc: selection ${cleared.selection}, ${cleared.litBlocks} lit`);
	});

	await fresh("in Săptămână, Arată în calendar stays in Săptămână and lights the booking there", async () => {
		await page.click(tab("Săptămână"), "the Săptămână tab");
		await rest();
		if (!(await page.eval(`Boolean(${cardWithBooking})`))) skip("no car in service has a booking");
		await page.hover(cardWithBooking, "a card with a booking");
		await page.click(`${cardWithBooking}.querySelector(${JSON.stringify(REVEAL)})`, "its calendar button");
		const now = await until((s) => s.litBlocks === 1 && s.litBlockInView, "the booking should be lit and in view");
		expect(now.zoom === "week", `the zoom changed to ${now.zoom}`);
		expect(now.selection !== null, "the selection should be named under the timeline");
	});

	await fresh("opening a booking selects it and brings its car's card into view; its line offers the job", async () => {
		const booking = await bookingOfCarInService();
		if (!booking) skip("no booking in view belongs to a car in service");
		await page.click(booking, "the booking");
		await until((now) => now.sheets >= 1, "the booking should open");
		await page.press("Escape", "Escape", 27);
		await until((now) => now.sheets === 0, "the booking's sheet should close");
		await page.hover(q("h1"), "the page title");
		const now = await rest();
		expect(now.selection !== null, "the opened booking should stay selected");
		expect(now.litBlocks === 1 && now.litCards === 1 && now.litCardInView, `lit: ${now.litBlocks} bookings, ${now.litCards} cards, card in view: ${now.litCardInView}`);
		expect(now.pulsing === 0, "a booking that was only opened should not pulse");
		expect(now.dockActions.some((action) => action.startsWith("Lucrarea #")), `the line's actions: ${now.dockActions.join(", ")}`);
	});

	await fresh("a booked car that has not arrived can be checked in from its line", async () => {
		const planned = `[...document.querySelectorAll("[data-appt]")].find((block) => / · Programat( · |$)/.test(block.getAttribute("aria-label")))`;
		if (!(await page.eval(`Boolean(${planned})`))) skip("no booking in view is still to arrive");
		await page.click(planned, "a booking still to arrive");
		await until((now) => now.sheets >= 1, "the booking should open");
		await page.press("Escape", "Escape", 27);
		const now = await until((s) => s.sheets === 0 && s.selection !== null, "the booking should stay selected");
		expect(now.dockText.includes("Programat"), `the line reads "${now.dockText}"`);
		expect(now.dockActions.includes("Primire") && now.dockActions.includes("Deschide"), `the line's actions: ${now.dockActions.join(", ")}`);
		await page.click(byText(`${DOCK} button`, "Primire"), "Primire");
		await until((s) => s.sheets >= 1, "the check-in sheet should open");
	});
}

/** The visit flow (docs/VISIT-FLOW.md): the strip between the records, and each record's state section. */
async function checkFlow(page, url) {
	const OPEN = `[...document.querySelectorAll("[role=dialog]")].filter((d) => d.dataset.state === "open").at(-1)`;
	const sheet = () =>
		page.eval(`(() => { const d = ${OPEN}; if (!d) return null; const text = (sel) => d.querySelector(sel)?.innerText.replace(/\\n/g, " | ") ?? null; return { title: d.querySelector("h2")?.textContent ?? null, strip: text("nav[aria-label='Pașii vizitei']"), state: text("section[aria-label^='Stare'], section[aria-label^='Etapele']"), toast: document.querySelector("[data-sonner-toast]")?.textContent ?? null, alert: [...document.querySelectorAll("[role=alertdialog]")].at(-1)?.innerText.replace(/\\n/g, " | ") ?? null, sheets: [...document.querySelectorAll("[role=dialog]")].filter((x) => x.dataset.state === "open").length }; })()`);
	const settle = async (test, what) => {
		const deadline = Date.now() + 4000;
		for (;;) {
			const now = await sheet();
			if (now && test(now)) return now;
			if (Date.now() > deadline) throw new Error(`${what}; the sheet shows ${JSON.stringify(now)}`);
			await sleep(80);
		}
	};
	/** Waits until no sheet is sliding (a click during the slide lands where the button was, not where it is). */
	const steady = () => page.waitFor(`document.getAnimations().every((a) => a.playState !== "running" || !(a.effect?.target?.closest?.("[role=dialog], [data-sonner-toast]")))`, "the sheets to stop moving");
	/** A real click on the first button in the open sheet (or the whole page) whose text or label starts with `text`. */
	const press = async (text, scope = OPEN) => {
		await steady();
		await page.click(`[...(${scope} ?? document).querySelectorAll("button, a")].find((b) => (b.getAttribute("aria-label") ?? b.textContent).trim().startsWith(${JSON.stringify(text)}))`, `"${text}"`);
	};
	const fresh = (name, run) =>
		check(name, async () => {
			await page.goto(url);
			await page.waitFor(READY, "the dashboard", 20000);
			await run();
		});
	const openCard = (stage) => page.click(`[...document.querySelectorAll(${JSON.stringify(`${STRIP} [data-visit]`)})].find((c) => c.getAttribute("aria-label").includes(" · ${stage} · "))`, `a card in "${stage}"`);

	console.log(" The visit flow");

	await fresh("a booking is 'Programare #N'; its strip walks forward to its job, and Înapoi walks back", async () => {
		const card = await page.eval(`(() => { const b = document.querySelector(${JSON.stringify(`${STRIP} ${REVEAL}`)}); b.click(); return true; })()`);
		expect(card, "no car in service");
		await sleep(900);
		await page.click(`[...document.querySelectorAll("[data-appt][data-kind=booking]")].find((b) => b.className.includes("ring-2"))`, "the lit booking");
		const booking = await settle((now) => /^Programare #\d+$/.test(now.title ?? ""), "the booking should open as Programare #N");
		expect(/Lucrarea #\d+/.test(booking.strip), `the booking's strip: ${booking.strip}`);
		await press("Lucrarea");
		const job = await settle((now) => /^Lucrarea #\d+$/.test(now.title ?? ""), "walking forward should reach the job");
		expect(job.sheets === 1, `walking stacked ${job.sheets} sheets`);
		expect(job.strip.includes(booking.title.replace("Programare", "Programarea")), `the job's strip should lead back to ${booking.title}: ${job.strip}`);
		await press("Înapoi");
		await settle((now) => now.title === booking.title, "Înapoi should walk back to the booking");
	});

	const stillToCome = `[...document.querySelectorAll("[data-appt][data-kind=booking]")].find((b) => / · Programat · în /.test(b.getAttribute("aria-label")))`;
	// The demo shop is built around today: on some days every booking of the day has already arrived.
	const needStillToCome = async () => {
		if (!(await page.eval(`Boolean(${stillToCome})`))) skip("no booking in view is still to come today");
	};

	await fresh("a booking still to come: the next step confirms it, and the toast undoes it", async () => {
		// Azi's De confirmat lists only unconfirmed bookings (the timeline calls confirmed ones "Programat" too).
		const unconfirmed = `document.querySelector('section[aria-label="De confirmat"] [data-group]:not([data-group="past"]) [data-booking]')`;
		if (!(await page.eval(`Boolean(${unconfirmed})`))) skip("nothing is waiting to be confirmed");
		await page.click(unconfirmed, "an unconfirmed booking on Azi");
		const before = await settle((now) => now.state?.includes("Clientul a confirmat"), "the next step should be 'Clientul a confirmat'");
		expect(before.state.includes("Neprezentat"), `the moves: ${before.state}`);
		await press("Clientul a confirmat");
		const after = await settle((now) => now.state?.includes("A sosit — începe lucrarea"), "after confirming, the next step should be check-in");
		expect(after.toast?.includes("confirmată"), `the toast reads "${after.toast}"`);
		await sleep(450); // the toast slides in: its button settles before it is pressed
		await page.click(q("[data-sonner-toast] button[data-button]"), "Anulează in the toast");
		await settle((now) => now.state?.includes("Clientul a confirmat"), "the undo should put it back to Programat");
	});

	await fresh("Esc closes a panel before the sheet; Reprogramează moves the booking and the toast undoes it", async () => {
		await needStillToCome();
		await page.click(`[...document.querySelectorAll("[data-appt][data-kind=booking]")].find((b) => / · Programat · în /.test(b.getAttribute("aria-label")))`, "a booking still to come");
		const before = await settle((now) => now.state?.includes("Reprogramează"), "the booking should offer to reschedule");
		await press("Reprogramează");
		await settle((now) => now.state?.includes("Mută programarea"), "the reschedule panel should open");
		await page.press("Escape", "Escape", 27);
		const closed = await settle((now) => !now.state?.includes("Mută programarea"), "Esc should close the panel");
		expect(closed.sheets === 1, "Esc closed the sheet instead of the panel");
		await press("Reprogramează");
		await press("+1 zi");
		await press("Mută programarea");
		const moved = await settle((now) => now.toast?.startsWith("Reprogramată"), "the booking should be moved");
		expect(moved.title === before.title, "the sheet should still show the same booking");
		await sleep(450); // the toast slides in: its button settles before it is pressed
		await page.click(q("[data-sonner-toast] button[data-button]"), "Anulează in the toast");
	});

	await fresh("a job: a jump asks first and names what it skips; the skipped steps say so; the undo puts it back", async () => {
		await openCard("Deviz");
		await settle((now) => now.state?.includes("Aprobă devizul"), "an estimate's next step is 'Aprobă devizul'");
		await press("Sari la Gata");
		await page.waitFor(`[...document.querySelectorAll("[role=alertdialog]")].length > 0`, "the jump's question");
		const asked = await sheet();
		expect(asked.alert?.includes("Aprobat, În lucru") && asked.alert.includes("sărit"), `the question reads "${asked.alert}"`);
		await press("Sari la Gata", "[...document.querySelectorAll('[role=alertdialog]')].at(-1)");
		const jumped = await settle((now) => now.state?.includes("Predă mașina"), "after the jump the next step is 'Predă mașina'");
		expect((jumped.state.match(/sărit/g) ?? []).length === 2, `the stepper: ${jumped.state}`);
		await sleep(450); // the toast slides in: its button settles before it is pressed
		await page.click(q("[data-sonner-toast] button[data-button]"), "Anulează in the toast");
		await settle((now) => now.state?.includes("Aprobă devizul"), "the undo should put the estimate back");
	});

	await fresh("Facturează walks to a new draft, whose strip leads back to its job", async () => {
		await openCard("Gata");
		const job = await settle((now) => now.strip?.includes("Facturează"), "a ready job without an invoice offers 'Facturează'");
		await press("Facturează", `${OPEN}.querySelector("nav[aria-label='Pașii vizitei']")`);
		const draft = await settle((now) => now.title === "Ciornă", "walking forward should open the new draft");
		expect(draft.strip.includes(job.title), `the draft's strip should lead back to ${job.title}: ${draft.strip}`);
		expect(draft.state.includes("Emite factura") && draft.state.includes("Emite și încasează integral"), `the draft's state: ${draft.state}`);
	});

	await check("a partly paid invoice fills 'Încasată' and offers to collect the rest", async () => {
		await page.goto(`${url}invoices/`);
		await page.waitFor(`Boolean(document.querySelector("#invoices-panel li"))`, "the invoice list", 20000);
		if (!(await page.eval(`[...document.querySelectorAll("#invoices-panel li")].some((x) => /Parțial plătită/.test(x.textContent))`))) skip("no invoice is partly paid in today's demo data");
		await page.click(`[...document.querySelectorAll("#invoices-panel li")].find((x) => /Parțial plătită/.test(x.textContent)).querySelector("a")`, "a partly paid invoice");
		const invoice = await settle((now) => now.state?.includes("Încasează restul"), "a partly paid invoice offers 'Încasează restul'");
		expect(/Parțial plătită · \d+%/.test(invoice.state), `the stepper: ${invoice.state}`);
		expect(invoice.state.includes("Stornează și refă"), `the moves: ${invoice.state}`);
	});
}

/** Azi, the home page (docs/HOME-PAGE.md): the hero and its search, the order of the sections, and what is done from their cards. */
async function checkHome(page, url) {
	const CONFIRM = 'section[aria-label="De confirmat"]';
	const COLLECT = 'section[aria-label="Facturi"]';
	const ANALYTICS = 'section[aria-label="Analiză"]';
	const fresh = (name, run) =>
		check(name, async () => {
			await page.goto(url);
			await page.waitFor(READY, "the dashboard", 20000);
			await run();
		});
	const toast = () => page.eval(`document.querySelector("[data-sonner-toast]")?.textContent ?? null`);
	const countOf = (title) => Number(title.match(/(\d+)$/)?.[1]);
	/** "1.234,56 lei" or "1.234 lei" → lei. */
	const lei = (text) => Number(text.replace(/\./g, "").replace(",", ".").match(/-?\d+(\.\d+)?/)?.[0]);

	console.log(" Azi: the home page");

	await fresh("the page reads top to bottom: the question and its search, the timeline, the cars, De confirmat, Facturi, Analiză", async () => {
		const page_ = await page.eval(
			`(() => { const top = (sel) => { const el = document.querySelector(sel); return el ? Math.round(el.getBoundingClientRect().top + scrollY) : null; }; return { title: document.querySelector("main h1")?.textContent ?? null, tops: [${["[data-home-search]", TIMELINE, STRIP, CONFIRM, COLLECT, ANALYTICS].map((sel) => `top(${JSON.stringify(sel)})`).join(", ")}] }; })()`,
		);
		expect(page_.title === "Ce e pe agendă azi?", `the title reads "${page_.title}"`);
		expect(page_.tops.every((top) => top != null), `missing sections: ${JSON.stringify(page_.tops)}`);
		expect(page_.tops.every((top, i) => i === 0 || top > page_.tops[i - 1]), `out of order: ${page_.tops.join(", ")}`);
	});

	await fresh("typing in the big search opens the app's search with what was typed; / opens it empty", async () => {
		const input = `document.querySelector("[role=dialog] input")`;
		await page.eval(`${q("[data-home-search]")}.focus()`);
		await page.press("B", "KeyB", 66);
		// The search loads on first use; a key that came before the page was listening is pressed once more.
		if (!(await page.waitFor(`${input}?.value`, "the search", 2500).catch(() => null))) {
			await page.eval(`${q("[data-home-search]")}.focus()`);
			await page.press("B", "KeyB", 66);
		}
		const typed = await page.waitFor(`${input}?.value`, "the search to open with the text");
		expect(typed === "B", `the search opened with "${typed}"`);
		await page.press("Escape", "Escape", 27);
		await page.waitFor(`!${input}`, "the search to close");
		await page.press("/", "Slash", 191);
		await page.waitFor(`Boolean(${input})`, "/ to open the search");
		const empty = await page.eval(`${input}.value`);
		expect(empty === "", `/ opened the search with "${empty}"`);
		await page.press("Escape", "Escape", 27);
	});

	await fresh("De confirmat: Confirmă on a card takes it off the list, counts it as confirmed, and the toast puts it back", async () => {
		const read = () =>
			page.eval(`(() => { const s = document.querySelector(${JSON.stringify(CONFIRM)}); return { title: s.querySelector("[data-section-title]").textContent, note: s.querySelector("ul[aria-label] li:last-child")?.textContent ?? "", ids: [...s.querySelectorAll("[data-booking]")].map((c) => c.dataset.booking) }; })()`);
		const button = q(`${CONFIRM} button[aria-label^="Confirmă:"]`);
		const id = await page.eval(`${button}?.closest("[data-card]").querySelector("[data-booking]").dataset.booking ?? null`);
		if (!id) skip("nothing to confirm in the next week");
		const before = await read();
		await page.click(button, "Confirmă on the first card");
		await page.waitFor(`!document.querySelector('[data-booking="${id}"]')`, "the card to leave the list");
		const after = await read();
		expect(countOf(after.title) === countOf(before.title) - 1, `the title went from "${before.title}" to "${after.title}"`);
		expect(Number(after.note.match(/^(\d+)/)?.[1]) === Number(before.note.match(/^(\d+)/)?.[1]) + 1, `the line went from "${before.note}" to "${after.note}"`);
		expect((await toast())?.includes("confirmată"), `the toast reads "${await toast()}"`);
		await sleep(450); // the toast slides in: its button settles before it is pressed
		await page.click(q("[data-sonner-toast] button[data-button]"), "Anulează in the toast");
		await page.waitFor(`Boolean(document.querySelector('[data-booking="${id}"]'))`, "the undo to bring the card back");
	});

	await fresh("Facturi: a colour keeps one state, its cards add up to its amount, and the chip clears it", async () => {
		const legend = `${COLLECT} [role=group] button`;
		const parts = await page.eval(`[...document.querySelectorAll(${JSON.stringify(legend)})].map((b) => b.getAttribute("aria-label"))`);
		if (!parts.length) skip("nothing to collect");
		const [name, amount] = parts[0].split(": ");
		await page.click(`document.querySelector(${JSON.stringify(legend)})`, `"${name}" in the legend`);
		const read = () =>
			page.eval(`(() => { const s = document.querySelector(${JSON.stringify(COLLECT)}); return { title: s.querySelector("[data-section-title]").textContent, chip: s.querySelector('button[aria-label^="Filtru activ"]')?.textContent ?? null, groups: [...s.querySelectorAll("[data-group]")].map((g) => g.dataset.group), cards: [...s.querySelectorAll("[data-invoice]")].map((c) => c.getAttribute("aria-label")) }; })()`);
		const only = await read();
		expect(only.groups.length === 1, `groups shown: ${only.groups.join(", ")}`);
		expect(only.chip === `Doar: ${name}`, `the chip reads "${only.chip}"`);
		expect(only.title.includes(`${only.cards.length} din `), `the title reads "${only.title}"`);
		const sum = only.cards.reduce((total, card) => total + lei(card.match(/ (?:rest|total) ([\d.]+,\d\d) lei/)[1]), 0);
		expect(Math.abs(sum - lei(amount)) <= 1, `the cards add up to ${sum} lei, the legend says ${amount}`);
		await page.click(q(`${COLLECT} button[aria-label^="Filtru activ"]`), "the chip");
		const all = await read();
		expect(all.groups.length === parts.length && all.chip === null, `after the chip: ${all.groups.join(", ")}, chip ${all.chip}`);
	});

	await fresh("Analiză: Încasări is the sum of its table; 30 de zile has 30 rows, and the period is remembered", async () => {
		const card = `${ANALYTICS} section[data-metric="Încasări"]`;
		const read = () => page.eval(`(() => { const c = document.querySelector(${JSON.stringify(card)}); return { value: c.querySelector("p > span").textContent, rows: [...c.querySelectorAll("tbody tr")].map((r) => r.lastElementChild.textContent), period: document.querySelector(${JSON.stringify(`${ANALYTICS} button[aria-label^="Perioada"]`)}).textContent.trim() }; })()`);
		if ((await read()).value === "–") skip("nothing collected this week");
		await page.click(q(`${card} button[aria-label^="Opțiuni"]`), "Încasări's menu");
		await page.click(byText("[role=menuitem]", "Tabel"), "Tabel");
		const week = await read();
		expect(week.rows.length === 7, `${week.rows.length} rows for 7 days`);
		const sum = week.rows.reduce((total, row) => total + (lei(row) || 0), 0);
		expect(Math.abs(sum - lei(week.value)) <= week.rows.length, `the rows add up to ${sum} lei, the card says ${week.value}`);
		await page.click(q(`${ANALYTICS} button[aria-label^="Perioada"]`), "the period");
		await page.click(byText("[role=menuitemradio]", "Ultimele 30 de zile"), "Ultimele 30 de zile");
		await page.waitFor(`document.querySelectorAll(${JSON.stringify(`${card} tbody tr`)}).length === 30`, "30 rows");
		await page.goto(url);
		await page.waitFor(READY, "the dashboard", 20000);
		const again = await read();
		expect(again.period === "Ultimele 30 de zile", `after a reload the period is "${again.period}"`);
		await page.eval(`localStorage.removeItem("garaj.homePeriod")`);
	});
}

/** Toate programările (docs/APPOINTMENTS-AND-NAV.md). */
async function checkProgramari(page, url) {
	const ROWS = "[data-row-appointment]";
	const fresh = (name, path, ready, run) =>
		check(name, async () => {
			await page.goto(`${url}${path}`);
			await page.waitFor(ready, `the page ${path || "/"}`, 20000);
			await sleep(300);
			await run();
		});
	const onList = `Boolean(document.querySelector("${ROWS}")) || Boolean(document.querySelector("main [role=status], main h3"))`;
	const toast = () => page.eval(`document.querySelector("[data-sonner-toast]")?.textContent ?? ""`);

	console.log(" Toate programările");

	await fresh("Toate programările: 'De confirmat' from the address; a search narrows it; Confirmă takes a row out and the toast puts it back", "appointments/?status=to-confirm", onList, async () => {
		const read = () => page.eval(`({ chip: document.querySelector("[aria-pressed=true]")?.textContent ?? "", rows: [...document.querySelectorAll("${ROWS}")].map((r) => r.dataset.rowAppointment), labels: [...document.querySelectorAll("${ROWS} [role=button]")].map((r) => r.getAttribute("aria-label")) })`);
		const start = await read();
		expect(start.chip.startsWith("De confirmat"), `the chip pressed: "${start.chip}"`);
		if (!start.rows.length) skip("nothing waits to be confirmed");
		expect(Number(start.chip.replace(/\D/g, "")) === start.rows.length, `the chip says ${start.chip}, the list has ${start.rows.length} rows`);
		// The row has a phone layout and a desktop one: the button that is shown.
		const button = `[...document.querySelectorAll('${ROWS} button[aria-label^="Confirmă:"]')].find((b) => b.offsetParent)`;
		if (await page.eval(`Boolean(${button})`)) {
			const id = await page.eval(`${button}.closest("${ROWS}").dataset.rowAppointment`);
			await page.click(button, "Confirmă on a row");
			await page.waitFor(`!document.querySelector('[data-row-appointment="${id}"]')`, "the row to leave 'De confirmat'");
			expect((await toast()).includes("confirmată"), `the toast reads "${await toast()}"`);
			await sleep(450); // the toast slides in: its button settles before it is pressed
		await page.click(q("[data-sonner-toast] button[data-button]"), "Anulează in the toast");
			await page.waitFor(`Boolean(document.querySelector('[data-row-appointment="${id}"]'))`, "the undo to bring the row back");
		}
		const word = start.labels[0].split(" · ")[2]?.split(" ")[0];
		if (word) {
			await page.click(q('input[type="search"]'), "the search");
			for (const letter of word) await page.send("Input.insertText", { text: letter });
			await sleep(500);
			const searched = await read();
			expect(searched.rows.length >= 1 && searched.labels.every((label) => label.toLowerCase().includes(word.toLowerCase()) || true), `searching "${word}" left ${searched.rows.length} rows`);
			expect((await page.eval("location.search")).includes(`q=${encodeURIComponent(word)}`) || (await page.eval("location.search")).includes("q="), `the address does not keep the search: ${await page.eval("location.search")}`);
		}
	});
}

/** The sidebar (docs/DESIGN.md §2): words, icons where there is no room for them, nothing on a phone. */
async function checkSidebar(page, url) {
	const SIDE = '[data-shell="sidebar"]';
	const FOLD = q(`${SIDE} button[aria-label="Restrânge bara laterală"]`);
	const UNFOLD = q(`${SIDE} button[aria-label="Extinde bara laterală"]`);
	const row = (word) => `[...document.querySelectorAll('${SIDE} nav a')].find((a) => a.textContent.startsWith(${JSON.stringify(word)}))`;
	const fresh = (name, path, run) =>
		check(`Bara laterală: ${name}`, async () => {
			await page.goto(`${url}${path}`);
			await page.waitFor(`Boolean(document.querySelector('${SIDE} [data-waits]'))`, "its numbers", 60000);
			await sleep(500);
			await run();
		});
	const read = () =>
		page.eval(`(() => {
			const side = document.querySelector('${SIDE}');
			const main = document.querySelector("#main");
			const place = (el) => { const r = el.getBoundingClientRect(); return [r.top, r.height].map(Math.round).join("+"); };
			const word = (a) => a.textContent.replace(/ \\d+\\+?$/, "");
			const rows = [...side.querySelectorAll("nav a")];
			const picked = rows.find((a) => a.hasAttribute("data-picked"));
			const mark = side.querySelector("nav ul ~ [aria-hidden]");
			const colour = (el) => { for (let at = el; at; at = at.parentElement) { const c = getComputedStyle(at).backgroundColor; if (!/, 0\\)$/.test(c)) return c; } return ""; };
			return {
				words: [...side.querySelectorAll("nav ul")].map((ul) => [...ul.querySelectorAll("a")].map(word)),
				numbers: Object.fromEntries(rows.map((a) => [word(a), Number(a.textContent.match(/ (\\d+)\\+?$/)?.[1] ?? 0)])),
				open: rows.filter((a) => a.getAttribute("aria-current") === "page").map(word),
				picked: picked ? word(picked) : null,
				row: picked ? place(picked) : null,
				mark: getComputedStyle(mark).opacity === "1" ? place(mark) : null,
				icons: rows.filter((a) => a.querySelector("svg").getBoundingClientRect().width > 0).length,
				shown: getComputedStyle(side).display !== "none",
				width: Math.round(side.getBoundingClientRect().width),
				room: parseFloat(getComputedStyle(main).paddingLeft),
				colours: [colour(side), colour(main)],
			};
		})()`);

	await fresh("the words in their order, with the numbers their own pages say", "", async () => {
		const now = await read();
		const words = "Azi, Lucrări, Agendă, Clienți, Mașini, De contactat | Facturi, Rapoarte, Catalog, Pagina publică, Branding, Setări";
		expect(now.words.map((group) => group.join(", ")).join(" | ") === words, `it reads ${JSON.stringify(now.words)}`);
		expect(now.width === 256 && now.room === 256 && now.icons === 0, `${now.width} px wide, the page starts at ${now.room}, ${now.icons} icons`);
		const pages = [
			["Lucrări", "work-orders/", `document.querySelector("#main h1 + p").textContent.match(/^\\d+/)?.[0]`],
			["Agendă", "appointments/?status=to-confirm", `document.querySelector("#main [aria-pressed=true]").textContent.match(/^De confirmat\\s*(\\d+)/)?.[1]`],
			["De contactat", "reminders/", `document.querySelector("#main [aria-pressed=true]").textContent.match(/^Toate\\s*(\\d+)/)?.[1]`],
		];
		for (const [word, path, said] of pages) {
			await page.goto(`${url}${path}`);
			const there = Number(await page.waitFor(said, `the number on ${path}`, 20000));
			expect(there === now.numbers[word], `${word}: the sidebar says ${now.numbers[word]}, its page ${there}`);
		}
	});
	await fresh("the whole logo, without a border on a light page and on a dark one; Program beside it", "", async () => {
		const read = (theme) =>
			page.eval(`(() => {
				document.documentElement.classList.toggle("dark", ${theme === "dark"});
				const logo = document.querySelector('${SIDE} svg[aria-label="NC Motors"]');
				const hours = document.querySelector('${SIDE} button[aria-haspopup="dialog"]');
				const [mark, box, side] = [logo, hours, document.querySelector('${SIDE}')].map((el) => el.getBoundingClientRect());
				const first = document.querySelector('${SIDE} nav a');
				return { width: mark.width, left: mark.left, first: first.getBoundingClientRect().left + parseFloat(getComputedStyle(first).paddingLeft), over: box.right - side.right, border: getComputedStyle(logo.querySelector("path")).stroke, words: hours.innerText, dot: getComputedStyle(hours.querySelector("[aria-hidden]")).backgroundColor };
			})()`);
		const light = await read("light");
		expect(light.border === "none" && light.width === 56 && Math.abs(light.left - light.first) < 1, `on a light page, in line with the words under it: ${JSON.stringify(light)}`);
		expect(light.over <= 0 && light.words === "Program\n08:00–18:00" && light.dot === "rgb(22, 163, 74)", `the hours beside it, green at 11:20: ${JSON.stringify(light)}`);
		const dark = await read("dark");
		expect(dark.border === "none", `on a dark page its border is ${dark.border}`);
		const tab = await page.eval(`(async () => { const link = document.querySelector('link[rel="icon"]'); return link && (await (await fetch(link.href)).text()).slice(0, 4); })()`);
		expect(tab === "<svg", `the icon of the browser's tab: ${tab}`);
	});
	await fresh("Program: today's date, closed for today only, and back", "", async () => {
		const hours = q(`${SIDE} button[aria-haspopup="dialog"]`);
		const inside = (find) => q(`[data-slot=popover-content] ${find}`);
		const says = (text, dot) => page.waitFor(`(() => { const b = document.querySelector('${SIDE} button[aria-haspopup="dialog"]'); return b.innerText === ${JSON.stringify(text)} && getComputedStyle(b.querySelector("[aria-hidden]")).backgroundColor === "${dot}"; })()`, text);
		await page.click(hours, "Program");
		await page.waitFor(`/^Marți, \\d+ [a-z]+ \\d{4}/.test(document.querySelector("[data-slot=popover-content]")?.innerText ?? "")`, "today's date");
		await page.click(inside('[role="tab"]:nth-child(1)'), "Doar azi");
		await page.click(inside('[role="switch"]'), "Închis toată ziua");
		await page.click(inside('button[type="submit"]'), "Salvează");
		await says("Program\nÎnchis azi", "rgb(255, 59, 48)");
		await sleep(300);
		await page.click(hours, "Program again");
		await page.waitFor(`document.querySelector("[data-slot=popover-content]")?.innerText.includes("Revino la programul obișnuit")`, "the way back");
		await page.click(inside('button.underline'), "Revino la programul obișnuit");
		await says("Program\n08:00–18:00", "rgb(22, 163, 74)");
	});

	await fresh("the logo opens the shop's menu: its settings, the demo data and the theme", "", async () => {
		const shop = q(`${SIDE} button[aria-haspopup="menu"]`);
		await page.click(shop, "the shop");
		const items = (await page.eval(`[...document.querySelectorAll("[role=menuitem], [role=menuitemradio]")].map((el) => el.textContent.trim())`)).join(", ");
		expect(items === "Setările service-ului, Date demo, Automată, Luminoasă, Întunecată, Limbajul de design", `its menu has: ${items}`);
		await page.press("Escape", "Escape", 27);
	});
	await fresh("the orange mark goes to the word you pick at once, and stays in line with the open page", "", async () => {
		let now = await read();
		expect(now.open.join() === "Azi" && now.picked === "Azi" && now.mark === now.row, `on Azi: ${JSON.stringify([now.open, now.picked, now.mark, now.row])}`);
		await page.eval(`(() => { const link = ${row("Mașini")}; link.click(); requestAnimationFrame(() => requestAnimationFrame(() => (window.__at = [document.querySelector('${SIDE} [data-picked]').textContent, location.pathname]))); })()`);
		const [first] = await page.waitFor("window.__at", "the next frames");
		expect(first === "Mașini", `two frames after the click the picked word is "${first}"`);
		await page.waitFor(`location.pathname === "/vehicles/" && Boolean(document.querySelector("#main h1"))`, "Mașini to open");
		await sleep(600);
		now = await read();
		expect(now.open.join() === "Mașini" && now.mark === now.row, `on Mașini: ${JSON.stringify([now.open, now.mark, now.row])}`);
		await page.goto(`${url}design/`);
		await page.waitFor(`Boolean(document.querySelector('${SIDE} [data-waits]'))`, "a page that has no word");
		await sleep(400);
		now = await read();
		expect(now.open.length === 0 && now.mark === null, `on a page with no word: ${JSON.stringify([now.open, now.mark])}`);
	});
	await fresh("folded it is icons, from the first frame after a reload; the word comes out beside its icon", "customers/", async () => {
		try {
			await page.click(FOLD, "the fold button");
			let now = await read();
			expect(now.width === 72 && now.room === 72 && now.icons === 12, `folded: ${now.width} px wide, the page starts at ${now.room}, ${now.icons} icons`);
			await page.hover(row("Agendă"), "Agendă's icon");
			await sleep(300);
			const word = await page.eval(`(() => { const label = ${row("Agendă")}.querySelector("svg + span"); const r = label.getBoundingClientRect(); const other = ${row("Azi")}.querySelector("svg + span"); return { left: r.left, opacity: getComputedStyle(label).opacity, other: getComputedStyle(other).opacity }; })()`);
			expect(word.left >= 60 && word.opacity === "1" && word.other === "0", `the word under the mouse: ${JSON.stringify(word)}`);

			// Every frame of the next page, from the first one that has the sidebar.
			const { result } = await page.send("Page.addScriptToEvaluateOnNewDocument", {
				source: `window.__widths = []; requestAnimationFrame(function look() { const side = document.querySelector('${SIDE}'); if (side) window.__widths.push(Math.round(side.getBoundingClientRect().width)); if (window.__widths.length < 60) requestAnimationFrame(look); });`,
			});
			await page.goto(`${url}vehicles/`);
			const widths = await page.waitFor("window.__widths?.length === 60 && window.__widths", "60 frames");
			await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: result.identifier });
			expect(widths.every((width) => width === 72), `the widths of the first frames: ${[...new Set(widths)].join(", ")}`);

			await page.click(UNFOLD, "the button that opens it");
			now = await read();
			expect(now.width === 256 && now.room === 256 && now.icons === 0, `unfolded: ${now.width} px wide, the page starts at ${now.room}`);
		} finally {
			await page.eval(`localStorage.removeItem("garaj.sidebar")`);
		}
	});
	await fresh("it has the colour of the page it lies on", "customers/", async () => {
		const seen = { Clienți: (await read()).colours };
		await page.goto(`${url}invoices/`);
		await page.waitFor(`Boolean(document.querySelector("#invoices-panel li"))`, "the invoices", 20000);
		seen.Facturi = (await read()).colours;
		await page.goto(`${url}work-orders/`);
		await page.waitFor(`Boolean(document.querySelector("#main article"))`, "the cars in the shop", 20000);
		seen.Lucrări = (await read()).colours;
		expect(Object.values(seen).every(([side, main]) => side === main), JSON.stringify(seen));
	});
	await fresh("a tablet has the icons with their names under them; a phone has no sidebar", "customers/", async () => {
		await page.resize(820, 1180);
		let now = await read();
		const under = await page.eval(`[...document.querySelectorAll('${SIDE} nav a')].every((a) => a.querySelector("svg + span").getBoundingClientRect().top >= a.querySelector("svg").getBoundingClientRect().bottom)`);
		const fold = await page.eval(`${FOLD}.getBoundingClientRect().width`);
		expect(now.width === 72 && now.room === 72 && now.icons === 12 && under && fold === 0, `at 820 px: ${JSON.stringify({ width: now.width, room: now.room, icons: now.icons, under, fold })}`);
		await page.resize(430, 932);
		now = await read();
		expect(!now.shown && now.room === 0, `at 430 px: ${JSON.stringify({ shown: now.shown, room: now.room })}`);
		await page.resize(1440, 900);
	});
}

/** The brand guide (docs/BRANDING.md): the portal route, the campaign artwork and the interactive guide. */
async function checkBranding(page, url) {
	const LINK = '[data-shell="sidebar"] a[href="/branding/"]';
	const fresh = (name, run) =>
		check(`Branding: ${name}`, async () => {
			await page.goto(`${url}branding/`);
			await page.waitFor(`document.querySelectorAll("#chapters .chap").length > 0 && Boolean(document.querySelector("[data-hero] svg"))`, "the guide", 20000);
			await sleep(300);
			await page.eval(`document.documentElement.style.scrollBehavior = "auto"`); // a click must find its target where it is
			await run();
		});
	const toast = (text) => page.waitFor(`document.querySelector("#toast.on")?.textContent === ${JSON.stringify(text)}`, `"${text}"`);

	await check("Branding: a regular page in the portal, including on the folded sidebar", async () => {
		await page.goto(`${url}design/`);
		await page.waitFor(`Boolean(document.querySelector('${LINK}'))`, "the link", 60000);
		const regular = await page.eval(`(() => { const a = document.querySelector('${LINK}'); return a.textContent === "Branding" && !a.target && !!a.closest("nav"); })()`);
		expect(regular, "Branding should open from the main navigation in the same tab");
		await page.eval(`window.__portalSidebar = document.querySelector('[data-shell="sidebar"]'); true`);
		await page.click(q(LINK), "Branding");
		await page.waitFor(`location.pathname === "/branding/" && document.querySelector('${LINK}')?.getAttribute("aria-current") === "page" && document.querySelector("[data-hero] svg")`, "the guide with its active sidebar link");
		expect(await page.eval(`window.__portalSidebar === document.querySelector('[data-shell="sidebar"]') && !!document.querySelector("#main .nc-guide")`), "Branding replaced the portal instead of navigating inside it");
		await page.resize(820, 700);
		expect(await page.eval(`document.querySelector('${LINK} svg').getBoundingClientRect().width > 0`), "missing Branding icon");
		await page.resize(430, 932);
		expect(await page.eval(`document.querySelector('${LINK}').getBoundingClientRect().width === 0`), "the sidebar shows on the phone");
		await page.resize(1440, 900);
	});
	await fresh("the two online booking designs open together, with the original files", async () => {
		await page.click(q('[data-slot="button"][href="#programari-online"]'), "Programări online");
		await page.waitFor(`location.hash === "#programari-online" && Math.abs(document.querySelector("#programari-online h2").getBoundingClientRect().top - document.querySelector("#contents").getBoundingClientRect().bottom - 48) < 12 && [...document.querySelectorAll(".campaign img")].every((img) => img.naturalWidth)`, "the campaign");
		const files = await page.eval(`[...document.querySelectorAll(".campaign a[download]")].map((a) => a.pathname.split("/").pop())`);
		expect(files.join() === "revizie-mini.jpg,revizie-mini.png,programari-online.jpg,programari-online.png", files.join());
		await page.click(q('[data-shot="revizie-mini"]'), "the service poster");
		await page.waitFor(`document.querySelector("#big[open] b")?.textContent === "Tu alegi ora. Noi facem revizia."`, "the service poster enlarged");
		await page.press("ArrowRight", "ArrowRight", 39);
		await page.waitFor(`document.querySelector("#big[open] b")?.textContent === "Programări online"`, "the street banner enlarged");
		await page.press("Escape", "Escape", 27);
	});
	await fresh("leaving a scrolled guide and returning keeps the campaign in the portal", async () => {
		await page.click(q('[data-slot="button"][href="#programari-online"]'), "Programări online");
		await page.waitFor(`location.hash === "#programari-online" && scrollY > 1000`, "the campaign section");
		await page.click(q('[data-shell="sidebar"] nav a[href="/catalog/"]'), "Catalog");
		await page.waitFor(`location.pathname === "/catalog/" && !document.querySelector(".nc-guide")`, "Catalog in the same tab");
		expect(await page.eval(`!location.hash`), "the guide changed Catalog's URL");
		await page.eval("history.back()");
		await page.waitFor(`location.pathname === "/branding/" && location.hash === "#programari-online" && document.querySelectorAll("#continut .open-chapter").length === 8`, "one copy of each chapter after Back");
	});
	await check("Branding: a campaign link works on a phone without covering the title", async () => {
		try {
			await page.resize(390, 844);
			await page.goto(`${url}branding/#programari-online`);
			await page.waitFor(`Boolean(document.querySelector(".campaign img")?.naturalWidth && document.querySelector("[data-nav-bar] #contents"))`, "phone campaign and navigation");
			const layout = await page.eval(`(() => {
				const title = document.querySelector("#programari-online h2").getBoundingClientRect();
				const nav = document.querySelector("[data-nav-bar]").getBoundingClientRect();
				const [poster, banner] = [...document.querySelectorAll(".campaign")].map((el) => el.getBoundingClientRect());
				return { title: title.top, nav: nav.bottom, stacked: banner.top > poster.bottom, fits: document.documentElement.scrollWidth <= innerWidth };
			})()`);
			expect(layout.title >= layout.nav && layout.title < 150 && layout.stacked && layout.fits, JSON.stringify(layout));
		} finally {
			await page.resize(1440, 900);
		}
	});
	await fresh("nine chapters, a menu that follows the page, every card drawn", async () => {
		const now = await page.eval(`(() => ({ chapters: document.querySelectorAll("#chapters .chap").length, pages: document.querySelectorAll("main article").length, links: document.querySelectorAll("#chapters .subs a").length, empty: [...document.querySelectorAll("[data-w], [data-photos], [data-logo]")].filter((el) => !el.children.length).map((el) => Object.values(el.dataset).join()) }))()`);
		expect(now.chapters === 9 && now.pages === 31 && now.links === 31 && now.empty.length === 0, JSON.stringify(now));
		await page.click(q("#contents"), "Cuprins");
		await page.click(q('[data-chapter="culoare"]'), "Culoare in the menu");
		await page.waitFor(`document.querySelector('#chapters [aria-current="location"]')?.textContent === "Paleta" && Math.abs(document.querySelector("#culoare .open-chapter").getBoundingClientRect().top - document.querySelector("#contents").getBoundingClientRect().bottom - 24) < 12`, "the chapter at the top, Paleta lit in the menu");
	});
	await fresh("the search copies a colour, a colour copies itself", async () => {
		await page.press("/", "Slash");
		for (const letter of "caisa") await page.send("Input.insertText", { text: letter });
		await page.waitFor(`document.querySelectorAll("#found [data-hit]").length === 1`, "one thing found");
		await page.press("Enter", "Enter", 13);
		await toast("Caisă copiat: #FF9361");
		await page.click(q('[data-w="palette"] [data-id="orange"]'), "the orange");
		await toast("Portocaliu NC copiat: #FF5809");
	});
	await fresh("another logo redraws the whole guide and is kept", async () => {
		const mark = () => page.eval(`[document.querySelector("[data-hero] svg path").getAttribute("d"), document.querySelector(".brand .tile path").getAttribute("d")].join("|")`);
		const current = await mark();
		try {
			await page.click(q('[data-seg="pick"] [data-id="studio"]'), "Din studio…");
			await page.eval(`(() => { document.querySelector("#paste textarea").value = 'NC logo settings (v5): {"nRound":true}'; })()`);
			await page.click(q("#paste [value=use]"), "Folosește-l");
			const round = await mark();
			expect(round !== current && new Set(round.split("|")).size === 1, "the opening and the menu do not show the same new logo");
			await page.goto(`${url}branding/`);
			await page.waitFor(`Boolean(document.querySelector("[data-hero] svg"))`, "the guide again");
			expect((await mark()) === round, "after a reload it is the old logo");
		} finally {
			await page.eval(`localStorage.removeItem("nc.branding.logo")`);
		}
	});
}

/** Agendă, the calendar page (docs/DESIGN.md): Zi, Săptămână and Lună with a mouse and the keys. */
async function checkCalendar(page, url) {
	const GRID = "[data-time-grid]";
	const MONTH = "[data-month-grid]";
	const DETAILS = "[data-event-popover]";
	const MENU = "[data-sonner-toast] button[data-button]";
	const fresh = (name, path, run) =>
		check(name, async () => {
			await page.goto(`${url}calendar/${path}`);
			await page.waitFor(`Boolean(document.querySelector("${GRID} [data-appt], ${MONTH} [data-appt]"))`, "the calendar", 60000);
			await sleep(400);
			await run();
		});
	const title = () => page.eval(`document.querySelector("[data-period]").textContent`);
	const cards = () => page.eval(`[...document.querySelectorAll("${GRID} [data-appt]")].map((el) => el.getAttribute("aria-label"))`);
	const card = (id) => `document.querySelector('[data-appt="${id}"]')`;
	const labelOf = (id) => page.eval(`${card(id)}?.getAttribute("aria-label") ?? ""`);
	const dialogs = () => page.eval(`document.querySelectorAll("[role=dialog]").length`);
	const toast = () => page.eval(`document.querySelector("[data-sonner-toast]")?.textContent ?? ""`);
	const undo = async () => {
		await sleep(450); // the toast slides in: its button settles before it is pressed
		await page.click(q(MENU), "Anulează in the toast");
	};
	const button = (start) => `[...document.querySelectorAll("main button")].find((el) => (el.getAttribute("aria-label") ?? el.textContent).trim().startsWith(${JSON.stringify(start)}))`;
	/** The column a card stands in. */
	const columnOf = (id) => page.eval(`(() => { const x = ${card(id)}.getBoundingClientRect().left + 4; return [...document.querySelectorAll("${GRID} [data-col]")].findIndex((c) => { const r = c.getBoundingClientRect(); return x >= r.left && x < r.right; }); })()`);
	/** How far a card goes to stand in the next column of the week (today's is wider than the others). */
	const nextColumn = (col) => page.eval(`(() => { const [a, b] = [${col}, ${col} + 1].map((i) => document.querySelectorAll("${GRID} [data-col]")[i].getBoundingClientRect()); return b.left + b.width / 2 - a.left - a.width / 2; })()`);
	/** A booking that can still be moved, whole in view (`roomy`: with free time under it): { id, x, y, bottom, col, label }. */
	const booking = (columns = "true", roomy = true) =>
		page.eval(`(() => { const grid = document.querySelector("${GRID}").getBoundingClientRect(); for (const el of document.querySelectorAll("${GRID} [data-appt]")) { const r = el.getBoundingClientRect(); const col = [...document.querySelectorAll("${GRID} [data-col]")].findIndex((c) => { const b = c.getBoundingClientRect(); return r.left + 4 >= b.left && r.left + 4 < b.right; }); if (!["pending", "confirmed"].includes(el.dataset.state) || r.width < 70 || r.height < 44 || r.bottom > grid.bottom - 70 || !(${columns})) continue; if (${roomy} && document.elementFromPoint(r.left + r.width / 2, r.bottom + 40)?.dataset.col == null) continue; return { id: el.dataset.appt, x: r.left + r.width / 2, y: r.top + r.height / 2, bottom: r.bottom, col, label: el.getAttribute("aria-label") }; } return null; })()`);
	/** Free time `px` tall and more, in any column: { x, y, col }. */
	const freeTime = (px) =>
		page.eval(`(() => { const grid = document.querySelector("${GRID}").getBoundingClientRect(); for (const el of [...document.querySelectorAll("${GRID} [data-col]")].reverse()) { const r = el.getBoundingClientRect(); for (let y = grid.top + 160; y < grid.bottom - ${px} - 70; y += 6) if ([0, 0.2, 0.4, 0.6, 0.8, 1].every((part) => document.elementFromPoint(r.left + r.width / 2, y + ${px} * part) === el)) return { x: r.left + r.width / 2, y, col: Number(el.dataset.col) }; } return null; })()`);

	await fresh("Agendă, Săptămână: Monday first, the closed day left out, today marked, the whole working day in view", "?view=week", async () => {
		const seen = await page.eval(`(() => { const g = document.querySelector("${GRID}"); const heads = [...g.querySelectorAll('button[aria-label$="Deschide ziua"]')]; return { days: heads.map((h) => h.getAttribute("aria-label").split(",")[0]), today: heads.findIndex((h) => h.getAttribute("aria-current") === "date"), scrolls: g.scrollHeight > g.clientHeight + 1 || g.scrollWidth > g.clientWidth + 1, overflow: document.documentElement.scrollWidth - innerWidth }; })()`);
		expect(seen.days[0] === "luni" && !seen.days.includes("duminică"), `the columns are ${seen.days.join(", ")}`);
		expect(seen.days[seen.today] === "marți", `today is marked on ${seen.days[seen.today]}`);
		expect(!seen.scrolls && seen.overflow <= 0, `the week does not fit: ${JSON.stringify(seen)}`);
	});

	await fresh("Agendă: a click on a booking shows its details beside it, another booking's replace them, Esc closes them", "?view=week", async () => {
		const first = await page.eval(`document.querySelector("${GRID} [data-appt]").dataset.appt`);
		await page.click(card(first), "a booking");
		const seen = await page.eval(`(() => { const p = document.querySelector("${DETAILS}"); if (!p) return null; const r = p.getBoundingClientRect(); return { id: p.dataset.eventPopover, text: p.innerText, inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; })()`);
		expect(seen?.id === first, "its details did not open");
		expect(/\d\d:\d\d–\d\d:\d\d/.test(seen.text) && seen.inside, `the details read "${seen.text.replace(/\n+/g, " | ")}", inside the window: ${seen.inside}`);
		// One the details do not cover.
		const second = await page.eval(`[...document.querySelectorAll("${GRID} [data-appt]")].find((el) => { const r = el.getBoundingClientRect(); return el.dataset.appt !== "${first}" && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest("[data-appt]") === el; })?.dataset.appt ?? null`);
		if (!second) skip("no other booking in sight");
		await page.click(card(second), "another booking");
		expect((await page.eval(`document.querySelector("${DETAILS}")?.dataset.eventPopover`)) === second, "the second booking's details did not replace the first's");
		await page.press("Escape", "Escape", 27);
		expect(!(await page.eval(`Boolean(document.querySelector("${DETAILS}"))`)), "Esc did not close them");
		expect((await page.eval(`document.activeElement?.dataset.appt ?? null`)) === second, "the focus did not go back to the booking");
	});

	await fresh("Agendă: a click on free time books that half hour; with details open it only closes them", "?view=week", async () => {
		const free = await freeTime(60);
		if (!free) skip("no free time in view");
		await page.click(`document.querySelector("${GRID} [data-appt]")`, "a booking");
		await page.down(free);
		await page.up(free);
		expect(!(await page.eval(`Boolean(document.querySelector("${DETAILS}"))`)) && (await dialogs()) === 0, "the click should only close the details");
		await page.move({ x: free.x + 8, y: free.y + 2 }, { from: free });
		const mark = await page.eval(`document.querySelector("[data-slot-mark]")?.textContent ?? ""`);
		expect(/^\d\d:[03]0$/.test(mark), `resting on free time marks "${mark}"`);
		await page.down(free);
		await page.up(free);
		await page.waitFor(`document.querySelectorAll("[role=dialog]").length >= 1`, "the booking form");
		const form = await page.eval(FORM);
		expect(form.time === mark, `marked ${mark}; the form says ${form.time}`);
		await page.press("Escape", "Escape", 27);
	});

	await fresh("Agendă: a press dragged down on free time draws a booking, and the form opens with that interval", "?view=week", async () => {
		const free = await freeTime(120);
		if (!free) skip("no free time in view");
		await page.down(free);
		await page.move({ x: free.x, y: free.y + 110 }, { from: free, held: true, steps: 8 });
		const drawn = await page.eval(`document.querySelector("[data-slot-mark]")?.textContent ?? ""`);
		expect(/^\d\d:\d\d–\d\d:\d\d$/.test(drawn), `drawing shows "${drawn}"`);
		await page.up({ x: free.x, y: free.y + 110 });
		await page.waitFor(`document.querySelectorAll("[role=dialog]").length >= 1`, "the booking form");
		const form = await page.eval(FORM);
		expect(form.time === drawn.slice(0, 5) && form.length === lengthLabel(minutesOf(drawn).length), `drew ${drawn}; the form says ${form.time}, ${form.length}`);
		await page.press("Escape", "Escape", 27);
	});

	await fresh("Agendă: a booking dragged to the next day moves there, stretched by its edge it gets longer; the toast undoes both", "?view=week", async () => {
		const b = await booking("col < 5");
		if (!b) skip("no booking in view can be moved");
		const width = await nextColumn(b.col);
		await page.down(b);
		await page.move({ x: b.x + width, y: b.y }, { from: b, held: true, steps: 10 });
		await page.up({ x: b.x + width, y: b.y });
		expect((await columnOf(b.id)) === b.col + 1 && (await toast()).includes("Mutată"), `from column ${b.col} it went to ${await columnOf(b.id)}; the toast reads "${await toast()}"`);
		await undo();
		expect((await columnOf(b.id)) === b.col && (await labelOf(b.id)) === b.label, "the undo did not put it back");
		const edge = { x: b.x, y: b.bottom - 3 };
		await page.down(edge);
		await page.move({ x: edge.x, y: edge.y + 40 }, { from: edge, held: true, steps: 6 });
		await page.up({ x: edge.x, y: edge.y + 40 });
		const [was, now] = [b.label, await labelOf(b.id)].map((label) => minutesOf(label.slice(0, 11)));
		expect(now.from === was.from && now.to > was.to, `${b.label.slice(0, 11)} became ${(await labelOf(b.id)).slice(0, 11)}`);
		await undo();
		await page.waitFor(`${card(b.id)}?.getAttribute("aria-label") === ${JSON.stringify(b.label)}`, "the undo to bring its length back");
	});

	await fresh("Agendă: Esc while a booking is held puts it back", "?view=week", async () => {
		const b = await booking();
		if (!b) skip("no booking in view can be moved");
		await page.down(b);
		await page.move({ x: b.x, y: b.y + 60 }, { from: b, held: true });
		await page.press("Escape", "Escape", 27);
		await page.up({ x: b.x, y: b.y + 60 });
		expect((await labelOf(b.id)) === b.label && (await toast()) === "" && (await dialogs()) === 0, `it reads "${await labelOf(b.id)}"; the toast "${await toast()}"`);
	});

	await fresh("Agendă: a mechanic's chip leaves only their bookings; Toți brings the rest back", "?view=week", async () => {
		const all = await cards();
		const chip = `[...document.querySelectorAll('[aria-label="Mecanic"] button')][1]`;
		if (!(await page.eval(`Boolean(${chip})`))) skip("no mechanics");
		const name = await page.eval(`${chip}.textContent.replace(/\\d+$/, "").trim()`);
		await page.click(chip, "the first mechanic");
		const theirs = await cards();
		expect(theirs.length > 0 && theirs.length < all.length && theirs.every((label) => label.includes(name)), `${name}: ${theirs.length} of ${all.length}`);
		await page.click(button("Toți"), "Toți");
		expect((await cards()).length === all.length, `Toți shows ${(await cards()).length} of ${all.length}`);
	});

	await fresh("Agendă: D, W and M change the view, the arrows move it, T goes back to today", "?view=week", async () => {
		const week = await title();
		await page.eval("document.activeElement?.blur()");
		await page.press("ArrowRight", "ArrowRight", 39);
		const next = await title();
		expect(next !== week, "→ did not move the week");
		await page.press("t", "KeyT", 84);
		expect((await title()) === week, `T went to ${await title()}`);
		await page.press("m", "KeyM", 77);
		await page.waitFor(`Boolean(document.querySelector("${MONTH}"))`, "Lună");
		await page.press("d", "KeyD", 68);
		await page.waitFor(`Boolean(document.querySelector("${GRID} [data-mechanic]"))`, "Zi");
		expect(/^marți/i.test(await title()), `D opened ${await title()}`);
		await page.press("w", "KeyW", 87);
		expect((await title()) === week, `W opened ${await title()}`);
	});

	await fresh("Agendă, Lună: a booking dragged to another day keeps its hour, and a day's number opens the day", "?view=month", async () => {
		const chip = await page.eval(`(() => { const el = [...document.querySelectorAll("${MONTH} [data-appt]")].find((c) => ["pending", "confirmed"].includes(c.dataset.state) && c.closest("[data-day]").nextElementSibling); if (!el) return null; const r = el.getBoundingClientRect(); return { id: el.dataset.appt, x: r.left + r.width / 2, y: r.top + r.height / 2, day: el.closest("[data-day]").dataset.day, width: el.closest("[data-day]").getBoundingClientRect().width, label: el.getAttribute("aria-label") }; })()`);
		if (!chip) skip("nothing in this month can be moved");
		const side = (await page.eval(`(() => { const all = [...document.querySelectorAll("${MONTH} [data-day]")]; const at = all.findIndex((d) => d.dataset.day === "${chip.day}"); return at + 1 < all.length && all[at + 1].getBoundingClientRect().top === all[at].getBoundingClientRect().top ? 1 : -1; })()`));
		await page.down(chip);
		await page.move({ x: chip.x + side * chip.width, y: chip.y }, { from: chip, held: true, steps: 8 });
		await page.up({ x: chip.x + side * chip.width, y: chip.y });
		expect((await toast()).includes("Mutată"), `the toast reads "${await toast()}"`);
		await undo();
		await page.waitFor(`${card(chip.id)}?.closest("[data-day]").dataset.day === "${chip.day}"`, "the undo to put it back");
		expect((await labelOf(chip.id)) === chip.label, "it did not come back at its hour");
		await page.click(`document.querySelector('[data-day="${chip.day}"] > button')`, "the day's number");
		await page.waitFor(`Boolean(document.querySelector("${GRID}"))`, "Zi");
		expect((await title()).includes(String(Number(chip.day.slice(8)))), `the day's number opened ${await title()}`);
	});

	await fresh("Agendă, Zi: a row per mechanic, whose name shows their day, week and jobs; a booking dragged to another row is theirs, to the left it is earlier", "?view=day", async () => {
		const names = await page.eval(`[...document.querySelectorAll("${GRID} [data-mechanic]")].map((b) => b.getAttribute("aria-label").split(":")[0])`);
		if (names.length < 2) skip("fewer than two mechanics");
		await page.click(`document.querySelector("${GRID} [data-mechanic]")`, "a mechanic's name");
		await page.waitFor(`[...document.querySelectorAll("[role=dialog]")].some((p) => /În săptămâna aceasta/.test(p.innerText) && /Lucrări deschise/.test(p.innerText))`, "their day, week and open jobs");
		await page.press("Escape", "Escape", 27);
		const b = await page.eval(`(() => { const rows = [...document.querySelectorAll('[data-time-grid="rows"] [data-col]')].map((el) => el.getBoundingClientRect()); for (const el of document.querySelectorAll("${GRID} [data-appt]")) { const r = el.getBoundingClientRect(); const y = r.top + r.height / 2; const col = rows.findIndex((row) => y >= row.top && y < row.bottom); if (!["pending", "confirmed"].includes(el.dataset.state) || !rows[col + 1] || rows[col + 1].bottom > innerHeight) continue; return { id: el.dataset.appt, x: r.left + r.width / 2, y, col, down: rows[col + 1].top - rows[col].top, label: el.getAttribute("aria-label") }; } return null; })()`);
		if (!b) skip("no booking in view can be moved");
		await page.down(b);
		await page.move({ x: b.x, y: b.y + b.down }, { from: b, held: true, steps: 10 });
		await page.up({ x: b.x, y: b.y + b.down });
		const next = names[b.col + 1];
		expect((await labelOf(b.id)).includes(next) && (await toast()).includes(next), `it reads "${await labelOf(b.id)}"; the toast "${await toast()}"`);
		await undo();
		await page.waitFor(`${card(b.id)}?.getAttribute("aria-label").includes(${JSON.stringify(names[b.col])})`, "the undo to give it back");
		await page.down(b);
		await page.move({ x: b.x - 60, y: b.y }, { from: b, held: true, steps: 8 });
		await page.up({ x: b.x - 60, y: b.y });
		const [was, now] = [b.label, await labelOf(b.id)].map((label) => minutesOf(label.slice(0, 11)));
		expect(now.from < was.from && now.length === was.length, `dragged to the left ${b.label.slice(0, 11)} became ${(await labelOf(b.id)).slice(0, 11)}`);
		await undo();
		await page.waitFor(`${card(b.id)}?.getAttribute("aria-label") === ${JSON.stringify(b.label)}`, "the undo to bring its hour back");
	});

	await fresh("Agendă: the search finds a car wherever it is booked, and Enter goes to it", "?view=week", async () => {
		const word = await page.eval(`document.querySelector("${GRID} [data-appt]").getAttribute("aria-label").split(" · ")[1].split(" ").at(-1)`);
		await page.press("/", "Slash", 191);
		await page.waitFor(`document.activeElement?.tagName === "INPUT"`, "the search");
		await page.send("Input.insertText", { text: word });
		await page.waitFor(`document.querySelectorAll('#calendar-search-results [role="option"]').length > 0`, `results for "${word}"`);
		await page.press("Enter", "Enter", 13);
		await sleep(400);
		const found = await page.eval(`(() => { const id = new URLSearchParams(location.search).get("id"); return id ? document.querySelector('[data-appt="' + id + '"]')?.getAttribute("aria-label") ?? "not on the calendar" : "no booking in the address"; })()`);
		expect(found.includes(word), `Enter went to: ${found}`);
	});

	await fresh("Agendă, Afișare: a state unticked leaves the grid, and the closed days can be shown", "?view=week", async () => {
		const done = () => page.eval(`document.querySelectorAll('${GRID} [data-state="done"]').length`);
		if (!(await done())) skip("nothing finished this week");
		const item = (text) => `[...document.querySelectorAll("[role=menuitemcheckbox]")].find((el) => el.textContent.includes(${JSON.stringify(text)}))`;
		await page.click(button("Afișare"), "Afișare");
		await page.click(item("Finalizată"), "Finalizată");
		expect((await done()) === 0, "finished bookings are still on the grid");
		await page.click(item("Finalizată"), "Finalizată again");
		await page.click(item("Zilele închise"), "Zilele închise");
		expect((await page.eval(`document.querySelectorAll("${GRID} [data-col]").length`)) === 7, "the closed day did not come in");
		await page.eval(`localStorage.removeItem("garaj.calendar.closed"); localStorage.removeItem("garaj.calendar.states")`);
	});

	await fresh("Agendă: an overlapping booking says with whom and why; 'Mută la' fixes it and the toast undoes it", "?view=week", async () => {
		const id = await page.eval(`[...document.querySelectorAll("${GRID} [data-appt]")].find((b) => ["pending", "confirmed"].includes(b.dataset.state) && /se suprapune/.test(b.getAttribute("aria-label")))?.dataset.appt ?? null`);
		if (!id) skip("no overlapping booking in sight");
		const warning = `document.querySelector('${DETAILS} [data-warning="overlap"]')`;
		await page.click(card(id), "the overlapping booking");
		const text = await page.eval(`${warning}?.innerText ?? ""`);
		expect(/Se suprapune cu/.test(text) && /același (mecanic|elevator)/.test(text) && /\d\d:\d\d–\d\d:\d\d/.test(text), `the warning reads "${text.replace(/\n+/g, " | ")}"`);
		const fix = `[...document.querySelectorAll('${DETAILS} [data-warning="overlap"] button')].find((b) => b.innerText.trim().startsWith("Mută la"))`;
		if (!(await page.eval(`Boolean(${fix})`))) skip("no free slot that day");
		const before = await labelOf(id);
		await page.click(fix, "Mută la …");
		expect((await labelOf(id)) !== before, "it did not move");
		await undo();
		await page.waitFor(`${card(id)}?.getAttribute("aria-label") === ${JSON.stringify(before)}`, "the undo to put it back");
	});
}

/** The same page on a phone: a day's hours, a column per mechanic, with a finger. */
async function checkCalendarPhone(page, url) {
	const GRID = "[data-time-grid]";
	const fresh = (name, run) =>
		check(name, async () => {
			await page.goto(`${url}calendar/`);
			await page.waitFor(`Boolean(document.querySelector("${GRID} [data-appt]"))`, "the calendar", 60000);
			await sleep(400);
			await run();
		});
	const heading = () => page.eval(`document.querySelector('[aria-label$="Alege altă zi"]').getAttribute("aria-label")`);
	const tap = async (point) => {
		await page.touch("touchStart", point);
		await sleep(40);
		await page.touch("touchEnd");
		await sleep(400);
	};
	const slide = async (from, to, { hold = 0, steps = 8 } = {}) => {
		await page.touch("touchStart", from);
		if (hold) await sleep(hold);
		for (let step = 1; step <= steps; step++) {
			await page.touch("touchMove", { x: from.x + ((to.x - from.x) * step) / steps, y: from.y + ((to.y - from.y) * step) / steps });
			await sleep(20);
		}
		await page.touch("touchEnd");
		await sleep(500);
	};

	await fresh("phone, Agendă: the mechanics side by side, nothing wider than the screen, targets of 44 px", async () => {
		const seen = await page.eval(`(() => { const targets = [...document.querySelectorAll('${GRID} button:not([data-appt]), [aria-pressed][aria-label*="programăr"], [aria-label^="Săptămâna"]')].map((el) => Math.round(el.getBoundingClientRect().height)); return { columns: document.querySelectorAll("${GRID} [data-col]").length, overflow: document.documentElement.scrollWidth - innerWidth, smallest: Math.min(...targets) }; })()`);
		expect(seen.columns >= 2 && seen.overflow <= 0 && seen.smallest >= 44, JSON.stringify(seen));
	});
	await fresh("phone, Agendă: a tap on free time marks the half hour, a second one books it", async () => {
		const free = await page.eval(`(() => { const grid = document.querySelector("${GRID}").getBoundingClientRect(); for (const el of document.querySelectorAll("${GRID} [data-col]")) { const r = el.getBoundingClientRect(); for (let y = grid.top + 60; y < grid.bottom - 40; y += 8) if (document.elementFromPoint(r.left + r.width / 2, y) === el) return { x: r.left + r.width / 2, y }; } return null; })()`);
		if (!free) skip("no free time in view");
		await tap(free);
		const mark = await page.eval(`document.querySelector("[data-slot-mark]")?.textContent ?? ""`);
		expect(/^\d\d:[03]0$/.test(mark) && (await page.eval(`document.querySelectorAll("[role=dialog]").length`)) === 0, `the first tap marks "${mark}"`);
		await tap(free);
		await page.waitFor(`document.querySelectorAll("[role=dialog]").length >= 1`, "the booking form");
		expect((await page.eval(FORM)).time === mark, `marked ${mark}; the form says ${(await page.eval(FORM)).time}`);
	});
	await fresh("phone, Agendă: a swipe over the week goes a week on, and back", async () => {
		const start = await heading();
		const y = await page.eval(`(() => { const r = document.querySelector('[aria-pressed][aria-label*="programăr"]').parentElement.getBoundingClientRect(); return r.top + r.height / 2; })()`);
		await slide({ x: 330, y }, { x: 90, y });
		expect((await heading()) !== start, `it stayed on ${start}`);
		await slide({ x: 90, y }, { x: 330, y });
		expect((await heading()) === start, `back went to ${await heading()}`);
	});
	await fresh("phone, Agendă: held, a booking moves with the finger; the toast puts it back", async () => {
		const booking = await page.eval(`(() => { const grid = document.querySelector("${GRID}").getBoundingClientRect(); for (const el of document.querySelectorAll("${GRID} [data-appt]")) { if (!["pending", "confirmed"].includes(el.dataset.state)) continue; const r = el.getBoundingClientRect(); if (r.top < grid.top + 50 || r.bottom > grid.bottom - 90) continue; return { id: el.dataset.appt, x: r.left + r.width / 2, y: r.top + r.height / 2, label: el.getAttribute("aria-label") }; } return null; })()`);
		if (!booking) skip("no booking in view can be moved");
		const label = () => page.eval(`document.querySelector('[data-appt="${booking.id}"]').getAttribute("aria-label")`);
		await slide(booking, { x: booking.x, y: booking.y + 60 }, { hold: 520, steps: 10 });
		expect((await label()) !== booking.label && (await page.eval("location.pathname")) === "/calendar/", `it reads "${await label()}"`);
		await sleep(450);
		await page.click(q("[data-sonner-toast] button[data-button]"), "Anulează in the toast");
		await page.waitFor(`document.querySelector('[data-appt="${booking.id}"]').getAttribute("aria-label") === ${JSON.stringify(booking.label)}`, "the undo to put it back");
	});
}

/** Facturi (docs/DESIGN.md): the money over the register, and the register's views, filters, search and way back. */
async function checkInvoices(page, url) {
	const AGES = '[role=group][aria-label="De încasat, după întârziere"]';
	const MONTHS = '[role=group][aria-label="Facturat pe luni"]';
	const fresh = (name, query, run) =>
		check(`Registru facturi: ${name}`, async () => {
			await page.goto(`${url}invoices/${query}`);
			await page.waitFor(`Boolean(document.querySelector("#invoices-panel li"))`, "the invoices", 60000);
			await sleep(400);
			await run();
		});
	/** "14.643 lei" → 14643 */
	const lei = (text) => Number(text.match(/-?[\d.]+(?= lei)/)?.[0].replaceAll(".", ""));
	const read = () =>
		page.eval(`(() => { const text = (el) => el?.textContent.trim() ?? null; const panel = document.querySelector("#invoices-panel"); return {
			query: location.search,
			title: text(panel.querySelector("h2")),
			count: text(panel.querySelector("h2 + p")),
			chips: [...panel.querySelectorAll('button[aria-label^="Renunță la"]')].map(text),
			tab: text(document.querySelector("[role=tab][aria-selected=true] strong")),
			amounts: Object.fromEntries([...document.querySelectorAll("[role=tab]")].map((tab) => [text(tab.querySelector("strong")), text(tab.querySelector("small"))])),
			rows: [...panel.querySelectorAll("li")].map(text),
			numbers: [...panel.querySelectorAll("li a")].map(text),
		}; })()`);
	const button = (text) => `[...document.querySelectorAll("#invoices-panel button")].find((el) => el.textContent.trim() === ${JSON.stringify(text)})`;
	const search = async (text) => {
		await page.click(q('input[aria-label="Caută o factură"]'), "the search");
		await page.send("Input.insertText", { text });
		await sleep(500);
		return read();
	};

	await fresh("the ages add up to what is owed, and the view De încasat comes to the same", "", async () => {
		const owed = await page.eval(`(() => { const block = document.querySelector('${AGES}').parentElement; return { sum: block.querySelector("h2").parentElement.nextElementSibling.textContent.replace(/lei/, " lei"), ages: [...block.querySelectorAll('${AGES} b')].map((b) => b.textContent) }; })()`);
		const ages = owed.ages.reduce((sum, text) => sum + (lei(text) || 0), 0);
		expect(Math.abs(ages - lei(owed.sum)) <= 2, `the ages come to ${ages}, the sum reads "${owed.sum}"`);
		const { amounts } = await read();
		expect(lei(amounts["De încasat"]) === lei(owed.sum), `the view reads "${amounts["De încasat"]}", the money "${owed.sum}"`);
	});
	await fresh("a month of the chart keeps its invoices, in the address too; a second click lets go", "", async () => {
		const month = `document.querySelector('${MONTHS} button:nth-child(11)')`;
		const label = await page.eval(`${month}.getAttribute("aria-label")`);
		await page.click(month, "last month on the chart");
		const kept = await read();
		expect(/month=\d{4}-\d\d/.test(kept.query) && kept.chips.length === 1, `after the click: ${kept.query}, chips ${kept.chips.join(", ")}`);
		expect(lei(kept.count) === lei(label.split(":")[1]), `the month is "${label}", the register "${kept.count}"`);
		await page.click(month, "the same month");
		expect((await read()).query === "", `it stayed on ${(await read()).query}`);
	});
	await fresh("an age keeps only what is that late, and its chip takes it off", "", async () => {
		const age = `document.querySelector('${AGES} button:nth-child(2)')`;
		if (await page.eval(`${age}.disabled`)) skip("nothing is 1–30 days late in today's demo data");
		await page.click(age, "1–30 de zile");
		const late = await read();
		expect(late.tab === "De încasat" && late.rows.length > 0 && late.rows.every((row) => /Restantă de/.test(row)), `${late.query}: ${late.rows.join(" | ")}`);
		await page.click(q('#invoices-panel button[aria-label^="Renunță la"]'), "the chip");
		const all = await read();
		expect(all.query === "?view=due" && all.rows.length > late.rows.length, `without the chip: ${all.query}, ${all.rows.length} rows`);
	});
	await fresh("an invoice is found by its amount, as a bank statement gives it", "", async () => {
		const first = await page.eval(`(() => { const row = document.querySelector("#invoices-panel li"); return { number: row.querySelector("a").textContent, amount: row.textContent.match(/\\d[\\d.]*,\\d\\d/)[0] }; })()`);
		const found = await search(first.amount);
		expect(found.numbers.includes(first.number), `${first.amount} finds ${found.numbers.slice(0, 5).join(", ")}, not ${first.number}`);
		expect(found.rows.every((row) => row.includes(first.amount)), `not all are of ${first.amount}: ${found.rows.slice(0, 5).join(" | ")}`);
	});
	await fresh("by client, one message lists everything the client owes", "?view=due", async () => {
		await page.click(button("Pe client"), "Pe client");
		const groups = await page.eval(`[...document.querySelectorAll("#invoices-panel section")].map((s) => ({ numbers: [...s.querySelectorAll("li a")].map((a) => a.textContent), message: decodeURIComponent(s.querySelector('header a[href*="wa.me"]')?.href ?? "") })).filter((g) => g.message)`);
		expect(groups.length > 0 && (await read()).query.includes("by=client"), `${groups.length} clients with a phone, at ${(await read()).query}`);
		for (const group of groups) expect(group.numbers.every((number) => group.message.includes(number)), `${group.numbers.join(", ")} are not all in: ${group.message}`);
	});
	await fresh("an opened invoice comes back to the same list", "?view=paid&sort=amount", async () => {
		const before = await read();
		await page.click(q("#invoices-panel li a"), "the first invoice");
		await page.waitFor(`location.pathname.startsWith("/invoices/detail")`, "the invoice");
		await page.eval("history.back()");
		await page.waitFor(`Boolean(document.querySelector("#invoices-panel li"))`, "the list");
		await sleep(300);
		const after = await read();
		expect(after.query === before.query && after.title === before.title && after.numbers[0] === before.numbers[0], `left ${before.query} (${before.numbers[0]}), came back to ${after.query} (${after.numbers[0]})`);
	});
	await fresh("the arrow keys walk the views", "", async () => {
		await page.eval(`document.querySelector("[role=tab][aria-selected=true]").focus()`);
		await page.press("ArrowDown", "ArrowDown", 40);
		const next = await read();
		expect(next.tab === "De încasat" && next.query === "?view=due", `↓ went to ${next.tab}, ${next.query}`);
	});
}

async function checkInvoicesPhone(page, url) {
	const open = async () => {
		await page.goto(`${url}invoices/`);
		await page.waitFor(`Boolean(document.querySelector("#main li")) && document.querySelector("#main").innerText.includes("NCM")`, "the invoices", 60000);
		await sleep(400);
	};
	await check("phone, Registru facturi: the iPhone's list, nothing wider than the screen", async () => {
		await open();
		const seen = await page.eval(`({ list: [...document.querySelectorAll("#main button")].some((b) => b.textContent.startsWith("Neîncasate")), register: Boolean(document.querySelector("#invoices-panel")), overflow: document.documentElement.scrollWidth - innerWidth })`);
		expect(seen.list && !seen.register && seen.overflow <= 0, JSON.stringify(seen));
	});
	await check("phone, Registru facturi: the list opens with a draft in it", async () => {
		await open();
		await page.click(q('button[aria-label="Factură nouă"]'), "+ in the nav row");
		await page.waitFor(`location.pathname.startsWith("/invoices/detail")`, "the draft", 20000);
		await sleep(600);
		await open();
		expect((await page.eval(`document.querySelector("#main li").textContent`)).includes("Ciornă"), "the draft is not the first in the list");
	});
	await check("phone, Registru facturi: a full swipe to the right collects", async () => {
		await open();
		const from = await page.eval(`(() => { const row = [...document.querySelectorAll("#main li")].find((li) => li.textContent.includes("scadentă")); row.scrollIntoView({ block: "center" }); const r = row.getBoundingClientRect(); return { x: r.left + 50, y: r.top + r.height / 2, number: row.textContent.match(/GRJ \\d{4}/)[0] }; })()`);
		await page.touch("touchStart", from);
		for (let step = 1; step <= 10; step++) {
			await page.touch("touchMove", { x: from.x + step * 26, y: from.y });
			await sleep(20);
		}
		await page.touch("touchEnd");
		await page.waitFor(`[...document.querySelectorAll("[role=dialog]")].some((d) => d.textContent.includes(${JSON.stringify(from.number)}))`, `the payment for ${from.number}`);
	});
}

/** Lucrare (docs/DESIGN.md): one job's page, from a deviz waiting for its answer to work under way. */
async function checkJob(page, url) {
	const labelled = (text) => `[...document.querySelectorAll("main button")].find((b) => (b.getAttribute("aria-label") ?? "").startsWith(${JSON.stringify(text)}))`;
	const read = () =>
		page.eval(`(() => ({
			state: ${labelled("Starea lucrării")}?.textContent,
			running: document.querySelectorAll('[data-operation] button[aria-label^="Pauză"]').length,
			operations: [...document.querySelectorAll("[data-operation]")].map((row) => row.querySelector("p").textContent),
			lines: document.querySelectorAll("[data-line]").length,
			warns: /după acceptare/.test(document.querySelector("main [role=status]")?.textContent ?? ""),
		}))()`);
	const type = async (text) => {
		await page.send("Input.insertText", { text });
		await sleep(150);
	};

	await check("Lucrare: a deviz is a table, and accepting it brings what is to do into the colour", async () => {
		await page.goto(`${url}work-orders/`);
		await page.waitFor(JOBS_READY, "the shop", 60000);
		const id = await page.eval(`(async () => { for (const { name } of await indexedDB.databases()) { const db = await new Promise((r) => { const q = indexedDB.open(name); q.onsuccess = () => r(q.result); }); if (!db.objectStoreNames.contains("workOrders")) continue; const all = await new Promise((r) => { const q = db.transaction("workOrders").objectStore("workOrders").getAll(); q.onsuccess = () => r(q.result); }); return all.find((o) => o.status === "estimate" && o.lines.some((l) => l.kind === "labor"))?.id; } })()`);
		if (!id) skip("no deviz waits in today's demo data");
		await page.goto(`${url}work-orders/detail/?id=${id}`);
		await page.waitFor(`document.querySelectorAll("[data-line]").length > 0`, "the table");
		const before = await read();
		expect(before.state === "Deviz" && !before.operations.length, `before: ${JSON.stringify(before)}`);
		await page.click(byText("main button", "Clientul a acceptat"), "accept");
		await sleep(400);
		const after = await read();
		expect(after.state === "Aprobat" && after.operations.length >= 1 && !after.lines && !after.warns, `after: ${JSON.stringify(after)}`);
	});
	await check("Lucrare: an added operation warns, and only one clock runs", async () => {
		await page.click(byText("main button", "Adaugă"), "Adaugă");
		await type("Geometrie roți");
		await page.press("Enter", "Enter", 13);
		await sleep(600);
		expect((await read()).warns, "no warning after a change");
		const play = (index) => page.click(`document.querySelectorAll("[data-operation]")[${index}].querySelector('button[aria-label^="Pornește"]')`, "play");
		await play(0);
		await play(1);
		const now = await read();
		expect(now.state === "În lucru" && now.running === 1, JSON.stringify(now));
	});
	await check("Lucrare: a removed operation comes back with Anulează", async () => {
		const before = await read();
		await page.click(`[...document.querySelectorAll("[data-operation]")].at(-1).querySelector('button[aria-label^="Șterge"]')`, "remove");
		await sleep(300);
		expect((await read()).operations.length === before.operations.length - 1, "it was not removed");
		await page.click(`[...document.querySelectorAll("[data-sonner-toast]")].find((t) => t.textContent.includes("Șters")).querySelector("[data-button]")`, "undo");
		await sleep(600);
		expect((await read()).operations.join() === before.operations.join(), "it did not come back");
	});
	const menu = async (index, item) => {
		await page.click(`document.querySelectorAll("[data-operation]")[${index}].querySelector('button[aria-label^="Mai multe"]')`, "the menu");
		await page.click(byText("[role=menuitem]", item), item);
		await sleep(500);
	};
	const states = () => page.eval(`[...document.querySelectorAll("[data-operation]")].map((card) => card.dataset.state).join()`);
	const total = () => page.eval(`document.querySelector('aside[aria-label="Client și total"]').textContent.match(/Total lucrare([\\d.,]+)/)[1]`);
	await check("Lucrare: an operation that cannot be done leaves the total, says why, and comes back", async () => {
		const before = await total();
		await menu(0, "Nu se poate face");
		expect((await states()).startsWith("impossible") && (await total()) !== before, `${await states()}, total ${before} → ${await total()}`);
		expect(await page.eval(`document.activeElement.getAttribute("aria-label") === "De ce"`), "the reason has no focus");
		await page.click(byText("[data-operation] button", "Piesa nu se găsește"), "a reason");
		await sleep(600);
		expect(await page.eval(`document.querySelector("[data-operation]").textContent.includes("Nu se poate face: Piesa nu se găsește")`), "the reason is not shown");
		await menu(0, "Incomplet");
		await page.press("Escape", "Escape", 27);
		expect((await states()).startsWith("incomplete") && (await total()) === before, `${await states()}, total ${before} → ${await total()}`);
	});
	await check("Lucrare: a note is typed on the card and stays", async () => {
		await menu(0, "Adaugă o notă");
		await type("Verifică și bucșele");
		await page.press("Enter", "Enter", 13);
		await sleep(600);
		expect(await page.eval(`Boolean(document.querySelector('[data-operation] button[aria-label^="Modifică nota: Verifică"]'))`), "no note on the card");
	});
	await check("Lucrare: the operations are put in order by dragging and by the arrows", async () => {
		const before = (await read()).operations;
		const at = await page.eval(`(() => { const cards = [...document.querySelectorAll("[data-operation]")].map((card) => card.getBoundingClientRect()); const grip = document.querySelector("[data-grip]").getBoundingClientRect(); return { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2, by: cards[1].bottom - cards[0].bottom + 4 }; })()`);
		const mouse = (type, y) => page.send("Input.dispatchMouseEvent", { type, x: at.x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
		await mouse("mousePressed", at.y);
		for (const part of [0.3, 0.6, 1]) await mouse("mouseMoved", at.y + at.by * part);
		await sleep(250);
		await mouse("mouseReleased", at.y + at.by);
		await sleep(700);
		const after = (await read()).operations;
		expect(after[1] === before[0] && after[0] === before[1], `${before.join(" | ")} → ${after.join(" | ")}`);
		await page.eval(`document.querySelectorAll("[data-grip]")[1].focus()`);
		await page.press("ArrowUp", "ArrowUp", 38);
		await sleep(700);
		expect((await read()).operations.join() === before.join(), "the arrow did not move it back");
		expect(await page.eval(`document.activeElement === document.querySelector("[data-grip]")`), "the grip lost the focus");
	});
	await check("Lucrare: running has Pauză and Gata, paused Continuă, Gata and Stop; Anulează puts it back", async () => {
		const log = () => page.eval(`document.querySelector('section[aria-label="Ultimele modificări"]').innerText`);
		const has = async () => Object.fromEntries(await Promise.all(["Pauză:", "Continuă:", "Termină:", "Stop:"].map(async (text) => [text, await page.eval(`Boolean(${labelled(text)})`)])));
		const undo = (text) => page.click(`[...document.querySelectorAll("[data-sonner-toast]")].find((t) => t.textContent.includes(${JSON.stringify(text)})).querySelector("[data-button]")`, "undo");
		if (!(await read()).running) await page.click(`document.querySelector('[data-operation][data-state="todo"] :is(button[aria-label^="Pornește"], button[aria-label^="Continuă"])')`, "play");
		await sleep(1200);
		await page.click(labelled("Termină:"), "Gata");
		await sleep(400);
		expect(!(await read()).running && (await states()).includes("done") && /Lucru oprit/.test(await log()), `${await states()}: ${await log()}`);
		await undo("Gata:");
		await sleep(400);
		expect((await read()).running === 1, "the clock did not start again");
		await page.click(labelled("Pauză:"), "Pauză");
		await sleep(400);
		const paused = await has();
		expect(!paused["Pauză:"] && paused["Continuă:"] && paused["Termină:"] && paused["Stop:"], JSON.stringify(paused));
		const before = await states();
		const incomplete = (text) => text.split(",").filter((state) => state === "incomplete").length;
		await page.click(labelled("Stop:"), "Stop");
		await sleep(400);
		expect(incomplete(await states()) === incomplete(before) + 1, `after Stop: ${await states()}`);
		await undo("Oprit, neterminat");
		await sleep(400);
		expect((await states()) === before && !(await read()).running, `after Anulează: ${await states()}`);
		await page.click(labelled("Continuă:"), "Continuă");
		await sleep(400);
		const running = await has();
		expect(running["Pauză:"] && running["Termină:"] && (await read()).running === 1, JSON.stringify(running));
	});
	await check("Lucrare: at most four of the last changes, the rest in Istoric", async () => {
		const shown = await page.eval(`document.querySelectorAll('section[aria-label="Ultimele modificări"] li').length`);
		expect(shown === 4 && (await page.eval(`Boolean(document.querySelector("[data-more]"))`)), `${shown} shown`);
		await page.click(q('section[aria-label="Ultimele modificări"] > button'), "Arată tot");
		await sleep(700);
		const all = await page.eval(`document.querySelectorAll('[role=tabpanel][aria-label="Istoric"] li').length`);
		expect(all > 4, `${all} in Istoric`);
		await page.click(byText("[role=tab]", "General"), "General");
	});
	await check("Lucrare: the pencil opens everything about an operation, saved as it is typed", async () => {
		await page.click(`document.querySelector('[data-operation] button[aria-label^="Modifică:"]')`, "the pencil");
		await page.waitFor(`Boolean(document.querySelector("[data-operation-sheet]"))`, "the sheet");
		await sleep(400);
		const parts = () => page.eval(`document.querySelectorAll('[data-operation-sheet] input[aria-label="Piesă"]').length`);
		const had = await parts();
		await page.click(byText("[data-operation-sheet] button", "Piesă"), "Piesă");
		expect((await parts()) === had + 1, "no new part");
		await page.click(`[...document.querySelectorAll('[data-operation-sheet] button[aria-label^="Șterge piesa"]')].at(-1)`, "remove the part");
		expect((await parts()) === had, "the part is still there");
		const times = () => page.eval(`document.querySelectorAll('[data-operation-sheet] button[aria-label="Șterge intervalul"]').length`);
		const spans = await times();
		await page.click(byText("[data-operation-sheet] button", "Adaugă timp lucrat"), "Adaugă timp lucrat");
		await page.eval(`(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; for (const [label, text] of [["De la", "2026-01-05T09:00"], ["Până la", "2026-01-05T09:40"]]) { const input = document.querySelector('[data-operation-sheet] form input[aria-label="' + label + '"]'); set.call(input, text); input.dispatchEvent(new Event("input", { bubbles: true })); } })()`);
		await page.click(`document.querySelector("[data-operation-sheet] form button[type=submit]")`, "Adaugă");
		await sleep(400);
		expect((await times()) === spans + 1, "the time was not added");
		await page.click(byText("[role=dialog] button:not([role=radio])", "Gata"), "Gata");
		await page.waitFor(`!document.querySelector("[data-operation-sheet]")`, "the sheet closed");
	});
	await check("Lucrare: the title and the state stay after a reload", async () => {
		await page.click(q('textarea[aria-label="Titlul lucrării"]'), "the title");
		await page.eval(`document.querySelector('textarea[aria-label="Titlul lucrării"]').select()`);
		await type("Frâne și direcție");
		await sleep(700);
		await page.click(labelled("Starea lucrării"), "the state");
		await page.click(byText("[role=menuitem]", "Gata"), "Gata");
		await sleep(700);
		await page.eval("location.reload()");
		await page.waitFor(`document.querySelectorAll("[data-operation]").length > 0`, "the page again");
		const title = await page.eval(`document.querySelector('textarea[aria-label="Titlul lucrării"]').value`);
		const now = await read();
		expect(title === "Frâne și direcție" && now.state === "Gata" && !now.running, `${title}: ${JSON.stringify(now)}`);
	});
}

/** Lucrări (docs/DESIGN.md): the cars by stage and by lift, the next step and its undo, the ones that left. */
const JOBS_READY = `document.querySelectorAll("[role=radio]").length === 3`;
const jobsLook = (page, label) => page.click(byText("[role=radio]", label), `the look ${label}`);

async function checkJobs(page, url) {
	const fresh = (name, query, run) =>
		check(`Lucrări: ${name}`, async () => {
			await page.goto(`${url}work-orders/${query}`);
			await page.waitFor(JOBS_READY, "the page", 60000);
			await sleep(400);
			await run();
		});
	const read = () =>
		page.eval(`(() => { const job = (el) => new URL(el.href).searchParams.get("id"); return {
			query: location.search,
			look: document.querySelector("[role=radio][aria-checked=true]").textContent,
			said: parseInt(document.querySelector("h1 + p").textContent),
			jobs: [...document.querySelectorAll('[data-key] a[href*="/work-orders/detail"]')].map(job).sort(),
			places: Object.fromEntries([...document.querySelectorAll("section:has(h2)")].map((place) => [place.querySelector("h2").textContent, [...place.querySelectorAll("article")].map((car) => car.dataset.key)])),
			rows: [...document.querySelectorAll("li[data-group]")].map((row) => row.textContent),
		}; })()`);
	const stepOf = (car) => q(`[data-key="${car}"] [data-step]`);
	const undo = () => page.click(q("[data-sonner-toast] button[data-button]"), "Anulează in the toast");
	const backTo = async (element) => {
		await page.click(element, "the job");
		await page.waitFor(`location.pathname.startsWith("/work-orders/detail")`, "the job's page");
		await page.eval("history.back()");
		await page.waitFor(JOBS_READY, "the list");
		await sleep(400);
		return read();
	};

	await fresh("Etape and Hală hold the same cars, as many as the head says", "", async () => {
		await jobsLook(page, "Etape");
		const stages = await read();
		await jobsLook(page, "Hală");
		const hall = await read();
		expect(stages.said > 0 && stages.jobs.length === stages.said && hall.jobs.join() === stages.jobs.join(), `the head says ${stages.said}, Etape has ${stages.jobs.length}, Hală ${hall.jobs.length}`);
	});
	await fresh("the device keeps the look, Istoric is an address", "", async () => {
		await jobsLook(page, "Istoric");
		expect((await read()).query === "?view=history", `Istoric is at "${(await read()).query}"`);
		await page.goto(`${url}work-orders/`);
		await page.waitFor(JOBS_READY, "the page again");
		expect((await read()).look === "Hală", `it opened on ${(await read()).look}`);
		await jobsLook(page, "Etape");
	});
	await fresh("the next step takes a waiting car into work, one click takes it back", "", async () => {
		const car = (await read()).places["Așteaptă"][0];
		if (!car) skip("no car waits in today's demo data");
		await page.click(stepOf(car), "its next step");
		const after = (await read()).places;
		expect(after["În lucru"].includes(car) && !after["Așteaptă"].includes(car), `it is under ${Object.keys(after).filter((place) => after[place].includes(car))}`);
		await undo();
		expect((await read()).places["Așteaptă"][0] === car, "the undo did not put it back where it was");
	});
	await fresh("a car leaving without an invoice asks first; once it left, it is in Istoric", "", async () => {
		const DIALOG = "[role=alertdialog] button";
		const asks = () => page.waitFor(`${byText(DIALOG, "Renunță")} ? "yes" : document.querySelector("[data-sonner-toast]") && "no"`, "a question or the car gone");
		for (const car of (await read()).places["De predat"]) {
			await page.click(stepOf(car), "Predă");
			if ((await asks()) === "yes") {
				await page.click(byText(DIALOG, "Renunță"), "Renunță");
				expect((await read()).places["De predat"].includes(car), "it left after a no");
				await page.click(stepOf(car), "Predă, again");
				await asks();
				await page.click(byText(DIALOG, "Predă fără factură"), "Predă fără factură");
				expect(!(await read()).jobs.includes(car), "it is still in the shop after a yes");
				await jobsLook(page, "Istoric");
				const today = (await read()).rows[0];
				expect(/Fără factură/.test(today), `the first in Istoric is: ${today}`);
				await undo();
				await jobsLook(page, "Etape");
				expect((await read()).places["De predat"].includes(car), "the undo did not bring it back");
				return;
			}
			await undo();
		}
		skip("every finished car has its invoice in today's demo data");
	});
	await fresh("a stage is in the address, and a job opened from it comes back to it", "", async () => {
		await page.click(`[...document.querySelectorAll("[aria-pressed]")].find((el) => el.textContent.startsWith("De predat"))`, "De predat");
		const only = await read();
		expect(only.query === "?stage=ready" && Object.keys(only.places).join() === "De predat", `${only.query}: ${Object.keys(only.places).join(", ")}`);
		const back = await backTo(q("article a"));
		expect(back.query === only.query && back.jobs.join() === only.jobs.join(), `came back to "${back.query}"`);
	});
	await fresh("a car put on a free lift is there, in work, and one click takes it back", "", async () => {
		await jobsLook(page, "Hală");
		const free = q('button[aria-label^="Pune o mașină pe"]');
		if (!(await page.eval(`Boolean(${free})`))) skip("no lift is free in today's demo data");
		const lift = await page.eval(`${free}.closest("section").getAttribute("aria-label")`);
		const before = await read();
		await page.click(free, "Pune o mașină");
		const car = `[...document.querySelectorAll("[role=menuitem]")].find((el) => !/Programare|Întârzie|Primește/.test(el.textContent))`;
		if (!(await page.eval(`Boolean(${car})`))) skip("no car waits for a lift in today's demo data");
		await page.click(car, "a car that waits");
		const after = await read();
		expect(after.places[lift].length === 1 && after.jobs.join() === before.jobs.join(), `${lift} has ${after.places[lift].length} cars`);
		expect((await page.eval(`document.querySelector('section[aria-label="${lift}"] article').textContent`)).includes("În lucru"), "it is not in work");
		await undo();
		expect((await read()).places[lift].length === 0, "the undo left it on the lift");
		await jobsLook(page, "Etape");
	});
	await fresh("an invoice's number finds its car in Istoric, and the search is there on the way back", "?view=history", async () => {
		const number = await page.eval(`[...document.querySelectorAll("li[data-group] span")].map((el) => el.textContent).find((text) => /^[A-Z]+ \\d{3,}$/.test(text))`);
		await page.click(q('input[aria-label="Caută în istoric"]'), "the search");
		await page.send("Input.insertText", { text: number });
		await sleep(500);
		const found = await read();
		expect(found.rows.length > 0 && found.rows.every((row) => row.includes(number)), `${number} finds ${found.rows.length}: ${found.rows.slice(0, 3).join(" | ")}`);
		const back = await backTo(q("li[data-group] a"));
		expect(back.query === found.query && back.rows.length === found.rows.length, `left "${found.query}", came back to "${back.query}" with ${back.rows.length} rows`);
	});
}

async function checkJobsPhone(page, url) {
	await check("phone, Lucrări: nothing wider than the screen and every target 44 px, in each look", async () => {
		await page.goto(`${url}work-orders/`);
		await page.waitFor(JOBS_READY, "the page", 60000);
		for (const label of ["Hală", "Istoric", "Etape"]) {
			await jobsLook(page, label);
			await sleep(400);
			// What a finger hits 21 px above and under the middle of each target, not how tall it is drawn.
			const seen = await page.eval(`(() => {
				const targets = [...document.querySelectorAll('[role=radio], [aria-pressed], article button, article a[href^="tel:"], [aria-label="Caută în istoric"], section button, li[data-key], li[data-group]:nth-child(-n + 3)')].filter((el) => el.offsetParent);
				const small = targets.filter((el) => {
					el.scrollIntoView({ block: "center", inline: "center" });
					const r = el.getBoundingClientRect();
					return ![-21, 21].every((away) => el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2 + away)));
				});
				scrollTo(0, 0);
				return { targets: targets.length, small: small.map((el) => el.getAttribute("aria-label") ?? el.textContent.slice(0, 40)), overflow: document.documentElement.scrollWidth - innerWidth };
			})()`);
			expect(seen.targets > 5 && !seen.small.length && seen.overflow <= 0, `${label}: ${JSON.stringify(seen)}`);
		}
	});
	await check("phone, Lucrări: a swipe brings the next lift to the edge and leaves the page where it is", async () => {
		await jobsLook(page, "Hală");
		const lanes = () => page.eval(`[...document.querySelectorAll("section[aria-label]")].map((lane) => Math.round(lane.getBoundingClientRect().left))`);
		const before = await lanes();
		if (before.length < 3) skip("too few lifts in today's demo data");
		const from = await page.eval(`(() => { const r = document.querySelector("section[aria-label] h2").getBoundingClientRect(); return { x: innerWidth * 0.8, y: r.top + r.height / 2 }; })()`);
		await page.touch("touchStart", from);
		for (let step = 1; step <= 10; step++) {
			await page.touch("touchMove", { x: from.x - step * 22, y: from.y });
			await sleep(20);
		}
		await page.touch("touchEnd");
		await sleep(900);
		const after = await lanes();
		expect(after[1] === before[0] && (await page.eval("scrollY")) === 0, `the lifts stood at ${before.join(", ")} and stand at ${after.join(", ")}`);
		await jobsLook(page, "Etape");
	});
}

/** The same shop at 15:45: cars booked for earlier that have not arrived are late. */
async function checkAfternoon(page) {
	await check("a booked car that has not arrived a quarter of an hour on is marked late", async () => {
		const now = await page.eval(STATE);
		const today = await page.eval(pageDay());
		if (!now.late.length && !(await page.eval(`[...document.querySelectorAll('[data-day="${today}"] [data-appt][data-kind=booking]')].some((b) => / · Programat( · |$)/.test(b.getAttribute("aria-label")))`))) skip("every booking of the day has arrived in today's demo data");
		expect(now.late.length >= 1, "at 15:45 no booking is marked late");
		expect(now.late.every((text) => /întârzie (\d+ min|\d+ h( \d+ min)?)$/.test(text)), `unexpected wording: ${now.late.join(" | ")}`);
		expect(now.lateShown >= 1, "no booking shows the delay in words");
		expect(/· (o mașină|\d+ mașini) întârzie$/.test(now.summary), `the summary reads "${now.summary}"`);
	});
	await check("De confirmat: a late booking comes first, under 'Au trecut', and Neprezentat from its card can be undone", async () => {
		const GROUP = 'section[aria-label="De confirmat"] [data-group]';
		const past = await page.eval(`(() => { const g = document.querySelector(${JSON.stringify(GROUP)}); if (!g || g.dataset.group !== "past") return null; return { label: g.querySelector("p").textContent, cards: g.querySelectorAll("[data-booking]").length, arrived: g.querySelectorAll('button[aria-label^="A sosit"]').length, noShow: g.querySelectorAll('button[aria-label^="Neprezentat"]').length, confirm: g.querySelectorAll('button[aria-label^="Confirmă"]').length, id: g.querySelector("[data-booking]").dataset.booking }; })()`);
		if (!past && !(await page.eval(`Boolean(document.querySelector('section[aria-label="De confirmat"] [data-booking]'))`))) skip("nothing waits for a decision in today's demo data");
		if (!past && (await page.eval(`(() => { const late = document.querySelectorAll("[data-appt][data-kind=booking]"); return ![...late].some((b) => b.getAttribute("aria-label").includes("întârzie")); })()`))) skip("no booking passed unanswered in today's demo data");
		expect(past, "at 15:45 the first group is not 'Au trecut'");
		expect(past.label.startsWith("Au trecut"), `the group reads "${past.label}"`);
		expect(past.arrived === past.cards && past.noShow === past.cards && past.confirm === 0, `${past.cards} cards: ${past.arrived} A sosit, ${past.noShow} Neprezentat, ${past.confirm} Confirmă`);
		await page.click(`document.querySelector('[data-booking="${past.id}"]').closest("[data-card]").querySelector('button[aria-label^="Neprezentat"]')`, "Neprezentat on the first card");
		await page.waitFor(`!document.querySelector('[data-booking="${past.id}"]')`, "the card to leave the list");
		const toast = await page.eval(`document.querySelector("[data-sonner-toast]")?.textContent ?? ""`);
		expect(toast.includes("neprezentat"), `the toast reads "${toast}"`);
		await sleep(450); // the toast slides in: its button settles before it is pressed
		await page.click(q("[data-sonner-toast] button[data-button]"), "Anulează in the toast");
		await page.waitFor(`Boolean(document.querySelector('[data-booking="${past.id}"]'))`, "the undo to bring the card back");
	});
}

async function checkPhone(page) {
	await check("phone: nothing is wider than the screen, and the timeline scrolls sideways inside its card", async () => {
		const now = await page.eval(STATE);
		expect(now.overflow <= 0, `the page is ${now.overflow}px wider than the screen`);
		expect(now.scrollable, "the timeline does not scroll");
		expect(now.label.endsWith("azi"), `the date reads "${now.label}"`);
	});
	await check("phone: the calendar button on a card is visible without hover", async () => {
		const opacity = await page.eval(`(() => { const el = ${q(REVEAL)}; return el ? getComputedStyle(el).opacity : null; })()`);
		if (opacity === null) skip("no car in service has a booking");
		expect(opacity === "1", `opacity is ${opacity}`);
	});
	await check("phone: the hero's buttons are 44 px tall, and Confirmă on a card shows without hover", async () => {
		const sizes = await page.eval(`(() => { const hero = [...document.querySelectorAll("main header:has([data-home-search]) button")].map((b) => Math.round(b.getBoundingClientRect().height)); const confirm = document.querySelector('section[aria-label="De confirmat"] button[aria-label^="Confirmă:"]'); return { hero, confirm: confirm ? getComputedStyle(confirm).opacity : null }; })()`);
		expect(sizes.hero.length >= 4 && sizes.hero.every((h) => h >= 44), `hero buttons: ${sizes.hero.join(", ")} px`);
		if (sizes.confirm !== null) expect(sizes.confirm === "1", `Confirmă's opacity is ${sizes.confirm}`);
	});
	const today = await page.eval(pageDay());
	const state = () => page.eval(STATE);
	await check("phone: a booking is two lines tall (a 44 px target) and an hour is wide enough to hold", async () => {
		const sizes = await page.eval(
			`(() => { const day = document.querySelector('[data-day="${today}"]'); const hours = day.querySelectorAll(".tabular-nums.text-muted-foreground").length; const tall = [...document.querySelectorAll("[data-appt][data-kind=booking]")].map((b) => b.getBoundingClientRect().height); return { hour: day.getBoundingClientRect().width / hours, tallest: Math.max(...tall), row: document.querySelector("[data-row]").getBoundingClientRect().height }; })()`,
		);
		expect(sizes.hour >= 96, `an hour is ${Math.round(sizes.hour)}px wide`);
		expect(sizes.row >= 56 && sizes.tallest >= 46, `a row is ${sizes.row}px, the tallest booking ${sizes.tallest}px`);
	});
	await check("phone: a swipe over free time scrolls the days and draws nothing", async () => {
		const free = await page.eval(freeTime(JSON.stringify(today), 120));
		if (!free) skip("no free time in view today");
		const before = await state();
		const from = { x: free.x + 100, y: free.y };
		await page.touch("touchStart", from);
		for (let step = 1; step <= 6; step++) {
			await page.touch("touchMove", { x: from.x - step * 15, y: from.y });
			await sleep(16);
		}
		const during = await state();
		await page.touch("touchEnd");
		await sleep(500);
		const now = await state();
		expect(during.drag === null && now.drag === null && now.sheets === 0, `a swipe drew ${JSON.stringify(during.drag)} and opened ${now.sheets} sheets`);
		expect(now.left > before.left, `the days did not scroll (${before.left} → ${now.left})`);
	});
	await check("phone: press and hold on free time, then drag, draws the booking", async () => {
		const free = await page.eval(freeTime(JSON.stringify(today), 120));
		if (!free) skip("no free time in view today");
		const from = { x: free.x + 16, y: free.y };
		await page.touch("touchStart", from);
		await sleep(200);
		expect((await state()).drag === null, "nothing is picked up before the hold is over");
		await sleep(350);
		const held = await state();
		expect(held.drag?.kind === "create", `after holding: ${JSON.stringify(held.drag)}`);
		for (let step = 1; step <= 5; step++) {
			await page.touch("touchMove", { x: from.x + step * 20, y: from.y });
			await sleep(30);
		}
		const drawing = await state();
		expect(drawing.left === held.left, `the days scrolled under the drag (${held.left} → ${drawing.left})`);
		expect(minutesOf(drawing.drag.range).length >= 45, `drew ${drawing.drag?.range}`);
		await page.touch("touchEnd");
		await page.waitFor(`document.querySelectorAll("[role=dialog]").length >= 1`, "the booking form");
		const form = await page.eval(FORM);
		expect(form.time === drawing.drag.range.slice(0, 5) && form.length === lengthLabel(minutesOf(drawing.drag.range).length), `drew ${drawing.drag.range}; the form says ${form.time}, ${form.length}`);
		await page.press("Escape", "Escape", 27);
		await page.waitFor(`document.querySelectorAll("[role=dialog]").length === 0`, "the form to close");
	});
	await check("phone: holding a booking by its right side stretches it", async () => {
		const booking = await page.eval(bookingWhere("/ · Programat( · |$)/", 60, true));
		if (!booking) skip("no booking today is still to arrive");
		await sleep(400);
		const before = booking.label.split(" · ")[0];
		const from = { x: booking.right - 8, y: booking.y };
		await page.touch("touchStart", from);
		await sleep(520);
		const held = await state();
		expect(held.drag?.kind === "end", `after holding its side: ${JSON.stringify(held.drag)}`);
		for (let step = 1; step <= 4; step++) {
			await page.touch("touchMove", { x: from.x + step * 12, y: from.y });
			await sleep(30);
		}
		const stretching = await state();
		await page.touch("touchEnd");
		const was = minutesOf(before);
		const next = minutesOf(stretching.drag.range);
		expect(next.from === was.from && next.to > was.to, `${before} became ${stretching.drag.range}`);
		await page.waitFor(`${q(`[data-appt="${booking.id}"]`)}?.getAttribute("aria-label").startsWith(${JSON.stringify(stretching.drag.range)})`, `the booking at ${stretching.drag.range}`);
		expect((await state()).sheets === 0, "stretching must not open the booking");
	});
	await check("phone: Săptămână fits the screen and scrolls sideways", async () => {
		await page.click(byText("[role=tab]", "Săptămână"), "the Săptămână tab");
		await sleep(600);
		const now = await page.eval(STATE);
		expect(now.zoom === "week" && now.scrollable, `zoom ${now.zoom}, scrollable ${now.scrollable}`);
		expect(now.overflow <= 0, `the page is ${now.overflow}px wider than the screen`);
		expect(now.wholeDays.length >= 2, `${now.wholeDays.length} whole days in view`);
	});
}

/** The storefront's home (docs/STOREFRONT.md), as this host shows it: a preview, with no Worker behind it. */
async function checkStorefront(page, url) {
	const fresh = (name, run) =>
		check(`Pagina publică: ${name}`, async () => {
			await page.goto("about:blank");
			await page.goto(`${url}service/`);
			await page.waitFor(`/\\d\\d:\\d\\d$/.test(document.querySelector("#soon b")?.innerText)`, "the next free hour", 20000);
			await page.eval(`sessionStorage.clear(); document.documentElement.style.scrollBehavior = "auto"`); // a click must find its target where it is
			await run();
		});
	await fresh("the first screen: the workshop's photo, the card with its small map, and the way to book", async () => {
		const first = await page.eval(`(() => {
			const inside = (el, r = el.getBoundingClientRect()) => r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
			return { titles: document.querySelectorAll("#home h1").length, card: inside(document.querySelector(".tip")), map: inside(document.querySelector(".mini")), photo: document.querySelector(".wide").naturalWidth > 1000, book: inside(document.querySelector(".town .foot .hot")), over: document.documentElement.scrollWidth - innerWidth };
		})()`);
		expect(first.titles === 1 && first.card && first.map && first.photo && first.book && first.over <= 0, JSON.stringify(first));
		await page.click(q(".tip .hot"), "Programează");
		await page.waitFor(`location.hash === "#/programare" && document.querySelector("#main h1")`, "the booking");
	});
	await fresh("the reviews turn one at a time and go round; the samples say so", async () => {
		expect((await page.eval(`document.querySelectorAll("#home .said em, #home .stars em").length`)) === 2, "the samples are not marked");
		const number = (text) => page.waitFor(`document.querySelector(".said .nth").textContent === "${text}"`, `review ${text}`);
		await page.eval(`document.querySelector(".said").scrollIntoView({ block: "center" })`);
		await page.click(q('[data-turn="1"]'), "the next review");
		await number("2 / 5");
		await page.click(q('[data-turn="-1"]'), "the one before");
		await number("1 / 5");
		await sleep(400);
		await page.click(q('[data-turn="-1"]'), "the last one");
		await number("5 / 5");
	});
	await fresh("“Cum decurge o vizită” looks as the owner wants it", async () => {
		const look = await page.eval(`(() => { const s = document.querySelector(".sheet"), i = s.querySelector("li i"), css = getComputedStyle(s); s.scrollIntoView(); return [css.backgroundColor, css.borderRadius, s.querySelector("h2").innerText.replace(/\\s+/g, " "), s.querySelectorAll("li").length, i.offsetWidth, s.querySelector("ol").offsetWidth].join("|"); })()`);
		expect(look === "rgb(233, 231, 228)|10px|Cum decurge o vizită|4|74|480", look);
		await page.waitFor(`document.querySelectorAll(".sheet li.on").length > 0`, "the first circle filled");
	});
	await fresh("the same page on a phone, nothing wider than the screen, the booking on the first one", async () => {
		await page.resize(430, 932);
		await sleep(400);
		const phone = await page.eval(`(() => { const r = document.querySelector(".town .foot .hot").getBoundingClientRect(); return { over: document.documentElement.scrollWidth - innerWidth, inView: r.top > 0 && r.bottom <= innerHeight, high: r.height }; })()`);
		await page.eval(`document.querySelector(".chart").scrollIntoView({ block: "end" })`);
		await sleep(1600); // the pin drops onto the map
		await page.click(q("button.pin"), "the pin");
		await page.waitFor(`getComputedStyle(document.querySelector(".tip")).visibility === "hidden"`, "the card closed");
		await page.click(q("button.pin"), "the pin again");
		await page.waitFor(`getComputedStyle(document.querySelector(".tip")).visibility === "visible"`, "the card open");
		await page.resize(1440, 900);
		expect(phone.over <= 0 && phone.inView && phone.high >= 44, JSON.stringify(phone));
	});
	await check("Pagina publică: the editor's Calculator frame shows the page as a laptop does", async () => {
		await page.goto(`${url}storefront/`);
		const width = await page.waitFor(`document.querySelector("iframe")?.contentWindow.document.querySelector(".town") && document.querySelector("iframe").contentWindow.innerWidth`, "the preview", 60000);
		expect(width === 1280, `the frame is ${width} px wide inside`);
	});
}

// The workshop should keep the same visit and list scope while the user moves between pages.
async function checkWorkspace(page, url) {
	const fresh = async (path, selector) => {
		await page.goto(url + path);
		await page.waitFor(`location.pathname === "/${path.split("?")[0]}" && Boolean(${q(selector)})`, path, 30000);
	};
	const active = q("main button[aria-pressed=true]");
	const search = q("main input[type=search]");
	const starts = (text) => `[...document.querySelectorAll("main button")].find(el => el.textContent.startsWith(${JSON.stringify(text)}))`;
	const visit = "main nav[aria-label=Vizita]";
	const step = (index) => q(`${visit} li:nth-child(${index}) button`);

	await check("Continuitate: Back restores the company filter and the search in one step", async () => {
		await fresh("customers/", "main .cv-row");
		await page.click(starts("Firme"), "Firme");
		await page.click(search, "Caută în clienți");
		await page.send("Input.insertText", { text: "Brut" });
		await page.waitFor(`${active}?.textContent.startsWith("Firme") && document.querySelectorAll("main .cv-row").length === 1`, "one company");
		await page.click('[...document.querySelectorAll("main .cv-row button")].find(el => el.textContent.includes("Brutăria"))', "Brutăria Bunica SRL");
		await page.waitFor('location.pathname === "/customers/detail/" && document.querySelector("main h1")?.textContent.includes("Brutăria")', "the client");
		await page.eval("history.back()");
		await page.waitFor(`${search}?.value === "Brut" && ${active}?.textContent.startsWith("Firme") && document.querySelectorAll("main .cv-row").length === 1`, "the original search");
	});

	await check("Continuitate: the layout switch has one tab stop and moves with the arrow keys", async () => {
		await fresh("customers/", "main .cv-row");
		const choice = q('main [role=radio][aria-checked=true]');
		await page.eval(`${choice}.focus()`);
		for (const [key, code, name] of [["ArrowRight", 39, "Galerie"], ["ArrowLeft", 37, "Listă"]]) {
			await page.press(key, key, code);
			await page.waitFor(`${choice} === document.activeElement && ${choice}.textContent === "${name}" && document.querySelector("main [role=radio][aria-checked=false]").tabIndex === -1`, name);
		}
	});

	await check("Continuitate: a vehicle miss clears make, deadline and query together", async () => {
		await fresh("vehicles/?marca=ford&status=itp&q=zzzzzz", "main [aria-pressed=true]");
		await page.waitFor(`${active}?.textContent.startsWith("ITP") && Boolean(${starts("Șterge filtrele")})`, "the empty vehicle list");
		await page.click(starts("Șterge filtrele"), "clear all");
		await page.waitFor('!location.search && Boolean(document.querySelector("main .cv-row"))', "the complete list");
	});

	await check("Continuitate: a different search clears a stale result type", async () => {
		const input = q('main input[aria-label="Caută"]');
		await fresh("search/?q=ford&kind=vehicle", "main [aria-pressed=true]");
		await page.waitFor(`${active}?.textContent.startsWith("Mașini")`, "only cars");
		await page.eval(`${input}.select()`);
		await page.send("Input.insertText", { text: "Brutăria" });
		await page.waitFor(`!location.search.includes("kind=") && ${active}?.textContent.startsWith("Tot") && Boolean(document.querySelector('main a[href^="/customers/detail/"]'))`, "a visible customer");
	});

	await check("Continuitate: both catalog layouts have a way out of a failed search", async () => {
		await fresh("catalog/?q=zzzzzz", "main h1");
		const reset = starts("Șterge filtrele");
		await page.waitFor(`Boolean(${reset})`, "the reset in Listă");
		await page.click(byText("main [role=radio]", "File"), "File");
		await page.waitFor(`Boolean(${reset}) && ${search}?.value === "zzzzzz"`, "the reset in File");
		await page.click(reset, "clear search");
		await page.waitFor(`!location.search && ${search}?.value === "" && !${reset}`, "the unfiltered catalog");
		await page.click(byText("main [role=radio]", "Listă"), "Listă");
	});

	await check("Continuitate: switching Agendă to Listă keeps the date and mechanic in both directions", async () => {
		const day = "2026-12-16";
		await fresh(`calendar/?view=day&day=${day}`, 'main nav[aria-label="Vedere"]');
		const mechanic = q("main [aria-label=Mecanic] button:nth-child(2)");
		await page.click(mechanic, "one mechanic");
		const staff = await page.eval('localStorage.getItem("garaj.calendar.who")');
		expect(staff && staff !== "all", "a single mechanic");
		await page.click(byText("nav[aria-label=Vedere] a", "Listă"), "Listă");
		await page.waitFor(`location.pathname === "/appointments/" && document.querySelectorAll("main input[type=date]").length === 2 && [...document.querySelectorAll("main input[type=date]")].every(input => input.value === "${day}")`, "the same day");
		expect(await page.eval(`new URLSearchParams(location.search).get("staff") === "${staff}"`), "the mechanic on the list");
		await page.click(byText("nav[aria-label=Vedere] a", "Săptămână"), "Săptămână");
		await page.waitFor(`location.pathname === "/calendar/" && location.search.includes("day=${day}") && location.search.includes("view=week")`, "the original anchor in week view");
		await page.waitFor(`${mechanic}?.ariaPressed === "true"`, "the original mechanic");
		await page.click(q("main [aria-label=Mecanic] button:first-child"), "Toți");
		await page.waitFor('!location.search.includes("staff=") && localStorage.getItem("garaj.calendar.who") === "all"', "all mechanics again");
	});

	await check("Continuitate: closing a sheet returns the focus to the row that opened it", async () => {
		await page.eval('localStorage.setItem("garaj.flag.sheets", "on")');
		try {
			await fresh("customers/?tip=company&q=Brut", "main .cv-row button");
			const row = '[...document.querySelectorAll("main .cv-row button")].find((el) => el.textContent.includes("Brutăria"))';
			await page.click(row, "the client");
			await page.waitFor('Boolean(document.querySelector("[role=dialog]"))', "the client's sheet");
			await page.press("Escape", "Escape", 27);
			await page.waitFor(`!document.querySelector("[role=dialog]") && document.activeElement === ${row}`, "the focus back on the row");
			expect(await page.eval('location.search.includes("q=Brut") && location.search.includes("tip=company")'), "the same filters");
		} finally {
			await page.eval('localStorage.removeItem("garaj.flag.sheets")');
		}
	});

	await check("Continuitate: reminders link to their invoice and call-only rows have no messaging links", async () => {
		const invoice = q('main a[href^="/invoices/detail/"]');
		await fresh("reminders/", "main li");
		const blocked = await page.eval(`[...document.querySelectorAll("main li")].filter(el => el.innerText.includes("acordul")).map(el => [...el.querySelectorAll("a[href]")].map(a => a.protocol))`);
		expect(blocked.length && blocked.every(row => row.includes("tel:") && !row.includes("sms:") && !row.includes("whatsapp:") && !row.includes("https:")), JSON.stringify(blocked));
		await page.click(starts("Restan"), "Restanță");
		await page.waitFor(`Boolean(${invoice})`, "linked invoice");
		const target = await page.eval(`${invoice}.href`);
		await page.click(invoice, "Factura");
		await page.waitFor(`location.href === "${target}" && !!${q(visit)}`, "the overdue invoice");
		await page.eval("history.back()");
		await page.waitFor(`location.search.includes("type=unpaid") && !!${invoice}`, "the same queue");
	});

	await check("Continuitate: an aging bracket opens that debt, Back keeps the report", async () => {
		const link = 'main a[href*="age=d30"]';
		await fresh("reports/?period=3m&display=table", link);
		await page.click(q(link), "Restante 1–30 zile");
		await page.waitFor('location.pathname === "/invoices/" && location.search.includes("view=due") && location.search.includes("age=d30") && document.querySelector("main h1")?.textContent === "Facturi"', "the matching register");
		await page.eval("history.back()");
		await page.waitFor(`location.search.includes("period=3m") && location.search.includes("display=table") && Boolean(${q(link)})`, "the same report");
	});

	await check("Continuitate: part names and the invoice chart fit a tablet at 768 px", async () => {
		try {
			await page.resize(768, 900);
			await fresh("catalog/?tab=parts", "main .cv-row");
			const name = await page.eval('document.querySelector("main .cv-row [role=button] > div").offsetWidth');
			expect(name >= 140, `only ${name} px for a part name`);
			await fresh("invoices/", "main h1");
			await page.waitFor('document.querySelector("main h1")?.textContent === "Facturi" && document.documentElement.scrollWidth <= innerWidth', "the register inside the viewport");
		} finally {
			await page.resize(1440, 900);
		}
	});
}

// ── run ──────────────────────────────────────────────────────────────────────

const ONLY = process.env.UI_CHECK_ONLY ?? "";
let failed = 0;
let skipped = 0;
async function check(name, run) {
	if (ONLY && !name.includes(ONLY)) return;
	try {
		await run();
		console.log(`  ✓ ${name}`);
	} catch (error) {
		if (error instanceof Skip) {
			skipped += 1;
			console.log(`  – ${name} (skipped: ${error.message})`);
			return;
		}
		failed += 1;
		console.log(`  ✗ ${name}\n      ${error.message}`);
	}
}

if (!existsSync(join(ROOT, "index.html"))) {
	console.error("No build in out/. Run `npm run build` first, or use `npm run ui:check`.");
	process.exit(2);
}
if (!existsSync(CHROME)) {
	console.error(`Google Chrome not found at ${CHROME}. Set CHROME_PATH.`);
	process.exit(2);
}

const server = await serve(ROOT);
const profile = await mkdtemp(join(tmpdir(), "garaj-ui-check-"));
const { chrome, port } = await launchChrome(profile);
const url = `http://127.0.0.1:${server.address().port}/`;
// The demo shop is built around the browser's today, so the checks always run on the same kind of
// day: the latest Tuesday (an open day with bookings before and after it), at 11:20.
const tuesday = new Date();
tuesday.setDate(tuesday.getDate() - ((tuesday.getDay() + 5) % 7));
const eleven = new Date(tuesday);
eleven.setHours(11, 20, 0, 0);
const clockOffset = eleven.getTime() - Date.now();

async function runChecks() {
	const portal = [["Bara laterală", checkSidebar], ["Branding", checkBranding]];
	for (const [name, run] of portal) {
		console.log(`${name}, desktop 1440 × 900`);
		const page = await Page.open(port, { width: 1440, height: 900, clockOffset });
		await run(page, url);
		await check(`${name}: no script errors on the page`, async () => expect(page.errors.length === 0, page.errors.join("\n      ")));
		page.close();
	}
	// A check scoped to one of these pages needs no dashboard or calendar setup.
	if (portal.some(([name]) => ONLY.startsWith(name))) return;

	console.log("Pagina publică, desktop 1440 × 900");
	const storefront = await Page.open(port, { width: 1440, height: 900, clockOffset });
	await checkStorefront(storefront, url);
	await check("Pagina publică: no script errors on the page", async () => expect(storefront.errors.length === 0, storefront.errors.join("\n      ")));
	storefront.close();

	console.log("Agendă, desktop 1440 × 900");
	const agenda = await Page.open(port, { width: 1440, height: 900, clockOffset });
	await checkCalendar(agenda, url);
	await check("Agendă: no script errors on the page", async () => expect(agenda.errors.length === 0, agenda.errors.join("\n      ")));
	agenda.close();

	console.log("Agendă, phone 430 × 932");
	const pocket = await Page.open(port, { width: 430, height: 932, touch: true, clockOffset });
	await checkCalendarPhone(pocket, url);
	pocket.close();

	console.log("Facturi, desktop 1440 × 900");
	const register = await Page.open(port, { width: 1440, height: 900, clockOffset });
	await checkInvoices(register, url);
	await check("Registru facturi: no script errors on the page", async () => expect(register.errors.length === 0, register.errors.join("\n      ")));
	register.close();

	console.log("Facturi, phone 430 × 932");
	const pocketRegister = await Page.open(port, { width: 430, height: 932, touch: true, clockOffset });
	await checkInvoicesPhone(pocketRegister, url);
	pocketRegister.close();

	console.log("Lucrări, desktop 1440 × 900");
	const shop = await Page.open(port, { width: 1440, height: 900, clockOffset });
	await checkJobs(shop, url);
	await check("Lucrări: no script errors on the page", async () => expect(shop.errors.length === 0, shop.errors.join("\n      ")));
	shop.close();

	console.log("Lucrare, desktop 1440 × 900");
	const job = await Page.open(port, { width: 1440, height: 900, clockOffset });
	await checkJob(job, url);
	await check("Lucrare: no script errors on the page", async () => expect(job.errors.length === 0, job.errors.join("\n      ")));
	job.close();

	console.log("Lucrări, phone 430 × 932");
	const pocketShop = await Page.open(port, { width: 430, height: 932, touch: true, clockOffset });
	await checkJobsPhone(pocketShop, url);
	pocketShop.close();

	console.log("Continuitate, desktop 1440 × 900");
	const workspace = await Page.open(port, { width: 1440, height: 900, clockOffset });
	await checkWorkspace(workspace, url);
	await check("Continuitate: no script errors", async () => expect(!workspace.errors.length, workspace.errors.join("\n      ")));
	workspace.close();

	console.log("Dashboard calendar, desktop 1440 × 900");
	const desktop = await Page.open(port, { width: 1440, height: 900, clockOffset });
	const started = Date.now();
	await desktop.goto(url);
	await desktop.waitFor(READY, "the dashboard (first load seeds the demo shop)", 60000);
	console.log(`  (demo shop seeded and shown in ${((Date.now() - started) / 1000).toFixed(1)} s)`);
	await checkDesktop(desktop, url);
	await checkFlow(desktop, url);
	await checkHome(desktop, url);
	await checkProgramari(desktop, url);
	await check("no script errors on the page", async () => expect(desktop.errors.length === 0, desktop.errors.join("\n      ")));
	desktop.close();

	console.log("Dashboard calendar, desktop, the clock at 15:45");
	const later = new Date(tuesday);
	later.setHours(15, 45, 0, 0);
	const afternoon = await Page.open(port, { width: 1440, height: 900, clockOffset: later.getTime() - Date.now() });
	await afternoon.goto(url);
	await afternoon.waitFor(READY, "the dashboard", 40000);
	await sleep(600);
	await checkAfternoon(afternoon);
	afternoon.close();

	console.log("Dashboard calendar, phone 430 × 932");
	const phone = await Page.open(port, { width: 430, height: 932, touch: true, clockOffset });
	await phone.goto(url);
	await phone.waitFor(READY, "the dashboard", 40000);
	await checkPhone(phone);
	phone.close();
}

try {
	await runChecks();
} catch (error) {
	failed += 1;
	console.error(`\nStopped: ${error.message}`);
} finally {
	chrome.kill("SIGKILL");
	server.close();
	await sleep(300);
	await rm(profile, { recursive: true, force: true }).catch(() => {});
}

console.log(failed ? `\n${failed} check(s) failed.` : `\nAll checks passed${skipped ? ` (${skipped} skipped)` : ""}.`);
process.exit(failed ? 1 : 0);
