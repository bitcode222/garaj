import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { runInThisContext } from "node:vm";
import { CAMPAIGNS, COLORS, contrast, FIRST, hex, LOGOS, PHOTOS, readSettings } from "../features/branding/brand.js";

const file = (path) => new URL(`../../public/branding/${path}`, import.meta.url);
const source = (path) => readFileSync(new URL(`../features/branding/${path}`, import.meta.url), "utf8");
const page = source("guide.jsx");

/** Width and height of a WebP picture, from its header. */
function sizeOf(webp) {
	const kind = webp.toString("latin1", 12, 16);
	if (kind === "VP8X") return [webp.readUIntLE(24, 3) + 1, webp.readUIntLE(27, 3) + 1];
	if (kind === "VP8L") return [(webp.readUInt32LE(21) & 0x3fff) + 1, ((webp.readUInt32LE(21) >> 14) & 0x3fff) + 1];
	return [webp.readUInt16LE(26) & 0x3fff, webp.readUInt16LE(28) & 0x3fff];
}

/** The guide's logo.js, which draws with geometry.js: the studio's file, made for a page. */
function drawing() {
	globalThis.window ??= globalThis;
	if (!globalThis.NCGeometry) runInThisContext(source("geometry.js"));
	return import("../features/branding/logo.js");
}

describe("the brand guide's files", () => {
	test("every photo is there, in the size the page keeps for it", () => {
		for (const [id, [name, width, height, alt]] of Object.entries(PHOTOS)) {
			assert.deepEqual(sizeOf(readFileSync(file(`images/${id}.webp`))), [width, height], id);
			assert.ok(name && alt, id);
		}
		const known = Object.keys(PHOTOS).map((id) => `${id}.webp`);
		assert.deepEqual(readdirSync(file("images")).filter((name) => !known.includes(name)), []);
	});

	test("the photo walls ask only for photos that exist, each once", () => {
		const asked = [...page.matchAll(/data-photos="([^"]+)"/g)].flatMap(([, ids]) => ids.split(/,? /));
		assert.deepEqual(asked.filter((id) => !PHOTOS[id] && !CAMPAIGNS[id]), []);
		for (const id of Object.keys(CAMPAIGNS)) assert.ok(asked.includes(id), id);
		assert.equal(new Set(asked).size, asked.length);
	});

	test("both campaign designs have a JPG preview and the original double-size PNG", () => {
		assert.deepEqual(Object.keys(CAMPAIGNS), ["revizie-mini", "programari-online"]);
		for (const [id, [name, width, height, alt]] of Object.entries(CAMPAIGNS)) {
			const jpg = readFileSync(file(`campanii/${id}.jpg`));
			const png = readFileSync(file(`campanii/${id}.png`));
			assert.ok(name && alt);
			assert.equal(jpg.readUInt16BE(), 0xffd8, id);
			assert.equal(png.toString("ascii", 1, 4), "PNG", id);
			assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width * 2, height * 2], id);
		}
	});

	test("the fonts of the kit are there", () => {
		const [, list] = source("app.js").match(/const FONTS = \[([^\]]+)\]/);
		const names = [...list.matchAll(/"([^"]+)"/g)].map(([, name]) => name);
		assert.equal(names.length, 6);
		for (const name of names) assert.ok(existsSync(file(`fonts/${name}`)), name);
	});
});

describe("the brand's colours", () => {
	test("a hundred nuts, one for each percent", () => {
		assert.equal(COLORS.reduce((sum, { share }) => sum + share, 0), 100);
	});

	test("what the guide says about contrast is so", () => {
		assert.match(page, /portocaliul are doar 2,9 : 1/);
		assert.equal(contrast(hex.orange, hex.paper).toFixed(1), "2.9");
		assert.ok(contrast(hex.oxide, hex.paper) >= 4.5, "text and links on paper");
		assert.ok(contrast(hex.asphalt, hex.orange) >= 4.5, "text on orange");
	});
});

describe("the logo", () => {
	test("settings copied from the studio, by its versions", () => {
		assert.deepEqual(readSettings("NC logo settings (v7): {}"), LOGOS.actual);
		assert.deepEqual(readSettings('NC logo settings (v6): {"nEnd":10,"linkH":28.5,"font":"Montserrat","track":28,"bg":"#FFFFFF"}'), LOGOS.actual);
		assert.deepEqual(readSettings('NC logo settings (v5): {"nEnd":50,"nDrop":12,"gap":9,"hOpen":40,"hBack":37.5,"hRound":81}'), readSettings("NC logo settings (v6): {}"));
		assert.deepEqual([8.5, 0, 3], ["nTilt", "nDrop", "gap"].map((key) => readSettings("NC logo settings (v5): {}")[key]));
		assert.equal(readSettings('NC logo settings (v5): {"nRound":true}').nRound, true);
		assert.equal(readSettings("NC logo settings (v4): {}").nTilt, 7);
		assert.deepEqual([9, 0, "wrench"], ["slant", "nTilt", "cForm"].map((key) => readSettings('NC logo settings (v3): {"nRound":true}')[key]));
		assert.equal(readSettings("NC logo settings (v2): {}").hTilt, 13);
		assert.equal(readSettings('NC logo settings: {"stroke":33.5}').cForm, "letter");
		assert.equal(readSettings("salut"), null);
		assert.equal(readSettings('{"other":1}'), null);
	});

	test("every form in every colour is drawn, from the studio's first settings too", async () => {
		const { drawLogo, FORMS, logoFile, VARIANTS } = await drawing();
		for (const settings of [...Object.values(LOGOS), FIRST]) {
			const logo = drawLogo(settings);
			const files = Object.keys(FORMS).flatMap((form) => Object.keys(VARIANTS).map((variant) => logoFile(logo, form, variant)));
			assert.equal(new Set(files.map(({ name }) => name)).size, 15);
			for (const { name, src, w, h } of files) {
				assert.ok(w > h && h > 90, name);
				assert.doesNotMatch(src, /NaN|undefined|Infinity/, name);
				assert.doesNotMatch(src, /stroke/, `${name}: the logo never has a border`);
			}
		}
	});

	test("the app and the public page have the same one", async () => {
		const { d } = (await drawing()).drawLogo(LOGOS.actual);
		for (const place of ["components/shell/logo.jsx", "app/icon.svg"]) {
			assert.ok(readFileSync(new URL(`../${place}`, import.meta.url), "utf8").includes(d.mark), `src/${place} has another logo`);
		}
		for (const name of ["icon", "logo", "logo-dark", "mark"]) {
			const svg = readFileSync(new URL(`../../public/service/brand/${name}.svg`, import.meta.url), "utf8");
			assert.ok(svg.includes(d.mark) && !svg.includes("stroke"), `public/service/brand/${name}.svg has another logo, or a border`);
		}
		assert.ok(readFileSync(new URL("../components/shell/logo.jsx", import.meta.url), "utf8").includes(d.below), "MOTORS under the sidebar's mark is another one");
	});
});
