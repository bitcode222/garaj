// The makers that draw on a canvas, the same on screen and in the file: the poster, the service label and the photo cut.

import { hex, PHOTOS } from "./brand.js";
import { loadPhoto, newCanvas, save, toBlob } from "./files.js";
import { EDGE, METAL, VARIANTS } from "./logo.js";
import { cut, DEPTH, dice, nut } from "./shapes.js";
import { $, $$, between, draggable, fileButton, icon, onDo, onLogo, onSeg, seg, slider, state, toast } from "./ui.js";

const FACES = { sans: "Manrope", mono: '"IBM Plex Mono"' };
/** Drawing before the fonts are in would fall back to another face, for good. */
const fonts = Promise.all([document.fonts.load("800 20px Manrope", "Șț"), document.fonts.load("500 20px Manrope", "Șț"), document.fonts.load('500 20px "IBM Plex Mono"', "Șț")]);

/** One line of text, letter by letter so that the tracking (in em) is the same in every browser. Returns its width. */
function line(ctx, text, x, y, { size, weight = 800, face = "sans", track = weight === 800 ? -0.045 : 0, gap = weight === 800 ? 0.06 : 0, align = "left", dry = false }) {
	ctx.font = `${weight} ${size}px ${FACES[face]}`;
	const chars = [...text];
	let extra = 0;
	const at = chars.map((char, i) => {
		const place = ctx.measureText(chars.slice(0, i + 1).join("")).width - ctx.measureText(char).width + extra;
		extra += (track + (char === " " ? gap : 0)) * size;
		return place;
	});
	const width = ctx.measureText(text).width + extra - track * size;
	const from = align === "right" ? x - width : align === "center" ? x - width / 2 : x;
	if (!dry) chars.forEach((char, i) => ctx.fillText(char, from + at[i], y));
	return width;
}
/** Breaks the text into lines no wider than `room`; the line breaks typed in it stay. */
function wrap(ctx, text, room, style) {
	return text.split("\n").flatMap((part) =>
		part.split(/\s+/).filter(Boolean).reduce((rows, word) => {
			const longer = rows.length ? `${rows.at(-1)} ${word}` : word;
			if (rows.length && line(ctx, longer, 0, 0, { ...style, dry: true }) <= room) rows[rows.length - 1] = longer;
			else rows.push(word);
			return rows;
		}, []),
	);
}
/** The largest size, up to `most`, at which the text fits a box. Line breaks somebody typed are worth smaller letters, down to half: they hold if they can. */
function fit(ctx, text, room, tall, most, style) {
	const typed = text.trim().split("\n").length;
	const search = (least, same) => {
		for (let size = most; size > least; size *= 0.96) {
			const rows = wrap(ctx, text, room, { ...style, size });
			if (same && rows.length !== typed) continue;
			if (rows.length * size * style.line <= tall && rows.every((row) => line(ctx, row, 0, 0, { ...style, size, dry: true }) <= room)) return { size, rows };
		}
		return null;
	};
	const least = most * 0.2;
	return (typed > 1 && search(most / 2, true)) || search(least) || { size: least, rows: wrap(ctx, text, room, { ...style, size: least }) };
}

