"use client";

import Link from "next/link";
import useEmblaCarousel from "embla-carousel-react";
import { WheelGesturesPlugin } from "embla-carousel-wheel-gestures";
import { useEffect, useRef, useState } from "react";
import {
	AlarmClock,
	Banknote,
	ArrowRight,
	ArrowUpRight,
	CalendarClock,
	CalendarPlus,
	CarFront,
	Check,
	ChevronLeft,
	ChevronRight,
	CircleCheck,
	Clock3,
	Mail,
	MessageCircle,
	MessageSquareText,
	MoreHorizontal,
	Undo2,
	Phone,
	Send,
	Star,
	UserPlus,
	Wrench,
} from "lucide-react";
import { CoverButton, CoverIconButton, MakeTile } from "@/components/ds/car";
import { Initials } from "@/components/ds/data";
import { PlateTag } from "@/components/ds/make-logo";
import { StatusDot } from "@/components/ds/blocks";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatPhone, smsHref, telHref, whatsappHref } from "@/domain/customer";
import { addDaysISO, dayOfInstant } from "@/domain/dates";
import { confirmationMessage, reminderMessage } from "@/domain/reminders";
import { reviewMessage } from "@/domain/review";
import { bookingDays, buildTodayCategories } from "@/domain/today-feed";
import { useCan } from "@/components/ds/admin-gate";
import { formatPlate, vehicleName } from "@/domain/vehicle";
import { reminderDetail } from "@/features/reminders/reminders-page";
import { formatInvoiceNumber } from "@/domain/invoice";
import { TONE_COLOR } from "@/lib/colors";
import { fmtDate, fmtTime, formatMoney } from "@/lib/format";
import { IN_SHOP_LABEL, REMINDER_TYPES } from "@/lib/labels";
import { openSheet } from "@/lib/sheets";
import { clearContact, dropLastReviewRequest, logContact, logReviewRequest, markMessageHandled, markMessageRead, setAppointmentStatus } from "@/lib/store/actions";
import { useCollection, useSettings, useStoreValue } from "@/lib/store/hooks";
import { selectReminders } from "@/lib/store/selectors";
import { toast } from "@/lib/toast";
import { tone } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { useBeat, useCardMotion, useSmoothHeight, useTabMarker } from "./today-motion";
import styles from "./today-section.module.css";
import { useMediaQuery } from "@/lib/hooks";

// Azi keeps the categories on the left. The carousel shows a day of bookings or the full
// selected category, followed by items handled today with their undo action.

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

/** Puts a handled thing back the way it was (the completed card's and the crossed-out row's "Anulează"). */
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

const CATEGORY = {
	bookings: { label: "Programări", icon: CalendarClock, empty: "Nicio programare de confirmat sau de așteptat." },
	messages: { label: "Mesaje", icon: MessageSquareText, empty: "Niciun mesaj nou de la clienți." },
	contact: { label: "De contactat", icon: Phone, empty: "Nimeni de sunat azi: ITP-urile, RCA-urile și reviziile sunt la zi." },
	money: { label: "Bani", icon: Banknote, empty: "Nicio factură neîncasată." },
	reviews: { label: "Recenzii", icon: Star, empty: "Nicio recenzie nouă și nicio mașină predată fără cerere." },
};

/** The most urgent thing of a category in a few words, for its line on the left: "13:30 · Media Vision SRL". */
function brief(part, row, ctx) {
	const { name } = whoOf(row, ctx);
	switch (part.kind) {
		case "late":
		case "booking":
		case "coming": {
			const start = ctx.appointments[part.appointmentId].start;
			const day = dayOfInstant(start);
			return `${day === ctx.today ? "" : `${dayLabel(day, ctx.today)} `}${fmtTime(start)} · ${name}`;
		}
		case "reminder": {
			const invoice = ctx.invoices[part.reminder.invoiceId];
			return invoice ? `${formatInvoiceNumber(invoice.series, invoice.number)} · ${formatMoney(part.reminder.amount, ctx.settings.currency)}` : `${REMINDER_TYPES[part.reminder.type].label} · ${name}`;
		}
		case "message": {
			const m = ctx.messages[part.messageId];
			return `${m.channel === "review" ? `${m.rating ?? 0} din 5` : (CHANNEL[m.channel] ?? CHANNEL.sms).label} · ${name}`;
		}
		default:
			return `De cerut · ${name}`;
	}
}

/** A category on the left: its icon, name, the most urgent thing in it and how many wait. */
function CategoryTab({ category, ctx, selected, onSelect }) {
	const meta = CATEGORY[category.id];
	const lead = category.rows.find((row) => !row.done);
	const badge = useBeat(category.open);
	const line = lead ? brief(lead.parts[0], lead, ctx) : category.rows.length ? "Rezolvat azi" : "Totul e la zi";
	return (
		<button
			type="button"
			role="tab"
			id={`azi-tab-${category.id}`}
			aria-selected={selected}
			aria-controls="azi-panel"
			tabIndex={selected ? 0 : -1}
			onClick={() => onSelect(category.id)}
			className={styles.tab}
		>
			<span className={styles.icon} aria-hidden>
				<meta.icon size={18} strokeWidth={1.8} />
			</span>
			<span className="min-w-0 flex-1">
				<strong className="block">{meta.label}</strong>
				<small className="block truncate">{line}</small>
			</span>
			{category.open > 0 && <span ref={badge} className={styles.badge}>{category.open}</span>}
		</button>
	);
}

