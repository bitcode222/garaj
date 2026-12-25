"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { VisitDates } from "@/features/flow/visit-dates";
import { ChevronRight, FilePlus2, FileSearch, FileText, MessageCircle, MessageSquareText, Printer } from "lucide-react";
import { toast } from "@/lib/toast";
import { EmptyState, Money } from "@/components/ds/data";
import { FilterChips } from "@/components/ds/inputs";
import { Page, PageHeader } from "@/components/ds/page";
import { Sheet } from "@/components/ds/sheet";
import { DetailPageSkeleton } from "@/components/ds/skeletons";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { smsHref, whatsappHref } from "@/domain/customer";
import { todayISO } from "@/domain/dates";
import { buildSnapshot, formatInvoiceNumber } from "@/domain/invoice";
import { computeTotals } from "@/domain/lines";
import { estimateMessage, inspectionSummary, isOpen } from "@/domain/work-order";
import { fmtWorkOrder } from "@/lib/format";
import { printPage, useDraft, useMediaQuery, useQueryId } from "@/lib/hooks";
import { PHONE } from "@/components/ds/nav-bar";
import { JobPage } from "./job-page";
import { PhoneJob } from "./phone-job";
import { invoiceForWorkOrder, setLineDone, updateWorkOrder } from "@/lib/store/actions";
import { useCollection, useEntity, useIsReady, useSettings, useToday } from "@/lib/store/hooks";
import { selectActive } from "@/lib/store/selectors";
import { InvoiceDocument } from "@/features/invoices/invoice-document";
import { TotalsBlock } from "@/features/lines/totals-block";
import { IosLines } from "@/features/lines/ios-lines";
import { cn } from "@/lib/utils";
import { InspectionChecklist } from "./inspection";
import { ReceptionCard } from "./reception-card";
import { ReceptionFlow } from "./reception-flow";
import { receptionSummary } from "@/domain/reception";
import { holdEdits } from "@/lib/pending-edits";
import { JobWarnings } from "@/features/calendar/booking-warnings";
import { useAccount } from "@/components/shell/account-menu";
import { JobHistoryRow } from "./job-history";
import { useWalk } from "@/features/flow/visit-links";
import { workOrderTrail } from "@/lib/trails";

const sheetField = "block w-full resize-none bg-transparent px-4 py-3 outline-none [field-sizing:content] placeholder:text-muted-foreground/70";
const sheetLink = "flex min-h-12 w-full items-center gap-2.5 border-t px-4 text-left text-[16px] font-medium text-brand hover:bg-foreground/[0.04]";

// The Lucrare sheet's content, one tab at a time (owner, 23 Nov 2026).
const JOB_TABS = [
	{ value: "detalii", label: "Detalii" },
	{ value: "documente", label: "Documente" },
	{ value: "receptie", label: "Recepție" },
	{ value: "inspectie", label: "Inspecție" },
];

/** A section of a car's sheet: a big title (and a quiet note at its right), then its grey group. */
function SheetGroup({ title, aside, quiet = false, children }) {
	return (
		<section data-group aria-label={title}>
			{/* `quiet`: its tab already says the title, so only the note stays in view. */}
			<div className={cn("flex items-baseline justify-between gap-3 px-1", quiet && !aside ? "sr-only" : "pb-2")}>
				<h2 className={quiet ? "sr-only" : "text-[20px] leading-tight font-bold tracking-[-0.01em]"}>{title}</h2>
				{aside && <span className="ml-auto text-[13px] text-muted-foreground tabular-nums">{aside}</span>}
			</div>
			{children}
		</section>
	);
}

