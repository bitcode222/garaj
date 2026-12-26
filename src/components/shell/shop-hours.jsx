"use client";

import { useState } from "react";
import { StatusDot } from "@/components/ds/blocks";
import { Field, Segmented } from "@/components/ds/inputs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { diffDaysISO } from "@/domain/dates";
import { hoursOn, shopStatus, specialOn, timesProblem, weekRows, weekdayHours, weekdayOf, withDay, withWeek } from "@/domain/shop-hours";
import { atMinute } from "@/features/calendar/utils";
import { requestAdmin, useAccess } from "@/lib/access";
import { STATE } from "@/lib/colors";
import { fmtDate } from "@/lib/format";
import { useNowMinute } from "@/lib/hooks";
import { openSheet } from "@/lib/sheets";
import { updateSettings } from "@/lib/store/actions";
import { useIsReady, useSettings, useToday } from "@/lib/store/hooks";
import styles from "./sidebar.module.css";

const EVERY = ["Duminica", "Lunea", "Marțea", "Miercurea", "Joia", "Vinerea", "Sâmbăta"]; // "Sâmbăta": every Saturday
const sentence = (text) => text[0].toUpperCase() + text.slice(1);

/** "Deschis până la 18:00", "Închis până mâine, 08:00", "Închis până luni, 08:00", "Închis până la 4 ianuarie, 08:00". */
function statusText(status, today) {
	if (!status) return "Închis";
	if (status.open) return `Deschis până la ${status.until}`;
	const days = diffDaysISO(today, status.day);
	if (!days) return `Închis până la ${status.from}`;
	return `Închis până ${days === 1 ? "mâine" : days < 7 ? fmtDate(status.day, "EEEE") : `la ${fmtDate(status.day, "d MMMM")}`}, ${status.from}`;
}

/**
 * Today and its hours, changed for today alone, for this day of every week, or for all of them. Saved together, so a
 * half-typed hour never reaches the calendar or the public page.
 */
function QuickHours({ hours, today, status, onDone }) {
	const weekday = weekdayOf(today);
	const special = specialOn(today, hours);
	const alone = special?.from === today && special.to === today;
	const [scope, setScope] = useState(special ? "today" : hours.week?.length || !hours.days.includes(weekday) ? "weekday" : "all");
	const [closed, setClosed] = useState(!hoursOn(today, hours));
	const [times, setTimes] = useState(() => hoursOn(today, hours) ?? weekdayHours(weekday, hours) ?? { open: hours.open, close: hours.close });
	const shut = closed && scope !== "all";
	const problem = shut ? null : timesProblem(times);
	const save = (event) => {
		event.preventDefault();
		if (problem) return;
		const rows = weekRows(hours);
		if (scope === "today") updateSettings({ hours: withDay(hours, today, shut ? { name: special?.name } : { ...times, name: special?.name }) });
		else if (scope === "weekday") updateSettings({ hours: withWeek(hours, rows.map((row) => (row.day === weekday ? { ...row, ...times, on: !shut } : row))) });
		else updateSettings({ hours: withWeek(hours, rows.map((row) => ({ ...row, ...times }))) });
		onDone();
	};
	return (
		<form onSubmit={save} className="grid gap-3.5">
			<div>
				<p className="font-semibold">{sentence(fmtDate(today, "EEEE, d MMMM yyyy"))}</p>
				<StatusDot color={status?.open ? STATE.ok : STATE.late} className="font-normal text-muted-foreground">
					{[statusText(status, today), special?.name].filter(Boolean).join(" · ")}
				</StatusDot>
			</div>
			<Segmented
				aria-label="Pentru ce zile"
				className="w-full [&>button]:flex-1"
				value={scope}
				onValueChange={setScope}
				options={[
					{ value: "today", label: "Doar azi" },
					{ value: "weekday", label: EVERY[weekday] },
					{ value: "all", label: "Toate zilele" },
				]}
			/>
			{scope !== "all" && (
				<label className="flex items-center justify-between gap-3 text-sm font-medium">
					Închis toată ziua
					<Switch checked={closed} onCheckedChange={setClosed} />
				</label>
			)}
			{!shut && (
				<div className="grid grid-cols-2 gap-3">
					<Field label="Deschidere">{(id) => <Input id={id} type="time" value={times.open} onChange={(e) => setTimes({ ...times, open: e.target.value })} />}</Field>
					<Field label="Închidere">{(id) => <Input id={id} type="time" value={times.close} onChange={(e) => setTimes({ ...times, close: e.target.value })} aria-invalid={Boolean(problem) || undefined} />}</Field>
				</div>
			)}
			{problem && (
				<p role="alert" className="text-sm text-destructive">
					{problem}
				</p>
			)}
			{special && scope !== "today" && <p className="text-xs text-muted-foreground">Azi rămâne zi specială{special.name ? ` (${special.name})` : ""}.</p>}
			{alone && scope === "today" && (
				<button
					type="button"
					className="justify-self-start text-sm font-medium underline underline-offset-4"
					onClick={() => {
						updateSettings({ hours: withDay(hours, today, null) });
						onDone();
					}}
				>
					Revino la programul obișnuit
				</button>
			)}
			<div className="flex items-center justify-between gap-3 border-t pt-3.5">
				<Button
					type="button"
					variant="ghost"
					size="sm"
					className="-ml-3"
					onClick={() => {
						onDone();
						openSheet("hours");
					}}
				>
					Program complet
				</Button>
				<Button type="submit" size="sm" disabled={Boolean(problem)}>
					Salvează
				</Button>
			</div>
		</form>
	);
}

/**
 * "Program" with a green dot while the shop is open and a red one while it is closed, over today's hours (owner, 26 Dec 2026).
 * A click changes them; they are the ones in Setări → Program, so the calendar and the public page follow.
 */
export function ShopHours() {
	const { hours } = useSettings();
	const ready = useIsReady();
	const today = useToday();
	const minute = useNowMinute();
	const { can } = useAccess();
	const [editing, setEditing] = useState(false);
	if (!ready || !today || minute == null) return null;
	const status = shopStatus(atMinute(today, minute), hours);
	const own = hoursOn(today, hours);
	const times = own ? `${own.open}–${own.close}` : "Închis azi";
	const text = statusText(status, today);
	const edit = (next) => {
		// The hours are one of the shop's settings, so they ask for the same PIN.
		if (next && !can("settings")) return requestAdmin({ area: "settings" });
		setEditing(next);
	};
	return (
		<Popover open={editing} onOpenChange={edit}>
			<PopoverTrigger asChild>
				<button type="button" className={styles.hours} title={text} aria-label={`Program: ${times}. ${text}. Modifică orele`}>
					<StatusDot color={status?.open ? STATE.ok : STATE.late} className={styles.program}>
						Program
					</StatusDot>
					<span className={styles.times}>{times}</span>
				</button>
			</PopoverTrigger>
			<PopoverContent align="start" sideOffset={8} className="w-[21rem]">
				<QuickHours hours={hours} today={today} status={status} onDone={() => setEditing(false)} />
			</PopoverContent>
		</Popover>
	);
}
