// Facturi (features/invoices/invoices-page.jsx): what the page's figures count, and how its register is searched,
// filtered, sorted and grouped. Pure; the page only draws the answers. Money is in bani, with VAT, as it is paid.

import { PAYMENT_METHOD_ORDER, change } from "./analytics.js";
import { greetingName } from "./customer.js";
import { addDaysISO, addMonthsISO, diffDaysISO, monthKey } from "./dates.js";
import { formatInvoiceNumber, invoiceState, sumPayments } from "./invoice.js";
import { computeTotals } from "./lines.js";
import { formatMoney, toInputAmount } from "./money.js";
import { monthRange } from "./reports.js";
import { fold, matchesTokens, queryTokens } from "./search.js";
import { formatPlate, normalizePlate, vehicleName } from "./vehicle.js";

/** The states (invoice.js invoiceState) in which a customer still owes something. */
const OWED = ["issued", "partial", "overdue"];

/** The register's views and the states each one keeps; "all" keeps everything. */
export const INVOICE_VIEWS = {
	all: null,
	due: OWED,
	overdue: ["overdue"],
	draft: ["draft"],
	paid: ["paid"],
	cancelled: ["cancelled", "storno"],
};

/**
 * Every invoice as a row of the register, in the order given: its state, its payments, its total and what is left to
 * pay, who and which car it is for, and what it is found by. A draft has no totals of its own yet, so its lines are
 * added up. `other` is the invoice at the other end of a cancellation: the storno of a cancelled one, and the reverse.
 *   { id, invoice, state, payments, gross, balance, other, customer, name, car, hay, amounts }
 */
export function invoiceRows({ invoices, paymentsByInvoice, customers, vehicles, today, vatPayer = true }) {
	const byId = new Map(invoices.map((invoice) => [invoice.id, invoice]));
	const stornoOf = new Map(invoices.filter((invoice) => invoice.stornoOf).map((invoice) => [invoice.stornoOf, invoice]));
	return invoices.map((invoice) => {
		const payments = paymentsByInvoice.get(invoice.id) ?? [];
		const state = invoiceState(invoice, payments, today);
		const { gross } = invoice.totals ?? computeTotals(invoice.lines, { vatPayer });
		const balance = OWED.includes(state) ? gross - sumPayments(payments) : 0;
		const customer = customers[invoice.customerId] ?? null;
		const name = customer?.name ?? invoice.snapshot?.buyer?.name ?? null;
		const car = vehicles[invoice.vehicleId] ?? invoice.snapshot?.vehicle ?? null;
		const words = [formatInvoiceNumber(invoice.series, invoice.number), invoice.number, name, car && vehicleName(car), car?.plate && `${formatPlate(car.plate)} ${normalizePlate(car.plate)}`];
		return {
			id: invoice.id,
			invoice,
			state,
			payments,
			gross,
			balance,
			other: (invoice.stornoOf ? byId.get(invoice.stornoOf) : stornoOf.get(invoice.id)) ?? null,
			customer,
			name,
			car,
			hay: fold(words.filter(Boolean).join(" ")),
			amounts: [gross, balance || gross].map((bani) => toInputAmount(Math.abs(bani))),
		};
	});
}

// "1.255,98 lei", "1255.98" and "1 255,98" are all "1255,98", as toInputAmount writes it; null when it is not an amount.
function typedAmount(query) {
	const plain = query
		.trim()
		.toLowerCase()
		.replace(/\s*(lei|ron|eur|€)$/, "")
		.replace(/[.\s](?=\d{3}(\D|$))/g, "")
		.replace(".", ",");
	return /^\d+(,\d{0,2})?$/.test(plain) ? plain : null;
}

/**
 * Whether a row answers a search: by its number, customer, plate or car (every word somewhere), or by its amount typed
 * from the start, as a bank statement gives it. null for an empty search.
 */
export function invoiceSearch(query) {
	const tokens = queryTokens(query);
	if (!tokens.length) return null;
	const amount = typedAmount(query);
	const onlyAmount = amount?.includes(",");
	return (row) => (amount != null && row.amounts.some((a) => a.startsWith(amount))) || (!onlyAmount && matchesTokens(row.hay, tokens));
}

// ── what is owed ──

/** How late an unpaid invoice is, in receivablesAging's steps (reports.js): not yet, up to 30 days, up to 60, longer. */
export const INVOICE_AGES = ["current", "d30", "d60", "d90"];

export function invoiceAge(invoice, today) {
	const late = invoice.dueDate ? diffDaysISO(invoice.dueDate, today) : 0;
	return late <= 0 ? "current" : late <= 30 ? "d30" : late <= 60 ? "d60" : "d90";
}

/**
 * What customers owe now, by age (every age in its place), and how many of the invoices are late, the oldest by how long.
 *   { amount, count, customers, late: { count, days }, ages: [{ key, amount, count }] }
 */
