import { test } from "node:test";
import assert from "node:assert/strict";
import { appendJobLog, jobChanges } from "./job-log.js";
import { reservedByPart } from "./inventory.js";
import { approveEstimate, recordApproval } from "./lucrare.js";
import { copyOperation, jobOperations, moveOperation, withOperationState } from "./operations.js";
import { addEntry, removeEntry, resumeLineId, setLineDone, setLineState, steps } from "./work-clock.js";
import { invoiceLinesFromOrder, orderTotals } from "./work-order.js";

const NOW = "2026-12-25T10:00:00.000Z";
const settings = { invoicing: { vatPayer: false, vatRate: 21 } };
const labor = (id, more) => ({ id, kind: "labor", description: id, qty: 1, unit: "h", unitPrice: 100, ...more });
const part = (id, operationId, more) => ({ id, kind: "part", refId: `ref-${id}`, description: id, qty: 1, unit: "buc", unitPrice: 10, ...(operationId === undefined ? null : { operationId }), ...more });
const job = (lines, more) => ({ id: "j", status: "in_progress", lines, timeLog: [], ...more });
const ids = (lines) => lines.map((l) => l.id).join(" ");

test("an operation that cannot be done leaves the job with its parts, and comes back with them", () => {
	const order = job([labor("a"), part("p", "a"), part("no", "a", { refused: true }), labor("b", { note: "secret" })]);
	const off = setLineState(order, "a", "impossible", { now: NOW, reason: " Piesa nu se găsește " });
	assert.equal(off.lines[0].outcomeReason, "Piesa nu se găsește");
	assert.equal(orderTotals(off, settings).gross, 100);
	assert.deepEqual([...reservedByPart([off], new Map()).keys()], []);
	assert.equal(ids(jobOperations(off.lines)), "a b");
	assert.equal(steps(off).total, 1);
	const cancelled = setLineState(off, "a", "cancelled", { now: NOW });
	assert.equal(cancelled.lines[0].outcomeReason, undefined);
	const back = setLineState(cancelled, "a", "todo", { now: NOW });
	assert.deepEqual(back.lines, [{ ...order.lines[0], done: false }, ...order.lines.slice(1)]);
});

test("incomplete stays billed, is not worked on next, and a tick finishes it", () => {
	const order = setLineState(job([labor("a"), labor("b")], { timeLog: [{ id: "t", lineId: "a", start: "2026-12-25T08:00:00.000Z", end: "2026-12-25T09:00:00.000Z" }] }), "a", "incomplete", { now: NOW });
	assert.equal(orderTotals(order, settings).gross, 200);
	assert.equal(steps(order).current.id, "b");
	assert.equal(resumeLineId(order), "b");
	const done = setLineDone(order, "a", true, { now: NOW });
	assert.deepEqual([done.lines[0].done, "outcome" in done.lines[0]], [true, false]);
});

test("a single operation takes the parts nobody placed off with it", () => {
	const lines = withOperationState([labor("a"), part("p")], "a", "cancelled");
	assert.ok(lines.every((l) => l.refused));
	assert.ok(withOperationState(lines, "a", "done").every((l) => !l.refused));
	assert.throws(() => withOperationState(lines, "zz", "done"), { code: "line_not_found" });
	assert.throws(() => withOperationState(lines, "a", "maybe"), { code: "invalid" });
});

test("what the client refused is not one of the job's operations, and a later yes leaves what the shop took off", () => {
	const lines = withOperationState([labor("a"), labor("b"), part("p", "a"), labor("c", { refused: true })], "a", "impossible");
	assert.equal(ids(jobOperations(lines)), "a b");
	const again = approveEstimate(job(lines, { status: "approved" }), { channel: "phone", now: NOW });
	assert.deepEqual(again.lines.map((l) => Boolean(l.refused)), [true, false, true, false]);
	assert.deepEqual(Object.keys(recordApproval(job(lines), { now: NOW }).approval.lines), ["b"]);
});

test("an operation moves with its parts; loose lines come last", () => {
	const lines = [labor("a"), part("p1", "a"), { id: "f", kind: "fee" }, labor("b"), part("p2", "b"), labor("c"), part("p0", "a")];
	assert.equal(ids(moveOperation(lines, "c", 0)), "c a p1 p0 b p2 f");
	assert.equal(ids(moveOperation(lines, "a", 9)), "b p2 c a p1 p0 f");
	assert.equal(moveOperation(lines, "a", 0), lines);
	assert.equal(moveOperation(lines, "zz", 1), lines);
});

test("a copy starts afresh, with its own parts", () => {
	let n = 0;
	const lines = copyOperation([labor("a", { done: true, note: "x" }), part("p"), labor("b", { refused: true })], "a", () => `n${++n}`);
	assert.equal(ids(lines), "a p n1 n2 b");
	assert.deepEqual([lines[1].operationId, lines[2].done, lines[2].note, lines[3].operationId], ["a", undefined, undefined, "n1"]);
});

test("the shop's words stay off the invoice", () => {
	const order = setLineState(job([labor("a", { note: "x" }), part("p", "a")]), "a", "incomplete", { now: NOW, reason: "y" });
	for (const line of invoiceLinesFromOrder(order, { settings })) for (const field of ["note", "outcome", "outcomeReason", "operationId"]) assert.ok(!(field in line), field);
});

test("an outcome is one entry in the log; a note is a change", () => {
	const order = job([labor("a"), part("p", "a")]);
	const off = setLineState(order, "a", "cancelled", { now: NOW, reason: "nu mai vrea" });
	assert.deepEqual(jobChanges(order, off), [{ type: "line_state", lineId: "a", name: "a", from: "todo", to: "cancelled", reason: "nu mai vrea" }]);
	assert.equal(jobChanges(off, order)[0].to, "todo");
	const noted = { ...order, lines: [labor("a", { note: "atenție" }), order.lines[1]] };
	assert.deepEqual(appendJobLog(order, jobChanges(order, noted), { now: NOW }).activity[0].fields, ["note"]);
});

test("forgotten work is added and taken out", () => {
	const order = job([labor("a")], { timeLog: [{ id: "t", start: "2026-12-25T09:00:00.000Z", end: "2026-12-25T09:30:00.000Z" }] });
	const added = addEntry(order, { id: "n", lineId: "a", start: "2026-12-25T08:00:00.000Z", end: "2026-12-25T09:00:00.000Z" }, { now: NOW });
	assert.deepEqual(added.timeLog.map((e) => e.id), ["n", "t"]);
	assert.deepEqual(jobChanges(order, added).map((e) => e.type), ["work_added"]);
	assert.throws(() => addEntry(order, { start: "2026-12-25T09:10:00.000Z", end: "2026-12-25T09:50:00.000Z" }, { now: NOW }), { code: "overlap" });
	assert.throws(() => addEntry(order, { start: "2026-12-25T09:40:00.000Z", end: "2026-12-25T11:00:00.000Z" }, { now: NOW }), { code: "invalid" });
	assert.throws(() => addEntry(order, { start: "2026-12-25T09:40:00.000Z", end: "" }, { now: NOW }), { code: "invalid" });
	const removed = removeEntry(added, "n", { now: NOW });
	assert.deepEqual(removed.timeLog, order.timeLog);
	assert.deepEqual(jobChanges(added, removed).map((e) => e.type), ["work_removed"]);
});
