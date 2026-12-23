"use client";

import { useEffect, useRef, useState } from "react";
import { canReschedule } from "@/domain/appointment";
import { dayLoad, isOpenDay } from "@/domain/calendar";
import { fmtDate, fmtHours, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DRAG_SLOP_PX } from "@/features/dashboard/timeline-drag";
import { EventStamp } from "./event-card";

const STAMP_PX = 34; // a booking's logo and the gap after it
const DAY_PX = 42; // the day's number and the cell's padding
const ROW_MIN = 80;
const HEAD_PX = 38;
const CLICK_QUIET_MS = 350;

/** Dragging a booking to another day of the month (mouse). → the chip held ({ id, x, y, day }) and the grid's handlers. */
function useChipDrag({ find, onStart, onMove }) {
	const [held, setHeld] = useState(null);
	const press = useRef(null);
	const quiet = useRef(false);

	const finish = (save) => {
		const p = press.current;
		press.current = null;
		if (!p?.active) return;
		setTimeout(() => (quiet.current = false), CLICK_QUIET_MS);
		setHeld(null);
		if (save && p.day && p.day !== p.from) onMove(find(p.id), p.day);
	};

	const dragging = Boolean(held);
	useEffect(() => {
		if (!dragging) return undefined;
		const onKey = (event) => {
			if (event.key !== "Escape") return;
			event.preventDefault();
			event.stopPropagation();
			press.current = null;
			setHeld(null);
			setTimeout(() => (quiet.current = false), CLICK_QUIET_MS);
		};
		window.addEventListener("keydown", onKey, true);
		return () => window.removeEventListener("keydown", onKey, true);
	}, [dragging]);

	const handlers = {
		onPointerDown: (event) => {
			const chip = event.target.closest("[data-appt]");
			if (!chip || event.pointerType !== "mouse" || event.button !== 0) return;
			const booking = find(chip.dataset.appt);
			if (!booking || !canReschedule(booking)) return;
			press.current = { id: booking.id, from: chip.closest("[data-day]").dataset.day, x: event.clientX, y: event.clientY, active: false, day: null };
		},
		onPointerMove: (event) => {
			const p = press.current;
			if (!p) return;
			if (!p.active) {
				if (Math.hypot(event.clientX - p.x, event.clientY - p.y) <= DRAG_SLOP_PX) return;
				p.active = true;
				quiet.current = true;
				event.currentTarget.setPointerCapture(event.pointerId);
				onStart?.();
			}
			p.day = document
				.elementsFromPoint(event.clientX, event.clientY)
				.find((el) => el.dataset?.day)?.dataset.day;
			setHeld({ id: p.id, x: event.clientX, y: event.clientY, day: p.day, from: p.from });
		},
		onPointerUp: () => finish(true),
		onPointerCancel: () => finish(false),
		onClickCapture: (event) => {
			if (!quiet.current) return;
			quiet.current = false;
			event.stopPropagation();
			event.preventDefault();
		},
	};
	return { held, handlers };
}

/**
 * A month, a row per week (`weeks`, src/domain/calendar.js monthWeeks): each day's bookings as their cars' logos, as
 * many as fit, and how many more there are; beside its number, the hours they take. The number and "+N" open the day; free room in a
 * day books that day; a booking is dragged to another day and keeps its hour.
 */
