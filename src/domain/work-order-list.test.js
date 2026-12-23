import { test } from "node:test";
import assert from "node:assert/strict";
import { carsForLift, expectedToday, historyRows, shopFloor, shopHistory, shopRows, shopStages, workDone } from "./work-order-list.js";

// Local times: the shop's day is the calendar day where it is.
const at = (hour, minute = 0, day = 21) => new Date(2026, 11, day, hour, minute).toISOString();
const NOW = at(11, 20);
const settings = { invoicing: { vatPayer: true, vatRate: 21 } };
const line = (lei, more) => ({ id: "l", kind: "labor", description: "Schimb ulei", qty: 1, unitPrice: lei * 100, vatRate: 0, ...more });
const job = (id, status, more) => ({ id, number: Number(id.replace(/\D/g, "")) || 1, status, vehicleId: `v-${id}`, customerId: "c", lines: [line(100)], createdAt: at(8), dates: {}, ...more });
const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
const world = ({ jobs = [], bookings = [], invoices = [], payments = {}, vehicles = [] } = {}) => ({
	workOrders: byId(jobs),
	appointments: byId(bookings),
	invoices: byId(invoices),
	paymentsByInvoice: new Map(Object.entries(payments)),
	vehicles: byId(vehicles),
	customers: { c: { id: "c", name: "Ștefan Ionescu" } },
	staff: { m: { id: "m", name: "Vlad Marin" } },
	bays: { b1: { id: "b1", name: "Elevator 1" }, b2: { id: "b2", name: "Elevator 2" } },
	settings,
	now: NOW,
});
const ids = (rows) => rows.map((row) => row.id);
const BAYS = [{ id: "b1" }, { id: "b2" }];
const floorOf = (input) => {
	const all = world(input);
	return shopFloor(shopRows(all), { bays: BAYS, expected: expectedToday(all), now: NOW });
};

test("the cars in the shop: closed jobs are left out, a passed promise is late, everything each points to comes along", () => {
	const rows = shopRows(
		world({
			jobs: [
				job("j1", "in_progress", { promisedAt: at(11), staffId: "m", bayId: "b1" }),
				job("j2", "in_progress", { appointmentId: "a" }),
				job("j3", "ready", { promisedAt: at(9), dates: { ready: at(10) } }),
				job("j4", "delivered"),
				job("j5", "cancelled"),
			],
			bookings: [{ id: "a", start: at(10), end: at(12) }],
		}),
	);
	assert.deepEqual(ids(rows), ["j1", "j2", "j3"]);
	assert.deepEqual(rows.map((r) => r.late), [true, false, false]);
	assert.deepEqual([rows[0].mechanic.name, rows[0].bay.name, rows[0].customer.name, rows[0].vehicle], ["Vlad Marin", "Elevator 1", "Ștefan Ionescu", null]);
	assert.equal(rows[1].trip.exit, at(12));
});

test("each stage: who leaves first in front, what can start before what waits for parts, who waited longest first", () => {
	const stages = shopStages(
		shopRows(
			world({
				jobs: [
					job("j1", "in_progress", { createdAt: at(9) }),
					job("j2", "in_progress", { createdAt: at(8) }),
					job("j3", "in_progress", { promisedAt: at(15) }),
					job("j4", "in_progress", { promisedAt: at(11) }),
					job("j5", "waiting_parts", { promisedAt: at(9) }),
					job("j6", "approved", { promisedAt: at(18) }),
					job("j7", "estimate", { dates: { estimate: at(10) } }),
					job("j8", "estimate", { dates: { estimate: at(9) } }),
					job("j9", "ready", { dates: { ready: at(11) } }),
					job("j10", "ready", { dates: { ready: at(9, 0, 19) } }),
				],
			}),
		),
	);
	assert.deepEqual(ids(stages.work.rows), ["j4", "j3", "j2", "j1"]);
	assert.deepEqual(ids(stages.wait.rows), ["j6", "j5"]);
	assert.deepEqual(ids(stages.estimate.rows), ["j8", "j7"]);
	assert.deepEqual(ids(stages.ready.rows), ["j10", "j9"]);
	assert.equal(stages.work.amount, 400_00);
	assert.equal(shopStages([]).ready.amount, 0);
});

