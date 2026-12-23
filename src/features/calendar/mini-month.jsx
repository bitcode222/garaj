"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addMonthsISO } from "@/domain/dates";
import { fmtDate, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { monthGrid } from "./utils";

const WEEKDAYS = ["L", "M", "M", "J", "V", "S", "D"];

/**
 * A month to jump from, opened by the calendar's title: the days in view (`from`–`to`) as a band, today filled, a dot
 * under a day that has bookings (`countOf(day)`). `onPick` hears the day.
 */
export function MiniMonth({ day, today, from, to, countOf, onPick }) {
	const [month, setMonth] = useState(day.slice(0, 7));
	const step = (direction) => setMonth(addMonthsISO(`${month}-01`, direction).slice(0, 7));
	const name = fmtDate(`${month}-01`, "MMMM yyyy");
	return (
		<div>
			<div className="mb-1 flex items-center">
				<p aria-live="polite" className="flex-1 pl-2 text-sm font-semibold first-letter:uppercase max-md:text-[17px]">
					{name}
				</p>
				<Button variant="ghost" size="icon" className="max-md:size-11" onClick={() => step(-1)} aria-label="Luna anterioară">
					<ChevronLeft />
				</Button>
				<Button variant="ghost" size="icon" className="max-md:size-11" onClick={() => step(1)} aria-label="Luna următoare">
					<ChevronRight />
				</Button>
			</div>
			<div role="group" aria-label={name} className="grid grid-cols-7 text-center text-[12.5px] max-md:text-[17px]">
				{WEEKDAYS.map((letter, i) => (
					<span key={i} aria-hidden className="py-1 text-2xs font-medium text-muted-foreground max-md:text-xs">
						{letter}
					</span>
				))}
				{monthGrid(`${month}-01`).map((d, i) => {
					const count = countOf(d);
					const inView = d >= from && d <= to;
					return (
						<button
							key={d}
							type="button"
							onClick={() => onPick(d)}
							aria-current={d === today ? "date" : undefined}
							aria-label={`${fmtDate(d, "EEEE, d MMMM")}${count ? `, ${plural(count, "programare", "programări")}` : ""}`}
							className={cn(
								"relative flex h-9 items-center justify-center outline-none max-md:h-12 focus-visible:z-[1] focus-visible:ring-2 focus-visible:ring-ring",
								inView && "bg-accent",
								inView && (d === from || i % 7 === 0) && "rounded-l-full",
								inView && (d === to || i % 7 === 6) && "rounded-r-full",
							)}
						>
							<span
								className={cn(
									"flex size-7 items-center justify-center rounded-full tabular-nums transition-colors max-md:size-10",
									d === today ? "bg-foreground font-semibold text-background" : cn("hover:bg-foreground/10", d.slice(0, 7) !== month && "text-muted-foreground/60"),
								)}
							>
								{Number(d.slice(8))}
							</span>
							{count > 0 && <span aria-hidden className={cn("absolute bottom-[3px] size-1 rounded-full", d === today ? "bg-background" : "bg-foreground/40")} />}
						</button>
					);
				})}
			</div>
		</div>
	);
}
