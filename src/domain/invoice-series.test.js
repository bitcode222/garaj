import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { draftSeries, withNewSeries } from "./invoice-series.js";

describe("invoice series", () => {
	it("moves GRJ to NCM once; typed again, it stays", () => {
		const moved = withNewSeries({ series: "GRJ", dueDays: 14 });
		assert.deepEqual(moved, { series: "NCM", dueDays: 14, seriesMoved: true });
		assert.equal(withNewSeries({ ...moved, series: "GRJ" }).series, "GRJ");
	});
	it("leaves a series the shop chose", () => {
		assert.equal(withNewSeries({ series: "ABC" }).series, "ABC");
	});
	it("takes drafts along, never an issued or a cancelled invoice", () => {
		assert.equal(draftSeries({ status: "draft", number: null, series: "GRJ" }, "NCM").series, "NCM");
		assert.equal(draftSeries({ status: "draft", number: null, series: "ABC" }, "NCM").series, "ABC");
		for (const status of ["issued", "cancelled"]) assert.equal(draftSeries({ status, number: 7, series: "GRJ" }, "NCM").series, "GRJ");
	});
});
