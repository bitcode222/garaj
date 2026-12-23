"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { Clock } from "lucide-react";
import { StatusDot, TextFilters } from "@/components/ds/blocks";
import { MakeTile } from "@/components/ds/car";
import { SearchInput } from "@/components/ds/inputs";
import { useProgressive } from "@/components/ds/list";
import { RecordLink } from "@/components/ds/record-link";
import { diffDaysISO } from "@/domain/dates";
import { vehicleName } from "@/domain/vehicle";
import { historyRows, shopHistory } from "@/domain/work-order-list";
import { STATE, TONE_COLOR } from "@/lib/colors";
import { fmtDate, fmtTime, formatAmount, formatInvoiceNumber, formatMoney, formatPlate, plural } from "@/lib/format";
import { WORK_ORDER_STATUS } from "@/lib/labels";
import { invoiceLook } from "@/lib/record-state";
import { cn } from "@/lib/utils";
import { cars, reasonOf, whenText } from "./shop-text";
import styles from "./work-orders.module.css";

// "Istoric": the cars that left, by the day they left, each with its invoice and whether it was paid.

function dayTitle(day, today) {
	const ago = diffDaysISO(day, today);
	if (ago === 0) return "Azi";
	if (ago === 1) return "Ieri";
	const text = fmtDate(day, day.slice(0, 4) === today.slice(0, 4) ? "EEEE, d MMMM" : "EEEE, d MMMM yyyy");
	return text.charAt(0).toLocaleUpperCase("ro-RO") + text.slice(1);
}

/**
 * Its invoice: the number and whether it was paid. For a car still in the shop, where it is with the work; for a job
 * called off before it had one, why.
 */
function billOf({ order, invoice, payments, total, group }, { today, currency }) {
	const { label, tone } = WORK_ORDER_STATUS[order.status];
	if (group === "open") return { title: `Lucrarea #${order.number}`, text: label, color: TONE_COLOR[tone] };
	if (!invoice && group === "cancelled") return { title: label, text: reasonOf(order) };
	if (!invoice) return total > 0 ? { title: "Fără factură", text: "De facturat", color: STATE.wait } : { title: "Fără factură" };
	const look = invoiceLook(invoice, payments, { today, currency });
	return { title: invoice.number == null ? "Ciornă" : formatInvoiceNumber(invoice.series, invoice.number), text: look.text, color: TONE_COLOR[look.tone] };
}

/** A line of the ledger: columns, or two lines beside the car's tile where they do not fit. */
function Entry({ row, ctx }) {
	const { order, vehicle, customer, mechanic, total, at, group, work } = row;
	const bill = billOf(row, ctx);
	const name = vehicle?.plate ? formatPlate(vehicle.plate) : `Lucrarea #${order.number}`;
	const client = customer?.name ?? "Fără client";
	return (
		<li className={styles.entry} data-group={group}>
			<MakeTile make={vehicle?.make} size={36} solid />
			<div className={styles.two}>
				<strong>
					<RecordLink type="work-order" id={row.id} className={styles.open} aria-label={[name, vehicleName(vehicle), client, work, bill.title, bill.text].filter(Boolean).join(", ")} translate="no">
						{name}
					</RecordLink>
				</strong>
				<span>
					{vehicleName(vehicle) || "Mașină"}
					<span className={styles.client}> · {client}</span>
				</span>
			</div>
			<div className={cn(styles.two, styles.work)}>
				<strong>{work || "Fără operații"}</strong>
				<span>{client}</span>
			</div>
			<div className={cn(styles.two, styles.hand)}>
				<span className={styles.main}>{mechanic?.name ?? "Fără mecanic"}</span>
				<span>{group === "open" ? `intrată ${whenText(at, ctx.today)}` : `la ${fmtTime(at)}`}</span>
			</div>
			<div className={cn(styles.two, styles.bill)}>
				<span className={styles.main} translate="no">
					{bill.title}
				</span>
				{bill.color ? (
					<StatusDot color={bill.color} className={styles.dot}>
						{bill.text}
					</StatusDot>
				) : (
					bill.text && <span>{bill.text}</span>
				)}
			</div>
			<strong className={styles.total}>{formatAmount(total)}</strong>
		</li>
	);
}

function Day({ title, note, rows, ctx }) {
	return (
		<section className={styles.day} aria-label={title}>
			<header>
				<h2>{title}</h2>
				<p>{note}</p>
			</header>
			<ul className={styles.ledger}>
				{rows.map((row) => (
					<Entry key={row.id} row={row} ctx={ctx} />
				))}
			</ul>
		</section>
	);
}

function Empty({ query, group }) {
	const [title, text] = query
		? [`Nimic pentru „${query}”`, "Caută după număr de înmatriculare, client, mașină, lucrare sau factură."]
		: group === "delivered"
			? ["Nicio mașină predată", "Mașinile predate apar aici, cu factura lor."]
			: ["Nicio lucrare anulată", "Lucrările anulate rămân aici, cu motivul lor."];
	return (
		<div className={styles.empty}>
			<Clock aria-hidden />
			<strong>{title}</strong>
			<p>{text}</p>
		</div>
	);
}

/** `records`: what historyRows needs besides the jobs. `search` and `group` start from the address, which `onChoose` writes. */
export function HistoryView({ workOrders, records, search, group, onChoose, ctx }) {
	const [query, setQuery] = useState(search);
	const searched = useDeferredValue(query).trim();
	const all = useMemo(() => historyRows({ workOrders, ...records }), [workOrders, records]);
	const { rows, days, open, counts } = useMemo(() => shopHistory(all, { group, query: searched }), [all, group, searched]);
	const { visible, hasMore, sentinelRef } = useProgressive(rows, 60);
	const shown = [];
	let left = visible.length;
	for (const { day, rows: list, amount } of days) {
		if (left <= 0) break;
		shown.push({ day, rows: list.slice(0, left), note: group === "delivered" ? `${cars(list.length)} · ${formatMoney(amount, ctx.currency, { decimals: 0 })}` : plural(list.length, "lucrare", "lucrări") });
		left -= list.length;
	}
	return (
		<>
			<div className={styles.tools}>
				<SearchInput
					value={query}
					onChange={(next) => {
						setQuery(next);
						onChoose({ q: next.trim() });
					}}
					placeholder="Număr, client, factură"
					aria-label="Caută în istoric"
					className={styles.search}
				/>
				<TextFilters
					label="Cum s-au încheiat"
					value={group}
					onChange={(next) => onChoose({ show: next })}
					options={[
						{ value: "delivered", label: "Predate", count: counts.delivered.toLocaleString("ro-RO") },
						{ value: "cancelled", label: "Anulate", count: counts.cancelled.toLocaleString("ro-RO") },
					]}
				/>
			</div>
			{open.length > 0 && <Day title="Încă în service" note={cars(open.length)} rows={open} ctx={ctx} />}
			{shown.map(({ day, note, rows: list }) => (
				<Day key={day} title={dayTitle(day, ctx.today)} note={note} rows={list} ctx={ctx} />
			))}
			{!rows.length && !open.length && <Empty query={searched} group={group} />}
			{hasMore && (
				<p ref={sentinelRef} className={styles.loading}>
					Se încarcă…
				</p>
			)}
		</>
	);
}
