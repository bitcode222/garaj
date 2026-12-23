"use client";

import { useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Plus, SlidersHorizontal } from "lucide-react";
import { IosSegmented } from "@/components/ds/ios";
import { NavIcon, PhoneNavBar } from "@/components/ds/nav-bar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { isOpenDay } from "@/domain/calendar";
import { addDaysISO } from "@/domain/dates";
import { fmtDate, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MiniMonth } from "./mini-month";
import { weekDays } from "./utils";

const LETTERS = ["L", "M", "M", "J", "V", "S", "D"];
const SWIPE_PX = 56;
const SWIPE_START_MS = 300; // a finger that rested longer is holding a booking, not swiping

/** A sideways swipe over an element: `onSwipe(1)` to the left (what comes next), `onSwipe(-1)` to the right. */
function useSwipe(onSwipe) {
	const touch = useRef(null);
	return {
		onTouchStart: (event) => {
			const at = event.touches[0];
			// Columns that scroll sideways keep the gesture for themselves.
			const grid = event.currentTarget.querySelector("[data-time-grid]");
			const scrolls = grid && grid.scrollWidth > grid.clientWidth + 1;
			touch.current = event.touches.length === 1 && !scrolls ? { x: at.clientX, y: at.clientY, time: event.timeStamp, swiping: null } : null;
		},
		onTouchMove: (event) => {
			const t = touch.current;
			if (!t || t.swiping != null) return;
			const dx = Math.abs(event.touches[0].clientX - t.x);
			const dy = Math.abs(event.touches[0].clientY - t.y);
			if (Math.max(dx, dy) > 10) t.swiping = dx > dy * 1.5 && event.timeStamp - t.time < SWIPE_START_MS;
		},
		onTouchEnd: (event) => {
			const t = touch.current;
			touch.current = null;
			if (!t?.swiping) return;
			const dx = event.changedTouches[0].clientX - t.x;
			if (Math.abs(dx) > SWIPE_PX) onSwipe(dx < 0 ? 1 : -1);
		},
	};
}

/**
 * Agendă on a phone: the day's hours, a column per mechanic (tap one's name to see only theirs). Over them the date,
 * which opens the month, and the week as a row of days; a swipe over the week changes the week, over the hours the day.
 */
export function PhoneCalendar({ day, today, hours, count, countOf, onPick, onStep, onCreate, displayMenu, children }) {
	const [monthOpen, setMonthOpen] = useState(false);
	const week = weekDays(day);
	const swipeWeek = useSwipe((direction) => onPick(addDaysISO(day, 7 * direction)));
	const swipeDay = useSwipe(onStep);
	const arrow = "flex size-11 items-center justify-center text-brand active:opacity-60";
	return (
		<div className="flex h-[calc(100dvh-var(--safe-top)-var(--tabbar-h)-var(--safe-bottom))] flex-col">
			<PhoneNavBar
				title="Agendă"
				collapsed
				leading={
					day !== today && (
						<button type="button" onClick={() => onPick(today)} className="h-11 px-1 text-[17px] text-brand active:opacity-60">
							Azi
						</button>
					)
				}
				actions={
					<>
						{displayMenu(
							<NavIcon label="Afișare">
								<SlidersHorizontal />
							</NavIcon>,
						)}
						<NavIcon label="Programare nouă" onClick={onCreate}>
							<Plus />
						</NavIcon>
					</>
				}
			/>
			<div aria-hidden className="h-11 shrink-0" />
			<IosSegmented
				label="Vedere"
				value="calendar"
				className="mx-4 mt-1 shrink-0"
				options={[
					{ value: "list", label: "Listă", href: "/appointments/" },
					{ value: "calendar", label: "Calendar", href: "/calendar/" },
				]}
			/>
			<div className="flex shrink-0 items-center pt-1.5 pl-4">
				<Popover open={monthOpen} onOpenChange={setMonthOpen}>
					<PopoverTrigger asChild>
						<button type="button" className="flex min-h-11 min-w-0 flex-1 flex-col justify-center text-left active:opacity-60" aria-label={`${fmtDate(day, "EEEE, d MMMM yyyy")}. Alege altă zi`}>
							<span className="flex max-w-full items-center gap-1 text-[17px] leading-[22px] font-semibold">
								<span className="truncate first-letter:uppercase">{fmtDate(day, "EEEE, d MMMM")}</span>
								<ChevronDown className="size-4 shrink-0 text-brand" strokeWidth={2.75} aria-hidden />
							</span>
							<span className="text-[13px] leading-[17px] text-muted-foreground tabular-nums">{count ? plural(count, "programare", "programări") : isOpenDay(day, hours) ? "Nicio programare" : "Închis"}</span>
						</button>
					</PopoverTrigger>
					<PopoverContent align="start" aria-label="Alege ziua" className="p-3">
						<div className="p-1.5">
							<MiniMonth
								day={day}
								today={today}
								from={day}
								to={day}
								countOf={countOf}
								onPick={(next) => {
									setMonthOpen(false);
									onPick(next);
								}}
							/>
						</div>
					</PopoverContent>
				</Popover>
				<button type="button" onClick={() => onPick(addDaysISO(day, -7))} aria-label="Săptămâna dinainte" className={arrow}>
					<ChevronLeft className="size-[22px]" strokeWidth={2.5} aria-hidden />
				</button>
				<button type="button" onClick={() => onPick(addDaysISO(day, 7))} aria-label="Săptămâna următoare" className={arrow}>
					<ChevronRight className="size-[22px]" strokeWidth={2.5} aria-hidden />
				</button>
			</div>
			<div className="flex shrink-0 px-2 pt-1 pb-2" {...swipeWeek}>
				{week.map((d, i) => {
					const chosen = d === day;
					const bookings = countOf(d);
					return (
						<button key={d} type="button" onClick={() => onPick(d)} aria-pressed={chosen} aria-label={`${fmtDate(d, "EEEE, d MMMM")}, ${plural(bookings, "programare", "programări")}`} className="flex min-h-11 flex-1 flex-col items-center gap-0.5">
							<span className="text-[11px] font-medium text-muted-foreground">{LETTERS[i]}</span>
							<span
								className={cn(
									"flex size-9 items-center justify-center rounded-full text-[17px] tabular-nums",
									chosen ? (d === today ? "bg-brand font-semibold text-white" : "bg-foreground font-semibold text-background") : d === today ? "font-semibold text-brand" : !isOpenDay(d, hours) && "text-muted-foreground",
								)}
							>
								{Number(d.slice(8))}
							</span>
							<span aria-hidden className={cn("size-[5px] rounded-full", bookings ? "bg-muted-foreground" : "bg-transparent")} />
						</button>
					);
				})}
			</div>
			<div className="min-h-0 flex-1 border-t bg-card" {...swipeDay}>
				{children}
			</div>
		</div>
	);
}
