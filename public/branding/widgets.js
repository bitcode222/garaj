// The guide's interactive cards, by the name in their data-w: fundament, logo, litere, culori, forme. What is drawn on a
// canvas (afiș, etichetă, decupaj) is in canvas.js, the logo's animation in motion.js.

import { COLORS, contrast, hex, ICONS, iconSvg, PHOTOS, readSettings, rgbOf, VOICE } from "./brand.js";
import { photoToJpg, save, svgToPng } from "./files.js";
import { EDGE, FORMS, logoFile, logoSvg, METAL, VARIANTS } from "./logo.js";
import { cut, paletteNuts, nut, PATTERN_COLORS, patternSvg, PATTERNS, ring } from "./shapes.js";
import { $, $$, between, copy, draggable, esc, fileButton, icon, inside, nutIcon, onDo, onLogo, onSeg, seg, setSeg, slider, state, toast, useLogo } from "./ui.js";

const colorOf = (id) => COLORS.find((color) => color.id === id);
const inkOn = (ground) => (contrast(ground, hex.asphalt) > contrast(ground, "#FFFFFF") ? hex.asphalt : "#FFFFFF");
export const saveSvg = (drawing, name) => save(drawing.src, `${name}.svg`, "image/svg+xml");
export const savePng = async (drawing, name, long) => save(await svgToPng(drawing, long), `${name}.png`);
const cmyk = (color) => color.cmyk.join(" ");

/** Two layers with half a nut between them; the nut rolls along with the pointer. */
function compare(el, label, start, layers) {
	el.innerHTML = `<div class="compare">${layers.map((layer) => `<div>${layer}</div>`).join("")}<button type="button" class="grip" role="slider" aria-label="${label}" aria-valuemin="0" aria-valuemax="100"><svg viewBox="-34 -34 68 68" aria-hidden="true"><path fill="${hex.orange}" stroke="#fff" stroke-width="3" fill-rule="evenodd" d="${ring(0, 0, 30, 30, 0.4)}"/></svg></button></div>`;
	const box = $(".compare", el);
	const grip = $(".grip", el);
	let x = start;
	const put = () => {
		const { width, height } = box.getBoundingClientRect();
		if (!width) return;
		const depth = (height * 0.433) / width;
		x = between(x, depth + 0.03, 1 + depth - 0.03);
		box.style.setProperty("--x", `${x * 100}%`);
		box.style.setProperty("--r", `${(x * width) / 0.55}deg`);
		grip.setAttribute("aria-valuenow", String(Math.round((x - depth) * 100)));
	};
	draggable(box, (dx, dy, event) => {
		const { left, width, height } = box.getBoundingClientRect();
		x = event ? (event.clientX - left + height * 0.433) / width : x + dx / width;
		put();
	}, { handle: grip, step: 24 });
	new ResizeObserver(put).observe(box);
}

