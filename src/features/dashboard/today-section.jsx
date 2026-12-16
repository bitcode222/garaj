"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
	AlarmClock,
	ArrowRight,
	ArrowUpRight,
	CalendarClock,
	CalendarPlus,
	CarFront,
	Check,
	ChevronDown,
	CircleCheck,
	Clock3,
	Mail,
	MessageCircle,
	MessageSquareText,
	Phone,
	Send,
	Star,
	UserPlus,
	Wrench,
} from "lucide-react";
import { MakeTile } from "@/components/ds/car";
import { Initials } from "@/components/ds/data";
import { PlateTag } from "@/components/ds/make-logo";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatPhone, smsHref, telHref, whatsappHref } from "@/domain/customer";
import { addDaysISO, dayOfInstant } from "@/domain/dates";
import { confirmationMessage, reminderMessage } from "@/domain/reminders";
import { reviewMessage } from "@/domain/review";
import { buildTodayFeed } from "@/domain/today-feed";
import { formatPlate, vehicleName } from "@/domain/vehicle";
import { reminderDetail } from "@/features/reminders/reminders-page";
import { fmtDate, fmtTime, plural } from "@/lib/format";
import { useMediaQuery } from "@/lib/hooks";
import { REMINDER_TYPES } from "@/lib/labels";
import { openSheet } from "@/lib/sheets";
import { clearContact, dropLastReviewRequest, logContact, logReviewRequest, markMessageHandled, markMessageRead, setAppointmentStatus } from "@/lib/store/actions";
import { useCollection, useSettings, useStoreValue } from "@/lib/store/hooks";
import { selectReminders } from "@/lib/store/selectors";
import { toast } from "@/lib/toast";
import { tone } from "@/lib/tones";
import { cn } from "@/lib/utils";

// Azi's first section (owner, 16 Dec 2026, laid out as the "Today" inbox he sent): on the left the page's title and the
// list of what waits, one line per person, the most urgent first (domain/today-feed.js), staying in view; on the right a
// stream of cards, one per row, each with its things and their actions. Clicking a row scrolls to its card and scrolling
// the cards moves the list's mark. Below lg the card opens under its row. The day's numbers close the section (AziStats).
// What was handled today stays crossed out at the top (a one-line strip on the right) until the day ends, and can be
// taken back.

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

