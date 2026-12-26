import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { describe, test } from "node:test";
import { caption, daysText, featured, kindOf, normalize, photo, splitHeadline } from "../../public/service/catalog.js";
import { CREDITS } from "../../public/service/credits.js";
import { DEMO_PROFILE } from "../../public/service/demo.js";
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
		assert.deepEqual(featured(services, 4), [services[2], services[3], services[0], services[4]]);
		assert.deepEqual(featured(services.slice(0, 2)), services.slice(0, 2));
		assert.deepEqual(featured([]), []);
	});

	test("a name finds its kind of work, the narrow ones first", () => {
		const kinds = {
			"Înlocuire lichid de frână": "lichid", "Înlocuire discuri și plăcuțe față": "discuri", "Înlocuire plăcuțe frână spate": "frane",
			"Revizie completă (ulei și filtre)": "revizie", "Schimb ulei și filtru": "ulei", "Înlocuire kit ambreiaj": "ambreiaj",
			"Înlocuire rulment roată": "rulment", "Geometrie roți": "geometrie", "Echilibrare roți (4 buc.)": "echilibrare", "Schimb anvelope sezonier (4 buc.)": "roti",
			"Igienizare instalație AC": "igienizare", "Încărcare freon AC": "clima", "Verificare pre-ITP": "itp", "Curățare filtru de particule (DPF)": "dpf",
			"Înlocuire capete de bară": "directie", "Înlocuire biellete antiruliu": "directie", "Înlocuire acumulator": "baterie", "Înlocuire bec far": "bec",
			"Reparație sistem de evacuare": "evacuare", "Înlocuire kit distribuție și pompă apă": "distributie", "Înlocuire amortizoare față": "amortizoare",
		};
		for (const [name, kind] of Object.entries(kinds)) assert.equal(kindOf({ name })?.id, kind, name);
	});

	test("an unknown service has no made-up words, and a photo of its category or of the tools", () => {
		const service = { name: "Polish caroserie", category: "Caroserie" };
		assert.equal(kindOf(service), null);
		assert.equal(caption(service), "");
		assert.equal(photo(service), "scule");
		assert.equal(photo({ name: "Altceva", category: "Frâne" }), "frane");
	});

	test("every photo the page can ask for is there, and credited", () => {
		const asked = [...DEMO_PROFILE.services.map(photo), "hero", "atelier-nc", "interior", "scule", "chei", "itp", "amortizoare", "baterie", "revizie"];
		for (const name of asked) assert.ok(existsSync(new URL(`../../public/service/images/${name}.webp`, import.meta.url)), name);
		for (const name of asked) assert.ok(CREDITS.some((credit) => credit.image === name), name);
	});

	test("a short first sentence stands alone on the photo; any other title stays whole", () => {
		assert.deepEqual(splitHeadline("Service auto. Fără bătăi de cap."), { big: "Service auto", small: "Fără bătăi de cap." });
		assert.deepEqual(splitHeadline("Service auto cinstit în Cluj"), { big: "Service auto cinstit în Cluj", small: "" });
		assert.deepEqual(splitHeadline("Reparăm mașini de trei generații. Hai pe la noi."), { big: "Reparăm mașini de trei generații. Hai pe la noi.", small: "" });
	});

	test("opening days include Sunday and preserve midweek closures", () => {
		assert.equal(daysText([]), "Închis");
		assert.equal(daysText([0]), "Duminică");
		assert.equal(daysText([5, 1, 2, 0, 6]), "Luni – marți, vineri – duminică");
		assert.equal(daysText([1, 2, 3, 4, 5, 6]), "Luni – sâmbătă");
	});
});
