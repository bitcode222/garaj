// The home page a phone gets: the dark one of 23 Dec 2026, kept as it was while the phone is frozen (docs/PHONE-LATER.md).
// The new home (home.js, home.css) already fits a phone. When the owner says so: delete this file, home-phone.css and what
// says 767px or 768px in index.html, app.js, home.js and style.css.

import { kindOf, photo, featured, splitHeadline } from "./catalog.js";
import { bookLabel, introText, visitSheet } from "./home.js";
import { addressText, ARROW, capital, esc, facts, firstSentence, go, hoursText, imagePath, plural, serviceLink, serviceRow, shot } from "./parts.js";

const calm = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function door(service) {
	const lead = kindOf(service)?.lead ?? "";
	return `<a class="door" href="${serviceLink(service)}"><img src="${imagePath(photo(service))}" alt="" loading="lazy"><h3>${esc(service.name)}</h3><span><span>${esc(lead)} ${capital(facts(service))}.</span><span class="box">${ARROW}</span></span></a>`;
}

export function phoneHomeHtml(view) {
	const { shop, hours, services, content, offline, prices } = view;
	const { big, small } = splitHeadline(content.headline);
	const intro = introText(view);
	const lead = featured(services);
	const kinds = (ids) => lead.concat(services).find((service) => ids.includes(kindOf(service)?.id));
	const doors = [...new Set([kinds(["discuri", "frane"]), kinds(["diagnoza"]), kinds(["geometrie", "roti"]), kinds(["distributie", "revizie"])].filter(Boolean))].slice(0, 2);
	const address = addressText(shop);
	return `
		<section class="lead" id="open"><div>
			<div class="shot"><img src="${imagePath("hero")}" alt="Mecanic care citește erorile unei mașini cu laptopul așezat pe motor" fetchpriority="high"></div>
			<h1 class="${big.length > 14 ? "long" : ""}" tabindex="-1">${esc(big)}</h1>
			<div class="foot">
				<div>
					<div>${small ? `<h2>${esc(small)}</h2>` : ""}<p class="dim${intro.length > 130 ? " wide" : ""}">${esc(intro)}</p><a class="next" id="upcoming" href="#/cont" hidden></a></div>
					${go("#/programare", bookLabel(offline))}
				</div>
				<div class="now"><b class="status"></b><br><span class="dim">${esc(hoursText(hours))}</span>${address ? `<br><span class="dim">${esc(address)}</span>` : ""}</div>
			</div>
			<div class="say"><h2>Știm fiecare piesă. Tu alegi doar ce are nevoie mașina.</h2>${content.highlights.length ? `<ul>${content.highlights.map((line) => `<li>${esc(line)}</li>`).join("")}</ul>` : ""}</div>
		</div></section>
		<section class="jobs" id="servicii">
			<div><h2>Ce facem</h2>${lead.map(serviceRow).join("") || '<p class="dim">Momentan nu sunt servicii disponibile pentru programări online.</p>'}
			${services.length > lead.length ? `<a class="btn" href="#/preturi">Toate cele ${plural(services.length)}${prices ? " și prețuri" : ""}</a>` : ""}</div>
		</section>
		<section class="band">
			<div><h2>Vezi cum lucrăm înainte să lași cheile.</h2><p style="margin-bottom:22px">${content.about ? esc(firstSentence(content.about)) : "Cine suntem, ce facem și unde ne găsești."}</p><a class="go line" href="#/despre"><span>Despre noi</span><span>${ARROW}</span></a></div>
			${shot("atelier", "Mecanic în salopetă lângă o mașină urcată pe elevator")}
		</section>
		${visitSheet(view)}
		${doors.length === 2 ? `<section class="doors" aria-label="Lucrări frecvente">${doors.map(door).join("")}</section>` : ""}`;
}

// The photo's frame ends above the words under it, however long the shop's text is.
const watchFoot = globalThis.ResizeObserver && new ResizeObserver(([entry]) => {
	const frame = document.querySelector("#open > div");
	if (entry.contentRect.height) frame?.style.setProperty("--foot", `${Math.max(150, entry.target.offsetHeight + 44)}px`);
});

export function watchPhoneHome() {
	watchFoot.disconnect();
	watchFoot.observe(document.querySelector(".lead .foot"));
}

const ease = (t) => t * t * (3 - 2 * t);
/** The framed photo opens to the whole window as the page scrolls. */
export function scrollPhoneHome() {
	const box = document.querySelector("#open");
	if (!box || calm) return;
	const frame = box.firstElementChild;
	frame.style.setProperty("--g", ease(Math.min(1, Math.max(0, (-box.getBoundingClientRect().top / Math.max(1, box.offsetHeight - frame.offsetHeight)) * 1.3))).toFixed(4));
}
