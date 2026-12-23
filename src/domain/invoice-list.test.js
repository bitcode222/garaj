import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { billedByMonth, billedYears, chartMonths, groupInvoices, invoiceRows, invoiceSearch, listInvoices, owedMessage, owedNow, periodFigures, rowsAmount, unpaidKey } from "./invoice-list.js";
import { computeReminders } from "./reminders.js";
import { receivablesAging, summarize } from "./reports.js";

const TODAY = "2026-12-23";

const customers = {
	media: { id: "media", type: "company", name: "Media Vision SRL" },
	stefan: { id: "stefan", type: "person", name: "Ștefan Ionescu" },
};
const vehicles = { astra: { id: "astra", make: "Opel", model: "Astra", plate: "B667LTV" } };

const issued = (number, issueDate, gross, dueDate, more) => ({ id: `i${number}`, series: "GRJ", number, status: "issued", issueDate, dueDate, customerId: "media", totals: { net: gross, gross, labor: gross, parts: 0, cost: 0, hours: 0 }, ...more });

// Newest first, as selectInvoicesSorted gives them.
const invoices = [
	{ id: "draft", series: "GRJ", number: null, status: "draft", issueDate: TODAY, dueDate: null, lines: [{ kind: "labor", qty: 1, unitPrice: 10000, vatRate: 21 }] },
	issued(9, "2026-12-22", 125598, "2027-01-21", { vehicleId: "astra" }),
	issued(8, "2026-12-20", 40000, "2026-12-27", { customerId: "stefan" }),
	issued(7, "2026-12-10", -30000, "2026-12-10", { stornoOf: "i4" }),
	issued(6, "2026-12-01", 20000, "2026-12-01"),
	issued(5, "2026-11-28", 60000, "2026-12-13"),
	issued(4, "2026-11-20", 30000, "2026-12-05", { status: "cancelled" }),
	issued(3, "2026-10-02", 50000, "2026-11-01"),
	issued(2, "2026-08-03", 10000, "2026-09-02", { customerId: "stefan" }),
	issued(1, "2025-12-15", 80000, "2025-12-15"),
];
const pay = (invoiceId, amount, date, method = "card") => ({ invoiceId, amount, date, method });
const payments = [pay("i6", 20000, "2026-12-01"), pay("i5", 10000, "2026-12-02", "cash"), pay("i1", 80000, "2025-12-16", "transfer"), pay("i3", 5000, "2026-11-23", "voucher"), pay("i3", 5000, "2026-11-24", "card")];

const paymentsByInvoice = new Map();
for (const payment of payments) paymentsByInvoice.set(payment.invoiceId, [...(paymentsByInvoice.get(payment.invoiceId) ?? []), payment]);
const rows = invoiceRows({ invoices, paymentsByInvoice, customers, vehicles, today: TODAY });
const row = (id) => rows.find((r) => r.id === id);
const ids = (list) => list.map((r) => r.id);

