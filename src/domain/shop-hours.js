// The shop's opening hours (owner, 26 Dec 2026: the usual ones, a day of the week with its own, special days). Pure; the
// calendar, the online booking (the Worker too) and the sidebar all ask here what a day's hours are.
//
//   { open, close, days,          the usual hours, "HH:MM", and the days of the week worked (0 is Sunday)
//     week:    [{ day, open, close }],                  the days of the week with other hours
//     special: [{ from, to, name, open, close }] }      dates with their own: closed without `open`
//
// `week` and `special` may be missing: the shops saved before them, and the phone, know only the first three.

import { addDaysISO, dayOfInstant, parseISODate, timeOfInstant } from "./dates.js";

/** The days of the week as they are read, Monday first. */
export const WEEK_DAYS = [1, 2, 3, 4, 5, 6, 0];
const DAY_NAMES = ["duminică", "luni", "marți", "miercuri", "joi", "vineri", "sâmbătă"];
const LOOK_AHEAD = 60; // days; a shop closed for longer has nothing to say about its next opening

export const weekdayOf = (day) => parseISODate(day).getDay();
const minutesOf = (time) => {
	const [hour, minute] = String(time).split(":").map(Number);
	return hour * 60 + (minute || 0);
};
const lengthOf = ({ from, to }) => parseISODate(to) - parseISODate(from);
const widest = (list) => (list.length ? { open: list.map(({ open }) => open).sort()[0], close: list.map(({ close }) => close).sort().at(-1) } : null);
const timesOf = ({ open, close }) => ({ open, close });

/** The special day `day` falls in, or null. Of two that hold it the shorter wins (a day inside a holiday), then the later. */
export function specialOn(day, hours) {
	return (hours.special ?? []).filter(({ from, to }) => from <= day && day <= to).reduce((best, item) => (!best || lengthOf(item) <= lengthOf(best) ? item : best), null);
}

/** The usual hours of a day of the week (0 is Sunday), or null when the shop does not work on it. */
export function weekdayHours(weekday, hours) {
	if (!hours.days.includes(weekday)) return null;
	return timesOf((hours.week ?? []).find((item) => item.day === weekday) ?? hours);
}

/** The hours of a date, { open, close }, or null when the shop is closed. */
export function hoursOn(day, hours) {
	const special = specialOn(day, hours);
	if (special) return special.open ? timesOf(special) : null;
	return weekdayHours(weekdayOf(day), hours);
}

/** Whether the shop works on `day`. */
export const isOpenDay = (day, hours) => hoursOn(day, hours) !== null;

/** How many minutes the shop is open on `day`. */
export function openMinutes(day, hours) {
	const own = hoursOn(day, hours);
	return own ? Math.max(0, minutesOf(own.close) - minutesOf(own.open)) : 0;
}

/** The same for a whole board of days: the week's hours and the special days still to come. */
export function longestHours(hours, today) {
	const own = [...WEEK_DAYS.map((day) => weekdayHours(day, hours)), ...(hours.special ?? []).filter((item) => item.open && item.to >= today)].filter(Boolean);
	return widest(own) ?? timesOf(hours);
}

/** From the earliest opening to the latest closing of `days`; the usual hours when all are closed. */
export function widestHours(days, hours) {
	return widest(days.map((day) => hoursOn(day, hours)).filter(Boolean)) ?? timesOf(hours);
}

/**
 * The shop at the instant `now`.
 *   { open: true, until }       open; it closes at `until`
 *   { open: false, day, from }  closed until `from` on `day` (today, before it opens)
 *   null                        it does not open in the next two months: nothing to say
 */
export function shopStatus(now, hours) {
	const today = dayOfInstant(now);
	const time = timeOfInstant(now);
	for (let i = 0; i <= LOOK_AHEAD; i++) {
		const day = addDaysISO(today, i);
		const own = hoursOn(day, hours);
		if (!own || !(own.open < own.close)) continue;
		if (i || time < own.open) return { open: false, day, from: own.open };
		if (time < own.close) return { open: true, until: own.close };
	}
	return null;
}

/** The hours in words for a message: "08:00–18:00", or "luni – vineri 08:00–18:00, sâmbătă 08:00–14:00" when they differ. */
export function hoursText(hours) {
	const groups = [];
	for (const [index, day] of WEEK_DAYS.entries()) {
		const own = weekdayHours(day, hours);
		if (!own) continue;
		const text = `${own.open}–${own.close}`;
		const last = groups.at(-1);
		if (last?.text === text && last.end === index - 1) last.end = index;
		else groups.push({ start: index, end: index, text });
	}
	if (new Set(groups.map(({ text }) => text)).size < 2) return groups[0]?.text ?? `${hours.open}–${hours.close}`;
	const name = (index) => DAY_NAMES[WEEK_DAYS[index]];
	return groups.map(({ start, end, text }) => `${start === end ? name(start) : `${name(start)} – ${name(end)}`} ${text}`).join(", ");
}

