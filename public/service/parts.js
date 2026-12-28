// The small pieces the storefront's files share: words, money, times, links and icons. No DOM and nothing that runs on
// import, so the Worker uses them too (home.js, seo.js).

import { DAY_NAMES, daysText, photo, specialSoon, weekdayHours } from "./catalog.js";

export const ZONE = "Europe/Bucharest";
export const MAX_SERVICES = 6;

export const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const lei = (bani) => `${Math.round(bani / 100).toLocaleString("ro-RO")} lei`;
export const fmt = (iso, options) => new Intl.DateTimeFormat("ro-RO", { timeZone: ZONE, ...options }).format(new Date(iso));
export const time = (iso) => fmt(iso, { hour: "2-digit", minute: "2-digit" });
export const longDay = (iso) => fmt(iso, { weekday: "long", day: "numeric", month: "long" });
export const shortDay = (iso) => fmt(iso, { weekday: "short", day: "numeric", month: "short" });
export const span = (minutes) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`);
export const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
export const phoneText = (phone) => (phone?.startsWith("+40") ? `0${phone.slice(3, 6)} ${phone.slice(6, 9)} ${phone.slice(9)}` : (phone ?? ""));
export const plural = (n) => (n === 1 ? "1 serviciu" : n % 100 >= 20 || (n && n % 100 === 0) ? `${n} de servicii` : `${n} servicii`);

export const svg = (path, attributes = 'class="i"') => `<svg ${attributes} viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
export const ARROW = svg('<path d="M6 18 18 6M8 6h10v10"/>');
export const PLUS = svg('<path class="off" d="M12 5v14M5 12h14"/><path class="on" d="m5 12.5 4.5 4.5L19 7"/>');
export const MORE = svg('<path d="M12 5v14M5 12h14"/>');

export const imagePath = (name) => `/service/images/${name}.webp`;
/** "Luni – vineri, 08:00–18:00; sâmbătă, 08:00–14:00": the days with the same hours together. */
export function hoursText(hours) {
	const groups = new Map();
	for (const day of [1, 2, 3, 4, 5, 6, 0]) {
		const own = weekdayHours(day, hours);
		if (own) groups.set(`${own.open}–${own.close}`, [...(groups.get(`${own.open}–${own.close}`) ?? []), day]);
	}
	return capital([...groups].map(([text, days]) => `${daysText(days).toLowerCase()}, ${text}`).join("; ")) || daysText([]);
}
/** The week's hours as list rows, then the special days near (a day off, a holiday). `today`: "YYYY-MM-DD" in the shop's zone. */
export function hoursRows(hours, today = shopToday()) {
	const row = (own) => (own?.open ? `${esc(own.open)}–${esc(own.close)}` : "Închis");
	const date = (day) => fmt(`${day}T12:00:00Z`, { day: "numeric", month: "short" }).replace(".", "");
	const week = [1, 2, 3, 4, 5, 6, 0].map((day) => `<li data-weekday="${day}"><span>${capital(DAY_NAMES[day])}</span><span>${row(weekdayHours(day, hours))}</span></li>`);
	const special = specialSoon(hours, today).map((item) => `<li><span>${esc([item.from === item.to ? date(item.from) : `${date(item.from)} – ${date(item.to)}`, item.name].filter(Boolean).join(", "))}</span><span>${row(item)}</span></li>`);
	return [...week, ...special].join("");
}
/** The date in the shop's town. */
export const shopToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date());
export const addressText = ({ address, city }) => [address, city].filter(Boolean).join(", ");
export const mapsLink = (address) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(address);
export const facts = (service) => `${span(service.minutes)}${service.priceFrom ? `, de la ${lei(service.priceFrom)}` : ""}`;
export const serviceLink = (service) => `#/serviciu/${encodeURIComponent(service.id)}`;
export const go = (path, label) => `<a class="go" href="${path}"><span>${label}</span><span>${ARROW}</span></a>`;
export const callLink = (phone, className = "btn") => `<a class="${className}" href="tel:${esc(phone)}">Sună la ${esc(phoneText(phone))}</a>`;
export const addButton = (service) => `<button type="button" class="plus" data-pick="${esc(service.id)}" aria-pressed="false" aria-label="Adaugă la programare: ${esc(service.name)}">${PLUS}</button>`;
/** `lead`: one the home shows first; the others wait for their category. */
export const serviceRow = (service, { lead = true } = {}) => `<div class="svc" data-kind="${esc(service.category || "")}"${lead ? " data-lead" : " hidden"}><a href="${serviceLink(service)}"><strong>${esc(service.name)}</strong><span>${facts(service)}</span></a>${addButton(service)}</div>`;
export const shot = (name, alt, text = "") => `<figure class="shotbox"><img src="${imagePath(name)}" alt="${esc(alt)}" loading="lazy">${text ? `<figcaption>${esc(text)}</figcaption>` : ""}</figure>`;

/** The first sentence of a longer text, or its beginning when that sentence is too long. */
export function firstSentence(text) {
	const [line] = text.match(/^.{20,180}?[.!?](?=\s|$)/s) ?? [text.length > 180 ? text.slice(0, 180).replace(/\s+\S*$/, "") + "…" : text];
	return line;
}
