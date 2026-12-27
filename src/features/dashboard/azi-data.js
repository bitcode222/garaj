// What Azi shows (docs/DESIGN.md §4, Azi A and B), worked out from the collections. Pure: no store, no React.

import { dayOfInstant } from "../../domain/dates.js";
import { isOpenDay } from "../../domain/shop-hours.js";
import { isRunning, runningEntry } from "../../domain/work-clock.js";
import { OPEN_STATUSES } from "../../domain/work-order.js";

// The cars in the shop, the ones being worked on first, then what waits, then what is ready.
const RANK = { in_progress: 0, approved: 1, waiting_parts: 2, estimate: 3, ready: 4 };

/** The open jobs, in the order of the shop floor: running first, then by stage, the most recently touched first. */
export function shopJobs(workOrders) {
	return Object.values(workOrders)
		.filter((o) => OPEN_STATUSES.includes(o.status))
		.sort((a, b) => Number(isRunning(b)) - Number(isRunning(a)) || RANK[a.status] - RANK[b.status] || String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));
}

/** Azi's chips over the covers: which stages each one keeps. */
export const JOB_FILTERS = [
	{ value: "all", label: "Toate", keep: () => true },
	{ value: "work", label: "În lucru", keep: (o) => o.status === "in_progress" },
	{ value: "wait", label: "Așteaptă", keep: (o) => ["estimate", "approved", "waiting_parts"].includes(o.status) },
	{ value: "ready", label: "Gata", keep: (o) => o.status === "ready" },
];

/** Today's bookings, not called off, by their start. */
export function todaysBookings(appointments, today) {
	return Object.values(appointments)
		.filter((a) => a.status !== "cancelled" && a.start && dayOfInstant(a.start) === today)
		.sort((a, b) => a.start.localeCompare(b.start));
}

/** What the day's lanes can be: a lane per lift, or a lane per mechanic (owner, 20 Nov 2026). */
export const LANE_KINDS = {
	bay: { field: "bayId", collection: "bays", label: "Elevatoare", one: "elevator", loose: "Fără loc", newName: "Elevator nou" },
	staff: { field: "staffId", collection: "staff", label: "Mecanici", one: "mecanic", loose: "Fără mecanic", newName: "Mecanic nou" },
};

/**
 * Azi B: the day as lanes, one per lift (`by: "bay"`, the default) or per mechanic (`by: "staff"`). A booking is a
 * block from its start to its end, dashed while the car is not in yet; work logged on a job (a running clock included)
 * is a block where the job sits, unless its booking is already drawn. What has no lift (no mechanic) goes in a lane of
 * its own, last. `rows` are the bays or the staff, ordered by `order`.
 */
export function dayLanes({ by = "bay", rows, bays, appointments, workOrders, today, now }) {
	const kind = LANE_KINDS[by];
	const lanes = Object.values(rows ?? bays ?? {})
		.filter((r) => r.active !== false)
		.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.name).localeCompare(String(b.name)))
		.map((row) => ({ id: row.id, name: row.name, blocks: [] }));
	const loose = { id: null, name: kind.loose, blocks: [] };
	const laneOf = (id) => lanes.find((lane) => lane.id === id) ?? loose;
	const drawn = new Set();
	for (const booking of todaysBookings(appointments, today)) {
		if (booking.status === "no_show") continue;
		const order = booking.workOrderId ? workOrders[booking.workOrderId] : null;
		if (order) drawn.add(order.id);
		laneOf(booking[kind.field]).blocks.push({
			key: booking.id,
			kind: "booking",
			appointment: booking,
			order,
			start: booking.start,
			end: booking.end ?? booking.start,
			planned: !["arrived", "done"].includes(booking.status),
			running: Boolean(order && isRunning(order)),
		});
	}
	const dayStart = `${today}T00:00:00`;
	for (const order of Object.values(workOrders)) {
		if (drawn.has(order.id)) continue;
		for (const entry of order.timeLog ?? []) {
			const end = entry.end ?? now;
			if (dayOfInstant(end) !== today && dayOfInstant(entry.start) !== today) continue;
			const start = dayOfInstant(entry.start) === today ? entry.start : new Date(dayStart).toISOString();
			laneOf(order[kind.field]).blocks.push({ key: entry.id ?? `${order.id}-${entry.start}`, kind: "work", order, entryId: entry.id ?? null, start, end, planned: false, running: runningEntry(order) === entry });
		}
	}
	const all = loose.blocks.length ? [...lanes, loose] : lanes;
	for (const lane of all) lane.levels = stackBlocks(lane.blocks);
	return all;
}

