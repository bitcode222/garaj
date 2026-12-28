// The storefront's home page (docs/STOREFRONT.md) as text. The page draws it (app.js), and the Worker sends the same text
// with its first answer, so search engines and link previews read it without running anything. No DOM and no clock here:
// the next free hour and "Deschis acum" are filled in by the page.

import { featured, kindOf, photo, splitHeadline } from "./catalog.js";
import { addressText, ARROW, capital, esc, facts, firstSentence, hoursText, imagePath, mapsLink, MAX_SERVICES, phoneText, plural, serviceLink, serviceRow, shot, svg } from "./parts.js";
import { REVIEWS } from "./reviews.js";

export const CONTENT = {
	headline: "Service auto. Fără bătăi de cap.",
	intro: "Alege serviciile și ora potrivită pentru tine. Îți confirmăm programarea direct în cont.",
	about: "",
	highlights: [],
	showPrices: true,
};

/**
 * What every part of the page needs, from the published profile. `offline`: the free hours are there, but the booking is
 * made by phone (no SMS login on this host). `preview`: not the published page, so the sample reviews may stand in.
 */
export function homeView(profile, { offline = false, preview = false } = {}) {
	const content = { ...CONTENT, ...(profile.content ?? {}), highlights: profile.content?.highlights ?? [] };
	const services = content.showPrices ? profile.services : profile.services.map((service) => ({ ...service, priceFrom: 0 }));
	return { shop: profile.shop, hours: profile.hours, services, content, offline, prices: services.some((service) => service.priceFrom), reviews: preview || !REVIEWS.sample ? REVIEWS : null };
}

/** The first services by name, as in a sentence, as many as fit in two lines. */
function workNames(services) {
	const names = featured(services).map(({ name }, i) => (i && /^.\p{Ll}/u.test(name) ? name[0].toLowerCase() + name.slice(1) : name));
	let text = names[0] ?? "";
	for (const name of names.slice(1, 3)) if (text.length + name.length < 72) text += `, ${name}`;
	return text;
}

/** The shop's own text. With none: its work by name and what the page can do, never a confirmation it cannot give. */
export function introText({ content, offline, shop, services, prices }) {
	if (content.intro !== CONTENT.intro) return content.intro;
	const work = workNames(services);
	const see = `${work ? `${work}. ` : ""}Îți spunem din start ${prices ? "de la ce preț pornim" : "cât durează"}`;
	if (!offline) return `${see}, iar tu alegi ora care îți convine.`;
	return `${see} și ce ore avem libere${shop.phone ? ", apoi ne suni" : ". Programările online nu sunt disponibile momentan"}.`;
}

export const bookLabel = (offline) => (offline ? "Vezi orele libere" : "Programează acum");

// ── how a visit goes: the owner's favourite part (25 Dec 2026). Do not restyle it ──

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

/** The first title in one or two lines, and what stands under it. "Service auto" also says where. */
export function titleLines(headline, city) {
	const { big, small } = splitHeadline(headline);
	if (city && /^service auto$/i.test(big) && !headline.includes(city)) return { lines: [big, `în ${city}`], tagline: small };
	if (small) return { lines: [big, small], tagline: "" };
	const [, first, rest] = headline.match(/^(.+?[.!?])\s+(.+)$/) ?? [];
	return { lines: first ? [first, rest] : [headline], tagline: "" };
}

const CHEVRON = svg('<path d="m9.5 6 6 6-6 6"/>');
const PHONE = svg('<path d="M6.6 3.8h2.6l1.5 4-1.9 1.4a12 12 0 0 0 6 6l1.4-1.9 4 1.5v2.6a2 2 0 0 1-2.2 2A16.6 16.6 0 0 1 4.6 6a2 2 0 0 1 2-2.2Z"/>');
const WAY = svg('<path d="M20.5 3.5 3.8 10.4l7 2.8 2.8 7Z"/>');
const WORKSHOP = "Mașină cu capota ridicată pe elevator, lângă peretele cu logo-ul NC Motors";

