import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { CALENDAR_STATES, calendarState, dayLoad, isOpenDay, monthWeeks, shownDays, stepDay } from "./calendar.js";
import { addDaysISO, combineDateTime } from "./dates.js";

const HOURS = { open: "08:00", close: "18:00", days: [1, 2, 3, 4, 5, 6] };
const MONDAY = "2026-12-21";
const SATURDAY = "2026-12-26";
const SUNDAY = "2026-12-27";
const WEEK = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"];
const nothing = () => false;
const booking = (status, from = "09:00", to = "10:00") => ({ id: `${status}-${from}`, status, start: combineDateTime(MONDAY, from), end: combineDateTime(MONDAY, to) });

describe("calendarState", () => {
	test("a booking with no job: its own status", () => {
		assert.equal(calendarState(booking("scheduled")), "pending");
		assert.equal(calendarState(booking("confirmed")), "confirmed");
		assert.equal(calendarState(booking("arrived")), "shop");
		assert.equal(calendarState(booking("done")), "done");
		assert.equal(calendarState(booking("no_show")), "no_show");
		assert.equal(calendarState(booking("cancelled")), "cancelled");
	});

	test("once it became a job, the job's stage", () => {
		for (const status of ["estimate", "approved", "in_progress", "waiting_parts"]) assert.equal(calendarState(booking("arrived"), { status }), "shop");
		for (const status of ["ready", "delivered"]) assert.equal(calendarState(booking("arrived"), { status }), "done");
		assert.equal(calendarState(booking("arrived"), { status: "cancelled" }), "cancelled");
	});

	test("every state is one of the listed ones", () => {
		for (const status of ["scheduled", "confirmed", "arrived", "done", "no_show", "cancelled"]) assert.ok(CALENDAR_STATES.includes(calendarState(booking(status))));
	});
});

describe("dayLoad", () => {
	test("booked minutes against the open minutes of everyone who works", () => {
		const list = [booking("confirmed", "09:00", "11:00"), booking("scheduled", "09:00", "10:00"), booking("arrived", "12:00", "13:00")];
		assert.deepEqual(dayLoad(list, { day: MONDAY, hours: HOURS, people: 2 }), { count: 3, minutes: 240, open: 1200, share: 0.2 });
	});

	test("cancelled bookings and no-shows take no time", () => {
		const list = [booking("cancelled"), booking("no_show"), booking("done")];
		assert.deepEqual(dayLoad(list, { day: MONDAY, hours: HOURS }), { count: 1, minutes: 60, open: 600, share: 0.1 });
	});

	test("a closed day has no share", () => {
		assert.deepEqual(dayLoad([booking("confirmed")], { day: SUNDAY, hours: HOURS }), { count: 1, minutes: 60, open: 0, share: null });
		assert.equal(isOpenDay(SUNDAY, HOURS), false);
	});
});

describe("shownDays", () => {
	test("a closed day has a column only when it is today or has bookings", () => {
		assert.deepEqual(shownDays(WEEK, { hours: HOURS, today: MONDAY, booked: nothing }), WEEK.slice(0, 6));
		assert.deepEqual(shownDays(WEEK, { hours: HOURS, today: SUNDAY, booked: nothing }), WEEK);
		assert.deepEqual(shownDays(WEEK, { hours: HOURS, today: MONDAY, booked: (day) => day === SUNDAY }), WEEK);
		assert.deepEqual(shownDays(WEEK, { hours: HOURS, today: MONDAY, booked: nothing, all: true }), WEEK);
	});

	test("a shop with no working day set still sees its week", () => {
		assert.deepEqual(shownDays(WEEK, { hours: { ...HOURS, days: [] }, today: "2026-01-01", booked: nothing }), WEEK);
	});
});

describe("monthWeeks", () => {
	// December 2026 starts on a Tuesday and ends on a Thursday: five weeks, in a grid of six.
	const GRID = Array.from({ length: 42 }, (_, i) => addDaysISO("2026-11-30", i));
	const month = "2026-12";

	test("only the weeks with a day of the month, without the closed weekday", () => {
		const weeks = monthWeeks(GRID, { month, hours: HOURS, today: MONDAY, booked: nothing });
		assert.equal(weeks.length, 5);
		assert.deepEqual(weeks[0], ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
		assert.equal(weeks[4].at(-1), "2027-01-02");
	});

	test("one booking on a closed weekday brings its column back in every week", () => {
		const weeks = monthWeeks(GRID, { month, hours: HOURS, today: MONDAY, booked: (day) => day === SUNDAY });
		assert.ok(weeks.every((week) => week.length === 7));
		assert.ok(monthWeeks(GRID, { month, hours: HOURS, today: MONDAY, booked: nothing, all: true }).every((week) => week.length === 7));
		assert.ok(monthWeeks(GRID, { month, hours: { ...HOURS, days: [] }, today: "2026-01-01", booked: nothing }).every((week) => week.length === 7));
	});
});

describe("stepDay", () => {
	test("‹ › step over closed days with nothing booked", () => {
		assert.equal(stepDay(SATURDAY, 1, { hours: HOURS, booked: nothing }), "2026-12-28");
		assert.equal(stepDay("2026-12-28", -1, { hours: HOURS, booked: nothing }), SATURDAY);
		assert.equal(stepDay(SATURDAY, 1, { hours: HOURS, booked: (day) => day === SUNDAY }), SUNDAY);
		assert.equal(stepDay(SATURDAY, 1, { hours: HOURS, booked: nothing, all: true }), SUNDAY);
	});

	test("a shop with no working day set moves one day at a time", () => {
		assert.equal(stepDay(SATURDAY, 1, { hours: { ...HOURS, days: [] }, booked: nothing }), SUNDAY);
	});
});
