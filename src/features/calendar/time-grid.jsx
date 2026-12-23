"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { STATE } from "@/lib/colors";
import { cn } from "@/lib/utils";
import { canReschedule } from "@/domain/appointment";
import { EventCard } from "./event-card";
import { shownHours, slotAt } from "./grid-maths";
import { useGridDrag } from "./use-grid-drag";
import { hhmm, hourLabel } from "./utils";

const SLOT_MIN = 30; // a click on free time lands on the half hour (a drag, on the quarter)

/**
 * The hours of the calendar, top to bottom, with a column per day (Săptămână) or per mechanic or lift (Zi). The whole
 * working day fits the height it has; where it cannot (`minHour` px an hour), it scrolls under its header. A column is
 * never narrower than `minColumn`: with many of them it scrolls sideways, the hours staying in place.
 *
 *   columns     [{ key, day, today, closed, events }], `events` from useAgenda's place()
 *   shop        { open, close } in minutes; the time outside it is shaded
 *   renderHead  (column, width) → what is at the column's top
 *   revealId    a booking a link or the search points at: scrolled into view
 *   onOpen(appointment, card) · onCreate({ column, start, end }) · onMove(appointment, { column, start, end })
 *
 * Free time makes a booking: a click (of `slot` minutes), or a drag over the time it takes. A finger taps once to mark
 * the place and once more to book it.
 */
