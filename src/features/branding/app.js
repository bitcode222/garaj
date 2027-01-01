// The live brand guide (docs/BRANDING.md): the menu, the search, the photos, the kit, and every card of the page set up.

import "./geometry.js";
import { CAMPAIGNS, COLORS, FILES, ICONS, iconSvg, MODELS_3D, PHOTOS, VERSION } from "./brand.js";
import { MAKERS } from "./canvas.js";
import { photoToJpg, save, svgToPng, zip } from "./files.js";
import { FORMS, logoFile, logoSvg, VARIANTS } from "./logo.js";
import { motion } from "./motion.js";
import { artSvg, cut, fade, PATTERN_COLORS, patternSvg, PATTERNS, ring } from "./shapes.js";
import { $, $$, calm, copy, esc, fileButton, icon, inside, many, nutIcon, onDo, onLogo, startUI, state, toast, work } from "./ui.js";
import { savePng, saveSvg, WIDGETS } from "./widgets.js";

const gallery = { ...PHOTOS, ...CAMPAIGNS };
const campaignPath = (id, ext) => `/branding/campanii/${id}.${ext}`;
const photoPath = (id) => CAMPAIGNS[id] ? campaignPath(id, "jpg") : `/branding/images/${id}.webp`;
const downloads = (id) => ["jpg", "png"].map((ext) =>
	`<a class="file" href="${campaignPath(id, ext)}" download="NC-Motors-${id}.${ext}" aria-label="Descarcă ${esc(CAMPAIGNS[id][0])} (${ext.toUpperCase()})">${icon("down")}${ext === "png" ? "PNG 2×" : "JPG"}</a>`
).join("");

export function mountGuide(root, signal) {
	startUI(root, signal);
	$("[data-version]").textContent = VERSION;
	setupHero();
	setupPhotos();
	// „s-o” and „logo-ul” stay on one line.
	for (const text of $$("article > header p")) text.innerHTML = text.innerHTML.replace(/\p{L}+-\p{L}+/gu, '<span class="nb">$&</span>');
	$("[data-credits]").innerHTML =
		Object.values(PHOTOS).filter(([, , , , author]) => author).map(([name, , , , author]) => `<p>${esc(name)}: foto ${esc(author)}, Unsplash, cu logo-ul adăugat</p>`).join("") +
		MODELS_3D.map(([name, author]) => `<p>Model 3D: „${esc(name)}” de ${esc(author)}, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></p>`).join("") +
		"<p>Litere: Manrope și IBM Plex Mono, SIL Open Font License</p>";
	for (const button of $$("[data-kit]")) button.addEventListener("click", () => work(button, () => kit()));
	const widgets = { ...WIDGETS, ...MAKERS, motion, kit: kitPicker };
	for (const el of $$("[data-w]")) widgets[el.dataset.w](el);
	onLogo((logo) => {
		for (const spot of $$("[data-logo]")) spot.innerHTML = logoSvg(logo, ...spot.dataset.logo.split(" ")).src;
	});
	setupContents(root, signal);
}