// ── the card's pieces (the reference's: label/value rows, a change shown as "before → after", a quoted text, small buttons)

function Fields({ rows }) {
	const shown = rows.filter(([, value]) => value != null && value !== "" && value !== false);
	if (!shown.length) return null;
	return (
		<dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px]">
			{shown.map(([label, value]) => (
				<div key={label} className="contents">
					<dt className="text-muted-foreground">{label}</dt>
					<dd className="min-w-0">{value}</dd>
				</div>
			))}
		</dl>
	);
}

/** "De confirmat → Confirmată": what the main button will change. */
function Change({ from, to }) {
	return (
		<span className="inline-flex flex-wrap items-center gap-1.5">
			<span className="text-muted-foreground line-through">{from}</span>
			<ArrowRight className="size-3.5 text-muted-foreground" aria-hidden />
			<span className="font-medium">{to}</span>
		</span>
	);
}

function Note({ label, children, by }) {
	return (
		<div className="text-[13px]">
			<p className="text-[11px] text-muted-foreground">
				{label}
				{by && <span> · {by}</span>}
			</p>
			<p className="mt-1 whitespace-pre-line">{children}</p>
		</div>
	);
}

function Actions({ children }) {
	return <div className="flex flex-wrap items-center gap-1.5">{children}</div>;
}

/** A small round button with only an icon (the reference's ✓ and 💬). */
function IconAction({ icon: Icon, label, href, external, onClick, className }) {
	const body = <Icon />;
	return (
		<Button variant="outline" size="icon-sm" aria-label={label} title={label} asChild={Boolean(href)} onClick={onClick} className={className}>
			{href ? (
				<a href={href} target={external ? "_blank" : undefined} rel={external ? "noreferrer" : undefined}>
					{body}
				</a>
			) : (
				body
			)}
		</Button>
	);
}

/** Call, SMS and WhatsApp as small icon buttons; `message` fills the text in. `onContact(channel)` logs it. */
function ReachOut({ phone, message, onContact, callOnly = false }) {
	if (!phone) return null;
	return (
		<>
			<IconAction icon={Phone} label={`Sună ${formatPhone(phone)}`} href={telHref(phone)} onClick={() => onContact?.("call")} />
			{!callOnly && <IconAction icon={MessageSquareText} label="SMS" href={smsHref(phone, message)} onClick={() => onContact?.("sms")} />}
			{!callOnly && <IconAction icon={MessageCircle} label="WhatsApp" href={whatsappHref(phone, message)} external onClick={() => onContact?.("whatsapp")} />}
		</>
	);
}

const staffName = (staff, id) => staff[id]?.name ?? null;
const carLine = (vehicle) => (vehicle ? `${vehicleName(vehicle)}${vehicle.plate ? ` · ${formatPlate(vehicle.plate)}` : ""}` : null);

/** Accepts a booking; the toast and its completed card both take it back. */
function confirmBooking(part, row, ctx, done) {
	const a = ctx.appointments[part.appointmentId];
	const undo = { type: "booking", id: a.id };
	try {
		setAppointmentStatus(a.id, "confirmed");
		done.add({ key: part.key, kind: part.kind, category: part.category, customerId: part.customerId ?? row.customerId, name: whoOf(row, ctx).name, label: `Programare confirmată · ${dayLabel(dayOfInstant(a.start), ctx.today)}, ${fmtTime(a.start)}`, undo });
		toast.success("Programare confirmată", { action: { label: "Anulează", onClick: () => undoEntry({ key: part.key, undo }, done) } });
	} catch (error) {
		toast.error(error.message);
	}
}

