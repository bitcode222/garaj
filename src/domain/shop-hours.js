// Whether the shop is open right now, and until when. Pure; the sidebar says it under the shop's name.

import { isOpenDay } from "./calendar.js";
import { addDaysISO, dayOfInstant, timeOfInstant } from "./dates.js";

/**
 * The shop at the instant `now`. `hours` is its { open, close, days }, the times as "HH:MM".
 *   { open: true, until }       open; it closes at `until`
 *   { open: false, day, from }  closed until `from` on `day` (today, before it opens)
 *   null                        no working day, or it closes before it opens: nothing to say
 */
export function shopStatus(now, hours) {
	if (!(hours.open < hours.close)) return null;
	const today = dayOfInstant(now);
	const time = timeOfInstant(now);
	if (isOpenDay(today, hours)) {
		if (time < hours.open) return { open: false, day: today, from: hours.open };
		if (time < hours.close) return { open: true, until: hours.close };
	}
	for (let i = 1; i <= 7; i++) {
		const day = addDaysISO(today, i);
		if (isOpenDay(day, hours)) return { open: false, day, from: hours.open };
	}
	return null;
}