export function owedNow(rows, today) {
	const ages = INVOICE_AGES.map((key) => ({ key, amount: 0, count: 0 }));
	const customers = new Set();
	const late = { count: 0, days: 0 };
	let amount = 0;
	let count = 0;
	for (const row of rows) {
		if (row.balance <= 0) continue;
		const age = ages[INVOICE_AGES.indexOf(invoiceAge(row.invoice, today))];
		age.amount += row.balance;
		age.count += 1;
		amount += row.balance;
		count += 1;
		customers.add(row.invoice.customerId ?? row.name);
		if (row.state === "overdue") {
			late.count += 1;
			late.days = Math.max(late.days, diffDaysISO(row.invoice.dueDate, today));
		}
	}
	return { amount, count, customers: customers.size, late, ages };
}

/** Under this key a late invoice's reminder is noted as sent (reminders.js), so Azi and De contactat leave it alone for a while. */
export const unpaidKey = (invoiceId) => `unpaid:${invoiceId}`;

const day = (iso) => iso.split("-").reverse().join(".");

/** What a customer still owes, as one message ready to send: one invoice in a sentence, several as a list with their total. */
export function owedMessage(rows, { customer, settings }) {
	const money = (bani) => formatMoney(bani, settings.currency);
	const number = ({ invoice }) => formatInvoiceNumber(invoice.series, invoice.number);
	const { iban, name } = settings.shop;
	const hello = `Bună ziua${customer ? `, ${greetingName(customer)}` : ""}!`;
	const end = `${iban ? `IBAN: ${iban}. ` : ""}Mulțumim! ${name}`;
	if (rows.length === 1) {
		const [row] = rows;
		return `${hello} Factura ${number(row)} are un rest de plată de ${money(row.balance)}${row.invoice.dueDate ? `, scadent pe ${day(row.invoice.dueDate)}` : ""}. ${end}`;
	}
	const total = rows.reduce((sum, row) => sum + row.balance, 0);
	const list = rows.map((row) => `${number(row)}: ${money(row.balance)}${row.invoice.dueDate ? `, scadentă pe ${day(row.invoice.dueDate)}` : ""}`);
	return `${hello} Aveți de achitat facturile de mai jos, în total ${money(total)}:\n${list.join("\n")}\n${end}`;
}

// ── what was billed and what came in ──
// A period is a month ("2026-11") or a year ("2026"). A cancelled invoice and its storno both add up, each in its own
// month, as in the accounting ledger and in reports.js (together they come to zero), but neither counts as an invoice.

const isYear = (period) => period.length === 4;
const isBilled = (row) => row.state !== "draft";
const isInvoice = (row) => isBilled(row) && !INVOICE_VIEWS.cancelled.includes(row.state);
const inPeriod = (date, period) => !period || Boolean(date?.startsWith(period));

