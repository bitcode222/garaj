"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
	AlarmClock,
	CalendarClock,
	CalendarPlus,
	CarFront,
	Check,
	ChevronDown,
	Clock3,
	ExternalLink,
	Mail,
	MessageCircle,
	MessageSquareText,
	Send,
	Star,
	UserPlus,
	Wrench,
} from "lucide-react";
import { ContactActions } from "@/components/ds/contact";
import { MakeTile } from "@/components/ds/car";
import { PlateTag } from "@/components/ds/make-logo";
import { ToneIcon } from "@/components/ds/tone";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatPhone, smsHref, whatsappHref } from "@/domain/customer";
import { addDaysISO, dayOfInstant } from "@/domain/dates";
import { confirmationMessage, reminderMessage } from "@/domain/reminders";
import { reviewMessage } from "@/domain/review";
import { buildTodayFeed } from "@/domain/today-feed";
import { vehicleName } from "@/domain/vehicle";
import { reminderDetail } from "@/features/reminders/reminders-page";
import { fmtDate, fmtTime, plural } from "@/lib/format";
import { REMINDER_TYPES } from "@/lib/labels";
import { openSheet } from "@/lib/sheets";
import { clearContact, dropLastReviewRequest, logContact, logReviewRequest, markMessageHandled, markMessageRead, setAppointmentStatus } from "@/lib/store/actions";
import { useCollection, useSettings, useStoreValue } from "@/lib/store/hooks";
import { selectReminders } from "@/lib/store/selectors";
import { toast } from "@/lib/toast";
import { tone } from "@/lib/tones";
import { cn } from "@/lib/utils";

// Azi's first section (owner, 16 Dec 2026, from a "Today" inbox he liked): on the left the page's title and the list of
// what waits, one row per person, the most urgent first (domain/today-feed.js); on the right the chosen row as a card
// with each thing's actions. Below lg the card opens under its row. The day's numbers close the section (AziStats).
// What was handled today stays crossed out at the top until the day ends, and can be taken back.

const SHOWN = 7;
const DONE_KEY = "garaj.azi.done";
const NEEDS_CONSENT = new Set(["itp", "rca", "service"]);

const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

function dayLabel(day, today) {
	if (day === today) return "azi";
	if (day === addDaysISO(today, 1)) return "mâine";
	if (day === addDaysISO(today, -1)) return "ieri";
	return fmtDate(day, "EEEE d MMM");
}

/** What was handled today on this device: [{ key, kind, customerId, label, at, undo }], forgotten when the day changes. */
function useDoneToday(today) {
	const [state, setState] = useState(() => {
		try {
			const saved = JSON.parse(localStorage.getItem(DONE_KEY) ?? "null");
			return saved?.day === today ? saved : { day: today, items: [] };
		} catch {
			return { day: today, items: [] };
		}
	});
	const current = state.day === today ? state : { day: today, items: [] };
	const save = (items) => {
		const next = { day: today, items };
		setState(next);
		try {
			localStorage.setItem(DONE_KEY, JSON.stringify(next));
		} catch {
			// Private window: it holds until the page closes.
		}
	};
	return {
		items: current.items,
		add: (entry) => save([...current.items.filter((item) => item.key !== entry.key), { ...entry, at: new Date().toISOString() }]),
		remove: (key) => save(current.items.filter((item) => item.key !== key)),
	};
}

/** Puts a handled thing back the way it was (the strip's and the crossed-out row's "Anulează"). */
function undoEntry(entry, done) {
	try {
		const { type, id } = entry.undo ?? {};
		if (type === "booking") setAppointmentStatus(id, "scheduled");
		if (type === "contact") clearContact(id);
		if (type === "message") markMessageHandled(id, false);
		if (type === "review") dropLastReviewRequest(id);
		done.remove(entry.key);
	} catch (error) {
		toast.error(error.message);
	}
}