export function MonthGrid({ month, weeks, today, hours, bookingsOf, looks, lookups, selectedId, find, onOpen, onPickDay, onCreate, onMove, onDragStart, label }) {
	const box = useRef(null);
	const [size, setSize] = useState({ width: 0, height: 0 });
	useEffect(() => {
		const el = box.current;
		const watch = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }));
		watch.observe(el);
		return () => watch.disconnect();
	}, []);
	const { held, handlers } = useChipDrag({ find, onStart: onDragStart, onMove });

	const columns = weeks[0].length;
	const template = `repeat(${columns}, minmax(0, 1fr))`;
	const rowPx = Math.max(ROW_MIN, (size.height - HEAD_PX) / weeks.length);
	const across = Math.max(1, Math.floor((size.width / columns - 20 + 6) / STAMP_PX));
	const fit = across * Math.max(1, Math.floor((rowPx - DAY_PX + 6) / STAMP_PX));
	const lifted = held ? find(held.id) : null;

	return (
		<div ref={box} role="group" aria-label={label} data-month-grid className={cn("relative h-full min-h-0 overflow-auto overscroll-contain", held && "cursor-grabbing select-none")} {...handlers}>
			{size.height > 0 && (
				<>
					<div className="sticky top-0 z-10 grid border-b bg-card" style={{ height: HEAD_PX, gridTemplateColumns: template }}>
						{weeks[0].map((day, i) => (
							<div key={day} className={cn("flex min-w-0 items-center px-3 text-[13px] font-semibold", i > 0 && "border-l")}>
								<p className="truncate first-letter:uppercase">{fmtDate(day, "EEEE")}</p>
							</div>
						))}
					</div>
					<div className="grid" style={{ gridTemplateColumns: template, gridAutoRows: rowPx }}>
						{weeks.flat().map((day, i) => {
							const list = bookingsOf(day);
							const shown = list.length > fit ? list.slice(0, Math.max(0, fit - 1)) : [...list];
							// The booking a link or the search points at takes the last place rather than being one of the "+N".
							const pointed = list.find((a) => a.id === selectedId);
							if (pointed && shown.length && !shown.includes(pointed)) shown[shown.length - 1] = pointed;
							const more = list.length - shown.length;
							const { minutes } = dayLoad(list, { day, hours });
							const outside = day.slice(0, 7) !== month;
							const over = held && held.day === day && held.from !== day;
							return (
								<div
									key={day}
									data-day={day}
									onClick={(event) => event.target === event.currentTarget && onCreate(day)}
									className={cn(
										"flex min-w-0 cursor-default flex-col gap-1 overflow-hidden px-2.5 pt-1.5 pb-1 transition-colors",
										i % columns > 0 && "border-l",
										i >= columns && "border-t",
										!isOpenDay(day, hours) && "bg-muted/60",
										over && "bg-accent ring-2 ring-foreground/40 ring-inset",
									)}
								>
									<button
										type="button"
										onClick={() => onPickDay(day)}
										title="Deschide ziua"
										aria-label={`${fmtDate(day, "EEEE, d MMMM")}, ${plural(list.length, "programare", "programări")}. Deschide ziua`}
										className={cn("group flex h-7 w-full shrink-0 items-center justify-between rounded-md text-left tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring", outside && "opacity-45")}
									>
										<span className={cn("text-[13.5px] font-semibold group-hover:underline", day === today && "border-b-2 border-foreground")}>{day.endsWith("-01") ? fmtDate(day, "d MMM") : Number(day.slice(8))}</span>
										{minutes > 0 && <span className="text-xs text-muted-foreground">{fmtHours(Math.round(minutes / 6) / 10)}</span>}
									</button>
									<div className={cn("pointer-events-none flex min-w-0 flex-wrap gap-1.5 [&>*]:pointer-events-auto", outside && "opacity-55")}>
										{shown.map((a) => (
											<EventStamp key={a.id} appointment={a} look={looks.get(a.id)} lookups={lookups} selected={a.id === selectedId} dragging={held?.id === a.id} onOpen={onOpen} />
										))}
										{more > 0 && (
											<button type="button" onClick={() => onPickDay(day)} aria-label={`încă ${more}`} className="h-7 rounded-md px-1 text-xs font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
												+{more}
											</button>
										)}
									</div>
								</div>
							);
						})}
					</div>
				</>
			)}
			{lifted && <EventStamp appointment={lifted} look={looks.get(lifted.id)} lookups={lookups} lifted style={{ left: held.x + 6, top: held.y + 6 }} />}
		</div>
	);
}
