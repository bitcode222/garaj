// The small pieces the storefront's files share: words, money, times, links and icons. No DOM and nothing that runs on
// import, so the Worker uses them too (home.js, seo.js).

import { daysText, photo } from "./catalog.js";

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
export const hoursText = (hours) => daysText(hours.days) + (hours.days.length ? `, ${hours.open}–${hours.close}` : "");
export const addressText = ({ address, city }) => [address, city].filter(Boolean).join(", ");
export const mapsLink = (address) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(address);
export const facts = (service) => `${span(service.minutes)}${service.priceFrom ? `, de la ${lei(service.priceFrom)}` : ""}`;
export const serviceLink = (service) => `#/serviciu/${encodeURIComponent(service.id)}`;
export const go = (path, label) => `<a class="go" href="${path}"><span>${label}</span><span>${ARROW}</span></a>`;
export const callLink = (phone, className = "btn") => `<a class="${className}" href="tel:${esc(phone)}">Sună la ${esc(phoneText(phone))}</a>`;
export const addButton = (service) => `<button type="button" class="plus" data-pick="${esc(service.id)}" aria-pressed="false" aria-label="Adaugă la programare: ${esc(service.name)}">${PLUS}</button>`;
export const serviceRow = (service) => `<div class="svc" data-look="${photo(service)}"><a href="${serviceLink(service)}"><strong>${esc(service.name)}</strong><span>${facts(service)}</span></a>${addButton(service)}</div>`;
export const shot = (name, alt, text = "") => `<figure class="shotbox"><img src="${imagePath(name)}" alt="${esc(alt)}" loading="lazy">${text ? `<figcaption>${esc(text)}</figcaption>` : ""}</figure>`;

/** The first sentence of a longer text, or its beginning when that sentence is too long. */
export function firstSentence(text) {
	const [line] = text.match(/^.{20,180}?[.!?](?=\s|$)/s) ?? [text.length > 180 ? text.slice(0, 180).replace(/\s+\S*$/, "") + "…" : text];
	return line;
}
