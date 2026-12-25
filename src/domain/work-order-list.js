// Lucrări (features/work-orders/work-orders-page.jsx): the cars in the shop by stage and by lift, and the ones that
// left. Pure; the page only draws the answers. Money is in bani, with VAT.

import { jobMoney } from "./analytics.js";
import { dayOfInstant } from "./dates.js";
import { formatInvoiceNumber } from "./invoice.js";
import { operationLines } from "./line-parts.js";
import { fold, matchesTokens, queryTokens } from "./search.js";
import { formatPlate, normalizePlate, vehicleName } from "./vehicle.js";
import { arrivalDelay } from "./visit.js";
import { visitTrip } from "./visit-dates.js";
import { isRunning } from "./work-clock.js";
import { isOpen } from "./work-order.js";

/** The stages the open jobs stand under, in the order the page shows them. */
export const SHOP_STAGES = {
	work: ["in_progress"],
	wait: ["approved", "waiting_parts"],
	estimate: ["estimate"],
	ready: ["ready"],
};

/** A job with everything it points to, and its money. */
function jobRow(order, { vehicles, customers, staff, invoices, paymentsByInvoice, settings }) {
	const invoice = invoices[order.invoiceId] ?? null;
	const payments = (invoice && paymentsByInvoice.get(invoice.id)) ?? [];
	return {
		id: order.id,
		order,
		vehicle: vehicles[order.vehicleId] ?? null,
		customer: customers[order.customerId] ?? null,
		mechanic: staff[order.staffId] ?? null,
		invoice,
		payments,
		...jobMoney(order, { invoice, payments, settings }),
	};
}

// ── the cars in the shop ──

/**
 * The open jobs, each with its stay as a journey (visit-dates.js visitTrip) and whether it is past its promise.
 *   { id, order, vehicle, customer, mechanic, bay, appointment, invoice, payments, total, left, trip, late }
 */
export function shopRows({ workOrders, appointments, bays, now, ...records }) {
	return Object.values(workOrders)
		.filter(isOpen)
		.map((order) => {
			const appointment = appointments[order.appointmentId] ?? null;
			const trip = visitTrip({ order, appointment, now });
			return { ...jobRow(order, records), bay: bays[order.bayId] ?? null, appointment, trip, late: trip.minutesLeft < 0 };
		});
}

const NEVER = "9999";
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** The first to leave first; the ones without a promise after them, whoever came first. */
const byExit = (a, b) => compare(a.trip.exit ?? NEVER, b.trip.exit ?? NEVER) || compare(a.trip.arrived ?? NEVER, b.trip.arrived ?? NEVER);
const since = (row) => row.order.dates?.[row.order.status] ?? row.order.createdAt;
const longest = (a, b) => compare(since(a), since(b));

const ORDER = {
	work: byExit,
	// What can start comes before what still waits for parts.
	wait: (a, b) => SHOP_STAGES.wait.indexOf(a.order.status) - SHOP_STAGES.wait.indexOf(b.order.status) || byExit(a, b),
	estimate: longest,
	ready: longest,
};

/**
 * The cars of each stage, the one to look at first in front, and what they come to: the jobs' totals, or, for the
 * finished ones, what is left to collect.
 *   { work: { rows, amount }, wait, estimate, ready }
 */
export function shopStages(rows) {
	return Object.fromEntries(
		Object.entries(SHOP_STAGES).map(([stage, statuses]) => {
			const list = rows.filter((row) => statuses.includes(row.order.status)).sort(ORDER[stage]);
			return [stage, { rows: list, amount: list.reduce((sum, row) => sum + (stage === "ready" ? row.left : row.total), 0) }];
		}),
	);
}

/** Today's bookings whose car has not come yet, by the hour, each with how many minutes it is late (0 when it is not). */
export function expectedToday({ appointments, vehicles, customers, now }) {
	const today = dayOfInstant(now);
	return Object.values(appointments)
		.filter((a) => (a.status === "scheduled" || a.status === "confirmed") && !a.workOrderId && dayOfInstant(a.start) === today)
		.sort((a, b) => compare(a.start, b.start))
		.map((booking) => ({
			id: booking.id,
			at: booking.start,
			booking,
			vehicle: vehicles[booking.vehicleId] ?? null,
			customer: customers[booking.customerId] ?? null,
			delay: arrivalDelay(booking, now),
		}));
}

/**
 * The hall: on each lift the car being worked on (`on`: a running clock first, then the first to leave) and who comes
 * after it (`queue`, by the hour), the cars and bookings without a lift (`loose`), and the finished ones (`ready`).
 * An entry of a queue is { id, at, row } for a car in the shop or what expectedToday gives for a booking; `at` is its
 * hour, if it has one today. `until`: when a free lift is needed next, or null.
 *   { lanes: [{ bay, on, queue, until }], loose: [entry], ready: { rows, amount } }
 */