// Names on the map, in px from the pin. The map is a picture of the town around it (docs/STOREFRONT.md, "The map").
const PIN = [1720, 800];
const PLACES = [["Piața Mare", -321, 215, "sq"], ["Piața Mică", -372, 95, "sq"], ["Gara Sibiu", 318, -78, "sq"], ["Orașul de Jos", -235, -28, "area"], ["Cibin", -735, -205, "river"], ["Cibin", 150, -585, "river"], ["Orașul de Sus", -470, 330, "area"]];
const PLAN = `<div class="plan" aria-hidden="true"><img src="/service/images/harta-sibiu.svg" alt="" width="2700" height="1230">${PLACES.map(([name, x, y, kind]) => `<span class="${kind}" style="left:${PIN[0] + x}px;top:${PIN[1] + y}px">${name}</span>`).join("")}</div>`;
const OSM = '<a class="osm" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a>';
const MARK = '<span><img alt="" src="/service/brand/mark-border.svg"></span>';

const decimal = (number) => number.toLocaleString("ro-RO");
const five = (rating) => `<span class="five" style="--rate:${rating}" role="img" aria-label="${decimal(rating)} din 5 stele"></span>`;
const sampleMark = (reviews) => (reviews.sample ? "<em>exemplu</em>" : "");
const reviewCount = (n) => (n === 1 ? "1 recenzie" : n % 100 >= 20 || (n && n % 100 === 0) ? `${decimal(n)} de recenzii` : `${decimal(n)} recenzii`);

/**
 * The first screen (owner, 27 Dec 2026). Large: the workshop's photo, with the shop's card on it and a small map in the card.
 * Small (28 Dec 2026): the shop on the map of its town first, then the title in one line and the booking. One text for both; home.css shows the right parts.
 */
function town(view) {
	const { shop, hours, content, offline, reviews } = view;
	const { lines, tagline } = titleLines(content.headline, shop.city);
	// A title of the shop's own can be a whole sentence: it gets a smaller size and more than one line.
	const long = lines.some((line) => line.length > 14);
	const small = content.headline === CONTENT.headline ? "" : tagline || (shop.city && !content.headline.includes(shop.city) && lines[1] !== `în ${shop.city}` ? `Service auto în ${shop.city}` : "");
	const intro = introText(view);
	const address = addressText(shop);
	return `<section class="town">
			<h1${long ? ' class="long"' : ""} tabindex="-1">${lines.map((line) => `<span>${esc(line)}</span>`).join(" ")}</h1>
			<div class="chart">
				<picture><source media="(max-width: 820px)" srcset="${imagePath("atelier-nc-mic")}"><img class="wide" src="${imagePath("atelier-nc")}" alt="${WORKSHOP}" fetchpriority="high"></picture>
				${PLAN}
				<button class="pin" type="button" aria-expanded="true" aria-controls="tip" aria-label="${esc(shop.name || "Service auto")} pe hartă"><i></i>${MARK}</button>
				<div class="tip" id="tip">
					<img class="face" src="${imagePath("atelier-nc-mic")}" alt="${WORKSHOP}" loading="lazy">
					<div class="mini">${PLAN}<div class="pin" aria-hidden="true"><i></i>${MARK}</div>${OSM}</div>
					<div class="who"><h2>${esc(shop.name || "Service auto")}</h2>${shop.address ? `<p>${esc(shop.address)}</p>` : ""}<p><b class="status"></b></p></div>
					${reviews ? `<div class="stars">${five(reviews.rating)}<b>${decimal(reviews.rating)}</b><span>${reviewCount(reviews.count)}</span>${sampleMark(reviews)}</div>` : ""}
					<p class="soon" id="soon"><span>Următoarea oră liberă</span><b>…</b></p>
					<div class="acts"><a class="hot" href="#/programare">${offline ? "Vezi orele" : "Programează"}</a>${address ? `<a class="way" href="https://www.google.com/maps/dir/?api=1&amp;destination=${encodeURIComponent(address)}" target="_blank" rel="noopener noreferrer">${WAY}Direcții</a>` : ""}</div>
				</div>
				${OSM}
			</div>
			<div class="foot">
				<div>
					<div>${small ? `<h2>${esc(small)}</h2>` : ""}<p class="dim${intro.length > 130 ? " wide" : ""}">${esc(intro)}</p><a class="next" id="upcoming" href="#/cont" hidden></a></div>
					<div class="acts"><a class="hot" href="#/programare">${bookLabel(offline)}${CHEVRON}</a>${shop.phone ? `<a class="ring" href="tel:${esc(shop.phone)}" aria-label="Sună la ${esc(phoneText(shop.phone))}">${PHONE}<span>Sună</span><span class="nr">${esc(phoneText(shop.phone))}</span></a>` : ""}</div>
				</div>
				<div class="now"><span class="dim">${esc(hoursText(hours))}</span>${address ? `<br><a href="${mapsLink(address)}" target="_blank" rel="noopener noreferrer">Cum ajungi la noi</a>` : ""}</div>
			</div>
		</section>`;
}