/** The logo at x, y, as wide as asked. Returns its height. */
export function paintLogo(ctx, form, variant, x, y, width) {
	const { d, box } = state.logo;
	const v = VARIANTS[variant];
	const e = v.edge ? EDGE : 0;
	const word = form === "stacked" ? box.below : form === "horizontal" ? box.right : null;
	const left = Math.min(box.mark.x - e, form === "stacked" ? word.x : Infinity);
	const right = Math.max(box.mark.x + box.mark.w + e, word ? word.x + word.w + (form === "horizontal" ? e : 0) : -Infinity);
	const bottom = Math.max(box.mark.y + box.mark.h + e, form === "stacked" ? word.y + word.h + e : -Infinity);
	const scale = width / (right - left);
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(scale, scale);
	ctx.translate(-left, e - box.mark.y);
	const mark = new Path2D(d.mark);
	if (e) {
		const metal = ctx.createLinearGradient(box.mark.x, box.mark.y, box.mark.x + box.mark.w, box.mark.y + box.mark.h);
		for (const [, at, color] of METAL.matchAll(/offset="([\d.]+)" stop-color="(#\w+)"/g)) metal.addColorStop(+at, color);
		Object.assign(ctx, { strokeStyle: v.edge === "metal" ? metal : v.edge, lineWidth: 2 * e, lineJoin: "round" });
		ctx.stroke(mark);
	}
	ctx.fillStyle = v.ink;
	ctx.fill(mark);
	if (word) {
		ctx.fillStyle = v.word;
		if (form === "stacked") ctx.translate(0, e);
		else ctx.translate(e, 0);
		ctx.fill(new Path2D(form === "stacked" ? d.below : d.right));
	}
	ctx.restore();
	return (bottom - box.mark.y + e) * scale;
}
/** A photo that covers a box, moved by `pan` (−1 to 1 each way) and enlarged by `zoom`. */
function cover(ctx, image, x, y, w, h, pan = [0, 0], zoom = 1) {
	const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight) * zoom;
	const [iw, ih] = [image.naturalWidth * scale, image.naturalHeight * scale];
	ctx.drawImage(image, x + ((w - iw) / 2) * (1 - pan[0]), y + ((h - ih) / 2) * (1 - pan[1]), iw, ih);
}
const photoPath = (id) => `/branding/images/${id}.webp`;
const strip = (name, ids, on, own) =>
	`<div class="strip" role="group" aria-label="${name}">${own ? `<label class="own">${icon("plus")}Poza ta<input type="file" accept="image/*" hidden></label>` : ""}${ids.map((id) => `<button type="button" data-photo="${id}" aria-pressed="${id === on}" aria-label="${PHOTOS[id][0]}"><img src="${photoPath(id)}" alt="" loading="lazy"></button>`).join("")}</div>`;
const press = (el, id) => $$("[data-photo]", el).forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.photo === id)));
/** The person's own picture stays on their computer: it is read here and never sent anywhere. */
function own(el, pick) {
	$(".own input", el)?.addEventListener("change", async ({ target }) => {
		const file = target.files[0];
		target.value = "";
		if (!file) return;
		try {
			pick(await loadPhoto(URL.createObjectURL(file)));
			press(el, null);
		} catch {
			toast("Poza nu se poate citi. Încearcă un JPG sau PNG.");
		}
	});
}

// ── the poster ─────────────────────────────────────────────────────────────
const FORMATS = { "4x5": ["4 : 5", 1080, 1350], "1x1": ["1 : 1", 1080, 1080], "9x16": ["9 : 16", 1080, 1920], a3: ["A3", 2339, 3307] };
const GROUNDS = {
	orange: { name: "Portocaliu", ground: hex.orange, text: hex.asphalt, small: hex.asphalt, art: hex.asphalt, logo: "asphalt" },
	dark: { name: "Asfalt", ground: hex.asphalt, text: hex.paper, small: hex.steel, art: hex.orange, logo: "silver" },
	paper: { name: "Hârtie", ground: hex.paper, text: hex.asphalt, small: hex.oxide, art: hex.orange, logo: "orange" },
};
async function drawPoster(canvas, now) {
	await fonts;
	const ctx = canvas.getContext("2d");
	const { width: W, height: H } = canvas;
	const c = GROUNDS[now.ground];
	const m = W * 0.06;
	ctx.fillStyle = c.ground;
	ctx.fillRect(0, 0, W, H);

	const top = m + paintLogo(ctx, "mark", c.logo, m, m, W * 0.15);
	ctx.fillStyle = c.small;
	now.small.split("\n").slice(0, 3).forEach((row, i) => line(ctx, row.trim(), W - m, m + W * (0.026 + i * 0.036), { size: W * 0.026, weight: 500, face: "mono", align: "right" }));

	// The art keeps the bottom, the title gets what is left above it.
	const artTop = H - Math.min(W * 0.62, H * 0.46);
	const lead = 1.12; // tighter, the tail of a g runs into the ă under it
	const { size, rows } = fit(ctx, now.title || " ", W - 2 * m, artTop - top - W * 0.13, W * 0.17, { weight: 800, line: lead });
	ctx.fillStyle = c.text;
	rows.forEach((row, i) => line(ctx, row, m - size * 0.035, top + W * 0.055 + size * (0.8 + i * lead), { size }));

	if (now.art === "mark") {
		const { d, box } = state.logo;
		const scale = (W * 1.32) / box.mark.w;
		ctx.save();
		ctx.translate(-W * 0.07, artTop + W * 0.02);
		ctx.scale(scale, scale);
		ctx.translate(-box.mark.x, -box.mark.y);
		const mark = new Path2D(d.mark);
		if (now.ground === "dark") {
			const metal = ctx.createLinearGradient(0, 0, box.mark.w * 0.8, box.mark.h);
			for (const [, at, color] of METAL.matchAll(/offset="([\d.]+)" stop-color="(#\w+)"/g)) metal.addColorStop(+at, color);
			Object.assign(ctx, { strokeStyle: metal, lineWidth: 3.2, lineJoin: "round" });
			ctx.stroke(mark);
		}
		ctx.fillStyle = c.art;
		ctx.fill(mark);
		ctx.restore();
	}
	if (now.art === "photo") {
		const h = H - artTop;
		ctx.save();
		ctx.translate(0, artTop);
		ctx.clip(new Path2D(cut(W, h, m + DEPTH * h)));
		cover(ctx, now.image ?? (await loadPhoto(photoPath(now.photo))), m, 0, W - m, h);
		ctx.restore();
	}
	if (now.art === "raster") {
		const roll = dice(11);
		const r = W * 0.0195;
		const dx = r * Math.sqrt(3);
		let shape = "";
		for (let row = 0, y = artTop; y < H + r; row++, y += r * 1.5)
			for (let x = row & 1 ? 0 : dx / 2; x < W + dx; x += dx) {
				const v = ((y - artTop) / (H - artTop)) * 1.25 + 0.26 * Math.sin((x / W) * 5.2) + (roll() - 0.5) * 0.3;
				if (v > 0.14) shape += nut(x, y, r * 0.95 * Math.min(1, v));
			}
		ctx.fillStyle = c.art;
		ctx.fill(new Path2D(shape));
	}
}

