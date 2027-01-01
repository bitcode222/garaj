import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { addDays, answers, featured, hoursOn, openingText } from "../../public/service/catalog.js";
import { DEMO_PROFILE } from "../../public/service/demo.js";
import { homeHtml, homeView, titleLines, visitSheet } from "../../public/service/home.js";
import { hoursRows, hoursText } from "../../public/service/parts.js";
import { REVIEWS } from "../../public/service/reviews.js";
import { headTags, pageDescription, pageTitle, robotsTxt, sitemapXml, structuredData } from "../../public/service/seo.js";
import { hoursOn as shopHoursOn } from "./shop-hours.js";

// The storefront's home page as text (docs/STOREFRONT.md): what the page draws, and what the Worker sends to search engines.

const file = (path) => new URL(`../../public/service/${path}`, import.meta.url);
const online = homeView(DEMO_PROFILE);
const byPhone = homeView(DEMO_PROFILE, { offline: true });
const without = (patch) => homeView({ ...DEMO_PROFILE, ...patch });

describe("openingText", () => {
	const hours = { open: "08:00", close: "18:00", days: [1, 2, 3, 4, 5] };
	const MONDAY = "2026-12-14";
	test("says until when the shop is open, or when it opens next", () => {
		assert.deepEqual(openingText(hours, MONDAY, "08:00"), { open: true, text: "Deschis acum, până la 18:00" });
		assert.deepEqual(openingText(hours, MONDAY, "07:59"), { open: false, text: "Închis acum, deschidem azi la 08:00" });
		assert.deepEqual(openingText(hours, MONDAY, "18:00"), { open: false, text: "Închis acum, deschidem mâine la 08:00" });
		assert.equal(openingText(hours, "2026-12-18", "19:00").text, "Închis acum, deschidem luni la 08:00");
		assert.equal(openingText(hours, "2026-12-20", "12:00").text, "Închis acum, deschidem mâine la 08:00");
	});
	test("one open day a week, and none at all", () => {
		assert.equal(openingText({ ...hours, days: [3] }, "2026-12-15", "12:00").text, "Închis acum, deschidem mâine la 08:00");
		assert.equal(openingText({ ...hours, days: [3] }, "2026-12-16", "19:00").text, "Închis acum, deschidem miercuri, 23.12, la 08:00");
		assert.equal(openingText({ ...hours, days: [] }, "2026-12-16", "12:00").text, "Închis");
	});

	const full = { ...hours, days: [1, 2, 3, 4, 5, 6], week: [{ day: 6, open: "09:00", close: "13:00" }], special: [{ from: "2026-12-24", to: "2027-01-03", name: "Concediu <b>" }, { from: "2026-12-29", to: "2026-12-29", name: "", open: "10:00", close: "12:00" }] };
	test("a holiday: the day it opens again", () => {
		assert.equal(openingText(full, "2026-12-30", "12:00").text, "Închis acum, deschidem luni la 08:00");
		assert.equal(openingText(full, "2026-12-29", "11:00").text, "Deschis acum, până la 12:00");
		assert.equal(openingText({ ...full, special: [full.special[0]] }, "2026-12-24", "12:00").text, "Închis acum, deschidem luni, 4.01, la 08:00");
	});
	test("a day has the same hours here as in the shop's app", () => {
		for (const some of [hours, full]) for (let i = 0; i < 40; i++) assert.deepEqual(hoursOn(addDays(MONDAY, i), some), shopHoursOn(addDays(MONDAY, i), some), addDays(MONDAY, i));
	});
	test("the hours in a line and in a list, with the special days near", () => {
		assert.equal(hoursText(hours), "Luni – vineri, 08:00–18:00");
		assert.equal(hoursText(full), "Luni – vineri, 08:00–18:00; sâmbătă, 09:00–13:00");
		assert.equal(hoursText({ ...hours, days: [] }), "Închis");
		const rows = hoursRows(full, MONDAY);
		assert.equal(rows.match(/<li/g).length, 9);
		assert.match(rows, /<span>Sâmbătă<\/span><span>09:00–13:00<\/span>/);
		assert.match(rows, /<span>24 dec – 3 ian, Concediu &lt;b&gt;<\/span><span>Închis<\/span>/);
		assert.equal(hoursRows(full, "2027-02-01").match(/<li/g).length, 7);
	});
});

