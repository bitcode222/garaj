// The brand's own shapes: the nut, half of it as a cut, the three patterns made of them, and the art that opens each
// chapter (its square crop is the chapter's picture in the menu).

import { COLORS, hex } from "./brand.js";
import { logoSvg } from "./logo.js";

const f = (n) => +n.toFixed(2);
const points = (x, y, r, turn = 30) => Array.from({ length: 6 }, (_, i) => ((i * 60 + turn) * Math.PI) / 180).map((a) => [x + r * Math.cos(a), y + r * Math.sin(a)]);
/** A six-sided nut; `turn` 30 stands on a corner, 0 on a side. */
export const nut = (x, y, r, turn) => `M${points(x, y, r, turn).map((p) => p.map(f).join(" ")).join("L")}Z`;
/** The same with its round hole, for fill-rule evenodd. */
export const ring = (x, y, r, turn, hole = 0.46) => `${nut(x, y, r, turn)}M${f(x + r * hole)} ${f(y)}A${f(r * hole)} ${f(r * hole)} 0 1 0 ${f(x - r * hole)} ${f(y)}A${f(r * hole)} ${f(r * hole)} 0 1 0 ${f(x + r * hole)} ${f(y)}Z`;

/** How deep half a nut goes into what it cuts: 0.433 of its height. */
export const DEPTH = Math.sqrt(3) / 4;
/** What is left of a w × h area when half a nut opens to the right, its two ends at x. */
export const cut = (w, h, x) => `M${f(x)} 0L${f(x - DEPTH * h)} ${f(h / 4)}V${f((h * 3) / 4)}L${f(x)} ${f(h)}H${f(w)}V0Z`;
const bracket = (x, h) => `M${f(x)} 0L${f(x - DEPTH * h)} ${f(h / 4)}V${f((h * 3) / 4)}L${f(x)} ${f(h)}`;

// The same numbers for the same seed, so a pattern comes back as it was (mulberry32).
export function dice(seed) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
function* honeycomb(w, h, r) {
	const dx = r * Math.sqrt(3);
	for (let row = -1, y = -r * 1.5; y < h + r * 2; row++, y = row * r * 1.5) for (let x = row & 1 ? -dx / 2 : 0; x < w + dx; x += dx) yield [x, y];
}

export const PATTERNS = {
	nuts: { name: "Piulițe", draw: nuts },
	lines: { name: "Linii", draw: lines },
	raster: { name: "Raster", draw: raster },
};
export const PATTERN_COLORS = {
	dark: { name: "Pe asfalt", ground: hex.asphalt, main: hex.orange, quiet: "#2B2D30" },
	orange: { name: "Pe portocaliu", ground: hex.orange, main: hex.asphalt, quiet: "#E64B00" },
	paper: { name: "Pe hârtie", ground: hex.paper, main: hex.orange, quiet: "#EBE6DC" },
};

// size: 0 to 1, small to large.
function nuts(w, h, size, seed, c) {
	const r = 22 + size * 70;
	const roll = dice(seed);
	let quiet = "";
	let main = "";
	for (const [x, y] of honeycomb(w, h, r)) {
		const v = roll();
		if (v < 0.13) main += v < 0.05 ? nut(x, y, r * 0.86) : ring(x, y, r * 0.86);
		else quiet += v < 0.62 ? ring(x, y, r * 0.86) : nut(x, y, r * 0.86);
	}
	return `<path fill="${c.quiet}" fill-rule="evenodd" d="${quiet}"/><path fill="${c.main}" fill-rule="evenodd" d="${main}"/>`;
}
function lines(w, h, size, seed, c) {
	const step = 16 + size * 74;
	const roll = dice(seed);
	const from = Math.floor(roll() * 6);
	let quiet = "";
	let main = "";
	for (let i = 0, x = -step; x < w + DEPTH * h + step; i++, x += step) (i + from) % 6 < 2 ? (main += bracket(x, h)) : (quiet += bracket(x, h));
	const width = f(step * 0.42);
	return `<path fill="none" stroke="${c.quiet}" stroke-width="${width}" d="${quiet}"/><path fill="none" stroke="${c.main}" stroke-width="${width}" d="${main}"/>`;
}
function raster(w, h, size, seed, c) {
	const r = 6 + size * 20;
	const roll = dice(seed);
	const angle = roll() * Math.PI * 2;
	const bend = 0.4 + roll() * 0.9;
	const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
	let main = "";
	for (const [x, y] of honeycomb(w, h, r)) {
		const u = ((x / w - 0.5) * ux + (y / h - 0.5) * uy) * 1.35;
		const v = 0.5 + u + 0.16 * Math.sin((x / w) * 6 * bend + seed) * Math.cos((y / h) * 5 * bend) + (roll() - 0.5) * 0.12;
		if (v > 0.1) main += nut(x, y, r * 0.94 * Math.min(1, v));
	}
	return `<path fill="${c.main}" d="${main}"/>`;
}