/** The same rows across several days: each row has its blocks by day, and as many levels as its busiest day. */
export function rangeLanes({ days, ...rest }) {
	const rows = new Map();
	for (const day of days) {
		for (const lane of dayLanes({ ...rest, today: day })) {
			const key = lane.id ?? "loose";
			if (!rows.has(key)) rows.set(key, { id: lane.id, name: lane.name, levels: 1, days: {} });
			const row = rows.get(key);
			row.days[day] = lane.blocks;
			row.levels = Math.max(row.levels, lane.levels);
		}
	}
	const all = [...rows.values()];
	return [...all.filter((row) => row.id), ...all.filter((row) => !row.id)];
}

/** The start (in minutes) of a card of `minutes` dropped `px` into a day `width` wide: on the quarter hour, inside the opening hours. */
export function dropMinute({ px, width, from, to, minutes, snap = 15 }) {
	const raw = from + (px / width) * (to - from);
	const snapped = from + Math.round((raw - from) / snap) * snap;
	return Math.max(from, Math.min(snapped, Math.max(from, to - minutes)));
}

/**
 * A closed day folds to a strip on the board, unless it is today, holds a card (nothing gets hidden) or was opened by
 * hand. With no working day set at all, nothing folds.
 */
export function isFoldedDay(day, { openDays, hours = { days: openDays }, today, busy, unfolded }) {
	if (!openDays.length || isOpenDay(day, hours)) return false;
	return day !== today && !busy.has(day) && !unfolded.has(day);
}

/** Where each day of the rail starts, in px, from their widths; the last value is the rail's whole width. */
export function railOffsets(widths) {
	const offsets = [0];
	for (const width of widths) offsets.push(offsets.at(-1) + width);
	return offsets;
}

/** The place at `x` px as a day index plus the part of that day: days of any width, inside the rail. */
export function railAt(offsets, x) {
	const days = offsets.length - 1;
	if (days < 1 || x <= 0) return 0;
	if (x >= offsets[days]) return days;
	let low = 0;
	let high = days - 1;
	while (low < high) {
		const middle = Math.ceil((low + high) / 2);
		if (offsets[middle] <= x) low = middle;
		else high = middle - 1;
	}
	return low + (x - offsets[low]) / (offsets[low + 1] - offsets[low]);
}

/** The px of a place from `railAt`. */
export function railX(offsets, pos) {
	const days = offsets.length - 1;
	if (pos <= 0) return 0;
	if (pos >= days) return offsets[days];
	const i = Math.floor(pos);
	return offsets[i] + (pos - i) * (offsets[i + 1] - offsets[i]);
}

const STACK_MIN = 15 * 60000; // a card is at least a quarter hour wide when deciding what overlaps

/**
 * Cards on one row that overlap in time go on separate levels (each block gets `level`, 0 first), so none hides
 * another; returns how many levels the row needs (at least 1). Blocks are sorted by start.
 */
export function stackBlocks(blocks) {
	const ends = [];
	blocks.sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || Date.parse(b.end) - Date.parse(a.end));
	for (const block of blocks) {
		const start = Date.parse(block.start);
		const end = Math.max(Date.parse(block.end), start + STACK_MIN);
		let level = ends.findIndex((until) => until <= start);
		if (level < 0) level = ends.length;
		ends[level] = end;
		block.level = level;
	}
	return Math.max(1, ends.length);
}

/** The lane ids after dragging `from` onto `to`'s place (the rest keep their order). */
export function moveLane(ids, from, to) {
	const list = ids.filter((id) => id !== from);
	const at = list.indexOf(to);
	if (from === to || at < 0 || !ids.includes(from)) return ids;
	list.splice(ids.indexOf(from) < ids.indexOf(to) ? at + 1 : at, 0, from);
	return list;
}
