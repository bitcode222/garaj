import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { combineDateTime } from "./dates.js";
import { shopStatus } from "./shop-hours.js";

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