describe("home page", () => {
	test("the title says where; the shop's own title stays as it wrote it", () => {
		assert.deepEqual(titleLines("Service auto. Fără bătăi de cap.", "Sibiu"), { lines: ["Service auto", "în Sibiu"], tagline: "Fără bătăi de cap." });
		assert.deepEqual(titleLines("Service auto. Fără bătăi de cap.", ""), { lines: ["Service auto", "Fără bătăi de cap."], tagline: "" });
		assert.deepEqual(titleLines("Reparăm mașini de trei generații. Hai pe la noi.", "Sibiu").lines, ["Reparăm mașini de trei generații.", "Hai pe la noi."]);
		assert.deepEqual(titleLines("Service auto cinstit în Cluj", "Cluj").lines, ["Service auto cinstit în Cluj"]);
	});

	test("one h1, the featured services once each, two ways to book on the first screen", () => {
		const html = homeHtml(online);
		assert.equal(html.match(/<h1/g).length, 1);
		for (const { id } of featured(DEMO_PROFILE.services)) assert.equal(html.split(`data-pick="${id}"`).length - 1, 1, id);
		assert.equal(html.split('class="hot" href="#/programare"').length - 1, 2);
		assert.equal(html.split('class="btn hot book"').length - 1, 1);
		assert.ok(html.includes("© OpenStreetMap"));
	});

	test("the services: every one is there, the first ones shown, the rest behind their category", () => {
		const html = homeHtml(online);
		assert.equal(html.match(/class="svc"/g).length, DEMO_PROFILE.services.length);
		assert.equal(html.match(/ data-lead>/g).length, 6);
		assert.equal(html.match(/<button type="button" data-kind=/g).length, 1 + new Set(DEMO_PROFILE.services.map(({ category }) => category)).size);
		assert.ok(!homeHtml(without({ services: DEMO_PROFILE.services.slice(0, 4) })).includes('class="cats"'));
	});

	test("a title of the shop's own is a sentence, and the page still says where", () => {
		const html = homeHtml(without({ content: { headline: "Reparăm mașini de trei generații." } }));
		assert.match(html, /<h1 class="long"[^>]*><span>Reparăm mașini de trei generații\.<\/span><\/h1>/);
		assert.ok(html.includes("<h2>Service auto în Sibiu</h2>"));
		assert.ok(homeHtml(online).includes('<h1 tabindex="-1"><span>Service auto</span> <span>în Sibiu</span></h1>'));
	});

	test("under the title: the shop's own work and no second title, unless it wrote its own text", () => {
		const html = homeHtml(online);
		assert.ok(!html.split('class="foot"')[1].split('class="acts"')[0].includes("<h2>"));
		assert.ok(html.includes("Schimb ulei și filtre, diagnoză computerizată, plăcuțe de frână. Îți spunem din start de la ce preț pornim, iar tu alegi ora care îți convine."));
		assert.ok(homeHtml(byPhone).includes("și ce ore avem libere, apoi ne suni."));
		const own = homeHtml(without({ content: { headline: "Service auto. Din 1998.", intro: "Textul nostru." } }));
		assert.ok(own.includes("<h2>Din 1998.</h2>") && own.includes("Textul nostru."));
	});

	test("sample reviews never reach the published page; a preview shows them marked", () => {
		const shown = (html) => /class="(stars|said)"/.test(html);
		assert.equal(shown(homeHtml(online)), !REVIEWS.sample);
		const preview = homeHtml(homeView(DEMO_PROFILE, { preview: true }));
		assert.ok(shown(preview));
		assert.equal(preview.split("<em>exemplu</em>").length - 1, REVIEWS.sample ? 2 : 0);
		assert.equal(preview.match(/<figure><span class="five"/g).length, REVIEWS.list.length);
	});

	test("nothing is promised that the page cannot do", () => {
		assert.ok(!/Programează-te online|în cont/.test(homeHtml(byPhone)));
		assert.ok(!/ lei|preț/i.test(homeHtml(without({ content: { showPrices: false } }))));
		assert.ok(!/tel:|Sună/.test(homeHtml(without({ shop: { ...DEMO_PROFILE.shop, phone: "" } }))));
		assert.ok(!homeHtml(without({ services: [] })).includes('class="svc"'));
	});

	test("the shop's texts are text, never markup", () => {
		const bad = `"><script>alert(1)</script>`;
		const html = homeHtml(homeView({
			...DEMO_PROFILE,
			shop: { name: bad, city: bad, address: bad, phone: bad },
			content: { headline: bad, intro: bad, about: bad, highlights: [bad] },
			services: [{ ...DEMO_PROFILE.services[0], id: bad, name: bad, category: bad }],
		}));
		assert.ok(!html.includes("<script") && !html.includes(`"">`));
	});

	// The owner, 25 Dec 2026: "do not modify this part, i love it".
	test("Cum decurge o vizită stays as it is", () => {
		const steps = (list) => list.map(([title, text], i) => `<li><i>${i + 1}</i><div><h3>${title}</h3><p>${text}</p></div></li>`).join("");
		const sheet = (list) => `<section class="sheet" id="pasi"><h2><span>Cum decurge</span><span>o vizită</span></h2><ol>${steps(list)}</ol></section>`;
		const flat = (html) => html.replace(/>\s+</g, "><");
		assert.equal(flat(visitSheet(online)), sheet([
			["Alegi serviciile", "Unul sau mai multe, până la 6. Vezi pe loc durata și prețul de pornire."],
			["Alegi ora", "Îți arătăm doar orele în care avem un post liber destul de mult."],
			["Confirmăm", "Verificăm cererea și găsești răspunsul în contul tău."],
			["Aduci mașina", "Ne lași cheile la ora stabilită. Starea vizitei o vezi în cont."],
		]));
		assert.ok(homeHtml(online).includes(visitSheet(online)));
	});
});

