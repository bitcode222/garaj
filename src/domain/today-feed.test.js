import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { bookingDays, buildTodayCategories, buildTodayFeed, feedParts } from "./today-feed.js";

// 16 Dec 2026, 12:00 in Bucharest.
const now = "2026-12-16T10:00:00.000Z";
const at = (day, time) => new Date(`${day}T${time}:00+02:00`).toISOString();
const booking = (id, start, status = "scheduled", customerId = `c-${id}`) => ({ id, start, end: start, status, customerId, vehicleId: `v-${id}` });

describe("feedParts", () => {
	test("a booking whose time passed is late, one still to come today is coming, an unconfirmed one is new", () => {
		const parts = feedParts({
			now,
			appointments: [booking("a", at("2026-12-16", "09:00"), "confirmed"), booking("b", at("2026-12-16", "15:00"), "confirmed"), booking("c", at("2026-12-17", "10:00")), booking("d", at("2026-12-22", "10:00"))],
		});
		const kind = Object.fromEntries(parts.map((p) => [p.appointmentId, [p.kind, p.rank]]));
		assert.deepEqual(kind, { a: ["late", 0], b: ["coming", 1], c: ["booking", 1], d: ["booking", 3] });
	});

	test("cancelled, old and far-off bookings are left out", () => {
		const parts = feedParts({
			now,
			appointments: [booking("x", at("2026-12-16", "15:00"), "cancelled"), booking("old", at("2026-12-10", "10:00")), booking("far", at("2027-01-20", "10:00")), booking("later", at("2026-12-18", "10:00"), "confirmed")],
		});
		assert.deepEqual(parts, []);
	});

	test("reminders: overdue ones before those coming up, tomorrow's booking reminder is left to the booking", () => {
		const parts = feedParts({
			now,
			reminders: [
				{ key: "itp:v1:2026-12-01", type: "itp", urgency: "expired", due: "2026-12-01", customerId: "c1" },
				{ key: "rca:v2:2026-12-30", type: "rca", urgency: "soon", due: "2026-12-30", customerId: "c2" },
				{ key: "tomorrow:a", type: "tomorrow", urgency: "info", due: "2026-12-17", customerId: "c3" },
			],
		});
		assert.deepEqual(parts.map((p) => [p.key, p.rank]), [["reminder:itp:v1:2026-12-01", 4], ["reminder:rca:v2:2026-12-30", 5]]);
	});

	test("only messages from customers that wait are listed", () => {
		const parts = feedParts({
			now,
			messages: [
				{ id: "m1", direction: "in", customerId: "c1", receivedAt: now },
				{ id: "m2", direction: "in", customerId: "c1", receivedAt: now, handledAt: now },
				{ id: "m3", direction: "out", customerId: "c1", receivedAt: now },
			],
		});
		assert.deepEqual(parts.map((p) => p.key), ["message:m1"]);
	});

	test("a car delivered lately without a review request asks for one", () => {
		const job = (id, delivered) => ({ id, status: "delivered", customerId: "c1", dates: { delivered } });
		const parts = feedParts({
			now,
			workOrders: [job("w1", at("2026-12-15", "17:00")), job("w2", at("2026-12-01", "17:00")), job("w3", at("2026-12-16", "09:00"))],
			reviews: [{ workOrderId: "w3", requests: [{ at: now, channel: "sms" }] }],
		});
		assert.deepEqual(parts.map((p) => [p.key, p.rank]), [["review:w1", 6]]);
	});
});