/** A row of the list: one line, the way the reference reads ("Trebuia să vină la 13:00 · Cristian Dumitru"). */
function FeedRow({ row, ctx, selected, onSelect, children }) {
	const lead = row.parts.find((p) => !p.done) ?? row.parts[0];
	const { icon: Icon, tone: toneName, text: live, unread } = look(lead, ctx);
	const text = (row.done && ctx.doneItems.find((item) => item.key === lead.key)?.label) || live;
	const { name } = whoOf(row, ctx);
	const more = row.parts.filter((p) => !p.done).length - 1;
	return (
		<li data-row={row.key}>
			<button
				type="button"
				onClick={() => onSelect(row.key)}
				aria-current={selected || undefined}
				className={cn(
					"flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-left text-[14px] leading-snug transition-colors outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11",
					selected && "bg-muted hover:bg-muted",
				)}
			>
				{row.done ? (
					<span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground" aria-hidden>
						<Check className="size-3" strokeWidth={2.5} />
					</span>
				) : (
					<span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-[6px] border bg-card" aria-hidden>
						<Icon className={cn("size-3", tone(toneName).text)} />
					</span>
				)}
				<span className={cn("line-clamp-2 min-w-0 flex-1", row.done ? "text-muted-foreground line-through" : unread ? "font-medium" : "text-foreground/90")}>
					{text}
					<span className="text-muted-foreground"> · {name}</span>
					{more > 0 && <span className="text-muted-foreground"> · +{more}</span>}
				</span>
			</button>
			{children}
		</li>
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

/** One thing of the card, with its own actions. `car`: named when it is another of the customer's cars. */
function PartBody({ part, row, ctx, done, headVehicleId }) {
	const { appointments, customers, vehicles, messages, invoices, workOrders, settings, today, staff } = ctx;
	const customer = customers[part.customerId ?? row.customerId];
	const vehicle = part.vehicleId ? vehicles[part.vehicleId] : null;
	const car = vehicle && vehicle.id !== headVehicleId ? carLine(vehicle) : null;
	const { text } = look(part, ctx);
	const phone = customer?.phone;
	const finish = (entry) => done.add({ key: part.key, kind: part.kind, customerId: part.customerId ?? row.customerId, name: whoOf(row, ctx).name, ...entry });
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
		const confirm = () => {
			try {
				setAppointmentStatus(a.id, "confirmed");
				finish({ label: `Programare confirmată · ${when.toLowerCase()}`, undo: { type: "booking", id: a.id } });
				toast.success("Programare confirmată", { action: { label: "Anulează", onClick: () => undoEntry({ key: part.key, undo: { type: "booking", id: a.id } }, done) } });
			} catch (error) {
				toast.error(error.message);
			}
		};
		return (
			<>
				{sub}
				<Fields
					rows={[
						["Când", when],
						["Lucrare", a.title || "Programare"],
						["Mașina", car],
						["Mecanic", staffName(staff, a.staffId)],
						["Venită", a.source === "online" ? "Online, din pagina atelierului" : null],
						["Stare", part.kind === "booking" ? <Change from="De confirmat" to="Confirmată" /> : part.kind === "coming" ? <Change from="Confirmată" to="În atelier" /> : <Change from={`Trebuia la ${fmtTime(a.start)}`} to="În atelier" />],
					]}
				/>
				{a.notes && <Note label="Notă">{a.notes}</Note>}
				{part.kind === "booking" && phone && <Note label="Confirmare pregătită" by="netrimisă">{message}</Note>}
				{part.kind === "late" && <Note label="Nimic înregistrat încă">A venit, întârzie sau nu mai vine? Sună-l sau deschide programarea.</Note>}
				<Actions>
					{part.kind === "booking" ? (
						<Button variant="outline" size="sm" onClick={confirm}>
							Confirmă
						</Button>
					) : (
						<Button variant="outline" size="sm" onClick={() => openSheet("checkin", { appointmentId: a.id })}>
							A sosit
						</Button>
					)}
					<ReachOut phone={phone} message={message} callOnly={part.kind === "late"} />
					<IconAction icon={ArrowUpRight} label="Deschide programarea" onClick={() => openSheet("appointment-view", { id: a.id })} />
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
		return <MessagePart message={messages[part.messageId]} customer={customer} car={car} sub={sub} finish={finish} settings={settings} />;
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
					<IconAction icon={ArrowUpRight} label="Deschide lucrarea" onClick={() => openSheet("work-order-view", { id: o.id })} />
				</Actions>
			</>
		);
	}
	return null;
}

/** A customer's message: what they wrote, quoted under who wrote it, and a reply that opens on its channel. */
function MessagePart({ message: m, customer, car, sub, finish, settings }) {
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
					<Button variant="outline" size="sm" onClick={() => openSheet("customer")}>
						<UserPlus /> Adaugă client
					</Button>
				)}
				{phone && <IconAction icon={Phone} label={`Sună ${formatPhone(phone)}`} href={telHref(phone)} />}
				{m.workOrderId && <IconAction icon={Wrench} label="Deschide lucrarea" onClick={() => openSheet("work-order-view", { id: m.workOrderId })} />}
				{m.appointmentId && <IconAction icon={ArrowUpRight} label="Deschide programarea" onClick={() => openSheet("appointment-view", { id: m.appointmentId })} />}
				<IconAction icon={Check} label={m.channel === "review" ? "Am citit" : "Rezolvat"} onClick={() => handle(m.channel === "review" ? "Recenzie citită" : "Mesaj rezolvat")} />
			</Actions>
		</>
	);
}

/**
 * A row as a card, as in the reference: a tinted bar with what it is, a line with who and which car, then each of its
 * things with their actions. `active`: the one the list points at (its messages are marked read after a moment).
 */
