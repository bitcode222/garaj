// The bar on the web has no background (owner, 29 Dec 2026), so the logo, the schedule and the buttons each take the
// opposite of what passes under them: `data-over="dark"` while they stand on something dark (home.css draws both).
// The phone keeps its glass and needs none of this.

const wide = matchMedia("(min-width: 821px)");
const SIZE = 48;
const shades = new WeakMap();
const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

/** How light a photo is, as a small grid. Read once; null until it has loaded. */
function shadesOf(img) {
	if (!img.complete || !img.naturalWidth) return null;
	const known = shades.get(img);
	if (known?.src === img.currentSrc) return known.grid;
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = SIZE;
	const pen = canvas.getContext("2d", { willReadFrequently: true });
	pen.drawImage(img, 0, 0, SIZE, SIZE);
	const { data } = pen.getImageData(0, 0, SIZE, SIZE);
	const grid = Array.from({ length: SIZE * SIZE }, (_, i) => luma(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]));
	shades.set(img, { src: img.currentSrc, grid });
	return grid;
}

/** The light of the part of a photo (object-fit: cover) that is under `spot`. */
function photoLight(img, spot) {
	const grid = shadesOf(img);
	if (!grid) return null;
	const box = img.getBoundingClientRect();
	const scale = Math.max(box.width / img.naturalWidth, box.height / img.naturalHeight);
	const [px, py] = getComputedStyle(img).objectPosition.split(" ").map((part) => (part.endsWith("%") ? parseFloat(part) / 100 : 0.5));
	const [width, height] = [img.naturalWidth * scale, img.naturalHeight * scale];
	const cell = (at, start, spare, share, size) => Math.min(SIZE - 1, Math.max(0, Math.floor(((at - start - spare * share) / size) * SIZE)));
	const [x1, x2] = [spot.left, spot.right].map((x) => cell(x, box.left, box.width - width, px, width));
	const [y1, y2] = [spot.top, spot.bottom].map((y) => cell(y, box.top, box.height - height, py, height));
	let sum = 0;
	for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) sum += grid[y * SIZE + x];
	const light = sum / ((x2 - x1 + 1) * (y2 - y1 + 1));
	// The first photo and the two doors have a shade drawn over them.
	if (img.closest(".door")) return light * 0.65;
	if (img.closest(".chart")) return light * (1 - Math.max(0, (spot.top - box.top) / box.height - 0.44) * 1.5);
	return light;
}

function lightUnder(piece) {
	const spot = piece.getBoundingClientRect();
	for (const under of document.elementsFromPoint((spot.left + spot.right) / 2, (spot.top + spot.bottom) / 2)) {
		if (under.closest("header")) continue;
		if (under.tagName === "IMG") {
			const light = photoLight(under, spot);
			if (light !== null) return light;
			continue;
		}
		const [r, g, b, a = 1] = getComputedStyle(under).backgroundColor.match(/[\d.]+/g)?.map(Number) ?? [];
		if (a > 0.5) return luma(r, g, b);
	}
	return 255;
}

function paint() {
	if (!wide.matches) return;
	// The buttons turn together: a row in two colours looks broken.
	const buttons = [...document.querySelectorAll("header nav a:not(.keep)")];
	for (const group of [[document.querySelector("header .brand")], [document.querySelector("header .program")], buttons]) {
		const shown = group.filter((piece) => piece.offsetWidth);
		if (!shown.length) continue;
		const light = shown.reduce((sum, piece) => sum + lightUnder(piece), 0) / shown.length;
		// A little room between the two, so a grey photo does not make them blink.
		const dark = light < (shown[0].dataset.over ? 128 : 112);
		for (const piece of shown) {
			if (dark) piece.dataset.over = "dark";
			else delete piece.dataset.over;
		}
	}
}

let waiting = 0;
export function paintBar() {
	waiting ||= requestAnimationFrame(() => {
		waiting = 0;
		paint();
	});
}
addEventListener("scroll", paintBar, { passive: true });
addEventListener("resize", paintBar);
document.addEventListener("load", paintBar, true);