/** One pattern as an SVG. */
export function patternSvg(kind, colors, size, seed, w = 1600, h = 1000) {
	const c = PATTERN_COLORS[colors];
	return { w, h, src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${c.ground}"/>${PATTERNS[kind].draw(w, h, size, seed, c)}</svg>` };
}

// ── the chapters' art, on a 1072 × 280 strip ───────────────────────────────
const W = 1072;
const H = 280;
const photo = (name, x, y, w, h, extra = "") => `<image href="/branding/images/${name}.webp" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"${extra}/>`;
export const ART = {
	introducere: { crop: "772 0 280 280", draw: () => fade() },
	fundament: {
		crop: "700 0 280 280",
		draw: () => {
			const hair = `<g stroke="#4A4D51" stroke-width="1"><path d="M840 0V280M560 140H1072"/><path d="${nut(840, 140, 118)}${nut(840, 140, 118, 0)}" fill="none"/><circle cx="840" cy="140" r="118" fill="none"/></g>`;
			return `${hair}<path fill="${hex.orange}" fill-rule="evenodd" d="${ring(840, 140, 84)}"/>`;
		},
	},
	logo: {
		crop: "646 -40 360 360",
		draw: (logo) => {
			const mark = logoSvg(logo, "mark", "silver");
			const w = 330;
			const h = (w * mark.h) / mark.w;
			return mark.src.replace("<svg ", `<svg x="${826 - w / 2}" y="${140 - h / 2}" width="${w}" height="${h}" `);
		},
	},
	tipografie: {
		crop: "690 0 280 280",
		draw: () => `<g font-family="Manrope" font-weight="800" font-size="268" text-anchor="middle"><text x="830" y="206" fill="${hex.orange}">Ș</text><text x="830" y="206" fill="#F7F4EE">S</text></g>`,
	},
	culoare: {
		crop: "724 0 280 280",
		draw: () => {
			const order = ["asphalt", "burnt", "peach", "orange", "paper", "apricot", "oxide", "steel"];
			const r = 58;
			const dx = r * Math.sqrt(3);
			return [[-1, 0], [0, 0], [1, 0], [-1.5, 1], [-0.5, 1], [0.5, 1], [1.5, 1], [0, 2]]
				.map(([x, y], i) => `<path d="${nut(864 + x * dx, 53 + y * r * 1.5, r * 0.95)}" fill="${hex[order[i]]}"${order[i] === "asphalt" ? ' stroke="#4A4D51" stroke-width="1.5"' : ""}/>`)
				.join("");
		},
	},
	deschiderea: { crop: "640 0 280 280", draw: () => `<path fill="${hex.orange}" d="${cut(W, H, 860)}"/><g fill="none" stroke="${hex.orange}" stroke-width="3">${[1, 2, 3, 4, 5].map((i) => `<path d="${bracket(860 - i * 22, H)}" opacity="${1 - i * 0.16}"/>`).join("")}</g>` },
	imagini: {
		crop: "744 0 280 280",
		draw: () => `<clipPath id="art-imagini"><path d="${cut(W, H, 740)}"/></clipPath><g clip-path="url(#art-imagini)">${photo("schimb-de-ulei", 600, -40, 540, 360, ' filter="url(#duotone)"')}</g>`,
	},
	aplicatii: { crop: "742 0 280 280", draw: () => `<clipPath id="art-aplicatii"><path d="${cut(W, H, 700)}"/></clipPath><g clip-path="url(#art-aplicatii)">${photo("duba", 540, -40, 560, 373)}</g>` },
	descarcari: {
		crop: "752 0 280 280",
		draw: () => {
			const roll = dice(24);
			let main = "";
			let quiet = "";
			for (let i = 0; i < 13; i++) {
				const n = 2 + Math.floor(roll() * 6);
				for (let j = 0; j < n; j++) j === n - 1 || roll() > 0.45 ? (main += nut(600 + i * 38, 12 + j * 38 + (i & 1 ? 19 : 0), 20, 0)) : (quiet += nut(600 + i * 38, 12 + j * 38 + (i & 1 ? 19 : 0), 20, 0));
			}
			return `<path fill="#3A3C40" d="${quiet}"/><path fill="${hex.orange}" d="${main}"/>`;
		},
	},
};
/** Nuts that grow towards the right: the guide's ground texture. */
export function fade(w = W, h = H, r = 15, from = 0.42) {
	const roll = dice(7);
	let d = "";
	for (const [x, y] of honeycomb(w, h, r)) {
		const v = (x / w - from) / (1 - from) + (y / h - 0.5) * 0.3 + (roll() - 0.5) * 0.35;
		if (v > 0.12) d += nut(x, y, r * 0.92 * Math.min(1, v));
	}
	return `<path fill="${hex.orange}" d="${d}"/>`;
}

/** A chapter's art: the whole strip, or its square crop for the menu. */
export const artSvg = (id, logo, square) =>
	`<svg viewBox="${square ? ART[id].crop : `0 0 ${W} ${H}`}" preserveAspectRatio="${square ? "xMidYMid" : "xMaxYMid"} slice" aria-hidden="true">${ART[id].draw(logo).replaceAll("art-", square ? "menu-" : "art-")}</svg>`;
export const paletteNuts = () => COLORS.flatMap((color) => Array(color.share).fill(color));
