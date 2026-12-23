"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { canReschedule } from "@/domain/appointment";
import { STATE } from "@/lib/colors";
import { cn } from "@/lib/utils";
import { EventCard } from "./event-card";
import { shownHours, slotAt } from "./grid-maths";
import { Slot } from "./time-grid";
import { useGridDrag } from "./use-grid-drag";
import { hhmm, hourLabel } from "./utils";

const SLOT_MIN = 30; // a click on free time lands on the half hour (a drag, on the quarter)
const NAME_PX = 158; // the row's name, on the left
const HEAD_PX = 38;
const CARD_PX = 116;
const GAP_PX = 8;
const PAD_PX = 7;
const HOUR_MIN = 84; // an hour is never narrower: below it, the row scrolls sideways

/**
 * A day as on Azi's board: the hours go to the right, a row per mechanic or per lift (`rows`: as TimeGrid's columns).
 * Bookings at the same time stand one under another, so a row grows instead of squeezing them. What can be done with it
 * is TimeGrid's: free time books (a click, or a drag over the time it takes), a card is moved, or stretched by its ends.
 */
export function RowGrid({ rows, shop, slot, looks, lookups, nowMinute, selectedId, revealId, renderHead, onOpen, onCreate, onMove, onDragStart, label }) {
	const scroller = useRef(null);
	const body = useRef(null);
	const [width, setWidth] = useState(0);
	const [mark, setMark] = useState(null); // the free half hour the mouse rests on: { row, start }

	useEffect(() => {
		const el = scroller.current;
		const watch = new ResizeObserver(() => setWidth(el.clientWidth));
		watch.observe(el);
		return () => watch.disconnect();
	}, []);

	const events = rows.flatMap((row) => row.events);
	const hours = shownHours(shop, events);
	const count = (hours.end - hours.start) / 60;
	const hourPx = Math.max(HOUR_MIN, (width - NAME_PX) / count);
	const xOf = (minute) => ((minute - hours.start) / 60) * hourPx;
	const total = Math.floor(count * hourPx);
	const edges = [0];
	for (const row of rows) edges.push(edges.at(-1) + PAD_PX * 2 + Math.max(1, ...row.events.map((e) => e.lane + 1)) * (CARD_PX + GAP_PX) - GAP_PX);

	const find = (id) => {
		for (let column = 0; column < rows.length; column++) {
			const event = rows[column].events.find((e) => e.appointment.id === id);
			if (event) return canReschedule(event.appointment) ? { ...event, column } : null;
		}
		return null;
	};
	const { drag, handlers } = useGridDrag({ scroller, body, geometry: { hours, hourPx, gutter: NAME_PX, head: HEAD_PX, edges, across: true }, find, onStart: onDragStart, onCreate, onMove });

	const today = rows.some((row) => row.today);
	const nowShown = today && nowMinute != null && nowMinute >= hours.start && nowMinute <= hours.end;
	// Where it scrolls sideways, it opens on now, with an hour before it.
	const opened = useRef(false);
	useLayoutEffect(() => {
		if (!width || opened.current) return;
		opened.current = true;
		if (nowShown) scroller.current.scrollLeft = Math.max(0, xOf(nowMinute) - hourPx);
	});
	useEffect(() => {
		if (width > 0 && revealId) scroller.current.querySelector(`[data-appt="${revealId}"]`)?.scrollIntoView({ block: "nearest", inline: "center" });
	}, [width, revealId]);

	const startAt = (event) => slotAt(hours.start + ((event.clientX - event.currentTarget.getBoundingClientRect().left) / hourPx) * 60, hours, SLOT_MIN);
	const point = (event, row) => {
		if (event.pointerType !== "mouse" || event.buttons) return;
		const start = startAt(event);
		setMark((was) => (was && was.row === row && was.start === start ? was : { row, start }));
	};
	const book = (event, row) => {
		const start = startAt(event);
		// A finger has no hover: its first tap shows the place, the second books it.
		if (event.nativeEvent.pointerType === "touch" && !(mark && mark.row === row && mark.start === start)) {
			setMark({ row, start });
			return;
		}
		setMark(null);
		onCreate({ column: row, start, end: Math.min(start + slot, 24 * 60), click: true });
	};

	const marks = Array.from({ length: count }, (_, i) => hours.start + i * 60);
	const held = drag && drag.kind !== "create" ? find(drag.id) : null;
	const place = (event) => ({ left: Math.round(xOf(event.start)) + 2, width: Math.round(xOf(event.end) - xOf(event.start)) - 4 });
	const closed = [
		[hours.start, Math.max(shop.open, hours.start)],
		[Math.min(shop.close, hours.end), hours.end],
	].filter(([from, to]) => to > from);

	return (
		<div ref={scroller} role="group" aria-label={label} data-time-grid="rows" className={cn("relative max-h-full min-h-0 overflow-auto overscroll-contain [touch-action:pan-x_pan-y]", drag && "cursor-grabbing select-none")} {...handlers}>
			{width > 0 && (
				<div style={{ width: NAME_PX + total }}>
					<div aria-hidden className="sticky top-0 z-20 flex border-b bg-card text-xs text-muted-foreground tabular-nums" style={{ height: HEAD_PX }}>
						<div className="sticky left-0 z-10 shrink-0 bg-card" style={{ width: NAME_PX }} />
						<div className="relative" style={{ width: total }}>
							{marks.map((minute, i) => (
								<span key={minute} className={cn("absolute top-1/2 -translate-y-1/2", i > 0 ? "-translate-x-1/2" : "pl-1.5", nowShown && Math.abs(xOf(minute) - xOf(nowMinute)) < 40 && "opacity-0")} style={{ left: xOf(minute) }}>
									{hourLabel(minute)}
								</span>
							))}
							{nowShown && (
								<span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full px-1.5 text-[11px] leading-[18px] font-semibold text-white" style={{ left: xOf(nowMinute), background: STATE.late }}>
									{hhmm(nowMinute)}
								</span>
							)}
						</div>
					</div>
					<div ref={body} className="relative" style={{ height: edges.at(-1) }}>
						{rows.map((row, i) => (
							<div key={row.key} className={cn("absolute inset-x-0 flex", i > 0 && "border-t")} style={{ top: edges[i], height: edges[i + 1] - edges[i] }}>
								<div className="sticky left-0 z-10 shrink-0 border-r bg-card" style={{ width: NAME_PX }}>
									{renderHead(row)}
								</div>
								<div
									data-col={i}
									className={cn("relative h-full shrink-0", row.closed && "bg-muted/60")}
									style={{ width: total, backgroundImage: `repeating-linear-gradient(to right, transparent 0 ${hourPx - 1}px, color-mix(in srgb, var(--foreground) 7%, transparent) ${hourPx - 1}px ${hourPx}px)` }}
									onPointerMove={(event) => event.target === event.currentTarget && point(event, i)}
									onPointerLeave={(event) => event.pointerType === "mouse" && setMark(null)}
									onClick={(event) => event.target === event.currentTarget && book(event, i)}
								/>
							</div>
						))}
						<div className="pointer-events-none absolute inset-y-0" style={{ left: NAME_PX, width: total }}>
							{closed.map(([from, to]) => (
								<div key={from} aria-hidden className="absolute inset-y-0 bg-muted/60" style={{ left: xOf(from), width: xOf(to) - xOf(from) }} />
							))}
							{nowShown && <div aria-hidden className="absolute inset-y-0 w-0.5 -translate-x-1/2" style={{ left: xOf(nowMinute), background: STATE.late }} />}
							{mark && !drag && mark.row < rows.length && <Slot left={xOf(mark.start) + 2} top={edges[mark.row] + PAD_PX} width={xOf(mark.start + SLOT_MIN) - xOf(mark.start) - 4} height={CARD_PX} text={hhmm(mark.start)} />}
						</div>
						<div className="pointer-events-none absolute inset-y-0 [&>button]:pointer-events-auto" style={{ left: NAME_PX, width: total }}>
							{rows.map((row, i) =>
								row.events.map((event) => {
									const { id } = event.appointment;
									return (
										<EventCard
											key={id}
											row
											appointment={event.appointment}
											look={looks.get(id)}
											lookups={lookups}
											{...place(event)}
											top={edges[i] + PAD_PX + event.lane * (CARD_PX + GAP_PX)}
											height={CARD_PX}
											selected={id === selectedId}
											dragging={held?.appointment.id === id}
											movable={canReschedule(event.appointment)}
											onOpen={onOpen}
										/>
									);
								}),
							)}
							{nowShown && <div aria-hidden className="absolute inset-y-0 z-[8] w-0.5 -translate-x-1/2 opacity-35" style={{ left: xOf(nowMinute), background: STATE.late }} />}
							{held && <EventCard row appointment={held.appointment} look={looks.get(held.appointment.id)} lookups={lookups} {...place(drag)} top={edges[drag.column] + PAD_PX} height={CARD_PX} time={`${hhmm(drag.start)}–${hhmm(drag.end)}`} lifted />}
							{drag?.kind === "create" && <Slot {...place(drag)} top={edges[drag.column] + PAD_PX} height={CARD_PX} firm text={`${hhmm(drag.start)}–${hhmm(drag.end)}`} />}
						</div>
					</div>
				</div>
			)}
		</div>
	);
}
