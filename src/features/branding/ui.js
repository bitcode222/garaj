// What every part of the guide shares: the logo it is drawn with, toasts, copying, groups of buttons and sliders.

import { FIRST, LOGOS } from "./brand.js";
import { copyText } from "./files.js";
import { drawLogo } from "./logo.js";
import { ring } from "./shapes.js";

export const $ = (selector, root = document.querySelector(".branding-page")) => root?.querySelector(selector);
export const $$ = (selector, root = document.querySelector(".branding-page")) => [...root.querySelectorAll(selector)];
export const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const calm = matchMedia("(prefers-reduced-motion: reduce)");
export const between = (value, low, high) => Math.min(high, Math.max(low, value));
/** A colour's name inside a sentence: portocaliu NC, not portocaliu nc. */
export const inside = (name) => name[0].toLowerCase() + name.slice(1);
/** 1 fișier, 5 fișiere, 28 de fișiere. */
export const many = (n, one, more) => (n === 1 ? `1 ${one}` : `${n}${n % 100 >= 20 || (n && n % 100 === 0) ? " de" : ""} ${more}`);

const ICON = {
	copy: '<path d="M8 8h12v12H8z"/><path d="M16 8V4H4v12h4"/>',
	down: '<path d="M12 3v12m-5-5 5 5 5-5M4 20h16"/>',
	again: '<path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5"/>',
	close: '<path d="m6 6 12 12M18 6 6 18"/>',
	left: '<path d="m15 5-7 7 7 7"/>',
	right: '<path d="m9 5 7 7-7 7"/>',
	mix: '<path d="M3 7h4l10 10h4m-3-3 3 3-3 3M3 17h4l2.5-2.5m5-5L17 7h4m-3-3 3 3-3 3"/>',
	plus: '<path d="M12 5v14M5 12h14"/>',
};
export const icon = (name) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICON[name]}</svg>`;
export const nutIcon = `<svg class="nut" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${ring(12, 12, 11, 30, 0.42)}"/></svg>`;
export const fileButton = (action, label, name = "down") => `<button type="button" class="file" data-do="${action}">${icon(name)}${label}</button>`;

let hide;
export function toast(text) {
	const el = $("#toast");
	if (!el) return; // A download can finish after the page has closed.
	// A dialog covers the page: the toast has to live inside it to be seen.
	($("dialog[open]") ?? $(".nc-guide")).append(el);
	el.innerHTML = `${nutIcon}<span>${esc(text)}</span>`;
	el.classList.remove("on");
	void el.offsetWidth;
	el.classList.add("on");
	clearTimeout(hide);
	hide = setTimeout(() => el.classList.remove("on"), 2200);
}
export async function copy(text, said) {
	await copyText(text);
	toast(said);
}
/** Runs what a button asked for; a failure is said, not swallowed. */
export async function work(button, task) {
	button.disabled = true;
	try {
		await task();
	} catch (error) {
		console.error(error);
		toast("Nu a mers. Încearcă din nou.");
	} finally {
		button.disabled = false;
	}
}

export const seg = (name, label, options, value) =>
	`<div class="seg" role="group" aria-label="${label}" data-seg="${name}">${options.map(([id, text]) => `<button type="button" data-id="${id}" aria-pressed="${id === value}">${text}</button>`).join("")}</div>`;
export function setSeg(root, name, value) {
	for (const button of $$(`[data-seg="${name}"] [data-id]`, root)) button.setAttribute("aria-pressed", String(button.dataset.id === value));
}
export function onSeg(root, name, pick) {
	$(`[data-seg="${name}"]`, root).addEventListener("click", (event) => {
		const id = event.target.closest("[data-id]")?.dataset.id;
		if (id === undefined) return;
		setSeg(root, name, id);
		pick(id);
	});
}
export const onDo = (root, tasks) =>
	root.addEventListener("click", (event) => {
		const button = event.target.closest("[data-do]");
		if (button && tasks[button.dataset.do]) work(button, () => tasks[button.dataset.do](button));
	});

export const slider = (name, label, min, max, value, unit = "") =>
	`<label class="slide"><span>${label}</span><output>${value}${unit}</output><input type="range" name="${name}" min="${min}" max="${max}" value="${value}" data-unit="${unit}" style="--v:${(value - min) / (max - min)}"></label>`;
// Every slider's thumb is a nut that turns as it moves.
function slide({ target }) {
	if (target.type !== "range") return;
	target.style.setProperty("--v", (target.value - target.min) / (target.max - target.min));
	const said = target.parentElement.querySelector("output");
	if (said && target.dataset.unit !== undefined) said.textContent = `${target.value}${target.dataset.unit}`;
}

/** A thing dragged with the pointer or the arrows: `move(dx, dy, event)` gets each step, in pixels. */
export function draggable(el, move, { handle = el, step = 12 } = {}) {
	let last = null;
	el.addEventListener("pointerdown", (event) => {
		if (event.button) return;
		last = [event.clientX, event.clientY];
		el.setPointerCapture(event.pointerId);
		el.classList.add("held");
		move(0, 0, event);
	});
	el.addEventListener("pointermove", (event) => {
		if (!last) return;
		move(event.clientX - last[0], event.clientY - last[1], event);
		last = [event.clientX, event.clientY];
	});
	for (const end of ["pointerup", "pointercancel"]) el.addEventListener(end, () => ((last = null), el.classList.remove("held")));
	handle.addEventListener("keydown", (event) => {
		const way = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
		if (!way) return;
		event.preventDefault();
		move(...way, null);
	});
}

// ── the logo the whole guide is drawn with ─────────────────────────────────
const KEY = "nc.branding.logo";
export const state = { pick: "actual", settings: LOGOS.actual, logo: null };
try {
	const kept = JSON.parse(localStorage.getItem(KEY));
	if (kept?.pick in LOGOS) Object.assign(state, { pick: kept.pick, settings: LOGOS[kept.pick] });
	else if (kept?.settings) Object.assign(state, { pick: "studio", settings: { ...FIRST, ...kept.settings } });
} catch {
	// nothing kept, or storage is off: the current logo
}
state.logo = drawLogo(state.settings);
const watchers = [];
const observers = [];
export function observe(observer, target) {
	observers.push(observer);
	observer.observe(target);
}

export function startUI(root, signal) {
	root.addEventListener("input", slide, { capture: true, signal });
	signal.addEventListener("abort", () => {
		clearTimeout(hide);
		watchers.length = 0;
		for (const observer of observers.splice(0)) observer.disconnect();
	});
}

export function onLogo(draw) {
	watchers.push(draw);
	draw(state.logo);
}
export function useLogo(pick, settings = LOGOS[pick]) {
	const logo = drawLogo(settings); // settings it cannot draw throw here, before anything changes
	Object.assign(state, { pick, settings, logo });
	try {
		localStorage.setItem(KEY, JSON.stringify(pick === "studio" ? { settings } : { pick }));
	} catch {
		// it lasts until the page closes
	}
	for (const draw of watchers) draw(logo);
}