/** One thing of the card, with its own actions. `car`: named when it is another of the customer's cars. */
function PartBody({ part, row, ctx, done, headVehicleId }) {
	const { appointments, customers, vehicles, messages, invoices, workOrders, settings, today, staff } = ctx;
	const customer = customers[part.customerId ?? row.customerId];
	const vehicle = part.vehicleId ? vehicles[part.vehicleId] : null;
	const car = vehicle && vehicle.id !== headVehicleId ? carLine(vehicle) : null;
	const { text } = look(part, ctx);
	const phone = customer?.phone;
	const finish = (entry) => done.add({ key: part.key, kind: part.kind, category: part.category, customerId: part.customerId ?? row.customerId, name: whoOf(row, ctx).name, ...entry });
	// The card's bar names its first thing; the others get their own line.
	const sub = part !== row.parts[0] ? <p className="text-[13px] font-medium">{text}</p> : null;

	if (part.done) {
		const entry = done.items.find((item) => item.key === part.key);
		return (
			<div className="flex items-center gap-2.5 text-[13px] text-muted-foreground">
				<CircleCheck className="size-4 shrink-0" aria-hidden />
				<span className="min-w-0 flex-1 truncate line-through">{entry?.label ?? text}</span>
				{entry?.undo && (
					<button type="button" onClick={() => undoEntry(entry, done)} className="shrink-0 font-medium text-foreground underline-offset-2 hover:underline">
						Anulează
					</button>
				)}
			</div>
		);
	}

	if (part.kind === "booking" || part.kind === "coming" || part.kind === "late") {
		const a = appointments[part.appointmentId];
		const when = `${capital(dayLabel(dayOfInstant(a.start), today))}, ${fmtTime(a.start)}`;
		const message = confirmationMessage({ appointment: a, customer, vehicle, settings, today });
		return (
			<>
				{sub}
				<Fields
					rows={[
						["Când", when],
						["Lucrare", a.title || "Programare"],
						["Mașina", car],
						["Mecanic", staffName(staff, a.staffId)],
						["Venită", a.source === "online" ? "Online, din pagina publică" : null],
						["Stare", part.kind === "booking" ? <Change from="De confirmat" to="Confirmată" /> : part.kind === "coming" ? <Change from="Confirmată" to={IN_SHOP_LABEL} /> : <Change from={`Trebuia la ${fmtTime(a.start)}`} to={IN_SHOP_LABEL} />],
					]}
				/>
				{a.notes && <Note label="Notă">{a.notes}</Note>}
				{part.kind === "booking" && phone && <Note label="Confirmare pregătită" by="netrimisă">{message}</Note>}
				{part.kind === "late" && <Note label="Nimic înregistrat încă">A venit, întârzie sau nu mai vine? Sună-l sau deschide programarea.</Note>}
				<Actions>
					{part.kind === "booking" ? (
						<Button variant="outline" size="sm" onClick={() => confirmBooking(part, row, ctx, done)}>
							Confirmă
						</Button>
					) : (
						<Button variant="outline" size="sm" onClick={() => ctx.leave("checkin", { appointmentId: a.id })}>
							A sosit
						</Button>
					)}
					<ReachOut phone={phone} message={message} callOnly={part.kind === "late"} />
					<IconAction icon={ArrowUpRight} label="Deschide programarea" onClick={() => ctx.leave("appointment-view", { id: a.id })} />
				</Actions>
			</>
		);
	}

	if (part.kind === "reminder") {
		const r = part.reminder;
		const meta = REMINDER_TYPES[r.type];
		const invoice = r.invoiceId ? invoices[r.invoiceId] : null;
		const message = reminderMessage(r, { customer, vehicle, invoice, settings });
		const blocked = NEEDS_CONSENT.has(r.type) && !customer?.marketingConsent;
		const handled = (channel, days = 7) => {
			logContact(r.key, { channel, days });
			const label = channel === "snooze" ? `${meta.label} amânat ${days === 1 ? "o zi" : `${days} zile`}` : channel === "done" ? `${meta.label}: rezolvat` : `${meta.label}: contactat`;
			finish({ label, undo: { type: "contact", id: r.key } });
		};
		return (
			<>
				{sub}
				<Fields
					rows={[
						[meta.label, capital(reminderDetail(r, invoice, settings))],
						["Mașina", car],
						["Telefon", phone ? formatPhone(phone) : "Fără telefon"],
						["Acord mesaje", blocked ? <span className={tone("yellow").text}>Nu: doar apel</span> : null],
					]}
				/>
				{phone && !blocked && <Note label="Mesaj pregătit" by="netrimis">{message}</Note>}
				<Actions>
					{phone && !blocked && (
						<Button variant="outline" size="sm" asChild>
							<a href={smsHref(phone, message)} onClick={() => handled("sms")}>
								Trimite SMS
							</a>
						</Button>
					)}
					<ReachOut phone={phone} message={message} callOnly={blocked} onContact={(channel) => handled(channel)} />
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button variant="outline" size="icon-sm" aria-label="Amână" title="Amână">
								<Clock3 />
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
					<IconAction icon={Check} label="Rezolvat" onClick={() => handled("done", 30)} />
				</Actions>
			</>
		);
	}

	if (part.kind === "message") {
		return <MessagePart message={messages[part.messageId]} customer={customer} car={car} sub={sub} finish={finish} settings={settings} leave={ctx.leave} />;
	}

	if (part.kind === "review") {
		const o = workOrders[part.workOrderId];
		const message = reviewMessage({ customer, vehicle, settings });
		const asked = (channel) => {
			if (channel === "call") return;
			logReviewRequest(o.id, channel);
			finish({ label: "Recenzie cerută", undo: { type: "review", id: o.id } });
		};
		return (
			<>
				{sub}
				<Fields
					rows={[
						["Lucrarea", o.number ? `#${o.number}${o.title ? ` · ${o.title}` : ""}` : o.title],
						["Predată", capital(`${dayLabel(dayOfInstant(o.dates.delivered), today)}, ${fmtTime(o.dates.delivered)}`)],
						["Mașina", car],
						["Recenzie", <Change key="r" from="Necerută" to="Cerută" />],
					]}
				/>
				{phone && <Note label="Mesaj pregătit" by="netrimis">{message}</Note>}
				<Actions>
					{phone && (
						<Button variant="outline" size="sm" asChild>
							<a href={whatsappHref(phone, message)} target="_blank" rel="noreferrer" onClick={() => asked("whatsapp")}>
								Cere pe WhatsApp
							</a>
						</Button>
					)}
					<ReachOut phone={phone} message={message} onContact={asked} />
					<IconAction icon={ArrowUpRight} label="Deschide lucrarea" onClick={() => ctx.leave("work-order-view", { id: o.id })} />
				</Actions>
			</>
		);
	}
	return null;
}

