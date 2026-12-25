// Draws the logo from its settings: the mark by geometry.js (the NC logo studio's file), the name from the outline below.

import { hex } from "./brand.js";

const { bounds, map, mark, text, where } = window.NCGeometry;

export const EDGE = 4.6; // the silver border on black; the mark is 100 tall
// MOTORS in Manrope 800, one capital tall, standing on y = 0, spaced as at the studio's -4.
const NAME = "M0.1764 0L0 0L0 -1L0.1694 -1L0.5 -0.3361L0.8306 -1L1 -1L1 0L0.8236 0L0.8236 -0.5972L0.5333 0L0.4667 0L0.1764 -0.5972L0.1764 0ZM1.5988 0.0208L1.5988 0.0208C1.4988 0.0208 1.4126 -0.0009 1.3401 -0.0444C1.2677 -0.088 1.2119 -0.1488 1.1728 -0.2271C1.1336 -0.3053 1.1141 -0.3963 1.1141 -0.5L1.1141 -0.5C1.1141 -0.6037 1.1336 -0.6947 1.1728 -0.7729C1.2119 -0.8512 1.2677 -0.912 1.3401 -0.9556C1.4126 -0.9991 1.4988 -1.0208 1.5988 -1.0208L1.5988 -1.0208C1.6988 -1.0208 1.785 -0.9991 1.8575 -0.9556C1.9299 -0.912 1.9857 -0.8512 2.0249 -0.7729C2.064 -0.6947 2.0835 -0.6037 2.0835 -0.5L2.0835 -0.5C2.0835 -0.3963 2.064 -0.3053 2.0249 -0.2271C1.9857 -0.1488 1.9299 -0.088 1.8575 -0.0444C1.785 -0.0009 1.6988 0.0208 1.5988 0.0208ZM1.5988 -0.1569L1.5988 -0.1569C1.6622 -0.156 1.715 -0.1697 1.7571 -0.1979C1.7993 -0.2262 1.8309 -0.2662 1.8519 -0.3181C1.873 -0.3699 1.8835 -0.4306 1.8835 -0.5L1.8835 -0.5C1.8835 -0.5694 1.873 -0.6296 1.8519 -0.6806C1.8309 -0.7315 1.7993 -0.7711 1.7571 -0.7993C1.715 -0.8275 1.6622 -0.8421 1.5988 -0.8431L1.5988 -0.8431C1.5354 -0.844 1.4826 -0.8303 1.4405 -0.8021C1.3983 -0.7738 1.3668 -0.7338 1.3457 -0.6819C1.3246 -0.6301 1.3141 -0.5694 1.3141 -0.5L1.3141 -0.5C1.3141 -0.4306 1.3246 -0.3704 1.3457 -0.3194C1.3668 -0.2685 1.3983 -0.2289 1.4405 -0.2007C1.4826 -0.1725 1.5354 -0.1579 1.5988 -0.1569ZM2.5907 0L2.4018 0L2.4018 -0.8236L2.0865 -0.8236L2.0865 -1L2.906 -1L2.906 -0.8236L2.5907 -0.8236L2.5907 0ZM3.4214 0.0208L3.4214 0.0208C3.3214 0.0208 3.2352 -0.0009 3.1628 -0.0444C3.0903 -0.088 3.0345 -0.1488 2.9954 -0.2271C2.9563 -0.3053 2.9367 -0.3963 2.9367 -0.5L2.9367 -0.5C2.9367 -0.6037 2.9563 -0.6947 2.9954 -0.7729C3.0345 -0.8512 3.0903 -0.912 3.1628 -0.9556C3.2352 -0.9991 3.3214 -1.0208 3.4214 -1.0208L3.4214 -1.0208C3.5214 -1.0208 3.6077 -0.9991 3.6801 -0.9556C3.7526 -0.912 3.8084 -0.8512 3.8475 -0.7729C3.8866 -0.6947 3.9062 -0.6037 3.9062 -0.5L3.9062 -0.5C3.9062 -0.3963 3.8866 -0.3053 3.8475 -0.2271C3.8084 -0.1488 3.7526 -0.088 3.6801 -0.0444C3.6077 -0.0009 3.5214 0.0208 3.4214 0.0208ZM3.4214 -0.1569L3.4214 -0.1569C3.4849 -0.156 3.5376 -0.1697 3.5798 -0.1979C3.6219 -0.2262 3.6535 -0.2662 3.6746 -0.3181C3.6956 -0.3699 3.7062 -0.4306 3.7062 -0.5L3.7062 -0.5C3.7062 -0.5694 3.6956 -0.6296 3.6746 -0.6806C3.6535 -0.7315 3.6219 -0.7711 3.5798 -0.7993C3.5376 -0.8275 3.4849 -0.8421 3.4214 -0.8431L3.4214 -0.8431C3.358 -0.844 3.3052 -0.8303 3.2631 -0.8021C3.221 -0.7738 3.1894 -0.7338 3.1683 -0.6819C3.1472 -0.6301 3.1367 -0.5694 3.1367 -0.5L3.1367 -0.5C3.1367 -0.4306 3.1472 -0.3704 3.1683 -0.3194C3.1894 -0.2685 3.221 -0.2289 3.2631 -0.2007C3.3052 -0.1725 3.358 -0.1579 3.4214 -0.1569ZM4.2091 0L4.0202 0L4.0202 -1L4.4425 -1C4.4522 -1 4.4653 -0.9997 4.4817 -0.999C4.4981 -0.9983 4.5128 -0.9968 4.5258 -0.9944L4.5258 -0.9944C4.5855 -0.9852 4.6345 -0.9655 4.6727 -0.9354C4.7109 -0.9053 4.739 -0.8675 4.757 -0.8219C4.7751 -0.7763 4.7841 -0.7255 4.7841 -0.6694L4.7841 -0.6694C4.7841 -0.5856 4.7633 -0.514 4.7216 -0.4545C4.68 -0.395 4.6147 -0.3583 4.5258 -0.3444L4.5258 -0.3444L4.4425 -0.3389L4.2091 -0.3389L4.2091 0ZM4.798 0L4.5841 0L4.3869 -0.4069L4.5814 -0.4444L4.798 0ZM4.2091 -0.8236L4.2091 -0.5153L4.4341 -0.5153C4.4439 -0.5153 4.4545 -0.5157 4.4661 -0.5167C4.4777 -0.5176 4.4883 -0.5194 4.498 -0.5222L4.498 -0.5222C4.5235 -0.5292 4.5432 -0.5409 4.557 -0.5573C4.5709 -0.5737 4.5805 -0.592 4.5859 -0.6122C4.5912 -0.6323 4.5939 -0.6514 4.5939 -0.6694L4.5939 -0.6694C4.5939 -0.6875 4.5912 -0.7066 4.5859 -0.7267C4.5805 -0.7469 4.5709 -0.7652 4.557 -0.7816C4.5432 -0.798 4.5235 -0.8097 4.498 -0.8167L4.498 -0.8167C4.4883 -0.8194 4.4777 -0.8213 4.4661 -0.8222C4.4545 -0.8231 4.4439 -0.8236 4.4341 -0.8236L4.4341 -0.8236L4.2091 -0.8236ZM5.3038 0.0208L5.3038 0.0208C5.2297 0.0208 5.1629 0.0078 5.1034 -0.0184C5.0439 -0.0446 4.9951 -0.0821 4.9569 -0.1309C4.9187 -0.1797 4.8945 -0.238 4.8843 -0.3056L4.8843 -0.3056L5.0816 -0.3347C5.0954 -0.2773 5.1241 -0.2331 5.1677 -0.2021C5.2112 -0.1711 5.2607 -0.1556 5.3163 -0.1556L5.3163 -0.1556C5.3473 -0.1556 5.3774 -0.1604 5.4066 -0.1701C5.4357 -0.1799 5.4597 -0.1942 5.4784 -0.2132C5.4972 -0.2322 5.5066 -0.2556 5.5066 -0.2833L5.5066 -0.2833C5.5066 -0.2935 5.5051 -0.3034 5.502 -0.3128C5.499 -0.3223 5.4941 -0.3312 5.4871 -0.3396C5.4802 -0.3479 5.4703 -0.3558 5.4576 -0.3632C5.4449 -0.3706 5.4288 -0.3773 5.4093 -0.3833L5.4093 -0.3833L5.1496 -0.4597C5.1302 -0.4653 5.1076 -0.4731 5.0819 -0.4833C5.0562 -0.4935 5.0313 -0.5081 5.0072 -0.5271C4.9832 -0.5461 4.9632 -0.5712 4.9472 -0.6024C4.9312 -0.6337 4.9232 -0.6731 4.9232 -0.7208L4.9232 -0.7208C4.9232 -0.788 4.9401 -0.8437 4.9739 -0.8882C5.0077 -0.9326 5.0529 -0.9657 5.1093 -0.9875C5.1658 -1.0093 5.2283 -1.0199 5.2968 -1.0194L5.2968 -1.0194C5.3658 -1.0185 5.4274 -1.0067 5.4816 -0.984C5.5357 -0.9613 5.5811 -0.9284 5.6177 -0.8851C5.6542 -0.8418 5.6806 -0.7889 5.6968 -0.7264L5.6968 -0.7264L5.4927 -0.6917C5.4853 -0.7241 5.4716 -0.7514 5.4517 -0.7736C5.4318 -0.7958 5.4081 -0.8127 5.3805 -0.8243C5.353 -0.8359 5.3241 -0.8421 5.2941 -0.8431L5.2941 -0.8431C5.2644 -0.844 5.2365 -0.8399 5.2104 -0.8309C5.1842 -0.8219 5.1629 -0.8088 5.1465 -0.7917C5.1301 -0.7745 5.1218 -0.7542 5.1218 -0.7306L5.1218 -0.7306C5.1218 -0.7088 5.1285 -0.6911 5.142 -0.6774C5.1554 -0.6638 5.1723 -0.6528 5.1927 -0.6444C5.213 -0.6361 5.2339 -0.6292 5.2552 -0.6236L5.2552 -0.6236L5.4288 -0.5764C5.4547 -0.5694 5.4834 -0.5603 5.5149 -0.549C5.5464 -0.5376 5.5766 -0.5219 5.6055 -0.5017C5.6344 -0.4816 5.6583 -0.4551 5.677 -0.4222C5.6958 -0.3894 5.7052 -0.3477 5.7052 -0.2972L5.7052 -0.2972C5.7052 -0.2435 5.6939 -0.1966 5.6715 -0.1566C5.649 -0.1166 5.6188 -0.0834 5.5809 -0.0573C5.5429 -0.0311 5.5 -0.0116 5.452 0.0014C5.4041 0.0144 5.3547 0.0208 5.3038 0.0208Z";
const LETTERS = [1, 2, 1, 2, 3, 1]; // outlines in each letter

