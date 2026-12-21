import { addDaysISO, dayOfInstant } from "./dates.js";

// The storefront's numbers on Azi (owner, 16 Dec 2026): how many opened the public page, how many asked for a time, how
// many of those the shop took. The Worker counts views per day and keeps the requests (docs/STOREFRONT.md); where it
// does not answer (the dev server, the Mac's nginx) the requests come from the bookings imported into the shop's app and
// the views are unknown (null), never shown as zero.

export const STATS_DAYS = 30;
export const SERIES_DAYS = 14;

const TAKEN = new Set(["confirmed", "in_shop", "done", "no_show"]);
const TURNED_DOWN = new Set(["declined", "expired"]);

const sum = (list) => list.reduce((total, n) => total + n, 0);

/** Percent change from `before` to `now`, rounded; null when there is nothing to compare against. */
export function changePct(now, before) {
	if (!before) return null;
	return Math.round(((now - before) / before) * 100);
}

/** What became of a local online booking, in the Worker's words. */
function localStatus(appointment) {
	if (appointment.status === "cancelled") return appointment.cancelReason?.code === "client" ? "cancelled" : "declined";
	if (appointment.status === "scheduled") return "requested";
	return appointment.status === "no_show" ? "no_show" : "confirmed";
}

/** The requests from the bookings the app imported, when the Worker cannot be asked. */
export function localRequests(appointments) {
	return appointments.filter((a) => a.source === "online").map((a) => ({ status: localStatus(a), day: dayOfInstant(a.createdAt ?? a.start) }));
}

/**
 * { views: { today, week, weekChange, month, series } | null, requests: { month, waiting, taken, turnedDown, takenPct },
 * conversionPct, accounts }. `views`: [{ day, views }] from the Worker, or null when unknown; `requests`: [{ status, day }].
 */
export function storefrontStats({ today, views = null, requests = [], accounts = null }) {
	const from = addDaysISO(today, -(STATS_DAYS - 1));
	const recent = requests.filter((r) => r.day >= from && r.day <= today);
	const taken = recent.filter((r) => TAKEN.has(r.status)).length;
	const turnedDown = recent.filter((r) => TURNED_DOWN.has(r.status)).length;
	const decided = taken + turnedDown;
	const out = {
		views: null,
		requests: { month: recent.length, waiting: recent.filter((r) => r.status === "requested").length, taken, turnedDown, takenPct: decided ? Math.round((taken / decided) * 100) : null },
		conversionPct: null,
		accounts,
	};
	if (!views) return out;
	const byDay = new Map(views.map((v) => [v.day, Number(v.views) || 0]));
	const on = (day) => byDay.get(day) ?? 0;
	const days = (back, count) => Array.from({ length: count }, (_, i) => addDaysISO(today, -(back + count - 1 - i)));
	const week = sum(days(0, 7).map(on));
	const month = sum(days(0, STATS_DAYS).map(on));
	out.views = { today: on(today), week, weekChange: changePct(week, sum(days(7, 7).map(on))), month, series: days(0, SERIES_DAYS).map(on) };
	out.conversionPct = month ? Math.round((recent.length / month) * 1000) / 10 : null;
	return out;
}