function setupContents(root, signal) {
	// ── the chapters ───────────────────────────────────────────────────────────
	const chapters = $$("#continut > section").map((section, i) => {
		const items = $$("article", section).map((article) => ({ id: article.id, el: article, name: article.dataset.name ?? $("h2", article).textContent }));
		if (i) section.insertAdjacentHTML("afterbegin", `<div class="open-chapter"><span>${String(i).padStart(2, "0")}</span><h2>${section.dataset.title}</h2></div>`);
		return { id: section.id, el: section, name: section.dataset.title, items };
	});
	$("#chapters").innerHTML = chapters
		.map(({ id, name, items }) => `<a class="chap" href="#${id}" data-chapter="${id}"><span class="thumb"></span><span>${name}</span><span>${items.length}</span></a><div class="subs" data-subs="${id}"><div>${nutIcon}${items.map((item) => `<a href="#${item.id}">${item.name}</a>`).join("")}</div></div>`)
		.join("");
	onLogo((logo) => {
		for (const { id, el } of chapters) {
			$(`[data-chapter="${id}"] .thumb`).innerHTML = artSvg(id, logo, true);
			const strip = $(".open-chapter", el);
			if (!strip) continue; // the first one opens with the hero
			$("svg", strip)?.remove();
			strip.insertAdjacentHTML("afterbegin", artSvg(id, logo));
		}
	});

	let here = "";
	function mark(id) {
		if (id === here) return;
		here = id;
		for (const { id: chapter, items } of chapters) {
			const at = items.findIndex((item) => item.id === id);
			const link = $(`[data-chapter="${chapter}"]`);
			const subs = $(`[data-subs="${chapter}"]`);
			subs.classList.toggle("open", at >= 0);
			if (at >= 0) {
				link.setAttribute("aria-current", "true");
				$(".nut", subs).style.setProperty("--at", at);
			} else link.removeAttribute("aria-current");
			$$("a", subs).forEach((a, i) => (i === at ? a.setAttribute("aria-current", "location") : a.removeAttribute("aria-current")));
		}
		const hash = id === chapters[0].items[0].id ? "" : `#${id}`;
		if (location.hash !== hash) history.replaceState(null, "", location.pathname + location.search + hash);
		if (menu.open) showCurrent();
	}
	function showCurrent() {
		$(".chap[aria-current]")?.scrollIntoView({ block: "nearest" });
	}
	const all = chapters.flatMap(({ items }) => items);
	let going = 0; // while the page travels to a link, the menu already shows where it goes
	function look() {
		// Next can scroll the destination after removing this page but before
		// React runs its effect cleanup. Never update the next route's hash.
		if (going || !root.isConnected || signal.aborted) return;
		const line = innerHeight * 0.42;
		const end = scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
		mark(end ? all.at(-1).id : (all.findLast(({ el }) => el.getBoundingClientRect().top <= line) ?? all[0]).id);
	}
	let frame;
	signal.addEventListener("abort", () => {
		clearTimeout(going);
		cancelAnimationFrame(frame);
	});
	window.addEventListener("scroll", () => {
		if (going) {
			clearTimeout(going);
			going = setTimeout(() => ((going = 0), look()), 160);
		}
		if (!frame) frame = requestAnimationFrame(() => ((frame = null), look()));
	}, { passive: true, signal });
	function go(id) {
		const chapter = chapters.find((one) => one.id === id);
		const target = chapter?.el ?? all.find((item) => item.id === id)?.el;
		if (!target) return;
		menu.close();
		clearTimeout(going);
		going = setTimeout(() => (going = 0), 1200);
		mark(chapter ? chapter.items[0].id : id);
		// A far page is not scrolled through: only the last stretch glides.
		const away = target.getBoundingClientRect().top;
		if (Math.abs(away) > innerHeight * 2) scrollBy({ top: away - Math.sign(away) * innerHeight, behavior: "instant" });
		target.scrollIntoView({ behavior: calm.matches ? "auto" : "smooth" });
	}
	root.addEventListener("click", (event) => {
		const link = event.target.closest('a[href^="#"]');
		if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
		event.preventDefault();
		go(link.hash.slice(1));
	}, { signal });

	// Keep the chapters accessible without a second permanent sidebar.
	const menu = $("#menu");
	function openMenu() {
		menu.showModal();
		showCurrent();
		field.focus({ preventScroll: true });
	}
	$("#contents").addEventListener("click", openMenu);
	$("[data-close-menu]").addEventListener("click", () => menu.close());
	menu.addEventListener("close", leave);
	menu.addEventListener("click", (event) => {
		if (event.target !== menu) return;
		const box = menu.getBoundingClientRect();
		if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) menu.close();
	});

	// ── search ─────────────────────────────────────────────────────────────────
	const field = $("#find");
	const found = $("#found");
	const plain = (text) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
	const forLogo = (variant) => () => copy(logoFile(state.logo, "stacked", variant).src, "Logo SVG copiat");
	// Things to do, besides the places to go: [name, about, more words, picture, task].
	const ACTIONS = [
		...COLORS.map((c) => [`Copiază ${inside(c.name)}`, c.hex, `culoare cod ${c.id}`, `<i style="background:${c.hex}"></i>`, () => copy(c.hex, `${c.name} copiat: ${c.hex}`)]),
		...Object.entries(VARIANTS).slice(0, 4).map(([id, v]) => [`Copiază logo-ul ${inside(v.name)}`, "SVG", "sigla semn", `<i style="background:${v.on}" data-pic="${id}"></i>`, forLogo(id)]),
		["Descarcă logo-ul PNG", "Cu nume, pe hârtie, 3000 px", "sigla imagine", `<i>${icon("down")}</i>`, () => savePng(logoFile(state.logo, "stacked", "paper"), logoFile(state.logo, "stacked", "paper").name)],
		["Descarcă logo-ul SVG", "Cu nume, pe hârtie", "sigla vector", `<i>${icon("down")}</i>`, () => saveSvg(logoFile(state.logo, "stacked", "paper"), logoFile(state.logo, "stacked", "paper").name)],
		["Descarcă kitul", ".zip cu tot", "brand kit fisiere fonturi", `<i>${icon("down")}</i>`, () => kit()],
		...ICONS.map(([, name, body]) => [`Copiază pictograma ${name}`, "SVG", "icon", `<i>${iconSvg(body)}</i>`, () => copy(iconSvg(body), `Pictogramă copiată: ${name}`)]),
	].map(([name, about, words, pic, task]) => ({ name, about, pic, task, text: plain(`${name} ${about} ${words}`) }));
	const PLACES = chapters.flatMap((chapter) => chapter.items.map(({ id, el, name }) => ({ id, name, about: chapter.name, chapter: chapter.id, head: plain(`${name} ${chapter.name}`), text: plain(`${$("header p", el)?.textContent ?? ""} ${$("p, h2", el)?.textContent ?? ""}`) })));
	let hits = [];
	let at = 0;
	const light = (name, words) => {
		const flat = plain(name);
		const word = words.find((one) => flat.includes(one));
		// Without diacritics a name keeps its length, so the place found in one is the place in the other.
		if (!word || flat.length !== name.length) return esc(name);
		const i = flat.indexOf(word);
		return `${esc(name.slice(0, i))}<mark>${esc(name.slice(i, i + word.length))}</mark>${esc(name.slice(i + word.length))}`;
	};
	function search() {
		const words = plain(field.value).split(/\s+/).filter(Boolean);
		const open = words.length > 0;
		$("#chapters").hidden = open;
		found.hidden = !open;
		field.setAttribute("aria-expanded", String(open));
		if (!open) return field.removeAttribute("aria-activedescendant");
		const every = (text) => words.every((word) => text.includes(word));
		const first = PLACES.filter(({ head }) => every(head));
		const places = [...first, ...PLACES.filter((place) => !first.includes(place) && every(`${place.head} ${place.text}`))].slice(0, 6);
		const actions = ACTIONS.filter(({ text }) => every(text)).slice(0, 6);
		hits = [...places.map((place) => ({ run: () => go(place.id) })), ...actions.map((action) => ({ run: action.task }))];
		at = 0;
		const option = (i, pic, name, about) => `<div role="option" id="hit-${i}" data-hit="${i}" aria-selected="${i === 0}">${pic}<span><b>${light(name, words)}</b><small>${esc(about)}</small></span></div>`;
		found.innerHTML =
			(places.length ? `<h3>Pagini</h3>${places.map((place, i) => option(i, `<i data-art="${place.chapter}"></i>`, place.name, place.about)).join("")}` : "") +
			(actions.length ? `<h3>Pe loc</h3>${actions.map((action, i) => option(places.length + i, action.pic, action.name, action.about)).join("")}` : "") +
			(hits.length ? "" : "<p>Nimic cu numele ăsta. Încearcă „logo”, „culori” sau „afiș”.</p>");
		for (const spot of $$("[data-art]", found)) spot.append($(`[data-chapter="${spot.dataset.art}"] .thumb svg`).cloneNode(true));
		for (const spot of $$("[data-pic]", found)) spot.innerHTML = logoSvg(state.logo, "mark", spot.dataset.pic).src;
		found.parentElement.scrollTop = 0;
		if (hits.length) field.setAttribute("aria-activedescendant", "hit-0");
	}
	function choose(i) {
		at = (i + hits.length) % hits.length;
		for (const option of $$("[data-hit]", found)) option.setAttribute("aria-selected", String(+option.dataset.hit === at));
		field.setAttribute("aria-activedescendant", `hit-${at}`);
		$(`#hit-${at}`).scrollIntoView({ block: "nearest" });
	}
	function leave() {
		field.value = "";
		field.blur();
		search();
	}
	function run(i) {
		const hit = hits[i];
		menu.close();
		hit?.run();
	}
	field.addEventListener("input", search);
	field.addEventListener("keydown", (event) => {
		if (event.key === "Escape" && field.value) {
			event.preventDefault();
			field.value = "";
			search();
			return;
		}
		if (!hits.length || found.hidden) return;
		if (event.key === "ArrowDown") choose(at + 1);
		else if (event.key === "ArrowUp") choose(at - 1);
		else if (event.key === "Enter") run(at);
		else return;
		event.preventDefault();
	});
	found.addEventListener("pointermove", ({ target }) => {
		const hit = target.closest("[data-hit]");
		if (hit && +hit.dataset.hit !== at) choose(+hit.dataset.hit);
	});
	found.addEventListener("click", ({ target }) => {
		const hit = target.closest("[data-hit]");
		if (hit) run(+hit.dataset.hit);
	});
	window.addEventListener("keydown", (event) => {
		if (event.key !== "/" || event.metaKey || event.ctrlKey || event.target.closest?.("input, textarea, [contenteditable]") || document.querySelector('dialog[open], [role="dialog"]')) return;
		event.preventDefault();
		openMenu();
	}, { signal });

	const hash = location.hash.slice(1);
	const target = chapters.find((item) => item.id === hash) ?? all.find((item) => item.id === hash);
	if (target) target.el.scrollIntoView({ behavior: "instant" });
	look();
}