describe("Facturi: a row", () => {
	test("its state, and what is left to pay only where something is owed", () => {
		assert.deepEqual(rows.map((r) => [r.id, r.state, r.balance]), [
			["draft", "draft", 0],
			["i9", "issued", 125598],
			["i8", "issued", 40000],
			["i7", "storno", 0],
			["i6", "paid", 0],
			["i5", "overdue", 50000],
			["i4", "cancelled", 0],
			["i3", "overdue", 40000],
			["i2", "overdue", 10000],
			["i1", "paid", 0],
		]);
	});

	test("a draft has no totals of its own: its lines are added up, with VAT when the shop pays it", () => {
		assert.equal(row("draft").gross, 12100);
		const [plain] = invoiceRows({ invoices: invoices.slice(0, 1), paymentsByInvoice, customers, vehicles, today: TODAY, vatPayer: false });
		assert.equal(plain.gross, 10000);
	});

	test("an empty draft is worth nothing", () => {
		const [empty] = invoiceRows({ invoices: [{ id: "new", series: "GRJ", number: null, status: "draft", issueDate: TODAY, lines: [] }], paymentsByInvoice, customers, vehicles, today: TODAY });
		assert.equal(empty.gross, 0);
		assert.equal(empty.name, null);
	});

	test("its payments, and the other end of a cancellation", () => {
		assert.deepEqual(row("i3").payments.map((p) => p.date), ["2026-11-23", "2026-11-24"]);
		assert.deepEqual(row("i9").payments, []);
		assert.equal(row("i4").other.id, "i7");
		assert.equal(row("i7").other.id, "i4");
		assert.equal(row("i9").other, null);
	});

	test("a customer or car that was deleted is read from the issued invoice", () => {
		const [gone] = invoiceRows({ invoices: [issued(1, TODAY, 100, TODAY, { customerId: "x", vehicleId: "y", snapshot: { buyer: { name: "Dan Pop" }, vehicle: { make: "Dacia", model: "Logan", plate: "CJ12XYZ" } } })], paymentsByInvoice: new Map(), customers, vehicles, today: TODAY });
		assert.equal(gone.name, "Dan Pop");
		assert.equal(gone.car.make, "Dacia");
	});
});

describe("Facturi: the search", () => {
	const find = (query) => ids(rows.filter(invoiceSearch(query)));

	test("by number, customer without diacritics, car and plate, every word somewhere", () => {
		assert.deepEqual(find("grj 0009"), ["i9"]);
		assert.deepEqual(find("stefan"), ["i8", "i2"]);
		assert.deepEqual(find("media opel"), ["i9"]);
		assert.deepEqual(find("b 667 ltv"), ["i9"]);
		assert.deepEqual(find("B667LTV"), ["i9"]);
		assert.deepEqual(find("nimic"), []);
	});

	test("by the amount on the bank statement, however it is written", () => {
		for (const query of ["1255,98", "1.255,98", "1 255,98", "1255.98", "1.255,98 lei", "1255"]) assert.deepEqual(find(query), ["i9"], query);
		assert.deepEqual(find("500,00"), ["i5", "i3"]); // what is left of one, the total of the other
		assert.deepEqual(find("300,00"), ["i7", "i4"]); // a storno by its amount, without the minus
	});

	test("an amount with a comma is only an amount", () => {
		assert.deepEqual(find("9,00"), []);
	});

	test("nothing typed searches nothing", () => {
		assert.equal(invoiceSearch("  "), null);
	});
});

describe("Facturi: what is owed", () => {
	const owed = owedNow(rows, TODAY);

	test("the total, the invoices and the customers behind it", () => {
		assert.equal(owed.amount, 265598);
		assert.equal(owed.count, 5);
		assert.equal(owed.customers, 2);
	});

	test("how many are late, and the oldest by how long", () => {
		assert.deepEqual(owed.late, { count: 3, days: 112 }); // GRJ 0002, due on 2 September
		assert.deepEqual(owedNow([row("i9")], TODAY).late, { count: 0, days: 0 });
	});

	test("the ages are the ones in the reports", () => {
		const report = receivablesAging(invoices.filter((i) => i.status === "issued"), paymentsByInvoice, TODAY);
		assert.deepEqual(Object.fromEntries(owed.ages.map((a) => [a.key, a.amount])), { current: report.current, d30: report.d30, d60: report.d60, d90: report.d90 });
		assert.equal(owed.amount, report.total);
		assert.deepEqual(owed.ages.map((a) => a.count), [2, 1, 1, 1]);
	});

	test("a reminder sent from here is the one Azi and De contactat wait for", () => {
		const reminders = computeReminders({ today: TODAY, vehicles: [], customersById: new Map(), invoices, paymentsByInvoice, workOrders: [], appointments: [], contactsByKey: new Map() });
		assert.deepEqual(reminders.map((r) => r.key).sort(), rows.filter((r) => r.state === "overdue").map((r) => unpaidKey(r.id)).sort());
	});

	test("one message for a customer: one invoice in a sentence, several as a list with their total", () => {
		const settings = { currency: "RON", shop: { name: "Garaj", iban: "RO49AAAA1B31007593840000" } };
		assert.equal(owedMessage([row("i2")], { customer: customers.stefan, settings }), "Bună ziua, Ștefan! Factura GRJ 0002 are un rest de plată de 100,00 lei, scadent pe 02.09.2026. IBAN: RO49AAAA1B31007593840000. Mulțumim! Garaj");
		assert.equal(
			owedMessage([row("i3"), row("i9")], { customer: customers.media, settings: { currency: "RON", shop: { name: "Garaj" } } }),
			"Bună ziua, Media Vision SRL! Aveți de achitat facturile de mai jos, în total 1.655,98 lei:\nGRJ 0003: 400,00 lei, scadentă pe 01.11.2026\nGRJ 0009: 1.255,98 lei, scadentă pe 21.01.2027\nMulțumim! Garaj",
		);
	});
});

