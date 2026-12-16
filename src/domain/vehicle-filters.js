// The Mașini list's filters (owner, 15 Dec 2026): a trail of body type › make › model, each step taking
// several values, then fuel, year and owner after it. They live in the address, so a link can be shared and
// Back undoes the last change:
//
//   /vehicles/?caroserie=suv,break&marca=skoda,volkswagen&model=skoda/octavia&combustibil=diesel&an=2015-2020&proprietar=<id>
//
// Makes and models are folded (case, accents, spaces) and a make's usual short names resolve ("VW" → volkswagen).
// "none" stands for a car with no body type, make or fuel, so those can be found too. A model belongs to its make:
// picking Skoda Octavia narrows the Skodas only; other picked makes keep all their models.

import { fold } from "./search.js";

export const STEP_KEYS = ["caroserie", "marca", "model"];
export const EXTRA_KEYS = ["combustibil", "an", "proprietar"];
export const LIST_KEYS = [...STEP_KEYS, ...EXTRA_KEYS];
export const NONE = "none";

const MAKE_ALIASES = {
	vw: "volkswagen",
	volkswagon: "volkswagen",
	mercedes: "mercedes-benz",
	"mercedes benz": "mercedes-benz",
	merc: "mercedes-benz",
	chevy: "chevrolet",
	alfa: "alfa romeo",
	"land-rover": "land rover",
};

/** A make or model as a filter value: folded, trimmed, single inner spaces; a make's short names resolved. */
export function filterKey(value, kind = "model") {
	const key = fold(value).trim().replace(/\s+/g, " ");
	return kind === "marca" ? (MAKE_ALIASES[key] ?? key) : key;
}

export const makeKey = (vehicle) => filterKey(vehicle?.make, "marca") || NONE;
export const modelValue = (vehicle) => `${makeKey(vehicle)}/${filterKey(vehicle?.model) || NONE}`;

export function emptyFilters() {
	return { caroserie: [], marca: [], model: [], combustibil: [], an: null, proprietar: [] };
}

const list = (raw) =>
	String(raw ?? "")
		.split(",")
		.map((s) => s.trim())
		.filter(Boolean);

/** The filters an address asks for (URLSearchParams or a plain object). Unknown or empty values are left out. */
export function parseListFilters(params) {
	const get = (key) => (typeof params?.get === "function" ? params.get(key) : params?.[key]);
	const f = emptyFilters();
	f.caroserie = [...new Set(list(get("caroserie")))];
	f.marca = [...new Set(list(get("marca")).map((m) => filterKey(m, "marca")).filter(Boolean))];
	// "skoda/octavia"; an older link's bare "octavia" means that model of any make ("*").
	f.model = [
		...new Set(
			list(get("model")).map((m) => {
				const at = m.indexOf("/");
				return at < 0 ? `*/${filterKey(m)}` : `${filterKey(m.slice(0, at), "marca") || "*"}/${filterKey(m.slice(at + 1))}`;
			}),
		),
	];
	f.combustibil = [...new Set(list(get("combustibil")))];
	f.proprietar = [...new Set(list(get("proprietar")))];
	const an = String(get("an") ?? "").match(/^\s*(\d{4})?\s*-?\s*(\d{4})?\s*$/);
	if (an && (an[1] || an[2])) {
		const single = !String(get("an")).includes("-");
		const from = an[1] ? Number(an[1]) : null;
		const to = single ? from : an[2] ? Number(an[2]) : null;
		f.an = from && to && from > to ? { from: to, to: from } : { from, to };
	}
	return f;
}

export function activeCount(f) {
	return STEP_KEYS.reduce((n, k) => n + f[k].length, 0) + f.combustibil.length + f.proprietar.length + (f.an ? 1 : 0);
}

/** The address of a list with these filters, keys always in the same order. */
export function listHref(base, f) {
	const parts = [];
	for (const key of LIST_KEYS) {
		if (key === "an") {
			if (f.an && (f.an.from || f.an.to)) parts.push(`an=${f.an.from === f.an.to ? f.an.from : `${f.an.from ?? ""}-${f.an.to ?? ""}`}`);
		} else if (f[key]?.length) {
			parts.push(`${key}=${f[key].map((v) => encodeURIComponent(v).replace(/%2F/g, "/")).join(",")}`);
		}
	}
	return parts.length ? `${base}?${parts.join("&")}` : base;
}

