// The public storefront (docs/STOREFRONT.md): the shop's public pages, booking and the customer's account, hash-routed
// over the Worker's API.

import { caption, DAY_NAMES, hoursOn, kindOf, normalize, openingText, photo } from "./catalog.js";
import { CREDITS, LICENCES } from "./credits.js";
import { bookLabel, homeHtml, homeView, NO_SERVICE, questions } from "./home.js";
import { phoneHomeHtml, scrollPhoneHome, watchPhoneHome } from "./home-phone.js";
import { addButton, addressText, ARROW, callLink, capital, esc, facts, fmt, go, hoursRows, hoursText, imagePath, lei, longDay, mapsLink, MAX_SERVICES, MORE, phoneText, PLUS, plural, serviceLink, serviceRow, shortDay, shopToday, shot, span, svg, time, ZONE } from "./parts.js";
import { pageTitle } from "./seo.js";

const DRAFT_KEY = "garaj.service.draft";
// The shop's app writes what it would publish here (src/lib/storefront-preview.js): the page shows it when the Worker
// does not answer, and always with ?preview=1 (the editor's frame).
const PREVIEW_KEY = "garaj.storefront.preview";
const FORCE_PREVIEW = new URLSearchParams(location.search).get("preview") === "1";
// embed=1: the dashboard's window. Same page, but no live socket and no minute timer, so it costs little while it is shown.
const EMBED = new URLSearchParams(location.search).get("embed") === "1";
if (EMBED) document.documentElement.classList.add("embed");
// A phone keeps its home page of 23 Dec 2026 for now (home-phone.js, docs/PHONE-LATER.md).
const PHONE = matchMedia("(max-width: 767px)");
const DEMO_PHONE = "0722 000 111";
const STATUS = { requested: "Așteaptă confirmarea", confirmed: "Confirmată", in_shop: "În service", done: "Finalizată", declined: "Refuzată", cancelled: "Anulată", no_show: "Neprezentare", expired: "Expirată" };
const VISIT_STATUS = { estimate: "Deviz", approved: "Aprobată", in_progress: "În lucru", waiting_parts: "Așteaptă piese", ready: "Gata", delivered: "Predată", cancelled: "Anulată", declined: "Refuzată" };
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const main = $("#main");
const emptyDraft = () => ({ serviceIds: [], start: null, end: null, day: null, vehicleId: null, complaint: "", key: null });
const state = { preview: false, profile: null, me: null, draft: readDraft(), tab: "bookings", view: "", arg: "", sent: null, query: "", category: "" };

const carName = (car) => [car.make, car.model].filter(Boolean).join(" ") || "Mașină";

function readDraft() {
	try {
		const draft = { ...emptyDraft(), ...JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "{}") };
		// A tab left open since yesterday: the hour is gone, the services stay.
		return draft.start && draft.start <= new Date().toISOString() ? { ...draft, start: null, end: null, key: null } : draft;
	} catch {
		return emptyDraft();
	}
}
function saveDraft() {
	try {
		sessionStorage.setItem(DRAFT_KEY, JSON.stringify(state.draft));
	} catch {
		// the draft simply lives until the page closes
	}
}
function clearDraft() {
	state.draft = emptyDraft();
	saveDraft();
}
/** Another hour or other services is another request, so it gets its own idempotency key. */
function dropTime() {
	Object.assign(state.draft, { start: null, end: null, key: null });
	saveDraft();
}

class ApiError extends Error {
	constructor(status, code, message) {
		super(message);
		this.status = status;
		this.code = code;
	}
}

async function api(path, { method = "GET", data } = {}) {
	let response;
	try {
		response = await fetch(`/api${path}`, { method, credentials: "same-origin", headers: data !== undefined ? { "Content-Type": "application/json" } : {}, body: data !== undefined ? JSON.stringify(data) : undefined });
	} catch {
		throw new ApiError(0, "offline", "Nu există conexiune. Verifică internetul și încearcă din nou.");
	}
	const payload = await response.json().catch(() => null);
	if (!response.ok) throw new ApiError(response.status, payload?.error ?? "server", payload?.message ?? "A apărut o eroare. Mai încearcă o dată.");
	return payload;
}

let toastTimer;
function toast(message) {
	const el = $("#toast");
	el.textContent = message;
	el.hidden = false;
	clearTimeout(toastTimer);
	toastTimer = setTimeout(() => (el.hidden = true), 3800);
}

const serviceById = (id) => state.profile.services.find((service) => service.id === id);
const chosen = () => state.draft.serviceIds.map(serviceById).filter(Boolean);
const totalMinutes = () => Math.max(30, Math.ceil(chosen().reduce((sum, service) => sum + service.minutes, 0) / 30) * 30);
const priceFrom = () => chosen().reduce((sum, service) => sum + service.priceFrom, 0);
const hasPrices = () => state.profile.services.some((service) => service.priceFrom);
const names = (services) => services.map((service) => service.name).join(", ");

// ── small pieces ─────────────────────────────────────────────────────────────

const back = (path, text) => `<a class="back" href="#/${path}">${svg('<path d="M19 12H5M11 6l-6 6 6 6"/>')}${text}</a>`;
const lines = (list) => `<ul class="plainlist">${list.map((line) => `<li>${esc(line)}</li>`).join("")}</ul>`;
const field = (id, label, value = "", attributes = "") => `<label class="field" for="${id}">${label}<input id="${id}" value="${esc(value)}" ${attributes}></label>`;
const stepper = (now) => `<ol class="steps" aria-label="Pasul ${now + 1} din 4">${["Servicii", "Data și ora", "Telefon", "Confirmare"].map((text, i) => `<li class="${i < now ? "was" : i === now ? "is" : ""}"${i === now ? ' aria-current="step"' : ""}>${i + 1}. ${text}</li>`).join("")}</ol>`;
// Only a Romanian number gets the blue strip; anything else is a plain plate.
const plate = (text) => `<span class="plate${/^[A-Z]{1,2}[ -]?\d{2,3}[ -]?[A-Z]{3}$/i.test(text ?? "") ? "" : " other"}"><span>${esc(text)}</span></span>`;

/** A new photo fades in over the last one. */
function show(box, name) {
	if (box.dataset.photo === name) return;
	box.dataset.photo = name;
	const old = [...box.children];
	const img = new Image();
	img.alt = "";
	img.src = imagePath(name);
	box.append(img);
	const done = () => old.forEach((other) => other.remove());
	if (calm || !old.length) return done();
	img.decode().catch(() => {}).then(() => img.animate([{ opacity: 0, scale: 1.05 }, { opacity: 1, scale: 1 }], { duration: 450, easing: "cubic-bezier(.2, .7, .2, 1)" }).finished.then(done, done));
}

function updateHours() {
	const { hours } = state.profile ?? {};
	if (!hours) return;
	const now = new Date();
	const day = shopToday();
	const today = DAY_NAMES.indexOf(fmt(now, { weekday: "long" }));
	const { open, text } = openingText(hours, day, time(now));
	const own = hoursOn(day, hours);
	for (const li of $$("[data-weekday]")) li.classList.toggle("today", Number(li.dataset.weekday) === today);
	const program = $("#program");
	program.hidden = false;
	program.classList.toggle("open", open);
	program.title = text;
	program.lastElementChild.innerHTML = `${own ? `${esc(own.open)}–${esc(own.close)}` : "Închis azi"}<i>, ${open ? "deschis" : "închis"} acum</i>`;
	for (const el of $$(".status")) {
		el.classList.toggle("open", open);
		el.textContent = "until" in el.dataset ? text : open ? "Deschis acum" : "Închis acum";
	}
}
if (!EMBED) setInterval(updateHours, 60000);

const loginOffline = () => !state.preview && !state.me?.customer && state.profile.loginAvailable === false;
const homeNow = () => homeView(state.profile, { offline: loginOffline() });
/** The home page with the booking bar on it. */
const onNewHome = () => state.view === "home" && !PHONE.matches;

// ── picking services, from any page ──────────────────────────────────────────

const TRAY_VIEWS = ["home", "serviciu", "preturi", "programare"];

