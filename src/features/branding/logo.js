// Draws the logo from its settings: the mark by geometry.js (the NC logo studio's file), the name from the outline below.

import { hex } from "./brand.js";

const { bounds, map, mark, text, where } = window.NCGeometry;

// MOTORS in Montserrat Bold, one capital tall, standing on y = 0, spaced as at the studio's -4.
const NAME = "M0.3357 0L0.1186 0L0.1186 -1L0.31 -1L0.7357 -0.2943L0.6343 -0.2943L1.0529 -1L1.2429 -1L1.2457 0L1.0286 0L1.0271 -0.6671L1.0671 -0.6671L0.7329 -0.1057L0.6286 -0.1057L0.2871 -0.6671L0.3357 -0.6671L0.3357 0ZM1.9438 0.0171L1.9438 0.0171C1.8647 0.0171 1.7916 0.0043 1.7245 -0.0214C1.6573 -0.0471 1.5992 -0.0833 1.5502 -0.13C1.5012 -0.1767 1.4631 -0.2314 1.4359 -0.2943C1.4088 -0.3571 1.3952 -0.4257 1.3952 -0.5L1.3952 -0.5C1.3952 -0.5743 1.4088 -0.6429 1.4359 -0.7057C1.4631 -0.7686 1.5014 -0.8233 1.5509 -0.87C1.6004 -0.9167 1.6585 -0.9529 1.7252 -0.9786C1.7919 -1.0043 1.8642 -1.0171 1.9423 -1.0171L1.9423 -1.0171C2.0214 -1.0171 2.094 -1.0043 2.1602 -0.9786C2.2264 -0.9529 2.284 -0.9167 2.3331 -0.87C2.3821 -0.8233 2.4204 -0.7688 2.4481 -0.7064C2.4757 -0.644 2.4895 -0.5752 2.4895 -0.5L2.4895 -0.5C2.4895 -0.4257 2.4757 -0.3569 2.4481 -0.2936C2.4204 -0.2302 2.3821 -0.1755 2.3331 -0.1293C2.284 -0.0831 2.2264 -0.0471 2.1602 -0.0214C2.094 0.0043 2.0219 0.0171 1.9438 0.0171ZM1.9423 -0.18L1.9423 -0.18C1.9871 -0.18 2.0283 -0.1876 2.0659 -0.2029C2.1035 -0.2181 2.1366 -0.24 2.1652 -0.2686C2.1938 -0.2971 2.2159 -0.331 2.2316 -0.37C2.2473 -0.409 2.2552 -0.4524 2.2552 -0.5L2.2552 -0.5C2.2552 -0.5476 2.2473 -0.591 2.2316 -0.63C2.2159 -0.669 2.194 -0.7029 2.1659 -0.7314C2.1378 -0.76 2.1047 -0.7819 2.0666 -0.7971C2.0285 -0.8124 1.9871 -0.82 1.9423 -0.82L1.9423 -0.82C1.8976 -0.82 1.8564 -0.8124 1.8188 -0.7971C1.7812 -0.7819 1.7481 -0.76 1.7195 -0.7314C1.6909 -0.7029 1.6688 -0.669 1.6531 -0.63C1.6373 -0.591 1.6295 -0.5476 1.6295 -0.5L1.6295 -0.5C1.6295 -0.4533 1.6373 -0.4102 1.6531 -0.3707C1.6688 -0.3312 1.6907 -0.2971 1.7188 -0.2686C1.7469 -0.24 1.78 -0.2181 1.8181 -0.2029C1.8562 -0.1876 1.8976 -0.18 1.9423 -0.18ZM3.0775 0L2.8461 0L2.8461 -0.8114L2.5261 -0.8114L2.5261 -1L3.3975 -1L3.3975 -0.8114L3.0775 -0.8114L3.0775 0ZM3.9827 0.0171L3.9827 0.0171C3.9037 0.0171 3.8306 0.0043 3.7635 -0.0214C3.6963 -0.0471 3.6382 -0.0833 3.5892 -0.13C3.5401 -0.1767 3.502 -0.2314 3.4749 -0.2943C3.4477 -0.3571 3.4342 -0.4257 3.4342 -0.5L3.4342 -0.5C3.4342 -0.5743 3.4477 -0.6429 3.4749 -0.7057C3.502 -0.7686 3.5404 -0.8233 3.5899 -0.87C3.6394 -0.9167 3.6975 -0.9529 3.7642 -0.9786C3.8308 -1.0043 3.9032 -1.0171 3.9813 -1.0171L3.9813 -1.0171C4.0604 -1.0171 4.133 -1.0043 4.1992 -0.9786C4.2654 -0.9529 4.323 -0.9167 4.372 -0.87C4.4211 -0.8233 4.4594 -0.7688 4.487 -0.7064C4.5146 -0.644 4.5285 -0.5752 4.5285 -0.5L4.5285 -0.5C4.5285 -0.4257 4.5146 -0.3569 4.487 -0.2936C4.4594 -0.2302 4.4211 -0.1755 4.372 -0.1293C4.323 -0.0831 4.2654 -0.0471 4.1992 -0.0214C4.133 0.0043 4.0608 0.0171 3.9827 0.0171ZM3.9813 -0.18L3.9813 -0.18C4.0261 -0.18 4.0673 -0.1876 4.1049 -0.2029C4.1425 -0.2181 4.1756 -0.24 4.2042 -0.2686C4.2327 -0.2971 4.2549 -0.331 4.2706 -0.37C4.2863 -0.409 4.2942 -0.4524 4.2942 -0.5L4.2942 -0.5C4.2942 -0.5476 4.2863 -0.591 4.2706 -0.63C4.2549 -0.669 4.233 -0.7029 4.2049 -0.7314C4.1768 -0.76 4.1437 -0.7819 4.1056 -0.7971C4.0675 -0.8124 4.0261 -0.82 3.9813 -0.82L3.9813 -0.82C3.9366 -0.82 3.8954 -0.8124 3.8577 -0.7971C3.8201 -0.7819 3.787 -0.76 3.7585 -0.7314C3.7299 -0.7029 3.7077 -0.669 3.692 -0.63C3.6763 -0.591 3.6685 -0.5476 3.6685 -0.5L3.6685 -0.5C3.6685 -0.4533 3.6763 -0.4102 3.692 -0.3707C3.7077 -0.3312 3.7296 -0.2971 3.7577 -0.2686C3.7858 -0.24 3.8189 -0.2181 3.857 -0.2029C3.8951 -0.1876 3.9366 -0.18 3.9813 -0.18ZM4.9094 0L4.6779 0L4.6779 -1L5.1051 -1C5.2441 -1 5.3522 -0.9679 5.4294 -0.9036C5.5065 -0.8393 5.5451 -0.7505 5.5451 -0.6371L5.5451 -0.6371C5.5451 -0.5629 5.5275 -0.4988 5.4922 -0.445C5.457 -0.3912 5.407 -0.35 5.3422 -0.3214C5.2775 -0.2929 5.2003 -0.2786 5.1108 -0.2786L5.1108 -0.2786L4.8065 -0.2786L4.9094 -0.38L4.9094 0ZM5.5637 0L5.3137 0L5.0637 -0.3629L5.3108 -0.3629L5.5637 0ZM4.9094 -0.9214L4.9094 -0.3543L4.8065 -0.4629L5.0979 -0.4629C5.1694 -0.4629 5.2227 -0.4783 5.2579 -0.5093C5.2932 -0.5402 5.3108 -0.5829 5.3108 -0.6371L5.3108 -0.6371C5.3108 -0.6924 5.2932 -0.7352 5.2579 -0.7657C5.2227 -0.7962 5.1694 -0.8114 5.0979 -0.8114L5.0979 -0.8114L4.8065 -0.8114L4.9094 -0.9214ZM6.0317 0.0171L6.0317 0.0171C5.9517 0.0171 5.875 0.0064 5.8017 -0.015C5.7284 -0.0364 5.6693 -0.0643 5.6246 -0.0986L5.6246 -0.0986L5.7031 -0.2729C5.746 -0.2424 5.7967 -0.2174 5.8553 -0.1979C5.9139 -0.1783 5.9731 -0.1686 6.0331 -0.1686L6.0331 -0.1686C6.0789 -0.1686 6.1158 -0.1731 6.1439 -0.1821C6.172 -0.1912 6.1927 -0.2038 6.206 -0.22C6.2193 -0.2362 6.226 -0.2548 6.226 -0.2757L6.226 -0.2757C6.226 -0.3024 6.2155 -0.3236 6.1946 -0.3393C6.1736 -0.355 6.146 -0.3679 6.1117 -0.3779C6.0774 -0.3879 6.0396 -0.3974 5.9981 -0.4064C5.9567 -0.4155 5.9153 -0.4267 5.8739 -0.44C5.8324 -0.4533 5.7946 -0.4705 5.7603 -0.4914C5.726 -0.5124 5.6981 -0.54 5.6767 -0.5743C5.6553 -0.6086 5.6446 -0.6524 5.6446 -0.7057L5.6446 -0.7057C5.6446 -0.7629 5.66 -0.815 5.691 -0.8621C5.722 -0.9093 5.7686 -0.9469 5.831 -0.975C5.8934 -1.0031 5.9717 -1.0171 6.066 -1.0171L6.066 -1.0171C6.1289 -1.0171 6.1908 -1.0098 6.2517 -0.995C6.3127 -0.9802 6.3665 -0.9581 6.4131 -0.9286L6.4131 -0.9286L6.3417 -0.7529C6.295 -0.7795 6.2484 -0.7993 6.2017 -0.8121C6.155 -0.825 6.1093 -0.8314 6.0646 -0.8314L6.0646 -0.8314C6.0198 -0.8314 5.9831 -0.8262 5.9546 -0.8157C5.926 -0.8052 5.9055 -0.7917 5.8931 -0.775C5.8808 -0.7583 5.8746 -0.739 5.8746 -0.7171L5.8746 -0.7171C5.8746 -0.6914 5.885 -0.6707 5.906 -0.655C5.927 -0.6393 5.9546 -0.6267 5.9889 -0.6171C6.0231 -0.6076 6.061 -0.5981 6.1024 -0.5886C6.1439 -0.579 6.1853 -0.5681 6.2267 -0.5557C6.2681 -0.5433 6.306 -0.5267 6.3403 -0.5057C6.3746 -0.4848 6.4024 -0.4571 6.4239 -0.4229C6.4453 -0.3886 6.456 -0.3452 6.456 -0.2929L6.456 -0.2929C6.456 -0.2367 6.4403 -0.1852 6.4089 -0.1386C6.3774 -0.0919 6.3305 -0.0543 6.2681 -0.0257C6.2058 0.0029 6.127 0.0171 6.0317 0.0171Z";
const LETTERS = [1, 2, 1, 2, 3, 1]; // outlines in each letter