export function TimeGrid({ columns, shop, slot, looks, lookups, nowMinute, selectedId, revealId, who = false, gutter = 52, head = 64, spare = 10, minHour = 48, minColumn = 0, renderHead, onOpen, onCreate, onMove, onDragStart, label }) {
	const scroller = useRef(null);
	const body = useRef(null);
	const [size, setSize] = useState(null);

	useEffect(() => {
		const el = scroller.current;
		const watch = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }));
		watch.observe(el);
		return () => watch.disconnect();
	}, []);

	// The shop's hours with one more on each side where it fits; just the shop's hours where it does not.
	const spans = columns.flatMap((column) => column.events);
	const room = Math.max(0, (size?.height ?? 0) - head);
	const roomy = shownHours(shop, spans, 60);
	const hours = room / ((roomy.end - roomy.start) / 60) >= minHour ? roomy : shownHours(shop, spans);
	const hourPx = Math.max(minHour, room / ((hours.end - hours.start) / 60));
	const width = Math.max(minColumn, ((size?.width ?? 0) - gutter) / columns.length);
	const yOf = (minute) => Math.round(((minute - hours.start) / 60) * hourPx);
	const height = yOf(hours.end);

	const find = (id) => {
		for (let column = 0; column < columns.length; column++) {
			const event = columns[column].events.find((e) => e.appointment.id === id);
			if (event) return canReschedule(event.appointment) ? { ...event, column } : null;
		}
		return null;
	};
	const { drag, handlers } = useGridDrag({ scroller, body, geometry: { hours, hourPx, gutter, head, count: columns.length }, find, onStart: onDragStart, onCreate, onMove });

	// Where it scrolls, it opens on now (or on the first booking), with an hour before it.
	const measured = size != null;
	const opensAt = columns.some((column) => column.today) && nowMinute != null ? nowMinute : (spans.reduce((first, e) => Math.min(first, e.start), Infinity) ?? shop.open);
	const opened = useRef(false);
	useLayoutEffect(() => {
		if (!measured || opened.current) return;
		opened.current = true;
		if (Number.isFinite(opensAt)) scroller.current.scrollTop = Math.max(0, yOf(opensAt) - hourPx);
	});

	useEffect(() => {
		if (measured && revealId) scroller.current.querySelector(`[data-appt="${revealId}"]`)?.scrollIntoView({ block: "center", inline: "center" });
	}, [measured, revealId]);

	const marks = Array.from({ length: (hours.end - hours.start) / 60 }, (_, i) => hours.start + i * 60);
	const nowShown = nowMinute != null && nowMinute >= hours.start && nowMinute <= hours.end && columns.some((column) => column.today);
	const firstToday = columns.findIndex((column) => column.today);
	const held = drag && drag.kind !== "create" ? find(drag.id) : null;
	const shade = (from, to) => to > from && { top: yOf(from), height: yOf(to) - yOf(from) };
	const closedHours = [shade(hours.start, Math.max(shop.open, hours.start)), shade(Math.min(shop.close, hours.end), hours.end)].filter(Boolean);

	return (
		<div ref={scroller} role="group" aria-label={label} data-time-grid className={cn("relative h-full min-h-0 overflow-auto overscroll-contain [touch-action:pan-x_pan-y]", drag && "cursor-grabbing select-none")} {...handlers}>
			{size && (
				<div style={{ width: gutter + width * columns.length }}>
					<div className="sticky top-0 z-20 flex border-b bg-card" style={{ height: head }}>
						<div className="sticky left-0 z-10 shrink-0 bg-card" style={{ width: gutter }} />
						{columns.map((column) => (
							<div key={column.key} className="min-w-0 shrink-0 border-l" style={{ width }}>
								{renderHead(column, width)}
							</div>
						))}
					</div>
					<div ref={body} className="relative flex" style={{ height }}>
						<div aria-hidden className="sticky left-0 z-10 shrink-0 bg-card" style={{ width: gutter }}>
							{marks.map((minute) => (
								<span
									key={minute}
									className={cn("absolute right-2 text-[11px] leading-none text-muted-foreground tabular-nums", nowShown && Math.abs(yOf(nowMinute) - yOf(minute) - 10) < 15 && "opacity-0")}
									style={{ top: yOf(minute) + 5 }}
								>
									{hourLabel(minute)}
								</span>
							))}
							{nowShown && (
								<span className="absolute right-1 -translate-y-1/2 rounded-full px-[5px] text-[11px] leading-[17px] font-semibold text-white tabular-nums" style={{ top: yOf(nowMinute), background: STATE.late }}>
									{hhmm(nowMinute)}
								</span>
							)}
						</div>
						<div className="relative shrink-0" style={{ width: width * columns.length }}>
							{/* The hours, the time the shop is closed, the columns. */}
							<div aria-hidden className="pointer-events-none absolute inset-0">
								{closedHours.map((style) => (
									<div key={style.top} className="absolute inset-x-0 bg-muted/60" style={style} />
								))}
								{columns.map((column, i) => (
									<div key={column.key} className={cn("absolute inset-y-0 border-l", column.closed && "bg-muted/60")} style={{ left: i * width, width }} />
								))}
								{marks.map((minute, i) => (
									<div key={minute}>
										{i > 0 && <div className="absolute inset-x-0 border-t" style={{ top: yOf(minute) }} />}
										<div className="absolute inset-x-0 border-t border-border/40" style={{ top: yOf(minute + 30) }} />
									</div>
								))}
								{/* Now: firm in today's free time, faint across the other days; over the cards it is thin (below). */}
								{nowShown && (
									<div className="absolute inset-x-0" style={{ top: yOf(nowMinute), "--now": STATE.late }}>
										<div className="absolute inset-x-0 h-px -translate-y-1/2 bg-(--now) opacity-30" />
										{columns.map((column, i) => column.today && <div key={column.key} className="absolute h-0.5 -translate-y-1/2 bg-(--now)" style={{ left: i * width, width }} />)}
									</div>
								)}
							</div>

							{onCreate && <FreeTime columns={columns} width={width} spare={spare} hours={hours} hourPx={hourPx} slot={slot} idle={!drag} onCreate={onCreate} />}

							{columns.map((column, i) =>
								column.events.map((event) => {
									const lane = (width - 2 - spare) / event.lanes;
									const top = yOf(event.start) + 1;
									const { id } = event.appointment;
									return (
										<EventCard
											key={id}
											appointment={event.appointment}
											look={looks.get(id)}
											lookups={lookups}
											left={i * width + 2 + event.lane * lane}
											top={top}
											width={event.span * lane - 2}
											height={yOf(event.end) - 1 - top}
											who={who}
											selected={id === selectedId}
											dragging={held?.appointment.id === id}
											movable={Boolean(onMove) && canReschedule(event.appointment)}
											onOpen={onOpen}
										/>
									);
								}),
							)}

							{nowShown && (
								<div aria-hidden className="pointer-events-none absolute inset-x-0 z-[8]" style={{ top: yOf(nowMinute), "--now": STATE.late }}>
									{columns.map((column, i) => column.today && <div key={column.key} className="absolute h-px -translate-y-1/2 bg-(--now) opacity-55" style={{ left: i * width, width }} />)}
									<div className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-(--now)" style={{ left: firstToday * width }} />
								</div>
							)}

							{held && (
								<EventCard
									appointment={held.appointment}
									look={looks.get(held.appointment.id)}
									lookups={lookups}
									left={drag.column * width + 2}
									top={yOf(drag.start) + 1}
									width={width - spare - 4}
									height={yOf(drag.end) - yOf(drag.start) - 2}
									time={`${hhmm(drag.start)}–${hhmm(drag.end)}`}
									lifted
								/>
							)}
							{drag?.kind === "create" && <Slot left={drag.column * width + 2} top={yOf(drag.start) + 1} width={width - spare - 4} height={yOf(drag.end) - yOf(drag.start) - 2} firm text={`${hhmm(drag.start)}–${hhmm(drag.end)}`} />}
						</div>
					</div>
				</div>
			)}
		</div>
	);
}

