// The words of the Lucrări page: when a car came, when it leaves, how late it is, since when it waits.

import { dayOfInstant, diffDaysISO } from "@/domain/dates";
import { fmtDate, fmtTime, plural } from "@/lib/format";

export const cars = (n) => plural(n, "mașină", "mașini");
export const pieces = (n) => plural(n, "piesă", "piese");

/** "azi", "ieri", "mâine", "20 dec." */
export function dayText(instant, today) {
	const away = diffDaysISO(today, dayOfInstant(instant));
	return { 0: "azi", 1: "mâine", [-1]: "ieri" }[away] ?? fmtDate(instant, "d MMM");
}

/** "45 min", "2 h 15", "3 zile". */
export function lengthText(minutes) {
	const hours = Math.floor(minutes / 60);
	if (hours >= 48) return plural(Math.floor(hours / 24), "zi", "zile");
	const rest = String(minutes % 60).padStart(2, "0");
	if (!hours) return `${minutes} min`;
	return hours < 10 && rest !== "00" ? `${hours} h ${rest}` : `${hours} h`;
}

/** What is left of a job's stay (visit-dates.js visitTrip): "încă 45 min", "întârzie 2 h 15", "fără termen". */
export function tripText({ done, exit, minutesLeft }) {
	if (done) return "gata";
	if (!exit) return "fără termen";
	return minutesLeft < 0 ? `întârzie ${lengthText(-minutesLeft)}` : `încă ${lengthText(minutesLeft)}`;
}

/** Since when something waits: "de la 10:45" today, then "de ieri", "de 3 zile". */
export function sinceText(instant, today) {
	const days = diffDaysISO(dayOfInstant(instant), today);
	if (days <= 0) return `de la ${fmtTime(instant)}`;
	return days === 1 ? "de ieri" : `de ${plural(days, "zi", "zile")}`;
}

/** Who has a car and where it stands: "Vlad Marin, Elevator 1", "Nealocată". */
export const placeText = (...names) => names.filter(Boolean).join(", ") || "Nealocată";