const parse = (d) => [...d.matchAll(/([MLCZ])([^MLCZ]*)/g)].map(([, c, n]) => [c, ...(n.match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).map(Number)]);
const outlines = parse(NAME).reduce((all, c) => (c[0] === "M" ? all.push([c]) : all.at(-1).push(c), all), []);
const letters = LETTERS.map((n) => outlines.splice(0, n).flat());

/** The nut the opening holds, before the slant: its centre, its radius, and its turn (a corner up, or to the side). */
function nutIn({ at }) {
	if (at.head) {
		const { g, d, put, th } = at.head;
		const [x, y] = put(-d + g * 1.16, 0);
		return { x, y, r: g * 1.06, turn: (th * 180) / Math.PI };
	}
	return { x: at.vx + at.open * 0.866, y: at.mid, r: at.open * 0.8, turn: 30 };
}

/** Everything the guide needs of one logo: its outlines as they stand on the page, and the measures behind them. */
export function drawLogo(settings) {
	const m = mark(settings);
	const k = Math.tan((settings.slant * Math.PI) / 180);
	const lean = (x, y) => [x - k * y, y];
	const name = letters.map((letter, i) => map(letter, (x, y) => [x + (i * (settings.track + 4) * 0.62) / 100, y]));
	const box = bounds(name.flat());
	const size = m.width / box.w; // under the mark, the name is as wide as the mark
	const base = Math.max(100, m.bot) + settings.wGap + size;
	const slanted = settings.wSlant ? lean : (x, y) => [x - k * 100, y];
	const shape = map(m.path, lean);
	const below = name.map((letter) => map(letter, (x, y) => slanted((x - box.x) * size, base + y * size)));
	const right = map(name.flat(), (x, y) => slanted(m.width + 5.5 + (x - box.x) * 26, 63 + y * 26));
	const [n, c, link] = where("ink", m.at).solid;
	return {
		m,
		k,
		lean,
		slant: settings.slant,
		tilt: settings.nTilt,
		nut: nutIn(m),
		// the areas of the two letters, of the bridge and of the N's first stroke, before the slant
		parts: { n, c, link, leg: where("nTilt", m.at).solid[0] },
		d: { mark: text(shape), below: text(below.flat()), right: text(right), upright: text(m.path), letters: below.map(text) },
		box: { mark: bounds(shape), below: bounds(below.flat()), right: bounds(right) },
	};
}

