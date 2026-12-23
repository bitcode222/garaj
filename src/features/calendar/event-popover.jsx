"use client";

import { useRef } from "react";
import { CalendarClock, CalendarX, Clock, ClipboardList, MessageCircle, MoreHorizontal, Pencil, Phone, StickyNote, UserRound, UserX, Warehouse, Wrench, X } from "lucide-react";
import { MakeTile } from "@/components/ds/car";
import { Money } from "@/components/ds/data";
import { PlateTag } from "@/components/ds/make-logo";
import { StateTag } from "@/components/ds/tone";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { formatPhone, telHref, whatsappHref } from "@/domain/customer";
import { minutesBetween, todayISO } from "@/domain/dates";
import { appointmentFlow, bookingNow } from "@/domain/flow";
import { orderTotals } from "@/domain/work-order";
import { useOpenDetail } from "@/lib/detail-mode";
import { fmtDate, fmtTime, fmtWorkOrder } from "@/lib/format";
import { visitLook } from "@/lib/record-state";
import { openSheet } from "@/lib/sheets";
import { useCollection, useEntity, useSettings } from "@/lib/store/hooks";
import { CustomerNote } from "@/features/reviews/customer-note";
import { FixButton, WarningItems, useBookingWarnings } from "./booking-warnings";
import { cardFacts } from "./card-facts";
import { staffColor } from "./event-card";

