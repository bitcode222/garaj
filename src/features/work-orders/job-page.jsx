"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Check, ChevronDown, ChevronRight, CircleX, Warehouse, MessageCircle, MessageSquareText, Pencil, Printer, Send, Share2, Star, Trash2 } from "lucide-react";
import { StatusDot } from "@/components/ds/blocks";
import { Breadcrumbs } from "@/components/ds/breadcrumbs";
import { MakeTile } from "@/components/ds/car";
import { Card, CardContent, CardHeader } from "@/components/ds/card";
import { useConfirm } from "@/components/ds/confirm";
import { ContactActions } from "@/components/ds/contact";
import { Initials, Money } from "@/components/ds/data";
import { Field } from "@/components/ds/inputs";
import { Page, PageTabs } from "@/components/ds/page";
import { Plate } from "@/components/ds/plate";
import { Sheet } from "@/components/ds/sheet";
import { ToneBadge } from "@/components/ds/tone";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { smsHref, whatsappHref } from "@/domain/customer";
import { todayISO } from "@/domain/dates";
import { buildSnapshot } from "@/domain/invoice";
import { acceptedTotal, billableLines } from "@/domain/lucrare";
import { vehicleName } from "@/domain/vehicle";
import { visitTrip } from "@/domain/visit-dates";
import { isRunning } from "@/domain/work-clock";
import { estimateMessage, inspectionSummary, isOpen, orderTotals, readyMessage } from "@/domain/work-order";
import { JobWarnings } from "@/features/calendar/booking-warnings";
import { useWalk } from "@/features/flow/visit-links";
import { InvoiceDocument } from "@/features/invoices/invoice-document";
import { TotalsBlock } from "@/features/lines/totals-block";
import { useTick } from "@/features/running/running-job";
import { makeCover, makeInk, TONE_COLOR } from "@/lib/colors";
import { fmtDate, fmtHours, fmtKm, fmtWorkOrder } from "@/lib/format";
import { printPage, shareText, useDraft } from "@/lib/hooks";
import { FUEL_LEVELS, WORK_ORDER_STATUS } from "@/lib/labels";
import { holdEdits } from "@/lib/pending-edits";
import { deleteWorkOrder, stopWork, updateWorkOrder } from "@/lib/store/actions";
import { useCollection, useEntity, useSettings } from "@/lib/store/hooks";
import { selectActive } from "@/lib/store/selectors";
import { toast } from "@/lib/toast";
import { workOrderTrail } from "@/lib/trails";
import { cn } from "@/lib/utils";
import { DevizTable } from "./deviz-table";
import { InspectionChecklist } from "./inspection";
import { JobHistory, JobLog } from "./job-history";
import { JobOperations } from "./job-operations";
import { JobReasonDialog, useJobMoves } from "./job-state";
import { jobHeadline } from "./job-text";
import { Trip } from "./shop-covers";
import styles from "./job-page.module.css";

// One job's own page, from the tablet up (owner, 25 Dec 2026, docs/DESIGN.md §4; the phone's is phone-job.jsx). In the
// car's colour, in the same two columns as below it: its stay, the title, the car, and once the client accepted the deviz
// what is to do; to the right the state and the last things that happened. Below: who repairs it and where, the deviz,
// what the client says; to the right whose car it is.

const TABS = { general: "General", inspectie: "Inspecție", note: "Note", istoric: "Istoric" };
const NOT_ACCEPTED = ["estimate", "cancelled", "declined"];
const STATES = ["estimate", "approved", "in_progress", "waiting_parts", "ready", "delivered"];
const stateColor = (status) => TONE_COLOR[WORK_ORDER_STATUS[status]?.tone] ?? TONE_COLOR.neutral;
const stateLabel = (status) => WORK_ORDER_STATUS[status]?.label ?? "Refuzat";