describe("what search engines read", () => {
	test("title and description: what, where, who, and only what this host can do", () => {
		assert.equal(pageTitle(online), "Service auto în Sibiu, programare online · NC Motors");
		assert.equal(pageTitle(byPhone), "Service auto în Sibiu: prețuri și ore libere · NC Motors");
		assert.equal(pageTitle(without({ shop: {} })), "Service auto, programare online");
		assert.equal(pageDescription(online), "NC Motors, service auto în Sibiu. Schimb ulei și filtre, diagnoză computerizată, plăcuțe de frână. Vezi prețurile și orele libere și programează-te online.");
		assert.ok(!pageDescription(byPhone).includes("online"));
		for (const view of [online, byPhone, without({ services: [] })]) assert.ok(pageDescription(view).length <= 158);
	});

	test("structured data repeats the page: address, hours, prices, and booking only where there is one", () => {
		const url = "https://garaj.example/service/";
		const data = structuredData(online, url);
		assert.equal(data["@type"], "AutoRepair");
		assert.deepEqual(data.address, { "@type": "PostalAddress", streetAddress: "Str. Atelierului 12", addressLocality: "Sibiu", addressCountry: "RO" });
		assert.deepEqual(data.openingHoursSpecification[0].dayOfWeek.length, DEMO_PROFILE.hours.days.length);
		const [first] = data.hasOfferCatalog.itemListElement;
		assert.deepEqual([first.itemOffered.name, first.priceSpecification.minPrice], ["Schimb ulei și filtre", 180]);
		assert.equal(data.priceRange, "de la 80 lei");
		assert.equal(data.potentialAction.target, `${url}#/programare`);
		assert.equal(structuredData(byPhone, url).potentialAction, undefined);
		const hidden = structuredData(without({ content: { showPrices: false } }), url);
		assert.ok(!hidden.priceRange && !JSON.stringify(hidden).includes("minPrice"));
	});

	test("a shop's name cannot leave the script or the attribute it is in", () => {
		const tags = headTags(without({ shop: { ...DEMO_PROFILE.shop, name: `</script><b "` } }), "https://garaj.example");
		assert.equal(tags.match(/<\/script>/g).length, 1);
		assert.ok(tags.includes("&lt;/script&gt;&lt;b &quot;"));
		JSON.parse(tags.match(/ld\+json">(.*)<\/script>/)[1]);
	});

	test("robots.txt leaves the page's own API open; the site map names the page", () => {
		assert.match(robotsTxt("https://garaj.example"), /^User-agent: \*\nDisallow: \/api\/shop\/\n\nSitemap: https:\/\/garaj\.example\/sitemap\.xml\n$/);
		assert.ok(sitemapXml("https://garaj.example").includes("<loc>https://garaj.example/service/</loc>"));
	});

	test("index.html has the places the Worker writes in, and every file it asks for", () => {
		const html = readFileSync(file("index.html"), "utf8");
		for (const place of ["<title>", '<meta name="description"', 'id="brand"', '<div id="home">']) assert.ok(html.includes(place), place);
		for (const [, path] of html.matchAll(/"\/service\/([^" ]+\.\w+)"/g)) assert.ok(existsSync(file(path)), path);
		for (const path of ["images/share.jpg", ...homeHtml(homeView(DEMO_PROFILE, { preview: true })).matchAll(/"\/service\/([^" ]+\.\w+)"/g).map(([, name]) => name)]) assert.ok(existsSync(file(path)), path);
	});

	test("the sent home stands where it stays: first, with the line about loading hidden after it", () => {
		assert.ok(readFileSync(file("index.html"), "utf8").includes('<div id="home"><p class="loading">'));
		assert.ok(readFileSync(new URL("../../cloudflare/worker/index.js", import.meta.url), "utf8").includes('home.prepend(`<div id="sent">'));
		assert.ok(readFileSync(file("style.css"), "utf8").includes("body[data-layout=home] #sent + .loading { display: none; }"));
	});
});

test("the services page finds a service by name or by what the car does", () => {
	const find = (text) => DEMO_PROFILE.services.filter((service) => answers(service, text)).map(({ id }) => id);
	assert.equal(find("").length, DEMO_PROFILE.services.length);
	assert.deepEqual(find("ULEI"), ["demo-oil", "demo-shocks"]);
	assert.ok(find("scârțâie").includes("demo-brakes"));
	assert.ok(find("volanul vibreaza").includes("demo-tires"));
	assert.deepEqual(find("elicopter"), []);
	const brakes = DEMO_PROFILE.services.find(({ id }) => id === "demo-brakes");
	assert.equal(answers(brakes, "frana").sign, "");
	assert.equal(answers(brakes, "pedala").sign, "Pedala coboară mai mult ca de obicei");
});
