"use client";

import { useSearchParams } from "next/navigation";
import { useDeferredValue, useMemo } from "react";
import { useListSearch } from "@/lib/workspace-state";
import { ArrowDownUp, CalendarCheck, CalendarClock, CalendarPlus, CalendarRange, CarFront, Gauge, UserRound, UserX, X } from "lucide-react";
import { WorkspaceFilters, WorkspaceHeader, WorkspacePage } from "@/components/ds/workspace";
import { EmptyState, Stat } from "@/components/ds/data";
import { SearchInput } from "@/components/ds/inputs";
import { useProgressive } from "@/components/ds/list";
import { Toolbar } from "@/components/ds/page";
import { ListPageSkeleton } from "@/components/ds/skeletons";
import { StatusMenu } from "@/components/ds/status-menu";
import { SwipeRow } from "@/components/ds/swipe-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { bookingPassed } from "@/domain/agenda";
import { quickAppointmentMoves } from "@/domain/appointment";
import { PERIODS, STATUS_FILTERS, appointmentStats, groupByDay, listAppointments } from "@/domain/appointment-list";
import { addDaysISO, dayOfInstant, isISODate, parseISODate } from "@/domain/dates";
import { queryTokens } from "@/domain/search";
import { formatPlate, vehicleName } from "@/domain/vehicle";
import { calendarState } from "@/domain/calendar";
import { visitStage, visitTiming } from "@/domain/visit";
import { visitTrip } from "@/domain/visit-dates";
import { fmtDate, fmtHours, fmtNumber, fmtTime, fmtWorkOrder, plural } from "@/lib/format";
import { useMediaQuery, useNowMinute, writeQuery } from "@/lib/hooks";
import { bookingLook } from "@/lib/record-state";
import { APPOINTMENT_STATUS, WORK_ORDER_STATUS } from "@/lib/labels";
import { useOpenDetail } from "@/lib/detail-mode";
import { openSheet } from "@/lib/sheets";
import { callOffAppointmentById, restoreAppointment, setAppointmentStatus } from "@/lib/store/actions";
import { useCollection, useIsReady, useSettings, useToday } from "@/lib/store/hooks";
import { selectActive } from "@/lib/store/selectors";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { contactSwipeActions } from "@/features/common/swipe-actions";
import calendar from "@/features/calendar/calendar.module.css";
import { CoverTile, Trip, coverVars } from "@/features/calendar/event-card";
import { APPOINTMENT_ACTIONS, quickMoveAppointment } from "@/features/calendar/status";
import { atMinute } from "@/features/calendar/utils";
import { timingClass, timingText } from "@/features/dashboard/visit-ui";
import { AgendaSwitch } from "./agenda-switch";
import { PhoneAppointments } from "./phone-appointments";
import { PHONE } from "@/components/ds/nav-bar";

const STATUS_LABEL = { all: "Toate", "to-confirm": "De confirmat", confirmed: "Confirmate", arrived: "Sosite", done: "Finalizate", no_show: "Neprezentate", cancelled: "Anulate" };
const PERIOD_LABEL = { upcoming: "Viitoare", today: "Azi", next7: "Următoarele 7 zile", week: "Săptămâna aceasta", month: "Luna aceasta", past: "Trecute", all: "Toate datele", custom: "Interval" };
const SORT_LABEL = { time: "După oră", created: "După creare", customer: "După client" };
const SORTS = Object.keys(SORT_LABEL);

/** A booking as the calendar's visits are (with its job's stage), so "what the clock says" reads as everywhere else. */
const asVisit = (a, order) => ({ kind: "booking", appointment: a, order, stage: visitStage(a, order), start: a.start, end: a.end, day: dayOfInstant(a.start) });

function undoTo(previous) {
	return {
		label: "Anulează",
		onClick: () => {
			try {
				restoreAppointment(previous);
			} catch (error) {
				toast.error(error.message);
			}
		},
	};
}

const DEFAULTS = { status: "all", period: "upcoming", staff: "all", sort: "time", q: "", from: "", to: "" };