const parse = (d) => [...d.matchAll(/([MLCZ])([^MLCZ]*)/g)].map(([, c, n]) => [c, ...(n.match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).map(Number)]);
const outlines = parse(NAME).reduce((all, c) => (c[0] === "M" ? all.push([c]) : all.at(-1).push(c), all), []);
const letters = LETTERS.map((n) => outlines.splice(0, n).flat());

/** The nut the opening holds, before the slant: its centre, its radius, and its turn (a corner up, or to the side).
 *  `snug` is its radius inside the silver border, which takes some of the opening. */
function nutIn({ at }) {
	if (at.head) {
		const { g, d, put, th } = at.head;
		const [x, y] = put(-d + g * 1.16, 0);
		return { x, y, r: g * 1.06, snug: g * 1.06 - EDGE * 0.8, turn: (th * 180) / Math.PI };
	}
	return { x: at.vx + at.open * 0.866, y: at.mid, r: at.open * 0.8, snug: at.open * 0.8 - EDGE * 0.8, turn: 30 };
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
// on: the ground it is made for. metal and steel are the silver border, shiny and flat.
export const VARIANTS = {
	silver: { name: "Pe negru", file: "Silver", ink: hex.orange, word: hex.steel, edge: "metal", on: hex.asphalt },
	orange: { name: "Pe hârtie", file: "Orange", ink: hex.orange, word: hex.asphalt, on: hex.paper },
	asphalt: { name: "Pe portocaliu", file: "Asphalt", ink: hex.asphalt, word: hex.asphalt, on: hex.orange },
	white: { name: "O culoare", file: "White", ink: "#FFFFFF", word: "#FFFFFF", on: hex.burnt },
	flat: { name: "Argintiu plat", file: "Silver-Flat", ink: hex.orange, word: hex.steel, edge: hex.steel, on: hex.asphalt },
};
export const METAL = [[0, "#F6F7F8"], [0.3, "#AFB4BA"], [0.52, "#F1F2F4"], [0.75, "#8D939A"], [1, "#DDE0E3"]].map(([at, color]) => `<stop offset="${String(at).replace("0.", ".")}" stop-color="${color}"/>`).join("");

const f = (n) => +n.toFixed(3);
let count = 0;

/** One form of the logo in one of its colours, as an SVG. `id` names the metal's gradient: the page has many logos. */
export function logoSvg(logo, form, variant, { id = `metal-${++count}`, attrs = "" } = {}) {
	const v = VARIANTS[variant];
	const e = v.edge ? EDGE : 0;
	const { mark: b, below, right } = logo.box;
	let [x0, y0, x1, y1] = [b.x - e, b.y - e, b.x + b.w + e, b.y + b.h + e];
	let word = "";
	if (form === "stacked") {
		[x0, x1, y1] = [Math.min(x0, below.x), Math.max(x1, below.x + below.w), below.y + below.h + e];
		word = `<path fill="${v.word}" d="${logo.d.below}"${e ? ` transform="translate(0 ${e})"` : ""}/>`;
	}
	if (form === "horizontal") {
		x1 = right.x + right.w + e;
		word = `<path fill="${v.word}" d="${logo.d.right}"${e ? ` transform="translate(${e} 0)"` : ""}/>`;
	}
	const paint = v.edge === "metal" ? `url(#${id})` : v.edge;
	const metal = v.edge === "metal" ? `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${METAL}</linearGradient></defs>` : "";
	const border = e ? `<path fill="${paint}" stroke="${paint}" stroke-width="${2 * e}" stroke-linejoin="round" d="${logo.d.mark}"/>` : "";
	return { w: x1 - x0, h: y1 - y0, src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(x0)} ${f(y0)} ${f(x1 - x0)} ${f(y1 - y0)}"${attrs && ` ${attrs}`}>${metal}${border}<path fill="${v.ink}" d="${logo.d.mark}"/>${word}</svg>` };
}
/** The same, as a file: its name and its content are those of the logo folder the shop already has. */
export const logoFile = (logo, form, variant) => ({ name: `NC-Motors-${FORMS[form].file}-${VARIANTS[variant].file}`, ...logoSvg(logo, form, variant, { id: "argint" }) });