/** "45 min", "2 h", "1 h 30 min". */
const length = (m) => (m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60)} h ${m % 60} min`);

/** One line of the details: its icon, what it says, and what can be done with it at the right. */
function Line({ icon: Icon, label, children, side }) {
	return (
		<li className="flex items-start gap-2.5">
			<Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
			<div className="min-w-0 flex-1">
				<span className="sr-only">{label}: </span>
				{children}
			</div>
			{side}
		</li>
	);
}

// What can be done with a booking besides its next step (src/domain/flow.js appointmentFlow); each opens its panel.
const MORE = {
	reschedule: { label: "Mută în altă zi sau oră", icon: CalendarClock },
	delay: { label: "Întârzie", icon: Clock },
	no_show: { label: "Neprezentat", icon: UserX, destructive: true },
	cancel: { label: "Anulează programarea", icon: CalendarX, destructive: true },
};

function Details({ appointment: a, onClose }) {
	const settings = useSettings();
	const openDetail = useOpenDetail();
	const vehicles = useCollection("vehicles");
	const customers = useCollection("customers");
	const staff = useCollection("staff");
	const services = useCollection("services");
	const bay = useEntity("bays", a.bayId);
	const panel = (name) => {
		onClose();
		openSheet("appointment-view", { id: a.id, panel: name });
	};
	const { warnings, items, fixOf, order } = useBookingWarnings(a, { onPanel: panel });
	const { vehicle, customer, mechanic, make, name, plate, subject } = cardFacts(a, { vehicles, customers, staff, services });
	const now = new Date().toISOString();
	const card = bookingNow(a, { now, order, warnings, phone: Boolean(customer?.phone) });
	const moves = appointmentFlow(a, { now, order }).moves.filter((m) => MORE[m.id]);
	// Not confirmed is said by the state and offered by the button; what is only good to know stays on the booking's page.
	const problems = items.filter((item) => item.kind !== "unconfirmed" && item.severity !== "info");
	// A car that is late or missed has its next step ("A sosit") in its warning.
	const next = card.primary && !(card.warning && problems.some((item) => item.kind === card.warning.kind)) ? fixOf(card.primary) : null;
	const total = order?.lines?.length ? orderTotals(order, settings).gross : null;
	// The customer said they come later: worth knowing while it is still ahead (after it, the warning says "late").
	const announced = !order && a.expectedAt > a.start && a.expectedAt > now ? a.expectedAt : null;
	const open = () => {
		onClose();
		openDetail("appointment", a.id);
	};
	return (
		<>
			<div className="flex items-center gap-1">
				<StateTag state={visitLook(a, order, { now, today: todayISO() })} size="sm" />
				{a.number != null && <span className="ml-1.5 text-xs text-muted-foreground tabular-nums">#{a.number}</span>}
				<span className="-mr-1.5 ml-auto flex">
					{moves.length > 0 && (
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button variant="ghost" size="icon-sm" aria-label="Mai multe" title="Mai multe">
									<MoreHorizontal />
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end" className="w-60">
								<DropdownMenuItem onSelect={() => openSheet("appointment", { id: a.id })}>
									<Pencil /> Modifică
								</DropdownMenuItem>
								{moves.map((m) => {
									const { label, icon: Icon, destructive } = MORE[m.id];
									return (
										<div key={m.id}>
											{m.id === "no_show" && <DropdownMenuSeparator />}
											<DropdownMenuItem disabled={!m.allowed} title={m.reason ?? undefined} variant={destructive ? "destructive" : "default"} onSelect={() => panel(m.id)}>
												<Icon /> {label}
											</DropdownMenuItem>
										</div>
									);
								})}
							</DropdownMenuContent>
						</DropdownMenu>
					)}
					<Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Închide" title="Închide (Esc)">
						<X />
					</Button>
				</span>
			</div>

			<div className="mt-2 flex items-center gap-3">
				{vehicle && <MakeTile make={make} size={40} />}
				<div className="min-w-0 flex-1">
					<p className="truncate text-[15px] leading-5 font-semibold">{name}</p>
					<p className="mt-0.5 flex items-center gap-2">
						{plate && <PlateTag value={plate} />}
						{vehicle?.year && <span className="text-xs text-muted-foreground tabular-nums">{vehicle.year}</span>}
					</p>
				</div>
			</div>

			<p className="mt-2.5 text-[13px] first-letter:uppercase tabular-nums">
				{fmtDate(a.start, "EEEE, d MMMM")} · <b className="font-semibold">{`${fmtTime(a.start)}–${fmtTime(a.end)}`}</b> <span className="text-muted-foreground">({length(minutesBetween(a.start, a.end))})</span>
				{announced && <span className="block text-xs text-muted-foreground">Anunțat: ajunge la {fmtTime(announced)}</span>}
			</p>

			<WarningItems items={problems.slice(0, 2)} more={Math.max(0, problems.length - 2)} size="peek" onDone={onClose} className="mt-3" />

			<ul className="mt-3 space-y-2 border-t pt-3 text-[13px]">
				{customer && (
					<Line
						icon={UserRound}
						label="Client"
						side={
							customer.phone && (
								<span className="-my-0.5 flex shrink-0 gap-1">
									<Button variant="outline" size="icon-sm" asChild>
										<a href={telHref(customer.phone)} aria-label={`Sună: ${customer.name}`} title="Sună">
											<Phone className="size-3.5" />
										</a>
									</Button>
									<Button variant="outline" size="icon-sm" asChild>
										<a href={whatsappHref(customer.phone, "")} target="_blank" rel="noreferrer" aria-label={`WhatsApp: ${customer.name}`} title="WhatsApp">
											<MessageCircle className="size-3.5" />
										</a>
									</Button>
								</span>
							)
						}
					>
						<span className="block truncate font-medium">{customer.name}</span>
						{customer.phone && <span className="block text-xs text-muted-foreground tabular-nums">{formatPhone(customer.phone)}</span>}
						<CustomerNote customerId={customer.id} className="mt-0.5" />
					</Line>
				)}
				{subject && (
					<Line icon={ClipboardList} label="Pentru">
						<span className="line-clamp-3">{subject}</span>
					</Line>
				)}
				<Line icon={Wrench} label="Mecanic">
					{mechanic ? (
						<span className="inline-flex items-center gap-1.5">
							<span aria-hidden className="size-2 rounded-full" style={{ background: staffColor(mechanic.color) }} />
							{mechanic.name}
						</span>
					) : (
						<span className="text-muted-foreground">Nealocat</span>
					)}
				</Line>
				{bay && (
					<Line icon={Warehouse} label="Elevator">
						{bay.name}
					</Line>
				)}
				{a.notes && (
					<Line icon={StickyNote} label="Notițe">
						<span className="line-clamp-3 whitespace-pre-line text-muted-foreground">{a.notes}</span>
					</Line>
				)}
			</ul>

			<div className="mt-3.5 flex flex-wrap items-center gap-2">
				{order ? (
					<Button
						onClick={() => {
							onClose();
							openDetail("work-order", order.id);
						}}
					>
						<Wrench /> Lucrarea {fmtWorkOrder(order.number)}
						{total ? <Money value={total} decimals={0} className="font-normal opacity-75" /> : null}
					</Button>
				) : (
					next && <FixButton fix={next} variant="default" size="default" onDone={onClose} />
				)}
				<Button variant="outline" onClick={open}>
					{order ? "Programarea" : "Deschide"}
				</Button>
			</div>
		</>
	);
}

/**
 * A booking's details beside its card: what a click on the calendar opens. `anchor` is the card. A press anywhere else
 * closes it (`onDismiss`); another card's press leaves that to the card, which shows its own.
 */
export function EventPopover({ appointment, anchor, onClose, onDismiss }) {
	const left = useRef(false); // closed by something else being pressed: the focus stays there
	return (
		<Popover open onOpenChange={(open) => !open && onClose()}>
			<PopoverAnchor virtualRef={{ current: anchor }} />
			<PopoverContent
				side="right"
				align="start"
				sideOffset={8}
				collisionPadding={12}
				data-event-popover={appointment.id}
				aria-label="Detaliile programării"
				className="max-h-(--radix-popover-content-available-height) w-[21rem] overflow-y-auto rounded-xl p-3.5 shadow-xl"
				onOpenAutoFocus={(event) => {
					event.preventDefault();
					event.currentTarget.focus({ preventScroll: true });
				}}
				onCloseAutoFocus={(event) => {
					event.preventDefault();
					if (!left.current && anchor.isConnected) anchor.focus({ preventScroll: true });
				}}
				onPointerDownOutside={(event) => {
					if (event.target.closest?.("[data-appt]")) return;
					left.current = true;
					onDismiss?.();
				}}
				onInteractOutside={(event) => event.target.closest?.("[data-appt]") && event.preventDefault()}
			>
				<Details appointment={appointment} onClose={onClose} />
			</PopoverContent>
		</Popover>
	);
}
