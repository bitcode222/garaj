// What search engines and link previews read (docs/STOREFRONT.md, "Search engines"): the title, the description, the
// address to index, the link card and the shop as structured data. Pure: the Worker puts it in the page it sends, the page
// uses the title. All of it comes from homeView (home.js), so only what the page also shows is said here: no online booking
// on a host that has none, no prices the shop hides.

import { featured, kindOf, specialSoon, weekdayHours } from "./catalog.js";
import { shownServices } from "./home.js";
import { addressText, esc, lei, mapsLink, shopToday } from "./parts.js";

const DESCRIPTION_MAX = 158;
/** The week's hours, the days with the same ones together, then the special days (closed: 00:00 to 00:00, as Google asks). */
function openingSpec(hours) {
	const groups = new Map();
	for (const day of hours.days) {
		const { open, close } = weekdayHours(day, hours);
		groups.set(`${open}|${close}`, [...(groups.get(`${open}|${close}`) ?? []), WEEK[day]]);
	}
	return [
		...[...groups].map(([times, dayOfWeek]) => ({ "@type": "OpeningHoursSpecification", dayOfWeek, opens: times.split("|")[0], closes: times.split("|")[1] })),
		...specialSoon(hours, shopToday()).map(({ from, to, open = "00:00", close = "00:00" }) => ({ "@type": "OpeningHoursSpecification", validFrom: from, validThrough: to, opens: open, closes: close })),
	];
}
const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const place = ({ city }) => (city ? `Service auto în ${city}` : "Service auto");

export const pageTitle = ({ shop, offline, prices }) => `${place(shop)}${offline ? `: ${prices ? "prețuri" : "servicii"} și ore libere` : ", programare online"}${shop.name ? ` · ${shop.name}` : ""}`;

/** Who and where, what they do (as many services as fit), what the page is for. */
export function pageDescription({ shop, services, offline, prices }) {
	const start = shop.name ? `${shop.name}, ${place(shop).toLowerCase().replace(shop.city?.toLowerCase(), shop.city)}.` : `${place(shop)}.`;
	const end = ` Vezi ${prices ? "prețurile și " : ""}orele libere${offline ? (shop.phone ? " și sună-ne pentru programare" : "") : " și programează-te online"}.`;
	let work = "";
	for (const { name } of featured(services)) {
		const longer = work ? `${work}, ${name.toLowerCase()}` : ` ${name}`;
		if (start.length + longer.length + 1 + end.length > DESCRIPTION_MAX) break;
		work = longer;
	}
	return start + (work ? `${work}.` : "") + end;
}

/** schema.org/AutoRepair, as in Google's local business guide. */
export function structuredData({ shop, hours, services, offline, prices }, url) {
	const address = addressText(shop);
	const { lead, more } = shownServices(services);
	const offers = [...lead, ...more].map((service) => ({
		"@type": "Offer",
		itemOffered: { "@type": "Service", name: service.name, ...(kindOf(service) && { description: kindOf(service).lead }) },
		...(service.priceFrom && { priceSpecification: { "@type": "PriceSpecification", minPrice: service.priceFrom / 100, priceCurrency: "RON" } }),
	}));
	return {
		"@context": "https://schema.org",
		"@type": "AutoRepair",
		"@id": `${url}#service`,
		name: shop.name || "Service auto",
		url,
		logo: `${url}brand/logo.svg`,
		...(shop.phone && { telephone: shop.phone }),
		...(prices && { priceRange: `de la ${lei(Math.min(...services.map((service) => service.priceFrom).filter(Boolean)))}` }),
		...(address && {
			address: { "@type": "PostalAddress", ...(shop.address && { streetAddress: shop.address }), ...(shop.city && { addressLocality: shop.city }), addressCountry: "RO" },
			hasMap: mapsLink(address),
		}),
		...(hours.days.length && { openingHoursSpecification: openingSpec(hours) }),
		...(offers.length && { hasOfferCatalog: { "@type": "OfferCatalog", name: "Servicii auto", itemListElement: offers } }),
		...(!offline && services.length && { potentialAction: { "@type": "ReserveAction", name: "Programare online", target: `${url}#rezervare` } }),
	};
}

/** What the page's <head> gets on top of index.html, whose title and description the Worker replaces. */
export function headTags(view, origin) {
	const url = `${origin}/service/`;
	const image = `${origin}/service/images/share.jpg`;
	const meta = (key, name, content) => `<meta ${key}="${name}" content="${esc(content)}">`;
	return [
		`<link rel="canonical" href="${esc(url)}">`,
		meta("name", "robots", "index, follow, max-image-preview:large"),
		meta("property", "og:type", "website"),
		meta("property", "og:locale", "ro_RO"),
		meta("property", "og:site_name", view.shop.name || "Service auto"),
		meta("property", "og:title", pageTitle(view)),
		meta("property", "og:description", pageDescription(view)),
		meta("property", "og:url", url),
		meta("property", "og:image", image),
		meta("property", "og:image:width", "1200"),
		meta("property", "og:image:height", "630"),
		meta("property", "og:image:alt", "Mecanic care citește erorile unei mașini cu laptopul așezat pe motor"),
		meta("name", "twitter:card", "summary_large_image"),
		`<script type="application/ld+json">${JSON.stringify(structuredData(view, url)).replace(/</g, "\\u003c")}</script>`,
	].join("\n\t");
}

// The API stays open to crawlers: the page asks it for the shop's texts and prices when a search engine runs it.
export const robotsTxt = (origin) => `User-agent: *\nDisallow: /api/shop/\n\nSitemap: ${origin}/sitemap.xml\n`;
export const sitemapXml = (origin) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${esc(`${origin}/service/`)}</loc></url></urlset>\n`;
