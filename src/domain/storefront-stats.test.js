import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { changePct, localRequests, storefrontStats } from "./storefront-stats.js";

const today = "2026-12-16";

describe("storefrontStats", () => {
	test("views today, this week against the last, the month and a 14-day line", () => {
		const views = [
			{ day: "2026-12-16", views: 12 },
			{ day: "2026-12-10", views: 8 }, // this week (16 back to 10)
			{ day: "2026-12-09", views: 10 }, // last week
			{ day: "2026-11-01", views: 99 }, // older than 30 days
		];
		const { views: v } = storefrontStats({ today, views });
		assert.deepEqual([v.today, v.week, v.weekChange, v.month], [12, 20, 100, 30]);
		assert.equal(v.series.length, 14);
		assert.equal(v.series.at(-1), 12);
	});

	test("requests: waiting, taken, turned down and the share taken of those decided; conversion against views", () => {
		const requests = [
			{ status: "requested", day: "2026-12-15" },
			{ status: "confirmed", day: "2026-12-14" },
			{ status: "done", day: "2026-12-01" },
			{ status: "declined", day: "2026-12-02" },
			{ status: "cancelled", day: "2026-12-03" },
			{ status: "confirmed", day: "2026-10-01" }, // too old
		];
		const stats = storefrontStats({ today, views: [{ day: "2026-12-16", views: 200 }], requests });
		assert.deepEqual(stats.requests, { month: 5, waiting: 1, taken: 2, turnedDown: 1, takenPct: 67 });
		assert.equal(stats.conversionPct, 2.5);
	});

	test("no Worker: views unknown, not zero", () => {
		const stats = storefrontStats({ today, requests: [] });
		assert.equal(stats.views, null);
		assert.equal(stats.conversionPct, null);
		assert.equal(stats.requests.takenPct, null);
	});

	test("the app's own online bookings stand in for the Worker's requests", () => {
		const list = localRequests([
			{ source: "online", status: "scheduled", createdAt: "2026-12-15T09:00:00.000Z" },
			{ source: "online", status: "cancelled", cancelReason: { code: "client" }, createdAt: "2026-12-15T09:00:00.000Z" },
			{ source: "online", status: "cancelled", createdAt: "2026-12-15T09:00:00.000Z" },
			{ source: "phone", status: "confirmed", createdAt: "2026-12-15T09:00:00.000Z" },
		]);
		assert.deepEqual(list.map((r) => r.status), ["requested", "cancelled", "declined"]);
	});

	test("change in percent, none against nothing", () => {
		assert.equal(changePct(15, 10), 50);
		assert.equal(changePct(5, 0), null);
	});
});