function poster(el) {
	const IDEAS = [
		["Ce se aude?", "Diagnoză"],
		["Frânele nu așteaptă.", "Frâne"],
		["Ulei curat, motor liniștit.", "Schimb de ulei"],
		["Vine iarna.\nAi anvelopele?", "Anvelope"],
		["Mașina e gata.\nTe așteptăm.", "Service auto"],
	].map(([title, service]) => ({ title, small: `${service}\nSibiu` }));
	const PICS = ["schimb-de-ulei", "anvelope", "filtru-de-ulei", "atelier", "gata-de-plecare", "dulap-de-scule"];
	const now = { ...IDEAS[0], ground: "orange", art: "mark", format: "4x5", photo: PICS[0], image: null };
	let idea = 0;
	el.innerHTML = `<div class="sheet"><canvas role="img" aria-label="Afișul tău"></canvas></div>
		<div class="card form">
			<label class="field">Titlu<textarea name="title" rows="2" maxlength="90">${now.title}</textarea></label>
			<label class="field">Sus, în dreapta<textarea name="small" rows="2" maxlength="80">${now.small}</textarea></label>
			<div><p class="label">Jos</p>${seg("art", "Jos", [["mark", "Semnul"], ["photo", "O poză"], ["raster", "Piulițe"]], now.art)}</div>
			<div data-pics hidden>${strip("Poza", PICS, now.photo, true)}</div>
			<div><p class="label">Fundal</p>${seg("ground", "Fundal", Object.entries(GROUNDS).map(([id, { name }]) => [id, name]), now.ground)}</div>
			<div><p class="label">Format</p>${seg("format", "Format", Object.entries(FORMATS).map(([id, [name]]) => [id, name]), now.format)}</div>
			<div class="files">${fileButton("idea", "Alt titlu", "mix")}${fileButton("png", "PNG")}</div>
		</div>`;
	const canvas = $("canvas", el);
	let drawing = Promise.resolve();
	// One drawing at a time: a photo still loading must not land on a newer poster.
	const paint = () =>
		(drawing = drawing.then(() => {
			const [, w, h] = FORMATS[now.format];
			Object.assign(canvas, { width: 1080, height: Math.round((1080 * h) / w) });
			return drawPoster(canvas, now);
		}).catch((error) => console.error(error)));
	el.addEventListener("input", ({ target }) => {
		if (!(target.name in now)) return;
		now[target.name] = target.value;
		paint();
	});
	for (const name of ["art", "ground", "format"])
		onSeg(el, name, (id) => {
			now[name] = id;
			$("[data-pics]", el).hidden = now.art !== "photo";
			paint();
		});
	el.addEventListener("click", ({ target }) => {
		const id = target.closest("[data-photo]")?.dataset.photo;
		if (!id) return;
		Object.assign(now, { photo: id, image: null });
		press(el, id);
		paint();
	});
	own(el, (image) => ((now.image = image), paint()));
	onDo(el, {
		idea: () => {
			Object.assign(now, IDEAS[++idea % IDEAS.length]);
			for (const name of ["title", "small"]) $(`[name=${name}]`, el).value = now[name];
			paint();
		},
		png: async () => {
			const [, w, h] = FORMATS[now.format];
			const full = newCanvas(w, h);
			await drawPoster(full, now);
			save(await toBlob(full), `NC-Motors-afis-${now.format}.png`);
		},
	});
	onLogo(paint);
}