function paintPicks() {
	const { serviceIds } = state.draft;
	for (const button of $$("[data-pick]")) {
		const on = serviceIds.includes(button.dataset.pick);
		button.setAttribute("aria-pressed", String(on));
		if (button.dataset.label) button.textContent = on ? "Adăugat" : button.dataset.label;
	}
	const list = chosen();
	$("#tray").classList.toggle("off", !list.length || !TRAY_VIEWS.includes(state.view) || (onNewHome() && card.seen));
	if (!list.length) return;
	$("#tray b").textContent = list.length === 1 ? list[0].name : plural(list.length);
	$("#tray small").textContent = `${span(totalMinutes())}${priceFrom() ? `, de la ${lei(priceFrom())}` : ""}`;
	$("#when").textContent = onNewHome() && state.draft.start ? continueText() : "Alege ora";
}

/** Picks or drops a service; true when it is now picked. */
function togglePick(id) {
	const { draft } = state;
	const on = draft.serviceIds.includes(id);
	if (!on && draft.serviceIds.length >= MAX_SERVICES) {
		toast(`Poți alege cel mult ${MAX_SERVICES} servicii.`);
		return false;
	}
	draft.serviceIds = on ? draft.serviceIds.filter((other) => other !== id) : [...draft.serviceIds, id];
	$("#toast").hidden = true;
	card.keep = draft.start;
	dropTime();
	if (onNewHome()) loadCard();
	else paintPicks();
	return !on;
}

document.addEventListener("click", (event) => {
	const button = event.target.closest("[data-pick]");
	if (!button || !state.profile) return;
	// "Programează" beside a service on the home page: its hours are in the bar.
	if (togglePick(button.dataset.pick) && button.classList.contains("add")) toCard();
});
for (const type of ["pointerover", "focusin"]) {
	document.addEventListener(type, (event) => {
		const row = event.target.closest?.("[data-look]");
		if (row && !row.closest("#home")) show($("#side"), row.dataset.look);
	});
}
$("#when").addEventListener("click", () => {
	if (!onNewHome()) visit("programare/ora");
	else if (state.draft.start) visit(stepAfterCard());
	else toCard();
});

// ── home ─────────────────────────────────────────────────────────────────────

function updateNextBooking() {
	const link = $("#upcoming");
	if (!link) return;
	const next = state.me?.bookings?.filter((booking) => ["requested", "confirmed"].includes(booking.status)).sort((a, b) => a.start.localeCompare(b.start))[0];
	link.hidden = !next;
	if (next) link.textContent = `${STATUS[next.status]}: ${longDay(next.start)}, ${time(next.start)}`;
}

function renderHome() {
	const phone = PHONE.matches;
	const next = document.createElement("template");
	next.innerHTML = phone ? phoneHomeHtml(homeNow()) : homeHtml(homeNow());
	// What the Worker already sent stays when it is the same page: nothing flickers and the photo loads once.
	if ($("#sent")?.innerHTML === next.innerHTML) $("#home > .loading")?.remove();
	else $("#home").replaceChildren(next.content);
	watchCard.disconnect();
	if (phone) watchPhoneHome();
	else {
		if ($("#book-service")) watchCard.observe($("#rezervare"));
		// On the first screen until the observer says otherwise, so the tray does not blink.
		card.seen = true;
		loadCard();
	}
	updateHours();
	updateNextBooking();
}
PHONE.addEventListener("change", () => state.view === "home" && route({ keepScroll: true }));

let lastY = 0;
function onScroll() {
	if (state.view !== "home") return;
	const y = scrollY;
	if (PHONE.matches) scrollPhoneHome();
	else {
		// The bar leaves as you read on and comes back as soon as you turn.
		const bar = $("header");
		if (Math.abs(y - lastY) > 6 || y < 200) bar.classList.toggle("away", y > lastY && y > 200);
		bar.classList.toggle("stuck", y > 8);
	}
	lastY = y;
	for (const li of $$(".sheet li")) li.classList.toggle("on", li.getBoundingClientRect().top < innerHeight * 0.62);
}
addEventListener("scroll", onScroll, { passive: true });
addEventListener("resize", onScroll);

// ── home: the booking bar. The same draft and the same hours as the booking pages, on the first screen ──

/** A service is picked before its day: the first of these days with a free hour is chosen. */
const LOOK_AHEAD = 7;
// `byHand`: the visitor chose the day, so it stays even when it is full. `keep`: the hour chosen before another service
// was added; it stays chosen when the longer visit still fits there. `seen`: the bar is on the screen, so no tray.
const card = { run: 0, slots: null, loading: false, error: "", byHand: false, keep: null, seen: false };
const watchCard = new IntersectionObserver(([entry]) => {
	card.seen = entry.isIntersecting;
	paintPicks();
}, { threshold: 0.3 });

function toCard(behavior = calm ? "instant" : "smooth") {
	$("#rezervare").scrollIntoView({ behavior, block: "center" });
	$(chosen().length ? "#book-hour" : "#book-service")?.focus({ preventScroll: true });
}
const continueText = () => `Continuă, ${shortDay(state.draft.start)}, ${time(state.draft.start)}`;
const stepAfterCard = () => (!chosen().length ? "programare" : state.preview ? "programare/ora" : state.me?.customer ? "programare/verifica" : "programare/telefon");
const openDays = () => nextDays().filter((day) => day.open);

/** The hours of the shop's schedule: all there is in the preview, which has no Worker to ask (the bar says so). */
function scheduleHours(day) {
	const { open, close } = hoursOn(day, state.profile.hours) ?? {};
	if (!open) return [];
	const minutes = (clock) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
	const guess = Date.parse(`${day}T12:00:00Z`);
	const zone = Date.parse(`${day}T${time(guess)}:00Z`) - guess;
	const slots = [];
	for (let at = minutes(open); at + totalMinutes() <= minutes(close); at += 30) {
		const start = Date.parse(`${day}T00:00:00Z`) + at * 60_000 - zone;
		if (start >= Date.now() + 120 * 60_000) slots.push({ start: new Date(start).toISOString(), end: new Date(start + totalMinutes() * 60_000).toISOString() });
	}
	return slots;
}

const slotsOn = async (day) => (state.preview || EMBED ? scheduleHours(day) : (await api(`/slots?day=${day}&services=${encodeURIComponent(state.draft.serviceIds.join(","))}`)).slots);

async function loadCard() {
	const run = ++card.run;
	const { draft } = state;
	const days = openDays();
	if (!days.some((day) => day.day === draft.day)) draft.day = (days.find(({ day }) => scheduleHours(day).length) ?? days[0])?.day ?? null;
	Object.assign(card, { error: "", loading: chosen().length > 0 && days.length > 0 });
	if (!card.loading) card.slots = null;
	paintCard();
	if (!card.loading) return;
	try {
		const from = days.findIndex((day) => day.day === draft.day);
		for (const { day } of days.slice(from, from + (card.byHand ? 1 : LOOK_AHEAD))) {
			const slots = await slotsOn(day);
			if (run !== card.run) return;
			Object.assign(draft, { day });
			card.slots = slots;
			if (slots.length) break;
		}
		const same = card.slots.find((slot) => slot.start === (draft.start ?? card.keep));
		if (same) Object.assign(draft, { start: same.start, end: same.end });
		else if (draft.start) dropTime();
	} catch (error) {
		if (run !== card.run) return;
		if (error.code === "services_changed") return servicesChanged(error.message);
		card.error = error.message;
	}
	card.loading = false;
	saveDraft();
	paintCard();
}

