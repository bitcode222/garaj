"use client";

import { useEffect, useRef, useState } from "react";
import { canReschedule } from "@/domain/appointment";
import { isOpenDay } from "@/domain/calendar";
import { fmtDate, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DRAG_SLOP_PX } from "@/features/dashboard/timeline-drag";
import { EventChip } from "./event-card";

const CHIP_PX = 22; // a booking's line and the gap under it
const DAY_PX = 34; // the day's number and the cell's padding
const ROW_MIN = 96;
const HEAD_PX = 32;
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
			press.current = { id: booking.id, from: chip.closest("[data-day]").dataset.day, x: event.clientX, y: event.clientY, width: chip.offsetWidth, active: false, day: null };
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
			setHeld({ id: p.id, x: event.clientX, y: event.clientY, width: p.width, day: p.day, from: p.from });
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
 * A month, a row per week (`weeks`, src/domain/calendar.js monthWeeks): each day's bookings as short lines (the hour
 * and the car), as many as fit, and how many more there are. The day's number and "încă N" open the day; free room in a
 * day books that day; a booking is dragged to another day and keeps its hour.
 */
export function MonthGrid({ month, weeks, today, hours, bookingsOf, looks, lookups, selectedId, find, onOpen, onPickDay, onCreate, onMove, onDragStart, label }) {
	const box = useRef(null);
	const [height, setHeight] = useState(0);
	useEffect(() => {
		const el = box.current;
		const watch = new ResizeObserver(() => setHeight(el.clientHeight));
		watch.observe(el);
		return () => watch.disconnect();
	}, []);
	const { held, handlers } = useChipDrag({ find, onStart: onDragStart, onMove });

	const columns = weeks[0].length;
	const template = `repeat(${columns}, minmax(0, 1fr))`;
	const rowPx = Math.max(ROW_MIN, (height - HEAD_PX) / weeks.length);
	const fit = Math.max(1, Math.floor((rowPx - DAY_PX) / CHIP_PX));
	const lifted = held ? find(held.id) : null;

	return (
		<div ref={box} role="group" aria-label={label} data-month-grid className={cn("relative h-full min-h-0 overflow-auto overscroll-contain", held && "cursor-grabbing select-none")} {...handlers}>
			{height > 0 && (
				<>
					<div className="sticky top-0 z-10 grid border-b bg-card" style={{ height: HEAD_PX, gridTemplateColumns: template }}>
						{weeks[0].map((day, i) => (
							<div key={day} className={cn("flex min-w-0 items-center px-2.5 text-xs font-medium text-muted-foreground", i > 0 && "border-l")}>
								<p className="truncate first-letter:uppercase">{fmtDate(day, "EEEE")}</p>
							</div>
						))}
					</div>
					<div className="grid" style={{ gridTemplateColumns: template, gridAutoRows: rowPx }}>
						{weeks.flat().map((day, i) => {
							const list = bookingsOf(day);
							const shown = list.length > fit ? list.slice(0, Math.max(0, fit - 1)) : [...list];
							// The booking a link or the search points at takes the last line rather than being one of the "încă N".
							const pointed = list.find((a) => a.id === selectedId);
							if (pointed && shown.length && !shown.includes(pointed)) shown[shown.length - 1] = pointed;
							const more = list.length - shown.length;
							const outside = day.slice(0, 7) !== month;
							const over = held && held.day === day && held.from !== day;
							return (
								<div
									key={day}
									data-day={day}
									onClick={(event) => event.target === event.currentTarget && onCreate(day)}
									className={cn(
										"flex min-w-0 cursor-default flex-col gap-0.5 overflow-hidden p-1 transition-colors",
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
										className={cn(
											"flex h-6 min-w-6 shrink-0 items-center justify-center self-start rounded-full px-1 text-[12.5px] font-medium tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring",
											day === today ? "bg-foreground text-background" : outside ? "text-muted-foreground/60 hover:bg-accent" : "hover:bg-accent",
										)}
									>
										{day.endsWith("-01") ? fmtDate(day, "d MMM") : Number(day.slice(8))}
									</button>
									<div className={cn("pointer-events-none flex min-w-0 flex-col gap-0.5 [&>*]:pointer-events-auto", outside && "opacity-55")}>
										{shown.map((a) => (
											<EventChip key={a.id} appointment={a} look={looks.get(a.id)} lookups={lookups} selected={a.id === selectedId} dragging={held?.id === a.id} onOpen={onOpen} />
										))}
										{more > 0 && (
											<button type="button" onClick={() => onPickDay(day)} className="h-5 self-start rounded-[5px] px-1.5 text-left text-[11.5px] font-medium text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
												{shown.length ? `încă ${more}` : plural(more, "programare", "programări")}
											</button>
										)}
									</div>
								</div>
							);
						})}
					</div>
				</>
			)}
			{lifted && <EventChip appointment={lifted} look={looks.get(lifted.id)} lookups={lookups} lifted style={{ left: held.x + 6, top: held.y + 6, width: held.width }} />}
		</div>
	);
}