// ── changing them ────────────────────────────────────────────────────────────

/** The week as rows to edit, Monday first: { day, on, open, close }. A closed day carries the usual hours, for when it opens. */
export const weekRows = (hours) => WEEK_DAYS.map((day) => ({ day, on: hours.days.includes(day), ...(weekdayHours(day, hours) ?? timesOf(hours)) }));

/** The hours with their week from such rows: the hours most days have become the usual ones, the rest go in `week`. */
export function withWeek(hours, rows) {
	const on = rows.filter((row) => row.on);
	const count = (row) => on.filter((other) => other.open === row.open && other.close === row.close).length;
	const usual = on.reduce((best, row) => (!best || count(row) > count(best) ? row : best), null) ?? hours;
	return {
		...hours,
		...timesOf(usual),
		days: on.map(({ day }) => day),
		week: on.filter(({ open, close }) => open !== usual.open || close !== usual.close).map(({ day, open, close }) => ({ day, open, close })),
	};
}

/** The hours with one date changed: `own` is { open, close, name }, {} for closed, or null to go back to the usual ones. */
export function withDay(hours, day, own) {
	const rest = (hours.special ?? []).filter(({ from, to }) => from !== day || to !== day);
	return { ...hours, special: own ? sortSpecial([...rest, { from: day, to: day, name: own.name ?? "", ...(own.open && timesOf(own)) }]) : rest };
}

export const sortSpecial = (special) => [...special].sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));

/** Special days that can still matter: the ones over a year ago are only weight. */
export const keepSpecial = (special, today) => special.filter(({ to }) => to >= addDaysISO(today, -366));

/** What is wrong with a stretch of hours or of dates, or null. */
export const timesProblem = ({ open, close }) => (!open || !close ? "Completează ambele ore." : open >= close ? "Închiderea trebuie să fie după deschidere." : null);
export const datesProblem = ({ from, to }) => (!from || !to ? "Alege data." : to < from ? "Ultima zi este înaintea primei." : null);

/** The bookings still to come that the hours leave out: on a closed day, or not wholly inside its hours. */
export function bookingsOutside(appointments, { now, hours }) {
	return appointments
		.filter((a) => (a.status === "scheduled" || a.status === "confirmed") && a.start > now)
		.filter((a) => {
			const day = dayOfInstant(a.start);
			const own = hoursOn(day, hours);
			return !own || timeOfInstant(a.start) < own.open || dayOfInstant(a.end) !== day || timeOfInstant(a.end) > own.close;
		})
		.sort((a, b) => a.start.localeCompare(b.start));
}

// ── the legal holidays ───────────────────────────────────────────────────────

/** The Orthodox Easter Sunday of a year (Meeus, the Julian calendar; 13 days behind until 2100). */
export function orthodoxEaster(year) {
	const a = year % 4;
	const b = year % 7;
	const c = year % 19;
	const d = (19 * c + 15) % 30;
	const e = (2 * a + 4 * b - d + 34) % 7;
	const month = Math.floor((d + e + 114) / 31);
	const date = ((d + e + 114) % 31) + 1;
	return addDaysISO(`${year}-${String(month).padStart(2, "0")}-${String(date).padStart(2, "0")}`, 13);
}

/** Romania's days off by law (Codul muncii, art. 139), as closed special days. */
export function legalHolidays(year) {
	const easter = orthodoxEaster(year);
	const list = [
		["Anul Nou", `${year}-01-01`, `${year}-01-02`],
		["Boboteaza și Sf. Ioan", `${year}-01-06`, `${year}-01-07`],
		["Ziua Unirii", `${year}-01-24`],
		["Vinerea Mare", addDaysISO(easter, -2)],
		["Paște", easter, addDaysISO(easter, 1)],
		["Ziua Muncii", `${year}-05-01`],
		["Ziua Copilului", `${year}-06-01`],
		["Rusalii", addDaysISO(easter, 49), addDaysISO(easter, 50)],
		["Adormirea Maicii Domnului", `${year}-08-15`],
		["Sf. Andrei", `${year}-11-30`],
		["Ziua Națională", `${year}-12-01`],
		["Crăciun", `${year}-12-25`, `${year}-12-26`],
	];
	return sortSpecial(list.map(([name, from, to = from]) => ({ from, to, name })));
}

/** The legal holidays of the next twelve months that are not already among the special days. */
export function missingHolidays(special, today) {
	const year = Number(today.slice(0, 4));
	const until = addDaysISO(today, 365);
	return [...legalHolidays(year), ...legalHolidays(year + 1)].filter(({ from, to }) => to >= today && from < until && !special.some((item) => item.from <= from && item.to >= to));
}