export const FORMS = {
	stacked: { name: "Cu nume", file: "Stacked", min: 64, mm: 18 },
	horizontal: { name: "Orizontal", file: "Horizontal", min: 96, mm: 25 },
	mark: { name: "Simbol", file: "Mark", min: 24, mm: 8 },
};
// on: the ground it is made for. The logo never has a border (owner, 31 Dec 2026): on orange it is peach with MOTORS in white, on anything else orange.
export const LIGHT = hex.peach;
export const VARIANTS = {
	black: { name: "Pe negru", file: "On-Black", ink: hex.orange, word: "#FFFFFF", on: hex.asphalt },
	paper: { name: "Pe hârtie", file: "Orange", ink: hex.orange, word: hex.asphalt, on: hex.paper },
	orange: { name: "Pe portocaliu", file: "On-Orange", ink: LIGHT, word: "#FFFFFF", on: hex.orange },
	white: { name: "O culoare", file: "White", ink: "#FFFFFF", word: "#FFFFFF", on: hex.asphalt },
	asphalt: { name: "O culoare, închis", file: "Asphalt", ink: hex.asphalt, word: hex.asphalt, on: hex.paper },
};

const f = (n) => +n.toFixed(3);

/** One form of the logo in one of its colours, as an SVG. */
export function logoSvg(logo, form, variant, { attrs = "" } = {}) {
	const v = VARIANTS[variant];
	const { mark: b, below, right } = logo.box;
	let [x0, x1, y1] = [b.x, b.x + b.w, b.y + b.h];
	let word = "";
	if (form === "stacked") {
		[x0, x1, y1] = [Math.min(x0, below.x), Math.max(x1, below.x + below.w), below.y + below.h];
		word = `<path fill="${v.word}" d="${logo.d.below}"/>`;
	}
	if (form === "horizontal") {
		x1 = right.x + right.w;
		word = `<path fill="${v.word}" d="${logo.d.right}"/>`;
	}
	return { w: x1 - x0, h: y1 - b.y, src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(x0)} ${f(b.y)} ${f(x1 - x0)} ${f(y1 - b.y)}"${attrs && ` ${attrs}`}><path fill="${v.ink}" d="${logo.d.mark}"/>${word}</svg>` };
}
/** The same, as a file: its name and its content are those of the logo folder the shop already has. */
export const logoFile = (logo, form, variant) => ({ name: `NC-Motors-${FORMS[form].file}-${VARIANTS[variant].file}`, ...logoSvg(logo, form, variant) });