function paintCard() {
	const services = $("#book-service");
	if (!services) return;
	const { draft } = state;
	const list = chosen();
	// One service is changed in the bar; more of them are added in the list below or on the booking page.
	services.innerHTML = (list.length > 1 ? `<option value="many">${plural(list.length)}</option>` : NO_SERVICE) + state.profile.services.map((service) => `<option value="${esc(service.id)}">${esc(service.name)}</option>`).join("");
	services.value = list.length > 1 ? "many" : (list[0]?.id ?? "");
	const days = $("#book-day");
	days.innerHTML = openDays().map((day) => `<option value="${day.day}">${esc(day.near ? `${day.near}, ${day.date} ${day.month}` : day.label)}</option>`).join("") || '<option value>Nicio zi liberă</option>';
	days.value = draft.day ?? "";
	const hours = $("#book-hour");
	const slots = (list.length && !card.loading && !card.error && card.slots) || [];
	const wait = !list.length || card.error ? "Alege ora" : card.loading ? "Caut orele…" : slots.length ? "Alege ora" : "Nicio oră liberă";
	hours.innerHTML = `<option value>${wait}</option>${slots.map((slot) => `<option value="${slot.start}">${time(slot.start)}</option>`).join("")}`;
	hours.value = slots.some((slot) => slot.start === draft.start) ? draft.start : "";
	const check = state.profile.services.find((service) => kindOf(service)?.id === "diagnoza");
	$("#book-sum").innerHTML = !list.length ? (check ? `Nu știi ce are mașina? <button type="button" data-pick="${esc(check.id)}">Alege diagnoza</button>` : "")
		: card.error ? `<span role="alert">${esc(card.error)}</span> <button type="button" id="book-again">Încearcă din nou</button>`
		: !card.loading && !slots.length ? "Nicio oră liberă în această zi. Încearcă altă zi."
		: `${list.length > 1 ? `${esc(names(list))}: ` : ""}${span(totalMinutes())}${priceFrom() ? `, de la ${lei(priceFrom())}` : ""}. <a href="#/programare">Adaugă alt serviciu</a>${state.preview && !EMBED ? " · Previzualizare: orele din program, fără programările din atelier." : ""}`;
	paintPicks();
}

/** What is still missing is opened, so the orange button always leads somewhere. */
function askFor(select, message) {
	toast(message);
	select.focus();
	try { select.showPicker(); } catch { /* not in this browser: the field is focused */ }
}

$("#home").addEventListener("change", ({ target }) => {
	const { draft } = state;
	if (target.id === "book-service") {
		if (target.value === "many") return;
		draft.serviceIds = target.value ? [target.value] : [];
		card.keep = draft.start;
		dropTime();
		loadCard();
	} else if (target.id === "book-day") {
		draft.day = target.value || null;
		Object.assign(card, { byHand: true, keep: null, slots: null });
		dropTime();
		loadCard();
	} else if (target.id === "book-hour") {
		const slot = card.slots?.find(({ start }) => start === target.value);
		dropTime();
		if (slot) Object.assign(draft, { start: slot.start, end: slot.end });
		saveDraft();
		paintCard();
	}
});
$("#home").addEventListener("click", (event) => {
	const button = event.target.closest("button");
	if (!button || !state.profile) return;
	if (button.id === "book-again") loadCard();
	else if (button.id === "book-go") {
		if (!chosen().length) askFor($("#book-service"), "Alege întâi un serviciu.");
		else if (card.loading) toast("Caut orele libere…");
		else if (!state.draft.start) card.slots?.length ? askFor($("#book-hour"), "Alege ora.") : askFor($("#book-day"), "Alege altă zi.");
		else visit(stepAfterCard());
	}
});

// ── public pages ─────────────────────────────────────────────────────────────

function renderService() {
	const service = serviceById(state.arg);
	const kind = kindOf(service);
	const { services } = state.profile;
	const near = [...new Set([...services.filter((other) => other.category && other.category === service.category), ...featured(services)])].filter((other) => other !== service).slice(0, 3);
	main.innerHTML = `<section class="cover"><div class="words">${back("preturi", "Toate serviciile")}<h1 tabindex="-1">${esc(service.name)}</h1>${kind ? `<p>${esc(kind.lead)}</p>` : service.category ? `<p>${esc(service.category)}</p>` : ""}</div>${shot(photo(service), "", caption(service))}</section>
		<dl class="facts">${service.priceFrom ? `<div><dt>Preț</dt><dd>de la ${lei(service.priceFrom)}</dd></div>` : ""}<div><dt>Durată</dt><dd>${span(service.minutes)}</dd></div><div id="first-free" hidden><dt>Prima oră liberă</dt><dd></dd></div><div class="row"><button class="btn hot" type="button" data-pick="${esc(service.id)}" data-label="Adaugă la programare">Adaugă la programare</button></div></dl>
		${kind ? `<div class="cols"><section><h2>Ce facem de obicei</h2>${lines(kind.steps)}</section><section><h2>Când ai nevoie</h2>${lines(kind.signs)}</section></div>` : ""}
		${service.priceFrom ? '<p class="note">Prețul este orientativ. Costul final depinde de mașină și de piesele necesare.</p>' : ""}
		${near.length ? `<h2 class="big">Alte servicii</h2>${near.map(serviceRow).join("")}` : ""}`;
	findFirstFree(service);
}

/** The first hour this service fits, from the same API as the booking; quiet when there is none in the next open days. */
async function findFirstFree(service) {
	const box = $("#first-free");
	if (state.preview || EMBED) return;
	try {
		for (const day of nextDays().filter((candidate) => candidate.open).slice(0, 5)) {
			const { slots } = await api(`/slots?day=${day.day}&services=${encodeURIComponent(service.id)}`);
			if (!box.isConnected) return;
			if (!slots.length) continue;
			box.lastElementChild.textContent = `${shortDay(slots[0].start)}, ${time(slots[0].start)}`;
			box.hidden = false;
			return;
		}
	} catch {
		// the page is complete without it
	}
}

function renderPrices() {
	const { services } = state.profile;
	const other = "Alte servicii";
	const categories = [...new Set(services.map((service) => service.category || other))].sort((a, b) => (a === other) - (b === other) || a.localeCompare(b, "ro"));
	main.innerHTML = `<div class="plain-top"><h1 tabindex="-1">${hasPrices() ? "Servicii și prețuri" : "Toate serviciile"}</h1><p class="dim" style="font-size:18px;max-width:46ch">${hasPrices() ? "Prețurile sunt orientative. Costul final depinde de mașină și de piesele necesare." : "Alege unul sau mai multe și vezi orele libere."}</p></div>
		${categories.map((category) => `<h2 class="big">${esc(category)}</h2>${services.filter((service) => (service.category || other) === category).map((service) => `<div class="pricerow"><a href="${serviceLink(service)}">${esc(service.name)}</a><span class="dim">${span(service.minutes)}</span><span>${service.priceFrom ? `de la ${lei(service.priceFrom)}` : ""}</span>${addButton(service)}</div>`).join("")}`).join("") || '<p class="none" style="margin-top:40px">Momentan nu sunt servicii disponibile pentru programări online.</p>'}`;
}

function renderAbout() {
	const { shop, hours, services } = state.profile;
	const content = contentOf(state.profile);
	const address = addressText(shop);
	const about = content.about || `${shop.name || "Atelierul nostru"} este un service auto${shop.city ? ` din ${shop.city}` : ""}. Vezi ce lucrăm, alegi ora și vii cu mașina.`;
	const kinds = [...new Set(services.map((service) => service.category).filter(Boolean))];
	main.innerHTML = `<section class="cover"><div class="words"><h1 tabindex="-1">Despre noi</h1><p class="about">${esc(about)}</p>${state.preview && !content.about && !EMBED ? '<p class="note">Doar în previzualizare: scrie textul „Despre noi” în Pagina publică și apare aici.</p>' : ""}</div>${shot("interior", "Atelier auto cu o mașină roșie la lucru")}</section>
		<div class="cols">${content.highlights.length ? `<section><h2>De ce la noi</h2>${lines(content.highlights)}</section>` : ""}${kinds.length ? `<section><h2>Ce lucrăm</h2>${lines(kinds)}</section>` : ""}
		<section><h2>Unde și când</h2><p class="where">${address ? `${esc(address)}<br>` : ""}${esc(hoursText(hours))}</p><div class="row" style="margin-top:22px"><a class="btn" href="#/contact">Contact și întrebări</a></div></section></div>
		<div class="trio">${shot("baterie", "Mecanic care măsoară bateria unei mașini")}${shot("scule", "Mecanic care caută o sculă în dulap")}${shot("amortizoare", "Mecanic care ține un amortizor cu arc")}</div>`;
}

function renderContact() {
	const { shop, hours } = state.profile;
	const address = addressText(shop);
	main.innerHTML = `<div class="plain-top"><h1 tabindex="-1">Hai pe la noi</h1><div class="row" style="margin-top:26px">${shop.phone ? callLink(shop.phone, "btn hot") : ""}${address ? `<a class="btn" href="${mapsLink(address)}" target="_blank" rel="noopener noreferrer">Deschide harta</a>` : ""}</div></div>
		<div class="cols"><section><h2>Program</h2><ul class="hours">${hoursRows(hours)}</ul></section>
		<section><h2>${esc(address || shop.name || "Atelierul")}</h2>${shot("itp", "Mașină roșie pe elevator, în atelier")}</section></div>
		<h2 class="big">Întrebări frecvente</h2><div class="faq">${questions(homeNow()).map(([question, answer]) => `<details><summary>${question}${MORE}</summary><p>${answer}</p></details>`).join("")}</div>`;
}