/** The months the chart shows: the last 12, or a year's own. */
export const chartMonths = (today, year = null) => (year ? Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`) : monthRange(today, 12));

/** The years with numbered invoices, the latest first. */
export function billedYears(rows) {
	return [...new Set(rows.filter(isBilled).map((row) => row.invoice.issueDate.slice(0, 4)))].sort().reverse();
}

/** What was billed in each month and how much of it is still owed: [{ month, billed, owed, count }]. */
export function billedByMonth(rows, months) {
	const byMonth = new Map(months.map((month) => [month, { month, billed: 0, owed: 0, count: 0 }]));
	for (const row of rows) {
		const month = isBilled(row) ? byMonth.get(monthKey(row.invoice.issueDate)) : null;
		if (!month) continue;
		month.billed += row.gross;
		month.owed += row.balance;
		if (isInvoice(row)) month.count += 1;
	}
	return [...byMonth.values()];
}

/** The month before a month, the year before a year. */
export const periodBefore = (period) => (isYear(period) ? String(Number(period) - 1) : monthKey(addMonthsISO(`${period}-01`, -1)));

/**
 * What was billed and what came in over a period, each against the period before. The running period stops at `today`
 * and is held against the same days of the one before (`until`, their last one; null for a period that is over).
 *   { billed, count, collected, payments, methods: [{ method, amount }], until, change: { billed, collected } }
 */
export function periodFigures(rows, payments, period, today) {
	const before = periodBefore(period);
	const until = today.startsWith(period) ? addMonthsISO(today, isYear(period) ? -12 : -1) : null;
	const inBefore = (date) => inPeriod(date, before) && (!until || date <= until);

	let billed = 0;
	let count = 0;
	let billedBefore = 0;
	for (const row of rows) {
		if (!isBilled(row)) continue;
		const { issueDate } = row.invoice;
		if (inPeriod(issueDate, period)) {
			billed += row.gross;
			if (isInvoice(row)) count += 1;
		} else if (inBefore(issueDate)) billedBefore += row.gross;
	}

	const byMethod = new Map();
	let collected = 0;
	let received = 0;
	let collectedBefore = 0;
	for (const payment of payments) {
		if (inPeriod(payment.date, period)) {
			const method = PAYMENT_METHOD_ORDER.includes(payment.method) ? payment.method : "other";
			byMethod.set(method, (byMethod.get(method) ?? 0) + payment.amount);
			collected += payment.amount;
			received += 1;
		} else if (inBefore(payment.date)) collectedBefore += payment.amount;
	}
	return {
		billed,
		count,
		collected,
		payments: received,
		methods: [...byMethod].map(([method, amount]) => ({ method, amount })).sort((a, b) => b.amount - a.amount),
		until,
		change: { billed: change(billed, billedBefore), collected: change(collected, collectedBefore) },
	};
}

// ── the register ──

/** The orders a column gives; "-" in front turns one round. Without one a view keeps its own: what is due first, else the newest. */
export const INVOICE_SORTS = ["number", "client", "state", "amount"];
export const viewSort = (view) => (view === "due" || view === "overdue" ? "state" : "number");

const URGENCY = { overdue: 0, partial: 1, issued: 1, draft: 2, paid: 3, cancelled: 4, storno: 4 };
const NO_DUE_DATE = "9999-12-31";
const dueOf = (row) => row.invoice.dueDate || NO_DUE_DATE;

/** What a row counts for in a view: what is left to pay where that is the subject, its total anywhere else. */
export const rowAmount = (row, view) => (view === "due" || view === "overdue" ? row.balance : row.gross);

const COMPARE = {
	number: () => 0, // the rows come newest first
	client: (a, b) => (a.name ?? "").localeCompare(b.name ?? "", "ro"),
	state: (a, b) => URGENCY[a.state] - URGENCY[b.state] || (a.balance > 0 ? dueOf(a).localeCompare(dueOf(b)) : 0),
	amount: (a, b, view) => rowAmount(b, view) - rowAmount(a, view),
};

/** What rows of a view come to: drafts are not billed yet, and a cancelled invoice counts without the storno that undoes it. */
export function rowsAmount(rows, view) {
	const counted = view === "all" ? rows.filter(isBilled) : view === "cancelled" ? rows.filter((row) => row.state === "cancelled") : rows;
	return counted.reduce((sum, row) => sum + rowAmount(row, view), 0);
}

/**
 * The register for what was chosen: a view, a period (of issue), how late (`age`, among the unpaid) and a search (`match`,
 * from invoiceSearch). `rows` come newest first. `views` says for every view how many rows it would show with the same
 * period and search, and what they come to.
 *   { rows, views: { all: { count, amount }, … } }
 */
export function listInvoices(rows, { view = "all", period = null, age = null, match = null, sort = null, today }) {
	const found = rows.filter((row) => inPeriod(row.invoice.issueDate, period) && (!match || match(row)));
	const keep = (key) => (INVOICE_VIEWS[key] ? found.filter((row) => INVOICE_VIEWS[key].includes(row.state)) : found);
	const views = Object.fromEntries(
		Object.keys(INVOICE_VIEWS).map((key) => {
			const kept = keep(key);
			return [key, { count: kept.length, amount: rowsAmount(kept, key) }];
		}),
	);
	const list = keep(view).filter((row) => !age || (row.balance > 0 && invoiceAge(row.invoice, today) === age));
	const order = sort ?? viewSort(view);
	list.sort((a, b) => COMPARE[order.replace("-", "")](a, b, view));
	return { rows: order.startsWith("-") ? list.reverse() : list, views };
}

const GROUP_KEY = {
	month: (row) => (row.state === "draft" ? "draft" : monthKey(row.invoice.issueDate)),
	due: (row, today) => {
		const { dueDate } = row.invoice;
		if (!dueDate) return "open";
		return dueDate < today ? "late" : dueDate <= addDaysISO(today, 7) ? "week" : "later";
	},
	client: (row) => row.invoice.customerId ?? "none",
};

/**
 * Rows under headings: by the "month" they were issued in (drafts apart), by when they are "due" (late, within a week,
 * later, no date), or by "client", whoever owes the most first. The rows keep their order.
 *   [{ key, rows, balance }]
 */
export function groupInvoices(rows, by, today) {
	const groups = new Map();
	for (const row of rows) {
		const key = GROUP_KEY[by](row, today);
		if (!groups.has(key)) groups.set(key, { key, rows: [], balance: 0 });
		const group = groups.get(key);
		group.rows.push(row);
		group.balance += row.balance;
	}
	const list = [...groups.values()];
	return by === "client" ? list.sort((a, b) => b.balance - a.balance) : list;
}
