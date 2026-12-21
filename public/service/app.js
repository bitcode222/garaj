// The public storefront (docs/STOREFRONT.md): a small hash-routed page over the Worker's API.

import { DAY_NAMES, daysText, featured, normalize, photo } from "./catalog.js";

const ZONE = "Europe/Bucharest";
const DRAFT_KEY = "garaj.service.draft";
// The shop's app writes what it would publish here (src/lib/storefront-preview.js): the page shows it when the Worker
// does not answer, and always with ?preview=1 (the editor's frame).
const PREVIEW_KEY = "garaj.storefront.preview";
const FORCE_PREVIEW = new URLSearchParams(location.search).get("preview") === "1";
// embed=1: the dashboard's window. Same page, but no live socket and no minute timer, so it costs little while it is shown.
const EMBED = new URLSearchParams(location.search).get("embed") === "1";
if (EMBED) document.documentElement.classList.add("embed");
const CONTENT = {
	headline: "Service auto. Fără bătăi de cap.",
	intro: "Alege serviciile și ora potrivită pentru tine. Îți confirmăm programarea direct în cont.",
	about: "",
	highlights: [],
	showPrices: true,
};
const DEMO_PHONE = "0722 000 111";
const STATUS = { requested: "Așteaptă confirmarea", confirmed: "Confirmată", in_shop: "În service", done: "Finalizată", declined: "Refuzată", cancelled: "Anulată", no_show: "Neprezentare", expired: "Expirată" };
const VISIT_STATUS = { estimate: "Deviz", approved: "Aprobată", in_progress: "În lucru", waiting_parts: "Așteaptă piese", ready: "Gata", delivered: "Predată", cancelled: "Anulată", declined: "Refuzată" };
const app = document.getElementById("app");
const state = { preview: false, profile: null, me: null, draft: readDraft(), tab: "bookings", slots: [], days: [] };

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const lei = (bani) => `${Math.round(bani / 100).toLocaleString("ro-RO")} lei`;
const fmt = (iso, options) => new Intl.DateTimeFormat("ro-RO", { timeZone: ZONE, ...options }).format(new Date(iso));
const time = (iso) => fmt(iso, { hour: "2-digit", minute: "2-digit" });
const longDay = (iso) => fmt(iso, { weekday: "long", day: "numeric", month: "long" });
const span = (minutes) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`);
const phoneText = (phone) => (phone?.startsWith("+40") ? `0${phone.slice(3, 6)} ${phone.slice(6, 9)} ${phone.slice(9)}` : (phone ?? ""));
const carName = (car) => [car.make, car.model].filter(Boolean).join(" ") || "Mașină";

function readDraft() {
	try {
		return { serviceIds: [], start: null, end: null, day: null, vehicleId: null, complaint: "", key: null, ...JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "{}") };
	} catch {
		return { serviceIds: [], start: null, end: null, day: null, vehicleId: null, complaint: "", key: null };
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
	state.draft = { serviceIds: [], start: null, end: null, day: null, vehicleId: null, complaint: "", key: null };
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
	const el = document.getElementById("toast");
	el.textContent = message;
	el.hidden = false;
	clearTimeout(toastTimer);
	toastTimer = setTimeout(() => (el.hidden = true), 3800);
}

const serviceById = (id) => state.profile.services.find((service) => service.id === id);
const chosen = () => state.draft.serviceIds.map(serviceById).filter(Boolean);
const totalMinutes = () => Math.max(30, Math.ceil(chosen().reduce((sum, service) => sum + service.minutes, 0) / 30) * 30);
const priceFrom = () => chosen().reduce((sum, service) => sum + service.priceFrom, 0);

const paths = {
	pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
	clock: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 6v6l4 2",
	phone: "M6 3H4a2 2 0 0 0-2 2c1 9 8 16 17 17a2 2 0 0 0 2-2v-3a2 2 0 0 0-1.6-2l-3.6-.9a2 2 0 0 0-1.9.5L12 16a16 16 0 0 1-5-5l1.5-1.8A2 2 0 0 0 9 7.4l-1-3A2 2 0 0 0 6 3Z",
	calendar: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18m-12 5 2 2 4-4",
	right: "M3 12h18m-7-7 7 7-7 7",
	left: "M21 12H3m7-7-7 7 7 7",
	out: "M5 19 19 5M6 5h13v13",
	down: "M12 3v18m-7-7 7 7 7-7",
	search: "M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Zm-2 6 6 6",
};
const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
const imagePath = (name) => `/service/images/${name}.webp`;
const hoursText = (hours) => daysText(hours.days) + (hours.days.length ? `, ${hours.open}–${hours.close}` : "");

function updateHours() {
	const status = document.getElementById("open-now");
	if (!status) return;
	const { hours } = state.profile;
	const now = new Date();
	const day = DAY_NAMES.indexOf(fmt(now, { weekday: "long" }));
	const clock = time(now);
	const open = hours.days.includes(day) && clock >= hours.open && clock < hours.close;
	status.classList.toggle("open", open);
	status.textContent = open ? "Deschis acum" : "Închis acum";
}
if (!EMBED) setInterval(updateHours, 60000);

function contactStrip() {
	const { shop, hours } = state.profile;
	const address = [shop.address, shop.city].filter(Boolean).join(", ");
	const maps = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(address);
	return `<section class="contact-strip" id="contact" aria-label="Contact">
		<div class="wrap info">
			<div>${icon("clock")}<div><b>Program <small id="open-now"></small></b><span>${esc(hoursText(hours))}</span></div></div>
			${address ? `<a href="${maps}" target="_blank" rel="noopener noreferrer">${icon("pin")}<div><b>Locație ${icon("out")}</b><span>${esc(address)}</span></div></a>` : ""}
			${shop.phone ? `<a href="tel:${esc(shop.phone)}">${icon("phone")}<div><b>Telefon</b><span>${esc(phoneText(shop.phone))}</span></div></a>` : ""}
		</div>
	</section>`;
}

const gallery = [
	["atelier", "Mecanic la lucru sub capotă"],
	["elevator", "Mașină pe elevator"],
	["motor", "Detaliu al sistemului de distribuție"],
];

function setupGallery() {
	let current = 0;
	const picture = app.querySelector(".hero > img");
	app.querySelectorAll("[data-slide]").forEach((button) => button.addEventListener("click", () => {
		current = (current + Number(button.dataset.slide) + gallery.length) % gallery.length;
		const [image, alt] = gallery[current];
		picture.src = imagePath(image);
		picture.alt = alt;
		document.getElementById("current").textContent = "0" + (current + 1);
		document.getElementById("progress").style.width = (current + 1) / gallery.length * 100 + "%";
	}));
}

function serviceCard(service, linked) {
	const body = `<img loading="lazy" src="${imagePath(photo(service))}" alt="">
		<div><b>${esc(service.name)}</b><span>${icon("clock")}${span(service.minutes)}${service.priceFrom ? `<strong>de la ${lei(service.priceFrom)}</strong>` : ""}</span></div>`;
	return linked
		? `<a class="service" href="#/programare" data-pick="${esc(service.id)}">${body}${icon("out")}</a>`
		: `<button type="button" class="service" data-service="${esc(service.id)}" aria-pressed="${state.draft.serviceIds.includes(service.id)}">${body}</button>`;
}

function filters() {
	const categories = [...new Set(state.profile.services.map((service) => service.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ro"));
	return `<div class="filters">
		<label>${icon("search")}<input type="search" id="search" placeholder="Caută un serviciu" aria-label="Caută un serviciu"></label>
		${categories.length > 1 ? `<select id="category" aria-label="Categorie"><option value="">Toate categoriile</option>${categories.map((category) => `<option>${esc(category)}</option>`).join("")}</select>` : ""}
	</div><p class="muted" id="no-results" role="status" hidden>Nu am găsit servicii. Încearcă alt nume sau altă categorie.</p>`;
}

function setupFilters() {
	const search = document.getElementById("search");
	if (!search) return;
	const category = document.getElementById("category");
	const cards = app.querySelectorAll(".services .service");
	const filter = () => {
		let found = false;
		cards.forEach((card, i) => {
			const service = state.profile.services[i];
			card.hidden = Boolean(category?.value && category.value !== service.category) ||
				!normalize(service.name + " " + service.category).includes(normalize(search.value));
			if (!card.hidden) found = true;
		});
		document.getElementById("no-results").hidden = found;
	};
	search.addEventListener("input", filter);
	category?.addEventListener("change", filter);
}

function showCatalog(all) {
	const { services } = state.profile;
	const toggle = document.getElementById("all");
	toggle.setAttribute("aria-expanded", String(all));
	toggle.innerHTML = all ? "Restrânge lista −" : `Toate serviciile (${services.length}) ${icon("right")}`;
	const list = document.getElementById("catalog");
	list.innerHTML = `${all ? filters() : ""}
		<div class="services">${(all ? services : featured(services)).map((service) => serviceCard(service, true)).join("")}</div>
		${!services.length ? '<p class="muted">Momentan nu sunt servicii disponibile pentru programări online.</p>' : ""}
		${services.some((service) => service.priceFrom) ? '<p class="muted pricing">Prețurile sunt orientative. Costul final depinde de mașină și de piesele necesare.</p>' : ""}`;
	setupFilters();
	list.querySelectorAll("[data-pick]").forEach((link) => link.addEventListener("click", (event) => {
		if (state.preview || event.ctrlKey || event.metaKey || event.shiftKey) return;
		const { serviceIds } = state.draft;
		if (!serviceIds.includes(link.dataset.pick)) {
			if (serviceIds.length >= 6) {
				event.preventDefault();
				return toast("Poți alege cel mult 6 servicii. Modifică selecția din programare.");
			}
			serviceIds.push(link.dataset.pick);
		}
		state.draft.start = null;
		saveDraft();
	}));
}

function updateNextBooking() {
	const box = document.getElementById("upcoming");
	if (!box) return;
	const next = state.me?.bookings?.filter((booking) => ["requested", "confirmed"].includes(booking.status)).sort((a, b) => a.start.localeCompare(b.start))[0];
	box.hidden = !next;
	if (next) box.textContent = `${STATUS[next.status]} · ${longDay(next.start)}, ${time(next.start)} →`;
}

const loginOffline = () => !state.preview && !state.me?.customer && state.profile.loginAvailable === false;
const callLink = (phone) => `<a class="btn" href="tel:${esc(phone)}">${icon("phone")}Sună la ${esc(phoneText(phone))}</a>`;

function renderHome() {
	const { shop, services } = state.profile;
	const content = contentOf(state.profile);
	const offline = loginOffline();
	const intro = offline && content.intro === CONTENT.intro
		? "Alege serviciile și vezi orele libere." + (shop.phone ? " Sună-ne pentru a confirma ora potrivită pentru tine." : " Programările online nu sunt disponibile momentan.")
		: content.intro;
	const headline = content.headline === CONTENT.headline ? "Service auto. <em>Fără bătăi de cap.</em>" : esc(content.headline);
	app.innerHTML = `
		<section class="hero">
			<img src="${imagePath(gallery[0][0])}" alt="${gallery[0][1]}" fetchpriority="high">
			<div class="wrap hero-inner">
				<div class="copy">
					<div class="eyebrow">${shop.city ? icon("pin") + esc(shop.city) : "Programări online"}</div>
					<h1>${headline}</h1>
					<p>${esc(intro)}</p>
					${content.highlights.length ? `<ul class="highlights">${content.highlights.map((line) => `<li>${esc(line)}</li>`).join("")}</ul>` : ""}
					<div class="row"><a class="btn" href="#/programare">${icon("calendar")}${offline ? "Vezi orele libere" : "Programează acum"}</a><a class="btn outline" href="#servicii">Vezi serviciile ${icon("down")}</a></div>
					<a id="upcoming" href="#/cont" hidden></a>
				</div>
				<div class="gallery" role="group" aria-label="Fotografii">
					<span id="current" aria-live="polite">01</span><span class="track"><span id="progress"></span></span>03
					<button type="button" data-slide="-1" aria-label="Fotografia anterioară">${icon("left")}</button>
					<button type="button" data-slide="1" aria-label="Fotografia următoare">${icon("right")}</button>
				</div>
			</div>
		</section>
		${contactStrip()}
		<section class="wrap section" id="servicii">
			<div class="row between"><h2>Serviciile noastre</h2><button id="all" type="button" aria-controls="catalog" ${services.length <= 4 ? "hidden" : ""}></button></div>
			<div id="catalog"></div>
		</section>
		<section id="programari">
			<div class="wrap split">
				<img loading="lazy" src="${imagePath("elevator")}" alt="Mașină ridicată pentru verificare">
				<div><h2>Cum funcționează</h2>
					<ol>
						<li><h3>Alegi serviciile</h3><p>Poți grupa până la 6 servicii într-o vizită. Vezi durata estimată înainte să alegi ora.</p></li>
						<li><h3>Alegi ziua și ora</h3><p>Vezi intervalele libere pentru lucrările alese. Pentru o vizită azi, alege o oră cu cel puțin două ore în avans.</p></li>
						${offline ? `<li><h3>${shop.phone ? "Ne suni pentru confirmare" : "Confirmarea vizitei"}</h3><p>${shop.phone ? "Spune-ne ce servicii ai ales și ce oră preferi. Alegerea orei pe site nu rezervă intervalul." : "Rezervările online sunt indisponibile. Alegerea orei nu rezervă intervalul."}</p></li>` :
						`<li><h3>Trimiți cererea</h3><p>Intri în cont cu numărul de telefon și adaugi mașina. Programarea e valabilă după confirmarea service-ului.</p></li>`}
					</ol>
					${offline && shop.phone ? callLink(shop.phone) : `<a class="btn" href="#/programare">${offline ? "Vezi orele libere" : "Programează acum"} ${icon("right")}</a>`}
				</div>
			</div>
		</section>
		${content.about ? `<section class="wrap section"><h2>Despre noi</h2><p class="about">${esc(content.about)}</p></section>` : ""}`;
	setupGallery();
	updateHours();
	updateNextBooking();
	showCatalog(false);
	const toggle = document.getElementById("all");
	toggle.addEventListener("click", () => {
		const expand = toggle.getAttribute("aria-expanded") !== "true";
		showCatalog(expand);
		document.getElementById("servicii").scrollIntoView();
		if (expand) document.getElementById("search").focus({ preventScroll: true });
	});
}

/** In the preview nothing reaches the shop: the booking flow says so instead of failing on the first request. */
function renderPreviewBook() {
	app.innerHTML = `<div class="flow"><h1>Programare online</h1><div class="empty"><span>Aceasta este previzualizarea paginii. Clienții își aleg ora și trimit cererea pe pagina publicată.</span><a class="btn quiet small" href="#/">Înapoi</a></div></div>`;
}

const stepper = (step) => `<ol class="steps" aria-label="Pasul ${step} din 4">${[1, 2, 3, 4].map((n) => `<li class="${n <= step ? "on" : ""}"></li>`).join("")}</ol>`;

function renderBook() {
	const { draft } = state;
	if (state.preview) return renderPreviewBook();
	if (!chosen().length) return renderServices();
	if (!draft.start) return renderTime();
	if (!state.me?.customer) return renderLogin();
	return renderConfirm();
}

function renderServices() {
	app.innerHTML = `<div class="flow">${stepper(1)}<h1>De ce are nevoie mașina?</h1>
		${state.profile.services.length > 4 ? filters() : ""}
		<div class="services">${state.profile.services.map((service) => serviceCard(service, false)).join("") || '<p class="muted">Nu sunt servicii disponibile momentan.</p>'}</div>
		<div class="bar"><p id="pick-note"></p><button class="btn" id="next" type="button">Alege ora</button></div></div>`;
	setupFilters();
	const update = () => {
		const count = chosen().length;
		document.getElementById("next").disabled = !count;
		document.getElementById("pick-note").textContent = count ? `${count === 1 ? "1 serviciu" : `${count} servicii`} · ${span(totalMinutes())}${priceFrom() ? ` · de la ${lei(priceFrom())}` : ""}` : "Alege cel puțin un serviciu";
	};
	app.querySelectorAll("[data-service]").forEach((button) => button.addEventListener("click", () => {
		const id = button.dataset.service;
		const on = state.draft.serviceIds.includes(id);
		if (!on && state.draft.serviceIds.length >= 6) return toast("Poți alege cel mult 6 servicii.");
		state.draft.serviceIds = on ? state.draft.serviceIds.filter((other) => other !== id) : [...state.draft.serviceIds, id];
		state.draft.start = null;
		button.setAttribute("aria-pressed", String(!on));
		saveDraft();
		update();
	}));
	document.getElementById("next").addEventListener("click", () => {
		if (chosen().length) renderTime();
	});
	update();
}

function nextDays() {
	const open = state.profile.hours.days;
	const result = [];
	const today = fmt(new Date().toISOString(), { year: "numeric", month: "2-digit", day: "2-digit" }).split(".").reverse().join("-");
	const [year, month, date] = today.split("-").map(Number);
	for (let i = 0; i <= 60; i++) {
		const at = new Date(Date.UTC(year, month - 1, date + i, 12));
		result.push({ day: at.toISOString().slice(0, 10), weekday: new Intl.DateTimeFormat("ro-RO", { weekday: "short", timeZone: "UTC" }).format(at).replace(".", ""), date: at.getUTCDate(), month: new Intl.DateTimeFormat("ro-RO", { month: "short", timeZone: "UTC" }).format(at), open: open.includes(at.getUTCDay()) });
	}
	return result;
}

async function renderTime(message = "") {
	const days = nextDays();
	const { draft } = state;
	if (!draft.day || !days.some((day) => day.day === draft.day && day.open)) draft.day = days.find((day) => day.open)?.day ?? null;
	app.innerHTML = `<div class="flow">${stepper(2)}<h1>Când vii?</h1>${message ? `<p class="error" role="alert">${esc(message)}</p>` : ""}
		<p class="muted">${esc(chosen().map((service) => service.name).join(", "))} · aproximativ ${span(totalMinutes())}</p>
		<div class="dates"><button type="button" data-shift="-1" aria-label="Zilele anterioare">${icon("left")}</button>
		<div class="days" role="group" aria-label="Alege ziua">${days.map((day) => `<button type="button" class="day" data-day="${day.day}" aria-pressed="${day.day === draft.day}" ${day.open ? "" : "disabled"} aria-label="${esc(`${day.weekday} ${day.date} ${day.month}`)}"><small>${esc(day.weekday)}</small><b>${day.date}</b><small>${esc(day.month)}</small></button>`).join("")}</div>
		<button type="button" data-shift="1" aria-label="Zilele următoare">${icon("right")}</button></div>
		<div id="slots" aria-live="polite"></div>
		<div class="bar"><button class="btn quiet small" id="back" type="button">Înapoi</button><button class="btn" id="next" type="button" disabled>Continuă</button></div></div>`;
	document.getElementById("back").addEventListener("click", renderServices);
	document.getElementById("next").addEventListener("click", () => {
		const slot = state.slots.find((candidate) => candidate.start === state.pending);
		if (!slot) return;
		state.draft.start = slot.start;
		state.draft.end = slot.end;
		saveDraft();
		renderBook();
	});
	app.querySelectorAll("[data-day]").forEach((button) => button.addEventListener("click", () => {
		state.draft.day = button.dataset.day;
		saveDraft();
		app.querySelectorAll("[data-day]").forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
		loadSlots();
	}));
	const strip = app.querySelector(".days");
	const arrows = app.querySelectorAll("[data-shift]");
	const updateArrows = () => {
		arrows[0].disabled = strip.scrollLeft <= 1;
		arrows[1].disabled = strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 1;
	};
	arrows.forEach((arrow) => arrow.addEventListener("click", () => {
		strip.scrollBy({ left: Number(arrow.dataset.shift) * (strip.clientWidth - 70) });
	}));
	strip.addEventListener("scroll", updateArrows);
	updateArrows();
	app.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: "center", block: "nearest" });
	loadSlots();
}

let slotsRun = 0;
async function loadSlots() {
	const run = ++slotsRun;
	const box = document.getElementById("slots");
	const next = document.getElementById("next");
	state.pending = null;
	next.disabled = true;
	if (!state.draft.day) {
		box.innerHTML = '<p class="empty">Nu sunt zile disponibile pentru programări.</p>';
		return;
	}
	box.innerHTML = `<p class="muted">Caut orele libere…</p>`;
	try {
		const { slots } = await api(`/slots?day=${state.draft.day}&services=${encodeURIComponent(state.draft.serviceIds.join(","))}`);
		if (run !== slotsRun || !box.isConnected) return;
		state.slots = slots;
		if (!slots.length) {
			box.innerHTML = `<div class="empty">Nicio oră liberă în această zi. Încearcă altă zi.</div>`;
			return;
		}
		box.innerHTML = `<div class="slots" role="group" aria-label="Alege ora">${slots.map((slot) => `<button type="button" class="slot" data-slot="${slot.start}" aria-pressed="false">${time(slot.start)}</button>`).join("")}</div>`;
		box.querySelectorAll("[data-slot]").forEach((button) => button.addEventListener("click", () => {
			state.pending = button.dataset.slot;
			box.querySelectorAll("[data-slot]").forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
			next.disabled = false;
		}));
	} catch (error) {
		if (run !== slotsRun || !box.isConnected) return;
		if (error.code === "services_changed") {
			clearDraft();
			await loadProfile();
			return renderServices();
		}
		box.innerHTML = `<div class="empty"><span>${esc(error.message)}</span><button class="btn quiet small" id="retry" type="button">Încearcă din nou</button></div>`;
		document.getElementById("retry").addEventListener("click", loadSlots);
	}
}

function loginForm(afterLogin, step = null) {
	if (loginOffline()) {
		const { phone } = state.profile.shop;
		const { start } = state.draft;
		app.innerHTML = `<div class="flow">
			<h1>${step && phone ? "Programează prin telefon" : "Autentificarea nu este disponibilă"}</h1>
			${step ? `<p>${esc(chosen().map((service) => service.name).join(", "))} · ${longDay(start)}, ${time(start)}</p>
				<p class="muted">Ora aleasă nu este rezervată. ${phone ? "Sună-ne pentru a confirma programarea." : "Programările online sunt indisponibile momentan."}</p>
				<button class="btn quiet" type="button" id="back">Schimbă ora</button>` : ""}
			${phone ? callLink(phone) : '<a class="btn" href="#contact">Contact</a>'}
		</div>`;
		document.getElementById("back")?.addEventListener("click", () => {
			state.draft.start = null;
			saveDraft();
			renderTime();
		});
		return;
	}
	const demo = state.profile.demoLogin;
	app.innerHTML = `<div class="flow">${step ? stepper(step) : ""}<h1>Intră cu telefonul</h1><p class="muted">Îți trimitem un cod prin SMS. Dacă e prima dată, îți facem automat un cont.</p>
		<p id="login-error" class="error" role="alert" hidden></p>
		<form class="form" id="phone-form" novalidate><label class="field"><span>Număr de mobil</span><input id="phone" type="tel" inputmode="tel" autocomplete="tel" required placeholder="07xx xxx xxx" value="${demo ? DEMO_PHONE : ""}"></label><button class="btn">Trimite codul</button></form>
		<form class="form" id="code-form" hidden novalidate><label class="field"><span>Codul primit</span><input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label><button class="btn">Intră</button><button class="btn quiet small" id="change" type="button">Schimbă numărul</button></form></div>`;
	const showError = (message) => {
		const el = document.getElementById("login-error");
		el.textContent = message;
		el.hidden = !message;
	};
	let phone = "";
	document.getElementById("phone-form").addEventListener("submit", async (event) => {
		event.preventDefault();
		showError("");
		const button = event.currentTarget.querySelector("button");
		button.disabled = true;
		phone = document.getElementById("phone").value;
		try {
			const started = await api("/auth/start", { method: "POST", data: { phone } });
			document.getElementById("phone-form").hidden = true;
			document.getElementById("code-form").hidden = false;
			const code = document.getElementById("code");
			if (started.demoCode) code.value = started.demoCode;
			code.focus();
		} catch (error) {
			showError(error.message);
		} finally {
			button.disabled = false;
		}
	});
	document.getElementById("change").addEventListener("click", () => {
		document.getElementById("code-form").hidden = true;
		document.getElementById("phone-form").hidden = false;
		showError("");
	});
	document.getElementById("code-form").addEventListener("submit", async (event) => {
		event.preventDefault();
		showError("");
		const button = event.currentTarget.querySelector("button");
		button.disabled = true;
		try {
			state.me = await api("/auth/verify", { method: "POST", data: { phone, code: document.getElementById("code").value } });
			paintNav();
			afterLogin();
		} catch (error) {
			showError(error.message);
			button.disabled = false;
		}
	});
}

const renderLogin = () => loginForm(renderBook, 3);

function renderConfirm(message = "") {
	const { draft, me } = state;
	const needsName = !me.customer.name;
	if (draft.vehicleId && !me.vehicles.some((car) => car.id === draft.vehicleId)) draft.vehicleId = null;
	if (!draft.vehicleId && me.vehicles.length === 1) draft.vehicleId = me.vehicles[0].id;
	app.innerHTML = `<div class="flow">${stepper(4)}<h1>Verifică și trimite</h1>${message ? `<p class="error" role="alert">${esc(message)}</p>` : ""}
		<div class="summary"><div><span>Când</span><b>${esc(longDay(draft.start))}, ${time(draft.start)}</b></div><div><span>Servicii</span><b>${esc(chosen().map((service) => service.name).join(", "))}</b></div><div><span>Durată</span><b>${span(totalMinutes())}</b></div>${priceFrom() ? `<div><span>Preț de la</span><b>${lei(priceFrom())}</b></div>` : ""}</div>
		<button class="btn quiet small" id="change-time" type="button">Schimbă ora</button>
		<form class="form" id="book" novalidate>
			${needsName ? `<label class="field"><span>Numele tău</span><input id="name" autocomplete="name" required maxlength="80"></label>` : ""}
			<div class="field"><span>Mașina</span>${me.vehicles.length ? `<div class="services">${me.vehicles.map((car) => `<button type="button" class="service" data-car="${esc(car.id)}" aria-pressed="${car.id === draft.vehicleId}"><b>${esc(car.plate)}</b><span>${esc(carName(car))}${car.year ? ` · ${car.year}` : ""}</span></button>`).join("")}</div>` : ""}</div>
			<details ${me.vehicles.length ? "" : "open"}><summary class="muted">Adaugă o mașină</summary><div class="form" style="margin-top:12px">${carFields()}<button class="btn quiet small" id="add-car" type="button">Salvează mașina</button></div></details>
			<label class="field"><span>Ce s-a întâmplat? (opțional)</span><textarea id="complaint" maxlength="500" placeholder="De exemplu: scârțâie frânele la rece">${esc(draft.complaint)}</textarea></label>
			${me.bookings?.length ? "" : `<label class="check"><input id="terms" type="checkbox"><span>Sunt de acord ca service-ul să-mi folosească numele, telefonul și datele mașinii pentru această programare.</span></label>`}
			<div class="bar"><p>Cererea devine programare după confirmarea service-ului.</p><button class="btn" id="send">Trimite cererea</button></div>
		</form></div>`;
	document.getElementById("change-time").addEventListener("click", () => {
		state.draft.start = null;
		saveDraft();
		renderTime();
	});
	document.getElementById("complaint").addEventListener("input", (event) => {
		state.draft.complaint = event.target.value;
		saveDraft();
	});
	app.querySelectorAll("[data-car]").forEach((button) => button.addEventListener("click", () => {
		state.draft.vehicleId = button.dataset.car;
		saveDraft();
		app.querySelectorAll("[data-car]").forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
	}));
	document.getElementById("add-car").addEventListener("click", async () => {
		try {
			const name = document.getElementById("name")?.value;
			const agreed = document.getElementById("terms")?.checked;
			const car = await api("/me/vehicles", { method: "POST", data: readCar() });
			state.me = await api("/me");
			state.draft.vehicleId = car.id;
			saveDraft();
			renderConfirm();
			if (name && document.getElementById("name")) document.getElementById("name").value = name;
			if (agreed && document.getElementById("terms")) document.getElementById("terms").checked = true;
		} catch (error) {
			toast(error.message);
		}
	});
	document.getElementById("book").addEventListener("submit", submitBooking);
}

const carFields = () => `<label class="field"><span>Număr de înmatriculare</span><input id="plate" autocapitalize="characters" placeholder="CJ 12 ABC" maxlength="14"></label><div class="two"><label class="field"><span>Marcă</span><input id="make" placeholder="Dacia" maxlength="40"></label><label class="field"><span>Model</span><input id="model" placeholder="Duster" maxlength="40"></label></div><label class="field"><span>An (opțional)</span><input id="year" inputmode="numeric" maxlength="4"></label>`;
const readCar = () => ({ plate: document.getElementById("plate").value, make: document.getElementById("make").value, model: document.getElementById("model").value, year: document.getElementById("year").value || null });

async function submitBooking(event) {
	event.preventDefault();
	const { draft } = state;
	if (!draft.vehicleId) return toast("Alege sau adaugă mașina.");
	const name = document.getElementById("name")?.value;
	const termsBox = document.getElementById("terms");
	if (termsBox && !termsBox.checked) return toast("Bifează acordul ca să trimiți cererea.");
	draft.key ??= crypto.randomUUID();
	saveDraft();
	const send = document.getElementById("send");
	send.disabled = true;
	send.textContent = "Se trimite…";
	try {
		const booking = await api("/bookings", { method: "POST", data: { serviceIds: draft.serviceIds, vehicleId: draft.vehicleId, start: draft.start, complaint: draft.complaint, key: draft.key, name, terms: termsBox ? termsBox.checked : true } });
		clearDraft();
		state.me = await api("/me");
		renderDone(booking);
	} catch (error) {
		if (error.status === 401) {
			state.me = { customer: null };
			paintNav();
			return renderLogin();
		}
		if (error.code === "slot_gone") {
			draft.start = null;
			draft.key = null;
			saveDraft();
			return renderTime(error.message);
		}
		if (error.code === "services_changed") {
			clearDraft();
			await loadProfile();
			toast(error.message);
			return renderServices();
		}
		if (error.status !== 0) {
			draft.key = null;
			saveDraft();
		}
		renderConfirm(error.message);
	}
}

function renderDone(booking) {
	app.innerHTML = `<div class="flow done"><h1>Cererea a fost trimisă</h1><p class="ref">${esc(booking.ref)}</p><p class="muted">${esc(longDay(booking.start))}, ${time(booking.start)}. Devine programare după ce service-ul o confirmă, iar starea ei o vezi în cont.</p><div class="row" style="justify-content:center"><a class="btn" href="#/cont">Vezi programările</a><a class="btn quiet" href="#/">Acasă</a></div></div>`;
	app.focus();
}

function bookingItem(booking) {
	return `<article class="item"><div class="row between"><h3>${esc(longDay(booking.start))}, ${time(booking.start)}</h3><span class="pill ${esc(booking.status)}">${esc(STATUS[booking.status] ?? booking.status)}</span></div>
		<p>${esc(booking.services.map((service) => service.name).join(", "))}</p><p>${esc(booking.vehicle.plate ?? "")} ${esc(booking.vehicle.plate ? `· ${carName(booking.vehicle)}` : "")} · ${esc(booking.ref)}</p>
		${booking.canCancel ? `<div><button class="btn danger small" data-cancel="${esc(booking.id)}" type="button">Anulează</button></div>` : ""}</article>`;
}

function renderAccount() {
	if (!state.me?.customer) return loginForm(renderAccount);
	const { me, tab } = state;
	const upcoming = me.bookings.filter((booking) => ["requested", "confirmed", "in_shop"].includes(booking.status)).sort((a, b) => a.start.localeCompare(b.start));
	const past = me.bookings.filter((booking) => !upcoming.includes(booking));
	const tabs = [["bookings", "Programări"], ["cars", "Mașini"], ["history", "Istoric"], ["profile", "Profil"]];
	const views = {
		bookings: () => `${upcoming.length ? `<div class="list">${upcoming.map(bookingItem).join("")}</div>` : `<div class="empty"><span>Nu ai programări active.</span><a class="btn small" href="#/programare">Programează</a></div>`}${past.length ? `<h2 style="font-size:20px">Anterioare</h2><div class="list">${past.map(bookingItem).join("")}</div>` : ""}`,
		cars: () => `${me.vehicles.length ? `<div class="list">${me.vehicles.map((car) => `<article class="item"><div class="row between"><h3>${esc(car.plate)}</h3><button class="btn danger small" data-remove="${esc(car.id)}" type="button">Șterge</button></div><p>${esc(carName(car))}${car.year ? ` · ${car.year}` : ""}</p></article>`).join("")}</div>` : `<div class="empty">Nu ai adăugat nicio mașină.</div>`}<form class="form item" id="car-form" novalidate><h3>Adaugă o mașină</h3>${carFields()}<button class="btn quiet">Salvează mașina</button></form>`,
		history: () => (me.visits.length ? `<div class="list">${me.visits.map((visit) => `<article class="item"><div class="row between"><h3>${esc(visit.title || "Vizită în service")}</h3><span class="pill">${esc(VISIT_STATUS[visit.status] ?? visit.status)}</span></div><p>${esc(fmt(`${visit.day}T12:00:00Z`, { day: "numeric", month: "long", year: "numeric" }))} · ${esc(visit.plate)}${visit.car ? ` · ${esc(visit.car)}` : ""}</p>${visit.total != null || visit.invoice ? `<p>${visit.invoice ? `Factura ${esc(visit.invoice)}` : ""}${visit.invoice && visit.total != null ? " · " : ""}${visit.total != null ? lei(visit.total) : ""}</p>` : ""}</article>`).join("")}</div>` : `<div class="empty">Vizitele și facturile apar aici după ce service-ul alege să le împartă cu tine.</div>`),
		profile: () => `<form class="form item" id="profile-form" novalidate><label class="field"><span>Telefon</span><input value="${esc(phoneText(me.customer.phone))}" disabled></label><label class="field"><span>Nume</span><input id="profile-name" value="${esc(me.customer.name)}" autocomplete="name" maxlength="80"></label><label class="field"><span>E-mail (opțional)</span><input id="profile-email" type="email" value="${esc(me.customer.email)}" autocomplete="email" maxlength="120"></label><button class="btn quiet">Salvează</button></form><div class="row"><button class="btn quiet small" id="logout" type="button">Ieși din cont</button><button class="btn danger small" id="delete" type="button">Șterge contul</button></div><div id="delete-confirm"></div>`,
	};
	app.innerHTML = `<div class="account"><div><h1>${esc(me.customer.name || "Contul meu")}</h1><p class="muted">${esc(phoneText(me.customer.phone))}</p></div><div class="tabs" role="tablist">${tabs.map(([id, label]) => `<button type="button" role="tab" data-tab="${id}" aria-selected="${tab === id}">${label}</button>`).join("")}</div><div class="list" role="tabpanel">${views[tab]()}</div></div>`;
	app.querySelectorAll("[data-tab]").forEach((button) => button.addEventListener("click", () => {
		state.tab = button.dataset.tab;
		renderAccount();
	}));
	const act = async (run, success) => {
		try {
			await run();
			state.me = await api("/me");
			paintNav();
			if (success) toast(success);
			renderAccount();
		} catch (error) {
			if (error.status === 401) {
				state.me = { customer: null };
				paintNav();
				return renderAccount();
			}
			toast(error.message);
		}
	};
	app.querySelectorAll("[data-cancel]").forEach((button) => button.addEventListener("click", () => {
		const row = button.parentElement;
		row.innerHTML = `<div class="row"><span>Anulezi programarea?</span><button class="btn danger small" id="yes" type="button">Da, anulează</button><button class="btn quiet small" id="no" type="button">Nu</button></div>`;
		row.querySelector("#no").addEventListener("click", renderAccount);
		row.querySelector("#yes").addEventListener("click", () => act(() => api(`/bookings/${button.dataset.cancel}/cancel`, { method: "POST", data: {} }), "Programarea a fost anulată."));
	}));
	app.querySelectorAll("[data-remove]").forEach((button) => button.addEventListener("click", () => act(() => api(`/me/vehicles/${button.dataset.remove}`, { method: "DELETE" }), "Mașina a fost ștearsă.")));
	document.getElementById("car-form")?.addEventListener("submit", (event) => {
		event.preventDefault();
		act(() => api("/me/vehicles", { method: "POST", data: readCar() }), "Mașina a fost salvată.");
	});
	document.getElementById("profile-form")?.addEventListener("submit", (event) => {
		event.preventDefault();
		act(() => api("/me", { method: "PATCH", data: { name: document.getElementById("profile-name").value, email: document.getElementById("profile-email").value } }), "Profilul a fost salvat.");
	});
	document.getElementById("logout")?.addEventListener("click", async () => {
		await api("/auth/logout", { method: "POST", data: {} }).catch(() => null);
		state.me = { customer: null };
		state.tab = "bookings";
		paintNav();
		location.hash = "#/";
	});
	document.getElementById("delete")?.addEventListener("click", () => {
		const box = document.getElementById("delete-confirm");
		box.innerHTML = `<div class="item"><p>Îți ștergem mașinile, istoricul și datele de contact, iar programările active se anulează. Nu se poate reveni.</p><div class="row"><button class="btn danger small" id="delete-yes" type="button">Șterge definitiv</button><button class="btn quiet small" id="delete-no" type="button">Renunță</button></div></div>`;
		document.getElementById("delete-no").addEventListener("click", () => (box.innerHTML = ""));
		document.getElementById("delete-yes").addEventListener("click", async () => {
			try {
				await api("/me", { method: "DELETE" });
				state.me = { customer: null };
				state.tab = "bookings";
				clearDraft();
				paintNav();
				toast("Contul a fost șters.");
				location.hash = "#/";
			} catch (error) {
				toast(error.message);
			}
		});
	});
}

function paintNav() {
	document.getElementById("nav-account").hidden = state.preview || loginOffline();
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
	const hash = location.hash || "#/";
	const isHome = !hash.startsWith("#/programare") && !hash.startsWith("#/cont");
	if (isHome) updateNextBooking();
	else if (hash.startsWith("#/cont") && state.tab === "bookings" && !app.querySelector("#yes, #delete-yes")) {
		const top = scrollY;
		renderAccount();
		scrollTo(0, top);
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

const contentOf = (profile) => ({ ...CONTENT, ...(profile.content ?? {}), highlights: profile.content?.highlights ?? [] });

function readPreview() {
	try {
		return JSON.parse(localStorage.getItem(PREVIEW_KEY) ?? "null")?.profile ?? null;
	} catch {
		return null;
	}
}

function paintProfile() {
	const { shop, demoLogin, hours } = state.profile;
	document.getElementById("brand").textContent = shop.name || "Service auto";
	document.title = `${shop.name || "Service auto"} · Programare online`;
	document.getElementById("preview").hidden = !state.preview && !demoLogin;
	document.getElementById("preview").textContent = state.preview ? "Previzualizare" : "Demo";
	document.getElementById("demo").textContent = state.preview ? "Previzualizare: așa arată pagina publică. Programările se trimit doar de pe pagina publicată." : "Mod demonstrativ: nu se trimit SMS-uri, iar codul este completat automat.";
	document.getElementById("nav-account").hidden = state.preview || loginOffline();
	document.getElementById("foot").textContent = `${shop.name}${shop.city ? ` · ${shop.city}` : ""} · ${hoursText(hours)}`;
	if (!contentOf(state.profile).showPrices) {
		state.profile.services = state.profile.services.map((service) => ({ ...service, priceFrom: 0 }));
	}
	state.draft.serviceIds = state.draft.serviceIds.filter((id) => serviceById(id));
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

const menu = document.getElementById("menu");
function toggleMenu(open) {
	menu.setAttribute("aria-expanded", String(open));
	document.getElementById("links").classList.toggle("visible", open);
}
menu.addEventListener("click", () => {
	const open = menu.getAttribute("aria-expanded") !== "true";
	toggleMenu(open);
	if (open) document.querySelector("#links a").focus({ preventScroll: true });
});
document.querySelector(".brand").addEventListener("click", () => {
	if (location.hash === "#/") scrollTo(0, 0);
});
document.querySelector(".nav-book").addEventListener("click", () => {
	if (location.hash === "#/programare" && app.querySelector(".done")) route();
});
document.addEventListener("click", (event) => {
	if (!menu.contains(event.target)) toggleMenu(false);
});
document.addEventListener("keydown", (event) => {
	if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
		toggleMenu(false);
		menu.focus();
	}
});

function route({ keepScroll = false } = {}) {
	if (!state.profile) return;
	const hash = location.hash || "#/";
	const booking = hash.startsWith("#/programare");
	const account = hash.startsWith("#/cont") && !state.preview;
	const home = !booking && !account;
	const alreadyHome = app.classList.contains("home");
	app.classList.toggle("home", home);
	app.classList.toggle("wrap", !home);
	document.getElementById("demo").hidden = home || (!state.preview && !state.profile.demoLogin);
	if (booking) renderBook();
	else if (account) renderAccount();
	else if (!alreadyHome || keepScroll) renderHome();
	if (keepScroll) return;
	const target = home && document.getElementById(hash.slice(1));
	if (target && app.contains(target)) target.scrollIntoView();
	else scrollTo(0, 0);
}

(async function start() {
	const begin = () => {
		addEventListener("hashchange", () => route());
		route();
	};
	if (FORCE_PREVIEW) {
		if (!startPreview()) {
			app.innerHTML = '<p class="empty">Deschide pagina din editor pentru a vedea previzualizarea.</p>';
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
		paintNav();
		begin();
	} catch (error) {
		// Not published, or no Worker on this host: the shop's own copy when this device has one.
		if (startPreview()) return begin();
		// A fresh local development tab may not have opened the shop app yet.
		if (["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) && error.status === 404) {
			const { DEMO_PROFILE } = await import("./demo.js");
			startPreview(DEMO_PROFILE);
			return begin();
		}
		app.innerHTML = `<div class="empty"><span>${esc(error.message)}</span><button class="btn quiet small" type="button" id="reload">Încearcă din nou</button></div>`;
		document.getElementById("reload").addEventListener("click", () => location.reload());
	}
})();
