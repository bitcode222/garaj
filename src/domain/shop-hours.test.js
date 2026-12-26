import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { combineDateTime } from "./dates.js";
import { openSlots } from "./online-booking.js";
import { bookingsOutside, datesProblem, hoursOn, hoursText, isOpenDay, legalHolidays, longestHours, missingHolidays, openMinutes, orthodoxEaster, shopStatus, timesProblem, weekRows, widestHours, withDay, withWeek } from "./shop-hours.js";

const HOURS = { open: "08:00", close: "18:00", days: [1, 2, 3, 4, 5, 6] };
const TUESDAY = "2026-12-22";
const SATURDAY = "2026-12-26";
const SUNDAY = "2026-12-27";
const MONDAY = "2026-12-28";
const at = (day, time, hours = HOURS) => shopStatus(combineDateTime(day, time), hours);

describe("shopStatus", () => {
	test("open from the opening minute until the closing one", () => {
		assert.deepEqual(at(TUESDAY, "08:00"), { open: true, until: "18:00" });
		assert.deepEqual(at(TUESDAY, "11:20"), { open: true, until: "18:00" });
		assert.deepEqual(at(TUESDAY, "17:59"), { open: true, until: "18:00" });
		assert.equal(at(TUESDAY, "18:00").open, false);
	});

	test("in the morning it is closed until it opens the same day", () => {
		assert.deepEqual(at(TUESDAY, "07:59"), { open: false, day: TUESDAY, from: "08:00" });
		assert.deepEqual(at(TUESDAY, "00:00"), { open: false, day: TUESDAY, from: "08:00" });
	});

	test("in the evening it is closed until the next working day", () => {
		assert.deepEqual(at(TUESDAY, "18:00"), { open: false, day: "2026-12-23", from: "08:00" });
		assert.deepEqual(at(SATURDAY, "20:15"), { open: false, day: MONDAY, from: "08:00" });
		assert.deepEqual(at(SUNDAY, "11:00"), { open: false, day: MONDAY, from: "08:00" });
	});

	test("a shop that works one day a week waits for that day, also across the year's end", () => {
		const hours = { ...HOURS, days: [4] };
		assert.deepEqual(at("2026-12-31", "19:00", hours), { open: false, day: "2027-01-07", from: "08:00" });
		assert.deepEqual(at("2026-12-28", "09:00", hours), { open: false, day: "2026-12-31", from: "08:00" });
	});

	test("nothing to say without a working day, or when it closes before it opens", () => {
		assert.equal(at(TUESDAY, "11:20", { ...HOURS, days: [] }), null);
		assert.equal(at(TUESDAY, "11:20", { ...HOURS, open: "18:00", close: "08:00" }), null);
		assert.equal(at(TUESDAY, "11:20", { ...HOURS, close: "" }), null);
	});
});

// Saturdays are shorter; closed from Christmas to the third, but for one morning.
const FULL = {
	...HOURS,
	week: [{ day: 6, open: "09:00", close: "13:00" }],
	special: [
		{ from: "2026-12-24", to: "2027-01-03", name: "Concediu" },
		{ from: "2026-12-29", to: "2026-12-29", name: "Inventar", open: "10:00", close: "12:00" },
	],
};

describe("a day's hours", () => {
	test("the usual ones, a day of the week with its own, closed", () => {
		assert.deepEqual(hoursOn("2026-12-18", FULL), { open: "08:00", close: "18:00" });
		assert.deepEqual(hoursOn("2026-12-19", FULL), { open: "09:00", close: "13:00" });
		assert.equal(hoursOn("2026-12-20", FULL), null);
		assert.deepEqual([600, 240, 0], ["2026-12-18", "2026-12-19", "2026-12-20"].map((day) => openMinutes(day, FULL)));
	});

	test("a special day wins over the week, a single day over the holiday around it", () => {
		assert.equal(isOpenDay("2026-12-24", FULL), false);
		assert.equal(isOpenDay("2027-01-03", FULL), false);
		assert.deepEqual(hoursOn("2026-12-29", FULL), { open: "10:00", close: "12:00" });
		assert.equal(isOpenDay("2027-01-04", FULL), true);
	});

	test("open or closed now looks past a holiday", () => {
		assert.deepEqual(at(SATURDAY, "11:00", FULL), { open: false, day: "2026-12-29", from: "10:00" });
		assert.deepEqual(at("2026-12-29", "11:00", FULL), { open: true, until: "12:00" });
		assert.deepEqual(at("2026-12-29", "12:00", FULL), { open: false, day: "2027-01-04", from: "08:00" });
		assert.deepEqual(at("2026-12-19", "13:00", FULL), { open: false, day: "2026-12-21", from: "08:00" });
	});

	test("the earliest opening and the latest closing of several days", () => {
		assert.deepEqual(widestHours(["2026-12-19", "2026-12-20"], FULL), { open: "09:00", close: "13:00" });
		assert.deepEqual(widestHours(["2026-12-20"], FULL), { open: "08:00", close: "18:00" });
		assert.deepEqual(longestHours(withDay(FULL, "2026-12-21", { open: "07:00", close: "20:00" }), "2026-12-20"), { open: "07:00", close: "20:00" });
		assert.deepEqual(longestHours(withDay(FULL, "2026-12-21", { open: "07:00", close: "20:00" }), "2026-12-22"), { open: "08:00", close: "18:00" });
	});

	test("in a message: one stretch when every day is the same", () => {
		assert.equal(hoursText(HOURS), "08:00–18:00");
		assert.equal(hoursText(FULL), "luni – vineri 08:00–18:00, sâmbătă 09:00–13:00");
	});

	test("online, a day offers only its own hours", () => {
		const starts = (day) => openSlots({ day, hours: FULL, minutes: 60, now: combineDateTime("2026-12-14", "08:00") }).length;
		assert.deepEqual([19, 7, 0, 0, 3], ["2026-12-18", "2026-12-19", "2026-12-20", "2026-12-28", "2026-12-29"].map(starts));
	});
});

