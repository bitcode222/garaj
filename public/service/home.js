// The storefront's home page (docs/STOREFRONT.md) as text. The page draws it (app.js), and the Worker sends the same text
// with its first answer, so search engines and link previews read it without running anything. No DOM and no clock here:
// the days, the free hours and "Deschis acum" are filled in by the page.

import { DAY_NAMES, featured, kindOf, photo, splitHeadline } from "./catalog.js";
import { addressText, ARROW, capital, esc, firstSentence, go, hoursText, imagePath, lei, mapsLink, MAX_SERVICES, MORE, phoneText, plural, serviceLink, span, svg } from "./parts.js";

export const CONTENT = {
	headline: "Service auto. Fără bătăi de cap.",
	intro: "Alege serviciile și ora potrivită pentru tine. Îți confirmăm programarea direct în cont.",
	about: "",
	highlights: [],
	showPrices: true,
};

// The Worker sends this page to every screen, and a phone replaces it with its own (home-phone.js): it should not download
// this one's first photo. Goes away together with home-phone.js.
const NOT_ON_A_PHONE = '<source media="(max-width: 767px)" srcset="data:,">';

/** Services named under the ones with a photo; the rest are on the prices page. */
const MORE_SERVICES = 8;

const CHECK = svg('<path d="m5 12.5 4.5 4.5L19 7"/>');
const PHONE = svg('<path d="M6.6 3.8h2.6l1.5 4-1.9 1.4a12 12 0 0 0 6 6l1.4-1.9 4 1.5v2.6a2 2 0 0 1-2.2 2A16.6 16.6 0 0 1 4.6 6a2 2 0 0 1 2-2.2Z"/>');

/**
 * What every part of the page needs, from the published profile. `offline`: the free hours are there, but the booking is
 * made by phone (no SMS login on this host).
 */
export function homeView(profile, { offline = false } = {}) {
	const content = { ...CONTENT, ...(profile.content ?? {}), highlights: profile.content?.highlights ?? [] };
	const services = content.showPrices ? profile.services : profile.services.map((service) => ({ ...service, priceFrom: 0 }));
	return { shop: profile.shop, hours: profile.hours, services, content, offline, prices: services.some((service) => service.priceFrom) };
}

/** The shop's own text; the default one does not promise a confirmation the page cannot give. */
export function introText({ content, offline, shop }) {
	if (!offline || content.intro !== CONTENT.intro) return content.intro;
	return "Alege serviciile și vezi orele libere." + (shop.phone ? " Sună-ne pentru a confirma ora potrivită pentru tine." : " Programările online nu sunt disponibile momentan.");
}

export const bookLabel = (offline) => (offline ? "Vezi orele libere" : "Programează acum");

// ── how a visit goes: the owner's favourite part (25 Dec 2026), the same on both homes. Do not restyle it ──

function visitSteps({ shop, prices, offline }) {
	return [
		["Alegi serviciile", `Unul sau mai multe, până la ${MAX_SERVICES}. Vezi pe loc durata${prices ? " și prețul de pornire" : ""}.`],
		["Alegi ora", "Îți arătăm doar orele în care avem un post liber destul de mult."],
		...(offline
			? [[shop.phone ? "Ne suni" : "Confirmăm vizita", shop.phone ? "Spune-ne serviciile și ora. Alegerea de pe site nu rezervă intervalul." : "Rezervările online sunt indisponibile momentan."]]
			: [["Confirmăm", "Verificăm cererea și găsești răspunsul în contul tău."]]),
		["Aduci mașina", offline ? "Ne lași cheile la ora stabilită." : "Ne lași cheile la ora stabilită. Starea vizitei o vezi în cont."],
	];
}

export const visitSheet = (view) => `<section class="sheet" id="pasi">
			<h2><span>Cum decurge</span><span>o vizită</span></h2>
			<ol>${visitSteps(view).map(([title, text], i) => `<li><i>${i + 1}</i><div><h3>${title}</h3><p>${text}</p></div></li>`).join("")}</ol>
		</section>`;