// ── booking: services, hour, phone, confirmation. Each step is an address, so Back works ──

function serviceItems() {
	const words = normalize(state.query);
	const list = state.profile.services.filter((service) => (!state.category || service.category === state.category) && normalize(`${service.name} ${service.category}`).includes(words));
	const { phone } = state.profile.shop;
	return list.map((service) => `<button type="button" class="item" data-pick="${esc(service.id)}" data-look="${photo(service)}" aria-pressed="false"><span class="thumb"><img src="${imagePath(photo(service))}" alt="" loading="lazy"></span><span><strong>${esc(service.name)}</strong><span class="dim">${span(service.minutes)}${service.priceFrom ? `<i>, de la ${lei(service.priceFrom)}</i>` : ""}</span></span><span class="cost">${service.priceFrom ? `de la ${lei(service.priceFrom)}` : ""}</span><span class="plus">${PLUS}</span></button>`).join("")
		|| `<div class="none"><p>${words ? `Nu am găsit niciun serviciu pentru „${esc(state.query.trim())}”.` : "Momentan nu sunt servicii disponibile."}</p>${phone ? callLink(phone) : ""}</div>`;
}

function renderPick() {
	const { services } = state.profile;
	const categories = [...new Set(services.map((service) => service.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ro"));
	if (!categories.includes(state.category)) state.category = "";
	main.innerHTML = `${stepper(0)}<h1 tabindex="-1">De ce are nevoie mașina?</h1><p class="dim">Alege până la ${MAX_SERVICES} servicii.${hasPrices() ? " Prețurile sunt orientative." : ""}</p>
		${services.length > 4 ? `<label class="find" for="search">${svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>')}<input id="search" type="search" placeholder="Caută: frâne, ulei, climă" aria-label="Caută un serviciu" value="${esc(state.query)}"></label>` : ""}
		${categories.length > 1 ? `<div class="cats" role="group" aria-label="Categorie">${["", ...categories].map((category) => `<button type="button" data-category="${esc(category)}" aria-pressed="${category === state.category}">${esc(category || "Toate")}</button>`).join("")}</div>` : ""}
		<div id="rows">${serviceItems()}</div>`;
	const refresh = () => {
		$("#rows").innerHTML = serviceItems();
		paintPicks();
	};
	$("#search")?.addEventListener("input", (event) => {
		state.query = event.target.value;
		refresh();
	});
	for (const button of $$("[data-category]")) {
		button.addEventListener("click", () => {
			state.category = button.dataset.category;
			for (const other of $$("[data-category]")) other.setAttribute("aria-pressed", String(other === button));
			refresh();
		});
	}
}

/** In the preview nothing reaches the shop: the booking says so instead of failing on the first request. */
function renderPreviewStop() {
	const { start } = state.draft;
	if (start) {
		main.innerHTML = `${stepper(2)}<h1 tabindex="-1">Intră cu telefonul</h1><div class="slip"><p class="when">${esc(longDay(start))}, ${time(start)}</p><ul>${chosen().map((service) => `<li><span>${esc(service.name)}</span><span>${span(service.minutes)}</span></li>`).join("")}</ul></div>
			<p style="max-width:52ch;margin:24px 0">Aici se oprește previzualizarea. Pe pagina publicată, clientul intră cu numărul de telefon și trimite cererea.</p><a class="btn" href="#/">Înapoi</a>`;
		return;
	}
	main.innerHTML = `${stepper(1)}<h1 tabindex="-1">Când vii?</h1><div class="none" style="margin-top:34px"><p>Aceasta este previzualizarea paginii. Clienții își aleg ora și trimit cererea pe pagina publicată.</p><a class="btn" href="#/programare">Înapoi</a></div>`;
}

function nextDays() {
	const [year, month, date] = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date()).split("-").map(Number);
	return Array.from({ length: 61 }, (_, i) => {
		const at = new Date(Date.UTC(year, month - 1, date + i, 12));
		const text = (options) => new Intl.DateTimeFormat("ro-RO", { timeZone: "UTC", ...options }).format(at);
		return { day: at.toISOString().slice(0, 10), near: ["azi", "mâine"][i], weekday: text({ weekday: "short" }).replace(".", ""), date: at.getUTCDate(), month: text({ month: "short" }).replace(".", ""), label: text({ weekday: "long", day: "numeric", month: "long" }), open: hoursOn(at.toISOString().slice(0, 10), state.profile.hours) !== null };
	});
}

let timeError = "";
function renderTime() {
	const days = nextDays();
	const { draft } = state;
	if (!draft.day || !days.some((day) => day.day === draft.day && day.open)) draft.day = days.find((day) => day.open)?.day ?? null;
	main.innerHTML = `${stepper(1)}<h1 tabindex="-1">Când vii?</h1>${timeError ? `<p class="error" role="alert">${esc(timeError)}</p>` : ""}<p class="dim">${esc(names(chosen()))}. Durează cam ${span(totalMinutes())}.</p>
		<div class="days" role="group" aria-label="Alege ziua">${days.map((day) => `<button type="button" data-day="${day.day}" aria-pressed="${day.day === draft.day}" aria-label="${esc(day.label)}" ${day.open ? "" : "disabled"}>${esc(day.weekday)}<b>${day.date}</b>${esc(day.month)}</button>`).join("")}</div>
		<div id="slots" aria-live="polite"></div>
		<div class="nextbar"><a class="btn" href="#/programare">Înapoi</a><button class="btn hot" id="next" type="button"></button></div>`;
	timeError = "";
	for (const button of $$("[data-day]")) {
		button.addEventListener("click", () => {
			draft.day = button.dataset.day;
			dropTime();
			for (const other of $$("[data-day]")) other.setAttribute("aria-pressed", String(other === button));
			loadSlots();
		});
	}
	$("#next").addEventListener("click", () => visit(state.me?.customer ? "programare/verifica" : "programare/telefon"));
	const strip = $(".days");
	const current = strip.querySelector('[aria-pressed="true"]');
	if (current) strip.scrollLeft = current.offsetLeft - strip.offsetLeft - 90;
	loadSlots();
}

function paintNext() {
	const { start } = state.draft;
	$("#next").disabled = !start;
	$("#next").textContent = start ? `Continuă, ${shortDay(start)}, ${time(start)}` : "Alege o oră";
}

let slotsRun = 0;
async function loadSlots() {
	const run = ++slotsRun;
	const box = $("#slots");
	const { draft } = state;
	paintNext();
	if (!draft.day) {
		box.innerHTML = '<div class="none" style="margin-top:30px"><p>Nu sunt zile disponibile pentru programări.</p></div>';
		return;
	}
	box.innerHTML = '<p class="wait">Caut orele libere…</p>';
	try {
		const { slots } = await api(`/slots?day=${draft.day}&services=${encodeURIComponent(draft.serviceIds.join(","))}`);
		if (run !== slotsRun || !box.isConnected) return;
		if (draft.start && !slots.some((slot) => slot.start === draft.start)) dropTime();
		paintNext();
		if (!slots.length) {
			box.innerHTML = '<div class="none" style="margin-top:30px"><p>Nicio oră liberă în această zi. Încearcă altă zi.</p></div>';
			return;
		}
		const part = (title, list) => (list.length ? `<h2>${title}</h2><div class="slots" role="group" aria-label="${title}">${list.map((slot) => `<button type="button" data-slot="${slot.start}" aria-pressed="${slot.start === draft.start}">${time(slot.start)}</button>`).join("")}</div>` : "");
		box.innerHTML = part("Dimineața", slots.filter((slot) => time(slot.start) < "12")) + part("După-amiaza", slots.filter((slot) => time(slot.start) >= "12"));
		for (const button of $$("[data-slot]")) {
			button.addEventListener("click", () => {
				const slot = slots.find((candidate) => candidate.start === button.dataset.slot);
				dropTime();
				Object.assign(draft, { start: slot.start, end: slot.end });
				saveDraft();
				for (const other of $$("[data-slot]")) other.setAttribute("aria-pressed", String(other === button));
				paintNext();
			});
		}
	} catch (error) {
		if (run !== slotsRun || !box.isConnected) return;
		if (error.code === "services_changed") return servicesChanged(error.message);
		box.innerHTML = `<div class="none" style="margin-top:30px"><p>${esc(error.message)}</p><button class="btn" id="retry" type="button">Încearcă din nou</button></div>`;
		$("#retry").addEventListener("click", loadSlots);
	}
}

async function servicesChanged(message) {
	clearDraft();
	await loadProfile().catch(() => null);
	toast(message);
	visit("programare");
}

function renderLogin(step) {
	const { shop } = state.profile;
	if (loginOffline()) {
		main.innerHTML = `${step ? stepper(2) : ""}<h1 tabindex="-1">${step && shop.phone ? "Programează prin telefon" : "Contul nu este disponibil"}</h1>
			${step ? `<div class="slip"><p class="when">${esc(longDay(state.draft.start))}, ${time(state.draft.start)}</p><ul>${chosen().map((service) => `<li><span>${esc(service.name)}</span><span>${span(service.minutes)}</span></li>`).join("")}</ul></div>
			<p style="margin:24px 0">Ora aleasă nu este rezervată. ${shop.phone ? "Sună-ne pentru a confirma programarea." : "Programările online sunt indisponibile momentan."}</p>` : '<p class="dim" style="margin-bottom:24px">Autentificarea cu telefonul nu este pornită încă.</p>'}
			<div class="row">${shop.phone ? callLink(shop.phone, "btn hot") : '<a class="btn hot" href="#/contact">Contact</a>'}${step ? '<a class="btn" href="#/programare/ora">Schimbă ora</a>' : ""}</div>`;
		return;
	}
	const demo = state.profile.demoLogin;
	main.innerHTML = `${step ? stepper(2) : ""}<h1 tabindex="-1">Intră cu telefonul</h1><p class="dim">Îți trimitem un cod prin SMS. Dacă e prima dată, îți facem automat un cont.</p>
		<p id="login-error" class="error" role="alert" hidden></p>
		<form class="f" id="phone-form" novalidate>${field("phone", "Număr de mobil", demo ? DEMO_PHONE : "", 'type="tel" inputmode="tel" autocomplete="tel" placeholder="07xx xxx xxx"')}<div class="row"><button class="btn hot">Trimite codul</button></div></form>
		<form class="f" id="code-form" novalidate hidden>${field("code", "Codul primit", "", 'inputmode="numeric" autocomplete="one-time-code" maxlength="6"')}${demo ? '<p class="dim">Cod de probă, completat automat.</p>' : ""}<div class="row"><button class="btn hot">Intră</button><button class="btn" id="change" type="button">Schimbă numărul</button></div></form>
		${shop.phone ? `<p class="dim" style="margin-top:44px">Nu primești codul? <a style="color:var(--bone);text-decoration:underline;text-underline-offset:4px" href="tel:${esc(shop.phone)}">Sună la ${esc(phoneText(shop.phone))}</a>.</p>` : ""}`;
	const showError = (message) => {
		$("#login-error").textContent = message;
		$("#login-error").hidden = !message;
	};
	const swap = (code) => {
		$("#phone-form").hidden = code;
		$("#code-form").hidden = !code;
	};
	let phone = "";
	$("#phone-form").addEventListener("submit", async (event) => {
		event.preventDefault();
		showError("");
		const form = event.currentTarget;
		const button = form.querySelector("button");
		button.disabled = true;
		phone = $("#phone").value;
		try {
			const started = await api("/auth/start", { method: "POST", data: { phone } });
			if (!form.isConnected) return;
			swap(true);
			if (started.demoCode) $("#code").value = started.demoCode;
			$("#code").focus();
		} catch (error) {
			if (form.isConnected) showError(error.message);
		} finally {
			button.disabled = false;
		}
	});
	$("#change").addEventListener("click", () => {
		swap(false);
		showError("");
		$("#phone").focus();
	});
	$("#code-form").addEventListener("submit", async (event) => {
		event.preventDefault();
		showError("");
		const form = event.currentTarget;
		const button = form.querySelector("button");
		button.disabled = true;
		try {
			state.me = await api("/auth/verify", { method: "POST", data: { phone, code: $("#code").value } });
			paintNav();
			if (form.isConnected) route();
		} catch (error) {
			if (form.isConnected) showError(error.message);
			button.disabled = false;
		}
	});
}

const carFields = () => `${field("plate", "Număr de înmatriculare", "", 'placeholder="CJ 12 ABC" maxlength="14" autocapitalize="characters" autocomplete="off"')}<div class="two">${field("make", "Marcă", "", 'placeholder="Dacia" maxlength="40"')}${field("model", "Model", "", 'placeholder="Duster" maxlength="40"')}</div>${field("year", "An (opțional)", "", 'inputmode="numeric" maxlength="4"')}`;
const readCar = () => ({ plate: $("#plate").value, make: $("#make").value, model: $("#model").value, year: $("#year").value || null });

function renderConfirm(message = "", typed = {}) {
	$("#toast").hidden = true;
	const { draft, me } = state;
	if (draft.vehicleId && !me.vehicles.some((car) => car.id === draft.vehicleId)) draft.vehicleId = null;
	if (!draft.vehicleId && me.vehicles.length === 1) draft.vehicleId = me.vehicles[0].id;
	main.innerHTML = `${stepper(3)}<h1 tabindex="-1">Verifică și trimite</h1>${message ? `<p class="error" role="alert">${esc(message)}</p>` : ""}
		<div class="slip"><p class="when">${esc(longDay(draft.start))}, ${time(draft.start)}</p><ul>${chosen().map((service) => `<li><span>${esc(service.name)}</span><span>${service.priceFrom ? lei(service.priceFrom) : span(service.minutes)}</span></li>`).join("")}<li><span>${span(totalMinutes())}</span><span>${priceFrom() ? `de la ${lei(priceFrom())}` : ""}</span></li></ul><div class="row"><a class="btn" href="#/programare/ora">Schimbă ora</a><a class="btn" href="#/programare">Schimbă serviciile</a></div></div>
		<h2>Cu ce mașină vii?</h2>${me.vehicles.length ? `<div class="cars">${me.vehicles.map((car) => `<button type="button" class="car" data-car="${esc(car.id)}" aria-pressed="${car.id === draft.vehicleId}">${plate(car.plate)}<span>${esc(carName(car))} <span class="dim">${esc(car.year)}</span></span></button>`).join("")}</div>` : ""}
		<details ${me.vehicles.length ? "" : "open"}><summary>Adaugă o mașină</summary><form class="f" id="car-form" novalidate style="margin-top:12px">${carFields()}<div class="row"><button class="btn">Salvează mașina</button></div></form></details>
		<form class="f" id="book" novalidate>${me.customer.name ? "" : field("name", "Numele tău", typed.name, 'autocomplete="name" maxlength="80"')}
			<label class="field" for="complaint">Ce s-a întâmplat? (opțional)<textarea id="complaint" maxlength="500" placeholder="De exemplu: scârțâie frânele la rece">${esc(draft.complaint)}</textarea></label>
			${me.bookings?.length ? "" : `<label class="check"><input id="terms" type="checkbox" ${typed.terms ? "checked" : ""}><span>Sunt de acord ca service-ul să-mi folosească numele, telefonul și datele mașinii pentru această programare.</span></label>`}
			<div class="nextbar" style="margin-top:6px"><span class="dim">Devine programare după ce o confirmăm.</span><button class="btn hot" id="send">Trimite cererea</button></div></form>`;
	const typedNow = () => ({ name: $("#name")?.value ?? "", terms: $("#terms")?.checked ?? false });
	$("#complaint").addEventListener("input", (event) => {
		draft.complaint = event.target.value;
		saveDraft();
	});
	for (const button of $$("[data-car]")) {
		button.addEventListener("click", () => {
			draft.vehicleId = button.dataset.car;
			saveDraft();
			for (const other of $$("[data-car]")) other.setAttribute("aria-pressed", String(other === button));
		});
	}
	$("#car-form").addEventListener("submit", async (event) => {
		event.preventDefault();
		const form = event.currentTarget;
		try {
			await saveCar();
			if (form.isConnected) renderConfirm("", typedNow());
		} catch (error) {
			toast(error.message);
		}
	});
	$("#book").addEventListener("submit", (event) => {
		event.preventDefault();
		submitBooking(typedNow());
	});
}

async function saveCar() {
	const car = await api("/me/vehicles", { method: "POST", data: readCar() });
	state.me = await api("/me");
	state.draft.vehicleId = car.id;
	saveDraft();
}

async function submitBooking(typed) {
	const { draft } = state;
	const send = $("#send");
	// A plate typed but not saved is what people mean by "my car".
	if (!draft.vehicleId && $("#plate").value.trim()) {
		send.disabled = true;
		try {
			await saveCar();
		} catch (error) {
			send.disabled = false;
			return toast(error.message);
		}
		send.disabled = false;
	}
	if (!draft.vehicleId) {
		$("details").open = true;
		$("#plate").focus();
		return toast("Alege sau adaugă mașina.");
	}
	if ($("#name") && typed.name.trim().length < 2) {
		$("#name").focus();
		return toast("Scrie-ți numele.");
	}
	if ($("#terms") && !typed.terms) return toast("Bifează acordul ca să trimiți cererea.");
	const terms = $("#terms") ? typed.terms : true;
	draft.key ??= crypto.randomUUID();
	saveDraft();
	send.disabled = true;
	send.textContent = "Se trimite…";
	try {
		const booking = await api("/bookings", { method: "POST", data: { serviceIds: draft.serviceIds, vehicleId: draft.vehicleId, start: draft.start, complaint: draft.complaint, key: draft.key, name: $("#name") ? typed.name : undefined, terms } });
		clearDraft();
		state.sent = booking;
		state.me = await api("/me").catch(() => state.me);
		// Back from "sent" must not return to an empty confirmation.
		location.replace("#/programare/trimisa");
	} catch (error) {
		if (error.status === 401) {
			state.me = { customer: null };
			paintNav();
			return visit("programare/telefon");
		}
		if (error.code === "slot_gone") {
			dropTime();
			timeError = error.message;
			return visit("programare/ora");
		}
		if (error.code === "services_changed") return servicesChanged(error.message);
		if (error.status !== 0) {
			draft.key = null;
			saveDraft();
		}
		if (send.isConnected) {
			renderConfirm(error.message, typed);
			scrollTo(0, 0);
		}
	}
}

function renderSent() {
	$("#toast").hidden = true;
	const { sent } = state;
	main.innerHTML = `<section class="cover done-shot"><div class="words"><p class="dim" style="margin-bottom:8px">${esc(sent.ref)}</p><h1 tabindex="-1">Cererea a fost trimisă</h1><p>${esc(capital(longDay(sent.start)))}, ${time(sent.start)}. Devine programare după ce o confirmăm, iar starea ei o vezi în cont.</p><div class="row"><a class="btn hot" href="#/cont">Vezi programările</a><a class="btn" href="#/">Acasă</a></div></div>${shot("chei", "Cheia mașinii, în mână")}</section>`;
}

// ── account ──────────────────────────────────────────────────────────────────

const TRACK = ["requested", "confirmed", "in_shop", "done"];

function bookingCard(booking) {
	const at = TRACK.indexOf(booking.status);
	const look = photo(booking.services[0] ?? { name: "" });
	return `<article class="visit"><img src="${imagePath(look)}" alt=""><div><div><h3>${esc(longDay(booking.start))}, ${time(booking.start)}</h3><p>${esc(names(booking.services))}</p></div>
		<div class="row">${booking.vehicle.plate ? plate(booking.vehicle.plate) : ""}<span class="dim">${esc(carName(booking.vehicle))}</span></div>
		<ol class="track" aria-label="${esc(STATUS[booking.status] ?? booking.status)}">${["Trimisă", "Confirmată", "În service", "Finalizată"].map((text, i) => `<li class="${i < at ? "was" : i === at ? "is" : ""}"${i === at ? ' aria-current="step"' : ""}>${text}</li>`).join("")}</ol>
		<div class="row">${booking.canCancel ? `<button class="btn" data-cancel="${esc(booking.id)}" type="button">Anulează</button>` : ""}<span class="dim">${esc(booking.ref)}</span></div></div></article>`;
}
const pastBooking = (booking) => `<div class="past"><span class="dim">${esc(fmt(booking.start, { day: "numeric", month: "short", year: "numeric" }))}</span><div><strong>${esc(names(booking.services))}</strong><br><span class="dim">${esc([booking.vehicle.plate, booking.ref].filter(Boolean).join(", "))}</span></div><span class="pill">${esc(STATUS[booking.status] ?? booking.status)}</span></div>`;
const pastVisit = (item) => `<div class="past"><span class="dim">${esc(fmt(`${item.day}T12:00:00Z`, { day: "numeric", month: "short", year: "numeric" }))}</span><div><strong>${esc(item.title || "Vizită în service")}</strong><br><span class="dim">${esc([item.plate, item.car, item.invoice && `factura ${item.invoice}`, VISIT_STATUS[item.status] ?? item.status].filter(Boolean).join(", "))}</span></div><span>${item.total != null ? lei(item.total) : ""}</span></div>`;

const ACCOUNT = {
	bookings: ["Programări", ({ bookings }) => {
		const upcoming = bookings.filter((booking) => ["requested", "confirmed", "in_shop"].includes(booking.status)).sort((a, b) => a.start.localeCompare(b.start));
		const past = bookings.filter((booking) => !upcoming.includes(booking));
		return (upcoming.map(bookingCard).join("") || '<div class="none"><p>Nu ai programări active.</p><a class="btn hot" href="#/programare">Programează</a></div>') + (past.length ? `<h2>Anterioare</h2>${past.map(pastBooking).join("")}` : "");
	}],
	cars: ["Mașini", ({ vehicles }) => `${vehicles.map((car) => `<div class="carline"><div class="row">${plate(car.plate)}<span>${esc(carName(car))} <span class="dim">${esc(car.year)}</span></span></div><button class="btn bad" data-remove="${esc(car.id)}" type="button">Șterge</button></div>`).join("") || '<p class="dim">Nu ai adăugat nicio mașină.</p>'}<h2>Adaugă o mașină</h2><form class="f" id="car-form" novalidate style="margin-top:0">${carFields()}<div class="row"><button class="btn hot">Salvează mașina</button></div></form>`],
	history: ["Istoric", ({ visits }) => visits.map(pastVisit).join("") || '<div class="none"><p>Vizitele și facturile apar aici după ce service-ul alege să le împartă cu tine.</p></div>'],
	profile: ["Profil", ({ customer }) => `<form class="f" id="profile-form" novalidate style="margin-top:0">${field("profile-phone", "Telefon", phoneText(customer.phone), "disabled")}${field("profile-name", "Nume", customer.name, 'autocomplete="name" maxlength="80"')}${field("profile-email", "E-mail (opțional)", customer.email, 'type="email" autocomplete="email" maxlength="120"')}<div class="row"><button class="btn hot">Salvează</button></div></form><h2>Contul</h2><div id="account-end"><div class="row"><button class="btn" id="logout" type="button">Ieși din cont</button><button class="btn bad" id="delete" type="button">Șterge contul</button></div></div>`],
};

function renderAccount() {
	if (!state.me?.customer) return renderLogin(false);
	const { me, tab } = state;
	main.innerHTML = `<h1 tabindex="-1">${esc(me.customer.name || "Contul meu")}</h1><p class="dim">${esc(phoneText(me.customer.phone))}</p><div class="tabs" role="tablist" aria-label="Contul meu">${Object.entries(ACCOUNT).map(([id, [label]]) => `<button type="button" role="tab" data-tab="${id}" aria-selected="${tab === id}">${label}</button>`).join("")}</div><div role="tabpanel">${ACCOUNT[tab][1](me)}</div>`;
	for (const button of $$("[data-tab]")) {
		button.addEventListener("click", () => {
			state.tab = button.dataset.tab;
			renderAccount();
			$(`[data-tab="${state.tab}"]`).focus({ preventScroll: true });
		});
	}
	const signedOut = () => {
		state.me = { customer: null };
		state.tab = "bookings";
		paintNav();
	};
	const act = async (run, success) => {
		try {
			await run();
			state.me = await api("/me");
			paintNav();
			if (success) toast(success);
			if (state.view === "cont") route();
		} catch (error) {
			if (error.status === 401) {
				signedOut();
				return route();
			}
			toast(error.message);
		}
	};
	for (const button of $$("[data-cancel]")) {
		button.addEventListener("click", () => {
			const row = button.parentElement;
			row.innerHTML = '<span>Anulezi programarea?</span><button class="btn bad" id="yes" type="button">Da, anulează</button><button class="btn" id="no" type="button">Nu</button>';
			row.querySelector("#no").addEventListener("click", renderAccount);
			row.querySelector("#yes").addEventListener("click", () => act(() => api(`/bookings/${button.dataset.cancel}/cancel`, { method: "POST", data: {} }), "Programarea a fost anulată."));
			row.querySelector("#no").focus();
		});
	}
	for (const button of $$("[data-remove]")) button.addEventListener("click", () => act(() => api(`/me/vehicles/${button.dataset.remove}`, { method: "DELETE" }), "Mașina a fost ștearsă."));
	$("#car-form")?.addEventListener("submit", (event) => {
		event.preventDefault();
		act(() => api("/me/vehicles", { method: "POST", data: readCar() }), "Mașina a fost salvată.");
	});
	$("#profile-form")?.addEventListener("submit", (event) => {
		event.preventDefault();
		act(() => api("/me", { method: "PATCH", data: { name: $("#profile-name").value, email: $("#profile-email").value } }), "Profilul a fost salvat.");
	});
	$("#logout")?.addEventListener("click", async () => {
		await api("/auth/logout", { method: "POST", data: {} }).catch(() => null);
		signedOut();
		visit("");
	});
	$("#delete")?.addEventListener("click", () => {
		$("#account-end").innerHTML = '<p style="max-width:52ch;margin-bottom:16px">Îți ștergem mașinile, istoricul și datele de contact, iar programările active se anulează. Nu se poate reveni.</p><div class="row"><button class="btn bad" id="delete-yes" type="button">Șterge definitiv</button><button class="btn" id="delete-no" type="button">Renunță</button></div>';
		$("#delete-no").addEventListener("click", renderAccount);
		$("#delete-no").focus();
		$("#delete-yes").addEventListener("click", async () => {
			try {
				await api("/me", { method: "DELETE" });
				signedOut();
				clearDraft();
				toast("Contul a fost șters.");
				visit("");
			} catch (error) {
				toast(error.message);
			}
		});
	});
}

function paintNav() {
	const hidden = state.preview || loginOffline();
	for (const link of $$("[data-account]")) link.hidden = hidden;
	syncLive();
}

// ── live updates: the socket only says "look again"; the account is re-read from the API ──

const live = { socket: null, ping: null, retry: null, retryMs: 1000, refreshing: false, again: false };

function changeNotice(before, after) {
	if (before.status !== after.status) {
		if (after.status === "confirmed") return `Programarea ${after.ref} a fost confirmată.`;
		if (after.status === "declined") return `Programarea ${after.ref} a fost refuzată.`;
		if (after.status === "in_shop") return "Mașina ta a ajuns în service.";
		if (after.status === "done") return "Vizita ta în service s-a încheiat.";
	}
	if (before.start !== after.start) return `Programarea ${after.ref} s-a mutat pe ${longDay(after.start)}, ${time(after.start)}.`;
	return null;
}

/** Repaints only where nothing is being typed or confirmed. */
function repaintLive() {
	if (state.view === "home") updateNextBooking();
	else if (state.view === "cont" && state.tab === "bookings" && !$("#yes")) {
		const top = scrollY;
		renderAccount();
		scrollTo({ top, behavior: "instant" });
	}
}

async function refreshLive() {
	if (!state.me?.customer) return;
	if (live.refreshing) {
		live.again = true;
		return;
	}
	live.refreshing = true;
	try {
		const before = new Map((state.me.bookings ?? []).map((booking) => [booking.id, booking]));
		const me = await api("/me");
		if (!state.me?.customer) return;
		state.me = me;
		paintNav();
		if (!me.customer) return route();
		const notices = (me.bookings ?? []).flatMap((booking) => (before.has(booking.id) ? (changeNotice(before.get(booking.id), booking) ?? []) : []));
		repaintLive();
		if (notices.length) toast(notices.join(" "));
	} catch {
		// the next notice or reconnect tries again
	} finally {
		live.refreshing = false;
		if (live.again) {
			live.again = false;
			refreshLive();
		}
	}
}

function connectLive() {
	if (EMBED || live.socket || live.retry || !state.me?.customer) return;
	const socket = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/live`);
	let heardAt = Date.now();
	live.socket = socket;
	socket.onopen = () => {
		live.retryMs = 1000;
		refreshLive();
		live.ping = setInterval(() => {
			if (Date.now() - heardAt > 60_000) socket.close();
			else if (socket.readyState === WebSocket.OPEN) socket.send("ping");
		}, 25_000);
	};
	socket.onmessage = (event) => {
		heardAt = Date.now();
		if (event.data !== "pong") refreshLive();
	};
	socket.onclose = () => {
		clearInterval(live.ping);
		if (live.socket === socket) live.socket = null;
		if (!state.me?.customer) return;
		live.retry = setTimeout(() => {
			live.retry = null;
			connectLive();
		}, live.retryMs);
		live.retryMs = Math.min(live.retryMs * 2, 30_000);
	};
}

function syncLive() {
	if (state.me?.customer) return connectLive();
	clearTimeout(live.retry);
	live.retry = null;
	live.socket?.close();
}

// Phones suspend sockets in the background, so coming back always catches up.
addEventListener("focus", refreshLive);
document.addEventListener("visibilitychange", () => {
	if (document.hidden) return;
	connectLive();
	refreshLive();
});

// ── the shop's profile, the pages around it, and the router ──────────────────

const contentOf = (profile) => homeView(profile).content;

function readPreview() {
	try {
		return JSON.parse(localStorage.getItem(PREVIEW_KEY) ?? "null")?.profile ?? null;
	} catch {
		return null;
	}
}

function paintFooter() {
	const { shop, hours } = state.profile;
	const account = !state.preview && !loginOffline();
	$("#foot").innerHTML = `<div class="end">
		<div>${shop.phone ? `<h2>Nu știi ce are mașina? Sună-ne.</h2>${go(`tel:${esc(shop.phone)}`, esc(phoneText(shop.phone)))}` : `<h2>Nu știi ce are mașina? Începe cu o programare.</h2>${go("#/programare", bookLabel(loginOffline()))}`}</div>
		<nav class="links" aria-label="Subsol">
			<div><a href="#servicii">Servicii</a><a href="#/preturi">${hasPrices() ? "Prețuri" : "Toate serviciile"}</a><a href="#pasi">Cum decurge</a></div>
			<div><a href="#/despre">Despre noi</a><a href="#/contact">Contact și întrebări</a>${account ? '<a href="#/cont">Contul meu</a>' : ""}</div>
		</nav></div>`;
	$("#legal").innerHTML = `<span>${esc([shop.name, addressText(shop)].filter(Boolean).join(", "))}</span><span>${esc(hoursText(hours))}</span>
		<details class="credits"><summary>Fotografii ilustrative: autori</summary><p>Fotografii de pe Wikimedia Commons, micșorate și decupate. Nu arată atelierul nostru.</p><ul>${CREDITS.map(({ title, by, licence, page }) => `<li><a href="${esc(page)}" target="_blank" rel="noopener noreferrer">${esc(title)}</a>, ${esc(by)}, ${LICENCES[licence] ? `<a href="${LICENCES[licence]}" target="_blank" rel="noopener noreferrer">${esc(licence)}</a>` : "domeniu public"}</li>`).join("")}</ul></details>`;
}

function paintProfile() {
	const { shop, demoLogin } = state.profile;
	if (!contentOf(state.profile).showPrices) state.profile.services = state.profile.services.map((service) => ({ ...service, priceFrom: 0 }));
	$("#brand").textContent = shop.name || "Service auto";
	$("#call").hidden = !shop.phone;
	$("#call").href = `tel:${shop.phone}`;
	$("#call").lastElementChild.textContent = phoneText(shop.phone);
	$("#badge").hidden = !state.preview && !demoLogin;
	$("#badge").textContent = state.preview ? "Previzualizare" : "Demo";
	$("#badge").title = state.preview ? "Așa arată pagina publică. Programările se trimit doar de pe pagina publicată." : "Mod demonstrativ: nu se trimit SMS-uri, iar codul este completat automat.";
	for (const link of $$("[data-prices]")) link.hidden = !hasPrices();
	for (const link of $$("[data-account]")) link.hidden = state.preview || loginOffline();
	state.draft.serviceIds = state.draft.serviceIds.filter((id) => serviceById(id));
	paintFooter();
}

async function loadProfile({ view = false } = {}) {
	if (state.preview) {
		state.profile = readPreview() ?? state.profile;
		return paintProfile();
	}
	// ?view=1 only on the page's first load: that is the storefront's view count (docs/STOREFRONT.md). The shop's own
	// window on Azi (embed=1) is not a visit.
	state.profile = await api(view ? "/profile?view=1" : "/profile");
	paintProfile();
}

// This computer, or its address on the home network, as a phone opens the dev server.
const HOME_NETWORK = /^(localhost|127\.0\.0\.1|\[::1\]|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2}|[\w-]+\.local)$/i;

/** No Worker here (the dev server, the Mac) or the editor's frame: the shop's own device's copy, kept live. */
function startPreview(profile = readPreview()) {
	if (!profile) return false;
	state.preview = true;
	state.profile = profile;
	paintProfile();
	addEventListener("storage", (event) => {
		if (event.key !== PREVIEW_KEY) return;
		const next = readPreview();
		if (!next) return;
		state.profile = next;
		paintProfile();
		route({ keepScroll: true });
	});
	return true;
}

// Where each page's photo goes: beside the words (side), inside them (site), or nowhere (mine).
const PAGES = {
	serviciu: { layout: "site", render: renderService, title: () => serviceById(state.arg).name },
	preturi: { layout: "site", render: renderPrices, title: () => "Servicii și prețuri" },
	despre: { layout: "site", render: renderAbout, title: () => "Despre noi" },
	contact: { layout: "site", render: renderContact, title: () => "Contact" },
	programare: { layout: "side", render: renderPick, title: () => "Programare online" },
	"programare/ora": { layout: "side", render: renderTime, title: () => "Alege ora" },
	"programare/telefon": { layout: "side", render: () => renderLogin(true), title: () => "Intră cu telefonul" },
	"programare/verifica": { layout: "side", render: () => renderConfirm(), title: () => "Verifică și trimite" },
	"programare/trimisa": { layout: "site", render: renderSent, title: () => "Cererea a fost trimisă" },
	cont: { layout: "mine", render: renderAccount, title: () => "Contul meu" },
};
const ANCHORS = { servicii: "servicii", pasi: "pasi", programari: "pasi", rezervare: "rezervare", unde: "unde" };

function readHash() {
	const path = location.hash.replace(/^#\/?/, "");
	const [name, ...rest] = path.split("/");
	if (name === "serviciu") {
		let id = "";
		try {
			id = decodeURIComponent(rest.join("/"));
		} catch {
			// a broken link opens the list instead
		}
		return serviceById(id) ? { view: "serviciu", arg: id } : { move: "preturi" };
	}
	if (path === "cont" && (state.preview || loginOffline())) return { view: "home" };
	return Object.hasOwn(PAGES, path) ? { view: path } : { view: "home", anchor: ANCHORS[path] };
}

/** A booking step needs what came before it; otherwise the address of the step to do first. */
function missingStep(view) {
	const { draft } = state;
	if (view === "programare/trimisa") return state.sent ? null : "programare";
	if (!view.startsWith("programare/")) return null;
	if (!draft.serviceIds.length) return "programare";
	if (view === "programare/ora" || state.preview) return view === "programare/ora" ? null : "programare/ora";
	if (!draft.start) return "programare/ora";
	const signedIn = Boolean(state.me?.customer);
	if (view === "programare/telefon") return signedIn ? "programare/verifica" : null;
	return signedIn ? null : "programare/telefon";
}

function visit(path) {
	if (location.hash === `#/${path}`) route();
	else location.hash = `#/${path}`;
}

function route({ keepScroll = false, first = false } = {}) {
	if (!state.profile) return;
	const { view, arg = "", anchor, move } = readHash();
	const instead = move ?? missingStep(view);
	if (instead != null) return location.replace(`#/${instead}`);
	const before = state.view;
	const same = before === view && state.arg === arg;
	state.view = view;
	state.arg = arg;
	const home = view === "home";
	const page = PAGES[view];
	const asks = !home && !state.me?.customer && (view === "cont" || view === "programare/telefon");
	document.body.dataset.layout = home ? "home" : asks ? "side" : page.layout;
	document.body.toggleAttribute("data-login", asks);
	$("#home").hidden = !home;
	$("#page").hidden = home;
	$("#foot").hidden = !home && (page.layout !== "site" || view === "contact" || view === "programare/trimisa");
	const { shop } = state.profile;
	document.title = home ? pageTitle(homeNow()) : `${page.title()} · ${shop.name || "Service auto"}`;
	$("#tint").content = home ? "#ffffff" : "#050505";
	$("header .keep").href = onNewHome() ? "#rezervare" : "#/programare";
	if (home) {
		if (before !== "home" || keepScroll) renderHome();
	} else {
		if (state.preview && view === "programare/ora") renderPreviewStop();
		else page.render();
		show($("#side"), asks ? "chei" : chosen()[0] ? photo(chosen()[0]) : "revizie");
	}
	paintPicks();
	updateHours();
	if (keepScroll) return onScroll();
	const target = anchor && document.getElementById(anchor);
	const behavior = same && home && !calm ? "smooth" : "instant";
	if (target?.id === "rezervare") toCard(behavior);
	else if (target) target.scrollIntoView({ behavior });
	else if (!same || home) scrollTo({ top: 0, behavior });
	onScroll();
	if (!first && !home) main.querySelector("h1")?.focus({ preventScroll: true });
}

const menu = $("#menu");
$("#all").addEventListener("click", () => menu.showModal());
menu.addEventListener("click", (event) => {
	if (event.target.closest("a, .x")) menu.close();
});
// The same address again is still a request to go there: hashchange stays quiet for it.
document.addEventListener("click", (event) => {
	const link = event.target.closest('a[href^="#"]');
	if (!link) return;
	if (link.classList.contains("skip")) {
		event.preventDefault();
		return $("#app").focus();
	}
	if (link.getAttribute("href") === location.hash) {
		event.preventDefault();
		route();
	}
});

(async function start() {
	const begin = () => {
		addEventListener("hashchange", () => route());
		route({ first: true });
	};
	if (FORCE_PREVIEW) {
		if (!startPreview()) {
			$("#home").innerHTML = '<p class="loading">Deschide pagina din editor pentru a vedea previzualizarea.</p>';
			const waitForProfile = (event) => {
				if (event.key !== PREVIEW_KEY || !startPreview()) return;
				removeEventListener("storage", waitForProfile);
				begin();
			};
			addEventListener("storage", waitForProfile);
			return;
		}
		return begin();
	}
	try {
		const [, me] = await Promise.all([loadProfile({ view: !EMBED }), api("/me").catch(() => ({ customer: null }))]);
		state.me = me;
		paintProfile();
		paintNav();
		begin();
	} catch (error) {
		// Not published, or no Worker on this host: the shop's own copy when this device has one.
		if (startPreview()) return begin();
		// A fresh local development tab may not have opened the shop app yet.
		if (HOME_NETWORK.test(location.hostname) && error.status === 404) {
			const { DEMO_PROFILE } = await import("./demo.js");
			startPreview(DEMO_PROFILE);
			return begin();
		}
		// The home the Worker sent stays to be read, when it is on the screen; only its booking bar gives way to the message.
		const sent = $("#sent #rezervare");
		(sent?.offsetParent ? sent : $("#home")).innerHTML = `<div class="loading"><p>${esc(error.message)}</p><button class="btn" type="button" id="reload" style="margin-top:20px">Încearcă din nou</button></div>`;
		$("#reload").addEventListener("click", () => location.reload());
	}
})();