/** Whether a car is in the list the filters ask for. `except` leaves some keys out (for an option's count). */
export function matchesListFilters(vehicle, f, except = []) {
	const skip = (key) => except.includes(key);
	if (!skip("caroserie") && f.caroserie.length && !f.caroserie.includes(vehicle.bodyType || NONE)) return false;
	const make = makeKey(vehicle);
	if (!skip("marca") && f.marca.length && !f.marca.includes(make)) return false;
	if (!skip("model") && f.model.length) {
		// Only the models picked for this car's make narrow it (or a bare model, any make).
		const mine = f.model.filter((m) => m.startsWith(`${make}/`) || m.startsWith("*/"));
		const model = filterKey(vehicle.model) || NONE;
		if (mine.length && !mine.some((m) => m.slice(m.indexOf("/") + 1) === model)) return false;
	}
	if (!skip("combustibil") && f.combustibil.length && !f.combustibil.includes(vehicle.fuel || NONE)) return false;
	if (!skip("an") && f.an) {
		const year = Number(vehicle.year);
		if (!year || (f.an.from && year < f.an.from) || (f.an.to && year > f.an.to)) return false;
	}
	if (!skip("proprietar") && f.proprietar.length && !f.proprietar.includes(vehicle.customerId)) return false;
	return true;
}

/** Adds or removes one value. Dropping a make drops its models; the other makes' models stay. */
export function toggleFilter(f, key, value) {
	const next = { ...f, [key]: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value] };
	if (key === "marca" && !next.marca.includes(value)) next.model = next.model.filter((m) => !m.startsWith(`${value}/`));
	return next;
}

/** Only this value in its step ("Doar Skoda"). */
export function onlyFilter(f, key, value) {
	const next = { ...f, [key]: [value] };
	if (key === "marca") next.model = f.model.filter((m) => m.startsWith(`${value}/`));
	return next;
}

/** Clears one step or extra filter ("Toate"). Clearing the makes clears the models. */
export function clearFilter(f, key) {
	const next = { ...f, [key]: key === "an" ? null : [] };
	if (key === "marca") next.model = [];
	return next;
}

/**
 * The options of one filter, each with how many cars it would show given the other filters (its own left out, and
 * for a make its models too): [{ value, label, count, make? }], most cars first, empty ones last.
 * `label(value, vehicle)` names a value; models are listed only for the picked makes (all makes when none is).
 */
export function filterOptions(vehicles, f, key, label = (value) => value) {
	const except = key === "marca" ? ["marca", "model"] : [key];
	const counts = new Map();
	const names = new Map();
	const valueOf = {
		caroserie: (v) => v.bodyType || NONE,
		marca: makeKey,
		model: modelValue,
		combustibil: (v) => v.fuel || NONE,
		proprietar: (v) => v.customerId,
	}[key];
	for (const v of vehicles) {
		const value = valueOf(v);
		if (value == null) continue;
		if (key === "model" && f.marca.length && !f.marca.includes(makeKey(v))) continue;
		if (!names.has(value)) {
			names.set(value, label(value, v));
			counts.set(value, 0);
		}
		if (matchesListFilters(v, f, except)) counts.set(value, counts.get(value) + 1);
	}
	return [...counts.entries()]
		.map(([value, count]) => ({ value, label: names.get(value), count, make: key === "model" ? value.slice(0, value.indexOf("/")) : undefined }))
		.sort((a, b) => (a.value === NONE) - (b.value === NONE) || (b.count > 0) - (a.count > 0) || String(a.label).localeCompare(String(b.label), "ro"));
}

/**
 * Smart search (owner, 15 Dec 2026): what the typed text could be as a filter, e.g. "sko" → "Adaugă marca Skoda".
 * Matches the start of a word, at least 2 letters; values already picked are left out. At most `limit`.
 * `options`: { caroserie: [{ value, label }], marca: […], model: […], combustibil: […], proprietar: […] }.
 */
export function suggestFilters(query, options, f, limit = 5) {
	const q = fold(query).trim();
	if (q.length < 2) return [];
	const starts = (text) => fold(text).split(/[\s\-/]+/).some((word) => word.startsWith(q)) || fold(text).startsWith(q);
	const out = [];
	for (const key of ["marca", "model", "caroserie", "combustibil", "proprietar"]) {
		for (const o of options[key] ?? []) {
			if (o.value === NONE || !o.count || f[key].includes(o.value) || !starts(o.label)) continue;
			out.push({ key, value: o.value, label: o.label, count: o.count });
		}
	}
	return out.sort((a, b) => fold(b.label).startsWith(q) - fold(a.label).startsWith(q)).slice(0, limit);
}