// ── what people ask: only what the booking rules do (src/domain/online-booking.js) ──

export function questions({ shop, prices, offline }) {
	const call = shop.phone ? ` Sună-ne la ${esc(phoneText(shop.phone))}.` : "";
	const price = prices ? [["Prețul de pe site e cel final?", "Este prețul de la care pornim. Costul final depinde de mașină și de piesele necesare."]] : [];
	if (offline) return [...price, ["Cum fac o programare?", `Alegi serviciile și vezi orele libere pe site.${call || " Rezervările online sunt indisponibile momentan."} Alegerea de pe site nu rezervă ora.`]];
	return [
		...price,
		["Când e sigură programarea?", "După ce o confirmăm. Până atunci o vezi în cont ca „Așteaptă confirmarea”."],
		["Pot veni chiar azi?", "Da, dacă există o oră liberă cu cel puțin două ore înainte. Poți programa cu până la 60 de zile în avans."],
		["Câte servicii pot alege?", `Până la ${MAX_SERVICES} într-o vizită. Îți arătăm doar orele în care încap toate.`],
		["Cum anulez?", `Din cont, la Programări. O cerere neconfirmată o anulezi oricând, iar o programare confirmată cu cel puțin două ore înainte.${call ? ` Mai târziu de atât:${call.replace(" Sună", " sună")}` : ""}`],
		["Îmi trebuie parolă?", "Nu. Intri cu numărul de telefon și un cod primit prin SMS."],
		["Ce date păstrați?", "Numele, telefonul, mașinile și programările tale. Îți poți șterge contul oricând, din Profil."],
	];
}

// ── the parts ────────────────────────────────────────────────────────────────

/** Two lines, grey then black, as in "Cum decurge / o vizită". "Service auto" also says where. */
export function titleLines(headline, city) {
	const { big, small } = splitHeadline(headline);
	if (city && /^service auto$/i.test(big) && !headline.includes(city)) return { lines: [big, `în ${city}`], tagline: small };
	if (small) return { lines: [big, small], tagline: "" };
	const [, first, rest] = headline.match(/^(.+?[.!?])\s+(.+)$/) ?? [];
	return { lines: first ? [first, rest] : [headline], tagline: "" };
}

const title = (lines, tag = "h2", attributes = "") => `<${tag} class="title"${attributes}>${lines.map((line) => `<span>${line}</span>`).join(" ")}</${tag}>`;
export const pick = (service, on = false) => `<button type="button" data-pick="${esc(service.id)}" aria-pressed="${on}">${CHECK}<span>${esc(service.name)}</span></button>`;
const step = (n, text, aside = "") => `<div class="ask"><i>${n}</i><h3>${text}</h3>${aside}</div>`;
const turn = (id, label, path) => `<button type="button" id="${id}" aria-label="${label}">${svg(`<path d="${path}"/>`)}</button>`;

