"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CalendarPlus, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { FilterChips, Segmented } from "@/components/ds/inputs";
import { PHONE } from "@/components/ds/nav-bar";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { CALENDAR_STATES, dayLoad, isOpenDay, monthWeeks, shownDays, stepDay } from "@/domain/calendar";
import { addDaysISO, addMonthsISO, dayOfInstant, isISODate } from "@/domain/dates";
import { AgendaSwitch } from "@/features/appointments/agenda-switch";
import { TONE_COLOR } from "@/lib/colors";
import { useOpenDetail } from "@/lib/detail-mode";
import { fmtDate, plural } from "@/lib/format";
import { useLocalPreference, useMediaQuery } from "@/lib/hooks";
import { CALENDAR_STATE } from "@/lib/labels";
import { openSheet } from "@/lib/sheets";
import { assignToLane } from "@/lib/store/actions";
import { useCollection, useIsReady, useSettings, useToday } from "@/lib/store/hooks";
import { selectActive } from "@/lib/store/selectors";
import { cn } from "@/lib/utils";
import { CalendarSearch } from "./calendar-search";
import { firstName } from "./card-facts";
import { BayHead, DayHead, PersonHead, PhoneHead } from "./column-heads";
import { DisplayMenu } from "./display-menu";
import { COLOR_BY, StateSwatch, staffColor } from "./event-card";
import { EventPopover } from "./event-popover";
import { MiniMonth } from "./mini-month";
import { MonthGrid } from "./month-grid";
import { PhoneCalendar } from "./phone-calendar";
import { TimeGrid } from "./time-grid";
import { EVERYBODY, NOBODY, useAgenda } from "./use-agenda";
import { useReschedule } from "./use-reschedule";
import { atMinute, minuteOfDay, monthGrid, toMinutes, weekDays } from "./utils";

const VIEWS = ["day", "week", "month"];
const KEYS = { d: "day", w: "week", m: "month" };
const LANES = [
	{ value: "staff", label: "Mecanici" },
	{ value: "bays", label: "Elevatoare" },
];
const LEGEND = ["pending", "confirmed", "shop", "done"];
const STEP_LABEL = { day: ["Ziua dinainte", "Ziua următoare"], week: ["Săptămâna dinainte", "Săptămâna următoare"], month: ["Luna dinainte", "Luna următoare"] };

const PAGE = "flex h-[calc(100dvh-var(--safe-top)-var(--tabbar-h)-var(--safe-bottom))] flex-col px-4 pt-4 pb-4 md:h-[calc(100dvh-3rem)] md:px-8 md:pt-5 md:pb-6";
const SURFACE = "min-h-0 flex-1 overflow-hidden rounded-xl border bg-card";

/** The days in view as the page's title: "Marți, 22 decembrie 2026", "21 – 26 decembrie 2026", "Decembrie 2026". */
function periodTitle(view, day, days) {
	if (view === "day") return fmtDate(day, "EEEE, d MMMM yyyy");
	if (view === "month") return fmtDate(day, "MMMM yyyy");
	const [from, to] = [days[0], days.at(-1)];
	const start = from.slice(0, 7) === to.slice(0, 7) ? "d" : from.slice(0, 4) === to.slice(0, 4) ? "d MMMM" : "d MMMM yyyy";
	return `${fmtDate(from, start)} – ${fmtDate(to, "d MMMM yyyy")}`;
}

function CalendarSkeleton() {
	return (
		<div className={cn(PAGE, "gap-4")}>
			<div className="flex items-center gap-3">
				<Skeleton className="h-8 w-72 max-w-full" />
				<Skeleton className="ml-auto h-8 w-80 max-md:hidden" />
			</div>
			<Skeleton className="h-8 w-96 max-w-full" />
			<Skeleton className="min-h-0 flex-1 rounded-xl" />
		</div>
	);
}

/**
 * Agendă: the shop's calendar. Zi (a column per mechanic, or per lift), Săptămână and Lună, with one row to move about
 * and one to choose whose bookings are shown. The day, the view and a booking to point at are in the address
 * (?day=…&view=…&id=…), so a link opens what it means and a reload stays where it was.
 */
