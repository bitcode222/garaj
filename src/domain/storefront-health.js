// How the public page does, for the footer of Azi (owner, 1 Jan 2027; docs/STOREFRONT.md, "How the page does, on Azi"): what
// a search engine finds in it, and how soon a customer sees its first screen. Pure: the texts are the ones the Worker sends
// (public/service/home.js and seo.js), the weights come from the page itself (src/lib/storefront-measure.js).

/** Google's limits for a good page (seconds, share of the screen that jumps) and how much of a title and a description it shows. */
export const LIMITS = { screen: 2.5, slow: 4, jump: 0.1, title: 60, description: 160 };

/**
 * The two connections Google's Lighthouse tests with: a phone on slow 4G and a computer on cable. As there, a request costs
 * 3.75 round trips (finding the server, connecting, securing the line) and a line carries 90% of its speed.
 */
export const LINES = { phone: { rtt: 150, kbps: 1638.4 }, computer: { rtt: 40, kbps: 10240 } };

/**
 * Seconds until the first screen is complete: one request for the page, one for the files it names, then their weight.
 * Checked on 1 Jan 2027 against real loads of two versions of the page, slowed down to these connections: 2.5 and 2.7 s on the
 * phone (2.6 and 2.8 measured), 0.7 s for both on the computer (0.7 measured).
 */
export function firstScreenSeconds(bytes, { rtt, kbps }) {
	const seconds = (2 * 3.75 * rtt) / 1000 + (bytes * 8) / (kbps * 1024 * 0.9);
	return Math.round(seconds * 10) / 10;
}

/** Google's three steps, as the app's states: good, over the limit, slow. */
export const speedState = (seconds) => (seconds <= LIMITS.screen ? "ok" : seconds <= LIMITS.slow ? "wait" : "late");

/** An address only this computer or this network can open: a page there is not on the internet. */
export const isHomeAddress = (host) => /^(localhost|127(\.\d+){3}|\[::1\]|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2}|[\w-]+\.local)$/i.test(host);

const count = (text, pattern) => (text.match(pattern) ?? []).length;

/**
 * What is good and what is left to do, the most important first: [{ id, ok }]. What is not known yet (null) is left out.
 * `view`, `title`, `description`, `html`, `head`, `sitemap` and `data`: the page as the Worker sends it. `demo`: the shop's
 * phone and address are samples. `published`, `screen` (seconds on the phone), `jump` and `fits`: from the page itself.
 */
export function storefrontChecks({ view, title, description, html, head, sitemap, data, demo = false, sampleReviews = false, published = null, screen = null, jump = null, fits = null }) {
	const { shop, hours, content } = view;
	return [
		["public", published],
		["contact", Boolean(!demo && shop.phone && shop.address && shop.city && hours.days.length)],
		["reviews", !sampleReviews],
		["pages", count(sitemap, /<loc>/g) > 1],
		["steady", jump == null ? null : jump <= LIMITS.jump],
		["speed", screen == null ? null : speedState(screen) === "ok"],
		["about", content.about.trim().length > 0],
		["title", title.length <= LIMITS.title],
		["description", description.length <= LIMITS.description],
		["heading", count(html, /<h1\b/g) === 1],
		["pictures", (html.match(/<img\b[^>]*>/g) ?? []).every((tag) => /\balt="/.test(tag))],
		["services", Boolean(data.hasOfferCatalog)],
		["card", ["og:title", "og:description", "og:image"].every((name) => head.includes(`"${name}"`))],
		["address", head.includes('rel="canonical"') && sitemap.includes("<loc>")],
		["fits", fits],
	]
		.filter(([, ok]) => ok != null)
		.map(([id, ok]) => ({ id, ok }));
}
