"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import { Plus, Wrench } from "lucide-react";
import { useAccount } from "@/components/shell/account-menu";
import { AziPage } from "@/components/ds/azi-page";
import { Button } from "@/components/ui/button";
import { WorkspaceHeader } from "@/components/ds/workspace";
import { ViewSwitch } from "@/components/ds/blocks";
import { NavIcon, PHONE, PhoneNavBar } from "@/components/ds/nav-bar";
import { runningJobs } from "@/domain/work-clock";
import { expectedToday, shopRows } from "@/domain/work-order-list";
import { atMinute } from "@/features/calendar/utils";
import { useLocalPreference, useMediaQuery, useNowMinute, writeQuery } from "@/lib/hooks";
import { JOBS_LABEL } from "@/lib/labels";
import { openSheet } from "@/lib/sheets";
import { useCollection, useIsReady, useSettings, useToday } from "@/lib/store/hooks";
import { selectActive, selectPaymentsByInvoice } from "@/lib/store/selectors";
import { cn } from "@/lib/utils";
import { Glide } from "./glide";
import { HallView } from "./hall-view";
import { HistoryView } from "./history-view";
import { cars } from "./shop-text";
import { STAGE_IDS, StagesView } from "./stages-view";
import styles from "./work-orders.module.css";
import { WorkOrdersSkeleton } from "./work-orders-skeleton";

// Lucrări, in Azi's look: the cars in the shop as covers by stage ("Etape") or on their lifts ("Hală"), and the ones that
// left ("Istoric"). The first two are how this device likes to see the shop; the history, and what is chosen or searched,
// live in the address, so a job opened from there comes back to it.

const LOOK_KEY = "garaj.atelier.look";
const LOOKS = [
	{ value: "stages", label: "Etape" },
	{ value: "hall", label: "Hală" },
];
const HISTORY = { value: "history", label: "Istoric" };

const receive = () => openSheet("checkin", { centered: true });

/** How many cars are here, how many are past their promise, how many can leave. */
function Summary({ rows }) {
	const late = rows.filter((row) => row.late).length;
	const ready = rows.filter((row) => row.order.status === "ready").length;
	return (
		<p className={styles.summary}>
			<span className={late ? styles.count : undefined}>{rows.length ? cars(rows.length) : "nicio mașină"}</span>
			{late > 0 && <span className={styles.alert}>{late === 1 ? "una întârzie" : `${late} întârzie`}</span>}
			{ready > 0 && <span className={styles.extra}>{ready} gata de predat</span>}
		</p>
	);
}

export function WorkOrdersPage() {
	const ready = useIsReady();
	const today = useToday();
	const minute = useNowMinute();
	const settings = useSettings();
	const router = useRouter();
	const params = useSearchParams();
	const phone = useMediaQuery(PHONE);
	const [look, setLook] = useLocalPreference(LOOK_KEY, LOOKS[0].value, LOOKS.map((x) => x.value));
	const { member } = useAccount();
	const staffId = member?.id ?? null;
	const workOrders = useCollection("workOrders");
	const appointments = useCollection("appointments");
	const vehicles = useCollection("vehicles");
	const customers = useCollection("customers");
	const staff = useCollection("staff");
	const bays = useCollection("bays");
	const invoices = useCollection("invoices");
	const payments = useCollection("payments");

	const view = params.get("view") === HISTORY.value ? HISTORY.value : look;
	const only = STAGE_IDS.find((id) => id === params.get("stage")) ?? null;
	const now = today && minute != null ? atMinute(today, minute) : null;

	useEffect(() => {
		router.prefetch("/work-orders/detail/");
	}, [router]);

	const records = useMemo(() => ({ vehicles, customers, staff, invoices, paymentsByInvoice: selectPaymentsByInvoice(payments), settings }), [vehicles, customers, staff, invoices, payments, settings]);
	const rows = useMemo(() => (now ? shopRows({ workOrders, appointments, bays, now, ...records }) : []), [workOrders, appointments, bays, now, records]);
	const expected = useMemo(() => (now ? expectedToday({ appointments, vehicles, customers, now }) : []), [appointments, vehicles, customers, now]);
	const ctx = useMemo(() => ({ today, currency: settings.currency, settings, staffId, running: runningJobs(rows.map((row) => row.order)) }), [today, settings, staffId, rows]);

	if (!ready || !now) return <WorkOrdersSkeleton />;

	const show = (next) => {
		if (next === view) return;
		if (next !== HISTORY.value) setLook(next);
		writeQuery({ view: next === HISTORY.value ? next : null, stage: null, show: null, q: null });
	};
	return (
		<>
			{phone && (
				<PhoneNavBar
					title={JOBS_LABEL}
					collapsed
					actions={
						<NavIcon label="Primește o mașină" onClick={receive}>
							<Plus />
						</NavIcon>
					}
				/>
			)}
			<AziPage className={cn(styles.page, view === "hall" && styles.outdoors)}>
				{phone ? (
					<header className={styles.head}>
						<h1>{JOBS_LABEL}</h1>
						<Summary rows={rows} />
						<div className={styles.headActions}>
							<ViewSwitch value={view} onChange={show} options={[...LOOKS, HISTORY]} />
						</div>
					</header>
				) : (
					<WorkspaceHeader title={JOBS_LABEL} summary={<Summary rows={rows} />}>
						<ViewSwitch value={view} onChange={show} options={[...LOOKS, HISTORY]} label="Afișare lucrări" />
						<Button onClick={receive}><Plus aria-hidden /> Primește o mașină</Button>
					</WorkspaceHeader>
				)}
				<Glide>
					{view === "history" ? (
						<HistoryView
							workOrders={workOrders}
							records={records}
							search={params.get("q") ?? ""}
							group={params.get("show") === "cancelled" ? "cancelled" : "delivered"}
							onChoose={(changes) => writeQuery(changes, { show: "delivered" })}
							ctx={ctx}
						/>
					) : view === "hall" ? (
						<HallView rows={rows} bays={selectActive(bays)} expected={expected} now={now} ctx={ctx} />
					) : rows.length ? (
						<StagesView rows={rows} only={only} onOnly={(stage) => writeQuery({ stage })} phone={phone} ctx={ctx} />
					) : (
						<div className={styles.empty}>
							<Wrench aria-hidden />
							<strong>Nicio mașină în service</strong>
							<p>Când primești una, apare aici cu orele, operațiile și prețul ei.</p>
							<button type="button" className={styles.button} onClick={receive}>
								<Plus aria-hidden /> Primește o mașină
							</button>
						</div>
					)}
				</Glide>
			</AziPage>
		</>
	);
}
