"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import { AlarmClock, ArrowDown, ArrowDownUp, ArrowUp, Banknote, CarFront, CircleCheck, FilePen, FilePlus2, MessageCircle, MessageSquareText, MoreHorizontal, Phone, ReceiptText, Undo2, User, Wrench, X } from "lucide-react";
import { StatusDot, TextFilters } from "@/components/ds/blocks";
import { CoverButton, CoverIconButton, MakeTile } from "@/components/ds/car";
import { Initials } from "@/components/ds/data";
import { SearchInput } from "@/components/ds/inputs";
import { useProgressive } from "@/components/ds/list";
import { SwipeRow } from "@/components/ds/swipe-row";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatPhone, normalizePhone, smsHref, telHref, whatsappHref } from "@/domain/customer";
import { dayOfInstant } from "@/domain/dates";
import { INVOICE_VIEWS, groupInvoices, owedMessage, rowAmount, rowsAmount, unpaidKey, viewSort } from "@/domain/invoice-list";
import { vehicleName } from "@/domain/vehicle";
import { contactSwipeActions } from "@/features/common/swipe-actions";
import { useBeat, useTabMarker } from "@/features/dashboard/today-motion";
import { AREA, STATE, TONE_COLOR } from "@/lib/colors";
import { detailHref, useOpenDetail } from "@/lib/detail-mode";
import { formatAmount, formatInvoiceNumber, formatMoney, formatPlate, plural } from "@/lib/format";
import { useMediaQuery } from "@/lib/hooks";
import { INVOICE_STATE } from "@/lib/labels";
import { invoiceLook } from "@/lib/record-state";
import { openSheet } from "@/lib/sheets";
import { logContact } from "@/lib/store/actions";
import { useCollection, useSettings } from "@/lib/store/hooks";
import { cn } from "@/lib/utils";
import { AGE_LABEL, METHOD_LABEL, capital, monthName, shortDay } from "./invoice-words";
import styles from "./invoices.module.css";

// The register: its views on the left with what each comes to, the invoices on the right under their month, or, for
// what is owed, under how soon it is due or under who owes it. What to show is domain/invoice-list.js.

const VIEW = {
	all: { label: "Toate", title: "Toate facturile", icon: ReceiptText },
	due: { label: "De încasat", icon: Banknote },
	overdue: { label: "Restante", icon: AlarmClock },
	draft: { label: "Ciorne", icon: FilePen },
	paid: { label: "Plătite", icon: CircleCheck },
	cancelled: { label: "Stornate", icon: Undo2 },
};
const VIEWS = Object.keys(INVOICE_VIEWS);
const isOwed = (view) => view === "due" || view === "overdue";

const count = (n, view) => (view === "draft" ? plural(n, "ciornă", "ciorne") : isOwed(view) || view === "paid" ? plural(n, "factură", "facturi") : plural(n, "document", "documente"));
const numberOf = (invoice) => formatInvoiceNumber(invoice.series, invoice.number);
const carLine = (car) => [vehicleName(car), car?.plate && formatPlate(car.plate)].filter(Boolean).join(" · ");
const collect = (row) => openSheet("payment", { invoiceId: row.id });

/** Notes that the late ones among these were reminded, as from Azi and De contactat. */
function reminded(rows, channel) {
	for (const row of rows) if (row.state === "overdue") logContact(unpaidKey(row.id), { channel });
}

// ── the views ──

function ViewTab({ id, view, selected, currency, onSelect }) {
	const { label, icon: Icon } = VIEW[id];
	const badge = useBeat(view.count);
	return (
		<button type="button" role="tab" id={`invoices-tab-${id}`} aria-selected={selected} aria-controls="invoices-panel" tabIndex={selected ? 0 : -1} onClick={() => onSelect(id)} className={styles.tab}>
			<Icon className={styles.icon} strokeWidth={1.8} aria-hidden />
			<span className="min-w-0">
				<strong className="block truncate">{label}</strong>
				<small className="truncate">{view.count ? formatMoney(view.amount, currency, { decimals: 0 }) : "Nimic aici"}</small>
			</span>
			{view.count > 0 && (
				<span ref={badge} className={styles.badge} data-late={id === "overdue" ? "" : undefined}>
					{view.count.toLocaleString("ro-RO")}
				</span>
			)}
		</button>
	);
}

