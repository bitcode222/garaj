"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { CalendarClock, CalendarPlus, CarFront, ChevronLeft, EllipsisVertical, FileSearch, Gauge, IdCard, Pencil, ReceiptText, Shield, ShieldCheck, Trash2, TriangleAlert, User, Wrench } from "lucide-react";
import { toast } from "@/lib/toast";
import { Card, CardContent, CardHeader } from "@/components/ds/card";
import { useConfirm } from "@/components/ds/confirm";
import { ContactActions } from "@/components/ds/contact";
import { EmptyState, KeyValue, KeyValueGrid, Money, Stat, Timeline } from "@/components/ds/data";
import { ListRow } from "@/components/ds/list";
import { NumberInput } from "@/components/ds/inputs";
import { RecordPage, PageHeader, PageTabs } from "@/components/ds/page";
import { MakeLogo, PlateTag } from "@/components/ds/make-logo";
import { DetailPageSkeleton } from "@/components/ds/skeletons";
import { StatusBadge, ToneBadge } from "@/components/ds/tone";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { orderTotals } from "@/domain/work-order";
import { diffDaysISO } from "@/domain/dates";
import { formatInvoiceNumber } from "@/domain/invoice";
import { formatMoney } from "@/domain/money";
import { vehicleTrail } from "@/domain/vehicle-trail";
import { reminderMessage } from "@/domain/reminders";
import { deadline, estimateKm, formatPlate, kmPerDay, lastReading, serviceDue, vehicleName } from "@/domain/vehicle";
import { fmtDate, fmtKm, fmtRelativeTo, fmtTime, fmtWorkOrder } from "@/lib/format";
import { useOpenDetail } from "@/lib/detail-mode";
import { useWorkspaceChoice } from "@/lib/workspace-state";
import { useMediaQuery, useQueryId } from "@/lib/hooks";
import { APPOINTMENT_STATUS, BODY_TYPES, DEADLINE_STATUS, FUELS, INVOICE_STATE, IN_SHOP_LABEL, WORK_ORDER_STATUS } from "@/lib/labels";
import { closeSheet, openSheet } from "@/lib/sheets";
import { tone } from "@/lib/tones";
import { deleteVehicle, recordMileage } from "@/lib/store/actions";
import { useCollection, useEntity, useIsReady, useSettings, useToday } from "@/lib/store/hooks";
import { selectInvoiceStates, selectInvoicesByVehicle, selectWorkOrdersByVehicle } from "@/lib/store/selectors";
import { cn } from "@/lib/utils";
import { CarHeader, CoverButton, CoverIconButton, coverIconClass } from "@/components/ds/car";
import { makeInk } from "@/lib/colors";
import { RECORD_COLUMNS, RECORD_HEAD, RECORD_WIDTH } from "@/components/ds/record";

export function VehicleDetail() {
	const id = useQueryId();
	const ready = useIsReady();
	const vehicle = useEntity("vehicles", id);
	if (!ready) return <DetailPageSkeleton />;
	// One responsive page on every screen (owner, 12 Dec 2026), the phone included.
	if (!vehicle) {
		return (
			<RecordPage>
				<PageHeader title="Mașină" back={{ href: "/vehicles/", label: "Mașini" }} trail={vehicleTrail(undefined)} />
				<EmptyState icon={FileSearch} title="Mașina nu există" description="A fost ștearsă sau linkul este greșit." />
			</RecordPage>
		);
	}
	return <Vehicle vehicle={vehicle} />;
}