test("a finished car counts for what is left to collect: its invoice less what was paid, or the job while it is not issued", () => {
	const { ready } = shopStages(
		shopRows(
			world({
				jobs: ["j1", "j2", "j3", "j4"].map((id, i) => job(id, "ready", { invoiceId: [null, "draft", "part", "paid"][i], dates: { ready: at(9, i) } })),
				invoices: [
					{ id: "draft", status: "draft", lines: [] },
					{ id: "part", status: "issued", totals: { gross: 150_00 } },
					{ id: "paid", status: "issued", totals: { gross: 120_00 } },
				],
				payments: { part: [{ amount: 50_00 }], paid: [{ amount: 120_00 }] },
			}),
		),
	);
	assert.deepEqual(ready.rows.map((r) => [r.total, r.left]), [[100_00, 100_00], [100_00, 100_00], [150_00, 100_00], [120_00, 0]]);
	assert.equal(ready.amount, 300_00);
});

test("on a lift stands the car whose clock runs, else the first to leave; the others and the day's bookings come after it, by the hour", () => {
	const floor = floorOf({
		jobs: [
			job("j1", "in_progress", { bayId: "b1", promisedAt: at(12) }),
			job("j2", "in_progress", { bayId: "b1", promisedAt: at(17), timeLog: [{ id: "t", staffId: "m", start: at(9), end: null }] }),
			job("j3", "approved", { bayId: "b1", appointmentId: "a3" }),
			job("j4", "waiting_parts", { bayId: "b1", appointmentId: "a4", createdAt: at(9, 0, 20) }),
			job("j5", "ready", { bayId: "b1", dates: { ready: at(10) } }),
		],
		bookings: [
			{ id: "a3", start: at(9), end: at(10), status: "arrived", workOrderId: "j3" },
			{ id: "a4", start: at(9, 0, 20), end: at(10, 0, 20), status: "arrived", workOrderId: "j4" },
			{ id: "a6", bayId: "b1", start: at(14), end: at(15), status: "confirmed" },
			{ id: "a7", bayId: "b1", start: at(16), end: at(17), status: "cancelled" },
			{ id: "a8", bayId: "b1", start: at(9, 0, 22), end: at(10, 0, 22), status: "confirmed" },
		],
	});
	const [first, second] = floor.lanes;
	assert.equal(first.on.id, "j2");
	// The booking of yesterday has no hour today, so its car comes after the ones that have one.
	assert.deepEqual(first.queue.map((e) => [e.id, e.at]), [["j3", at(9)], ["a6", at(14)], ["j4", null], ["j1", null]]);
	assert.equal(first.until, null);
	assert.deepEqual([second.on, second.queue, second.until], [null, [], null]);
	assert.deepEqual(ids(floor.ready.rows), ["j5"]);
});

test("a free lift says when it is needed next; a late booking does not count, a lift that is gone leaves its cars without one", () => {
	const floor = floorOf({
		jobs: [job("j1", "approved", { bayId: "gone" }), job("j2", "in_progress")],
		bookings: [
			{ id: "a1", bayId: "b1", start: at(10, 30), end: at(11), status: "confirmed" },
			{ id: "a2", bayId: "b1", start: at(13), end: at(14), status: "scheduled" },
			{ id: "a3", start: at(11, 15), end: at(14), status: "scheduled" },
		],
	});
	const [first] = floor.lanes;
	assert.equal(first.until, at(13));
	assert.deepEqual(first.queue.map((e) => [e.id, e.delay]), [["a1", 50], ["a2", 0]]);
	assert.deepEqual(ids(floor.loose), ["a3", "j1", "j2"]);
});