export function CalendarPage() {
	const ready = useIsReady();
	const today = useToday();
	return ready && today ? <Calendar today={today} /> : <CalendarSkeleton />;
}

function Calendar({ today }) {
	const params = useSearchParams();
	const phone = useMediaQuery(PHONE);
	const openDetail = useOpenDetail();
	const reschedule = useReschedule();
	const { hours, calendar: prefs } = useSettings();
	const bays = selectActive(useCollection("bays"));

	// How it is looked at, kept on this device.
	const [usualView, setUsualView] = useLocalPreference("garaj.calendar.view", "week", VIEWS);
	const [who, setWho] = useLocalPreference("garaj.calendar.who", EVERYBODY);
	const [hiddenText, setHiddenText] = useLocalPreference("garaj.calendar.states", "cancelled");
	const [colorBy, setColorBy] = useLocalPreference(
		"garaj.calendar.color",
		"mechanic",
		COLOR_BY.map((option) => option.value),
	);
	const [closedDays, setClosedDays] = useLocalPreference("garaj.calendar.closed", "hide", ["hide", "show"]);
	const [lanes, setLanes] = useLocalPreference("garaj.calendar.lanes", "staff", ["staff", "bays"]);
	const hidden = hiddenText.split(",").filter((state) => CALENDAR_STATES.includes(state));
	const all = closedDays === "show";

	const agenda = useAgenda({ who, hidden, colorBy });
	const { team, looks, lookups, orders, shown, byState, mechanicOf } = agenda;
	const person = team.find((member) => member.id === agenda.who) ?? null;

	// Where it looks: the address first; a link to a booking alone opens its day.
	const linked = agenda.appointments[params.get("id")] ?? null;
	const day = isISODate(params.get("day") ?? "") ? params.get("day") : linked ? dayOfInstant(linked.start) : today;
	const view = phone ? "day" : VIEWS.includes(params.get("view")) ? params.get("view") : usualView;
	const month = day.slice(0, 7);

	const [opened, setOpened] = useState(null); // the booking whose details are open: { id, anchor }
	const dismissed = useRef(false); // the press under way closed the details: it does nothing else
	const [picking, setPicking] = useState(false); // the month under the title
	const [searching, setSearching] = useState(false);

	const go = (next) => {
		const query = new URLSearchParams(window.location.search);
		for (const [key, value] of Object.entries({ id: null, ...next })) {
			if (value == null) query.delete(key);
			else query.set(key, value);
		}
		setOpened(null);
		window.history.replaceState(null, "", `${window.location.pathname}?${query}`);
	};

	const booked = (d) => shown(d).length > 0;
	const rule = { hours, today, booked, all };
	const step = (direction) => go({ day: view === "day" ? stepDay(day, direction, rule) : view === "week" ? addDaysISO(day, 7 * direction) : addMonthsISO(day, direction) });

	// Keys, as in other calendars: D, W, M for the view, T for today, ← → to move, / to search. Never while typing.
	const keys = useRef(null);
	useEffect(() => {
		keys.current = (event) => {
			const key = event.key.toLowerCase();
			if (KEYS[key] && !phone) {
				setUsualView(KEYS[key]);
				go({ day, view: KEYS[key] });
			} else if (key === "t") go({ day: today });
			else if (key === "arrowright") step(1);
			else if (key === "arrowleft") step(-1);
			else if (key === "/" && !phone) setSearching(true);
			else return;
			event.preventDefault();
		};
	});
	useEffect(() => {
		const onKey = (event) => {
			if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
			if (event.target.closest?.("input, textarea, select, [contenteditable=true], [role=dialog], [role=menu]")) return;
			keys.current?.(event);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	// ── What is in view ────────────────────────────────────────────────────────
	const shop = { open: toMinutes(hours.open), close: toMinutes(hours.close) };
	const slot = prefs.defaultDuration || 60;
	const week = weekDays(day);
	const weeks = view === "month" ? monthWeeks(monthGrid(day), { ...rule, month }) : null;
	const days = view === "day" ? [day] : view === "week" ? shownDays(week, rule) : weeks.flat().filter((d) => d.startsWith(month));
	const inView = days.flatMap(byState);
	const count = days.reduce((sum, d) => sum + shown(d).length, 0);
	const byBay = view === "day" && !phone && lanes === "bays" && bays.length > 0;

	const column = (key, d, list, fields) => ({ key, day: d, today: d === today, closed: !isOpenDay(d, hours), list, events: agenda.place(list), ...fields });
	const dayColumns = () => {
		const list = shown(day);
		if (byBay) {
			const known = new Set(bays.map((bay) => bay.id));
			const loose = list.filter((a) => !known.has(a.bayId));
			return [
				...bays.map((bay) => column(bay.id, day, list.filter((a) => a.bayId === bay.id), { bayId: bay.id, name: bay.name })),
				...(loose.length ? [column(NOBODY, day, loose, { bayId: null, name: "Fără elevator" })] : []),
			];
		}
		const people = person ? [person] : agenda.who === NOBODY ? [] : team;
		const loose = list.filter((a) => mechanicOf(a) === NOBODY);
		const columns = people.map((member) => column(member.id, day, list.filter((a) => a.staffId === member.id), { staffId: member.id, name: member.name, tone: member.color }));
		if (loose.length || !columns.length) columns.push(column(NOBODY, day, loose, { staffId: null, name: team.length ? "Nealocat" : "Programări" }));
		return columns;
	};
	const columns = view === "month" ? null : view === "week" ? days.map((d) => column(d, d, shown(d))) : dayColumns();

	// ── What is done with it ───────────────────────────────────────────────────
	const create = (input = {}) => openSheet("appointment", { ...(person ? { staffId: person.id } : null), ...input });
	/** A new booking from the button: on the day in view, unless that is today (the form knows the next free hour). */
	const createHere = () => create(view === "day" && day !== today ? { start: atMinute(day, shop.open), end: atMinute(day, shop.open + slot) } : {});
	/** The press that closed the details does nothing else, as in any calendar. */
	const onlyClosed = () => {
		const was = dismissed.current || opened != null;
		dismissed.current = false;
		setOpened(null);
		return was;
	};
	const createAt = ({ column: index, start, end, click }) => {
		if (click && onlyClosed()) return;
		const at = columns[index];
		create({ start: atMinute(at.day, start), end: atMinute(at.day, end), ...(at.staffId ? { staffId: at.staffId } : null), ...(at.bayId ? { bayId: at.bayId } : null) });
	};
	const createOn = (d) => {
		if (onlyClosed()) return;
		const soon = Math.ceil((agenda.nowMinute ?? 0) / 30) * 30;
		const start = d === today ? Math.min(Math.max(soon, shop.open), Math.max(shop.open, shop.close - slot)) : shop.open;
		create({ start: atMinute(d, start), end: atMinute(d, start + slot) });
	};
	const move = (appointment, { column: index, start, end }) => {
		const at = columns[index];
		const change = { start: atMinute(at.day, start), end: atMinute(at.day, end) };
		if (byBay) {
			const [from, to] = [appointment.bayId ?? null, at.bayId];
			const put = (bayId) => assignToLane({ appointmentId: appointment.id }, "bayId", bayId);
			reschedule(appointment, change, from === to ? null : { name: at.name, apply: () => put(to), undo: () => put(from) });
		} else if (view === "day" && at.key !== mechanicOf(appointment)) reschedule(appointment, { ...change, staffId: at.staffId }, { name: at.name });
		else reschedule(appointment, change);
	};
	const moveTo = (appointment, d) => {
		const start = minuteOfDay(appointment.start);
		const length = Math.round((new Date(appointment.end) - new Date(appointment.start)) / 60_000);
		reschedule(appointment, { start: atMinute(d, start), end: atMinute(d, start + length) });
	};
	/** A click shows the details beside the card, another closes them; a phone opens the booking, or its job once the car is in. */
	const open = (appointment, anchor) => {
		if (!phone) {
			setOpened(opened?.id === appointment.id ? null : { id: appointment.id, anchor });
			return;
		}
		const order = orders.get(appointment.id);
		if (order) openDetail("work-order", order.id);
		else openDetail("appointment", appointment.id);
	};
	/** A booking found by the search: its day, with its card marked, whatever the filters hide. */
	const reveal = (appointment) => {
		const { state } = looks.get(appointment.id);
		if (hidden.includes(state)) setHiddenText(hidden.filter((s) => s !== state).join(","));
		if (agenda.who !== EVERYBODY && mechanicOf(appointment) !== agenda.who) setWho(EVERYBODY);
		go({ day: dayOfInstant(appointment.start), view, id: appointment.id });
	};

	const openedBooking = opened ? agenda.appointments[opened.id] : null;
	const selectedId = opened?.id ?? linked?.id ?? null;
	const displayMenu = (trigger) => <DisplayMenu hidden={hidden} onHidden={(states) => setHiddenText(states.join(","))} colorBy={colorBy} onColorBy={setColorBy} closed={all} onClosed={(on) => setClosedDays(on ? "show" : "hide")}>{trigger}</DisplayMenu>;
	const title = periodTitle(view, day, days);

	const grid = columns && (
		<TimeGrid
			key={phone ? "phone" : view}
			label={title}
			columns={columns}
			shop={shop}
			slot={slot}
			looks={looks}
			lookups={lookups}
			nowMinute={agenda.nowMinute}
			selectedId={selectedId}
			revealId={opened ? null : linked?.id}
			who={view === "week" ? !person : byBay}
			{...(phone ? { gutter: 48, head: columns.length > 1 || person ? 45 : 0, spare: 2, minHour: 56, minColumn: 92 } : { minColumn: view === "day" ? 150 : 96 })}
			renderHead={(at, width) => {
				if (phone) return columns.length > 1 || person ? <PhoneHead column={at} alone={Boolean(person)} onPick={(key) => setWho(key && key !== NOBODY ? key : EVERYBODY)} /> : null;
				const people = view === "week" && !person ? Math.max(1, team.length) : 1;
				const load = dayLoad(at.list, { day: at.day, hours, people });
				if (view === "week") return <DayHead column={at} load={load} width={width} onPick={(d) => go({ day: d, view: "day" })} />;
				return byBay ? <BayHead column={at} load={load} width={width} /> : <PersonHead column={at} load={load} width={width} />;
			}}
			onOpen={open}
			onCreate={createAt}
			onMove={move}
			onDragStart={() => setOpened(null)}
		/>
	);

	if (phone) {
		return (
			<>
				<h1 className="sr-only">Agendă</h1>
				<PhoneCalendar day={day} today={today} hours={hours} count={count} countOf={(d) => shown(d).length} onPick={(d) => go({ day: d })} onStep={step} onCreate={createHere} displayMenu={displayMenu}>
					{grid}
				</PhoneCalendar>
			</>
		);
	}

	// Whose bookings: everybody, each mechanic (their colour is their cards' colour), and the ones nobody has yet.
	const countFor = (id) => inView.filter((a) => id === EVERYBODY || mechanicOf(a) === id).length;
	const loose = countFor(NOBODY);
	const chips = [
		{ value: EVERYBODY, label: "Toți", count: inView.length },
		...team.map((member) => ({ value: member.id, label: firstName(member.name), count: countFor(member.id), color: colorBy === "mechanic" ? staffColor(member.color) : undefined })),
		...(loose || agenda.who === NOBODY ? [{ value: NOBODY, label: "Nealocat", count: loose, color: colorBy === "mechanic" ? staffColor() : undefined }] : []),
	];
	const filteredOut = !count && days.some((d) => agenda.all.get(d)?.length) && (agenda.who !== EVERYBODY || hidden.some((state) => state !== "cancelled"));
	const [before, after] = STEP_LABEL[view];

	return (
		<div className={PAGE}>
			<h1 className="sr-only">Agendă</h1>
			<header className="@container mb-4 flex flex-col gap-3">
				<div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
					<div className="flex min-w-0 items-center gap-1.5">
						<Button variant="outline" onClick={() => go({ day: today })} title="Azi (T)">
							Azi
						</Button>
						<span className="flex">
							<Button variant="ghost" size="icon" onClick={() => step(-1)} aria-label={before} title={`${before} (←)`}>
								<ChevronLeft className="size-5!" />
							</Button>
							<Button variant="ghost" size="icon" onClick={() => step(1)} aria-label={after} title={`${after} (→)`}>
								<ChevronRight className="size-5!" />
							</Button>
						</span>
						<Popover open={picking} onOpenChange={setPicking}>
							<PopoverTrigger asChild>
								<button type="button" className="flex min-w-0 items-center gap-1 rounded-lg px-1.5 py-0.5 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring" title="Alege altă dată">
									<span aria-live="polite" data-period className="truncate text-[22px] leading-8 font-semibold tracking-tight first-letter:uppercase">
										{title}
									</span>
									<ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
								</button>
							</PopoverTrigger>
							<PopoverContent align="start" aria-label="Alege data" className="w-72 rounded-xl p-3">
								<MiniMonth
									day={day}
									today={today}
									from={view === "month" ? `${month}-01` : days[0]}
									to={days.at(-1)}
									countOf={(d) => shown(d).length}
									onPick={(d) => {
										setPicking(false);
										go({ day: d });
									}}
								/>
							</PopoverContent>
						</Popover>
						<span data-in-view className="hidden text-[13px] whitespace-nowrap text-muted-foreground tabular-nums @min-[960px]:inline">
							{count ? plural(count, "programare", "programări") : "nicio programare"}
						</span>
					</div>
					<div className="ml-auto flex items-center gap-2.5">
						<AgendaSwitch value={view} onView={(next) => go({ day, view: next })} />
						<Button onClick={createHere} aria-label="Programare nouă">
							<CalendarPlus /> <span className="hidden @min-[800px]:inline">Programare nouă</span>
						</Button>
					</div>
				</div>
				<div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 @min-[760px]:flex-nowrap">
					<div className="min-w-0 flex-1">{team.length > 0 && <FilterChips label="Mecanic" value={agenda.who} onChange={setWho} options={chips} />}</div>
					<div className="ml-auto flex shrink-0 items-center gap-2">
						<ul aria-label="Legendă" className={cn("mr-2 hidden items-center gap-3.5 text-xs text-muted-foreground", team.length > 5 ? "" : view === "day" ? "@min-[1230px]:flex" : "@min-[1060px]:flex")}>
							{LEGEND.map((state) => (
								<li key={state} className="flex items-center gap-1.5">
									<StateSwatch state={state} dot={view === "month"} color={colorBy === "state" ? TONE_COLOR[CALENDAR_STATE[state].tone] : undefined} /> {CALENDAR_STATE[state].label}
								</li>
							))}
						</ul>
						{view === "day" && bays.length > 0 && team.length > 0 && <Segmented aria-label="O coloană pentru fiecare" value={lanes} onValueChange={setLanes} options={LANES} />}
						<CalendarSearch open={searching} onOpenChange={setSearching} appointments={agenda.appointments} orders={orders} looks={looks} lookups={lookups} onPick={reveal} />
						{displayMenu()}
					</div>
				</div>
			</header>
			<div className={cn(SURFACE, "relative")} onPointerDownCapture={() => (dismissed.current = false)}>
				{grid ?? (
					<MonthGrid
						label={title}
						month={month}
						weeks={weeks}
						today={today}
						hours={hours}
						bookingsOf={shown}
						looks={looks}
						lookups={lookups}
						selectedId={selectedId}
						find={(id) => agenda.appointments[id] ?? null}
						onOpen={open}
						onPickDay={(d) => go({ day: d, view: "day" })}
						onCreate={createOn}
						onMove={moveTo}
						onDragStart={() => setOpened(null)}
					/>
				)}
				{(filteredOut || agenda.all.size === 0) && (
					<p className="absolute bottom-5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full border bg-card py-1.5 pr-1.5 pl-4 text-[13px] whitespace-nowrap shadow-md">
						{filteredOut ? "Filtrele ascund programările de aici." : <span className="py-1 pr-2.5">Apasă pe {view === "month" ? "o zi" : "o oră liberă"} ca să faci prima programare.</span>}
						{filteredOut && (
							<Button
								size="sm"
								onClick={() => {
									setWho(EVERYBODY);
									setHiddenText("cancelled");
								}}
							>
								Arată tot
							</Button>
						)}
					</p>
				)}
			</div>
			{openedBooking && <EventPopover key={openedBooking.id} appointment={openedBooking} anchor={opened.anchor} onClose={() => setOpened(null)} onDismiss={() => (dismissed.current = true)} />}
		</div>
	);
}