const CHANNEL = {
	sms: { label: "SMS", icon: MessageSquareText, tone: "teal" },
	whatsapp: { label: "WhatsApp", icon: MessageCircle, tone: "green" },
	email: { label: "E-mail", icon: Mail, tone: "purple" },
	review: { label: "Recenzie", icon: Star, tone: "yellow" },
};

/** How a part looks in the list: its icon, tone and one line. */
function look(part, ctx) {
	const { appointments, messages, invoices, settings, today, workOrders } = ctx;
	switch (part.kind) {
		case "late": {
			const a = appointments[part.appointmentId];
			const day = dayOfInstant(a.start);
			return { icon: AlarmClock, tone: "red", text: day === today ? `Trebuia să vină la ${fmtTime(a.start)}` : `Nu a venit ${dayLabel(day, today)} la ${fmtTime(a.start)}` };
		}
		case "booking": {
			const a = appointments[part.appointmentId];
			return { icon: CalendarPlus, tone: "blue", text: `Programare nouă ${dayLabel(dayOfInstant(a.start), today)} la ${fmtTime(a.start)}${a.source === "online" ? " · online" : ""}` };
		}
		case "coming": {
			const a = appointments[part.appointmentId];
			return { icon: CalendarClock, tone: "teal", text: `Vine azi la ${fmtTime(a.start)}${a.title ? ` · ${a.title}` : ""}` };
		}
		case "reminder": {
			const r = part.reminder;
			const meta = REMINDER_TYPES[r.type];
			return { icon: meta.icon, tone: part.rank === 4 ? "red" : meta.tone, text: `${meta.label}: ${reminderDetail(r, r.invoiceId ? invoices[r.invoiceId] : null, settings)}` };
		}
		case "message": {
			const m = messages[part.messageId];
			const channel = CHANNEL[m.channel] ?? CHANNEL.sms;
			const text = m.channel === "review" ? `Recenzie ${"★".repeat(m.rating ?? 0)}` : m.subject ? `${channel.label}: ${m.subject}` : `${channel.label}: „${m.text}”`;
			return { icon: channel.icon, tone: channel.tone, text, unread: !m.readAt };
		}
		case "review": {
			const o = workOrders[part.workOrderId];
			return { icon: Star, tone: "orange", text: `Predată ${dayLabel(dayOfInstant(o.dates.delivered), today)} · cere o recenzie` };
		}
		default:
			return { icon: Check, tone: "neutral", text: part.label ?? "Rezolvat" };
	}
}

/** "Andreea Toma · Skoda Octavia", or who wrote when they are not a customer yet. */
function whoOf(row, ctx) {
	const customer = ctx.customers[row.customerId];
	const vehicleId = row.parts.find((p) => p.vehicleId)?.vehicleId;
	const vehicle = vehicleId ? ctx.vehicles[vehicleId] : null;
	const message = row.parts.find((p) => p.messageId);
	const name = customer?.name ?? (message ? ctx.messages[message.messageId]?.from : null) ?? "Client nou";
	return { customer, vehicle, name };
}

function FeedRow({ row, ctx, selected, onSelect, children }) {
	const lead = row.parts.find((p) => !p.done) ?? row.parts[0];
	const { icon, tone: toneName, text: live, unread } = look(lead, ctx);
	const text = (row.done && ctx.doneItems.find((item) => item.key === lead.key)?.label) || live;
	const { name, vehicle } = whoOf(row, ctx);
	const more = row.parts.filter((p) => !p.done).length - 1;
	return (
		<li data-row={row.key}>
			<button
				type="button"
				onClick={() => onSelect(row.key)}
				aria-current={selected || undefined}
				className={cn(
					"group flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11",
					selected && "bg-muted hover:bg-muted",
				)}
			>
				{row.done ? (
					<span className="flex size-7 shrink-0 items-center justify-center rounded-full border text-muted-foreground" aria-hidden>
						<Check className="size-3.5" />
					</span>
				) : (
					<ToneIcon tone={toneName} icon={icon} size="sm" className="mt-px shrink-0" />
				)}
				<span className="min-w-0 flex-1">
					<span className={cn("line-clamp-2 text-[14px] leading-snug", row.done ? "text-muted-foreground line-through" : "text-foreground", unread && "font-semibold")}>
						{text}
						{more > 0 && <span className="ml-1.5 text-xs font-normal text-muted-foreground no-underline">+{more}</span>}
					</span>
					<span className={cn("mt-0.5 block truncate text-xs text-muted-foreground", row.done && "opacity-70")}>
						{[name, vehicle && vehicleName(vehicle)].filter(Boolean).join(" · ")}
					</span>
				</span>
				{unread && <span className="mt-2 size-2 shrink-0 rounded-full bg-primary" aria-label="Necitit" />}
			</button>
			{children}
		</li>
	);
}

