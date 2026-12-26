"use client";

import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowLeftRight, ArrowRight, CalendarDays, ChevronLeft, ChevronRight, ChevronsRightLeft, GripVertical, Plus, Scissors, TriangleAlert } from "lucide-react";
import { SectionHeader } from "@/components/ds/blocks";
import { MakeTile } from "@/components/ds/car";
import { Segmented } from "@/components/ds/inputs";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { InlineText } from "@/components/ds/inline-text";
import { fmtDate, fmtTime, plural } from "@/lib/format";
import { formatPlate } from "@/domain/vehicle";
import { STATE, makeCover, makeInk } from "@/lib/colors";
import { openSheet } from "@/lib/sheets";
import { useLocalPreference, useNowMinute } from "@/lib/hooks";
import { canReschedule } from "@/domain/appointment";
import { boardClashes } from "@/domain/board-clashes";
import { moveProblem } from "@/domain/board-move";
import { addDaysISO, dayOfInstant, diffDaysISO, parseISODate } from "@/domain/dates";
import { hoursOn, isOpenDay, longestHours } from "@/domain/shop-hours";
import { assignToLane, reorderTeam, saveBay, saveStaff, setWorkEntrySpan } from "@/lib/store/actions";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { atMinute, toMinutes } from "./utils";
import { useReschedule } from "./use-reschedule";
import { jobHeadline } from "@/features/work-orders/job-text";
import { LANE_KINDS, dropMinute, isFoldedDay, moveLane, railAt, railOffsets, railX, rangeLanes } from "@/features/dashboard/azi-data";

const BLOCK = "application/x-garaj-block";
const LANE = "application/x-garaj-lane";
const LABEL = 124; // px, the rows' names
const SNAP = 15; // minutes: a stretched card's ends land on the quarter hour
// A row's height: cards that overlap in time stack in levels (azi-data stackBlocks), so the row grows instead of hiding one.
const CARD = 48;
const PAD = 8;
const GAP = 4;
const rowHeight = (levels) => PAD * 2 + levels * CARD + (levels - 1) * GAP;
const HOUR_MIN = 56; // px: one day in view never squeezes an hour narrower than this
const WEEK_DAY_MIN = 140; // px: a day in the week view
const REACH = 14; // days drawn on each side; the rail grows by as many when the scroll nears an end
const EDGE_PX = 56; // a card carried this close to the board's side scrolls it to the next days
const ROW_SLACK = 28; // px along the hours a card may wander on its way to another row and still keep its time
const EDGE_STEP = 24; // px per drag event
const EDGE = 4; // days from an end of the rail at which it grows
const DAY = 24 * 60;
const FOLD = 34; // px: a closed day folded to a strip
const ANY_HOURS = { open: "08:00", close: "18:00", days: [0, 1, 2, 3, 4, 5, 6] };
const LAST = DAY - SNAP; // a card ends by 23:45, so it never spills a sliver into the next day
const minuteOf = (iso) => {
	const d = new Date(iso);
	return d.getHours() * 60 + d.getMinutes();
};
const BY = [
	{ value: "bay", label: LANE_KINDS.bay.label },
	{ value: "staff", label: LANE_KINDS.staff.label },
];
const RANGES = [
	{ value: "day", label: "Zi" },
	{ value: "week", label: "Săptămână" },
];
// Why a card can't go where it was dropped: the toast, and the short word on its landing spot.
const MOVE_PROBLEM = {
	closed: ["Lucrarea e închisă: ora nu se mai schimbă.", "închisă"],
	running: ["Lucrarea e în curs: oprește cronometrul ca să o muți.", "în curs"],
	split: ["Intervalul trece peste miezul nopții: modifică-l din lucrare.", "peste noapte"],
	future: ["Timpul lucrat nu poate fi în viitor.", "în viitor"],
	own_overlap: ["Se suprapune cu alt interval lucrat la aceeași lucrare.", "suprapus"],
	past: ["Ora a trecut: alege o oră de acum încolo.", "a trecut"],
	no_entry: ["Acest interval nu poate fi mutat.", "blocat"],
};
const sentence = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const mondayOf = (iso) => addDaysISO(iso, -((parseISODate(iso).getDay() + 6) % 7));
// Who gets a lane in "Mecanici": the people who work on cars, not the front desk.
const ON_CARS = (person) => person.role !== "advisor";

const clock = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
const carName = (vehicle) => [vehicle?.make, vehicle?.model].filter(Boolean).join(" ");

/**
 * Agendă → Zi on a desktop (owner, 20 Nov 2026; first built as Azi's "Ziua în atelier", now "Lucrările zilei"): one day by lift or by mechanic.
 * Rows are renamed in place, dragged by their handle into a new order, and added at the bottom; a booking or a job is
 * dragged onto another row to go to that lift or mechanic; a card dragged along the hours or to another day is
 * rescheduled, and a job's card moves its logged work (owner, 21 Nov 2026; src/domain/board-move.js says what can't go where). Either is stretched by its ends to a new start
 * or end (a job: the stretch of work logged). The days are one carousel (owner, 21 Nov 2026): click and drag or a sideways
 * scroll runs freely through them, ‹ › step a day or a week. `ref` takes the page's ‹ Azi › as the other views do (today,
 * step, goTo). With `section`, it is Azi's "Lucrările zilei", with its own ‹ Azi › and a Zi / Săptămână switch.
 */
