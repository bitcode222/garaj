"use client";

import { CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { specialOn, weekRows } from "@/domain/shop-hours";
import { fmtDate, plural } from "@/lib/format";
import { openSheet } from "@/lib/sheets";
import { useSettings, useToday } from "@/lib/store/hooks";
import { cn } from "@/lib/utils";
import { WEEKDAY } from "./hours-sheet";

/** Setări → Program: the week at a glance, how many special days are ahead, and the way to change them. */
export function HoursSummary() {
	const { hours } = useSettings();
	const today = useToday();
	const ahead = (hours.special ?? []).filter(({ to }) => today && to >= today);
	const next = ahead.find((item) => item === specialOn(item.from, hours));
	return (
		<div className="grid gap-4">
			<ul className="grid gap-1.5 text-sm">
				{weekRows(hours).map(({ day, on, open, close }) => (
					<li key={day} className="flex justify-between gap-4">
						<span>{WEEKDAY[day]}</span>
						<span className={cn("tabular-nums", !on && "text-muted-foreground")}>{on ? `${open}–${close}` : "Închis"}</span>
					</li>
				))}
			</ul>
			{next && (
				<p className="text-sm text-muted-foreground">
					{plural(ahead.length, "zi specială urmează", "zile speciale urmează", "de zile speciale urmează")}. Prima: {[fmtDate(next.from, "d MMMM"), next.name].filter(Boolean).join(", ")}.
				</p>
			)}
			<Button type="button" variant="outline" className="justify-self-start" onClick={() => openSheet("hours")}>
				<CalendarClock /> Modifică programul
			</Button>
		</div>
	);
}