describe("buildTodayFeed", () => {
	test("one row per person, ordered by its most urgent part", () => {
		const rows = buildTodayFeed({
			now,
			appointments: [booking("a", at("2026-12-22", "10:00"), "scheduled", "c1"), booking("b", at("2026-12-16", "15:00"), "confirmed", "c2")],
			messages: [{ id: "m1", direction: "in", customerId: "c1", receivedAt: at("2026-12-16", "08:00") }],
			reminders: [{ key: "itp:v9:2026-12-01", type: "itp", urgency: "expired", due: "2026-12-01", customerId: "c3" }],
		});
		assert.deepEqual(rows.map((r) => [r.key, r.rank, r.parts.map((p) => p.kind)]), [
			["customer:c2", 1, ["coming"]],
			["customer:c1", 2, ["message", "booking"]],
			["customer:c3", 4, ["reminder"]],
		]);
	});

	test("a handled part is crossed out; a row with all parts handled goes first", () => {
		const rows = buildTodayFeed({
			now,
			appointments: [booking("b", at("2026-12-16", "15:00"), "confirmed", "c2")],
			messages: [{ id: "m1", direction: "in", customerId: "c1", receivedAt: now }],
			done: [{ key: "message:m1", customerId: "c1", label: "Mesaj", at: now }],
		});
		assert.deepEqual(rows.map((r) => [r.key, r.done]), [["customer:c1", true], ["customer:c2", false]]);
		assert.equal(rows[0].parts[0].done, true);
	});

	test("a handled part that no longer waits is kept from the device's record", () => {
		const rows = buildTodayFeed({ now, done: [{ key: "booking:a", kind: "booking", customerId: "c1", label: "Programare confirmată", at: now }] });
		assert.equal(rows.length, 1);
		assert.equal(rows[0].done, true);
		assert.equal(rows[0].parts[0].gone, true);
		assert.equal(rows[0].parts[0].label, "Programare confirmată");
	});

	test("a part with no customer is a row of its own", () => {
		const rows = buildTodayFeed({ now, messages: [{ id: "m1", direction: "in", receivedAt: now }, { id: "m2", direction: "in", receivedAt: now }] });
		assert.deepEqual(rows.map((r) => r.key), ["message:m1", "message:m2"]);
	});

	test("nothing waiting: no rows", () => {
		assert.deepEqual(buildTodayFeed({ now }), []);
	});
});

describe("buildTodayCategories", () => {
	test("each part goes to its category; a person with parts in two categories is a row in each", () => {
		const cats = buildTodayCategories({
			now,
			appointments: [booking("a", at("2026-12-16", "09:00"), "confirmed", "c1")],
			messages: [
				{ id: "m1", channel: "sms", direction: "in", customerId: "c1", receivedAt: now },
				{ id: "m2", channel: "review", direction: "in", customerId: "c2", receivedAt: now },
			],
			reminders: [
				{ key: "unpaid:i1", type: "unpaid", urgency: "overdue", due: "2026-12-01", customerId: "c3" },
				{ key: "pickup:w1", type: "pickup", urgency: "soon", due: "2026-12-15", customerId: "c4" },
			],
			done: [{ key: "review:w9", kind: "review", customerId: "c5", label: "Recenzie cerută", at: now }],
		});
		assert.deepEqual(
			cats.map((c) => [c.id, c.rows.map((r) => r.key), c.open, c.urgent]),
			[
				["bookings", ["customer:c1"], 1, 1],
				["messages", ["customer:c1"], 1, 0],
				["contact", ["customer:c4"], 1, 0],
				["money", ["customer:c3"], 1, 1],
				["reviews", ["customer:c5", "customer:c2"], 1, 0],
			],
		);
	});
});

describe("bookingDays", () => {
	const list = [booking("late", at("2026-12-15", "09:00"), "confirmed"), booking("noon", at("2026-12-16", "15:00")), booking("fri", at("2026-12-18", "10:00")), booking("ok", at("2026-12-18", "12:00"), "confirmed")];
	const appointments = Object.fromEntries(list.map((a) => [a.id, a]));
	const rows = (done = []) => buildTodayCategories({ now, appointments: list, done }).find((c) => c.id === "bookings").rows;

	test("a page per day, late ones on today's, by time", () => {
		const days = bookingDays({ rows: rows(), appointments, today: "2026-12-16" });
		assert.deepEqual(days.map((d) => [d.day, d.open.map((p) => p.appointmentId)]), [["2026-12-16", ["late", "noon"]], ["2026-12-18", ["fri"]]]);
	});

	test("a confirmed booking stays on its own day, to be undone there", () => {
		const done = [{ key: "booking:ok", kind: "booking", category: "bookings", customerId: "c-ok", label: "Confirmată", at: now }];
		const days = bookingDays({ rows: rows(done), appointments, today: "2026-12-16" });
		assert.deepEqual(days[1].done.map((p) => p.key), ["booking:ok"]);
		assert.deepEqual(days[0].done, []);
	});

	test("today is there even with nothing in it", () => {
		assert.deepEqual(bookingDays({ rows: [], today: "2026-12-16" }), [{ day: "2026-12-16", done: [], open: [] }]);
	});
});