/** Service, day and hour in one place. The days, the hours and the button are painted by the page (paintCard in app.js). */
function bookingCard({ shop, services, offline }) {
	const phone = esc(phoneText(shop.phone));
	if (!services.length) return `<section class="book" id="rezervare"><div class="top"><h2>Programări</h2></div><p>Momentan nu sunt servicii disponibile pentru programări online.</p>${shop.phone ? go(`tel:${esc(shop.phone)}`, `Sună la ${phone}`) : ""}</section>`;
	const lead = featured(services);
	const check = services.find((service) => kindOf(service)?.id === "diagnoza");
	return `<section class="book" id="rezervare" aria-labelledby="book-title">
		<div class="top"><h2 id="book-title" tabindex="-1">${offline ? "Vezi orele libere" : "Programează-te online"}</h2>${shop.phone ? `<a class="tel" href="tel:${esc(shop.phone)}">sau sună la <b>${phone}</b></a>` : ""}</div>
		${step(1, "De ce are nevoie mașina?", check ? `<p>Nu știi ce are? <button type="button" data-pick="${esc(check.id)}" aria-pressed="false">Alege diagnoza</button></p>` : "")}
		<div class="chips" role="group" aria-label="Servicii">${lead.map((service) => pick(service)).join("")}<div id="book-more"></div>${services.length > lead.length ? `<a href="#/programare" aria-label="Toate cele ${plural(services.length)}">Toate cele ${services.length}</a>` : ""}</div>
		${step(2, "Când vii?", `<div class="turn">${turn("book-back", "Zilele dinainte", "m14.5 6-6 6 6 6")}${turn("book-on", "Zilele următoare", "m9.5 6 6 6-6 6")}</div>`)}
		<div class="week" id="book-days" role="group" aria-label="Ziua"></div>
		<div class="times" id="book-hours" role="group" aria-label="Ora"></div>
		<div class="sum"><p id="book-sum" aria-live="polite"></p><button type="button" class="go" id="book-go"><span>${offline ? "Alege serviciile" : "Programează-te"}</span><span>${ARROW}</span></button></div>
	</section>`;
}

function hero(view) {
	const { shop, hours, content } = view;
	const { lines, tagline } = titleLines(content.headline, shop.city);
	const longest = Math.max(...lines.map((line) => line.length));
	const address = addressText(shop);
	return `<section class="hello">
		<div class="words">
			${shop.city && !lines.join(" ").includes(shop.city) ? `<p class="where-line">Service auto în ${esc(shop.city)}</p>` : ""}
			${title(lines.map(esc), "h1", ` tabindex="-1" data-fit="${longest > 26 ? "s" : longest > 15 ? "m" : "l"}"`)}
			<p class="intro">${tagline ? `<b>${esc(tagline)}</b> ` : ""}${esc(introText(view))}</p>
			<a class="upcoming" id="upcoming" href="#/cont" hidden></a>
			${bookingCard(view)}
		</div>
		<figure class="view">
			<picture>${NOT_ON_A_PHONE}<img src="${imagePath("atelier")}" srcset="${imagePath("atelier-720")} 720w, ${imagePath("atelier")} 1280w" sizes="(min-width: 1100px) 38vw, 100vw" width="1280" height="1917" alt="Mecanic în salopetă lângă o mașină urcată pe elevator" fetchpriority="high"></picture>
			<figcaption><b class="status" data-until></b><span>${esc(hoursText(hours))}</span>${address ? `<a href="${mapsLink(address)}" target="_blank" rel="noopener noreferrer">${esc(address)}${ARROW}</a>` : ""}</figcaption>
		</figure>
	</section>`;
}

/** The photo cards, then the others by name. The Worker's structured data lists the same ones. */
export function shownServices(services) {
	const lead = featured(services);
	return { lead, more: services.filter((service) => !lead.includes(service)).slice(0, MORE_SERVICES) };
}

const price = (service) => (service.priceFrom ? `<b>de la ${lei(service.priceFrom)}</b>` : "");
// Picks the service and goes to the card, where its hours are (app.js).
const book = (service) => `<button type="button" class="add" data-pick="${esc(service.id)}" aria-pressed="false" aria-label="Programează: ${esc(service.name)}"><span class="off">Programează</span><span class="on">${CHECK}Ales</span></button>`;