// ── the opening: a nut to tighten ──────────────────────────────────────────
function setupHero() {
	const spot = $("[data-hero]");
	let turns = 0;
	$("[data-field]").innerHTML = `<svg viewBox="0 0 1072 868" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">${fade(1072, 868, 19, 0.3)}</svg>`;
	onLogo((logo) => {
		const { nut, k } = logo;
		const mark = logoSvg(logo, "mark", "black", { attrs: 'role="img" aria-label="Semnul NC Motors"' }).src;
		spot.innerHTML = mark.replace("</svg>", `<g class="turning" transform="matrix(1 0 ${-k} 1 0 0) translate(${nut.x} ${nut.y})"><circle r="${nut.r * 1.4}" fill="#0000"/><g><path fill="#C2C5C9" fill-rule="evenodd" d="${ring(0, 0, nut.r, nut.turn)}"/></g></g></svg>`);
		turns = 0;
	});
	const tighten = () => {
		turns++;
		$(".turning > g", spot).style.rotate = `${turns * 60}deg`;
		if (turns % 6 === 0) toast("Strânsă bine.");
	};
	spot.addEventListener("click", ({ target }) => target.closest(".turning") && tighten());
	$("[data-spin]").addEventListener("click", tighten);
}

function setupPhotos() {
	// ── photos ─────────────────────────────────────────────────────────────────
	const shots = [];
	for (const wall of $$("[data-photos]")) {
		wall.className = "shots";
		wall.innerHTML = wall.dataset.photos
			.split(", ")
			.map((row) => `<div>${row.split(" ").map((id) => {
				const [name, w, h, alt] = gallery[id];
				shots.push(id);
				const preview = `<button type="button" data-shot="${id}" aria-label="Mărește: ${esc(name)}"><img src="${photoPath(id)}" width="${w}" height="${h}" alt="${esc(alt)}" loading="lazy" decoding="async"></button>`;
				const width = `flex:${(w / h).toFixed(4)} 1 0`;
				if (CAMPAIGNS[id]) return `<figure class="campaign" style="${width}">${preview}<figcaption>${downloads(id)}</figcaption></figure>`;
				return `<figure class="shot" style="${width};aspect-ratio:${w}/${h}">${preview}${fileButton(`jpg:${id}`, "JPG")}</figure>`;
			}).join("")}</div>`)
			.join("");
		wall.addEventListener("click", ({ target }) => {
			const file = target.closest("[data-do]");
			if (file) work(file, () => savePhoto(file.dataset.do.slice(4)));
			const shot = target.closest("[data-shot]");
			if (shot) enlarge(shot.dataset.shot);
		});
	}
	const savePhoto = async (id) => save(await photoToJpg(photoPath(id)), `NC-Motors-${id}.jpg`);
	const big = $("#big");
	let shown = "";
	function enlarge(id) {
		shown = id;
		const [name, , , alt, author] = gallery[id];
		const credit = CAMPAIGNS[id] ? "Fotografie generată cu AI." : author ? `Foto: ${esc(author)}, Unsplash; logo-ul e adăugat.` : "Machetă 3D.";
		big.innerHTML = `<button type="button" class="x" data-do="close" aria-label="Închide">${icon("close")}</button><button type="button" class="step" data-do="prev" aria-label="Poza dinainte">${icon("left")}</button><button type="button" class="step" data-do="next" aria-label="Poza următoare">${icon("right")}</button><figure><img src="${photoPath(id)}" alt="${esc(alt)}"></figure><footer class="dark"><p><b>${esc(name)}</b><small>${esc(alt)}. ${credit}</small></p>${CAMPAIGNS[id] ? downloads(id) : fileButton("jpg", "JPG")}</footer>`;
		if (!big.open) big.showModal();
	}
	const step = (by) => enlarge(shots[(shots.indexOf(shown) + by + shots.length) % shots.length]);
	onDo(big, { close: () => big.close(), prev: () => step(-1), next: () => step(1), jpg: () => savePhoto(shown) });
	big.addEventListener("click", ({ target }) => target.tagName === "FIGURE" && big.close());
	big.addEventListener("keydown", ({ key }) => {
		if (key === "ArrowLeft") step(-1);
		if (key === "ArrowRight") step(1);
	});
}