/** A customer's message: what they wrote, quoted under who wrote it, and a reply that opens on its channel. */
function MessagePart({ message: m, customer, car, sub, finish, settings, leave }) {
	const [reply, setReply] = useState("");
	const phone = customer?.phone;
	const channel = CHANNEL[m.channel] ?? CHANNEL.sms;
	const handle = (label) => {
		markMessageHandled(m.id);
		finish({ label, undo: { type: "message", id: m.id } });
	};
	const text = reply.trim();
	const email = m.from || customer?.email;
	const to =
		m.channel === "review" ? null : m.channel === "email" ? (email ? `mailto:${email}?subject=${encodeURIComponent(`Re: ${m.subject || settings.shop.name}`)}&body=${encodeURIComponent(text)}` : null) : m.channel === "whatsapp" && phone ? whatsappHref(phone, text) : phone ? smsHref(phone, text) : null;
	const author = customer?.name ?? m.from;
	return (
		<>
			{sub}
			<Fields
				rows={[
					["Canal", `${channel.label} · ${fmtTime(m.receivedAt)}`],
					["De la", m.channel === "email" ? email : customer ? formatPhone(customer.phone ?? "") || customer.name : m.from],
					["Subiect", m.subject],
					["Mașina", car],
				]}
			/>
			<div className="flex gap-3">
				<Initials name={author} size="sm" className="mt-0.5 shrink-0" />
				<div className="min-w-0 flex-1 text-[13px]">
					<p>
						<span className="font-medium">{author}</span>
						<span className="text-muted-foreground"> · {m.channel === "review" ? "a lăsat o recenzie" : "a scris"}</span>
					</p>
					{m.channel === "review" && (
						<p className={cn("mt-0.5 tracking-wider", tone("yellow").text)} aria-label={`${m.rating} stele din 5`}>
							{"★".repeat(m.rating ?? 0)}
							<span className="text-muted-foreground/40">{"★".repeat(5 - (m.rating ?? 0))}</span>
						</p>
					)}
					<p className="mt-1 whitespace-pre-line">{m.text}</p>
				</div>
			</div>
			{to && (
				<label className="block">
					<span className="sr-only">Răspuns</span>
					<textarea
						value={reply}
						onChange={(e) => setReply(e.target.value)}
						rows={2}
						placeholder={`Răspunde pe ${channel.label}…`}
						className="w-full resize-none rounded-lg border bg-background px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-[13px]"
					/>
				</label>
			)}
			<Actions>
				{to &&
					(text ? (
						<Button variant="outline" size="sm" asChild>
							<a href={to} target={m.channel === "whatsapp" ? "_blank" : undefined} rel="noreferrer" onClick={() => handle(`Răspuns trimis pe ${channel.label}`)}>
								<Send /> Trimite
							</a>
						</Button>
					) : (
						<Button variant="outline" size="sm" disabled>
							<Send /> Trimite
						</Button>
					))}
				{!customer && (
					<Button variant="outline" size="sm" onClick={() => leave("customer")}>
						<UserPlus /> Adaugă client
					</Button>
				)}
				{phone && <IconAction icon={Phone} label={`Sună ${formatPhone(phone)}`} href={telHref(phone)} />}
				{m.workOrderId && <IconAction icon={Wrench} label="Deschide lucrarea" onClick={() => leave("work-order-view", { id: m.workOrderId })} />}
				{m.appointmentId && <IconAction icon={ArrowUpRight} label="Deschide programarea" onClick={() => leave("appointment-view", { id: m.appointmentId })} />}
				<IconAction icon={Check} label={m.channel === "review" ? "Am citit" : "Rezolvat"} onClick={() => handle(m.channel === "review" ? "Recenzie citită" : "Mesaj rezolvat")} />
			</Actions>
		</>
	);
}

/**
 * A row as a card, as in the reference: a tinted bar with what it is, a line with who and which car, then each of its
 * things with their actions. It fills the ticket's window; a message counts as read once it has been open for a moment.
 */