describe("changing the hours", () => {
	test("the week goes into rows and comes back the same", () => {
		const rows = weekRows(FULL);
		assert.deepEqual(rows.map(({ day }) => day), [1, 2, 3, 4, 5, 6, 0]);
		assert.deepEqual(rows.at(-1), { day: 0, on: false, open: "08:00", close: "18:00" });
		assert.deepEqual(withWeek(FULL, rows), FULL);
	});

	test("the hours most days have become the usual ones", () => {
		const next = withWeek(HOURS, weekRows(HOURS).map((row) => (row.day === 1 ? row : { ...row, open: "09:00" })));
		assert.deepEqual([next.open, next.close, next.week], ["09:00", "18:00", [{ day: 1, open: "08:00", close: "18:00" }]]);
		assert.deepEqual(withWeek(HOURS, weekRows(HOURS).map((row) => ({ ...row, on: false }))).days, []);
	});

	test("one date: other hours, closed, and back", () => {
		const shorter = withDay(HOURS, TUESDAY, { open: "08:00", close: "14:00" });
		assert.deepEqual(hoursOn(TUESDAY, shorter), { open: "08:00", close: "14:00" });
		const closed = withDay(shorter, TUESDAY, {});
		assert.equal(hoursOn(TUESDAY, closed), null);
		assert.equal(closed.special.length, 1);
		assert.deepEqual(hoursOn(TUESDAY, withDay(closed, TUESDAY, null)), { open: "08:00", close: "18:00" });
	});

	test("what cannot be saved", () => {
		assert.equal(timesProblem({ open: "08:00", close: "18:00" }), null);
		assert.ok(timesProblem({ open: "18:00", close: "18:00" }) && timesProblem({ open: "", close: "18:00" }));
		assert.equal(datesProblem({ from: TUESDAY, to: TUESDAY }), null);
		assert.ok(datesProblem({ from: SATURDAY, to: TUESDAY }) && datesProblem({ from: "", to: "" }));
	});

	test("the bookings the new hours leave out", () => {
		const booking = (id, day, start, end, status = "scheduled") => ({ id, status, start: combineDateTime(day, start), end: combineDateTime(day, end) });
		const list = [booking("late", "2026-12-19", "12:30", "13:30"), booking("fits", "2026-12-19", "12:00", "13:00"), booking("closed", "2026-12-28", "10:00", "11:00"), booking("off", "2026-12-28", "10:00", "11:00", "cancelled"), booking("past", "2026-12-13", "10:00", "11:00")];
		assert.deepEqual(bookingsOutside(list, { now: combineDateTime("2026-12-14", "08:00"), hours: FULL }).map(({ id }) => id), ["late", "closed"]);
	});
});

describe("the legal holidays", () => {
	test("Orthodox Easter", () => {
		assert.deepEqual([2024, 2025, 2026, 2027, 2028].map(orthodoxEaster), ["2024-05-05", "2025-04-20", "2026-04-12", "2027-05-02", "2028-04-16"]);
	});

	test("Easter and Pentecost move, the rest stay", () => {
		const of = (name) => legalHolidays(2027).find((item) => item.name === name);
		assert.deepEqual([of("Vinerea Mare").from, of("Paște").to, of("Rusalii").from, of("Rusalii").to], ["2027-04-30", "2027-05-03", "2027-06-20", "2027-06-21"]);
		assert.equal(legalHolidays(2027).reduce((days, { from, to }) => days + (new Date(to) - new Date(from)) / 86400000 + 1, 0), 17);
	});

	test("only those ahead that are not already there", () => {
		const added = missingHolidays([], SATURDAY);
		assert.deepEqual([added[0].name, added[0].from, added.at(-1).from], ["Crăciun", "2026-12-25", "2027-12-25"]);
		assert.deepEqual(missingHolidays(added, SATURDAY), []);
	});
});