// ── the kit ────────────────────────────────────────────────────────────────
const ascii = (text) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\W+/g, "-");
const logoFiles = () => Object.keys(FORMS).flatMap((form) => Object.keys(VARIANTS).map((variant) => logoFile(state.logo, form, variant)));
const patternFiles = () => Object.keys(PATTERNS).flatMap((kind) => Object.keys(PATTERN_COLORS).map((colors) => [`Model-${ascii(PATTERNS[kind].name)}-${ascii(PATTERN_COLORS[colors].name)}`, patternSvg(kind, colors, 0.3, 5)]));
const FONTS = ["Manrope.ttf", "IBMPlexMono-Medium.ttf", "Manrope.woff2", "IBMPlexMono-Medium.woff2", "Manrope-OFL.txt", "IBMPlexMono-OFL.txt"];
// Each pack: its name, what is in it, how many files, and how they are made.
const PACKS = {
	logo: ["Logo", "Simbol, cu nume și orizontal, în cinci variante de culoare. SVG și PNG de 3000 px.", 30, async () => {
		const files = [];
		for (const file of logoFiles()) files.push([`Logo/SVG/${file.name}.svg`, file.src], [`Logo/PNG/${file.name}.png`, await svgToPng(file)]);
		return files;
	}],
	culori: ["Culori", "Pentru Adobe (ASE), GIMP și Inkscape (GPL), web (CSS) și aplicații (JSON).", Object.keys(FILES).length, () => Object.entries(FILES).map(([name, make]) => [`Culori/${name}`, make()])],
	forme: ["Forme și modele", "Deschiderea și cele trei modele, fiecare pe trei fundaluri. SVG.", 10, () => [["Forme/Deschiderea.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900"><path fill="#FF5809" d="${cut(1600, 900, 960)}"/></svg>`], ...patternFiles().map(([name, { src }]) => [`Forme/${name}.svg`, src])]],
	pictograme: ["Pictograme", "Douăsprezece, de 24 px, într-o singură culoare. SVG.", ICONS.length, () => ICONS.map(([id, , body]) => [`Pictograme/${id}.svg`, iconSvg(body)])],
	litere: ["Litere", "Manrope și IBM Plex Mono, gratuite și pentru uz comercial.", FONTS.length, () => Promise.all(FONTS.map(async (name) => {
		const answer = await fetch(`/branding/fonts/${name}`);
		if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
		return [`Litere/${name}`, await answer.blob()];
	}))],
};
const readme = (picked) => `NC MOTORS, KIT DE BRAND ${VERSION}

${picked.map((id) => `${PACKS[id][0]}: ${PACKS[id][1]}`).join("\n")}

Ce logo iau?
  On-Black      pe negru: portocaliu, cu MOTORS alb
  On-Orange     pe portocaliu: piersică, cu MOTORS alb
  Orange        pe hârtie și pe fundaluri deschise
  White         o singură culoare, pe poze și fundaluri închise
  Asphalt       o singură culoare, pe deschis: ștampilă, gravură

SVG pentru tipar, web și gravură. PNG transparent pentru documente și rețele sociale.
Lasă în jurul logo-ului un spațiu cât deschiderea din C.
CMYK e un punct de pornire: cere o probă pe hârtia finală.
Fonturile sunt sub licența SIL Open Font License, alăturată.
`;
async function kit(picked = Object.keys(PACKS)) {
	toast("Fac kitul…");
	const files = [["Citeste-ma.txt", readme(picked)]];
	for (const id of picked) files.push(...(await PACKS[id][3]()));
	const pack = await zip(files.map(([path, content]) => [`NC-Motors-Brand-Kit/${path}`, content]));
	save(pack, "NC-Motors-Brand-Kit.zip");
	toast(`Kit descărcat: ${many(files.length, "fișier", "fișiere")}, ${(pack.size / 1e6).toFixed(1).replace(".", ",")} MB`);
}
function kitPicker(el) {
	el.innerHTML = `<div class="card packs">${Object.entries(PACKS).map(([id, [name, about, count]]) => `<label class="pack"><input type="checkbox" value="${id}" checked><b>${name}</b><span>${count}</span><small>${about}</small></label>`).join("")}</div><div class="crate"><h3></h3><svg viewBox="0 0 520 260" aria-hidden="true"><g></g></svg><button type="button" data-do="get">${icon("down")}<span></span></button></div>`;
	const picked = () => $$("input:checked", el).map((input) => input.value);
	const paint = () => {
		const count = picked().reduce((sum, id) => sum + PACKS[id][2], 0);
		$("h3", el).textContent = count ? many(count + 1, "fișier", "fișiere") : "Alege ceva";
		$(".crate button span", el).textContent = "Descarcă .zip";
		$(".crate button", el).disabled = !count;
	};
	el.addEventListener("change", paint);
	onDo(el, { get: () => kit(picked()) });
	onLogo((logo) => ($(".crate g", el).innerHTML = `<path fill="#E64B00" transform="translate(40 6) scale(2.25)" d="${logo.d.mark}"/>`));
	paint();
}
