// The calendar (Agendă): the one state a booking is drawn in, how full a day is, and which days get a column.
// Pure; src/features/calendar calls these.

import { isActiveAppointment } from "./appointment.js";
import { addDaysISO, minutesBetween, parseISODate } from "./dates.js";
import { visitStage } from "./visit.js";

/** The states a booking is drawn in, in the order of a visit; the two that did not happen come last. */
export const CALENDAR_STATES = ["pending", "confirmed", "shop", "done", "no_show", "cancelled"];

/**
 * A booking's state on the calendar. `order` is the job it became, if any.
 *   pending    booked, the customer has not confirmed
 *   confirmed  the customer confirmed
 *   shop       the car came in and its job is open
 *   done       the job is finished (ready for pickup, or handed over)
 *   no_show, cancelled  it did not happen (a job cancelled after the car came in counts as cancelled)
 */
export function calendarState(appointment, order = null) {
	const stage = visitStage(appointment, order);
	if (!stage) return "cancelled";
	if (stage === "no_show") return "no_show";
	if (stage === "ready" || stage === "delivered") return "done";
	if (stage === "scheduled") return appointment.status === "scheduled" ? "pending" : "confirmed";
	return "shop";
}

const minutesOf = (hhmm) => {
	const [h, m] = hhmm.split(":").map(Number);
	return h * 60 + (m || 0);
};

/** Whether the shop works on `day`. `hours` is the shop's { open, close, days }. */
export const isOpenDay = (day, hours) => hours.days.includes(parseISODate(day).getDay());

/**
 * How full a day is: its bookings (cancelled and no-shows aside), the minutes they take, and their share of the
 * open minutes of `people` mechanics (or lifts). A closed day has no open minutes, so no share.
 */
export function dayLoad(appointments, { day, hours, people = 1 }) {
	const kept = appointments.filter(isActiveAppointment);
	const minutes = kept.reduce((sum, a) => sum + Math.max(0, minutesBetween(a.start, a.end)), 0);
	const open = isOpenDay(day, hours) ? Math.max(0, minutesOf(hours.close) - minutesOf(hours.open)) * people : 0;
	return { count: kept.length, minutes, open, share: open ? minutes / open : null };
}

/**
 * The days that get a column: the ones the shop works, today, and a closed one that has bookings (`booked(day)`).
 * `all` keeps every day; so does a shop with no working day set.
 */
export function shownDays(days, { hours, today, booked, all = false }) {
	const kept = days.filter((day) => all || day === today || isOpenDay(day, hours) || booked(day));
	return kept.length ? kept : days;
}

/**
 * A month (`YYYY-MM`) as its weeks, each the days that get a column: by the same rule as shownDays, but for the whole
 * month, so every week has the same ones. `days` is the Monday-first grid of days around it, 7 a week.
 */
export function monthWeeks(days, { month, hours, today, booked, all = false }) {
	const weeks = [];
	for (let i = 0; i < days.length; i += 7) {
		const week = days.slice(i, i + 7);
		if (week.some((day) => day.startsWith(month))) weeks.push(week);
	}
	const shown = (i) => all || weeks.some((week) => week[i] === today || isOpenDay(week[i], hours) || booked(week[i]));
	const columns = [0, 1, 2, 3, 4, 5, 6].filter(shown);
	return columns.length ? weeks.map((week) => columns.map((i) => week[i])) : weeks;
}

/** Where ‹ › go from `day` in the day view: the next day the shop works or has something booked (any day with `all`). */
export function stepDay(day, direction, { hours, booked, all = false }) {
	const next = addDaysISO(day, direction);
	if (all || !hours.days.length) return next;
	let at = next;
	for (let i = 0; i < 7; i++) {
		if (isOpenDay(at, hours) || booked(at)) return at;
		at = addDaysISO(at, direction);
	}
	return next;
}