function Picker({ icon: Icon, label, value, options, onChange, disabled, hint }) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button variant="outline" className="max-md:h-11" disabled={disabled} title={hint} aria-label={`${label}: ${options.find((o) => o.value === value)?.label}`}>
					<Icon /> <span className="max-w-40 truncate">{options.find((o) => o.value === value)?.label}</span>
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="w-56">
				<DropdownMenuLabel className="text-xs text-muted-foreground">{label}</DropdownMenuLabel>
				<DropdownMenuRadioGroup value={value} onValueChange={onChange}>
					{options.map((option) => (
						<DropdownMenuRadioItem key={option.value} value={option.value}>
							{option.label}
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/**
 * Toate programările (docs/APPOINTMENTS-AND-NAV.md D6–D10): every booking in one list, with four
 * numbers on top (each one a filter), search, status chips with counts, period, mechanic and sort,
 * rows grouped under sticky day headers, and what can be done in one tap. The filters live in the
 * address, so Azi and the sidebar link straight into "De confirmat".
 */
export function AppointmentsPage() {
	const ready = useIsReady();
	const today = useToday();
	const minute = useNowMinute();
	const settings = useSettings();
	const openDetail = useOpenDetail();
	const params = useSearchParams();
	const appointmentsMap = useCollection("appointments");
	const customers = useCollection("customers");
	const vehicles = useCollection("vehicles");
	const services = useCollection("services");
	const workOrders = useCollection("workOrders");
	const staffMap = useCollection("staff");
	const staff = selectActive(staffMap);
	const read = (key, allowed) => {
		const value = params.get(key);
		return value != null && (!allowed || allowed.includes(value)) ? value : DEFAULTS[key];
	};
	const status = read("status", STATUS_FILTERS);
	const period = read("period", PERIODS);
	const phone = useMediaQuery(PHONE);
	const mechanic = read("staff");
	const staffFilter = phone || mechanic === "none" || staff.some((member) => member.id === mechanic) ? mechanic : "all";
	const sort = read("sort", SORTS);
	const customFrom = read("from");
	const customTo = read("to");
	const custom = { from: customFrom, to: customTo };
	const [query, setQuery] = useListSearch();
	const deferred = useDeferredValue(query);

	const now = today && minute != null ? atMinute(today, minute) : null;
	const appointments = Object.values(appointmentsMap);
	// One array per change of what it depends on: the progressive list starts over on a new one.
	const result = useMemo(
		() =>
			now
				? listAppointments(Object.values(appointmentsMap), {
						status,
						period,
						custom: { from: customFrom, to: customTo },
						staff: staffFilter,
						tokens: queryTokens(deferred),
						sort,
						today,
						now,
						lookups: { customers, vehicles, services },
					})
				: { rows: [], counts: {} },
		[appointmentsMap, status, period, customFrom, customTo, staffFilter, deferred, sort, today, now, customers, vehicles, services],
	);
	const { visible, hasMore, sentinelRef } = useProgressive(result.rows, 60);

	if (!ready || !now) return <ListPageSkeleton stats rows={8} />;

	const stats = appointmentStats(appointments, { today, now, staff, hours: settings.hours });
	const set = (next) => writeQuery(next, DEFAULTS);
	const filtered = status !== "all" || period !== "upcoming" || staffFilter !== "all" || deferred;
	const groups = sort === "time" ? groupByDay(visible) : [{ day: null, items: visible, minutes: 0 }];
	const staffOptions = [{ value: "all", label: "Toți mecanicii" }, ...staff.map((s) => ({ value: s.id, label: s.name })), { value: "none", label: "Nealocat" }];

	const confirm = (a) => {
		try {
			setAppointmentStatus(a.id, "confirmed");
			toast.success(`${a.number != null ? `Programarea #${a.number}` : "Programarea"}: confirmată`, { action: undoTo(a) });
		} catch (error) {
			toast.error(error.message);
		}
	};
	const noShow = (a) => {
		try {
			const { previous } = callOffAppointmentById(a.id, { to: "no_show" });
			toast.success(`${a.number != null ? `Programarea #${a.number}` : "Programarea"}: marcată neprezentat`, { action: undoTo(previous) });
		} catch (error) {
			toast.error(error.message);
		}
	};

	// A phone is the iPhone's Agendă · Listă (docs/DESIGN.md "Telefon ca iPhone").
	if (phone) {
		return (
			<PhoneAppointments
				result={result}
				groups={groups}
				counts={result.counts}
				stats={stats}
				status={status}
				period={period}
				staffFilter={staffFilter}
				sort={sort}
				staff={staff}
				set={set}
				query={query}
				setQuery={setQuery}
				today={today}
				now={now}
				customers={customers}
				vehicles={vehicles}
				staffMap={staffMap}
				hasMore={hasMore}
				sentinelRef={sentinelRef}
				onOpen={(a) => openDetail("appointment", a.id)}
				onConfirm={confirm}
			/>
		);
	}

	const anchor = period === "custom" ? params.get("day") : null;
	const day = isISODate(anchor ?? "") ? anchor : period === "custom" && isISODate(customFrom) ? customFrom : today;
	const scope = status === "to-confirm" ? PERIOD_LABEL.next7 : PERIOD_LABEL[period];
	return (
		<WorkspacePage>
			<WorkspaceHeader title="Toate programările" summary={`${plural(result.counts.all ?? 0, "programare", "programări")} · ${scope.toLowerCase()}`}>
				<AgendaSwitch value="list" day={day} staff={staffFilter} />
				<Button onClick={() => openSheet("appointment")}><CalendarPlus /> Programare nouă</Button>
			</WorkspaceHeader>
			<WorkspaceFilters
				label="Starea"
				value={status}
				onChange={(value) => set({ status: value })}
				options={STATUS_FILTERS.map((value) => ({ value, label: STATUS_LABEL[value], count: result.counts[value] ?? 0 }))}
			/>

			<div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
				<Stat label="Azi" value={stats.today.count} hint={stats.today.next ? `Următoarea la ${fmtTime(stats.today.next.start)}` : "Nimic în așteptare"} icon={CalendarClock} tone="teal" href="/appointments/?period=today" />
				<Stat label="De confirmat" value={stats.toConfirm} hint="în următoarele 7 zile" icon={CalendarCheck} tone={stats.toConfirm ? "yellow" : undefined} href="/appointments/?status=to-confirm" />
				<Stat label="Neprezentări" value={stats.noShow == null ? "–" : `${fmtNumber(stats.noShow * 100, 0)}%`} hint="din programări, 30 de zile" icon={UserX} tone={stats.noShow > 0.1 ? "red" : undefined} href="/appointments/?status=no_show&period=past" />
				<Stat
					label="Încărcare săptămâna aceasta"
					value={stats.load.share == null ? "–" : `${fmtNumber(stats.load.share * 100, 0)}%`}
					hint={`${fmtHours(Math.round(stats.load.booked / 60))} din ${fmtHours(Math.round(stats.load.capacity / 60))}`}
					icon={Gauge}
					tone={stats.load.share > 0.9 ? "red" : stats.load.share > 0.75 ? "yellow" : undefined}
					href="/appointments/?period=week"
				/>
			</div>

			<Toolbar className="flex-col items-stretch md:flex-row md:items-center">
				<SearchInput
					value={query}
					onChange={setQuery}
					aria-label="Caută în programări"
					placeholder="Client, mașină, telefon, #nr, operație…"
					className="md:w-80"
				/>
				<div className="flex flex-wrap items-center gap-2">
					<Picker
						icon={CalendarRange}
						label="Perioada"
						value={status === "to-confirm" ? "next7" : period}
						options={PERIODS.map((value) => ({ value, label: PERIOD_LABEL[value] }))}
						onChange={(value) => set({ period: value })}
						disabled={status === "to-confirm"}
						hint={status === "to-confirm" ? "„De confirmat” are perioada lui: următoarele 7 zile și cele trecute fără răspuns" : undefined}
					/>
					{(staff.length > 1 || staffFilter !== "all") && <Picker icon={UserRound} label="Mecanic" value={staffFilter} options={staffOptions} onChange={(value) => set({ staff: value })} />}
					<Picker icon={ArrowDownUp} label="Sortare" value={sort} options={SORTS.map((value) => ({ value, label: SORT_LABEL[value] }))} onChange={(value) => set({ sort: value })} />
					{filtered && (
						<Button
							variant="ghost"
							className="max-md:h-11"
							onClick={() => {
								setQuery("");
								set({ ...DEFAULTS, day: null });
							}}
						>
							<X /> Șterge filtrele
						</Button>
					)}
				</div>
			</Toolbar>
			{period === "custom" && status !== "to-confirm" && (
				<div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
					<span className="text-muted-foreground">De la</span>
					<Input type="date" value={custom.from} max={custom.to || undefined} onChange={(event) => set({ from: event.target.value, day: null })} className="w-auto" aria-label="De la data" />
					<span className="text-muted-foreground">până la</span>
					<Input type="date" value={custom.to} min={custom.from || undefined} onChange={(event) => set({ to: event.target.value })} className="w-auto" aria-label="Până la data" />
				</div>
			)}

			{result.rows.length === 0 ? (
				<EmptyState
					icon={CalendarClock}
					title={filtered ? "Nicio programare pentru filtrele alese" : "Nicio programare viitoare"}
					description={filtered ? "Schimbă căutarea, perioada sau starea." : "Programează o mașină, sau trage pe calendar un interval liber."}
					action={
						filtered ? (
							<Button
								variant="outline"
								onClick={() => {
									setQuery("");
									set({ ...DEFAULTS, day: null });
								}}
							>
								<X /> Șterge filtrele
							</Button>
						) : (
							<Button onClick={() => openSheet("appointment")}>
								<CalendarPlus /> Programare nouă
							</Button>
						)
					}
				/>
			) : (
				<div className={calendar.days}>
					{groups.map((group) => (
						<section key={group.day ?? "all"} className={calendar.day} aria-label={group.day ? fmtDate(group.day, "EEEE, d MMMM") : "Programări"}>
							{group.day && (
								<h2>
									{dayName(group.day, today)}
									<span>
										{[fmtDate(group.day, group.day.slice(0, 4) === today.slice(0, 4) ? "d MMMM" : "d MMMM yyyy"), plural(group.items.length, "programare", "programări"), group.minutes && fmtHours(group.minutes / 60), !settings.hours.days.includes(parseISODate(group.day).getDay()) && "închis"].filter(Boolean).join(", ")}
									</span>
								</h2>
							)}
							<ul>
								{group.items.map((a) => (
									<Row
										key={a.id}
										appointment={a}
										now={now}
										customer={customers[a.customerId]}
										vehicle={vehicles[a.vehicleId]}
										mechanic={staffMap[a.staffId]}
										order={a.workOrderId ? workOrders[a.workOrderId] : null}
										operations={(a.operations?.length ? a.operations.map((op) => op.name) : (a.serviceIds ?? []).map((id) => services[id]?.name)).filter(Boolean)}
										showDay={!group.day}
										onOpen={() => openDetail("appointment", a.id)}
										onOrder={(id) => openDetail("work-order", id)}
										onConfirm={() => confirm(a)}
										onNoShow={() => noShow(a)}
									/>
								))}
							</ul>
						</section>
					))}
					{hasMore && <div ref={sentinelRef} className="h-10" aria-hidden />}
				</div>
			)}
		</WorkspacePage>
	);
}

/** "Azi", "Mâine", "Ieri", else the weekday. */
function dayName(day, today) {
	if (day === today) return "Azi";
	if (day === addDaysISO(today, 1)) return "Mâine";
	if (day === addDaysISO(today, -1)) return "Ieri";
	const name = fmtDate(day, "EEEE");
	return name.charAt(0).toLocaleUpperCase("ro-RO") + name.slice(1);
}

/** A booking as a strip of its car's cover (calendar.module.css): the car, what for and whose, from when to when, what to do. */
function Row({ appointment: a, now, customer, vehicle, mechanic, order, operations, showDay, onOpen, onOrder, onConfirm, onNoShow }) {
	const state = calendarState(a, order);
	const visit = asVisit(a, order);
	const timing = visit.stage ? timingText(visitTiming(visit, now)) : null;
	const passed = bookingPassed(a, now);
	const toConfirm = a.status === "scheduled" && !passed;
	const car = vehicleName(vehicle);
	const when = `${showDay ? `${fmtDate(a.start, "d MMM")} · ` : ""}${fmtTime(a.start)}–${fmtTime(a.end)}`;
	const action = order ? (
		<Button size="sm" variant="outline" onClick={() => onOrder(order.id)}>
			Lucrarea {fmtWorkOrder(order.number)}
		</Button>
	) : passed ? (
		<span className="flex gap-1">
			<Button size="sm" variant="outline" className="max-md:h-11" onClick={() => openSheet("checkin", { appointmentId: a.id })} aria-label={`A sosit: ${car || "programarea"}. Deschide primirea.`}>
				<CarFront /> A sosit
			</Button>
			<Button size="icon" variant="ghost" className="size-11 md:size-8" onClick={onNoShow} aria-label={`Neprezentat: ${car || "programarea"}`} title="Neprezentat">
				<UserX />
			</Button>
		</span>
	) : toConfirm ? (
		<Button size="sm" variant="outline" className="max-md:h-11" onClick={onConfirm} aria-label={`Confirmă: ${car || "programarea"}, ${when}`}>
			<CalendarCheck /> Confirmă
		</Button>
	) : null;
	const status = (
		<StatusMenu
			map={APPOINTMENT_STATUS}
			value={a.status}
			moves={quickAppointmentMoves(a.status)}
			onMove={(to) => quickMoveAppointment(a, to)}
			subject={a.number != null ? `Programarea #${a.number}` : "Programarea"}
			actions={APPOINTMENT_ACTIONS}
			destructive={["cancelled", "no_show"]}
			size="sm"
			state={bookingLook(a, now)}
		/>
	);
	const trailing = toConfirm ? [{ key: "confirm", label: "Confirmă", icon: CalendarCheck, tone: "green", onSelect: onConfirm }] : [];
	return (
		<li data-row-appointment={a.id}>
			<SwipeRow className="rounded-[11px]" leading={contactSwipeActions(customer?.phone)} trailing={trailing}>
				{/* The strip opens the booking; its buttons do their own thing. */}
				<div
					role="button"
					tabIndex={0}
					data-state={state}
					onClick={(event) => !event.target.closest("button, a, [role=menuitem]") && onOpen()}
					onKeyDown={(event) => event.target === event.currentTarget && (event.key === "Enter" || event.key === " ") && (event.preventDefault(), onOpen())}
					aria-label={[a.number != null ? `Programarea #${a.number}` : "Programare", when, car, customer?.name, APPOINTMENT_STATUS[a.status].label, timing?.text].filter(Boolean).join(" · ")}
					className={cn(calendar.card, calendar.strip)}
					style={coverVars(vehicle?.make)}
				>
					<span className={calendar.top}>
						<CoverTile make={vehicle?.make} size={38} />
						<span className={calendar.name}>
							<b>{car || customer?.name || "Programare"}</b>
							<span translate="no">{[vehicle?.plate && formatPlate(vehicle.plate), a.number != null && `#${a.number}`].filter(Boolean).join(" · ")}</span>
						</span>
					</span>
					<span className={calendar.what} title={operations.join(", ")}>
						<b>{operations.join(", ") || a.title || "Programare"}</b>
						<span>{[customer?.name, mechanic?.name.split(" ")[0] ?? "nealocat"].filter(Boolean).join(", ")}</span>
					</span>
					<span className="min-w-0">
						{showDay && <span className="block">{fmtDate(a.start, "EEE, d MMM")}</span>}
						<Trip from={fmtTime(a.start)} to={fmtTime(a.end)} progress={state === "shop" ? visitTrip({ order, appointment: a, now }).progress : null} />
						{timing && state !== "shop" && <span className={cn("block truncate text-xs", timingClass(timing.mark))}>{timing.text}</span>}
					</span>
					<span className={calendar.do}>
						{state === "shop" ? <span className="truncate font-semibold">{WORK_ORDER_STATUS[order.status].label}</span> : status}
						{action}
					</span>
				</div>
			</SwipeRow>
		</li>
	);
}

