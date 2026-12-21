// The public API returns Romanian category labels, including custom ones.
export const normalize = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

const categories = new Map([
	["frane", "frane"], ["motor", "motor"], ["transmisie", "motor"],
	["diagnoza", "diagnoza"], ["electrica", "diagnoza"],
	["roti", "roti"], ["suspensie", "roti"], ["climatizare", "clima"],
]);

export function photo(service) {
	const label = normalize(service.name);
	if (/ulei|revizie/.test(label)) return "ulei";
	if (/fran/.test(label)) return "frane";
	if (/anvelop|roti|jante/.test(label)) return "roti";
	if (/clima|freon|\bac\b/.test(label)) return "clima";
	if (/diagno/.test(label)) return "diagnoza";
	if (/distribut|motor/.test(label)) return "motor";
	return categories.get(normalize(service.category || "")) || "elevator";
}

export function featured(services) {
	const picks = ["ulei", "diagnoza", "frane", "roti", "clima", "motor", "elevator"]
		.map((image) => services.find((service) => photo(service) === image))
		.filter(Boolean);
	return [...new Set([...picks, ...services])].slice(0, 4);
}

export const DAY_NAMES = ["duminică", "luni", "marți", "miercuri", "joi", "vineri", "sâmbătă"];

export function daysText(days) {
	const ranges = [];
	for (const [index, day] of [1, 2, 3, 4, 5, 6, 0].entries()) {
		if (!days.includes(day)) continue;
		const last = ranges.at(-1);
		if (last && last.end === index - 1) last.end = index;
		else ranges.push({ start: index, end: index });
	}
	const label = (index) => DAY_NAMES[(index + 1) % 7];
	const text = ranges.map(({ start, end }) => start === end ? label(start) : label(start) + " – " + label(end)).join(", ");
	return text ? text[0].toUpperCase() + text.slice(1) : "Închis";
}