function FeedCard({ row, ctx, done }) {
	const { customer, vehicle, name } = whoOf(row, ctx);
	const lead = row.parts.find((p) => !p.done) ?? row.parts[0];
	const { icon: Icon, tone: toneName, text } = look(lead, ctx);
	const unread = row.parts.filter((p) => p.messageId && !p.done && !ctx.messages[p.messageId]?.readAt).map((p) => p.messageId).join(",");
	useEffect(() => {
		if (!unread) return;
		const timer = setTimeout(() => unread.split(",").forEach(markMessageRead), 1200);
		return () => clearTimeout(timer);
	}, [unread]);
	const open = customer ? `/customers/detail/?id=${customer.id}` : null;
	return (
		<article>
			<header className={cn("flex items-center gap-2.5 py-3 pr-12 pl-4", tone(toneName).soft)}>
				<Icon className={cn("size-4 shrink-0", tone(toneName).text)} aria-hidden />
				<DialogTitle className="min-w-0 flex-1 text-[14px] leading-snug tracking-normal">{text}</DialogTitle>
				{open && (
					<Link href={open} aria-label={`Deschide ${name}`} title="Deschide clientul" className="rounded-md p-1 text-muted-foreground hover:text-foreground">
						<ArrowUpRight className="size-4" aria-hidden />
					</Link>
				)}
			</header>
			<div className="flex min-w-0 items-center gap-2 border-b px-4 py-2.5 text-[13px]">
				{vehicle && <MakeTile make={vehicle.make} size={20} />}
				<span className="truncate">
					<span className="font-medium">{name}</span>
					{vehicle && <span className="text-muted-foreground"> · {vehicleName(vehicle)}</span>}
					{!customer && <span className="text-muted-foreground"> · nu e încă client</span>}
				</span>
				{vehicle?.plate && <PlateTag value={vehicle.plate} />}
				{customer?.phone && <span className="ml-auto shrink-0 text-muted-foreground tabular-nums">{formatPhone(customer.phone)}</span>}
			</div>
			<div className="divide-y">
				{row.parts.map((part) => (
					<div key={part.key} className="space-y-3.5 px-4 py-4">
						<PartBody part={part} row={row} ctx={ctx} done={done} headVehicleId={vehicle?.id} />
					</div>
				))}
			</div>
		</article>
	);
}

function DoneCard({ id, row, ctx, done }) {
	const entry = [...done.items].reverse().find((item) => row.parts.some((p) => p.key === item.key));
	const { name, vehicle } = whoOf(row, ctx);
	return (
		<article data-key={id} className={styles.ticket} style={{ "--ticket-color": TONE_COLOR.green }}>
			<div className={styles.strip}>
				<CircleCheck className="size-5" aria-hidden />
				<strong>Rezolvat azi</strong>
			</div>
			<div className={styles.body}>
				<Identity name={entry?.name || name} vehicle={vehicle} />
				<p className={styles.preview}>{entry?.label}</p>
				{entry?.undo && (
					<div className={styles.actions}>
						<CoverButton icon={Undo2} onClick={() => undoEntry(entry, done)}>Anulează</CoverButton>
					</div>
				)}
			</div>
		</article>
	);
}

function Identity({ name, vehicle }) {
	return (
		<div className={styles.identity}>
			{vehicle ? <MakeTile make={vehicle.make} size={42} solid /> : <Initials name={name} className="size-[42px]" />}
			<div className="min-w-0">
				<strong className="block truncate">{name}</strong>
				{vehicle && <span className="block truncate">{carLine(vehicle)}</span>}
			</div>
		</div>
	);
}

const BOOKING_STATE = { late: "Întârziată", booking: "De confirmat", coming: "Confirmată" };