/** A message ready to send, as in "Draft, not posted": quiet, its text as it will go. */
function Draft({ label = "Mesaj pregătit", children }) {
	return (
		<div className="mt-3 rounded-lg bg-muted/60 px-3.5 py-3">
			<p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{label}</p>
			<p className="mt-1 text-sm whitespace-pre-line">{children}</p>
		</div>
	);
}

/** `car`: named when this thing is about another of the customer's cars than the card's. */
function PartHead({ icon, toneName, title, meta, car }) {
	return (
		<div className="flex items-center gap-2.5">
			<ToneIcon tone={toneName} icon={icon} size="sm" />
			<div className="min-w-0 flex-1">
				<p className="truncate text-sm font-medium">{title}</p>
				{car && (
					<p className="flex items-center gap-1.5 text-xs text-muted-foreground">
						<span className="truncate">{vehicleName(car)}</span>
						{car.plate && <PlateTag value={car.plate} />}
					</p>
				)}
			</div>
			{meta && <span className="shrink-0 text-xs text-muted-foreground">{meta}</span>}
		</div>
	);
}

function OpenBooking({ id }) {
	return (
		<Button variant="ghost" size="sm" onClick={() => openSheet("appointment-view", { id })}>
			<ExternalLink /> Deschide
		</Button>
	);
}