export function JobPage({ order }) {
	const router = useRouter();
	const confirm = useConfirm();
	const walk = useWalk(false);
	const settings = useSettings();
	const customers = useCollection("customers");
	const invoices = useCollection("invoices");
	const appointment = useEntity("appointments", order.appointmentId);
	const vehicle = useEntity("vehicles", order.vehicleId);
	const staff = selectActive(useCollection("staff"));
	const bays = selectActive(useCollection("bays"));
	const [tab, setTab] = useState("general");
	const tabs = useRef(null);
	const [devizOpen, setDevizOpen] = useState(false);
	const [printing, setPrinting] = useState(false);
	const [draft, update, flush] = useDraft(order, ({ title, complaint, diagnosis, notes, lines, inspection, staffId, bayId }) =>
		updateWorkOrder(order.id, { title: title ?? null, complaint, diagnosis, notes, lines, inspection, staffId, bayId }),
	);
	useEffect(() => holdEdits(flush), [flush]);
	// The visit bar's "Adaugă" points at the lines.
	useEffect(() => {
		const show = (event) => {
			if (event.detail !== order.id) return;
			flushSync(() => {
				setTab("general");
				setDevizOpen(true);
			});
		};
		window.addEventListener("garaj:show-job-lines", show);
		return () => window.removeEventListener("garaj:show-job-lines", show);
	}, [order.id]);

	const customer = customers[order.customerId];
	const owner = customers[vehicle?.customerId] ?? customer;
	const invoice = order.invoiceId ? invoices[order.invoiceId] : null;
	const open = isOpen(order);
	const accepted = !NOT_ACCEPTED.includes(order.status);
	const billed = Boolean(invoice && invoice.status !== "draft" && invoice.status !== "cancelled");
	const fixed = !open || billed; // its lines can no longer change
	const vatPayer = settings.invoicing.vatPayer;
	const totals = orderTotals(draft, settings);
	const summary = inspectionSummary(draft.inspection);
	const message = estimateMessage({ order: draft, customer, vehicle, settings });
	const moves = useJobMoves({
		order,
		invoice,
		appointment,
		beforeMove: () => {
			flush();
			if (isRunning(order)) stopWork(order.id);
		},
	});
	const current = { ...order, ...draft, status: order.status, timeLog: order.timeLog };

	const remove = async () => {
		if (!(await confirm({ title: `Ștergi lucrarea ${fmtWorkOrder(order.number)}?`, description: "Nu se poate anula.", confirmLabel: "Șterge", destructive: true }))) return;
		try {
			deleteWorkOrder(order.id);
			toast.success("Lucrare ștearsă.");
			router.replace("/work-orders/");
		} catch (error) {
			toast.error(error.message);
		}
	};
	const showHistory = () => {
		flushSync(() => setTab("istoric"));
		const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		tabs.current?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
		tabs.current?.querySelector("[aria-selected=true]")?.focus({ preventScroll: true });
	};
	const share = async () => {
		if ((await shareText({ title: `Deviz ${fmtWorkOrder(order.number)}`, text: message })) === "copied") toast.success("Devizul a fost copiat.");
	};

	const send = (trigger) => (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-56">
				{customer?.phone && (
					<>
						<DropdownMenuItem asChild>
							<a href={whatsappHref(customer.phone, message)} target="_blank" rel="noreferrer">
								<MessageCircle /> Trimite pe WhatsApp
							</a>
						</DropdownMenuItem>
						<DropdownMenuItem asChild>
							<a href={smsHref(customer.phone, message)}>
								<MessageSquareText /> Trimite prin SMS
							</a>
						</DropdownMenuItem>
					</>
				)}
				<DropdownMenuItem onSelect={share}>
					<Share2 /> Distribuie…
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={() => setPrinting(true)}>
					<Printer /> Tipărește devizul
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
	const table = <DevizTable lines={draft.lines} onChange={(lines) => update({ lines })} staff={staff} vatPayer={vatPayer} readOnly={fixed} defaultStaffId={draft.staffId} />;
	const sums = draft.lines.length > 0 && <TotalsBlock totals={totals} vatPayer={vatPayer} currency={settings.currency} emphasis="sm" className="ml-auto w-full max-w-72 pt-4" />;

	return (
		<Page className="max-w-none">
			<header className={cn(styles.head, "-mx-4 -mt-4 px-4 md:-mx-6 md:-mt-6 md:px-6 lg:-mx-8 lg:-mt-8 lg:px-8")} style={{ "--cover": makeCover(vehicle?.make), "--on-cover": makeInk(vehicle?.make) }}>
				<div className={styles.width}>
					<div className={cn(styles.grid, styles.top)}>
						{vehicle && <MakeTile make={vehicle.make} size={72} solid className={styles.logo} />}
						{/* The trail's last step is the job's number. */}
						<div className={cn(styles.trail, "flex items-center text-[13px]")}>
							<Breadcrumbs items={workOrderTrail(order)} onColor className="shrink-0" />
							<p className="min-w-0 truncate opacity-75">· deschisă {fmtDate(order.createdAt, "d MMM, HH:mm")}</p>
						</div>
						<div className={styles.state}>
							<StatePill order={order} moves={moves} onRemove={remove} />
						</div>
						<div className={styles.main}>
							<JobStay order={order} appointment={appointment} />
							<JobTitle draft={draft} locked={!open} onChange={(title) => update({ title })} />
							{vehicle && <CarLink vehicle={vehicle} order={order} />}
							{accepted && <JobOperations order={current} onLines={(lines) => update({ lines })} flush={flush} staff={staff} vatPayer={vatPayer} readOnly={!open} fixed={fixed} />}
						</div>
						<JobLog order={order} currency={settings.currency} onAll={showHistory} className={styles.log} />
					</div>
				</div>
			</header>

			<div className={styles.width}>
				<div ref={tabs} className={cn(styles.grid, styles.columns)}>
					<PageTabs
						className={styles.tabs}
						label="Secțiunile lucrării"
						value={tab}
						onValueChange={setTab}
						options={[
							{ value: "general", label: TABS.general },
							{ value: "inspectie", label: TABS.inspectie, count: summary.urgent + summary.attention || null, alert: true },
							{ value: "note", label: TABS.note },
							{ value: "istoric", label: TABS.istoric },
						]}
					/>
					<div role="tabpanel" aria-label={TABS[tab]} className={styles.column}>
						{tab === "general" && (
							<>
								<JobTeam draft={draft} staff={staff} bays={bays} locked={!open} onChange={update} />
								<JobNotice order={order} onReactivate={() => moves.perform(moves.flow.next)} onReview={() => walk({ kind: "review", id: order.id, direction: "forward", props: { workOrderId: order.id } })} />
								{accepted ? (
									<AcceptedDeviz order={current} total={totals.gross} vatPayer={vatPayer} open={devizOpen} onToggle={() => setDevizOpen(!devizOpen)} send={send} onPrint={() => setPrinting(true)}>
										{table}
										{sums}
									</AcceptedDeviz>
								) : (
									<Card id={`job-lines-${order.id}`} className="scroll-mt-24">
										<CardHeader title="Deviz" description={vatPayer ? "Prețuri fără TVA" : "Neplătitor de TVA"} action={order.status === "estimate" ? <StatusDot color={TONE_COLOR.yellow}>Așteaptă răspunsul clientului</StatusDot> : null} />
										<CardContent>
											{table}
											{sums}
											{order.status === "estimate" && (
												<div className="mt-4 flex flex-wrap justify-end gap-2 border-t pt-4">
													{send(
														<Button variant="outline">
															<Send /> Trimite clientului
														</Button>,
													)}
													<Button disabled={!draft.lines.length} onClick={() => moves.apply("approved")}>
														<Check /> Clientul a acceptat
													</Button>
												</div>
											)}
										</CardContent>
									</Card>
								)}
								<Card>
									<CardHeader title="Reclamație și constatări" />
									<CardContent className={styles.pair}>
										<Field label="Ce reclamă clientul">{(id) => <Textarea id={id} readOnly={!open} value={draft.complaint ?? ""} onChange={(e) => update({ complaint: e.target.value })} />}</Field>
										<Field label="Diagnostic">{(id) => <Textarea id={id} readOnly={!open} value={draft.diagnosis ?? ""} onChange={(e) => update({ diagnosis: e.target.value })} placeholder="ce ai găsit la verificare" />}</Field>
									</CardContent>
								</Card>
							</>
						)}
						{tab === "inspectie" && (
							<Card>
								<CardHeader
									title="Inspecție"
									description="Recomandările ajung în mesajul către client"
									action={
										<div className="flex gap-1.5">
											{summary.urgent > 0 && <ToneBadge tone="red">{summary.urgent} urgent</ToneBadge>}
											{summary.attention > 0 && <ToneBadge tone="yellow">{summary.attention} atenție</ToneBadge>}
										</div>
									}
								/>
								<CardContent>
									<InspectionChecklist items={draft.inspection} onChange={(inspection) => update({ inspection })} readOnly={!open} />
								</CardContent>
							</Card>
						)}
						{tab === "note" && (
							<Card>
								<CardHeader title="Notițe interne" description="Nu apar pe documente" />
								<CardContent>
									<Textarea aria-label="Notițe interne" readOnly={!open} value={draft.notes ?? ""} onChange={(e) => update({ notes: e.target.value })} placeholder="ex. clientul așteaptă în service" />
								</CardContent>
							</Card>
						)}
						{tab === "istoric" && (
							<Card>
								<CardHeader title="Istoric" />
								<CardContent>
									<JobHistory order={order} currency={settings.currency} limit={Infinity} detailed />
								</CardContent>
							</Card>
						)}
					</div>
					<aside aria-label="Client și total" className={cn(styles.column, styles.side)}>
						<Card>
							<CardContent className="space-y-4 md:p-4">
								{owner && <Person role="Proprietar" customer={owner} message={order.status === "ready" ? readyMessage({ customer: owner, vehicle, settings }) : undefined} />}
								{customer && customer.id !== owner?.id && (
									<div className="border-t pt-4">
										<Person role={appointment ? "A făcut programarea" : "A adus mașina"} customer={customer} />
									</div>
								)}
							</CardContent>
						</Card>
						<JobWarnings order={order} />
						<Card>
							<CardContent>
								<p className="text-xs text-muted-foreground">{accepted ? "Total lucrare" : "Total deviz"}</p>
								<p className="mb-2 text-title">
									<Money value={totals.gross} currency={settings.currency} />
								</p>
								<dl className="space-y-1.5 text-[13px]">
									{[
										["Manoperă", fmtHours(totals.hours)],
										["Piese", <Money key="p" value={totals.parts} />],
										["Marjă piese", <Money key="m" value={totals.partsMargin} />],
									].map(([label, value]) => (
										<div key={label} className="flex justify-between gap-3">
											<dt className="text-muted-foreground">{label}</dt>
											<dd className="tabular-nums">{value}</dd>
										</div>
									))}
								</dl>
							</CardContent>
						</Card>
					</aside>
				</div>
			</div>

			<JobReasonDialog moves={moves} />
			<Sheet
				open={printing}
				onOpenChange={setPrinting}
				title={`Deviz ${fmtWorkOrder(order.number)}`}
				footer={
					<Button onClick={() => printPage(`Deviz ${order.number}`)}>
						<Printer /> Tipărește / PDF
					</Button>
				}
			>
				<InvoiceDocument
					invoice={{ ...draft, lines: billableLines(draft), series: "", number: order.number, issueDate: todayISO(), dueDate: null, notes: draft.complaint ? `Reclamație: ${draft.complaint}` : "" }}
					snapshot={buildSnapshot({ settings, customer, vehicle, mileage: order.mileage })}
					totals={totals}
					currency={settings.currency}
					heading="Deviz estimativ"
					numberLabel={`Lucrarea ${fmtWorkOrder(order.number)}`}
					legal={false}
				/>
			</Sheet>
		</Page>
	);
}

/** The job's state, on the top right of the colour; a click lists every state it can go to. */
function StatePill({ order, moves, onRemove }) {
	const { flow, perform, apply } = moves;
	const to = (status) => flow.moves.find((move) => move.to === status);
	const cancel = to("cancelled");
	const removable = ["estimate", "cancelled", "declined"].includes(order.status) && !order.invoiceId;
	const choose = (status) => (order.status === "declined" ? apply("estimate") : perform(to(status)));
	const can = (status) => (order.status === "declined" ? status === "estimate" : Boolean(to(status)));
	return (
		<DropdownMenu>
			<DropdownMenuTrigger className={styles.pill} aria-label={`Starea lucrării: ${stateLabel(order.status)}`}>
				<span aria-hidden className={styles.dot} style={{ background: stateColor(order.status) }} />
				{stateLabel(order.status)}
				<ChevronDown className="size-3.5" aria-hidden />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-60">
				{STATES.map((status) => (
					<DropdownMenuItem key={status} disabled={status !== order.status && !can(status)} onSelect={() => status !== order.status && choose(status)}>
						<span aria-hidden className={cn(styles.dot, "mx-1")} style={{ background: stateColor(status) }} />
						<span className={cn("flex-1", status === order.status && "font-semibold")}>{stateLabel(status)}</span>
						{status === order.status && <Check aria-label="Starea de acum" />}
					</DropdownMenuItem>
				))}
				{(cancel || removable) && <DropdownMenuSeparator />}
				{cancel && (
					<DropdownMenuItem variant="destructive" className={cancel.allowed ? undefined : "opacity-60"} onSelect={() => perform(cancel)}>
						<CircleX /> Anulează lucrarea
					</DropdownMenuItem>
				)}
				{removable && (
					<DropdownMenuItem variant="destructive" onSelect={onRemove}>
						<Trash2 /> Șterge lucrarea
					</DropdownMenuItem>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/** When the car came in, when it leaves and how far along it is, as on its cover in Lucrări (shop-covers.jsx). */
function JobStay({ order, appointment }) {
	const now = useTick(isOpen(order));
	return (
		<div className={styles.stay}>
			<Trip trip={visitTrip({ order, appointment, now })} today={todayISO()} />
		</div>
	);
}

/** The car, under the title: the whole row is the way to the car's page. */
function CarLink({ vehicle, order }) {
	const facts = [vehicle.year, vehicle.engine, order.mileage != null && fmtKm(order.mileage), order.fuelLevel != null && `combustibil ${FUEL_LEVELS[order.fuelLevel]}`];
	return (
		<Link href={`/vehicles/detail/?id=${vehicle.id}`} className={styles.car}>
			<span className="min-w-0">
				<span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
					<span className={styles.carName}>{vehicleName(vehicle) || "Mașină"}</span>
					<Plate value={vehicle.plate} size="sm" />
				</span>
				<span className="block text-[13px] opacity-80">{facts.filter(Boolean).join(" · ")}</span>
			</span>
			<ChevronRight className={styles.go} aria-hidden />
		</Link>
	);
}

/** The title, typed in place. Left empty, the job is named by what the client said, as before it had a title. */
function JobTitle({ draft, locked, onChange }) {
	const id = useId();
	const text = draft.title ?? jobHeadline(draft);
	return (
		<h1 className={styles.title}>
			<textarea
				id={id}
				rows={1}
				aria-label="Titlul lucrării"
				value={text}
				readOnly={locked}
				onChange={(event) => onChange(event.target.value.replace(/\n/g, " "))}
				onBlur={() => draft.title != null && !draft.title.trim() && onChange(null)}
				onKeyDown={(event) => (event.key === "Enter" || event.key === "Escape") && event.currentTarget.blur()}
			/>
			{!locked && (
				<label htmlFor={id} className="cursor-text">
					<Pencil className="size-4 opacity-60" aria-hidden />
				</label>
			)}
		</h1>
	);
}

function JobTeam({ draft, staff, bays, locked, onChange }) {
	const mechanic = staff.find((member) => member.id === draft.staffId);
	const part = (label, icon, field, options) => (
		<div className={styles.who}>
			{icon}
			<div className="min-w-0 flex-1">
				<p className="text-xs text-muted-foreground">{label}</p>
				<Select value={draft[field] ?? "none"} disabled={locked} onValueChange={(value) => onChange({ [field]: value === "none" ? null : value })}>
					<SelectTrigger aria-label={label} className="h-7! max-w-full justify-start gap-1.5 border-0 bg-transparent p-0 text-[15px] font-semibold shadow-none dark:bg-transparent dark:hover:bg-transparent">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="none">Nealocat</SelectItem>
						{options.map((option) => (
							<SelectItem key={option.id} value={option.id}>
								{option.name}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
		</div>
	);
	return (
		<Card className={styles.team} role="group" aria-label="Cine repară și unde">
			{part("Repară", <Initials name={mechanic?.name ?? "?"} tone={mechanic?.color} className="size-9" />, "staffId", staff)}
			{part(
				"Pe postul",
				<span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-muted">
					<Warehouse className="size-[18px]" aria-hidden />
				</span>,
				"bayId",
				bays,
			)}
		</Card>
	);
}

/** What the state alone does not say: which part it waits for, why it was cancelled, and the review once the car left. */
function JobNotice({ order, onReactivate, onReview }) {
	const reason = [...(order.activity ?? [])].reverse().find((entry) => entry.type === "status" && entry.to === order.status)?.reason;
	const when = order.dates?.[order.status] ? fmtDate(order.dates[order.status], "d MMM, HH:mm") : null;
	let text = null;
	let action = null;
	if (order.status === "waiting_parts" && reason) text = `Așteaptă: ${reason}`;
	if (order.status === "cancelled") {
		text = ["Lucrare anulată", when, reason].filter(Boolean).join(" · ");
		action = (
			<Button size="sm" variant="outline" onClick={onReactivate}>
				Reactivează
			</Button>
		);
	}
	if (order.status === "delivered") {
		text = ["Mașina a fost predată", when].filter(Boolean).join(" · ");
		action = (
			<Button size="sm" variant="outline" onClick={onReview}>
				<Star /> Cere recenzie
			</Button>
		);
	}
	if (!text) return null;
	return (
		<Card className="flex items-center gap-3 px-4 py-3 text-sm md:px-5">
			<StatusDot color={stateColor(order.status)} className="flex-1">
				{text}
			</StatusDot>
			{action}
		</Card>
	);
}

/** What the client accepted; it opens to the lines, which can still change (it then says by how much, and only warns). */
function AcceptedDeviz({ order, total, vatPayer, open, onToggle, send, onPrint, children }) {
	const said = Boolean(order.approval || order.dates?.approved);
	const at = order.approval?.at ?? order.dates?.approved;
	const accepted = acceptedTotal(order, { vatPayer });
	const drift = isOpen(order) ? (accepted?.drift ?? 0) : 0;
	return (
		<Card id={`job-lines-${order.id}`} className="scroll-mt-24">
			<CardContent>
				<div className="flex flex-wrap items-center gap-3">
					<span className={cn(styles.seal, !said && styles.unsaid)}>{said ? <Check className="size-[18px]" aria-hidden /> : <Send className="size-4" aria-hidden />}</span>
					<div className="min-w-0 flex-1">
						<h3 className="text-heading">{said ? "Deviz acceptat" : "Pornită fără deviz acceptat"}</h3>
						{at && <p className="text-xs text-muted-foreground">{fmtDate(at, "d MMM, HH:mm")}</p>}
					</div>
					<Money value={accepted?.gross ?? total} className="text-[17px] font-semibold" />
					<Button variant="outline" onClick={onToggle} aria-expanded={open}>
						{open ? "Ascunde devizul" : "Vezi devizul"}
					</Button>
					<Button variant="outline" size="icon" aria-label="Tipărește devizul" onClick={onPrint}>
						<Printer />
					</Button>
					{send(
						<Button variant="outline" size="icon" aria-label="Trimite devizul">
							<Send />
						</Button>,
					)}
				</div>
				{drift !== 0 && (
					<p role="status" className={styles.drift}>
						S-a schimbat cu <Money value={drift} sign /> după acceptare. {drift > 0 ? "Întreabă clientul din nou." : "Anunță clientul."}
					</p>
				)}
				{open && <div className="mt-4 border-t pt-4">{children}</div>}
			</CardContent>
		</Card>
	);
}

function Person({ role, customer, message }) {
	return (
		<div>
			<p className="text-xs text-muted-foreground">{role}</p>
			<Link href={`/customers/detail/?id=${customer.id}`} className="text-[15px] font-semibold hover:underline">
				{customer.name}
			</Link>
			{customer.phone && <p className="selectable text-sm text-muted-foreground tabular-nums">{customer.phone}</p>}
			<ContactActions phone={customer.phone} message={message} className="mt-3 gap-1.5 [&>*]:px-2" />
		</div>
	);
}
