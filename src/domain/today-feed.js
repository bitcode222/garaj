import { addDaysISO, dayOfInstant } from "./dates.js";
import { bookingPassed } from "./agenda.js";
import { reviewState } from "./review.js";

// Azi's list (owner, 16 Dec 2026): everything that waits for the shop today, one row per person, the most urgent
// first. A row gathers its person's parts (a new booking and a message from the same customer are one row), and its
// card shows each part with its own actions.
//
// Parts and their rank (lower comes first). What is tied to today's clock comes before old deadlines: an ITP that
// expired weeks ago is still worth a call, but not before the car that should have arrived at 9.
//   0 late      a booking whose time passed with nothing recorded (today or the last LATE_DAYS days)
//   1 today     a booking still to come today, a new booking for today or tomorrow
//   2 message   a message from a customer not handled yet (SMS, WhatsApp, e-mail, a review)
//   3 booking   a new booking for a later day
//   4 overdue   an expired ITP/RCA/revision, an overdue invoice, a car ready for 3+ days
//   5 reminder  an ITP/RCA/revision coming up, a car ready since yesterday
//   6 review    a car delivered in the last REVIEW_DAYS days whose review was not asked for
//
// Handled parts stay in the list until the day ends, crossed out (`done`), so a slip can be undone; their row goes to
// the top once all of its parts are handled.

export const LATE_DAYS = 3;
export const REVIEW_DAYS = 3;
export const NEW_BOOKING_DAYS = 14;

const byAt = (a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0);

/** The parts that wait today, before grouping. */
export function feedParts({ now, appointments = [], reminders = [], messages = [], workOrders = [], reviews = [] }) {
	const today = dayOfInstant(now);
	const parts = [];
	for (const a of appointments) {
		if (a.status === "cancelled") continue;
		const day = dayOfInstant(a.start);
		const base = { appointmentId: a.id, customerId: a.customerId ?? null, vehicleId: a.vehicleId ?? null, at: a.start };
		if (bookingPassed(a, now)) {
			if (day >= addDaysISO(today, -LATE_DAYS)) parts.push({ ...base, key: `late:${a.id}`, kind: "late", rank: 0 });
		} else if (a.status === "scheduled" && day >= today && day <= addDaysISO(today, NEW_BOOKING_DAYS)) {
			parts.push({ ...base, key: `booking:${a.id}`, kind: "booking", rank: day <= addDaysISO(today, 1) ? 1 : 3 });
		} else if (a.status === "confirmed" && day === today) {
			parts.push({ ...base, key: `coming:${a.id}`, kind: "coming", rank: 1 });
		}
	}
	for (const r of reminders) {
		// A booking for tomorrow is already in the list as a new booking, with its own message.
		if (r.type === "tomorrow") continue;
		const urgent = r.urgency === "expired" || r.urgency === "overdue";
		parts.push({ key: `reminder:${r.key}`, kind: "reminder", rank: urgent ? 4 : 5, reminder: r, customerId: r.customerId ?? null, vehicleId: r.vehicleId ?? null, at: r.due ?? today });
	}
	for (const m of messages) {
		if (m.direction !== "in" || m.handledAt) continue;
		parts.push({ key: `message:${m.id}`, kind: "message", rank: 2, messageId: m.id, customerId: m.customerId ?? null, vehicleId: m.vehicleId ?? null, at: m.receivedAt });
	}
	const reviewByJob = new Map(reviews.map((r) => [r.workOrderId, r]));
	for (const o of workOrders) {
		const delivered = o.status === "delivered" && o.dates?.delivered ? dayOfInstant(o.dates.delivered) : null;
		if (!delivered || delivered < addDaysISO(today, -REVIEW_DAYS)) continue;
		if (reviewState(reviewByJob.get(o.id)) !== "none") continue;
		parts.push({ key: `review:${o.id}`, kind: "review", rank: 6, workOrderId: o.id, customerId: o.customerId ?? null, vehicleId: o.vehicleId ?? null, at: o.dates.delivered });
	}
	return parts;
}

/**
 * The rows of Azi's list: [{ key, customerId, parts, rank, at, done }], handled rows first (crossed out), then the
 * rest by rank and time. `done`: the parts handled today on this device, [{ key, customerId, label, at }]; a handled
 * part that no longer waits (a booking confirmed, a message answered) is kept from that record.
 */
export function buildTodayFeed({ done = [], ...sources }) {
	const parts = feedParts(sources);
	const doneKeys = new Map(done.map((d) => [d.key, d]));
	const live = new Set(parts.map((p) => p.key));
	for (const d of done) if (!live.has(d.key)) parts.push({ key: d.key, kind: d.kind ?? "done", rank: 9, customerId: d.customerId ?? null, label: d.label, at: d.at, gone: true });
	const rows = new Map();
	for (const part of parts.sort(byAt)) {
		part.done = doneKeys.has(part.key);
		const key = part.customerId ? `customer:${part.customerId}` : part.key;
		const row = rows.get(key) ?? { key, customerId: part.customerId, parts: [] };
		row.parts.push(part);
		rows.set(key, row);
	}
	const out = [...rows.values()].map((row) => {
		const open = row.parts.filter((p) => !p.done);
		const lead = [...(open.length ? open : row.parts)].sort((a, b) => a.rank - b.rank || byAt(a, b))[0];
		return { ...row, parts: [...open, ...row.parts.filter((p) => p.done)].sort((a, b) => a.done - b.done || a.rank - b.rank || byAt(a, b)), rank: lead.rank, at: lead.at, done: open.length === 0 };
	});
	return out.sort((a, b) => b.done - a.done || a.rank - b.rank || byAt(a, b));
}
