"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { FilePlus2, LayoutGrid, Plus, Rows3 } from "lucide-react";
import { useViewSwitch } from "@/components/ds/blocks";
import { NavIcon, PHONE, PhoneNavBar } from "@/components/ds/nav-bar";
import { INVOICE_AGES, INVOICE_SORTS, INVOICE_VIEWS, invoiceRows, invoiceSearch, listInvoices } from "@/domain/invoice-list";
import { plural } from "@/lib/format";
import { useMediaQuery } from "@/lib/hooks";
import { createInvoiceDraft } from "@/lib/store/actions";
import { useCollection, useIsReady, useSettings, useToday } from "@/lib/store/hooks";
import { selectInvoicesSorted, selectPaymentsByInvoice } from "@/lib/store/selectors";
import { BANI_LOOK_KEY } from "./invoice-detail";
import { InvoiceMoney } from "./invoice-money";
import { InvoiceRegister } from "./invoice-register";
import { InvoicesSkeleton } from "./invoices-skeleton";
import styles from "./invoices.module.css";

// Facturi, in Azi's look: the money first (owed, billed, collected), then the register of every invoice.

// What is chosen lives in the address, so an opened invoice comes back to the same list and a link can point into it.
const DEFAULTS = { view: "all", year: null, month: null, age: null, by: "due", sort: null, q: null };
const VALID = {
	view: (v) => v in INVOICE_VIEWS,
	year: (v) => /^\d{4}$/.test(v),
	month: (v) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v),
	age: (v) => INVOICE_AGES.includes(v),
	by: (v) => v === "client",
	sort: (v) => INVOICE_SORTS.includes(v.replace(/^-/, "")),
};

function readChosen(params) {
	return Object.fromEntries(
		Object.entries(VALID).map(([key, valid]) => {
			const value = params.get(key);
			return [key, value != null && valid(value) ? value : DEFAULTS[key]];
		}),
	);
}

/** Writes the choices into the address without a navigation (useSearchParams follows the history API). */
function writeChosen(changes) {
	const params = new URLSearchParams(window.location.search);
	for (const [key, value] of Object.entries(changes)) {
		if (!value || value === DEFAULTS[key]) params.delete(key);
		else params.set(key, value);
	}
	const query = params.toString();
	window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
}

export function InvoicesPage() {
	const ready = useIsReady();
	const today = useToday();
	const settings = useSettings();
	const router = useRouter();
	const params = useSearchParams();
	const phone = useMediaQuery(PHONE);
	const invoices = useCollection("invoices");
	const payments = useCollection("payments");
	const customers = useCollection("customers");
	const vehicles = useCollection("vehicles");
	const [look, lookSwitch] = useViewSwitch(BANI_LOOK_KEY, [
		{ value: "table", label: "Tabel", icon: Rows3 },
		{ value: "cards", label: "Plăci", icon: LayoutGrid },
	]);
	const [query, setQuery] = useState(() => params.get("q") ?? "");
	const searched = useDeferredValue(query);
	const register = useRef(null);
	const chosen = readChosen(params);
	const { view, year, month, age, sort } = chosen;
	const { vatPayer, series } = settings.invoicing;

	useEffect(() => {
		router.prefetch("/invoices/detail/");
	}, [router]);

	const rows = useMemo(
		() => (today ? invoiceRows({ invoices: selectInvoicesSorted(invoices), paymentsByInvoice: selectPaymentsByInvoice(payments), customers, vehicles, today, vatPayer }) : []),
		[invoices, payments, customers, vehicles, today, vatPayer],
	);
	const list = useMemo(() => listInvoices(rows, { view, period: month ?? year, age, match: invoiceSearch(searched), sort, today }), [rows, view, month, year, age, searched, sort, today]);

	if (!ready || !today) return <InvoicesSkeleton />;

	const search = (next) => {
		setQuery(next);
		writeChosen({ q: next.trim() });
	};
	const chooseAge = (next) => {
		if (next === age) return writeChosen({ age: null });
		// The ages count every unpaid invoice, so the register shows them all too; on a phone it is further down.
		search("");
		writeChosen({ view: "due", age: next, year: null, month: null });
		if (phone) register.current.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
	};
	const newInvoice = () => router.push(`/invoices/detail/?id=${createInvoiceDraft().id}`);

	return (
		<>
			{phone && (
				<PhoneNavBar
					title="Facturi"
					collapsed
					actions={
						<NavIcon label="Factură nouă" onClick={newInvoice}>
							<Plus />
						</NavIcon>
					}
				/>
			)}
			<div className={styles.page}>
				<div className={styles.column}>
					<header className={styles.head}>
						<h1>Facturi</h1>
						<p>
							{plural(rows.length, "document", "documente")} · seria {series}
						</p>
						<div className={styles.headActions}>
							{lookSwitch}
							<button type="button" className={styles.go} onClick={newInvoice}>
								<FilePlus2 aria-hidden /> Factură nouă
							</button>
						</div>
					</header>
					<InvoiceMoney
						rows={rows}
						payments={payments}
						today={today}
						currency={settings.currency}
						year={year}
						month={month}
						age={age}
						onYear={(next) => writeChosen({ year: next, month: null })}
						onMonth={(next) => writeChosen({ month: next === month ? null : next })}
						onAge={chooseAge}
					/>
					<InvoiceRegister ref={register} list={list} chosen={chosen} onChoose={writeChosen} query={query} onQuery={search} look={phone ? "table" : look} today={today} onNew={newInvoice} />
				</div>
			</div>
		</>
	);
}