/** Odometer history: one 2px line, 8px markers with a surface ring, hover/focus readout, table twin. */
function MileageChart({ log }) {
	const [active, setActive] = useState(null);
	if (log.length < 2) return null;
	const w = 320;
	const h = 84;
	const t0 = new Date(log[0].date).getTime();
	const t1 = new Date(log[log.length - 1].date).getTime();
	const k0 = Math.min(...log.map((r) => r.km));
	const k1 = Math.max(...log.map((r) => r.km));
	const x = (d) => ((new Date(d).getTime() - t0) / (t1 - t0 || 1)) * (w - 16) + 8;
	const y = (km) => h - 8 - ((km - k0) / (k1 - k0 || 1)) * (h - 16);
	const points = log.map((r) => `${x(r.date).toFixed(1)},${y(r.km).toFixed(1)}`).join(" ");
	const current = active != null ? log[active] : log[log.length - 1];
	return (
		<div className="viz space-y-2">
			<p className="text-xs text-muted-foreground" aria-live="polite">
				<span className="font-semibold text-foreground tabular-nums">{fmtKm(current.km)}</span> · {fmtDate(current.date)}
			</p>
			<svg viewBox={`0 0 ${w} ${h}`} className="h-21 w-full overflow-visible" role="img" aria-label="Evoluția kilometrajului" onPointerLeave={() => setActive(null)}>
				<line x1="0" x2={w} y1={h - 1} y2={h - 1} stroke="var(--viz-grid)" strokeWidth="1" />
				<polyline points={points} fill="none" stroke="var(--viz-1)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
				{log.map((r, i) => (
					<g key={`${r.date}-${r.km}`}>
						<circle cx={x(r.date)} cy={y(r.km)} r={active === i ? 5 : 4} fill="var(--viz-1)" stroke="var(--card)" strokeWidth="2" />
						<rect
							x={x(r.date) - 12}
							y={0}
							width={24}
							height={h}
							fill="transparent"
							tabIndex={0}
							aria-label={`${fmtDate(r.date)}: ${fmtKm(r.km)}`}
							onPointerEnter={() => setActive(i)}
							onFocus={() => setActive(i)}
							onBlur={() => setActive(null)}
						/>
					</g>
				))}
			</svg>
			<details className="text-xs">
				<summary className="cursor-pointer text-muted-foreground">Toate citirile ({log.length})</summary>
				<table className="mt-2 w-full">
					<tbody>
						{[...log].reverse().map((r) => (
							<tr key={`${r.date}-${r.km}`} className="border-t">
								<td className="py-1">{fmtDate(r.date)}</td>
								<td className="py-1 text-right tabular-nums">{fmtKm(r.km)}</td>
							</tr>
						))}
					</tbody>
				</table>
			</details>
		</div>
	);
}

const TAB_LABELS = { general: "General", kilometraj: "Kilometraj", istoric: "Istoric service", programari: "Programări", facturi: "Facturi" };

/** One line of the health check: the state's colour, what it is, and a fix when something is off. */
function HealthRow({ icon: Icon, tone: toneName, label, value, action }) {
	return (
		<li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
			<span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full border", tone(toneName).chip)}>
				<Icon className="size-3.5" aria-hidden />
			</span>
			<span className="min-w-0 flex-1">
				<span className="block text-sm font-medium">{label}</span>
				<span className="block text-xs text-muted-foreground">{value}</span>
			</span>
			{action && <div className="w-full pl-10">{action}</div>}
		</li>
	);
}

function DeadlineCard({ icon: Icon, title, info, date, detail, action }) {
	const meta = DEADLINE_STATUS[info.status];
	return (
		<div className={cn("flex flex-col gap-2 rounded-xl border p-4", info.status !== "ok" && info.status !== "unknown" && tone(meta.tone).soft)}>
			<div className="flex items-center justify-between gap-2">
				<span className="flex items-center gap-2 text-sm font-medium">
					<Icon className="size-4 text-muted-foreground" aria-hidden /> {title}
				</span>
				<ToneBadge tone={meta.tone} size="sm">
					{meta.label}
				</ToneBadge>
			</div>
			<p className="text-lg font-semibold tabular-nums">{date ? fmtDate(date) : "Necompletat"}</p>
			<p className="text-xs text-muted-foreground">{detail}</p>
			{action}
		</div>
	);
}

/** The whole vehicle page, for the overlay. */
export function VehicleEmbedded({ vehicle }) {
	return <Vehicle vehicle={vehicle} embedded />;
}