function work({ services, prices }) {
	const { lead, more } = shownServices(services);
	if (!lead.length) return "";
	return `<section class="work" id="servicii">
		<div class="over">${title(prices ? ["Ce facem", "și cât costă"] : ["Ce facem", "pentru mașina ta"])}${prices ? "<p>Sunt prețurile de la care pornim. Costul final depinde de mașină și de piesele necesare.</p>" : ""}</div>
		<ul class="jobcards">${lead.map((service) => `<li>
			<a class="ph" href="${serviceLink(service)}" tabindex="-1" aria-hidden="true"><img src="${imagePath(photo(service))}" alt="${esc(service.name)}" width="1280" height="854" loading="lazy" decoding="async"></a>
			<h3><a href="${serviceLink(service)}">${esc(service.name)}</a></h3>
			<p>${esc(kindOf(service)?.lead ?? service.category ?? "")}</p>
			<div>${price(service)}<span>${span(service.minutes)}</span>${book(service)}</div>
		</li>`).join("")}</ul>
		${more.length ? `<ul class="joblist">${more.map((service) => `<li><a href="${serviceLink(service)}">${esc(service.name)}</a><span>${span(service.minutes)}</span>${price(service)}${book(service)}</li>`).join("")}</ul>` : ""}
		${services.length > lead.length + more.length ? `<a class="all-of" href="#/preturi">Toate cele ${plural(services.length)}${prices ? " și prețurile lor" : ""}${ARROW}</a>` : ""}
	</section>`;
}

/** Only what the shop wrote about itself; nothing is made up for it. */
function about({ content }) {
	if (!content.about && !content.highlights.length) return "";
	return `<section class="who">
		<img src="${imagePath("scule")}" alt="Mecanic care caută o sculă în dulap" width="1280" height="1917" loading="lazy" decoding="async">
		<div>${title(["Cine se ocupă", "de mașina ta"])}
			${content.about ? `<p>${esc(firstSentence(content.about))}</p>` : ""}
			${content.highlights.length ? `<ul>${content.highlights.map((line) => `<li>${CHECK}${esc(line)}</li>`).join("")}</ul>` : ""}
			<a class="all-of" href="#/despre">Despre noi${ARROW}</a></div>
	</section>`;
}

function answers(view) {
	const { shop, hours } = view;
	const address = addressText(shop);
	return `<section class="know">
		<div>${title(["Întrebări", "înainte să vii"])}
			${questions(view).map(([question, answer], i) => `<details${i ? "" : " open"}><summary><h3>${question}</h3>${MORE}</summary><p>${answer}</p></details>`).join("")}</div>
		<div class="place" id="unde"><h2>Unde ne găsești</h2>
			${address ? `<address>${esc(address)}</address>` : ""}
			<div class="ways">${address ? `<a href="${mapsLink(address)}" target="_blank" rel="noopener noreferrer">Deschide harta${ARROW}</a>` : ""}${shop.phone ? `<a href="tel:${esc(shop.phone)}">${PHONE}${esc(phoneText(shop.phone))}</a>` : ""}</div>
			<h3>Program <b class="status" data-until></b></h3>
			<ul>${[1, 2, 3, 4, 5, 6, 0].map((day) => `<li data-weekday="${day}"><span>${capital(DAY_NAMES[day])}</span><span>${hours.days.includes(day) ? `${esc(hours.open)}–${esc(hours.close)}` : "Închis"}</span></li>`).join("")}</ul></div>
	</section>`;
}

function last({ shop, offline }) {
	const book = bookLabel(offline);
	return `<section class="last"><img src="${imagePath("hero")}" alt="Mecanic care citește erorile unei mașini cu laptopul așezat pe motor" width="1920" height="1282" loading="lazy" decoding="async">
		<div>${title(["Nu știi ce are mașina?", shop.phone ? "Sună-ne." : "Începe cu o programare."])}
			<div class="ways">${shop.phone ? `${go(`tel:${esc(shop.phone)}`, esc(phoneText(shop.phone)))}<a class="quiet" href="#rezervare">${book}</a>` : go("#rezervare", book)}</div></div>
	</section>`;
}

/** The whole page, in reading order. */
export const homeHtml = (view) => `${hero(view)}
		${work(view)}
		${about(view)}
		${visitSheet(view)}
		${answers(view)}
		${last(view)}`;