export function shopFloor(rows, { bays, expected, now }) {
	const today = dayOfInstant(now);
	const working = rows.filter((row) => row.order.status !== "ready");
	const lanes = bays.map((bay) => {
		const on = working
			.filter((row) => row.order.bayId === bay.id && row.order.status === "in_progress")
			.sort((a, b) => Number(isRunning(b.order)) - Number(isRunning(a.order)) || byExit(a, b))[0];
		return { bay, on: on ?? null, queue: [], until: null };
	});
	const loose = [];
	const queueOf = (bayId) => lanes.find((lane) => lane.bay.id === bayId)?.queue ?? loose;
	const taken = new Set(lanes.map((lane) => lane.on?.id));
	for (const row of working) {
		if (taken.has(row.id)) continue;
		const start = row.appointment?.start;
		queueOf(row.order.bayId).push({ id: row.id, at: start && dayOfInstant(start) === today ? start : null, row });
	}
	for (const entry of expected) queueOf(entry.booking.bayId).push(entry);
	const arrived = (entry) => entry.row?.trip.arrived ?? NEVER;
	const byHour = (a, b) => compare(a.at ?? NEVER, b.at ?? NEVER) || compare(arrived(a), arrived(b));
	for (const lane of lanes) {
		lane.queue.sort(byHour);
		if (!lane.on) lane.until = lane.queue.find((entry) => entry.at > now)?.at ?? null;
	}
	return { lanes, loose: loose.sort(byHour), ready: shopStages(rows).ready };
}

// What can go on a lift: approved jobs, work that has no lift of its own, jobs whose parts may have come.
const CAN_GO = ["approved", "in_progress", "waiting_parts"];

/**
 * The cars for a free lift: its own first, then the ones waiting elsewhere; jobs in CAN_GO's order, then the bookings
 * of the day. A booking planned on another lift stays there.
 *   { own: [entry], others: [entry] }
 */
export function carsForLift({ lanes, loose }, bayId) {
	const rank = (entry) => (entry.row ? CAN_GO.indexOf(entry.row.order.status) : CAN_GO.length);
	const pick = (entries) => entries.filter((entry) => rank(entry) >= 0).sort((a, b) => rank(a) - rank(b));
	const elsewhere = lanes.filter((lane) => lane.bay.id !== bayId).flatMap((lane) => lane.queue.filter((entry) => entry.row));
	return {
		own: pick(lanes.find((lane) => lane.bay.id === bayId)?.queue ?? []),
		others: pick([...loose, ...elsewhere]),
	};
}

// ── the cars that left ──

/** What was done to a car: its operations, or what the client asked for while it has none. */
export const workDone = (order) =>
	operationLines(order.lines)
		.map((line) => line.description)
		.filter(Boolean)
		.join(", ") || String(order.complaint ?? "").split("\n")[0].trim();

/**
 * Every job as a line of the history, the latest first, with what it is found by. `at` is when it ended: handed over,
 * cancelled or refused; for a car still in the shop, when it came in.
 *   { id, order, vehicle, customer, mechanic, invoice, payments, total, left, at, group: "delivered" | "cancelled" | "open", work, hay }
 */
export function historyRows({ workOrders, ...records }) {
	return Object.values(workOrders)
		.map((order) => {
			const row = jobRow(order, records);
			const { vehicle, customer, invoice } = row;
			const group = isOpen(order) ? "open" : order.status === "delivered" ? "delivered" : "cancelled";
			const at = (group === "open" ? order.receivedAt : order.dates?.[order.status]) ?? order.createdAt;
			const work = workDone(order);
			const words = [
				`#${order.number}`,
				vehicleName(vehicle),
				vehicle && `${formatPlate(vehicle.plate)} ${normalizePlate(vehicle.plate)}`,
				customer?.name,
				invoice?.number != null && `${formatInvoiceNumber(invoice.series, invoice.number)} ${invoice.number}`,
				work,
				order.title,
				order.complaint,
			];
			return { ...row, at, group, work, hay: fold(words.filter(Boolean).join(" ")) };
		})
		.sort((a, b) => compare(b.at, a.at) || b.order.number - a.order.number);
}

/**
 * The history for a search: the handed-over or the cancelled jobs by day, and how many of each it finds. A search also
 * says which of the cars it finds have not left yet (`open`).
 *   { rows, days: [{ day, rows, amount }], open: [row], counts: { delivered, cancelled } }
 */
export function shopHistory(rows, { group = "delivered", query = "" } = {}) {
	const tokens = queryTokens(query);
	const found = tokens.length ? rows.filter((row) => matchesTokens(row.hay, tokens)) : rows;
	const of = (key) => found.filter((row) => row.group === key);
	const shown = of(group);
	const days = [];
	for (const row of shown) {
		const day = dayOfInstant(row.at);
		if (days.at(-1)?.day !== day) days.push({ day, rows: [], amount: 0 });
		days.at(-1).rows.push(row);
		days.at(-1).amount += row.total;
	}
	return {
		rows: shown,
		days,
		open: tokens.length ? of("open") : [],
		counts: { delivered: of("delivered").length, cancelled: of("cancelled").length },
	};
}