/** One thing in the card, with its own actions. */
function PartBody({ part, row, ctx, done, headVehicleId }) {
	const { appointments, customers, vehicles, messages, invoices, workOrders, settings, today, staff } = ctx;
	const customer = customers[part.customerId ?? row.customerId];
	const vehicle = part.vehicleId ? vehicles[part.vehicleId] : null;
	const car = vehicle && vehicle.id !== headVehicleId ? vehicle : null;
	const { icon, tone: toneName, text } = look(part, ctx);
	const phone = customer?.phone;
	const finish = (entry) => done.add({ key: part.key, kind: part.kind, customerId: part.customerId ?? row.customerId, ...entry });

	if (part.done) {
		const entry = done.items.find((item) => item.key === part.key);
		return (
			<div className="flex items-center gap-2.5 text-sm text-muted-foreground">
				<Check className="size-4 shrink-0" aria-hidden />
				<span className="min-w-0 flex-1 truncate line-through">{entry?.label ?? text}</span>
				{entry?.undo && (
					<Button variant="ghost" size="sm" onClick={() => undoEntry(entry, done)}>
						Anulează
					</Button>
				)}
			</div>
		);
	}

	if (part.kind === "booking" || part.kind === "coming" || part.kind === "late") {
		const a = appointments[part.appointmentId];
		const when = `${dayLabel(dayOfInstant(a.start), today)} la ${fmtTime(a.start)}`;
		const who = [staff[a.staffId]?.name?.split(" ")[0], a.source === "online" && "făcută online"].filter(Boolean).join(" · ");
		const confirm = () => {
			try {
				setAppointmentStatus(a.id, "confirmed");
				finish({ label: `Programare confirmată · ${when}`, undo: { type: "booking", id: a.id } });
				toast.success("Programare confirmată", { action: { label: "Anulează", onClick: () => undoEntry({ key: part.key, undo: { type: "booking", id: a.id } }, done) } });
			} catch (error) {
				toast.error(error.message);
			}
		};
		return (
			<div>
				<PartHead icon={icon} toneName={toneName} title={text} meta={who} car={car} />
				<p className="mt-2 text-sm text-muted-foreground">{a.title || "Programare"}{a.notes ? ` · ${a.notes}` : ""}</p>
				{part.kind === "booking" && phone && <Draft label="Confirmare pregătită">{confirmationMessage({ appointment: a, customer, vehicle, settings, today })}</Draft>}
				{part.kind === "late" && <p className="mt-2 text-sm">Nimic înregistrat încă. A venit, întârzie sau nu mai vine?</p>}
				<div className="mt-3 flex flex-wrap items-center gap-2">
					{part.kind === "booking" ? (
						<Button size="sm" onClick={confirm}>
							<Check /> Confirmă
						</Button>
					) : (
						<Button size="sm" onClick={() => openSheet("checkin", { appointmentId: a.id })}>
							<CarFront /> A sosit
						</Button>
					)}
					{phone && <ContactActions phone={phone} message={part.kind === "late" ? undefined : confirmationMessage({ appointment: a, customer, vehicle, settings, today })} />}
					<OpenBooking id={a.id} />
				</div>
			</div>
		);
	}

	if (part.kind === "reminder") {
		const r = part.reminder;
		const invoice = r.invoiceId ? invoices[r.invoiceId] : null;
		const message = reminderMessage(r, { customer, vehicle, invoice, settings });
		const blocked = NEEDS_CONSENT.has(r.type) && !customer?.marketingConsent;
		const handled = (channel, days = 7) => {
			logContact(r.key, { channel, days });
			const label = channel === "snooze" ? `${REMINDER_TYPES[r.type].label} amânat ${days === 1 ? "o zi" : `${days} zile`}` : channel === "done" ? `${REMINDER_TYPES[r.type].label}: rezolvat` : `${REMINDER_TYPES[r.type].label}: contactat`;
			finish({ label, undo: { type: "contact", id: r.key } });
		};
		return (
			<div>
				<PartHead icon={icon} toneName={toneName} title={text} car={car} />
				{phone ? <Draft>{message}</Draft> : <p className="mt-2 text-sm text-muted-foreground">Clientul nu are telefon.</p>}
				{blocked && phone && <p className={cn("mt-2 text-xs", tone("yellow").text)}>Fără acord pentru mesaje de reamintire: doar apel.</p>}
				<div className="mt-3 flex flex-wrap items-center gap-2">
					{phone && <ContactActions phone={phone} message={message} onContact={(channel) => handled(channel)} className={cn(blocked && "[&>a:not(:first-child)]:pointer-events-none [&>a:not(:first-child)]:opacity-40")} />}
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button variant="ghost" size="sm">
								<Clock3 /> Amână
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="start">
							<DropdownMenuLabel className="text-xs text-muted-foreground">Amână cu</DropdownMenuLabel>
							{[1, 3, 7, 30].map((days) => (
								<DropdownMenuItem key={days} onSelect={() => handled("snooze", days)}>
									{days === 1 ? "O zi" : `${days} zile`}
								</DropdownMenuItem>
							))}
						</DropdownMenuContent>
					</DropdownMenu>
					<Button variant="ghost" size="sm" onClick={() => handled("done", 30)}>
						<Check /> Rezolvat
					</Button>
				</div>
			</div>
		);
	}

	if (part.kind === "message") {
		return <MessagePart part={part} message={messages[part.messageId]} customer={customer} car={car} icon={icon} toneName={toneName} finish={finish} settings={settings} />;
	}

	if (part.kind === "review") {
		const o = workOrders[part.workOrderId];
		const message = reviewMessage({ customer, vehicle, settings });
		return (
			<div>
				<PartHead icon={icon} toneName={toneName} title={text} meta={o.number ? `Lucrarea #${o.number}` : null} car={car} />
				{phone ? <Draft>{message}</Draft> : <p className="mt-2 text-sm text-muted-foreground">Clientul nu are telefon.</p>}
				<div className="mt-3 flex flex-wrap items-center gap-2">
					{phone && (
						<ContactActions
							phone={phone}
							message={message}
							onContact={(channel) => {
								if (channel === "call") return;
								logReviewRequest(o.id, channel);
								finish({ label: "Recenzie cerută", undo: { type: "review", id: o.id } });
							}}
						/>
					)}
				</div>
			</div>
		);
	}
	return null;
}