export function DayBoard({ ref, section = false, initialDay, today, bays, staff, appointments, workOrders, vehicles, settings, onView, onReschedule }) {
	const [by, setBy] = useLocalPreference("garaj.azi.lanes", "bay", ["bay", "staff"]);
	const [range, setRange] = useLocalPreference("garaj.azi.range", "day", ["day", "week"]);
	const perView = section && range === "week" ? 7 : 1;
	const [day, setDay] = useState(() => (perView === 7 ? mondayOf(initialDay) : initialDay));
	const minute = useNowMinute();
	const rail = useRef(null);
	const align = (d) => (perView === 7 ? mondayOf(d) : d);
	useImperativeHandle(ref, () => ({ today: () => rail.current?.go(align(today)), step: (dir) => rail.current?.step(dir * perView), goTo: (d) => rail.current?.go(align(d)) }));
	const notify = useRef(onView);
	useEffect(() => {
		notify.current = onView;
	});
	useEffect(() => {
		notify.current?.({ day, from: day, to: addDaysISO(day, perView - 1), month: day.slice(0, 7), settled: true });
	}, [day, perView]);
	const rows = useMemo(() => (by === "staff" ? Object.fromEntries(Object.entries(staff).filter(([, p]) => ON_CARS(p))) : bays), [by, staff, bays]);
	const inView = perView === 7 ? `${fmtDate(day, "d MMM")} – ${fmtDate(addDaysISO(day, 6), "d MMM")}` : sentence(fmtDate(day, "EEE, d MMM"));
	const controls = (
		<>
			{section && (
				<>
					<span className="flex">
						<Button variant="outline" size="icon" className="size-8 shrink-0" onClick={() => rail.current?.step(-perView)} aria-label={perView === 7 ? "Săptămâna anterioară" : "Ziua anterioară"}>
							<ChevronLeft />
						</Button>
						<Button variant="outline" size="icon" className="size-8 shrink-0" onClick={() => rail.current?.step(perView)} aria-label={perView === 7 ? "Săptămâna următoare" : "Ziua următoare"}>
							<ChevronRight />
						</Button>
					</span>
					<Button variant="outline" size="sm" className="h-8" onClick={() => rail.current?.go(align(today))}>
						Azi
					</Button>
					<Segmented value={range} onValueChange={setRange} options={RANGES} aria-label="Zi sau săptămână" />
				</>
			)}
			<Segmented value={by} onValueChange={setBy} options={BY} aria-label="Rânduri" />
		</>
	);
	const Wrap = section ? "section" : "div";
	return (
		<Wrap className={section ? "space-y-3" : "flex min-h-0 flex-1 flex-col gap-3 px-6 pb-4"} aria-label={section ? "Lucrările zilei" : undefined}>
			{section ? (
				<SectionHeader title="Lucrările zilei" subtitle={inView} href="/calendar/" className="flex-wrap">
					{controls}
				</SectionHeader>
			) : (
				<div className="flex items-center justify-end gap-2">{controls}</div>
			)}
			<DayLanes rail={rail} by={by} rows={rows} day={day} setDay={setDay} inView={inView} perView={perView} today={today} appointments={appointments} workOrders={workOrders} vehicles={vehicles} settings={settings} minute={minute} onReschedule={onReschedule} />
		</Wrap>
	);
}