// ── the label left in the car after a service ──────────────────────────────
const number = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ".");
const roDate = (iso) => iso.split("-").reverse().join(".");
const addYear = (iso, months) => {
	const [y, m, d] = iso.split("-").map(Number);
	const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate(); // 29 February has no pair every year
	return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
};
function sticker(el) {
	const today = new Date();
	const now = { plate: "SB 00 NCM", km: "124500", work: "Ulei și filtre", date: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`, every: "10000", months: "12" };
	el.innerHTML = `<div class="sheet"><canvas width="720" height="1040" role="img" aria-label="Eticheta de revizie"></canvas></div>
		<form class="card form">
			<div class="pair"><label class="field">Număr<input name="plate" value="${now.plate}" maxlength="12" autocomplete="off"></label><label class="field">Kilometri<input name="km" value="${now.km}" inputmode="numeric" maxlength="7" autocomplete="off"></label></div>
			<div class="pair"><label class="field">Lucrare<input name="work" value="${now.work}" maxlength="24" autocomplete="off"></label><label class="field">Data<input name="date" type="date" value="${now.date}"></label></div>
			<div><p class="label">Următoarea, peste</p>${seg("every", "Kilometri", [["10000", "10.000 km"], ["15000", "15.000 km"], ["30000", "30.000 km"]], now.every)}</div>
			<div><p class="label">sau peste</p>${seg("months", "Luni", [["6", "6 luni"], ["12", "1 an"], ["24", "2 ani"]], now.months)}</div>
			<div class="files">${fileButton("png", "PNG")}</div>
		</form>`;
	const canvas = $("canvas", el);
	const paint = async () => {
		await fonts;
		const ctx = canvas.getContext("2d");
		const [W, H, m] = [720, 1040, 48];
		const km = +now.km.replace(/\D/g, "");
		ctx.fillStyle = hex.asphalt;
		ctx.fillRect(0, 0, W, H);
		paintLogo(ctx, "horizontal", "flat", m, m, 420);
		const row = (label, value, y, size) => {
			ctx.fillStyle = hex.steel;
			line(ctx, label, m, y, { size: 24, weight: 500 });
			ctx.fillStyle = hex.paper;
			const room = W - 2 * m;
			const wide = line(ctx, value, 0, 0, { size, weight: 500, face: "mono", dry: true });
			line(ctx, value, m, y + size * 1.02, { size: size * Math.min(1, room / wide), weight: 500, face: "mono" });
		};
		row("Număr", now.plate.toUpperCase() || "—", 256, 72);
		row(`${now.work || "Lucrare"}, ${now.date ? roDate(now.date) : "—"}`, `${number(km)} km`, 398, 60);
		// The next one, on orange that opens like half a nut.
		const y = 520;
		ctx.fillStyle = hex.orange;
		ctx.fill(new Path2D(`M0 ${y + DEPTH * W}L${W / 4} ${y}H${(W * 3) / 4}L${W} ${y + DEPTH * W}V${H}H0Z`));
		ctx.fillStyle = hex.asphalt;
		line(ctx, "Ne vedem la", W / 2, 668, { size: 40, align: "center" });
		line(ctx, `${number(km + +now.every)} km`, W / 2, 790, { size: 88, weight: 500, face: "mono", align: "center", track: -0.05 });
		line(ctx, "sau pe", W / 2, 866, { size: 30, weight: 700, align: "center" });
		line(ctx, now.date ? roDate(addYear(now.date, +now.months)) : "—", W / 2, 958, { size: 68, weight: 500, face: "mono", align: "center", track: -0.03 });
	};
	el.addEventListener("input", ({ target }) => {
		if (target.name in now) (now[target.name] = target.value), paint();
	});
	$("form", el).addEventListener("submit", (event) => event.preventDefault());
	for (const name of ["every", "months"]) onSeg(el, name, (id) => ((now[name] = id), paint()));
	onDo(el, { png: async () => save(await toBlob(canvas), `NC-Motors-eticheta-${now.plate.replace(/\W+/g, "-")}.png`) });
	onLogo(paint);
}

// ── a photo cut by the brand's shape ───────────────────────────────────────
function cutout(el) {
	const PICS = ["schimb-de-ulei", "anvelope", "filtru-de-ulei", "dulap-de-scule", "atelier", "gata-de-plecare", "duba", "noaptea", "cheie-auto"];
	const SIDES = { right: "Dreapta", left: "Stânga", nut: "Piuliță" };
	const now = { photo: PICS[1], image: null, side: "right", at: 52, zoom: 100, pan: [0, 0], ground: "orange" };
	const [W, H] = [1600, 900];
	el.innerHTML = `<canvas width="${W}" height="${H}" tabindex="0" role="img" aria-label="Poza decupată. O muți cu mouse-ul sau cu săgețile."></canvas>${strip("Poza", PICS, now.photo, true)}
		<div class="set">${seg("side", "Deschiderea", Object.entries(SIDES), now.side)}${slider("at", "Tăietura", 25, 80, now.at, "%")}${slider("zoom", "Poza", 100, 250, now.zoom, "%")}<div class="files">${fileButton("jpg", "JPG")}</div></div>
		<div class="set" style="padding-top:0">${seg("ground", "Fundal", [["orange", "Portocaliu"], ["asphalt", "Asfalt"], ["paper", "Hârtie"], ["peach", "Piersică"]], now.ground)}</div>`;
	const canvas = $("canvas", el);
	const ctx = canvas.getContext("2d");
	let turn = 0;
	const paint = async () => {
		const mine = ++turn;
		const image = now.image ?? (await loadPhoto(photoPath(now.photo)));
		if (mine !== turn) return;
		const x = (now.at / 100) * W;
		ctx.fillStyle = hex[now.ground];
		ctx.fillRect(0, 0, W, H);
		ctx.save();
		if (now.side === "nut") {
			const r = H * (0.62 - now.at * 0.0026);
			ctx.clip(new Path2D(nut(W / 2, H / 2, r)));
			cover(ctx, image, W / 2 - r, H / 2 - r, 2 * r, 2 * r, now.pan, now.zoom / 100);
		} else {
			const shape = new Path2D();
			shape.addPath(new Path2D(cut(W, H, x)), now.side === "left" ? new DOMMatrix([-1, 0, 0, 1, W, 0]) : undefined);
			ctx.clip(shape);
			const from = x - DEPTH * H;
			cover(ctx, image, now.side === "left" ? 0 : from, 0, W - from, H, now.pan, now.zoom / 100);
		}
		ctx.restore();
	};
	draggable(canvas, (dx, dy) => {
		const reach = canvas.getBoundingClientRect().width * 0.3 * (now.zoom / 100);
		now.pan = [between(now.pan[0] + dx / reach, -1, 1), between(now.pan[1] + dy / reach, -1, 1)];
		paint();
	});
	el.addEventListener("input", ({ target }) => {
		if (target.name in now) (now[target.name] = +target.value), paint();
	});
	for (const name of ["side", "ground"]) onSeg(el, name, (id) => ((now[name] = id), paint()));
	el.addEventListener("click", ({ target }) => {
		const id = target.closest("[data-photo]")?.dataset.photo;
		if (!id) return;
		Object.assign(now, { photo: id, image: null, pan: [0, 0] });
		press(el, id);
		paint();
	});
	own(el, (image) => (Object.assign(now, { image, pan: [0, 0] }), paint()));
	onDo(el, { jpg: async () => save(await toBlob(canvas, "image/jpeg", 0.92), `NC-Motors-decupaj-${now.image ? "poza" : now.photo}.jpg`) });
	paint();
}

export const MAKERS = { poster, sticker, cutout };