/** A customer's message: what they wrote, and a reply that opens on its channel (nothing sends from here yet). */
function MessagePart({ part, message: m, customer, car, icon, toneName, finish, settings }) {
	const [reply, setReply] = useState("");
	const phone = customer?.phone;
	const channel = CHANNEL[m.channel] ?? CHANNEL.sms;
	const handle = (label) => {
		markMessageHandled(m.id);
		finish({ label, undo: { type: "message", id: m.id } });
	};
	const text = reply.trim();
	const to = m.channel === "email" ? (m.from || customer?.email ? `mailto:${m.from || customer.email}?subject=${encodeURIComponent(`Re: ${m.subject || settings.shop.name}`)}&body=${encodeURIComponent(text)}` : null) : m.channel === "whatsapp" && phone ? whatsappHref(phone, text) : phone ? smsHref(phone, text) : null;
	return (
		<div>
			<PartHead icon={icon} toneName={toneName} title={m.channel === "review" ? "Recenzie nouă" : m.subject || `${channel.label} de la ${customer?.name ?? m.from}`} meta={`${channel.label} · ${fmtTime(m.receivedAt)}`} car={car} />
			{m.channel === "review" && (
				<p className={cn("mt-2 text-sm tracking-wider", tone("yellow").text)} aria-label={`${m.rating} stele`}>
					{"★".repeat(m.rating ?? 0)}
					<span className="text-muted-foreground/40">{"★".repeat(5 - (m.rating ?? 0))}</span>
				</p>
			)}
			{m.channel === "email" && m.from && <p className="mt-1 text-xs text-muted-foreground">{m.from}</p>}
			<p className="mt-2 text-sm whitespace-pre-line">{m.text}</p>
			{to && m.channel !== "review" && (
				<label className="mt-3 block">
					<span className="sr-only">Răspuns</span>
					<textarea
						value={reply}
						onChange={(e) => setReply(e.target.value)}
						rows={2}
						placeholder="Scrie un răspuns…"
						className="w-full resize-none rounded-lg border bg-background px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm"
					/>
				</label>
			)}
			<div className="mt-3 flex flex-wrap items-center gap-2">
				{to && m.channel !== "review" && text && (
					<Button size="sm" asChild>
						<a href={to} target={m.channel === "whatsapp" ? "_blank" : undefined} rel="noreferrer" onClick={() => handle(`Răspuns trimis pe ${channel.label}`)}>
							<Send /> Trimite pe {channel.label}
						</a>
					</Button>
				)}
				{to && m.channel !== "review" && !text && (
					<Button size="sm" disabled>
						<Send /> Trimite pe {channel.label}
					</Button>
				)}
				{!customer && (
					<Button variant="outline" size="sm" onClick={() => openSheet("customer")}>
						<UserPlus /> Adaugă client
					</Button>
				)}
				{m.workOrderId && (
					<Button variant="ghost" size="sm" onClick={() => openSheet("work-order-view", { id: m.workOrderId })}>
						<Wrench /> Lucrarea
					</Button>
				)}
				{m.appointmentId && <OpenBooking id={m.appointmentId} />}
				<Button variant="ghost" size="sm" onClick={() => handle(m.channel === "review" ? "Recenzie citită" : "Mesaj rezolvat")}>
					<Check /> {m.channel === "review" ? "Am citit" : "Rezolvat"}
				</Button>
			</div>
		</div>
	);
}