/** A ticket summarises its first pending item. The full card retains the rest of the customer's actions. */
function ticketOf(part, row, ctx, done, open) {
	const { appointments, messages, invoices, workOrders, settings, today, staff, bays } = ctx;
	const customer = ctx.customers[row.customerId];
	const phone = formatPhone(customer?.phone) || "Fără telefon";
	if (part.appointmentId) {
		const a = appointments[part.appointmentId];
		const day = dayOfInstant(a.start);
		return {
			tone: part.kind === "late" ? "red" : part.kind === "booking" ? "blue" : "teal",
			time: fmtTime(a.start),
			end: a.end && fmtTime(a.end),
			title: a.title || "Programare",
			state: part.kind === "late" && day !== today ? `Nu a venit ${dayLabel(day, today)}` : BOOKING_STATE[part.kind],
			fields: [
				["Telefon", phone],
				["Mecanic", staffName(staff, a.staffId) ?? "Nealocat"],
				["Post", bays[a.bayId]?.name ?? "Nealocat"],
			],
			action: part.kind === "booking" ? { label: "Confirmă", icon: Check, run: () => confirmBooking(part, row, ctx, done) } : { label: "A sosit", icon: CarFront, run: () => ctx.leave("checkin", { appointmentId: a.id }) },
		};
	}
	if (part.kind === "reminder") {
		const r = part.reminder;
		const meta = REMINDER_TYPES[r.type];
		const invoice = invoices[r.invoiceId];
		if (invoice) {
			return {
				tone: "red",
				label: "De încasat",
				title: formatMoney(r.amount, settings.currency),
				fields: [
					["Factura", formatInvoiceNumber(invoice.series, invoice.number)],
					["Scadență", fmtDate(r.due)],
					["Telefon", phone],
				],
				action: { label: "Vezi factura", icon: ArrowUpRight, run: () => ctx.leave("invoice-view", { id: invoice.id }) },
			};
		}
		return {
			tone: part.rank === 4 ? "red" : meta.tone,
			label: meta.label,
			title: capital(reminderDetail(r, null, settings)),
			fields: [
				["Telefon", phone],
				["Acord mesaje", NEEDS_CONSENT.has(r.type) ? (customer?.marketingConsent ? "Da" : "Nu · doar apel") : "Mesaj de serviciu"],
			],
			action: { label: "Contact", icon: Phone, run: open },
		};
	}
	if (part.kind === "message") {
		const m = messages[part.messageId];
		const channel = CHANNEL[m.channel] ?? CHANNEL.sms;
		const day = dayOfInstant(m.receivedAt);
		return {
			tone: channel.tone,
			label: m.channel === "review" ? `${m.rating ?? 0} din 5` : channel.label,
			title: m.channel === "review" ? "Recenzie primită" : null,
			unread: !m.readAt,
			note: day === today ? fmtTime(m.receivedAt) : `${capital(dayLabel(day, today))}, ${fmtTime(m.receivedAt)}`,
			preview: m.text,
			subject: m.subject,
			action: { label: "Citește", icon: channel.icon, run: open },
		};
	}
	const o = workOrders[part.workOrderId];
	return {
		tone: "orange",
		label: "De cerut",
		title: o.title || "Cere o recenzie",
		fields: [
			["Lucrare", `#${o.number}`],
			["Predată", `${capital(dayLabel(dayOfInstant(o.dates.delivered), today))}, ${fmtTime(o.dates.delivered)}`],
			["Telefon", phone],
		],
		action: { label: "Detalii", icon: ArrowRight, run: open },
	};
}

function Ticket({ item, ctx, done, onOpen }) {
	const open = () => onOpen(item.key);
	const waiting = item.row.parts.filter((p) => !p.done);
	const t = ticketOf(waiting[0], item.row, ctx, done, open);
	const { name, vehicle } = whoOf(item.row, ctx);
	return (
		<article data-key={item.key} className={styles.ticket} style={{ "--ticket-color": TONE_COLOR[t.tone] }}>
			<button type="button" onClick={open} aria-label={`Deschide: ${[t.time || t.label, t.title || t.subject, name].filter(Boolean).join(", ")}`} className={styles.open} />
			<div className={styles.strip}>
				{t.time ? (
					<span className={styles.hours}>
						<time>{t.time}</time>
						{t.end && <span>– <time>{t.end}</time></span>}
					</span>
				) : <strong>{t.label}</strong>}
				{t.unread && <span className={cn("size-2 shrink-0 rounded-full", tone(t.tone).solid)} role="img" aria-label="Necitit" />}
				{waiting.length > 1 && <span className="shrink-0 rounded-full bg-foreground/[0.07] px-1.5 text-xs">+{waiting.length - 1}</span>}
				{t.state ? (
					<StatusDot color={TONE_COLOR[t.tone]} className={styles.dot}>{t.state}</StatusDot>
				) : (
					<span className={styles.note}>{t.note}</span>
				)}
			</div>
			<div className={styles.body}>
				{t.title && <strong className={styles.subject}>{t.title}</strong>}
				<Identity name={name} vehicle={vehicle} />
				{t.fields && (
					<dl className={styles.fields}>
						{t.fields.map(([label, value]) => (
							<div key={label}>
								<dt>{label}</dt>
								<dd>{value}</dd>
							</div>
						))}
					</dl>
				)}
				{(t.preview || t.subject) && (
					<p className={styles.preview}>
						{t.subject && <strong>{t.subject}</strong>}
						{t.preview}
					</p>
				)}
				<div className={styles.actions}>
					<CoverButton icon={t.action.icon} onClick={t.action.run}>{t.action.label}</CoverButton>
					{t.action.run !== open && <CoverIconButton icon={MoreHorizontal} label={`Mai multe pentru ${name}`} light="outline" onClick={open} />}
				</div>
			</div>
		</article>
	);
}

