import { fmtDate } from "@/lib/format";

// The words Facturi uses for a period, an age and a payment.

/** "decembrie", with its year when it is not `beside`'s (a period or a day), or when there is none: "decembrie 2025". A year is itself. */
export function monthName(period, beside) {
	if (period.length === 4) return period;
	return fmtDate(`${period}-01`, beside?.slice(0, 4) === period.slice(0, 4) ? "MMMM" : "MMMM yyyy");
}

/** "22 dec.", with its year when it is not `beside`'s. */
export const shortDay = (date, beside) => fmtDate(date, beside.slice(0, 4) === date.slice(0, 4) ? "d MMM" : "d MMM yyyy");

export const AGE_LABEL = { current: "În termen", d30: "1–30 de zile", d60: "31–60 de zile", d90: "Peste 60 de zile" };
export const METHOD_LABEL = { card: "card", cash: "numerar", transfer: "transfer", other: "altele" };

export const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