/** Who or where (mechanic, lift): its label over its value, half a row each. Nobody on it reads as something to do. */
function SheetSelect({ label, value, options, disabled, onChange }) {
	return (
		<div className="min-w-0 px-(--sheet-inset) pt-2 pb-1">
			<span className="block text-[13px] text-muted-foreground">{label}</span>
			<Select value={value ?? "none"} disabled={disabled} onValueChange={(v) => onChange(v === "none" ? null : v)}>
				<SelectTrigger aria-label={label} className={cn("h-11! w-full justify-between border-0 bg-transparent px-0 text-[16px] font-semibold shadow-none dark:bg-transparent dark:hover:bg-transparent", !value && "text-brand")}>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					<SelectItem value="none">Nealocat</SelectItem>
					{options.map((o) => (
						<SelectItem key={o.id} value={o.id}>
							{o.name}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	);
}

export function WorkOrderDetail() {
	const id = useQueryId();
	const ready = useIsReady();
	const order = useEntity("workOrders", id);
	const phone = useMediaQuery(PHONE);
	if (!ready) return <DetailPageSkeleton />;
	// A phone is the iPhone's job page, strictly (docs/DESIGN.md "Telefon ca iPhone").
	if (order && phone) return <PhoneJob key={order.id} order={order} />;
	if (!order) {
		return (
			<Page>
				<PageHeader title="Lucrare" back={{ href: "/work-orders/", label: "Lucrări" }} trail={workOrderTrail(null)} />
				<EmptyState icon={FileSearch} title="Lucrarea nu există" description="A fost ștearsă sau linkul este greșit." />
			</Page>
		);
	}
	return <JobPage key={order.id} order={order} />;
}

/** The whole work order (lines, inspection, activity, estimate…) for the overlay. */
export function WorkOrderEmbedded({ order }) {
	return <JobSheet key={order.id} order={order} />;
}

function JobSheet({ order }) {
	const today = useToday();
	const settings = useSettings();
	const customer = useEntity("customers", order.customerId);
	const appointment = useEntity("appointments", order.appointmentId);
	const vehicle = useEntity("vehicles", order.vehicleId);
	const invoices = useCollection("invoices");
	const staff = selectActive(useCollection("staff"));
	const { member } = useAccount();
	const bays = selectActive(useCollection("bays"));
	const [estimateOpen, setEstimateOpen] = useState(false);
	const [receptionOpen, setReceptionOpen] = useState(false);
	const [tab, setTab] = useState("detalii");
	// The visit bar's "Adaugă" points at the lines, which live on Detalii: show that tab before it scrolls there.
	useEffect(() => {
		const onShowLines = (event) => {
			if (event.detail === order.id)
				flushSync(() => setTab("detalii"));
		};
		window.addEventListener("garaj:show-job-lines", onShowLines);
		return () => window.removeEventListener("garaj:show-job-lines", onShowLines);
	}, [order.id]);
	const [draft, update, flush] = useDraft(order, (next) =>
		updateWorkOrder(order.id, {
			complaint: next.complaint,
			diagnosis: next.diagnosis,
			notes: next.notes,
			lines: next.lines,
			inspection: next.inspection,
			staffId: next.staffId,
			bayId: next.bayId,
		}),
	);

	const locked = !isOpen(order);
	const vatPayer = settings.invoicing.vatPayer;
	const totals = computeTotals(draft.lines, { vatPayer });
	const invoice = order.invoiceId ? invoices[order.invoiceId] : null;
	const summary = inspectionSummary(draft.inspection);
	const message = estimateMessage({ order: draft, customer, vehicle, settings });
	// The visit bar makes the invoice from these lines: what is typed is saved first.
	useEffect(() => holdEdits(flush), [flush]);
	const walk = useWalk(true);

	const snapshot = buildSnapshot({ settings, customer, vehicle, mileage: order.mileage });
	const estimateDoc = { ...draft, series: "", number: order.number, issueDate: todayISO(), dueDate: null, notes: draft.complaint ? `Reclamație: ${draft.complaint}` : "" };

	// In a sheet: sheet "S" (the owner's pick, 19 Nov 2026). The head (Sheet) carries the car, the title and the
	// buttons; below it, on white, grey groups under big titles in the order the desk asks: what the client says, how
	// the car came in, what is to do, the estimate, the invoice, the shop's own notes, then the rest. Tabs keep every
	// panel mounted, so a line being added or a half-typed note survives a switch.
	const reception = receptionSummary(order);
	const todo = draft.lines.filter((l) => !l.refused && !l.done).length;
	const work = draft.lines.filter((l) => !l.refused).length;
	const toggleDone = (line) => {
		try {
			setLineDone(order.id, line.id, !line.done, { clock: "next" });
		} catch (error) {
			toast.error(error.message);
		}
	};
	const makeInvoice = () => {
		try {
			flush();
			walk({ kind: "invoice", id: invoiceForWorkOrder(order.id).id, direction: "forward" });
		} catch (error) {
			toast.error(error.message);
		}
	};
	return (
		<div className="space-y-5 pt-3">
			<div>
				<FilterChips label="Secțiunile lucrării" value={tab} onChange={setTab} options={JOB_TABS} />
			</div>
			<div hidden={tab !== "detalii"} className="space-y-7">
				<SheetGroup title="Când">
					<div className="rounded-[14px] bg-card">
						<div className="px-(--sheet-inset) py-3.5">
							<VisitDates appointment={appointment} order={order} today={today} />
						</div>
						<div className="grid grid-cols-2 divide-x border-t">
							<SheetSelect label="Mecanic" value={draft.staffId} options={staff} disabled={locked} onChange={(staffId) => update({ staffId })} />
							<SheetSelect label="Post" value={draft.bayId} options={bays} disabled={locked} onChange={(bayId) => update({ bayId })} />
						</div>
					</div>
				</SheetGroup>

				<JobWarnings order={order} />

				<SheetGroup title="Ce reclamă clientul">
					<div className="overflow-hidden rounded-[14px] bg-card">
						<textarea value={draft.complaint ?? ""} readOnly={locked} onChange={(e) => update({ complaint: e.target.value })} placeholder="Ce spune clientul, cu vorbele lui" aria-label="Ce reclamă clientul" className={cn(sheetField, "text-[16px]")} rows={1} />
						<div className="ml-4 h-px bg-border" />
						<textarea value={draft.diagnosis ?? ""} readOnly={locked} onChange={(e) => update({ diagnosis: e.target.value })} placeholder="Diagnostic: ce a găsit mecanicul" aria-label="Diagnostic" className={cn(sheetField, "text-[15px] text-muted-foreground")} rows={1} />
					</div>
				</SheetGroup>

				<SheetGroup title="De făcut la mașină" aside={work ? (todo ? `${todo} din ${work} rămase` : "toate gata") : null}>
					<ul id={`job-lines-${order.id}`} className="scroll-mt-24 overflow-hidden rounded-[14px] bg-card [&>li+li]:border-t">
						<IosLines lines={draft.lines} onChange={(lines) => update({ lines })} staff={staff} vatPayer={vatPayer} readOnly={locked || Boolean(invoice && invoice.status !== "draft" && invoice.status !== "cancelled")} defaultStaffId={draft.staffId ?? member?.id ?? null} currency={settings.currency} onToggleDone={toggleDone} hideTotal />
					</ul>
				</SheetGroup>

				<SheetGroup title="Note interne" aside="doar intern">
					<div className="overflow-hidden rounded-[14px] bg-[color-mix(in_srgb,#ffd60a_16%,var(--card))]">
						<textarea value={draft.notes ?? ""} onChange={(e) => update({ notes: e.target.value })} placeholder="ex. clientul așteaptă în service, a cerut piesele vechi" aria-label="Note interne" className={cn(sheetField, "text-[16px]")} rows={2} />
					</div>
				</SheetGroup>

				<JobHistoryRow order={order} currency={settings.currency} />
			</div>
			<div hidden={tab !== "documente"} className="space-y-7">
				<SheetGroup title="Deviz" aside={draft.lines.length ? <Money value={totals.gross} /> : null}>
					<div className="overflow-hidden rounded-[14px] bg-card">
						{draft.lines.length > 0 && (
							<div className="px-4 py-3">
								<TotalsBlock totals={totals} vatPayer={vatPayer} currency={settings.currency} />
							</div>
						)}
						{customer?.phone && (
							<a href={whatsappHref(customer.phone, message)} target="_blank" rel="noreferrer" className={sheetLink}>
								<MessageCircle className="size-[18px]" aria-hidden /> Trimite devizul pe WhatsApp
							</a>
						)}
						{customer?.phone && (
							<a href={smsHref(customer.phone, message)} className={sheetLink}>
								<MessageSquareText className="size-[18px]" aria-hidden /> Trimite prin SMS
							</a>
						)}
						<button type="button" onClick={() => setEstimateOpen(true)} className={sheetLink}>
							<Printer className="size-[18px]" aria-hidden /> Vezi devizul (PDF)
						</button>
					</div>
				</SheetGroup>

				<SheetGroup title="Factură">
					<div className="overflow-hidden rounded-[14px] bg-card">
						{invoice ? (
							<button type="button" onClick={() => walk({ kind: "invoice", id: invoice.id, direction: "forward" })} className="flex min-h-12 w-full items-center gap-3 px-4 text-left hover:bg-foreground/[0.04]">
								<FileText className="size-[18px] text-muted-foreground" aria-hidden />
								<span className="flex-1 text-[16px]">{invoice.number == null ? "Ciornă" : formatInvoiceNumber(invoice.series, invoice.number)}</span>
								<Money value={invoice.totals?.gross ?? totals.gross} className="text-muted-foreground" />
								<ChevronRight className="size-4 text-muted-foreground/60" aria-hidden />
							</button>
						) : (
							<>
								<p className="px-4 pt-3 text-[15px] text-muted-foreground">Nu e făcută încă. Se face când lucrarea e gata, înainte de predare.</p>
								<button type="button" disabled={!draft.lines.length} onClick={makeInvoice} className={cn(sheetLink, "border-t-0 disabled:text-muted-foreground")}>
									<FilePlus2 className="size-[18px]" aria-hidden /> Fă factura din deviz
								</button>
							</>
						)}
					</div>
				</SheetGroup>
			</div>
			<div hidden={tab !== "receptie"} className="space-y-7">
				<SheetGroup quiet title="Recepția" aside={reception.done ? `${reception.filled} din ${reception.of} pași` : null}>
					<ReceptionCard order={order} summary={reception} locked={locked} onOpen={() => setReceptionOpen(true)} />
				</SheetGroup>
			</div>
			<div hidden={tab !== "inspectie"} className="space-y-7">
				<SheetGroup quiet title="Inspecție" aside={summary.urgent + summary.attention > 0 ? [summary.urgent && `${summary.urgent} urgent`, summary.attention && `${summary.attention} atenție`].filter(Boolean).join(" · ") : null}>
					<div className="overflow-hidden rounded-[14px] bg-card px-4 py-3">
						<p className="mb-2 text-[13px] text-muted-foreground">Ce a verificat mecanicul; recomandările ajung în mesajul către client.</p>
						<InspectionChecklist items={draft.inspection} onChange={(inspection) => update({ inspection })} readOnly={locked} />
					</div>
				</SheetGroup>
			</div>

			<ReceptionFlow open={receptionOpen} onOpenChange={setReceptionOpen} order={order} vehicle={vehicle} customer={customer} />
			<Sheet
				open={estimateOpen}
				onOpenChange={setEstimateOpen}
				title={`Deviz #${order.number}`}
				footer={
					<Button onClick={() => printPage(`Deviz ${order.number}`)} className="max-md:h-11">
						<Printer /> Tipărește / PDF
					</Button>
				}
			>
				<InvoiceDocument invoice={estimateDoc} snapshot={snapshot} totals={totals} currency={settings.currency} heading="Deviz estimativ" numberLabel={`Lucrarea ${fmtWorkOrder(order.number)}`} legal={false} />
			</Sheet>
		</div>
	);
}