/** The place of a booking to come: where the mouse rests, or (`firm`) what is being drawn. */
function Slot({ left, top, width, height, text, firm = false }) {
	return (
		<div
			data-slot-mark
			className={cn(
				"pointer-events-none absolute flex items-start gap-1 overflow-hidden rounded-[6px] border border-dashed px-1.5 pt-0.5 text-[11px] leading-[15px] font-medium tabular-nums",
				firm ? "z-[9] border-foreground/60 bg-foreground/[0.07] text-foreground" : "z-[1] border-foreground/25 bg-foreground/[0.03] text-muted-foreground",
			)}
			style={{ left, top, width, height }}
		>
			<Plus className="mt-px size-3 shrink-0" strokeWidth={2.5} aria-hidden />
			{text}
		</div>
	);
}

/**
 * The free time behind the cards: resting the mouse on it marks the half hour it would book, a click books it. It
 * keeps the mark to itself, so moving the mouse redraws nothing else.
 */
function FreeTime({ columns, width, spare, hours, hourPx, slot, idle, onCreate }) {
	const [mark, setMark] = useState(null); // { column, start }
	const startAt = (event) => slotAt(hours.start + ((event.clientY - event.currentTarget.getBoundingClientRect().top) / hourPx) * 60, hours, SLOT_MIN);
	const point = (event, column) => {
		if (event.pointerType !== "mouse" || event.buttons) return;
		const start = startAt(event);
		setMark((was) => (was && was.column === column && was.start === start ? was : { column, start }));
	};
	const book = (event, column) => {
		const start = startAt(event);
		// A finger has no hover: its first tap shows the place, the second books it.
		if (event.nativeEvent.pointerType === "touch" && !(mark && mark.column === column && mark.start === start)) {
			setMark({ column, start });
			return;
		}
		setMark(null);
		onCreate({ column, start, end: Math.min(start + slot, 24 * 60), click: true });
	};
	const y = (minute) => Math.round(((minute - hours.start) / 60) * hourPx);
	return (
		<>
			{columns.map((column, i) => (
				<div key={column.key} data-col={i} className="absolute inset-y-0" style={{ left: i * width, width }} onPointerMove={(event) => point(event, i)} onPointerLeave={(event) => event.pointerType === "mouse" && setMark(null)} onClick={(event) => book(event, i)} />
			))}
			{mark && idle && mark.column < columns.length && <Slot left={mark.column * width + 2} top={y(mark.start) + 1} width={width - spare - 4} height={y(mark.start + SLOT_MIN) - y(mark.start) - 2} text={hhmm(mark.start)} />}
		</>
	);
}