describe("Facturi: billed and collected", () => {
	test("the months: the last 12, or a year's own", () => {
		assert.deepEqual([chartMonths(TODAY).at(0), chartMonths(TODAY).at(-1), chartMonths(TODAY).length], ["2026-01", "2026-12", 12]);
		assert.deepEqual([chartMonths(TODAY, "2025").at(0), chartMonths(TODAY, "2025").at(-1)], ["2025-01", "2025-12"]);
		assert.deepEqual(billedYears(rows), ["2026", "2025"]);
	});

	test("each month's total and what is still owed of it, as the reports count them", () => {
		const months = billedByMonth(rows, chartMonths(TODAY));
		assert.deepEqual(months.at(-1), { month: "2026-12", billed: 155598, owed: 165598, count: 3 });
		assert.deepEqual(months.at(-2), { month: "2026-11", billed: 90000, owed: 50000, count: 1 });
		for (const { month, billed, count } of months) {
			const report = summarize(invoices, { from: `${month}-01`, to: `${month}-31` });
			assert.equal(billed, report.gross, month);
			assert.equal(count, report.count, month);
		}
	});

	test("the running month against the same days of the one before", () => {
		const month = periodFigures(rows, payments, "2026-12", TODAY);
		assert.equal(month.until, "2026-11-23");
		assert.equal(month.billed, 155598);
		assert.equal(month.count, 3);
		assert.equal(month.collected, 30000);
		assert.equal(month.payments, 2);
		assert.deepEqual(month.methods, [{ method: "card", amount: 20000 }, { method: "cash", amount: 10000 }]);
		assert.equal(Math.round(month.change.billed.pct), Math.round(((155598 - 30000) / 30000) * 100)); // only 20 Nov is before the 23rd
		assert.equal(Math.round(month.change.collected.pct), 500); // 23 Nov counts, 24 Nov does not
	});

	test("a month that is over against the whole one before; unknown methods are other", () => {
		const month = periodFigures(rows, payments, "2026-11", TODAY);
		assert.equal(month.until, null);
		assert.equal(month.billed, 90000);
		assert.deepEqual(month.methods, [{ method: "other", amount: 5000 }, { method: "card", amount: 5000 }]);
		assert.equal(Math.round(month.change.billed.pct), 80);
		assert.equal(month.change.collected, null); // nothing came in in October
	});

	test("a year against the same days of the year before", () => {
		const year = periodFigures(rows, payments, "2026", TODAY);
		assert.equal(year.until, "2025-12-23");
		assert.equal(year.billed, 305598);
		assert.equal(year.collected, 40000);
		assert.equal(Math.round(year.change.collected.pct), -50);
		assert.equal(periodFigures(rows, payments, "2025", TODAY).change.billed, null);
	});
});