function Views({ views, view, currency, onView }) {
	const list = useRef(null);
	const marker = useTabMarker(view);
	const horizontal = useMediaQuery("(max-width: 859px)");
	// The tabs of a small phone scroll: the chosen one stays in view.
	useEffect(() => {
		const { scrollWidth, clientWidth } = list.current;
		const tab = list.current.querySelector("[aria-selected=true]");
		if (scrollWidth > clientWidth) list.current.scrollTo({ left: tab.offsetLeft - (clientWidth - tab.offsetWidth) / 2, behavior: "smooth" });
	}, [view]);
	const walk = (event) => {
		const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
		if (!step) return;
		event.preventDefault();
		const next = VIEWS[(VIEWS.indexOf(view) + step + VIEWS.length) % VIEWS.length];
		onView(next);
		list.current.querySelector(`#invoices-tab-${next}`).focus();
	};
	return (
		<div ref={list} role="tablist" aria-label="Facturi după stare" aria-orientation={horizontal ? "horizontal" : "vertical"} onKeyDown={walk} className={styles.tabs}>
			<span ref={marker} role="presentation" className={styles.marker} />
			{VIEWS.map((id) => (
				<ViewTab key={id} id={id} view={views[id]} selected={id === view} currency={currency} onSelect={onView} />
			))}
		</div>
	);
}

// ── the order ──

const COLUMNS = [
	["number", "Factura"],
	["client", "Client"],
	["state", "Stare"],
	["amount", "Total"],
];

/** The column names; a click orders by one, a second click turns it round. */
function Columns({ view, by, sort, onSort }) {
	const order = sort ?? viewSort(view);
	return (
		<div className={styles.columns} role="group" aria-label="Ordonează după">
			{COLUMNS.map(([key, label]) => {
				const on = order.replace("-", "") === key;
				const Arrow = order.startsWith("-") ? ArrowUp : ArrowDown;
				return (
					<button key={key} type="button" data-on={on ? "" : undefined} aria-pressed={on} onClick={() => onSort(order === key ? `-${key}` : key)}>
						{key === "amount" && isOwed(view) ? "De încasat" : key === "client" && by === "client" ? "Mașina" : label}
						{on && <Arrow aria-hidden />}
					</button>
				);
			})}
		</div>
	);
}

const ORDERS = [
	["number", "Cele mai noi"],
	["-number", "Cele mai vechi"],
	["state", "Ce e urgent întâi"],
	["amount", "Suma cea mai mare"],
	["client", "Client, de la A la Z"],
];

