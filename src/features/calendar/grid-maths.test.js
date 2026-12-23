import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { placeEvents, shownHours, slotAt } from "./grid-maths.js";

const SHOP = { open: 8 * 60, close: 18 * 60 };
const at = (id, from, to, rank = 0) => ({ id, start: from * 60, end: to * 60, rank });
const lanesOf = (list) => Object.fromEntries(list.map((p) => [p.id, [p.lane, p.lanes, p.span]]));

describe("shownHours", () => {
	test("the shop's hours, with room on each side when asked", () => {
		assert.deepEqual(shownHours(SHOP), { start: 480, end: 1080 });
		assert.deepEqual(shownHours(SHOP, [], 60), { start: 420, end: 1140 });
		assert.deepEqual(shownHours({ open: 8 * 60 + 30, close: 17 * 60 + 30 }), { start: 480, end: 1080 });
	});

	test("stretched over bookings outside them, never past the day", () => {
		assert.deepEqual(shownHours(SHOP, [{ start: 6 * 60 + 15, end: 7 * 60 }]), { start: 360, end: 1080 });
		assert.deepEqual(shownHours(SHOP, [{ start: 22 * 60, end: 24 * 60 }], 60), { start: 420, end: 1440 });
		assert.deepEqual(shownHours({ open: 0, close: 1440 }, [], 60), { start: 0, end: 1440 });
	});
});

describe("placeEvents", () => {
	test("bookings one after the other each take the whole column", () => {
		assert.deepEqual(lanesOf(placeEvents([at("a", 8, 9), at("b", 9, 10)])), { a: [0, 1, 1], b: [0, 1, 1] });
	});

	test("at the same time: side by side, in the mechanics' order", () => {
		assert.deepEqual(lanesOf(placeEvents([at("b", 8, 10, 2), at("a", 8, 9, 1)])), { a: [0, 2, 1], b: [1, 2, 1] });
	});

	test("a booking widens over lanes nobody uses at its time", () => {
		// a, b and c overlap at nine; d comes later, next to a only.
		const placed = lanesOf(placeEvents([at("a", 8, 12), at("b", 9, 10, 1), at("c", 9, 10, 2), at("d", 10, 11)]));
		assert.deepEqual(placed, { a: [0, 3, 1], b: [1, 3, 1], c: [2, 3, 1], d: [1, 3, 2] });
	});

	test("a group ends where everything in it has ended", () => {
		const placed = lanesOf(placeEvents([at("a", 8, 10), at("b", 9, 11), at("c", 11, 12)]));
		assert.deepEqual(placed, { a: [0, 2, 1], b: [1, 2, 1], c: [0, 1, 1] });
	});

	test("nothing booked, nothing placed", () => {
		assert.deepEqual(placeEvents([]), []);
	});
});

describe("slotAt", () => {
	test("the half hour under the pointer, inside the hours shown", () => {
		const hours = { start: 480, end: 1080 };
		assert.equal(slotAt(9 * 60 + 29, hours), 540);
		assert.equal(slotAt(9 * 60 + 31, hours), 570);
		assert.equal(slotAt(9 * 60 + 31, hours, 15), 570);
		assert.equal(slotAt(100, hours), 480);
		assert.equal(slotAt(1200, hours), 1050);
	});
});