test("for a free lift: its own cars first, what can start before what waits for parts; estimates and other lifts' bookings stay out", () => {
	const floor = floorOf({
		jobs: [
			job("j1", "waiting_parts", { bayId: "b1" }),
			job("j2", "approved", { bayId: "b1" }),
			job("j3", "estimate", { bayId: "b1" }),
			job("j4", "in_progress", { bayId: "b2", promisedAt: at(12) }),
			job("j5", "in_progress", { bayId: "b2", promisedAt: at(13) }),
			job("j6", "approved"),
		],
		bookings: [
			{ id: "a1", bayId: "b1", start: at(13), end: at(14), status: "scheduled" },
			{ id: "a2", bayId: "b2", start: at(13), end: at(14), status: "scheduled" },
			{ id: "a3", start: at(12), end: at(14), status: "scheduled" },
		],
	});
	const { own, others } = carsForLift(floor, "b1");
	assert.deepEqual(ids(own), ["j2", "j1", "a1"]);
	assert.deepEqual(ids(others), ["j6", "j5", "a3"]);
});

test("the history by day, the latest first; the cancelled ones apart", () => {
	const rows = historyRows(
		world({
			jobs: [
				job("j1", "delivered", { dates: { delivered: at(9, 0, 20) } }),
				job("j2", "delivered", { dates: { delivered: at(10) } }),
				job("j3", "delivered", { dates: { delivered: at(9) }, lines: [line(50)] }),
				job("j4", "cancelled", { dates: { cancelled: at(8) } }),
				job("j5", "declined", { dates: { declined: at(7) } }),
				job("j6", "in_progress"),
			],
		}),
	);
	const history = shopHistory(rows);
	assert.deepEqual(history.days.map((d) => [d.day, ids(d.rows), d.amount]), [["2026-12-21", ["j2", "j3"], 150_00], ["2026-12-20", ["j1"], 100_00]]);
	assert.deepEqual(ids(history.rows), ["j2", "j3", "j1"]);
	assert.deepEqual([history.counts, history.open], [{ delivered: 3, cancelled: 2 }, []]);
	assert.deepEqual(ids(shopHistory(rows, { group: "cancelled" }).rows), ["j4", "j5"]);
});

test("a search finds a job by number, plate written either way, client, invoice or work, and says when the car has not left", () => {
	const rows = historyRows(
		world({
			jobs: [
				job("j1867", "delivered", { vehicleId: "v", invoiceId: "i", dates: { delivered: at(10) } }),
				job("j1868", "cancelled", { vehicleId: "v", lines: [], complaint: "Zgomot la frânare\npe față", dates: { cancelled: at(9) } }),
				job("j1869", "approved", { vehicleId: "v" }),
			],
			vehicles: [{ id: "v", plate: "B94JXK", make: "Opel", model: "Astra" }],
			invoices: [{ id: "i", status: "issued", series: "GRJ", number: 41, totals: { gross: 100_00 } }],
		}),
	);
	const find = (query) => {
		const { rows: found, open, counts } = shopHistory(rows, { query });
		return [ids(found), ids(open), counts.cancelled];
	};
	assert.deepEqual(find("#1867"), [["j1867"], [], 0]);
	assert.deepEqual(find("b 94 jxk"), [["j1867"], ["j1869"], 1]);
	assert.deepEqual(find("B94JXK opel"), [["j1867"], ["j1869"], 1]);
	assert.deepEqual(find("grj 0041"), [["j1867"], [], 0]);
	assert.deepEqual(find("stefan franare"), [[], [], 1]);
	assert.deepEqual(find("nimic"), [[], [], 0]);
});

test("what was done: the operations, not the parts or what was refused; without any, the request", () => {
	assert.equal(workDone({ lines: [line(1), line(1, { kind: "part", description: "Filtru" }), line(1, { description: "Geometrie" }), line(1, { description: "ITP", refused: true })] }), "Schimb ulei, Geometrie");
	assert.equal(workDone({ lines: [], complaint: " Nu pornește\ndimineața" }), "Nu pornește");
	assert.equal(workDone({}), "");
});