export const WIDGETS = {
	keys(el) {
		const side = (id, title, text) => `<img src="/branding/images/${id}.webp" alt="${esc(PHOTOS[id][3])}" loading="lazy" draggable="false"><p><b>${title}</b>${text}</p>`;
		compare(el, "Cât se vede din fiecare poză", 0.62, [side("cheie-auto", "Cheia ta", "deschide mașina"), side("dulap-de-scule", "Cheia noastră", "o repară")]);
	},

	voice(el) {
		el.innerHTML = `<div role="tablist" aria-label="Situații">${VOICE.map(([name], i) => `<button type="button" role="tab" id="voice-${i}" aria-controls="voice" data-i="${i}">${name}</button>`).join("")}</div><div role="tabpanel" id="voice"></div>`;
		const show = (i) => {
			const [, stiff, ours] = VOICE[i];
			for (const tab of $$("[role=tab]", el)) {
				tab.setAttribute("aria-selected", String(+tab.dataset.i === i));
				tab.tabIndex = +tab.dataset.i === i ? 0 : -1;
			}
			$("#voice").setAttribute("aria-labelledby", `voice-${i}`);
			$("#voice").innerHTML = `<del>${stiff}</del><blockquote>${ours}</blockquote><div class="row"><small>Tutuim în reclame și mesaje. Dacă omul ne spune „dumneavoastră”, răspundem la fel.</small>${fileButton("copy", "Copiază", "copy")}</div>`;
		};
		el.addEventListener("click", ({ target }) => target.dataset.i && show(+target.dataset.i));
		el.addEventListener("keydown", (event) => {
			const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
			if (!step || !event.target.dataset.i) return;
			event.preventDefault();
			const next = (+event.target.dataset.i + step + VOICE.length) % VOICE.length;
			show(next);
			$(`#voice-${next}`).focus();
		});
		onDo(el, { copy: () => copy($("blockquote", el).textContent, "Mesaj copiat") });
		show(0);
	},

	viewer(el) {
		let form = "stacked";
		let variant = "silver";
		const NOTE = {
			actual: "Ales pe 25 decembrie 2026. În poze apare încă cel dinainte.",
			studio: "Adus din NC logo studio. Tot ghidul e redesenat cu el, în afară de poze.",
		};
		el.innerHTML = `<div class="which">${seg("pick", "Care logo", [["actual", "Actual"], ["studio", "Din studio…"]], state.pick)}<p></p></div>
			<div class="stage"></div>
			<div class="tools">${seg("form", "Forma", Object.entries(FORMS).map(([id, { name }]) => [id, name]), form)}${seg("variant", "Culoarea", Object.entries(VARIANTS).filter(([id]) => id !== "flat").map(([id, { name }]) => [id, name]), variant)}<div class="files"><button type="button" class="file" data-do="copy" aria-label="Copiază SVG-ul">${icon("copy")}</button>${fileButton("svg", "SVG")}${fileButton("png", "PNG")}</div></div>`;
		const paint = () => {
			const stage = $(".stage", el);
			stage.style.background = VARIANTS[variant].on;
			stage.innerHTML = logoSvg(state.logo, form, variant, { attrs: `role="img" aria-label="Logo NC Motors, ${FORMS[form].name}, ${VARIANTS[variant].name}"` }).src;
			$(".which p", el).textContent = NOTE[state.pick];
		};
		onSeg(el, "form", (id) => ((form = id), paint()));
		onSeg(el, "variant", (id) => ((variant = id), paint()));
		const ask = $("#paste");
		onSeg(el, "pick", (id) => {
			if (id === "studio") {
				setSeg(el, "pick", state.pick);
				$(".bad", ask).textContent = "";
				return ask.showModal();
			}
			useLogo(id);
			toast("Logo-ul actual, în tot ghidul");
		});
		$("form", ask).addEventListener("submit", (event) => {
			if (event.submitter?.value !== "use") return;
			const settings = readSettings($("textarea", ask).value);
			try {
				if (!settings) throw new Error("nothing to read");
				useLogo("studio", settings);
				toast("Logo-ul din studio, în tot ghidul");
			} catch {
				event.preventDefault();
				$(".bad", ask).textContent = "Nu găsesc setările. Copiază-le din studio cu „Copy settings”.";
			}
		});
		onDo(el, {
			copy: () => copy(logoFile(state.logo, form, variant).src, "Logo SVG copiat"),
			svg: () => saveSvg(logoFile(state.logo, form, variant), logoFile(state.logo, form, variant).name),
			png: () => savePng(logoFile(state.logo, form, variant), logoFile(state.logo, form, variant).name),
		});
		onLogo(() => (setSeg(el, "pick", state.pick), paint()));
	},

	means(el) {
		const PARTS = [
			["n", "N", "Urcă, coboară și urcă iar, dintr-o singură mișcare."],
			["link", "Puntea", "Leagă literele. E mânerul cheii."],
			["c", "Cheia", "C-ul e capul unei chei. Prinde piulița, iar de aici vine forma brandului."],
			["edge", "Marginea argintie", "Metal lustruit. O punem doar pe negru."],
			["slant", "Înclinarea", "N-ul împinge din primul picior, ca la pornire. Restul stă drept."],
		];
		let on = "n";
		el.innerHTML = `<div class="stage dark"></div><div class="card parts">${PARTS.map(([id, name, text]) => `<button type="button" data-part="${id}"><b>${name}</b><span>${text}</span></button>`).join("")}</div>`;
		const paint = () => {
			const { m, d, parts, k, box, nut: held, slant, tilt } = state.logo;
			const lean = `matrix(1 0 ${-k} 1 0 0)`;
			// A logo from the studio may lean as a whole; the shop's own leans only in the N's first stroke.
			const lit = on === "slant" ? !slant && parts.leg : parts[on];
			const [quiet, ink] = ["#393C40", (on === "slant" && slant) || on === "edge" ? hex.orange : "#393C40"];
			const x0 = box.mark.x;
			const degrees = (value, x, y, end) => `<text x="${x}" y="${y}" fill="#fff" font-family="IBM Plex Mono" font-size="8" text-anchor="${end}">${String(value).replace(".", ",")}°</text>`;
			const edgeAt = (y) => m.at.leg(y)[0];
			const guide = slant
				? `<g fill="none" stroke="${hex.steel}" stroke-width=".8"><path stroke-dasharray="3 2.4" d="${d.upright}"/><path d="M0 112V-14M${-k * 112} 112L${k * 14} -14" stroke="#fff"/></g>${degrees(slant, -k * 60 - 5, 122, "end")}`
				: `<g fill="none" stroke="#fff" stroke-width=".8"><path stroke-dasharray="3 2.4" d="M${edgeAt(100)} 112V-14"/><path d="M${edgeAt(112)} 112L${edgeAt(-14)} -14"/></g>${degrees(tilt, Math.max(edgeAt(100), edgeAt(-14)) + 4, -6, "start")}`;
			$(".stage", el).innerHTML = `<svg viewBox="${x0 - 14} -18 ${box.mark.w + 28} 146" role="img" aria-label="${PARTS.find(([id]) => id === on)[1]}">
				<defs><linearGradient id="means-metal" x1="0" y1="0" x2="1" y2="1">${METAL}</linearGradient>${lit ? `<clipPath id="means-part"><path transform="${lean}" d="${lit}"/></clipPath>` : ""}</defs>
				${on === "edge" ? `<path fill="url(#means-metal)" stroke="url(#means-metal)" stroke-width="${EDGE * 2}" stroke-linejoin="round" d="${d.mark}"/>` : ""}
				<path fill="${ink === quiet ? quiet : on === "edge" ? "#26282B" : ink}" d="${d.mark}"/>
				${lit ? `<g clip-path="url(#means-part)"><path fill="${hex.orange}" d="${d.mark}"/></g>` : ""}
				${on === "c" ? `<g transform="${lean}"><path fill="${hex.steel}" fill-rule="evenodd" d="${ring(held.x, held.y, held.r, held.turn)}"/></g>` : ""}
				${on === "slant" ? guide : ""}</svg>`;
			for (const button of $$("[data-part]", el)) button.setAttribute("aria-pressed", String(button.dataset.part === on));
		};
		el.addEventListener("click", ({ target }) => {
			const button = target.closest("[data-part]");
			if (button) (on = button.dataset.part), paint();
		});
		onLogo(paint);
	},

	space(el) {
		const chip = { w: 92, h: 22, x: 0, y: 0 };
		let zone;
		let view;
		el.innerHTML = `<svg role="img" aria-label="Logo-ul și spațiul liber din jurul lui"><g class="fixed"></g><g class="chip" tabindex="0" role="button" aria-label="Etichetă de mutat, cu săgețile sau cu mouse-ul"><rect width="${chip.w}" height="${chip.h}" fill="${hex.asphalt}"/><text x="${chip.w / 2}" y="15" fill="#fff" font-family="Manrope" font-weight="700" font-size="10.5" text-anchor="middle">Mută-mă</text></g></svg><p class="says" role="status"></p>`;
		const svg = $("svg", el);
		const check = () => {
			const near = chip.x < zone.x + zone.w && chip.x + chip.w > zone.x && chip.y < zone.y + zone.h && chip.y + chip.h > zone.y;
			$(".chip", el).setAttribute("transform", `translate(${chip.x} ${chip.y})`);
			$(".chip rect", el).setAttribute("fill", near ? hex.oxide : hex.asphalt);
			$(".zone", el)?.setAttribute("fill-opacity", near ? 0.22 : 0.07);
			$(".says", el).className = `says${near ? " no" : ""}`;
			$(".says", el).textContent = near ? "Prea aproape. Scoate eticheta din zona portocalie." : "E bine așa: semnul are loc.";
		};
		const move = (dx, dy) => {
			chip.x = between(chip.x + dx, view.x + 4, view.x + view.w - chip.w - 4);
			chip.y = between(chip.y + dy, view.y + 4, view.y + view.h - chip.h - 4);
			check();
		};
		draggable($(".chip", el), (dx, dy, event) => {
			const scale = event ? svg.getScreenCTM().a : 1;
			move(dx / scale, dy / scale);
		}, { step: 6 });
		onLogo((logo) => {
			const { mark, below } = logo.box;
			const { at } = logo.m;
			const X = at.open * 2;
			const box = { x: Math.min(mark.x, below.x), y: mark.y };
			box.w = Math.max(mark.x + mark.w, below.x + below.w) - box.x;
			box.h = below.y + below.h - box.y;
			zone = { x: box.x - X, y: box.y - X, w: box.w + 2 * X, h: box.h + 2 * X };
			const w = Math.max(zone.w + 60, (zone.h + 76) * (4 / 3));
			view = { w, h: w * 0.75, x: box.x + box.w / 2 - w / 2, y: box.y + box.h / 2 - (w * 0.75) / 2 };
			svg.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`);
			const cx = box.x + box.w / 2 - X / 2;
			const cy = box.y + box.h / 2 - X / 2;
			const [ax, ay] = logo.lean(at.head ? logo.nut.x : at.vx + at.open * 1.4, at.mid);
			$(".fixed", el).innerHTML = `<rect class="zone" x="${zone.x}" y="${zone.y}" width="${zone.w}" height="${zone.h}" fill="${hex.orange}" fill-opacity=".07" stroke="${hex.orange}" stroke-width=".8" stroke-dasharray="4 3"/>
				${[[cx, zone.y], [cx, box.y + box.h], [zone.x, cy], [box.x + box.w, cy]].map(([x, y]) => `<rect x="${x}" y="${y}" width="${X}" height="${X}" fill="${hex.orange}" fill-opacity=".24"/><text x="${x + X / 2}" y="${y + X / 2 + 4}" text-anchor="middle" font-family="IBM Plex Mono" font-size="11" fill="${hex.oxide}">X</text>`).join("")}
				<path fill="${hex.orange}" d="${logo.d.mark}"/><path fill="${hex.asphalt}" d="${logo.d.below}"/>
				<g stroke="${hex.oxide}" stroke-width="1"><path d="M${ax} ${ay - at.open}V${ay + at.open}M${ax - 3} ${ay - at.open}h6M${ax - 3} ${ay + at.open}h6"/></g><text x="${ax + 4}" y="${ay + 4}" font-family="IBM Plex Mono" font-size="11" fill="${hex.oxide}">X</text>`;
			Object.assign(chip, { x: view.x + 12, y: view.y + view.h - chip.h - 10 });
			check();
		});
	},

	size(el) {
		let form = "stacked";
		let width = 140;
		el.innerHTML = `<div class="stage"></div><p class="says" role="status"></p><div class="set">${seg("form", "Forma", Object.entries(FORMS).map(([id, { name }]) => [id, name]), form)}${slider("width", "Lățime pe ecran", 12, 260, width, " px")}</div>`;
		const paint = () => {
			const { min, mm } = FORMS[form];
			const drawing = logoSvg(state.logo, form, "orange", { attrs: `width="${width}" height="1"` });
			$(".stage", el).innerHTML = drawing.src.replace('height="1"', `height="${((width * drawing.h) / drawing.w).toFixed(2)}"`);
			const small = width < min;
			$(".says", el).className = `says${small ? " no" : ""}`;
			$(".says", el).textContent = small ? (form === "mark" ? `Prea mic. Simbolul începe de la ${min} px.` : `Prea mic: numele nu se mai citește. ${min} px e minimul.`) : `Se citește. Minimul e ${min} px pe ecran și ${mm} mm la tipar.`;
		};
		onSeg(el, "form", (id) => ((form = id), paint()));
		$("input", el).addEventListener("input", ({ target }) => ((width = +target.value), paint()));
		onLogo(paint);
	},

	files(el) {
		el.innerHTML = Object.entries(FORMS).map(([form, { name }]) => `<div class="fileset"><h3>${name}</h3><div>${Object.entries(VARIANTS).map(([id, v]) => `<figure><div class="stage" style="background:${v.on}" data-logo="${form} ${id}"></div><figcaption>${v.name}</figcaption><div class="files" data-form="${form}" data-variant="${id}">${fileButton("svg", "SVG")}${fileButton("png", "PNG")}</div></figure>`).join("")}</div></div>`).join("");
		const pick = (button) => logoFile(state.logo, button.parentElement.dataset.form, button.parentElement.dataset.variant);
		onDo(el, { svg: (button) => saveSvg(pick(button), pick(button).name), png: (button) => savePng(pick(button), pick(button).name) });
	},

	wrong(el) {
		// What is wrong, and how it is once repaired. The numbers are the style's: .w1 to .w8.
		const WRONG = [
			["Nu-l întinde.", "Proporțiile rămân.", "stacked", "orange"],
			["Nu-l roti.", "Stă drept, pe linia lui.", "stacked", "orange"],
			["Nu-i schimba culorile.", "Portocaliu și asfalt.", "stacked", "orange"],
			["Fără umbre și efecte.", "Plat, curat.", "stacked", "orange"],
			["Nu pe un fundal care îl înghite.", "Pe negru, cu margine argintie.", "stacked", "silver"],
			["Fără contur desenat.", "Pe hârtie stă fără margine.", "stacked", "orange"],
			["Nu lipi text de el.", "Lasă un X liber în jur.", "stacked", "orange"],
			["Nu direct pe o poză încărcată.", "Pune-l pe un fundal plin.", "stacked", "silver"],
		];
		el.innerHTML = WRONG.map(([no], i) => `<button type="button" class="wrong w${i + 1}" aria-pressed="false"><span class="stage"><span></span>${i === 6 ? "<em>Reduceri la frâne</em>" : ""}</span><small>${no}</small></button>`).join("");
		onLogo((logo) => {
			$$(".stage > span", el).forEach((spot, i) => {
				const [, , form, variant] = WRONG[i];
				const shown = i === 4 ? "orange" : i === 7 ? "white" : variant;
				const drawing = logoSvg(logo, form, shown);
				spot.innerHTML = i === 5 ? drawing.src.replace("<path fill", `<path class="edge" fill="none" stroke-linejoin="round" d="${logo.d.mark}"/><path fill`) : drawing.src.replace(/<path fill="(#[0-9A-F]+)" d/, '<path class="ink" fill="$1" d');
			});
		});
		el.addEventListener("click", ({ target }) => {
			const card = target.closest(".wrong");
			if (!card) return;
			const i = $$(".wrong", el).indexOf(card);
			const fixed = card.getAttribute("aria-pressed") !== "true";
			card.setAttribute("aria-pressed", String(fixed));
			$("small", card).textContent = WRONG[i][fixed ? 1 : 0];
			// Two of them need the other version of the logo, not only another ground.
			if (i === 4 || i === 7) $(".stage > span", card).innerHTML = logoSvg(state.logo, "stacked", fixed ? "silver" : i === 4 ? "orange" : "white").src;
		});
	},

	tester(el) {
		el.innerHTML = `<div class="say" contenteditable="plaintext-only" role="textbox" aria-label="Text de probă" spellcheck="false">Mașina e gata.<br>Te așteptăm.</div>
			<div class="set">${seg("weight", "Grosime", [["500", "Text 500"], ["700", "Buton 700"], ["800", "Titlu 800"]], "800")}${seg("ground", "Fundal", [["paper", "Hârtie"], ["dark", "Asfalt"], ["orange", "Portocaliu"]], "paper")}${slider("size", "Mărime", 18, 160, 92, " px")}${fileButton("copy", "CSS", "copy")}</div>
			<div class="glyphs">${[..."AĂÂBCDEFGHIÎJKLMNOPQRSȘTȚUVWXYZaăâbcdefghiîjklmnopqrsștțuvwxyz0123456789.,?!„”%"].map((c) => `<button type="button">${c}</button>`).join("")}</div>`;
		const say = $(".say", el);
		const style = { weight: "800", size: 92 };
		const css = () => {
			const title = style.weight === "800";
			return { fontWeight: style.weight, fontSize: `${style.size}px`, letterSpacing: title ? "-0.045em" : style.weight === "700" ? "-0.01em" : "0", wordSpacing: title ? "0.06em" : "0", lineHeight: title ? "1.12" : "1.45" };
		};
		const paint = () => Object.assign(say.style, css());
		onSeg(el, "weight", (id) => ((style.weight = id), paint()));
		onSeg(el, "ground", (id) => Object.assign(say.style, { paper: { background: "#FFFFFF", color: hex.asphalt }, dark: { background: hex.asphalt, color: hex.paper }, orange: { background: hex.orange, color: hex.asphalt } }[id]));
		$("input", el).addEventListener("input", ({ target }) => ((style.size = +target.value), paint()));
		if (say.contentEditable !== "plaintext-only") say.contentEditable = "true"; // Firefox before 136
		$(".glyphs", el).addEventListener("click", ({ target }) => target.type === "button" && copy(target.textContent, `${target.textContent} copiat`));
		onDo(el, { copy: () => copy(`font: ${style.weight} ${style.size}px/${css().lineHeight} "Manrope", sans-serif;\nletter-spacing: ${css().letterSpacing};${style.weight === "800" ? "\nword-spacing: 0.06em;" : ""}`, "CSS copiat") });
		if (innerWidth < 700) {
			const input = $("input", el);
			input.value = 52;
			input.dispatchEvent(new Event("input", { bubbles: true }));
		}
		paint();
	},

	styles(el) {
		const STYLES = [
			["Titlu mare", "Mașina e gata.", 800, 84, 1.12, "-0.045em"],
			["Titlu", "Spune-ne când apare zgomotul.", 800, 40, 1.12, "-0.045em"],
			["Subtitlu", "Îți arătăm ce am găsit", 700, 22, 1.3, "-0.02em"],
			["Text", "Verificăm mașina, îți arătăm ce am găsit și îți spunem cât costă. Începem lucrarea după ce ești de acord.", 500, 17, 1.5, "0"],
			["Buton", "Programează-te", 700, 16, 1.2, "-0.01em"],
			["Date", "SB 00 NCM   124.500 km   09:30", 500, 16, 1.4, "0", '"IBM Plex Mono", monospace'],
		];
		el.innerHTML = STYLES.map(([name, sample, weight, size, line, track, face = '"Manrope", sans-serif'], i) => `<button type="button" class="style-row" data-i="${i}"><small><b>${name}</b>${weight} · ${size} px · ${String(line).replace(".", ",")}</small><span style='font:${weight} min(${size}px, ${size > 30 ? 11 : 99}vw)/${line} ${face};letter-spacing:${track};white-space:pre-wrap${weight === 800 ? ";word-spacing:.06em" : ""}'>${sample}</span>${icon("copy")}</button>`).join("");
		el.addEventListener("click", ({ target }) => {
			const row = target.closest("[data-i]");
			if (!row) return;
			const [name, , weight, size, line, track, face = '"Manrope", sans-serif'] = STYLES[row.dataset.i];
			copy(`font: ${weight} ${size}px/${line} ${face};\nletter-spacing: ${track};`, `Stil copiat: ${name}`);
		});
	},

	letters(el) {
		const RULES = [
			[/[şţŞŢ]/g, (c) => ({ ş: "ș", ţ: "ț", Ş: "Ș", Ţ: "Ț" })[c], ["literă cu sedilă", "litere cu sedilă"]],
			[/["“](?=\S)([^"“”„]*)["”“]/g, (_, inside) => `„${inside}”`, ["pereche de ghilimele greșite", "perechi de ghilimele greșite"]],
			[/ {2,}/g, () => " ", ["spațiu dublu", "spații duble"]],
			[/ +(?=[,.;:!?])/g, () => "", ["spațiu înainte de punctuație", "spații înainte de punctuație"]],
		];
		const START_TEXT = 'Maşina ta e gata . Am înlocuit  plăcuţele şi am scris "atenţie la discuri" pe fişă.';
		el.innerHTML = `<div><label class="label" for="to-read">Textul tău</label><label class="field"><textarea id="to-read" spellcheck="false"></textarea></label></div><div><span class="label" role="status"></span><div class="read"></div><div class="row"><button type="button" class="go" data-do="fix">Repară și copiază</button></div></div>`;
		const field = $("textarea", el);
		field.value = START_TEXT;
		const paint = () => {
			const found = [];
			const marks = Array(field.value.length).fill(false);
			for (const [rule, , names] of RULES) {
				const hits = [...field.value.matchAll(rule)];
				if (hits.length) found.push(`${hits.length} ${names[hits.length === 1 ? 0 : 1]}`);
				for (const hit of hits) {
					if (names[0].startsWith("pereche")) marks[hit.index] = marks[hit.index + hit[0].length - 1] = true;
					else marks.fill(true, hit.index, hit.index + hit[0].length);
				}
			}
			let out = "";
			for (let i = 0; i < marks.length; i++) {
				if (marks[i] && !marks[i - 1]) out += "<mark>";
				out += esc(field.value[i]).replace(/ /g, marks[i] ? "·" : " ");
				if (marks[i] && !marks[i + 1]) out += "</mark>";
			}
			$(".read", el).innerHTML = out;
			$(".label[role]", el).textContent = !field.value.trim() ? "Scrie sau lipește un text" : found.length ? `De reparat: ${found.join(", ")}` : "Totul e scris corect";
		};
		field.addEventListener("input", paint);
		onDo(el, {
			fix: () => {
				field.value = RULES.reduce((text, [rule, change]) => text.replace(rule, change), field.value);
				paint();
				return copy(field.value, "Text reparat și copiat");
			},
		});
		paint();
	},

	palette(el) {
		let kind = "HEX";
		const SAY = { HEX: (c) => c.hex, RGB: (c) => rgbOf(c.hex).join(" "), CMYK: cmyk, CSS: (c) => `--nc-${c.id}: ${c.hex};` };
		const swatch = (c) => `<button type="button" data-id="${c.id}" style="--c:${c.hex};--t:${inkOn(c.hex)}"><span><b>${c.name}</b><small>${c.use}</small></span><code></code>${nutIcon}</button>`;
		el.innerHTML = `${seg("kind", "Formatul", Object.keys(SAY).map((id) => [id, id]), kind)}<div class="palette">${COLORS.slice(0, 3).map(swatch).join("")}</div><div class="palette rest">${COLORS.slice(3).map(swatch).join("")}</div>`;
		const paint = () => $$("[data-id][style]", el).forEach((button) => ($("code", button).textContent = SAY[kind](colorOf(button.dataset.id))));
		onSeg(el, "kind", (id) => ((kind = id), paint()));
		el.addEventListener("click", ({ target }) => {
			const color = colorOf(target.closest("[style][data-id]")?.dataset.id);
			if (color) copy(SAY[kind](color), `${color.name} copiat: ${SAY[kind](color)}`);
		});
		paint();
	},

	shares(el) {
		const r = 24;
		const dx = r * Math.sqrt(3);
		// A comb of twenty columns filled column by column, so that each colour stays together.
		const cells = paletteNuts().map((color, i) => [color, dx * (Math.floor(i / 5) + (i % 5 & 1 ? 1 : 0.5)), r * (1 + (i % 5) * 1.5)]);
		el.innerHTML = `<svg viewBox="0 0 ${dx * 20.5} ${r * 8}" role="img" aria-label="Proporția culorilor">${cells.map(([color, x, y]) => `<path data-id="${color.id}" fill="${color.hex}" d="${ring(x, y, r * 0.93, 30, 0.36)}" fill-rule="evenodd"${color.id === "paper" ? ' stroke="#DAD6CC" stroke-width="1.2"' : ""}/>`).join("")}</svg><div class="legend">${COLORS.map((c) => `<button type="button" data-id="${c.id}" style="--c:${c.hex}" aria-pressed="false">${c.name}<span>${c.share}%</span></button>`).join("")}</div><p>Portocaliul, asfaltul și hârtia ocupă 88 din 100. Restul sunt accente.</p>`;
		const rest = $("p", el).textContent;
		let kept = null;
		const light = (id) => {
			$("svg", el).classList.toggle("on", !!id);
			for (const path of $$("path", el)) path.classList.toggle("on", path.dataset.id === id);
			$("p", el).textContent = id ? `${colorOf(id).name}, ${colorOf(id).share}%. ${colorOf(id).use}` : rest;
		};
		el.addEventListener("pointerover", ({ target, pointerType }) => pointerType === "mouse" && light(target.dataset?.id ?? target.closest?.("[data-id]")?.dataset.id ?? kept));
		el.addEventListener("pointerleave", () => light(kept));
		el.addEventListener("click", ({ target }) => {
			const id = target.closest("[data-id]")?.dataset.id;
			if (!id) return;
			kept = kept === id ? null : id;
			for (const button of $$("button", el)) button.setAttribute("aria-pressed", String(button.dataset.id === kept));
			light(kept);
		});
	},

	contrast(el) {
		const pair = { ground: "paper", text: "orange" };
		const row = (name, label) => `<div><p class="label">${label}</p><div class="swatches" data-of="${name}">${COLORS.map((c) => `<button type="button" data-id="${c.id}" style="--c:${c.hex}" aria-label="${c.name}"></button>`).join("")}</div></div>`;
		el.innerHTML = `<div class="pairing"><output></output><div><h3></h3><p>Verificăm mașina, îți arătăm ce am găsit și îți spunem cât costă.</p></div></div><div class="card form">${row("text", "Text")}${row("ground", "Fundal")}<p class="says" role="status" style="border:0;padding:0"></p><div><p class="label"></p><div class="seg better"></div></div></div>`;
		const paint = () => {
			const [text, ground] = [colorOf(pair.text), colorOf(pair.ground)];
			const ratio = contrast(text.hex, ground.hex);
			const enough = ratio >= 4.5 ? "all" : ratio >= 3 ? "large" : "none";
			Object.assign($(".pairing", el).style, { background: ground.hex, color: text.hex });
			$("output", el).textContent = `${ratio.toFixed(2).replace(".", ",")} : 1`;
			$("h3", el).textContent = `${text.name} pe ${inside(ground.name)}`;
			$(".says", el).className = `says${enough === "none" ? " no" : ""}`;
			$(".says", el).textContent = { all: "Merge pentru orice text.", large: "Merge doar la titluri, de la 24 px în sus.", none: "Nu se citește. Alege altă pereche." }[enough];
			const good = COLORS.filter((c) => contrast(c.hex, ground.hex) >= 4.5).sort((a, b) => contrast(b.hex, ground.hex) - contrast(a.hex, ground.hex));
			$$(".label", el)[2].textContent = `Text bun pe ${inside(ground.name)}`;
			$(".better", el).innerHTML = good.length ? good.map((c) => `<button type="button" data-better="${c.id}">${c.name}</button>`).join("") : "<small>Niciuna din paletă. Folosește alb.</small>";
			for (const button of $$(".swatches button", el)) button.setAttribute("aria-pressed", String(pair[button.closest("[data-of]").dataset.of] === button.dataset.id));
		};
		el.addEventListener("click", ({ target }) => {
			if (target.dataset.better) pair.text = target.dataset.better;
			else if (target.dataset.id) pair[target.closest("[data-of]").dataset.of] = target.dataset.id;
			else return;
			paint();
		});
		paint();
	},

	print(el) {
		const strip = (key, word) => `<div class="inks">${COLORS.map((c) => `<span style="--c:${c[key]}"></span>`).join("")}</div><p>${word}</p>`;
		compare(el, "Cât se vede din ecran și din tipar", 0.66, [strip("hex", "Pe ecran"), strip("print", "La tipar")]);
		el.insertAdjacentHTML("beforeend", `<div class="numbers">${COLORS.map((c) => `<button type="button" data-id="${c.id}" style="--c:${c.hex};--p:${c.print}"><i></i><span>${c.name}<code>C${c.cmyk[0]} M${c.cmyk[1]} Y${c.cmyk[2]} K${c.cmyk[3]}</code></span></button>`).join("")}</div>`);
		el.addEventListener("click", ({ target }) => {
			const color = colorOf(target.closest("[data-id]")?.dataset.id);
			if (color) copy(cmyk(color), `${color.name} copiat: CMYK ${cmyk(color)}`);
		});
	},

	shape(el) {
		const CLIP = "clip-path: polygon(60% 0, 100% 0, 100% 100%, 60% 100%, calc(60% - 43.3cqh) 75%, calc(60% - 43.3cqh) 25%);\n/* pe părinte: container-type: size; */";
		el.innerHTML = `<div class="stage dark"><div class="view"><svg aria-hidden="true"></svg></div><div class="set">${slider("near", "Apropie-te de C", 0, 100, 0, "%")}</div></div><div class="card uses"><i></i><i></i><div class="files">${fileButton("svg", "SVG")}${fileButton("css", "clip-path", "copy")}</div></div>`;
		const svg = $("svg", el);
		let near = 0;
		const place = () => {
			const { mark } = state.logo.box;
			const { x, y } = state.logo.nut;
			const { open } = state.logo.m.at;
			const { width, height } = svg.getBoundingClientRect();
			const shape = width / (height || 1);
			// From the whole mark to the opening, along a scale that feels even.
			const [far, close] = [Math.max((mark.w + 60) / shape, 178), open * 2.5];
			const h = far * (close / far) ** near;
			const t = (far - h) / (far - close);
			const [nx, ny] = state.logo.lean(x, y);
			const [cx, cy] = [mark.x + mark.w / 2 + (nx - open * 0.1 - mark.x - mark.w / 2) * t, 62 + (ny + h * 0.09 * t - 62) * t];
			svg.setAttribute("viewBox", `${cx - (h * shape) / 2} ${cy - h / 2} ${h * shape} ${h}`);
			$(".hint", svg).style.opacity = between((near - 0.72) * 5, 0, 1);
		};
		const draw = ({ d, k, nut: held, m }) => {
			const r = m.at.head ? held.r / 1.06 : m.at.open;
			svg.innerHTML = `<path fill="${hex.orange}" d="${d.mark}"/><g class="hint" transform="matrix(1 0 ${-k} 1 0 0)"><path fill="none" stroke="#fff" stroke-width=".35" stroke-dasharray="1.2 .9" d="${nut(held.x, held.y, r, held.turn)}"/><path fill="#fff" fill-rule="evenodd" d="${ring(held.x, held.y, r * 0.8, held.turn)}"/></g>`;
			place();
		};
		$("input", el).addEventListener("input", ({ target }) => ((near = target.value / 100), place()));
		onDo(el, { svg: () => save(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900"><path fill="${hex.orange}" d="${cut(1600, 900, 960)}"/></svg>`, "NC-Motors-Deschiderea.svg", "image/svg+xml"), css: () => copy(CLIP, "clip-path copiat") });
		new ResizeObserver(place).observe(svg);
		onLogo(draw);
	},

	patterns(el) {
		const now = { kind: "raster", colors: "dark", size: 30, seed: 5 };
		el.innerHTML = `<div class="stage"></div><div class="set">${seg("kind", "Modelul", Object.entries(PATTERNS).map(([id, { name }]) => [id, name]), now.kind)}${seg("colors", "Culorile", Object.entries(PATTERN_COLORS).map(([id, { name }]) => [id, name]), now.colors)}${slider("size", "Mărime", 0, 100, now.size, "%")}<div class="files">${fileButton("mix", "Amestecă", "mix")}${fileButton("svg", "SVG")}${fileButton("png", "PNG")}</div></div>`;
		const make = () => patternSvg(now.kind, now.colors, now.size / 100, now.seed);
		const paint = () => ($(".stage", el).innerHTML = make().src.replace("<svg ", '<svg preserveAspectRatio="xMidYMid slice" role="img" aria-label="Model" '));
		const name = () => `NC-Motors-${PATTERNS[now.kind].name.replace("ț", "t")}-${now.seed}`;
		onSeg(el, "kind", (id) => ((now.kind = id), paint()));
		onSeg(el, "colors", (id) => ((now.colors = id), paint()));
		$("input", el).addEventListener("input", ({ target }) => ((now.size = +target.value), paint()));
		onDo(el, { mix: () => ((now.seed = 1 + Math.floor(Math.random() * 9999)), paint()), svg: () => saveSvg(make(), name()), png: () => savePng(make(), name(), 3200) });
		paint();
	},

	icons(el) {
		el.innerHTML = ICONS.map(([id, name, body]) => `<button type="button" data-id="${id}">${iconSvg(body)}${name}</button>`).join("");
		el.addEventListener("click", ({ target }) => {
			const found = ICONS.find(([id]) => id === target.closest("[data-id]")?.dataset.id);
			if (found) copy(iconSvg(found[2]), `Pictogramă copiată: ${found[1]}`);
		});
	},

	subjects(el) {
		const SUBJECTS = [
			["Omul", "La lucru, nu la pozat. Fața se vede doar dacă a fost de acord.", ["jacheta", "schimb-de-ulei"]],
			["Mâinile", "Aproape, cu scula și piesa în cadru. Aici se vede priceperea.", ["anvelope", "cheie-auto", "card-client"]],
			["Obiectul", "O singură piesă, pe un fundal liniștit. Uzura se vede.", ["filtru-de-ulei", "dulap-de-scule", "piese-vechi"]],
		];
		el.innerHTML = SUBJECTS.map(([name, text, photos]) => `<div class="subject"><button type="button" class="pic" aria-label="Altă poză: ${name}">${photos.map((id, i) => `<img src="/branding/images/${id}.webp" alt="${esc(PHOTOS[id][3])}" loading="lazy"${i ? "" : ' class="on"'}>`).join("")}<span class="dots">${photos.map((_, i) => `<i${i ? "" : ' class="on"'}></i>`).join("")}</span></button><h3>${name}</h3><p>${text}</p></div>`).join("");
		el.addEventListener("click", ({ target }) => {
			const pic = target.closest(".pic");
			if (!pic) return;
			const photos = $$("img", pic);
			const next = (photos.findIndex((photo) => photo.classList.contains("on")) + 1) % photos.length;
			for (const group of [photos, $$("i", pic)]) group.forEach((item, i) => item.classList.toggle("on", i === next));
		});
	},

	looks(el) {
		const LOOKS = {
			natural: ["Naturală", "Pentru site, rețele și albume. Doar lumină și încadrare, fără filtre."],
			"under-text": ["Sub text", "Pentru afișe și antete. Partea cu textul se închide la culoare, restul rămâne."],
			"two-tone": ["Duotonă", "Asfalt și portocaliu. Pentru fundaluri și când pozele nu se potrivesc între ele."],
		};
		const id = "schimb-de-ulei";
		let look = "natural";
		el.innerHTML = `<div class="pic"><img src="/branding/images/${id}.webp" alt="${esc(PHOTOS[id][3])}" loading="lazy"><b>Uleiul curat face liniște.</b></div><div class="set">${seg("look", "Felul pozei", Object.entries(LOOKS).map(([key, [name]]) => [key, name]), look)}<p></p>${fileButton("jpg", "JPG")}</div>`;
		const paint = () => {
			$(".pic", el).className = `pic ${look}`;
			$(".set p", el).textContent = LOOKS[look][1];
		};
		onSeg(el, "look", (key) => ((look = key), paint()));
		// The same three looks on the pixels: a canvas filter does not work everywhere.
		const bake = (ctx, { width, height }) => {
			if (look === "under-text") {
				const shade = ctx.createLinearGradient(0, 0, width, 0);
				for (const [at, alpha] of [[0.08, 0.92], [0.46, 0.6], [1, 0.12]]) shade.addColorStop(at, `rgba(23,24,26,${alpha})`);
				ctx.fillStyle = shade;
				ctx.fillRect(0, 0, width, height);
			}
			if (look === "two-tone") duotone(ctx, width, height);
		};
		onDo(el, { jpg: async () => save(await photoToJpg(`/branding/images/${id}.webp`, bake), `NC-Motors-${id}-${look}.jpg`) });
		paint();
	},
};

// The numbers of the page's #duotone filter.
const TONES = [[0.07, 0.55, 1, 1], [0.07, 0.16, 0.4, 0.86], [0.08, 0.02, 0.09, 0.74]];
export function duotone(ctx, width, height) {
	const data = ctx.getImageData(0, 0, width, height);
	const p = data.data;
	const table = TONES.map((tone) => Uint8ClampedArray.from({ length: 256 }, (_, v) => {
		const at = (v / 255) * 3;
		const i = Math.min(2, Math.floor(at));
		return 255 * (tone[i] + (tone[i + 1] - tone[i]) * (at - i));
	}));
	for (let i = 0; i < p.length; i += 4) {
		const grey = Math.round(0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2]);
		for (let c = 0; c < 3; c++) p[i + c] = table[c][grey];
	}
	ctx.putImageData(data, 0, 0);
}
