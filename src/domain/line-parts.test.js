import { test } from "node:test";
import assert from "node:assert/strict";
import { partOperation, partsByOperation } from "./line-parts.js";
import { draftBehindOrder, toInvoiceDraft } from "./work-order.js";

const labor = (id, more) => ({ id, kind: "labor", description: id, qty: 1, unitPrice: 100, ...more });
const part = (id, operationId, more) => ({ id, kind: "part", description: id, qty: 1, unitPrice: 100, ...(operationId === undefined ? null : { operationId }), ...more });
const counts = (lines) => {
	const { operations, loose } = partsByOperation(lines);
	return [operations.map((o) => [o.line.id, o.parts]), loose];
};

test("parts are counted at their operation, the others apart", () => {
	assert.deepEqual(counts([labor("a"), part("p1", "a"), part("p2", "a"), labor("b"), part("p3", "b"), part("p4"), part("p5", null), { id: "f", kind: "fee" }]), [[["a", 2], ["b", 1]], 2]);
	assert.deepEqual(counts(undefined), [[], 0]);
});

test("pieces are counted by quantity, what is measured counts once", () => {
	assert.deepEqual(counts([labor("a"), part("plugs", "a", { qty: 4, unit: "buc" }), part("oil", "a", { qty: 4.5, unit: "l" })]), [[["a", 5]], 0]);
});

test("a single operation takes the parts nobody placed, but not one marked without operation", () => {
	assert.deepEqual(counts([labor("a"), part("p1"), part("p2", null)]), [[["a", 1]], 1]);
});

test("a deleted or refused operation leaves its parts unplaced; refused parts are not counted", () => {
	const lines = [labor("a"), labor("b"), labor("c", { refused: true }), part("p1", "gone"), part("p2", "c"), part("p3", "a", { refused: true })];
	assert.deepEqual(counts(lines), [[["a", 0], ["b", 0]], 2]);
	assert.equal(partOperation(lines[3], lines), null);
});

test("the link stays on the job: the invoice does not carry it, and changing it does not outdate a draft", () => {
	const settings = { invoicing: { vatPayer: true, vatRate: 21, series: "A", dueDays: 5 } };
	const order = { id: "o", lines: [labor("a"), labor("b"), part("p", "a")] };
	const draft = toInvoiceDraft(order, { settings, today: "2026-12-22" });
	assert.ok(draft.lines.every((l) => !("operationId" in l)));
	const moved = { ...order, lines: order.lines.map((l) => (l.id === "p" ? { ...l, operationId: "b" } : l)) };
	assert.equal(draftBehindOrder(draft, moved, { settings }), false);
});