function FeedCard({ row, ctx, done, active, className }) {
	const { customer, vehicle, name } = whoOf(row, ctx);
	const lead = row.parts.find((p) => !p.done) ?? row.parts[0];
	const { icon: Icon, tone: toneName, text } = look(lead, ctx);
	const unread = active ? row.parts.filter((p) => p.messageId && !p.done && !ctx.messages[p.messageId]?.readAt).map((p) => p.messageId).join(",") : "";
	useEffect(() => {
		if (!unread) return;
		const timer = setTimeout(() => unread.split(",").forEach(markMessageRead), 1200);
		return () => clearTimeout(timer);
	}, [unread]);
	const open = customer ? `/customers/detail/?id=${customer.id}` : null;
	return (
		<article
			data-card={row.key}
			aria-label={`${text} · ${name}`}
			className={cn("scroll-mt-24 overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-shadow", active && "ring-1 ring-foreground/15", className)}
		>
			<header className={cn("flex items-center gap-2.5 px-4 py-2.5", tone(toneName).soft)}>
				<Icon className={cn("size-4 shrink-0", tone(toneName).text)} aria-hidden />
				<h2 className="min-w-0 flex-1 truncate text-[14px] font-medium">{text}</h2>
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

/** A row handled today, as the reference's "Sent: …  Open": one quiet line, with the way back. */
function DoneStrip({ row, ctx, done }) {
	const entry = [...done.items].reverse().find((item) => row.parts.some((p) => p.key === item.key));
	const { name } = whoOf(row, ctx);
	return (
		<div className="flex items-center gap-2.5 rounded-xl border bg-card px-4 py-2.5 text-[13px] text-muted-foreground" data-card={row.key}>
			<CircleCheck className="size-4 shrink-0" aria-hidden />
			<span className="min-w-0 flex-1 truncate">
				{entry?.label ?? "Rezolvat"} · {name}
			</span>
			{entry?.undo && (
				<button type="button" onClick={() => undoEntry(entry, done)} className="shrink-0 font-medium text-foreground underline underline-offset-2">
					Anulează
				</button>
			)}
		</div>
	);
}

function AllClear() {
	return (
		<div className="flex flex-col items-start gap-3 rounded-xl border border-dashed px-6 py-8">
			<p className="text-[15px] font-medium">Totul e la zi</p>
			<p className="text-sm text-muted-foreground">Programările noi, mesajele și clienții de sunat apar aici pe măsură ce vin.</p>
			<div className="flex flex-wrap gap-2">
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
	const streamRef = useRef(null);
	const wide = useMediaQuery("(min-width: 1024px)");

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
	const shownKeys = shown.map((row) => row.key).join("|");

	// On a wide screen the cards are a stream beside the list: scrolling them moves the list's mark along.
	useEffect(() => {
		if (!wide || !streamRef.current) return;
		const seen = new Map();
		const observer = new IntersectionObserver(
			(entries) => {
				// The card that crosses a thin band a third of the way down is the one being read.
				for (const entry of entries) seen.set(entry.target.dataset.card, entry.isIntersecting);
				const reading = [...seen.entries()].find(([, inBand]) => inBand);
				if (reading) setChosen(reading[0]);
			},
			{ rootMargin: "-30% 0px -69% 0px" },
		);
		streamRef.current.querySelectorAll("article[data-card]").forEach((card) => observer.observe(card));
		return () => observer.disconnect();
	}, [wide, shownKeys]);

	const pick = (key) => {
		setChosen(key);
		if (wide) streamRef.current?.querySelector(`[data-card="${CSS.escape(key)}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
	};

	const move = (event) => {
		if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
		const at = shown.findIndex((row) => row.key === selected?.key);
		const next = shown[Math.min(shown.length - 1, Math.max(0, at + (event.key === "ArrowDown" ? 1 : -1)))];
		if (!next) return;
		event.preventDefault();
		pick(next.key);
		listRef.current?.querySelector(`[data-row="${CSS.escape(next.key)}"] button`)?.focus();
	};

	return (
		<section aria-label="Azi" className="mx-auto max-w-[74rem] space-y-10 pt-2 lg:pt-6">
			<div className="grid gap-8 lg:grid-cols-[minmax(0,23rem)_minmax(0,1fr)] lg:gap-16">
				<div className="min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto lg:pb-4">
					<h1 className="text-[2rem] leading-[1.15] font-medium tracking-tight">
						Azi
						<span className="block text-muted-foreground first-letter:uppercase">{fmtDate(today, "EEEE, d MMMM")}</span>
					</h1>
					<p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
						Am verificat programările, mesajele și termenele de la {shopName}. {open.length ? `${capital(plural(open.length, "lucru te așteaptă", "lucruri te așteaptă"))}.` : "Nimic nu te așteaptă acum."}
					</p>
					{rows.length > 0 && (
						<ul ref={listRef} onKeyDown={move} className="-mx-2.5 mt-6 space-y-0.5" aria-label="Ce te așteaptă">
							{shown.map((row) => (
								<FeedRow key={row.key} row={row} ctx={ctx} selected={row.key === selected?.key} onSelect={pick}>
									{/* Below lg the card opens under its row. */}
									{!wide && row.key === selected?.key && (row.done ? <div className="mx-1 mt-1 mb-3"><DoneStrip row={row} ctx={ctx} done={done} /></div> : <FeedCard row={row} ctx={ctx} done={done} active className="mx-1 mt-1 mb-3" />)}
								</FeedRow>
							))}
						</ul>
					)}
					{rows.length > shown.length && (
						<button type="button" onClick={() => setAll(true)} className="mt-3 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground pointer-coarse:min-h-11">
							<ChevronDown className="size-3.5" aria-hidden /> Arată toate {rows.length}
						</button>
					)}
					<p className="mt-6 text-xs text-muted-foreground">
						{demo ? "Mesajele sunt de probă: SMS-ul, WhatsApp-ul și e-mailul se conectează într-un pas următor." : "SMS-ul, WhatsApp-ul și e-mailul nu sunt conectate încă: mesajele clienților vor apărea aici."}
					</p>
				</div>
				{wide && (
					<div ref={streamRef} className="min-w-0 space-y-5">
						{shown.length ? shown.map((row) => (row.done ? <DoneStrip key={row.key} row={row} ctx={ctx} done={done} /> : <FeedCard key={row.key} row={row} ctx={ctx} done={done} active={row.key === selected?.key} />)) : <AllClear />}
						{rows.length > shown.length && (
							<button type="button" onClick={() => setAll(true)} className="mx-auto flex items-center gap-1 rounded-full border px-3 py-1 text-xs text-muted-foreground hover:text-foreground">
								<ChevronDown className="size-3.5" aria-hidden /> Încă {rows.length - shown.length}
							</button>
						)}
					</div>
				)}
			</div>
			{!rows.length && !wide && <AllClear />}
			{stats}
		</section>
	);
}