/** The chosen row as a card: who and which car, then each of its things with their actions. */
function FeedCard({ row, ctx, done, className }) {
	const { customer, vehicle, name } = whoOf(row, ctx);
	const lead = row.parts.find((p) => !p.done) ?? row.parts[0];
	const { tone: toneName, text: live } = look(lead, ctx);
	const text = (row.done && ctx.doneItems.find((item) => item.key === lead.key)?.label) || live;
	// Opening a row reads its messages.
	const unread = row.parts.filter((p) => p.messageId && !ctx.messages[p.messageId]?.readAt).map((p) => p.messageId).join(",");
	useEffect(() => {
		if (!unread) return;
		const timer = setTimeout(() => unread.split(",").forEach(markMessageRead), 1200);
		return () => clearTimeout(timer);
	}, [unread]);
	return (
		<article className={cn("overflow-hidden rounded-2xl border bg-card", className)} aria-label={text}>
			{/* Who and which car, on the tint of what matters most; the things themselves follow. */}
			<header className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-5 py-3.5", row.done ? "bg-muted/40" : tone(toneName).soft)}>
				{vehicle ? <MakeTile make={vehicle.make} size={36} /> : <span className="flex size-9 shrink-0 items-center justify-center rounded-[9px] bg-muted text-muted-foreground"><UserPlus className="size-4" aria-hidden /></span>}
				<div className="min-w-0 flex-1">
					<h2 className="truncate text-[15px] font-semibold">
						{customer ? (
							<Link href={`/customers/detail/?id=${customer.id}`} className="hover:underline">
								{customer.name}
							</Link>
						) : (
							name
						)}
					</h2>
					<p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
						{vehicle ? (
							<Link href={`/vehicles/detail/?id=${vehicle.id}`} className="truncate hover:underline">
								{vehicleName(vehicle)}
							</Link>
						) : (
							<span className="truncate">{customer ? "Fără mașină" : "Nu e încă client"}</span>
						)}
						{vehicle?.plate && <PlateTag value={vehicle.plate} />}
					</p>
				</div>
				{customer?.phone && <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{formatPhone(customer.phone)}</span>}
			</header>
			<div className="divide-y">
				{row.parts.map((part) => (
					<div key={part.key} className="px-5 py-4">
						<PartBody part={part} row={row} ctx={ctx} done={done} headVehicleId={vehicle?.id} />
					</div>
				))}
			</div>
		</article>
	);
}

function AllClear() {
	return (
		<div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed px-6 py-8">
			<p className="text-[15px] font-semibold">Totul e la zi</p>
			<p className="text-sm text-muted-foreground">Programările noi, mesajele și clienții de sunat apar aici pe măsură ce vin.</p>
			<div className="flex flex-wrap gap-2">
				<Button size="sm" onClick={() => openSheet("appointment")}>
					<CalendarPlus /> Programare nouă
				</Button>
				<Button size="sm" variant="outline" onClick={() => openSheet("checkin")}>
					<CarFront /> Lucrare nouă
				</Button>
			</div>
		</div>
	);
}