describe("Facturi: the register", () => {
	const list = (options) => listInvoices(rows, { today: TODAY, ...options });

	test("every view with its count and what it comes to, for the same period and search", () => {
		assert.deepEqual(list({}).views, {
			all: { count: 10, amount: 385598 },
			due: { count: 5, amount: 265598 },
			overdue: { count: 3, amount: 100000 },
			draft: { count: 1, amount: 12100 },
			paid: { count: 2, amount: 100000 },
			cancelled: { count: 2, amount: 30000 },
		});
		assert.deepEqual(list({ period: "2026-11", view: "due" }).views.all, { count: 2, amount: 90000 });
		assert.deepEqual(list({ match: invoiceSearch("stefan") }).views.due, { count: 2, amount: 50000 });
	});

	test("the newest first; what is due by its due date, the late ones first", () => {
		assert.deepEqual(ids(list({}).rows), ids(rows));
		assert.deepEqual(ids(list({ view: "due" }).rows), ["i2", "i3", "i5", "i8", "i9"]);
		assert.deepEqual(ids(list({ view: "cancelled" }).rows), ["i7", "i4"]);
	});

	test("a period and an age", () => {
		assert.deepEqual(ids(list({ period: "2026-11" }).rows), ["i5", "i4"]);
		assert.deepEqual(ids(list({ period: "2025" }).rows), ["i1"]);
		assert.deepEqual(ids(list({ view: "due", age: "d60" }).rows), ["i3"]);
		assert.deepEqual(ids(list({ view: "due", age: "current" }).rows), ["i8", "i9"]);
	});

	test("a column's order, and the same one turned round", () => {
		assert.deepEqual(ids(list({ view: "due", sort: "amount" }).rows), ["i9", "i5", "i8", "i3", "i2"]); // by what is left
		assert.deepEqual(ids(list({ view: "due", sort: "-amount" }).rows), ["i2", "i3", "i8", "i5", "i9"]);
		assert.deepEqual(ids(list({ view: "due", sort: "client" }).rows).slice(-2), ["i8", "i2"]);
		assert.deepEqual(ids(list({ sort: "-number" }).rows), ids(rows).reverse());
		assert.deepEqual(ids(list({ sort: "state" }).rows).slice(0, 5), ["i2", "i3", "i5", "i8", "i9"]);
	});

	test("the rows it is given stay as they were", () => {
		const before = ids(rows);
		list({ sort: "amount" });
		assert.deepEqual(ids(rows), before);
	});
});

describe("Facturi: groups", () => {
	const summary = (groups, view = "all") => groups.map((g) => [g.key, ids(g.rows), rowsAmount(g.rows, view), g.balance]);

	test("by the month of issue, drafts apart", () => {
		assert.deepEqual(summary(groupInvoices(rows, "month", TODAY)), [
			["draft", ["draft"], 0, 0], // not billed yet
			["2026-12", ["i9", "i8", "i7", "i6"], 155598, 165598],
			["2026-11", ["i5", "i4"], 90000, 50000],
			["2026-10", ["i3"], 50000, 40000],
			["2026-08", ["i2"], 10000, 10000],
			["2025-12", ["i1"], 80000, 0],
		]);
	});

	test("by when they are due: late, within a week, later, without a date", () => {
		const due = listInvoices(rows, { view: "due", today: TODAY }).rows;
		assert.deepEqual(summary(groupInvoices(due, "due", TODAY)).map(([key, list]) => [key, list]), [["late", ["i2", "i3", "i5"]], ["week", ["i8"]], ["later", ["i9"]]]);
		const open = invoiceRows({ invoices: [issued(10, TODAY, 100, null), issued(11, TODAY, 100, TODAY), issued(12, TODAY, 100, "2026-12-31")], paymentsByInvoice: new Map(), customers, vehicles, today: TODAY });
		assert.deepEqual(groupInvoices(open, "due", TODAY).map((g) => g.key), ["open", "week", "later"]);
	});

	test("by client, whoever owes the most first", () => {
		const due = listInvoices(rows, { view: "due", today: TODAY }).rows;
		assert.deepEqual(summary(groupInvoices(due, "client", TODAY), "due"), [
			["media", ["i3", "i5", "i9"], 215598, 215598],
			["stefan", ["i2", "i8"], 50000, 50000],
		]);
	});
});