/**
 * The services by name. Large (owner, 29 Dec 2026): the categories over the list, no photo, on the same paper as "Cum
 * decurge o vizită", and the booking at the end. Small: the first ones only. app.js answers the categories.
 */
function work({ services, prices, offline }) {
	const lead = featured(services);
	const rows = [...lead, ...services.filter((service) => !lead.includes(service))];
	const categories = [...new Set(services.map((service) => service.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ro"));
	const chip = (category, label) => `<button type="button" data-kind="${esc(category)}" aria-pressed="${!category}">${esc(label)}</button>`;
	return `<section class="jobs" id="servicii">
			<h2>Ce facem</h2>
			<div>${categories.length > 1 && services.length > lead.length ? `<div class="cats" role="group" aria-label="Categorie">${chip("", "Frecvente")}${categories.map((category) => chip(category, category)).join("")}</div>` : ""}
			<div class="list" style="--rows:${lead.length}">${rows.map((service, i) => serviceRow(service, { lead: i < lead.length })).join("") || '<p class="dim">Momentan nu sunt servicii disponibile pentru programări online.</p>'}</div>
			<div class="last">${services.length > lead.length ? `<a class="btn" href="#/preturi">Toate cele ${plural(services.length)}${prices ? " și prețuri" : ""}</a>` : ""}<a class="btn hot book" href="#/programare">${bookLabel(offline)}${CHEVRON}</a></div></div>
		</section>`;
}

/** One review at a time, by arrows or by swiping; nothing moves on its own (app.js). */
function said(reviews) {
	// A word like "mi-au" stays in one piece.
	const words = (text) => esc(text).replace(/\S+-\S+/g, (word) => `<span class="one">${word}</span>`);
	return `<div class="said" role="group" aria-roledescription="carusel" aria-label="Recenzii de la clienți">
				<div class="top"><b>Ce spun clienții</b>${sampleMark(reviews)}<span class="nth" aria-live="polite">1 / ${reviews.list.length}</span><button type="button" data-turn="-1" aria-label="Recenzia anterioară">${CHEVRON}</button><button type="button" data-turn="1" aria-label="Recenzia următoare">${CHEVRON}</button></div>
				<div class="reel" tabindex="0" role="group" aria-label="Recenzii">${reviews.list.map(({ name, work, stars, text }) => `<figure>${five(stars)}<blockquote>${words(text)}</blockquote><figcaption><b>${esc(name)}</b><span>${esc(work)}</span></figcaption></figure>`).join("")}</div>
			</div>`;
}

function about({ content, reviews }) {
	return `<section class="band">
			<div>${reviews?.list.length ? said(reviews) : ""}<div class="how"><h2>Vezi cum lucrăm înainte să lași cheile.</h2><p>${content.about ? esc(firstSentence(content.about)) : "Cine suntem, ce facem și unde ne găsești."}</p>${content.highlights.length ? `<ul>${content.highlights.map((line) => `<li>${esc(line)}</li>`).join("")}</ul>` : ""}<a class="go line" href="#/despre"><span>Despre noi</span><span>${ARROW}</span></a></div></div>
			${shot("atelier-nc", WORKSHOP)}
		</section>`;
}

/** Two kinds of work people come for often, as pictures. */
function doors({ services }) {
	const kinds = (ids) => featured(services).concat(services).find((service) => ids.includes(kindOf(service)?.id));
	const two = [...new Set([kinds(["discuri", "frane"]), kinds(["diagnoza"]), kinds(["geometrie", "roti"]), kinds(["distributie", "revizie"])].filter(Boolean))].slice(0, 2);
	if (two.length < 2) return "";
	return `<section class="doors" aria-label="Lucrări frecvente">${two.map((service) => `<a class="door" href="${serviceLink(service)}"><img src="${imagePath(photo(service))}" alt="" loading="lazy"><h3>${esc(service.name)}</h3><span><span>${esc(kindOf(service)?.lead ?? "")} ${capital(facts(service))}.</span><span class="box">${ARROW}</span></span></a>`).join("")}</section>`;
}

/** The whole page, in reading order; a phone shows the services and the reviews before the visit (home.css). */
export const homeHtml = (view) => `${town(view)}
		${visitSheet(view)}
		${work(view)}
		${about(view)}
		${doors(view)}`;
