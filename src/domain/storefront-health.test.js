import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { DEMO_PROFILE } from "../../public/service/demo.js";
import { homeHtml, homeView } from "../../public/service/home.js";
import { headTags, pageDescription, pageTitle, sitemapXml, structuredData } from "../../public/service/seo.js";
import { firstScreenSeconds, isHomeAddress, LINES, speedState, storefrontChecks } from "./storefront-health.js";

const ORIGIN = "https://exemplu.ro";
/** The page as the Worker sends it, for a shop with `patch`. */
function page(patch = {}, more = {}) {
	const view = homeView({ ...DEMO_PROFILE, ...patch });
	return storefrontChecks({ view, title: pageTitle(view), description: pageDescription(view), html: homeHtml(view), head: headTags(view, ORIGIN), sitemap: sitemapXml(ORIGIN), data: structuredData(view, `${ORIGIN}/service/`), ...more });
}
const failed = (checks) => checks.filter(({ ok }) => !ok).map(({ id }) => id);
const ids = (checks) => checks.map(({ id }) => id);

describe("firstScreenSeconds", () => {
	test("close to what the same connections measured, for two versions of the page (1 Jan 2027)", () => {
		const measured = [["phone", 263_373, 2.63], ["phone", 291_925, 2.81], ["computer", 430_755, 0.7], ["computer", 529_400, 0.66]];
		for (const [device, bytes, seconds] of measured) assert.ok(Math.abs(firstScreenSeconds(bytes, LINES[device]) - seconds) < 0.15, `${device} ${bytes}`);
	});
	test("an empty page still takes its two requests", () => {
		assert.equal(firstScreenSeconds(0, LINES.phone), 1.1);
		assert.equal(firstScreenSeconds(0, LINES.computer), 0.3);
	});
});

test("the steps are Google's, on the number the page shows", () => {
	assert.deepEqual([0.7, 2.5, 2.6, 4, 4.1].map(speedState), ["ok", "ok", "wait", "wait", "late"]);
});

test("an address of this computer or this network is not the internet", () => {
	for (const host of ["localhost", "127.0.0.1", "192.168.1.20", "10.0.0.4", "172.20.1.1", "[::1]", "mac.local"]) assert.ok(isHomeAddress(host), host);
	for (const host of ["ncmotors.ro", "garaj.workers.dev", "172.40.1.1", "localhost.ro"]) assert.ok(!isHomeAddress(host), host);
});

describe("storefrontChecks", () => {
	test("what the Worker sends passes; what the shop still has to do does not", () => {
		const checks = page({}, { demo: true, sampleReviews: true, published: false, screen: 2.8, jump: 0.7, fits: true });
		assert.deepEqual(failed(checks), ["public", "contact", "reviews", "pages", "steady", "speed", "about"]);
		assert.deepEqual(ids(checks.filter(({ ok }) => ok)), ["title", "description", "heading", "pictures", "services", "card", "address", "fits"]);
	});

	test("what is not known yet is left out", () => {
		assert.ok(!ids(page()).some((id) => ["public", "steady", "speed", "fits"].includes(id)));
	});

	test("a shop with everything in place has only its services' pages left", () => {
		const checks = page({ content: { ...DEMO_PROFILE.content, about: "Atelier de familie, din 1998." } }, { published: true, screen: 2.5, jump: 0.1, fits: true });
		assert.deepEqual(failed(checks), ["pages"]);
		assert.equal(checks.length, 15);
	});

	test("no phone, no address or no open day is a contact to complete", () => {
		for (const shop of [{ phone: "" }, { address: "" }]) assert.ok(failed(page({ shop: { ...DEMO_PROFILE.shop, ...shop } })).includes("contact"));
		assert.ok(failed(page({ hours: { ...DEMO_PROFILE.hours, days: [] } })).includes("contact"));
	});

	test("a page with no service on it says nothing of what the shop does", () => {
		assert.ok(failed(page({ services: [] })).includes("services"));
	});

	test("a long name makes the title too long for Google", () => {
		assert.ok(failed(page({ shop: { ...DEMO_PROFILE.shop, name: "Service auto multimarcă NC Motors" } })).includes("title"));
	});
});