// The page's columns: the shared record layout (ds/record.jsx).
const WIDTH = cn(RECORD_WIDTH, "md:max-w-[var(--column,1168px)]");
const COLUMNS = RECORD_COLUMNS;
const LOGO = RECORD_HEAD.logoSize;

function Vehicle({ vehicle, embedded = false }) {
	const router = useRouter();
	const confirm = useConfirm();
	const today = useToday();
	const settings = useSettings();
	const owner = useEntity("customers", vehicle.customerId);
	const workOrders = useCollection("workOrders");
	const orders = selectWorkOrdersByVehicle(workOrders).get(vehicle.id) ?? [];
	const [km, setKm] = useState(null);
	const last = lastReading(vehicle);
	const itp = today ? deadline(vehicle.itpExpiry, today) : { status: "unknown" };
	const rca = today ? deadline(vehicle.rcaExpiry, today) : { status: "unknown" };
	const service = today ? serviceDue(vehicle, today) : { status: "unknown" };
	const perDay = kmPerDay(vehicle.mileage ?? []);
	const inShop = orders.find((o) => !["delivered", "cancelled"].includes(o.status));
	const appointments = Object.values(useCollection("appointments"))
		.filter((a) => a.vehicleId === vehicle.id)
		.sort((x, y) => (y.start ?? "").localeCompare(x.start ?? ""));
	const openDetail = useOpenDetail();
	// The tabs under the head (owner, 12 Dec 2026): General (everything about the car), Kilometraj, Istoric, Programări, Facturi.
	const panelId = useId();
	const desktop = useMediaQuery("(min-width: 768px)");
	const [tab, setTab] = useWorkspaceChoice("tab", Object.keys(TAB_LABELS), "general", !embedded);
	const due = [itp, rca, service].filter((info) => info.status === "soon" || info.status === "expired").length;
	const remind = (type, due, days) =>
		owner?.phone ? (
			<ContactActions
				phone={owner.phone}
				labels={false}
				message={reminderMessage({ type, due, days, kmLeft: service.kmLeft, urgency: service.status }, { customer: owner, vehicle, settings })}
			/>
		) : null;

	const invoices = useCollection("invoices");
	const payments = useCollection("payments");
	const docs = selectInvoicesByVehicle(invoices).get(vehicle.id) ?? [];
	const states = today ? selectInvoiceStates(invoices, payments, today) : new Map();
	const unpaid = docs.reduce((sum, inv) => sum + (states.get(inv.id)?.balance ?? 0), 0);
	const overdue = docs.filter((inv) => states.get(inv.id)?.state === "overdue").length;
	const spent = orders.filter((o) => o.status !== "cancelled").reduce((sum, o) => sum + orderTotals(o, settings).gross, 0);
	const active = orders.filter((o) => !["delivered", "cancelled"].includes(o.status));
	const upcoming = today ? appointments.filter((a) => ["scheduled", "confirmed", "arrived"].includes(a.status) && (a.start ?? "").slice(0, 10) >= today && !a.workOrderId).reverse() : [];
	const kmAge = today && last?.date ? diffDaysISO(last.date.slice(0, 10), today) : null;

	// The health check in the right column: each row a state and, when something is off, what to do.
	const deadlineRow = (key, icon, label, info, date, type) => ({
		key,
		icon,
		label,
		tone: DEADLINE_STATUS[info.status].tone,
		value: info.status === "unknown" ? "Lipsește data" : `${DEADLINE_STATUS[info.status].label}${date ? ` · ${fmtDate(date)}` : ""}`,
		action: info.status === "soon" || info.status === "expired" ? remind(type, date, info.days) : null,
	});
	const health = [
		deadlineRow("itp", ShieldCheck, "ITP", itp, vehicle.itpExpiry, "itp"),
		deadlineRow("rca", Shield, "Asigurare RCA", rca, vehicle.rcaExpiry, "rca"),
		deadlineRow("service", Wrench, "Revizie", service, service.dueDate, "service"),
		{
			key: "km",
			icon: Gauge,
			label: "Kilometraj",
			tone: kmAge == null ? "neutral" : kmAge > 180 ? "yellow" : "green",
			value: kmAge == null ? "Nicio citire" : kmAge > 180 ? `Ultima citire acum ${kmAge} zile` : `Actualizat · ${fmtDate(last.date)}`,
		},
		{
			key: "money",
			icon: ReceiptText,
			label: "Plăți",
			tone: overdue ? "red" : unpaid > 0 ? "yellow" : "green",
			value: unpaid > 0 ? `${formatMoney(unpaid, "RON", { decimals: 0 })} de încasat${overdue ? ` · ${overdue} restante` : ""}` : "Nimic de încasat",
		},
		{
			key: "data",
			icon: IdCard,
			label: "Date",
			tone: !vehicle.vin || !owner?.phone ? "yellow" : "green",
			value: [!vehicle.vin && "Lipsește VIN-ul", !owner?.phone && "Lipsește telefonul"].filter(Boolean).join(" · ") || "Complete",
		},
	];
	// What needs attention first: expired, then soon.
	const RANK = { red: 0, yellow: 1, neutral: 2, green: 3 };
	health.sort((a, b) => RANK[a.tone] - RANK[b.tone]);
	const alerts = health.filter((row) => row.tone !== "green");
	const next = upcoming[0];

	const addKm = () => {
		try {
			const warning = recordMileage(vehicle.id, km);
			if (warning) toast.warning(warning);
			else toast.success("Kilometraj adăugat.");
			setKm(null);
		} catch (error) {
			toast.error(error.message);
		}
	};

	const remove = async () => {
		if (!(await confirm({ title: `Ștergi mașina ${vehicle.plate}?`, confirmLabel: "Șterge", destructive: true }))) return;
		try {
			deleteVehicle(vehicle.id);
			toast.success("Mașină ștearsă.");
			if (embedded) closeSheet();
			else router.replace("/vehicles/");
		} catch (error) {
			toast.error(error.message);
		}
	};

	const history = orders.map((o) => ({
		id: o.id,
		icon: WORK_ORDER_STATUS[o.status].icon,
		tone: WORK_ORDER_STATUS[o.status].tone,
		title: (
			<Link href={`/work-orders/detail/?id=${o.id}`} className="hover:underline">
				{o.lines.filter((l) => l.kind === "labor").map((l) => l.description).join(", ") || o.complaint || "Lucrare"}
			</Link>
		),
		meta: fmtDate(o.createdAt),
		content: (
			<span className="flex flex-wrap items-center gap-x-2">
				<span className="font-mono text-xs">{fmtWorkOrder(o.number)}</span>
				{o.mileage && <span>{fmtKm(o.mileage)}</span>}
				<Money value={orderTotals(o, settings).gross} decimals={0} />
			</span>
		),
	}));

	const bookings = appointments.map((a) => ({
		id: a.id,
		icon: APPOINTMENT_STATUS[a.status]?.icon,
		tone: APPOINTMENT_STATUS[a.status]?.tone,
		title: (
			<button type="button" onClick={() => openDetail("appointment", a.id)} className="text-left hover:underline">
				{(a.operations ?? []).map((op) => op.name).filter(Boolean).join(", ") || a.title || "Programare"}
			</button>
		),
		meta: a.start ? `${fmtDate(a.start)} · ${fmtTime(a.start)}` : null,
		content: (
			<span className="flex flex-wrap items-center gap-x-2">
				{a.number != null && <span className="font-mono text-xs">PRG #{a.number}</span>}
				<span>{APPOINTMENT_STATUS[a.status]?.label}</span>
			</span>
		),
	}));

	return (
		// The car's colour runs the full width; the content keeps to WIDTH and COLUMNS.
		<RecordPage width="wide" embedded={embedded} className={embedded ? undefined : "max-w-none"}>
			{embedded ? (
			<PageHeader
				embedded={embedded}
				back={{ href: "/vehicles/", label: "Mașini" }}
				title={
					<span className="flex flex-wrap items-center gap-3">
						<MakeLogo make={vehicle.make} className="size-9" />
						<span>{vehicleName(vehicle) || "Mașină"}</span>
					</span>
				}
				meta={
					<div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
						<PlateTag value={vehicle.plate} />
						{[vehicle.year, vehicle.engine, FUELS[vehicle.fuel], vehicle.color].filter(Boolean).join(" · ")}
						{owner && (
							<>
								<span aria-hidden>·</span>
								<Link href={`/customers/detail/?id=${owner.id}`} className="font-medium text-foreground hover:underline">
									{owner.name}
								</Link>
							</>
						)}
						{inShop && (
							<Link href={`/work-orders/detail/?id=${inShop.id}`}>
								<ToneBadge tone="orange" icon={Wrench}>
									În service · {fmtWorkOrder(inShop.number)}
								</ToneBadge>
							</Link>
						)}
					</div>
				}
				actions={
					<>
						{!inShop && (
							<Button onClick={() => openSheet("checkin", { vehicleId: vehicle.id })}>
								<Wrench /> Primire
							</Button>
						)}
						<Button variant="outline" onClick={() => openSheet("appointment", { vehicleId: vehicle.id })}>
							<CalendarPlus /> <span className="max-sm:hidden">Programează</span>
						</Button>
						<Button variant="outline" size="icon" onClick={() => openSheet("vehicle", { id: vehicle.id })} aria-label="Editează">
							<Pencil />
						</Button>
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button variant="ghost" size="icon" aria-label="Mai multe">
									<EllipsisVertical />
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end">
								<DropdownMenuItem variant="destructive" onSelect={remove}>
									<Trash2 /> Șterge mașina
								</DropdownMenuItem>
							</DropdownMenuContent>
						</DropdownMenu>
					</>
				}
			/>
			) : (
				<CarHeader
					className="mb-6"
					contentClassName={WIDTH}
					logoSize={LOGO}
					solid
					trail={vehicleTrail(vehicle, { bodyLabel: (type) => BODY_TYPES[type] })}
					rowClassName={cn("flex flex-col gap-5 md:items-center", COLUMNS)}
					make={vehicle.make}
					plate={vehicle.plate}
					status={inShop ? `${IN_SHOP_LABEL} · ${fmtWorkOrder(inShop.number)}` : null}
					eyebrow={[vehicle.year, BODY_TYPES[vehicle.bodyType], vehicle.engine, FUELS[vehicle.fuel], vehicle.color].filter(Boolean).join(" · ") || "Mașină"}
					title={vehicleName(vehicle) || "Mașină"}
					facts={[owner?.name, vehicle.vin && `VIN ${vehicle.vin}`].filter(Boolean).join(" · ")}
					back={
						<Link href="/vehicles/" className="mb-4 inline-flex items-center gap-0.5 text-[13px] opacity-75 hover:opacity-100">
							<ChevronLeft className="size-4" aria-hidden /> Mașini
						</Link>
					}
					actions={
						<>
							{inShop ? (
								<CoverButton large icon={Wrench} onClick={() => router.push(`/work-orders/detail/?id=${inShop.id}`)}>
									Deschide lucrarea
								</CoverButton>
							) : (
								<CoverButton large icon={Wrench} onClick={() => openSheet("checkin", { vehicleId: vehicle.id })}>
									Primire
								</CoverButton>
							)}
							<CoverIconButton large light={makeInk(vehicle.make) !== "#ffffff"} icon={CalendarPlus} label="Programează" onClick={() => openSheet("appointment", { vehicleId: vehicle.id })} />
							<CoverIconButton large light={makeInk(vehicle.make) !== "#ffffff"} icon={Pencil} label="Editează" onClick={() => openSheet("vehicle", { id: vehicle.id })} />
							{owner && (
								<Link href={`/customers/detail/?id=${owner.id}`} aria-label={`Proprietar: ${owner.name}`} className={coverIconClass(makeInk(vehicle.make) !== "#ffffff", true)}>
									<User className="size-3.5" aria-hidden />
								</Link>
							)}
							<DropdownMenu>
								<DropdownMenuTrigger asChild>
									<CoverIconButton large light={makeInk(vehicle.make) !== "#ffffff"} icon={EllipsisVertical} label="Mai multe" />
								</DropdownMenuTrigger>
								<DropdownMenuContent align="end">
									<DropdownMenuItem variant="destructive" onSelect={remove}>
										<Trash2 /> Șterge mașina
									</DropdownMenuItem>
								</DropdownMenuContent>
							</DropdownMenu>
						</>
					}
				/>
			)}

			<div className={cn("space-y-6", !embedded && cn(WIDTH, COLUMNS, "md:space-y-0 md:gap-y-6"))}>
				<PageTabs
					panelId={panelId}
					label="Secțiunile mașinii"
					value={tab}
					onValueChange={setTab}
					className={cn(!embedded && "-mt-2 md:col-start-2")}
					options={[
						{ value: "general", label: "General", count: due || null, alert: true },
						{ value: "kilometraj", label: "Kilometraj" },
						{ value: "istoric", label: "Istoric", count: orders.length },
						{ value: "programari", label: "Programări", count: appointments.length },
						{ value: "facturi", label: "Facturi", count: docs.length },
					]}
				/>
				<div id={panelId} role="tabpanel" tabIndex={desktop ? 0 : undefined} aria-label={TAB_LABELS[tab]} className={cn("min-w-0", !embedded && "md:col-start-2")}>
					{tab === "general" && (
						<div className="space-y-6">
							<div className="grid gap-3 sm:grid-cols-3">
								<DeadlineCard icon={ShieldCheck} title="ITP" info={itp} date={vehicle.itpExpiry} detail={vehicle.itpExpiry ? fmtRelativeTo(vehicle.itpExpiry, today) : "Adaugă data expirării"} action={itp.status === "soon" || itp.status === "expired" ? remind("itp", vehicle.itpExpiry, itp.days) : null} />
								<DeadlineCard icon={Shield} title="RCA" info={rca} date={vehicle.rcaExpiry} detail={vehicle.rcaExpiry ? fmtRelativeTo(vehicle.rcaExpiry, today) : "Adaugă data expirării"} action={rca.status === "soon" || rca.status === "expired" ? remind("rca", vehicle.rcaExpiry, rca.days) : null} />
								<DeadlineCard
									icon={Wrench}
									title="Revizie"
									info={service}
									date={service.dueDate}
									detail={service.kmLeft != null ? `${service.kmLeft < 0 ? "depășită cu" : "mai sunt"} ${fmtKm(Math.abs(service.kmLeft))} (estimat)` : "Completează ultima revizie"}
									action={service.status === "soon" || service.status === "expired" ? remind("service", service.dueDate, service.days) : null}
								/>
							</div>
							<Card>
								<CardHeader title="Mașina" icon={CarFront} action={<Button variant="outline" size="sm" onClick={() => openSheet("vehicle", { id: vehicle.id })}><Pencil /> Editează</Button>} />
								<CardContent className="pt-3">
									<KeyValueGrid className="[&_dd]:whitespace-normal">
										<KeyValue label="Număr">{vehicle.plate ? formatPlate(vehicle.plate) : "—"}</KeyValue>
										<KeyValue label="Marcă și model">{vehicleName(vehicle) || "—"}</KeyValue>
										<KeyValue label="An">{vehicle.year || "—"}</KeyValue>
										<KeyValue label="Caroserie">{BODY_TYPES[vehicle.bodyType] || "—"}</KeyValue>
										<KeyValue label="Motor">{[vehicle.engine, FUELS[vehicle.fuel]].filter(Boolean).join(" · ") || "—"}</KeyValue>
										<KeyValue label="Culoare">{vehicle.color || "—"}</KeyValue>
										<KeyValue label="Serie șasiu (VIN)" mono>
											{vehicle.vin || "—"}
										</KeyValue>
										<KeyValue label="Proprietar">
											{owner ? (
												<Link href={`/customers/detail/?id=${owner.id}`} className="hover:underline">
													{owner.name}
												</Link>
											) : (
												"—"
											)}
										</KeyValue>
										<KeyValue label="Kilometraj">{last ? `${fmtKm(last.km)} · ${fmtDate(last.date)}` : "—"}</KeyValue>
										<KeyValue label="Ultima vizită">
											{orders[0] ? (
												<Link href={`/work-orders/detail/?id=${orders[0].id}`} className="hover:underline">
													{fmtDate(orders[0].createdAt)} · {fmtWorkOrder(orders[0].number)}
												</Link>
											) : (
												"—"
											)}
										</KeyValue>
										<KeyValue label="Total lucrări">{orders.length ? `${orders.length} · ${formatMoney(spent, "RON", { decimals: 0 })}` : "—"}</KeyValue>
										<KeyValue label="Interval revizie">
											{(vehicle.serviceIntervalKm || settings.service.intervalKm).toLocaleString("ro-RO")} km / {vehicle.serviceIntervalMonths || settings.service.intervalMonths} luni
										</KeyValue>
										<KeyValue label="Ultima revizie">{vehicle.lastServiceDate ? `${fmtDate(vehicle.lastServiceDate)} · ${fmtKm(vehicle.lastServiceKm)}` : "—"}</KeyValue>
									</KeyValueGrid>
									{vehicle.notes && <p className="mt-4 rounded-lg bg-muted p-3 text-sm whitespace-pre-line">{vehicle.notes}</p>}
								</CardContent>
							</Card>
						</div>
					)}
					{tab === "kilometraj" && (
						<Card>
							<CardHeader title="Kilometraj" icon={Gauge} description={perDay ? `≈ ${Math.round(perDay * 365).toLocaleString("ro-RO")} km / an` : undefined} />
							<CardContent className="space-y-4 pt-3">
								<div className="grid gap-3 sm:grid-cols-3">
									<Stat label="Ultima citire" value={fmtKm(last?.km)} hint={last ? fmtDate(last.date) : "Nicio citire"} />
									<Stat label="Estimat azi" value={perDay ? fmtKm(estimateKm(vehicle, today)) : "—"} hint={perDay ? `≈ ${Math.round(perDay).toLocaleString("ro-RO")} km / zi` : "Mai e nevoie de o citire"} />
									<Stat label="Până la revizie" value={service.kmLeft != null ? fmtKm(Math.abs(service.kmLeft)) : "—"} hint={service.kmLeft == null ? "Completează ultima revizie" : service.kmLeft < 0 ? "depășită (estimat)" : "rămași (estimat)"} />
								</div>
								<MileageChart log={vehicle.mileage ?? []} />
								<div className="flex max-w-md gap-2">
									<div className="flex-1">
										<NumberInput decimals={0} suffix="km" value={km} onValueChange={setKm} placeholder="Citire nouă" aria-label="Kilometraj nou" />
									</div>
									<Button variant="outline" onClick={addKm} disabled={!km} className="max-md:h-11">
										Adaugă
									</Button>
								</div>
							</CardContent>
						</Card>
					)}
					{tab === "istoric" && (
						<Card>
							<CardHeader title="Istoric service" icon={Wrench} description={orders.length ? `${orders.length} vizite · ${formatMoney(spent, "RON", { decimals: 0 })} în total` : undefined} />
							<CardContent className="pt-4">
								{history.length ? <Timeline items={history} /> : <EmptyState compact icon={Wrench} title="Nicio lucrare încă" />}
							</CardContent>
						</Card>
					)}
					{tab === "programari" && (
						<Card>
							<CardHeader title="Programări" icon={CalendarClock} description={`${appointments.length} programări`} />
							<CardContent className="pt-4">
								{bookings.length ? (
									<Timeline items={bookings} />
								) : (
									<EmptyState compact icon={CalendarClock} title="Nicio programare" action={<Button size="sm" onClick={() => openSheet("appointment", { vehicleId: vehicle.id })}>Programează</Button>} />
								)}
							</CardContent>
						</Card>
					)}
					{tab === "facturi" && (
						<Card>
							<CardHeader title="Facturi" icon={ReceiptText} description={unpaid > 0 ? `${formatMoney(unpaid, "RON", { decimals: 0 })} de încasat` : undefined} />
							<CardContent className="px-0 pt-3 md:px-0">
								{docs.length ? (
									<ul className="divide-y border-y">
										{docs.map((inv) => (
											<li key={inv.id}>
												<ListRow href={`/invoices/detail/?id=${inv.id}`}>
													<span className="w-24 shrink-0 font-mono text-xs font-medium">{formatInvoiceNumber(inv.series, inv.number)}</span>
													<span className="flex-1 text-sm text-muted-foreground">{fmtDate(inv.issueDate)}</span>
													{states.get(inv.id) && <StatusBadge map={INVOICE_STATE} value={states.get(inv.id).state} size="sm" />}
													<Money value={inv.totals?.gross ?? 0} className="w-24 text-right text-sm" />
												</ListRow>
											</li>
										))}
									</ul>
								) : (
									<EmptyState compact icon={ReceiptText} title="Nicio factură încă" />
								)}
							</CardContent>
						</Card>
					)}
				</div>

				{/* The right column holds only what needs doing (owner, 12 Dec 2026): the alerts, and the job or booking under way. */}
				<aside aria-label="De urmărit" className={cn("grid min-w-0 items-start gap-6", !embedded && "md:col-start-2 md:grid-cols-2 xl:col-start-3 xl:row-start-2 xl:grid-cols-1")}>
					<Card>
						<CardHeader title="Atenție" icon={TriangleAlert} description={alerts.length ? `${alerts.length} ${alerts.length === 1 ? "alertă" : "alerte"}` : "Totul e în regulă"} />
						{alerts.length > 0 && (
							<CardContent className="pt-1">
								<ul className="divide-y">
									{alerts.map((row) => (
										<HealthRow key={row.key} {...row} />
									))}
								</ul>
							</CardContent>
						)}
					</Card>

					{(active.length > 0 || next) && (
						<Card>
							<CardHeader title="În lucru" icon={Wrench} />
							<CardContent className="px-0 pt-2 md:px-0">
								<ul className="divide-y border-y">
									{active.map((o) => (
										<li key={o.id}>
											<ListRow href={`/work-orders/detail/?id=${o.id}`}>
												<span className="min-w-0 flex-1">
													<span className="block truncate text-sm font-medium">{o.lines.filter((l) => l.kind === "labor").map((l) => l.description).join(", ") || o.complaint || "Lucrare"}</span>
													<span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
														<span className="font-mono text-xs text-muted-foreground">{fmtWorkOrder(o.number)}</span>
														<StatusBadge map={WORK_ORDER_STATUS} value={o.status} size="sm" />
													</span>
												</span>
											</ListRow>
										</li>
									))}
									{next && (
										<li>
											<ListRow onClick={() => openDetail("appointment", next.id)}>
												<span className="min-w-0 flex-1">
													<span className="block truncate text-sm font-medium">{(next.operations ?? []).map((op) => op.name).filter(Boolean).join(", ") || next.title || "Programare"}</span>
													<span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
														<span className="text-xs whitespace-nowrap text-muted-foreground">{fmtDate(next.start)} · {fmtTime(next.start)}</span>
														<StatusBadge map={APPOINTMENT_STATUS} value={next.status} size="sm" />
													</span>
												</span>
											</ListRow>
										</li>
									)}
								</ul>
							</CardContent>
						</Card>
					)}
				</aside>
			</div>
		</RecordPage>
	);
}