/** The same orders as a menu, where there is no room for columns. */
function OrderMenu({ view, sort, onSort }) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<button type="button" className={styles.sort} aria-label="Ordonează" title="Ordonează">
					<ArrowDownUp aria-hidden />
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-56">
				<DropdownMenuLabel className="text-xs text-muted-foreground">Ordonează după</DropdownMenuLabel>
				<DropdownMenuRadioGroup value={sort ?? viewSort(view)} onValueChange={onSort}>
					{ORDERS.map(([key, label]) => (
						<DropdownMenuRadioItem key={key} value={key}>
							{label}
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

// ── one invoice ──

/** The line under a state: the date behind it, how it was paid, or the invoice at the other end of a cancellation. */
function stateNote(row, { today, contacts }) {
	const { invoice, state, payments, other } = row;
	if (state === "draft") return `începută ${shortDay(dayOfInstant(invoice.createdAt), today)}`;
	if (state === "cancelled") return other && `prin ${numberOf(other)}`;
	if (state === "storno") return other && `pentru ${numberOf(other)}`;
	if (state === "paid") {
		const last = payments.at(-1);
		return last && `${shortDay(last.date, today)}, ${METHOD_LABEL[last.method] ?? METHOD_LABEL.other}`;
	}
	const asked = contacts[unpaidKey(row.id)];
	const reminder = asked && !["snooze", "done"].includes(asked.channel) && `contactat ${asked.date === today ? "azi" : shortDay(asked.date, today)}`;
	return [invoice.dueDate && shortDay(invoice.dueDate, today), reminder].filter(Boolean).join(" · ");
}

/** The invoice's number, as the link that covers its whole row or card. */
function OpenLink({ row, look, currency }) {
	const openDetail = useOpenDetail();
	const { invoice } = row;
	const number = numberOf(invoice);
	return (
		<Link
			href={detailHref("invoice", row.id)}
			prefetch={false}
			// A plain click opens it as every record opens here (a page, or its sheet); ⌘-click keeps its new tab.
			onNavigate={(event) => {
				event.preventDefault();
				openDetail("invoice", row.id);
			}}
			className={styles.open}
			aria-label={[number, row.name ?? "Fără client", formatMoney(row.gross, currency), look.text].join(", ")}
		>
			{number}
		</Link>
	);
}

/** Everything else to do about an invoice: remind the customer, call them, open what it belongs to. */
function InvoiceMenu({ row, ctx, children }) {
	const { customer, invoice, balance, other } = row;
	const phone = normalizePhone(customer?.phone);
	const message = balance > 0 ? owedMessage([row], { customer, settings: ctx.settings }) : null;
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-64">
				{phone && message && (
					<>
						<DropdownMenuItem asChild onSelect={() => reminded([row], "whatsapp")}>
							<a href={whatsappHref(phone, message)} target="_blank" rel="noreferrer">
								<MessageCircle /> Reamintește pe WhatsApp
							</a>
						</DropdownMenuItem>
						<DropdownMenuItem asChild onSelect={() => reminded([row], "sms")}>
							<a href={smsHref(phone, message)}>
								<MessageSquareText /> Reamintește prin SMS
							</a>
						</DropdownMenuItem>
					</>
				)}
				{phone && (
					<>
						<DropdownMenuItem asChild>
							<a href={telHref(phone)}>
								<Phone /> Sună la {formatPhone(phone)}
							</a>
						</DropdownMenuItem>
						<DropdownMenuSeparator />
					</>
				)}
				{invoice.workOrderId && (
					<DropdownMenuItem asChild>
						<Link href={detailHref("work-order", invoice.workOrderId)}>
							<Wrench /> Deschide lucrarea
						</Link>
					</DropdownMenuItem>
				)}
				{customer && (
					<DropdownMenuItem asChild>
						<Link href={detailHref("customer", customer.id)}>
							<User /> Deschide clientul
						</Link>
					</DropdownMenuItem>
				)}
				{row.car?.id && (
					<DropdownMenuItem asChild>
						<Link href={detailHref("vehicle", row.car.id)}>
							<CarFront /> Deschide mașina
						</Link>
					</DropdownMenuItem>
				)}
				{other && (
					<DropdownMenuItem asChild>
						<Link href={detailHref("invoice", other.id)}>
							<Undo2 /> {invoice.stornoOf ? "Factura stornată" : "Stornarea"}, {numberOf(other)}
						</Link>
					</DropdownMenuItem>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

const Tile = ({ row, size }) => (row.car ? <MakeTile make={row.car.make} size={size} solid /> : <Initials name={row.name} className={styles.initials} />);

/** Who it is for and their car; `car`: only the car, under a heading that already says who. */
function Who({ row, car = false }) {
	const model = row.car && vehicleName(row.car);
	const [title, text] = car ? [model || "Fără mașină", row.car?.plate && formatPlate(row.car.plate)] : [row.name ?? "Fără client", carLine(row.car) || "Fără mașină"];
	return (
		<div className={styles.who}>
			<strong>{title}</strong>
			<small>{text}</small>
		</div>
	);
}

/** A line of the register: one row of columns, or, where they do not fit, two lines beside the car's tile. */
function Row({ row, view, by, first, ctx }) {
	const { today, currency } = ctx;
	const look = invoiceLook(row.invoice, row.payments, { today, currency });
	const owes = row.balance > 0;
	const paidSome = owes && row.balance < row.gross;
	return (
		<li className={styles.item}>
			{/* Collect on the right swipe, as in the iPhone app. */}
			<SwipeRow leading={owes ? [{ key: "pay", label: "Încasează", icon: Banknote, tone: "green", onSelect: () => collect(row) }] : []} trailing={contactSwipeActions(row.customer?.phone)} peek={first}>
				<div className={styles.row}>
					<div className={styles.tile}>
						<Tile row={row} size={34} />
					</div>
					<div className={styles.upper}>
						<Who row={row} car={by === "client"} />
						<div className={styles.sum} data-off={["cancelled", "storno", "draft"].includes(row.state) ? row.state : undefined}>
							<strong>{formatAmount(rowAmount(row, view))}</strong>
							{paidSome && <small>{isOwed(view) ? `din ${formatAmount(row.gross)}` : `rest ${formatAmount(row.balance)}`}</small>}
						</div>
					</div>
					<div className={styles.lower}>
						<div className={styles.number}>
							<OpenLink row={row} look={look} currency={currency} />
							<small>{shortDay(row.invoice.issueDate, today)}</small>
						</div>
						<div className={styles.state}>
							<StatusDot color={TONE_COLOR[look.tone]} className={styles.dot}>
								{look.text}
							</StatusDot>
							<small>{stateNote(row, ctx)}</small>
						</div>
					</div>
					<div className={styles.do}>
						{owes && (
							<button type="button" className={styles.collect} aria-label={`Încasează ${numberOf(row.invoice)}`} title="Încasează" onClick={() => collect(row)}>
								<Banknote aria-hidden /> <span>Încasează</span>
							</button>
						)}
						<InvoiceMenu row={row} ctx={ctx}>
							<button type="button" className={styles.more} aria-label={`Mai multe pentru ${numberOf(row.invoice)}`} title="Mai multe">
								<MoreHorizontal aria-hidden />
							</button>
						</InvoiceMenu>
					</div>
				</div>
			</SwipeRow>
		</li>
	);
}

/** "Plăci": an invoice as one of Azi's tickets, the amount on its tinted strip. */
function Ticket({ row, view, by, ctx }) {
	const { today, currency } = ctx;
	const { invoice, state } = row;
	const look = invoiceLook(invoice, row.payments, { today, currency });
	const owes = row.balance > 0;
	const text = formatMoney(rowAmount(row, view), currency);
	const cut = text.lastIndexOf(" ");
	const fields = [
		["Factura", <OpenLink key="open" row={row} look={look} currency={currency} />],
		[state === "draft" ? "Începută" : "Emisă", shortDay(state === "draft" ? dayOfInstant(invoice.createdAt) : invoice.issueDate, today)],
		state === "paid" ? ["Plătită", stateNote(row, ctx)] : row.other ? [state === "storno" ? "Anulează" : "Stornată prin", numberOf(row.other)] : ["Scadență", invoice.dueDate ? shortDay(invoice.dueDate, today) : "Fără"],
	];
	return (
		<li className={styles.ticket} style={{ "--tint": TONE_COLOR[look.tone] }}>
			<div className={styles.top}>
				<strong>
					{text.slice(0, cut)} <span>{text.slice(cut + 1)}</span>
				</strong>
				<StatusDot color={TONE_COLOR[look.tone]} className={styles.dot}>
					{INVOICE_STATE[state].label}
				</StatusDot>
			</div>
			<div className={styles.body}>
				<div className={styles.identity}>
					<Tile row={row} size={38} />
					<Who row={row} car={by === "client"} />
				</div>
				<dl className={styles.fields}>
					{fields.map(([label, value]) => (
						<div key={label}>
							<dt>{label}</dt>
							<dd>{value}</dd>
						</div>
					))}
				</dl>
				<div className={styles.actions}>
					{owes && (
						<CoverButton icon={Banknote} onClick={() => collect(row)}>
							Încasează
						</CoverButton>
					)}
					<InvoiceMenu row={row} ctx={ctx}>
						<CoverIconButton icon={MoreHorizontal} label={`Mai multe pentru ${numberOf(invoice)}`} light="outline" />
					</InvoiceMenu>
				</div>
			</div>
		</li>
	);
}

// ── groups ──

const DUE = {
	late: { title: "Restante", tint: STATE.late },
	week: { title: "În următoarele 7 zile", tint: STATE.wait },
	later: { title: "Mai târziu", tint: AREA.factura },
	open: { title: "Fără scadență", tint: STATE.off },
};

/** A group's title, its colour, how many it holds, what it comes to, and what is still owed of it or late in it. */
function headOf(group, by, view, currency) {
	const drafts = group.key === "draft";
	const late = group.rows.filter((row) => row.state === "overdue").length;
	const head = {
		count: count(group.rows.length, drafts ? "draft" : by === "month" && view === "all" ? "all" : view),
		amount: formatAmount(rowsAmount(group.rows, drafts ? "draft" : view)),
	};
	if (by === "due") return { ...head, ...DUE[group.key] };
	if (by === "client") {
		return {
			...head,
			title: group.rows[0].name ?? "Fără client",
			tint: late ? STATE.late : AREA.factura,
			aside: late > 0 && <StatusDot color={STATE.late}>{late === 1 ? "1 restantă" : `${late} restante`}</StatusDot>,
		};
	}
	return {
		...head,
		title: drafts ? "Ciorne" : capital(monthName(group.key)),
		tint: drafts ? STATE.off : AREA.factura,
		aside: view === "all" && group.balance > 0 && (
			<>
				<b>{formatMoney(group.balance, currency, { decimals: 0 })}</b> de încasat
			</>
		),
	};
}

/** One message or one call for everything a client owes. */
function Reach({ rows, settings }) {
	const { customer } = rows[0];
	const phone = normalizePhone(customer?.phone);
	if (!phone) return null;
	return (
		<>
			<CoverIconButton icon={MessageCircle} label={`Reamintește pe WhatsApp: ${customer.name}`} light="outline" href={whatsappHref(phone, owedMessage(rows, { customer, settings }))} target="_blank" rel="noreferrer" onClick={() => reminded(rows, "whatsapp")} />
			<CoverIconButton icon={Phone} label={`Sună ${customer.name}: ${formatPhone(phone)}`} light="outline" href={telHref(phone)} />
		</>
	);
}

/** The rows of a view under their headings, 60 at a time as they scroll into view. */
function Groups({ rows, by, view, look, ctx }) {
	const groups = useMemo(() => (by ? groupInvoices(rows, by, ctx.today) : [{ key: "all", rows }]), [rows, by, ctx.today]);
	const flat = useMemo(() => groups.flatMap((group) => group.rows), [groups]);
	const { visible, hasMore, sentinelRef } = useProgressive(flat, 60);
	const shown = [];
	let left = visible.length;
	for (const group of groups) {
		if (left <= 0) break;
		shown.push({ ...group, visible: group.rows.slice(0, left) });
		left -= group.rows.length;
	}
	const cards = look === "cards";
	return (
		<>
			{shown.map((group, index) => {
				const head = by ? headOf(group, by, view, ctx.currency) : null;
				const parts = head && (
					<>
						<div className={styles.title}>
							<h3>{head.title}</h3>
							<span>{head.count}</span>
						</div>
						<div className={styles.owing}>{head.aside}</div>
						<div className={styles.subtotal}>{head.amount}</div>
						<div className={styles.reach}>{by === "client" && <Reach rows={group.rows} settings={ctx.settings} />}</div>
					</>
				);
				return (
					<section key={group.key} className={cards ? styles.shelf : styles.group} style={{ "--tint": head?.tint }} aria-label={head?.title}>
						{head && <header className={cards ? styles.shelfHead : styles.strip}>{parts}</header>}
						<ul className={cards ? styles.tickets : undefined}>
							{group.visible.map((row, at) => (cards ? <Ticket key={row.id} row={row} view={view} by={by} ctx={ctx} /> : <Row key={row.id} row={row} view={view} by={by} first={index === 0 && at === 0} ctx={ctx} />))}
						</ul>
					</section>
				);
			})}
			{hasMore && (
				<div ref={sentinelRef} className={styles.loading}>
					Se încarcă…
				</div>
			)}
		</>
	);
}

// ── nothing to show ──

const EMPTY = {
	all: ["Nicio factură", "Facturile se fac din lucrări, cu „Fă factura”, sau de aici."],
	due: ["Nimic de încasat", "Toate facturile emise sunt plătite."],
	overdue: ["Nicio restanță", "Nicio factură neplătită nu a trecut de scadență."],
	draft: ["Nicio ciornă", "Facturile începute și încă neemise apar aici."],
	paid: ["Nicio factură plătită", "Apar aici de îndată ce înregistrezi plata întreagă."],
	cancelled: ["Nicio stornare", "O factură emisă greșit se stornează din pagina ei."],
};

function Empty({ view, query, filtered, onClear, onNew }) {
	const [title, text] = query ? [`Nimic pentru „${query}”`, "Caută după număr, client, mașină, număr de înmatriculare sau sumă."] : filtered ? ["Nimic în perioada aleasă", "Alege altă lună sau arată-le pe toate."] : EMPTY[view];
	return (
		<div className={styles.empty}>
			<strong>{title}</strong>
			<p>{text}</p>
			{query || filtered ? (
				<div>
					<Button variant="outline" onClick={onClear}>
						Arată toate facturile
					</Button>
				</div>
			) : (
				(view === "all" || view === "draft") && (
					<div>
						<Button variant="outline" onClick={onNew}>
							<FilePlus2 /> Factură nouă
						</Button>
					</div>
				)
			)}
		</div>
	);
}

/**
 * `list`: what listInvoices gives for the choices in `chosen` ({ view, year, month, age, by, sort }), which `onChoose`
 * changes. `query` is the search as typed, `look` the page's "table" or "cards".
 */
export function InvoiceRegister({ ref, list, chosen, onChoose, query, onQuery, look, today, onNew }) {
	const settings = useSettings();
	const contacts = useCollection("contacts");
	const { currency } = settings;
	const { view, year, month, age, sort } = chosen;
	const searched = query.trim();
	// Months, for the invoices as they were made; what a search or a column's order gives is one list.
	const by = sort ? null : isOwed(view) ? (chosen.by === "client" ? "client" : view === "due" ? "due" : null) : view === "draft" || searched ? null : "month";
	const period = month ?? year;
	const { rows, views } = list;
	const grouped = isOwed(view) && !sort && rows.length > 0;
	const amount = rowsAmount(rows, view);
	const ctx = { settings, currency, contacts, today };
	const order = (next) => onChoose({ sort: next === viewSort(view) ? null : next });
	return (
		<section ref={ref} className={styles.register} aria-label="Registrul facturilor">
			<div className={styles.rail}>
				<SearchInput value={query} onChange={onQuery} placeholder="Număr, client, sumă" aria-label="Caută o factură" className={styles.search} />
				<Views views={views} view={view} currency={currency} onView={(next) => onChoose({ view: next, age: null, sort: null })} />
			</div>
			<div id="invoices-panel" role="tabpanel" aria-labelledby={`invoices-tab-${view}`} className={styles.panel}>
				<header className={styles.heading}>
					<h2>{VIEW[view].title ?? VIEW[view].label}</h2>
					<p className={styles.count} aria-live="polite">
						{rows.length > 0 && (
							<>
								{count(rows.length, view)}
								<span> · {formatMoney(amount, currency, { decimals: 0 })}</span>
							</>
						)}
					</p>
					{(period || age || grouped) && (
						<div className={styles.picks}>
							{period && (
								<button type="button" className={styles.chip} aria-label={`Renunță la ${monthName(period)}`} onClick={() => onChoose(month ? { month: null } : { year: null })}>
									{capital(monthName(period))} <X aria-hidden />
								</button>
							)}
							{age && (
								<button type="button" className={styles.chip} aria-label={`Renunță la ${AGE_LABEL[age]}`} onClick={() => onChoose({ age: null })}>
									{AGE_LABEL[age]} <X aria-hidden />
								</button>
							)}
							{grouped && (
								<TextFilters
									label="Grupează facturile"
									className={styles.filters}
									value={chosen.by}
									onChange={(next) => onChoose({ by: next })}
									options={[
										{ value: "due", label: "Pe scadență" },
										{ value: "client", label: "Pe client" },
									]}
								/>
							)}
						</div>
					)}
					<OrderMenu view={view} sort={sort} onSort={order} />
				</header>
				{rows.length ? (
					<>
						{look === "table" && <Columns view={view} by={by} sort={sort} onSort={order} />}
						<Groups rows={rows} by={by} view={view} look={look} ctx={ctx} />
					</>
				) : (
					<Empty
						view={view}
						query={searched}
						filtered={Boolean(period || age)}
						onClear={() => {
							onQuery("");
							onChoose({ view: "all", year: null, month: null, age: null, sort: null });
						}}
						onNew={onNew}
					/>
				)}
			</div>
		</section>
	);
}
