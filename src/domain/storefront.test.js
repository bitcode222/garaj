import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { daysText, featured, normalize, photo } from "../../public/service/catalog.js";
import { STOREFRONT_DEFAULTS, STOREFRONT_LIMITS, storefrontContent, storefrontProfile } from "./storefront.js";

describe("storefrontContent", () => {
	test("empty texts fall back to the defaults; prices shown unless switched off", () => {
		const c = storefrontContent({ headline: "  ", intro: undefined });
		assert.equal(c.headline, STOREFRONT_DEFAULTS.headline);
		assert.equal(c.intro, STOREFRONT_DEFAULTS.intro);
		assert.equal(c.about, "");
		assert.equal(c.showPrices, true);
		assert.equal(storefrontContent({ showPrices: false }).showPrices, false);
	});

	test("texts are cut to their limit, blank highlights dropped, at most four kept", () => {
		const c = storefrontContent({ headline: "x".repeat(500), highlights: ["Garanție 12 luni", " ", "a", "b", "c", "d"] });
		assert.equal(c.headline.length, STOREFRONT_LIMITS.headline);
		assert.deepEqual(c.highlights, ["Garanție 12 luni", "a", "b", "c"]);
	});

	test("anything not an array is no highlights", () => {
		assert.deepEqual(storefrontContent({ highlights: "Garanție" }).highlights, []);
	});
});

describe("storefrontProfile", () => {
	const settings = { shop: { name: "Garaj", phone: "+40722000111", address: "Str. 1", city: "Cluj", email: "private@x.ro" }, hours: { open: "08:00", close: "18:00", days: [1] }, storefront: { shareHistory: true } };
	const services = [
		{ id: "s2", name: "Schimb ulei", category: "maint", hours: 1, price: 18000 },
		{ id: "s1", name: "Diagnoză", category: "diag", hours: 0.5, price: 12000 },
		{ id: "s3", name: "Intern", hours: 1, price: 1, public: false },
	];

	test("only public services, by name, with minutes and prices; no private settings leave", () => {
		const p = storefrontProfile({ settings, services, bays: [{}, {}], categoryLabel: (id) => id.toUpperCase() });
		assert.deepEqual(p.services.map((s) => [s.id, s.category, s.minutes, s.priceFrom]), [["s1", "DIAG", 30, 12000], ["s2", "MAINT", 60, 18000]]);
		assert.equal(p.capacity, 2);
		assert.equal(p.shop.email, undefined);
		assert.equal(p.content.shareHistory, undefined);
	});

	test("prices switched off: none leave the shop", () => {
		const p = storefrontProfile({ settings: { ...settings, storefront: { showPrices: false } }, services });
		assert.ok(p.services.every((s) => s.priceFrom === 0));
	});
});

describe("public service catalog", () => {
	test("search matches Romanian names without accents", () => {
		assert.equal(normalize("  PLĂCUȚE de frână "), "placute de frana");
	});

	test("featured cards keep the published objects and show different jobs first", () => {
		const services = [
			{ name: "Plăcuțe frână" },
			{ name: "Discuri frână" },
			{ name: "Schimb ulei" },
			{ name: "Diagnoză" },
			{ name: "Geometrie", category: "Roți" },
		];
		assert.deepEqual(featured(services), [services[2], services[3], services[0], services[4]]);
		assert.deepEqual(featured(services.slice(0, 2)), services.slice(0, 2));
		assert.deepEqual(featured([]), []);
		assert.equal(photo({ name: "Alt serviciu" }), "elevator");
	});

	test("opening days include Sunday and preserve midweek closures", () => {
		assert.equal(daysText([]), "Închis");
		assert.equal(daysText([0]), "Duminică");
		assert.equal(daysText([5, 1, 2, 0, 6]), "Luni – marți, vineri – duminică");
		assert.equal(daysText([1, 2, 3, 4, 5, 6]), "Luni – sâmbătă");
	});
});