export function TodaySection({ today, now, shopName, stats }) {
	const settings = useSettings();
	const demo = useStoreValue("demo");
	const appointments = useCollection("appointments");
	const customers = useCollection("customers");
	const vehicles = useCollection("vehicles");
	const invoices = useCollection("invoices");
	const payments = useCollection("payments");
	const workOrders = useCollection("workOrders");
	const contacts = useCollection("contacts");
	const reviews = useCollection("reviews");
	const messages = useCollection("messages");
	const staff = useCollection("staff");
	const done = useDoneToday(today);
	const [chosen, setChosen] = useState(null);
	const [all, setAll] = useState(false);
	const listRef = useRef(null);

	const reminders = selectReminders(today, vehicles, customers, invoices, payments, workOrders, appointments, contacts);
	const rows = buildTodayFeed({
		now,
		appointments: Object.values(appointments),
		reminders,
		messages: Object.values(messages),
		workOrders: Object.values(workOrders),
		reviews: Object.values(reviews),
		done: done.items,
	});
	const ctx = { appointments, customers, vehicles, messages, invoices, workOrders, settings, today, staff, doneItems: done.items };
	const open = rows.filter((row) => !row.done);
	// The chosen row, or the first that waits; one that left the list (handled elsewhere) hands over to the next.
	const selected = rows.find((row) => row.key === chosen) ?? open[0] ?? rows[0] ?? null;
	const shown = all ? rows : rows.slice(0, Math.max(SHOWN, rows.findIndex((row) => row.key === selected?.key) + 1));
	const last = done.items.at(-1);

	const move = (event) => {
		if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
		const at = shown.findIndex((row) => row.key === selected?.key);
		const next = shown[Math.min(shown.length - 1, Math.max(0, at + (event.key === "ArrowDown" ? 1 : -1)))];
		if (!next) return;
		event.preventDefault();
		setChosen(next.key);
		listRef.current?.querySelector(`[data-row="${CSS.escape(next.key)}"] button`)?.focus();
	};

	return (
		<section aria-label="Azi" className="space-y-8">
			<div className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
				<div className="min-w-0">
					<h1 className="text-[2rem] leading-tight font-semibold tracking-tight">Azi</h1>
					<p className="text-[15px] text-muted-foreground first-letter:uppercase">
						{fmtDate(today, "EEEE, d MMMM")} · {shopName}
					</p>
					<p className="mt-3 text-[15px]">{open.length ? `${capital(plural(open.length, "lucru te așteaptă", "lucruri te așteaptă"))}.` : "Nimic nu te așteaptă acum."}</p>
					{rows.length > 0 && (
						<ul ref={listRef} onKeyDown={move} className="-mx-3 mt-5 space-y-0.5" aria-label="Ce te așteaptă">
							{shown.map((row) => (
								<FeedRow key={row.key} row={row} ctx={ctx} selected={row.key === selected?.key} onSelect={setChosen}>
									{/* Below lg the card opens under its row. */}
									{row.key === selected?.key && <FeedCard row={row} ctx={ctx} done={done} className="mx-1 mt-2 mb-3 lg:hidden" />}
								</FeedRow>
							))}
						</ul>
					)}
					{rows.length > shown.length && (
						<button type="button" onClick={() => setAll(true)} className="mt-2 inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs text-muted-foreground hover:text-foreground pointer-coarse:min-h-11">
							<ChevronDown className="size-3.5" aria-hidden /> Arată toate {rows.length}
						</button>
					)}
					<p className="mt-5 text-xs text-muted-foreground">
						{demo ? "Mesajele sunt de probă: SMS-ul, WhatsApp-ul și e-mailul se conectează într-un pas următor." : "SMS-ul, WhatsApp-ul și e-mailul nu sunt conectate încă: mesajele clienților vor apărea aici."}
					</p>
				</div>
				<div className="hidden min-w-0 space-y-4 lg:block">
					{last && (
						<div className="flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-sm text-muted-foreground">
							<Check className="size-4 shrink-0" aria-hidden />
							<span className="min-w-0 flex-1 truncate">{last.label}</span>
							{last.undo && (
								<button type="button" onClick={() => undoEntry(last, done)} className="shrink-0 font-medium text-foreground underline-offset-2 hover:underline">
									Anulează
								</button>
							)}
						</div>
					)}
					{selected ? <FeedCard key={selected.key} row={selected} ctx={ctx} done={done} /> : <AllClear />}
				</div>
			</div>
			{!rows.length && (
				<div className="lg:hidden">
					<AllClear />
				</div>
			)}
			{stats}
		</section>
	);
}