/** One snap per ticket, with a shorter final step when the next card peeks in on phones. */
function TicketCarousel({ view, ctx, done, onOpen, label, direction }) {
	const track = useCardMotion(direction);
	const [viewport, api] = useEmblaCarousel(
		{ align: "start", breakpoints: { "(prefers-reduced-motion: reduce)": { duration: 0 } } },
		[WheelGesturesPlugin()],
	);
	const [position, setPosition] = useState({ index: 0, last: 0 });
	useEffect(() => {
		if (!api) return;
		const update = () => setPosition({ index: api.selectedScrollSnap(), last: api.scrollSnapList().length - 1 });
		update();
		api.on("select", update).on("reInit", update);
		return () => {
			api.off("select", update).off("reInit", update);
		};
	}, [api]);

	const total = view.open.length + view.done.length;
	const { index, last } = position;
	const visible = Math.max(1, total - last);
	const move = (event) => {
		if (!api || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
		event.preventDefault();
		const slides = api.slideNodes();
		const at = slides.indexOf(event.target.closest("article"));
		const next = at + (event.key === "ArrowRight" ? 1 : -1);
		if (!slides[next]) return;
		api.scrollTo(next);
		slides[next].querySelector("button")?.focus({ preventScroll: true });
	};

	return (
		<div className={styles.carousel} role="group" aria-roledescription="carusel" aria-label={label}>
			<div ref={viewport} className={styles.viewport} onKeyDown={move}>
				<div ref={track} className={styles.track}>
					{view.open.map((item) => (
						<Ticket key={item.key} item={item} ctx={ctx} done={done} onOpen={onOpen} />
					))}
					{view.done.map((item) => (
						<DoneCard key={item.key} id={item.key} row={item.row} ctx={ctx} done={done} />
					))}
				</div>
			</div>
			{last > 0 && (
				<>
					<span className="sr-only" aria-live="polite" aria-atomic="true">{index + 1}{visible > 1 && `–${index + visible}`} din {total}</span>
					<Button variant="ghost" size="icon" className={styles.prev} aria-label="Cardul anterior" disabled={index === 0} onClick={() => api.scrollPrev()}>
						<ChevronLeft />
					</Button>
					<Button variant="ghost" size="icon" className={styles.next} aria-label="Cardul următor" disabled={index === last} onClick={() => api.scrollNext()}>
						<ChevronRight />
					</Button>
				</>
			)}
		</div>
	);
}

/** Navigation between booking days, independent of the carousel. */
function Pager({ label, page, pages, onPage }) {
	if (pages < 2) return null;
	return (
		<div className={styles.pager}>
			<Button variant="ghost" size="icon" className="rounded-lg" aria-label="Înapoi" disabled={page === 0} onClick={() => onPage(page - 1)}>
				<ChevronLeft />
			</Button>
			<span className="min-w-12 text-center text-[13.5px] font-semibold tabular-nums" aria-live="polite">
				<span key={label} className={cn("inline-block", styles.swap)}>{label}</span>
			</span>
			<Button variant="ghost" size="icon" className="rounded-lg" aria-label="Înainte" disabled={page === pages - 1} onClick={() => onPage(page + 1)}>
				<ChevronRight />
			</Button>
		</div>
	);
}

function AllClear() {
	return (
		<div className={cn(styles.empty, "gap-3 rounded-xl border border-dashed px-6 py-8")}>
			<p className="text-[15px] font-medium">Totul e la zi</p>
			<p className="text-sm text-muted-foreground">Programările noi, mesajele și clienții de sunat apar aici pe măsură ce vin.</p>
			<div className="flex flex-wrap justify-center gap-2">
				<Button variant="outline" size="sm" onClick={() => openSheet("appointment")}>
					<CalendarPlus /> Programare nouă
				</Button>
				<Button variant="outline" size="sm" onClick={() => openSheet("checkin")}>
					<CarFront /> Lucrare nouă
				</Button>
			</div>
		</div>
	);
}

/** One card per booking on the selected day, or one per customer for the whole category. */
function ticketsFor(category, day, today) {
	if (category.id === "bookings") {
		const item = (part) => ({ key: part.key, row: { key: part.key, customerId: part.customerId, parts: [part] } });
		const label = day.day > addDaysISO(today, 1) ? fmtDate(day.day, "EEE, d MMM") : capital(dayLabel(day.day, today));
		return { label, done: day.done.map(item), open: day.open.map(item) };
	}
	const items = category.rows.map((row) => ({ key: row.key, row }));
	return { open: items.filter((i) => !i.row.done), done: items.filter((i) => i.row.done) };
}

export function TodaySection({ today, now }) {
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
	const bays = useCollection("bays");
	const done = useDoneToday(today);
	const [chosen, setChosen] = useState(null);
	const [turned, setTurned] = useState(0);
	const [openKey, setOpenKey] = useState(null);
	const horizontal = useMediaQuery("(max-width: 646px)");
	const [direction, setDirection] = useState(0); // the side the next cards come from
	const tabsRef = useRef(null);
	const smooth = useSmoothHeight();

	const reminders = selectReminders(today, vehicles, customers, invoices, payments, workOrders, appointments, contacts);
	const canMoney = useCan("money");
	const built = buildTodayCategories({
		now,
		appointments: Object.values(appointments),
		reminders,
		messages: Object.values(messages),
		workOrders: Object.values(workOrders),
		reviews: Object.values(reviews),
		done: done.items,
	}).filter((category) => canMoney || category.id !== "money");
	const days = bookingDays({ rows: built[0].rows, appointments, today });
	// Bookings are counted one by one, as their tickets are; the other categories one per person.
	const categories = built.map((c) => (c.id === "bookings" ? { ...c, open: days.reduce((sum, d) => sum + d.open.length, 0) } : c));
	// Anything opened from a ticket's window takes its place.
	const leave = (name, params) => {
		setOpenKey(null);
		openSheet(name, params);
	};
	const ctx = { appointments, customers, vehicles, messages, invoices, workOrders, settings, today, staff, bays, leave };
	const waiting = categories.reduce((sum, c) => sum + c.open, 0);
	// The chosen category, or the first where something waits (the most urgent one first if any is late or overdue).
	const selected = categories.find((c) => c.id === chosen) ?? categories.find((c) => c.open) ?? categories[0];
	const marker = useTabMarker(selected.id);
	const meta = CATEGORY[selected.id];
	const page = Math.min(turned, days.length - 1);
	const view = ticketsFor(selected, days[page], today);
	const opened = view.open.find((item) => item.key === openKey);

	const turn = (next) => {
		setDirection(Math.sign(next - page));
		setTurned(next);
		setOpenKey(null);
	};
	const pick = (id) => {
		const at = (key) => categories.findIndex((c) => c.id === key);
		turn(0);
		if (id !== selected.id) setDirection(Math.sign(at(id) - at(selected.id)));
		setChosen(id);
	};

	const move = (event) => {
		const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
		if (!step) return;
		event.preventDefault();
		const at = categories.findIndex((c) => c.id === selected.id);
		const next = categories[(at + step + categories.length) % categories.length];
		pick(next.id);
		tabsRef.current?.querySelector(`#azi-tab-${next.id}`)?.focus();
	};

	const ofKind = (kind) => view.open.filter((item) => item.row.parts[0].kind === kind).length;
	const late = ofKind("late");
	const toConfirm = ofKind("booking");
	const count =
		selected.id === "bookings"
			? [late && (late === 1 ? "1 întârziată" : `${late} întârziate`), toConfirm && `${toConfirm} de confirmat`].filter(Boolean).join(" · ") || (view.open.length ? "toate confirmate" : "")
			: selected.open
				? `${selected.open} așteaptă`
				: "";

	return (
		<section ref={smooth} aria-label="Azi">
			<div className={styles.today}>
				<div className="flex min-w-0 flex-col">
					<h1 className={styles.date}>
						Azi <span className="truncate text-[15px] font-medium tracking-normal text-muted-foreground first-letter:uppercase">{capital(fmtDate(today, "EEEE, d MMMM"))}</span>
					</h1>
					<div ref={tabsRef} role="tablist" aria-label="Ce te așteaptă" aria-orientation={horizontal ? "horizontal" : "vertical"} onKeyDown={move} className={styles.tabs}>
						<span ref={marker} role="presentation" className={styles.marker} />
						{categories.map((category) => (
							<CategoryTab key={category.id} category={category} ctx={ctx} selected={category.id === selected.id} onSelect={pick} />
						))}
					</div>
					{selected.id === "messages" && (
						<p className="mt-auto px-3.5 pt-5 text-xs text-muted-foreground">
							{demo ? "Mesajele sunt de probă: SMS-ul, WhatsApp-ul și e-mailul se conectează într-un pas următor." : "SMS-ul, WhatsApp-ul și e-mailul nu sunt conectate încă: mesajele clienților vor apărea aici."}
						</p>
					)}
				</div>
				<div id="azi-panel" role="tabpanel" aria-labelledby={`azi-tab-${selected.id}`} className={styles.panel} data-moved={direction ? "" : undefined} style={{ "--from": direction }}>
					<header className={styles.heading}>
						<h2 key={selected.id} className={cn("shrink-0", styles.swap)}>{meta.label}</h2>
						<span key={`${selected.id}-count`} className={cn(styles.count, styles.swap)}>{count}</span>
						{selected.id === "bookings" && <Pager label={view.label} page={page} pages={days.length} onPage={turn} />}
					</header>
					{view.open.length || view.done.length ? (
						<TicketCarousel key={`${selected.id}:${selected.id === "bookings" ? days[page].day : today}`} view={view} ctx={ctx} done={done} onOpen={setOpenKey} label={meta.label} direction={direction} />
					) : waiting ? (
						<p key={selected.id} className={cn(styles.swap, styles.empty, "rounded-xl border border-dashed px-4 py-10 text-sm text-muted-foreground")}>{selected.open ? "Nicio programare azi." : meta.empty}</p>
					) : (
						<AllClear />
					)}
				</div>
			</div>
			<Dialog open={Boolean(opened)} onOpenChange={(open) => !open && setOpenKey(null)}>
				<DialogContent aria-describedby={undefined} className="azi-type max-h-[85dvh] gap-0 overflow-y-auto bg-card p-0 [&_[data-slot=dialog-close]]:top-3.5">
					{opened && <FeedCard row={opened.row} ctx={ctx} done={done} />}
				</DialogContent>
			</Dialog>
		</section>
	);
}