function DayLanes({ rail, by, rows, day, setDay, inView, perView, today, appointments, workOrders, vehicles, settings, minute, onReschedule }) {
	const kind = LANE_KINDS[by];
	const scroller = useRef(null);
	const pan = useRef(null);
	const place = useRef({ pos: 0, aim: null, jump: null, shift: 0, growing: false, week: perView === 7 });
	const [span, setSpan] = useState(() => ({ first: addDaysISO(day, -REACH), count: REACH * 2 + 7 }));
	const [shown, setShown] = useState({ first: day, count: perView }); // the days on screen
	const [viewWidth, setViewWidth] = useState(0); // px of the hours on screen, past the rows' names
	const [unfolded, setUnfolded] = useState(() => new Set()); // closed days opened by hand
	const carried = useRef(null); // the card being dragged: { block, offset, minutes, movable }
	const [ghost, setGhost] = useState(null); // where a carried booking would land: { lane, day, start }
	const ownReschedule = useReschedule();
	const reschedule = onReschedule ?? ownReschedule;
	const [over, setOver] = useState(null); // the lane a card or a row is dragged over
	const [fresh, setFresh] = useState(null); // a row just added: its name opens as a field
	const shopHours = settings.hours ?? ANY_HOURS;
	// The board is as long as the shop's longest day; each day is shaded outside its own hours.
	const widest = longestHours(shopHours, today);
	const opens = Math.floor(toMinutes(widest.open) / 60) * 60;
	const closes = Math.min(DAY, Math.max(opens + 60, Math.ceil(toMinutes(widest.close) / 60) * 60));
	const minutesOn = (d) => {
		const own = hoursOn(d, shopHours);
		return own && [Math.floor(toMinutes(own.open) / 60) * 60, Math.ceil(toMinutes(own.close) / 60) * 60];
	};
	const week = perView === 7;
	// One day in view runs the whole 24 hours and rests on the opening hours; the week keeps to the opening hours, or its
	// cards would be too narrow to read.
	const from = week ? opens : 0;
	const to = week ? closes : DAY;
	const total = to - from;
	const home = week ? 0 : opens / DAY; // where a day's view rests, as a part of the day
	const stretchBy = week ? 1 : DAY / (closes - opens); // how many views wide a day is
	const openDays = shopHours.days;
	const offHours = (d) => {
		const own = minutesOn(d);
		return own ? [[from, own[0]], [own[1], to]].filter(([a, b]) => b > a) : [[from, to]];
	};
	const tick = week ? 240 : 60; // an hour mark every so many minutes
	const hours = [];
	for (let m = from; m < to || (week && m === to); m += tick) hours.push(m);
	const nowAt = minute != null ? ((minute - from) / total) * 100 : -1;
	const days = useMemo(() => Array.from({ length: span.count }, (_, i) => addDaysISO(span.first, i)), [span]);
	const nowISO = atMinute(today, minute ?? 0);
	const lanes = useMemo(() => rangeLanes({ days, by, rows, appointments, workOrders, now: nowISO }), [days, by, rows, appointments, workOrders, nowISO]);
	const named = lanes.filter((lane) => lane.id);
	const busy = useMemo(() => new Set(lanes.flatMap((lane) => Object.entries(lane.days).filter(([, blocks]) => blocks.length).map(([d]) => d))), [lanes]);
	const foldedOn = (d) => isFoldedDay(d, { openDays, hours: shopHours, today, busy, unfolded });
	const closedInWeek = openDays.length ? 7 - new Set(openDays).size : 0;
	// The week's open days share what the strips leave; one day is as wide as its working hours fill the view.
	const dayPx = week ? Math.max(WEEK_DAY_MIN, (viewWidth - closedInWeek * FOLD) / Math.max(1, 7 - closedInWeek)) : Math.max(24 * HOUR_MIN, viewWidth * stretchBy);
	const widths = useMemo(() => days.map((d) => (isFoldedDay(d, { openDays, hours: shopHours, today, busy, unfolded }) ? FOLD : dayPx)), [days, openDays, shopHours, today, busy, unfolded, dayPx]);
	const offsets = useMemo(() => railOffsets(widths), [widths]);
	// A row is as tall as the days in view need, so a busy day elsewhere doesn't leave it half empty.
	const inViewDays = Array.from({ length: shown.count }, (_, i) => addDaysISO(shown.first, i));
	const clashesByDay = useMemo(() => {
		const clashesOn = (d) => {
			const own = hoursOn(d, shopHours) ?? longestHours(shopHours, today);
			return boardClashes({ lanes, day: d, from: Math.floor(toMinutes(own.open) / 60) * 60, to: Math.ceil(toMinutes(own.close) / 60) * 60, now: nowISO, hours: shopHours });
		};
		return new Map(days.map((d) => [d, clashesOn(d)]));
	}, [days, lanes, nowISO, shopHours, today]);
	const clashesInView = inViewDays.flatMap((d) => clashesByDay.get(d) ?? []);
	const applyFix = (clash, option, fix) => {
		const block = option.block;
		const ids = block.kind === "booking" ? { appointmentId: block.appointment.id, workOrderId: null } : { appointmentId: null, workOrderId: block.order.id };
		const appointment = block.kind === "booking" ? appointments[block.appointment.id] : null;
		if (block.kind === "booking" && !appointment) {
			toast.error("Programarea nu mai există.");
			return;
		}
		if (fix.type === "row") {
			try {
				assignToLane(ids, kind.field, fix.laneId);
				toast.success(`Mutat la ${fix.laneName}.`, { action: { label: "Anulează", onClick: () => assignToLane(ids, kind.field, clash.laneId) } });
			} catch (error) {
				toast.error(error.message);
			}
			return;
		}
		const row = fix.type === "row_time" ? { name: fix.laneName, apply: () => assignToLane(ids, kind.field, fix.laneId), undo: () => assignToLane(ids, kind.field, clash.laneId) } : null;
		reschedule(appointment, { start: atMinute(fix.day, fix.start), end: atMinute(fix.day, fix.end) }, row);
	};
	const clashCard = (clash) => <ClashCard clash={clash} vehicles={vehicles} onFix={(option, fix) => applyFix(clash, option, fix)} />;
	const levelsOf = (lane) => Math.max(1, ...inViewDays.flatMap((d) => (lane.days[d] ?? []).map((block) => block.level + 1)));

	const indexOf = (d) => diffDaysISO(span.first, d);
	// A day rests on its opening hour; a strip has nothing to rest on.
	const leftOf = (i) => offsets[i] + (widths[i] === FOLD ? 0 : home * dayPx);
	const glide = (left) => {
		const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		scroller.current.scrollTo({ left, behavior: still ? "auto" : "smooth" });
	};
	const unfold = (d) => setUnfolded((seen) => new Set(seen).add(d));
	const fold = (d) =>
		setUnfolded((seen) => {
			const next = new Set(seen);
			next.delete(d);
			return next;
		});
	const jump = (target) => {
		const p = place.current;
		p.aim = null;
		const i = indexOf(target);
		if (i < 0 || i > span.count - perView) {
			p.jump = target;
			setSpan({ first: addDaysISO(target, -REACH), count: REACH * 2 + 7 });
			return;
		}
		scroller.current.scrollLeft = leftOf(i);
		p.pos = railAt(offsets, leftOf(i));
	};
	const go = (target) => {
		const p = place.current;
		// Asked for a closed day by its date: open it, once the rail has its new widths.
		if (!week && foldedOn(target)) {
			unfold(target);
			jump(target);
			p.jump = target;
			return;
		}
		const i = indexOf(target);
		if (i < 0 || i > span.count - perView) return jump(target);
		p.aim = target;
		glide(leftOf(i));
	};
	const stepBy = (n) => {
		let target = addDaysISO(place.current.aim ?? day, n);
		// One day at a time walks past the folded ones.
		if (!week) while (foldedOn(target)) target = addDaysISO(target, Math.sign(n));
		go(target);
	};
	useImperativeHandle(rail, () => ({ go, step: stepBy }));

	// Which day is named and which are on screen (the rows' heights, the overlaps listed above the board).
	const syncShown = () => {
		const el = scroller.current;
		if (!el) return;
		// The day named is the one in the middle of the view (the week: its first), never a strip when a day is near.
		let nearest = Math.floor(railAt(offsets, el.scrollLeft + (week ? 1 : (el.clientWidth - LABEL) / 2)));
		if (!week) while (nearest < span.count - 1 && widths[nearest] === FOLD) nearest += 1;
		setDay(addDaysISO(span.first, Math.min(nearest, span.count - 1)));
		const first = Math.floor(railAt(offsets, el.scrollLeft + 0.5));
		const last = Math.min(span.count - 1, Math.floor(railAt(offsets, el.scrollLeft + el.clientWidth - LABEL - 0.5)));
		const next = { first: addDaysISO(span.first, first), count: Math.max(1, last - first + 1) };
		setShown((seen) => (seen.first === next.first && seen.count === next.count ? seen : next));
	};

	// The week starts on its Monday; back to one day, today if it was in that week.
	useLayoutEffect(() => {
		const p = place.current;
		const wasWeek = p.week;
		p.week = week;
		const inThatWeek = wasWeek && diffDaysISO(day, today) >= 0 && diffDaysISO(day, today) < 7;
		// The rail is only redrawn when the target is off it (a layout step, before paint).
		jump(week ? mondayOf(day) : inThatWeek ? today : day);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [week, home, stretchBy]);

	// The widths changed (the rail grew, a day folded or opened, a new window width): stay on the same place among the
	// days, and carry on with a pan or a glide under way.
	useLayoutEffect(() => {
		const el = scroller.current;
		const p = place.current;
		if (!el) return;
		if (p.jump) {
			const i = indexOf(p.jump);
			el.scrollLeft = leftOf(i);
			p.pos = railAt(offsets, leftOf(i));
			p.jump = null;
		} else {
			p.pos += p.shift;
			p.shift = 0;
			const x = railX(offsets, p.pos);
			const delta = x - el.scrollLeft;
			if (Math.abs(delta) > 0.5) {
				el.scrollLeft = x;
				if (pan.current) pan.current.left += delta;
			}
			if (p.aim) glide(leftOf(indexOf(p.aim)));
		}
		p.growing = false;
		const frame = requestAnimationFrame(syncShown);
		return () => cancelAnimationFrame(frame);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [offsets]);

	// Only a new width matters: rows growing with the days in view change the height alone.
	useLayoutEffect(() => {
		const el = scroller.current;
		if (!el) return undefined;
		const observer = new ResizeObserver(() => setViewWidth(Math.max(0, el.clientWidth - LABEL)));
		observer.observe(el);
		return () => observer.disconnect();
	}, []);

	const onScroll = () => {
		const el = scroller.current;
		const p = place.current;
		const pos = railAt(offsets, el.scrollLeft);
		p.pos = pos;
		if (p.aim && Math.abs(el.scrollLeft - leftOf(indexOf(p.aim))) < 1) p.aim = null;
		syncShown();
		if (p.growing) return;
		if (pos < EDGE) {
			p.growing = true;
			p.shift = REACH;
			setSpan({ first: addDaysISO(span.first, -REACH), count: span.count + REACH });
		} else if (pos > span.count - perView - EDGE) {
			p.growing = true;
			setSpan({ first: span.first, count: span.count + REACH });
		}
	};

	const save = by === "staff" ? saveStaff : saveBay;
	const rename = (lane, name) => {
		setFresh(null);
		try {
			save({ id: lane.id, name });
		} catch (error) {
			toast.error(error.message);
		}
	};
	const add = () => {
		try {
			const row = save({ name: kind.newName });
			setFresh(row.id);
		} catch (error) {
			toast.error(error.message);
		}
	};

	// A card stretched by an end: a booking takes the new hours (the calendar's own confirm and undo), a job the new ends
	// of the work it logged.
	const stretch = (block, on, startMin, endMin) => {
		const start = atMinute(on, startMin);
		const end = atMinute(on, endMin);
		if (block.kind === "booking") {
			reschedule(block.appointment, { start, end });
			return;
		}
		const entry = block.order.timeLog.find((e) => e.id === block.entryId);
		const previous = { start: entry.start, end: entry.end };
		try {
			setWorkEntrySpan(block.order.id, block.entryId, { start, end });
			toast.success(`Lucrat: ${fmtTime(start)}–${entry.end ? fmtTime(end) : "acum"}`, { action: { label: "Anulează", onClick: () => setWorkEntrySpan(block.order.id, block.entryId, previous) } });
		} catch (error) {
			toast.error(error.message);
		}
	};

	const spotAt = (event, lane) => {
		const c = carried.current;
		const cell = event.target.closest?.("[data-track]");
		if (!c || !cell || cell.dataset.folded) return null;
		const box = cell.getBoundingClientRect();
		const on = cell.dataset.date;
		// A hand that hardly moved along the hours keeps the exact time (09:10 isn't nudged to 09:15), with more slack when
		// it is going to another row: a drag downwards is rarely perfectly straight.
		const pointer = from + ((event.clientX - box.left) / box.width) * total;
		const drift = (Math.abs(pointer - c.grabMinute) / total) * box.width;
		const slack = (lane.id ?? "loose") !== c.laneKey ? ROW_SLACK : (SNAP / 2 / total) * box.width;
		const moved = on !== c.day || drift >= slack;
		const dropped = dropMinute({ px: event.clientX - c.offset - box.left, width: box.width, from, to, minutes: c.minutes });
		const start = moved ? Math.max(from, Math.min(dropped, LAST - c.minutes)) : c.startMinute;
		const startISO = atMinute(on, start);
		const endISO = new Date(Date.parse(startISO) + c.minutes * 60000).toISOString();
		const problem = moved ? moveProblem(c.block, { start: startISO, end: endISO, now: new Date().toISOString() }) : null;
		const closedDay = moved && !isOpenDay(on, shopHours);
		const own = minutesOn(on);
		const afterHours = moved && !closedDay && (start < own[0] || start + c.minutes > own[1]);
		return { lane: lane.id ?? "loose", day: on, start, minutes: c.minutes, moved, problem, closedDay, afterHours, startISO, endISO };
	};
	// A job's logged work to a new time (and maybe a new row): both or neither, with one undo; the job's log has it all.
	const moveWork = (block, spot, lane) => {
		const entry = block.order.timeLog.find((e) => e.id === block.entryId);
		const previous = { start: entry.start, end: entry.end };
		const ids = { appointmentId: null, workOrderId: block.order.id };
		const newRow = block.laneId !== lane.id;
		try {
			setWorkEntrySpan(block.order.id, entry.id, { start: spot.startISO, end: spot.endISO });
			try {
				if (newRow) assignToLane(ids, kind.field, lane.id);
			} catch (error) {
				setWorkEntrySpan(block.order.id, entry.id, previous);
				throw error;
			}
			toast.success(`Lucrat: ${fmtDate(spot.startISO, "EEE d MMM")}, ${fmtTime(spot.startISO)}–${fmtTime(spot.endISO)}${newRow ? ` · ${lane.name}` : ""}`, {
				action: {
					label: "Anulează",
					onClick: () => {
						setWorkEntrySpan(block.order.id, entry.id, previous);
						if (newRow) assignToLane(ids, kind.field, block.laneId);
					},
				},
			});
		} catch (error) {
			toast.error(error.message);
		}
	};
	const endCarry = () => {
		carried.current = null;
		setGhost(null);
		setOver(null);
	};
	const carry = (next) => {
		carried.current = next;
		place.current.aim = null;
	};

	const dropOn = (lane) => (event) => {
		event.preventDefault();
		setOver(null);
		const laneId = event.dataTransfer.getData(LANE);
		if (laneId) {
			if (lane.id && laneId !== lane.id) reorderTeam(kind.collection, moveLane(named.map((l) => l.id), laneId, lane.id));
			return;
		}
		const raw = event.dataTransfer.getData(BLOCK);
		if (!raw) return;
		const block = JSON.parse(raw);
		const held = carried.current;
		const spot = held ? spotAt(event, lane) : null;
		const onStrip = event.target.closest?.("[data-folded]");
		endCarry();
		if (onStrip) return;
		if (spot?.problem) {
			toast.error(MOVE_PROBLEM[spot.problem][0]);
			return;
		}
		if (spot?.moved) {
			if (held.block.kind === "work") {
				moveWork({ ...held.block, laneId: block.laneId }, spot, lane);
				return;
			}
			const appointment = appointments[block.appointmentId];
			if (!appointment) {
				toast.error("Programarea nu mai există.");
				return;
			}
			const ids = { appointmentId: appointment.id, workOrderId: null };
			const row = block.laneId === lane.id ? null : { name: lane.id ? lane.name : kind.loose, apply: () => assignToLane(ids, kind.field, lane.id), undo: () => assignToLane(ids, kind.field, block.laneId) };
			reschedule(appointment, { start: spot.startISO, end: spot.endISO }, row);
			return;
		}
		if (block.laneId === lane.id) return;
		try {
			assignToLane({ appointmentId: block.appointmentId, workOrderId: block.workOrderId }, kind.field, lane.id);
			toast.success(lane.id ? `Mutat la ${lane.name}.` : `Scos de pe ${kind.one}.`);
		} catch (error) {
			toast.error(error.message);
		}
	};
	const dragOver = (lane) => (event) => {
		const types = event.dataTransfer.types;
		if (!types.includes(BLOCK) && !(types.includes(LANE) && lane.id)) return;
		event.preventDefault();
		event.dataTransfer.dropEffect = "move";
		if (over !== (lane.id ?? "loose")) setOver(lane.id ?? "loose");
		if (!types.includes(BLOCK)) return;
		// A card carried onto a folded day opens it.
		const strip = event.target.closest?.("[data-folded]");
		if (strip) {
			unfold(strip.dataset.date);
			if (carried.current) carried.current.holdEdge = true;
			return;
		}
		const spot = spotAt(event, lane);
		const shown = spot && (spot.moved || spot.lane !== (carried.current?.block && carried.current.laneKey)) ? spot : null;
		if (shown?.lane !== ghost?.lane || shown?.day !== ghost?.day || shown?.start !== ghost?.start || shown?.problem !== ghost?.problem) setGhost(shown);
		// At the board's sides the carried card takes the days along, to reach another day.
		const el = scroller.current;
		const box = el.getBoundingClientRect();
		const atRight = event.clientX > box.right - EDGE_PX;
		const atLeft = event.clientX < box.left + LABEL + EDGE_PX && event.clientX > box.left + LABEL;
		// A day just opened under the hand stays put until the hand leaves the edge, so the card can land on it.
		if (carried.current?.holdEdge) {
			if (atRight || atLeft) return;
			carried.current.holdEdge = false;
		}
		if (atRight) el.scrollLeft += EDGE_STEP;
		else if (atLeft) el.scrollLeft -= EDGE_STEP;
	};

	// Click and drag on the empty body pans it sideways (a mouse; touch and trackpads scroll on their own).
	const onPointerDown = (event) => {
		place.current.aim = null;
		// A clash's popover sits in a portal, but its events still bubble here through React.
		if (!event.currentTarget.contains(event.target)) return;
		if (event.pointerType !== "mouse" || event.button !== 0 || event.target.closest("button, input, a, [draggable='true']")) return;
		pan.current = { x: event.clientX, left: scroller.current.scrollLeft, id: event.pointerId };
		// Held from the press: rows change height with the days in view, and the pointer mustn't fall off the board.
		scroller.current.setPointerCapture(event.pointerId);
	};
	const onPointerMove = (event) => {
		const p = pan.current;
		if (!p || p.id !== event.pointerId) return;
		if (!p.moved && Math.abs(event.clientX - p.x) < 4) return;
		p.moved = true;
		scroller.current.scrollLeft = p.left - (event.clientX - p.x);
	};
	const endPan = () => {
		pan.current = null;
	};

	return (
		<>
			{clashesInView.length > 0 && (
				<div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Suprapuneri">
					<span className="flex shrink-0 items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: STATE.wait }}>
						<TriangleAlert className="size-3.5" aria-hidden />
						{plural(clashesInView.length, "suprapunere", "suprapuneri")}
					</span>
					{clashesInView.map((clash) => (
						<Popover key={clash.key}>
							<PopoverTrigger asChild>
								<button type="button" className="h-7 shrink-0 rounded-full border px-2.5 text-xs font-medium tabular-nums transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
									{clash.laneName} · {week ? `${sentence(fmtDate(clash.day, "EEE"))} ` : ""}
									{clock(clash.start)}–{clock(clash.end)}
								</button>
							</PopoverTrigger>
							<PopoverContent align="start" className="max-h-(--radix-popover-content-available-height) w-80 overflow-y-auto p-3">
								{clashCard(clash)}
							</PopoverContent>
						</Popover>
					))}
				</div>
			)}
		<div
			ref={scroller}
			onPointerDown={onPointerDown}
			onPointerMove={onPointerMove}
			onPointerUp={endPan}
			onScroll={onScroll}
			onWheel={() => (place.current.aim = null)}
			onDragLeave={(event) => {
				if (!event.currentTarget.contains(event.relatedTarget)) setGhost(null);
			}}
			onPointerCancel={endPan}
			className="overflow-x-auto overscroll-x-contain rounded-xl border bg-card select-none [scrollbar-width:thin]"
		>
			<div
				className="grid cursor-grab grid-cols-[124px_minmax(0,1fr)] active:cursor-grabbing"
				style={{ width: LABEL + offsets.at(-1) }}
			>
				<div className="sticky left-0 z-20 flex items-center bg-card px-3.5 text-[11px] font-medium text-muted-foreground tabular-nums" aria-live="polite">
					{inView}
				</div>
				<div className="flex">
					{days.map((d, i) => widths[i] === FOLD ? (
						<button key={d} type="button" data-day onClick={() => unfold(d)} aria-label={`Arată ${fmtDate(d, "EEEE, d MMMM")} (închis)`} title="Închis. Apasă ca să vezi ziua" className="flex h-12 shrink-0 flex-col items-center justify-center border-l bg-foreground/[0.05] text-[10.5px] leading-tight font-semibold text-muted-foreground tabular-nums transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset" style={{ width: FOLD }}>
							<span>{sentence(fmtDate(d, "EEE")).replace(".", "").slice(0, 3)}</span>
							<span>{fmtDate(d, "d")}</span>
						</button>
					) : (
						<div key={d} data-day className={cn("relative h-12 shrink-0 border-l", d === today && "bg-accent/40")} style={{ width: widths[i] }}>
							{offHours(d).map(([a, b]) => (
								<span key={a} aria-hidden className="pointer-events-none absolute inset-y-0 bg-foreground/[0.05]" style={{ left: `${((a - from) / total) * 100}%`, width: `${((b - a) / total) * 100}%` }} />
							))}
							<span className={cn("sticky left-[132px] z-10 inline-flex items-center gap-1 px-1.5 pt-1 text-[11.5px] font-semibold", d !== today && "text-muted-foreground")}>
									{sentence(fmtDate(d, "EEE, d MMM"))}
									{unfolded.has(d) && !busy.has(d) && d !== today && openDays.length > 0 && !isOpenDay(d, shopHours) && (
										<button type="button" onClick={() => fold(d)} aria-label={`Restrânge ${fmtDate(d, "EEEE, d MMMM")}`} title="Restrânge ziua" className="flex size-4 items-center justify-center rounded-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
											<ChevronsRightLeft className="size-3" aria-hidden />
										</button>
									)}
								</span>
							{hours.map((m, i) => (
								<span key={m} className={cn("absolute bottom-1 text-[11px] text-muted-foreground tabular-nums", i === 0 ? "pl-1.5" : m === to ? "-translate-x-full pr-1.5" : "-translate-x-1/2")} style={{ left: `${((m - from) / total) * 100}%` }}>
									{`${Math.floor(m / 60)}:00`}
								</span>
							))}
						</div>
					))}
				</div>
				{lanes.map((lane) => {
					const key = lane.id ?? "loose";
					return (
						<div key={key} className="contents">
							<div
								onDragOver={dragOver(lane)}
								onDragLeave={() => setOver((current) => (current === key ? null : current))}
								onDrop={dropOn(lane)}
								className={cn("sticky left-0 z-20 flex min-h-16 cursor-default items-center gap-0.5 border-t bg-card pr-2 pl-1 text-[13px] font-medium", over === key && "bg-accent")}
							>
								{lane.id ? (
									<>
										<span
											draggable
											onDragStart={(event) => {
												event.dataTransfer.setData(LANE, lane.id);
												event.dataTransfer.effectAllowed = "move";
											}}
											aria-label={`Mută rândul ${lane.name}`}
											title="Trage ca să schimbi ordinea"
											className="flex h-8 w-5 shrink-0 cursor-grab items-center justify-center text-muted-foreground/60 hover:text-foreground active:cursor-grabbing"
										>
											<GripVertical className="size-4" aria-hidden />
										</span>
										<InlineText value={lane.name} label={`Numele (${kind.one})`} autoEdit={fresh === lane.id} onSave={(name) => rename(lane, name)} className="min-w-0 text-[13px]" />
									</>
								) : (
									<span className="truncate pl-1.5 text-muted-foreground">{lane.name}</span>
								)}
							</div>
							<div
								onDragOver={dragOver(lane)}
								onDragLeave={() => setOver((current) => (current === key ? null : current))}
								onDrop={dropOn(lane)}
								className={cn("flex border-t transition-[height,background-color] duration-200 motion-reduce:transition-none", over === key && "bg-accent/60")}
								style={{ height: rowHeight(levelsOf(lane)) }}
							>
								{days.map((d, i) => widths[i] === FOLD ? (
									<div key={d} data-track data-folded data-date={d} aria-hidden className="h-full shrink-0 border-l bg-foreground/[0.05]" style={{ width: FOLD }} />
								) : (
									<div
										key={d}
										data-track
										data-date={d}
										className="relative h-full shrink-0 overflow-clip border-l"
										style={{ width: widths[i], backgroundImage: `repeating-linear-gradient(to right, transparent 0, transparent calc(${(tick / total) * 100}% - 1px), var(--border) calc(${(tick / total) * 100}% - 1px), var(--border) ${(tick / total) * 100}%)` }}
									>
										{offHours(d).map(([a, b]) => (
											<span key={a} aria-hidden className="pointer-events-none absolute inset-y-0 bg-foreground/[0.05]" style={{ left: `${((a - from) / total) * 100}%`, width: `${((b - a) / total) * 100}%` }} />
										))}
										{(clashesByDay.get(d) ?? []).filter((clash) => clash.laneId === lane.id).flatMap((clash) => clash.shared.map(([a, b]) => (
											<span
												key={`${clash.key}:${a}`}
												aria-hidden
												className="pointer-events-none absolute inset-y-0"
												style={{ left: `${((a - from) / total) * 100}%`, width: `${((b - a) / total) * 100}%`, background: `repeating-linear-gradient(135deg, color-mix(in srgb, ${STATE.wait} 24%, transparent) 0 4px, transparent 4px 8px)` }}
											/>
										)))}
										{(lane.days[d] ?? []).map((block) => (
											<Block key={block.key} clashing={(clashesByDay.get(d) ?? []).some((clash) => clash.laneId === lane.id && clash.blocks.some((b) => b.key === block.key))} block={block} lane={lane} day={d} compact={week} vehicle={vehicles[block.order?.vehicleId ?? block.appointment?.vehicleId]} from={from} to={to} total={total} onStretch={stretch} onCarry={carry} onCarryEnd={endCarry} />
										))}
										{(clashesByDay.get(d) ?? []).filter((clash) => clash.laneId === lane.id).map((clash) => (
											<Popover key={clash.key}>
												<PopoverTrigger asChild>
													<button
														type="button"
														aria-label={`Suprapunere pe ${clash.laneName}, ${clock(clash.start)}–${clock(clash.end)}`}
														className="absolute z-20 flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-white shadow-sm ring-2 ring-card focus-visible:ring-ring focus-visible:outline-none"
														style={{ background: STATE.wait, top: PAD + CARD + GAP / 2, left: `${((clash.shared[0][0] + clash.shared[0][1]) / 2 - from) / total * 100}%` }}
													>
														<TriangleAlert className="size-3.5" aria-hidden />
													</button>
												</PopoverTrigger>
												<PopoverContent className="max-h-(--radix-popover-content-available-height) w-80 overflow-y-auto p-3">{clashCard(clash)}</PopoverContent>
											</Popover>
										))}
										{ghost?.lane === key && ghost.day === d && (
											<span
												aria-hidden
												data-ghost
												className="pointer-events-none absolute z-30 flex items-center gap-1 overflow-visible rounded-[7px] border-2 bg-accent/70 px-1.5 text-[11px] font-semibold whitespace-nowrap tabular-nums"
												style={{ top: PAD, height: CARD, borderColor: ghost.problem ? STATE.late : ghost.closedDay || ghost.afterHours ? STATE.wait : "var(--ring)", left: `calc(${((ghost.start - from) / total) * 100}% + 2px)`, width: `calc(${(Math.min(ghost.minutes, to - ghost.start) / total) * 100}% - 4px)` }}
											>
												{`${clock(ghost.start)}–${clock(ghost.start + ghost.minutes)}`}
												{ghost.problem ? <span style={{ color: STATE.late }}>· {MOVE_PROBLEM[ghost.problem][1]}</span> : ghost.closedDay ? <span style={{ color: STATE.wait }}>· zi închisă</span> : ghost.afterHours ? <span style={{ color: STATE.wait }}>· în afara programului</span> : null}
											</span>
										)}
										{d === today && nowAt >= 0 && nowAt <= 100 && <span aria-hidden className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-[#ff3b30]" style={{ left: `${nowAt}%` }} />}
									</div>
								))}
							</div>
						</div>
					);
				})}
				<div className="sticky left-0 z-20 border-t bg-card p-1.5">
					<button type="button" onClick={add} className="flex h-9 w-full items-center gap-1.5 rounded-full px-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
						<Plus className="size-4" aria-hidden /> {by === "staff" ? "Mecanic" : "Elevator"}
					</button>
				</div>
				<div className="border-t" />
			</div>
		</div>
		</>
	);
}

const FIX_ICON = { row: ArrowLeftRight, row_time: ArrowLeftRight, later: ArrowRight, earlier: ArrowLeft, shorten: Scissors, day: CalendarDays };

function fixText(fix) {
	const hours = `${clock(fix.start ?? 0)}–${clock(fix.end ?? 0)}`;
	if (fix.type === "row") return { title: `Mută pe ${fix.laneName}`, hint: "aceeași oră" };
	if (fix.type === "row_time") return { title: `${fix.laneName}, ${hours}`, hint: "alt rând, cea mai apropiată oră" };
	if (fix.type === "later") return { title: `Mai târziu, ${hours}`, hint: "același rând" };
	if (fix.type === "earlier") return { title: `Mai devreme, ${hours}`, hint: "același rând" };
	if (fix.type === "shorten") return { title: `Scurtează la ${hours}`, hint: `cu ${fix.saved} min` };
	return { title: `${sentence(fmtDate(fix.day, "EEE, d MMM"))}, ${clock(fix.start)}`, hint: "următoarea zi cu loc" };
}

/** One overlap: who is in it, and for each car that can give way, the ways out (the best one marked). */
function ClashCard({ clash, vehicles, onFix }) {
	const [picked, setPicked] = useState(null);
	const carOf = (block) => vehicles[block.order?.vehicleId ?? block.appointment?.vehicleId];
	const nameOf = (block) => carName(carOf(block)) || block.appointment?.title || jobHeadline(block.order);
	const openBlock = (block) => (block.order ? openSheet("work-order-view", { id: block.order.id }) : openSheet("appointment-view", { id: block.appointment.id }));
	const option = clash.options.find((o) => o.block.key === picked) ?? clash.options[0];
	return (
		<div className="space-y-2.5">
			<div>
				<p className="text-[13px] font-semibold">Suprapunere pe {clash.laneName}</p>
				<p className="text-xs text-muted-foreground tabular-nums">
					{sentence(fmtDate(clash.day, "EEE, d MMM"))} · {clock(clash.start)}–{clock(clash.end)}
				</p>
			</div>
			<div className="-mx-1">
				{clash.blocks.map((block) => (
					<button key={block.key} type="button" onClick={() => openBlock(block)} className="flex min-h-9 w-full items-center gap-2 rounded-md px-1 text-left text-xs hover:bg-accent">
						<MakeTile make={carOf(block)?.make} size={22} />
						<span className="min-w-0 flex-1 truncate font-medium">{nameOf(block)}</span>
						<span className="shrink-0 text-muted-foreground tabular-nums">
							{fmtTime(block.start)}–{fmtTime(block.end)}
						</span>
					</button>
				))}
			</div>
			{option ? (
				<div className="space-y-1.5 border-t pt-2.5">
					<p className="text-xs text-muted-foreground">Ce mașină muți?</p>
					{clash.options.length > 1 && (
						<div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Ce mașină muți">
							{clash.options.map((o) => (
								<button key={o.block.key} type="button" role="radio" aria-checked={o === option} onClick={() => setPicked(o.block.key)} className={cn("h-7 max-w-full truncate rounded-full border px-2.5 text-xs font-medium transition-colors", o === option ? "border-foreground bg-foreground text-background" : "hover:bg-accent")}>
									{nameOf(o.block)}
								</button>
							))}
						</div>
					)}
					{clash.options.length === 1 && <p className="truncate text-xs font-medium">{nameOf(option.block)}</p>}
					<div className="space-y-1">
						{option.fixes.map((fix, index) => {
							const { title, hint } = fixText(fix);
							const Icon = FIX_ICON[fix.type];
							return (
								<button key={`${fix.type}:${fix.laneId ?? fix.day}:${fix.start ?? ""}`} type="button" onClick={() => onFix(option, fix)} className="flex min-h-11 w-full items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-left transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
									<Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
									<span className="min-w-0 flex-1">
										<span className="block truncate text-[13px] font-medium tabular-nums">{title}</span>
										<span className="block truncate text-[11px] text-muted-foreground">{hint}</span>
									</span>
									{index === 0 && option === clash.options[0] && <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[10.5px] font-semibold">Recomandat</span>}
								</button>
							);
						})}
					</div>
				</div>
			) : (
				<p className="border-t pt-2.5 text-xs text-muted-foreground">Nu e loc liber în zilele vizibile; deschide o mașină ca să o reorganizezi.</p>
			)}
		</div>
	);
}

function Block({ clashing, block, lane, day, compact, vehicle, from, to, total, onStretch, onCarry, onCarryEnd }) {
	const [lifted, setLifted] = useState(false); // being carried: its place stays, faded
	const [draft, setDraft] = useState(null); // { start, end } in minutes while an end is dragged
	const grab = useRef(null);
	const quiet = useRef(false); // the click that ends a stretch does not open the card
	const closed = block.order && ["delivered", "cancelled"].includes(block.order.status);
	// A stretch of work over midnight is drawn to the day's edge on each day, and isn't stretched from here.
	const entry = block.kind === "work" ? block.order.timeLog?.find((e) => e.id === block.entryId) : null;
	const startsHere = !entry || dayOfInstant(entry.start) === day;
	const endsHere = dayOfInstant(block.end) === day;
	const canStart = block.kind === "booking" ? canReschedule(block.appointment) : Boolean(block.entryId) && !closed && startsHere && endsHere;
	const canEnd = canStart && !(block.kind === "work" && block.running);
	const startMin = draft?.start ?? (startsHere ? minuteOf(block.start) : from);
	const endMin = draft?.end ?? (endsHere ? Math.max(minuteOf(block.end), startMin + 1) : to);
	const pct = (m) => Math.min(100, Math.max(0, ((m - from) / total) * 100));
	const left = pct(startMin);
	const width = Math.max(4, pct(endMin) - left);
	const title = block.appointment ? [carName(vehicle), block.appointment.title].filter(Boolean).join(" · ") : jobHeadline(block.order);
	const when = draft ? `${clock(draft.start)}–${clock(draft.end)}` : block.running ? "în lucru acum" : `${fmtTime(block.start)}–${fmtTime(block.end)}`;
	const detail = [vehicle?.plate && formatPlate(vehicle.plate), when].filter(Boolean).join(" · ");
	const open = () => {
		if (quiet.current) return;
		if (block.order) openSheet("work-order-view", { id: block.order.id });
		else openSheet("appointment-view", { id: block.appointment.id });
	};

	const down = (edge) => (event) => {
		if (event.button !== 0) return;
		event.preventDefault();
		event.stopPropagation();
		const track = event.currentTarget.closest("[data-track]").clientWidth;
		grab.current = { edge, x: event.clientX, start: minuteOf(block.start), end: Math.max(minuteOf(block.end), minuteOf(block.start) + SNAP), track };
		event.currentTarget.setPointerCapture(event.pointerId);
	};
	const move = (event) => {
		const g = grab.current;
		if (!g) return;
		const delta = Math.round((((event.clientX - g.x) / g.track) * total) / SNAP) * SNAP;
		if (g.edge === "start") setDraft({ start: Math.min(Math.max(from, g.start + delta), g.end - SNAP), end: g.end });
		else setDraft({ start: g.start, end: Math.max(Math.min(to, LAST, g.end + delta), g.start + SNAP) });
	};
	const up = () => {
		const g = grab.current;
		grab.current = null;
		if (!g) return;
		quiet.current = true;
		setTimeout(() => (quiet.current = false), 0);
		const next = draft;
		setDraft(null);
		if (next && (next.start !== g.start || next.end !== g.end)) onStretch(block, day, next.start, next.end);
	};
	const handle = (edge) => (
		<span
			aria-hidden
			onPointerDown={down(edge)}
			onPointerMove={move}
			onPointerUp={up}
			onPointerCancel={up}
			onClick={(event) => event.stopPropagation()}
			className={cn("absolute inset-y-0 z-10 w-2 cursor-ew-resize after:absolute after:inset-y-2 after:w-0.5 after:rounded-full after:bg-current after:opacity-0 hover:after:opacity-40", edge === "start" ? "left-0 after:left-0.5" : "right-0 after:right-0.5")}
		/>
	);

	return (
		// Not a <button>: Firefox won't drag one.
		<div
			role="button"
			tabIndex={0}
			onKeyDown={(event) => {
				if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
				event.preventDefault();
				open();
			}}
			draggable={!draft}
			onDragStart={(event) => {
				if (grab.current) return event.preventDefault();
				event.dataTransfer.setData(BLOCK, JSON.stringify({ appointmentId: block.appointment?.id ?? null, workOrderId: block.appointment ? null : block.order?.id, laneId: lane.id }));
				event.dataTransfer.effectAllowed = "move";
				const minutes = Math.max(SNAP, Math.round((Date.parse(block.end) - Date.parse(block.start)) / 60000));
				const box = event.currentTarget.getBoundingClientRect();
				const cell = event.currentTarget.closest("[data-track]").getBoundingClientRect();
				onCarry({ block, day, laneKey: lane.id ?? "loose", offset: event.clientX - box.left, minutes, startMinute: startMin, grabMinute: from + ((event.clientX - cell.left) / cell.width) * total });
				requestAnimationFrame(() => setLifted(true));
			}}
			onDragEnd={() => {
				setLifted(false);
				onCarryEnd();
			}}
			onClick={open}
			aria-label={`${title}, ${detail}`}
			title={compact ? `${title}, ${detail}` : canStart ? "Trage ca să o muți; trage de capete ca să schimbi ora" : "Trage pe alt rând ca să o muți"}
			className={cn("@container absolute flex min-w-0 cursor-pointer items-center overflow-clip rounded-[7px] text-left text-xs active:cursor-grabbing", compact ? "px-0.5" : "px-2", block.planned && "border border-dashed border-foreground/25", draft && "z-20 ring-2 ring-ring", lifted && "opacity-40")}
			style={{
				top: PAD + (block.level ?? 0) * (CARD + GAP),
				height: CARD,
				left: `calc(${left}% + 2px)`,
				width: `calc(${width}% - 4px)`,
				// Planned: one grey dashed outline for every car; on the lift: the car's cover, as the Lucrări cards.
				...(block.planned ? {} : { background: makeCover(vehicle?.make), color: makeInk(vehicle?.make) }),
				...(clashing ? { boxShadow: `inset 0 0 0 2px ${STATE.wait}` } : {}),
			}}
		>
			{canStart && handle("start")}
			{/* Sticky past the rows' names: a card half under them still shows its car. A narrow card shows the logo only. */}
			<span className="sticky left-[132px] flex w-fit max-w-[min(100%,16rem)] min-w-0 items-center gap-2 @max-[76px]:mx-auto">
				<span className="shrink-0 @max-[18px]:hidden">
					<MakeTile make={vehicle?.make} size={compact ? 18 : 22} reverse={!block.planned} />
				</span>
				<span className="min-w-0 @max-[76px]:hidden">
					<span className="block truncate font-semibold">{title}</span>
					<span className={cn("block truncate tabular-nums", block.planned ? "text-muted-foreground" : "opacity-75")}>
						{detail}
					</span>
				</span>
			</span>
			{canEnd && handle("end")}
		</div>
	);
}
