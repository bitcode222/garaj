"use client";

import { useState } from "react";
import { UserRound, Warehouse, X } from "lucide-react";
import { Initials } from "@/components/ds/data";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { STATE } from "@/lib/colors";
import { fmtDate, fmtHours, fmtNumber, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { firstName } from "./card-facts";
import { staffColor } from "./event-card";
import { MechanicSummary } from "./mechanic-card";

// What stands at the top of a column: the day (Săptămână) or the mechanic or lift (Zi), and under it how many bookings
// it has, how many hours they take, and how full that makes it.

const HEAD = "flex h-full w-full flex-col justify-center gap-1 px-2.5 text-left outline-none";
const HEAD_BUTTON = "transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

const hoursOf = (load) => fmtHours(Math.round(load.minutes / 6) / 10);

/** "19 h programate din 40 h (48%)", or that the shop is closed. */
const loadWords = (load) => (load.share == null ? "Service-ul e închis" : `${hoursOf(load)} programate din ${fmtHours(load.open / 60)} (${fmtNumber(load.share * 100)}%)`);

/** How full: a thin bar, amber when almost full, red when over. */
function LoadBar({ share }) {
	return (
		<span aria-hidden className={cn("block h-[3px] w-full overflow-hidden rounded-full", share != null && "bg-foreground/[0.08]")}>
			{share > 0 && <span className="block h-full rounded-full" style={{ width: `${Math.min(100, share * 100)}%`, background: share > 1 ? STATE.late : share > 0.85 ? STATE.wait : "color-mix(in srgb, var(--foreground) 45%, transparent)" }} />}
		</span>
	);
}

/** "11 programări · 19 h", shorter where there is no room. */
function LoadLine({ load, width, closed }) {
	const count = width < 150 ? String(load.count) : plural(load.count, "programare", "programări");
	return <span className="block w-full truncate text-[11.5px] leading-4 text-muted-foreground tabular-nums">{load.count ? `${count} · ${hoursOf(load)}` : closed ? "Închis" : "Liber"}</span>;
}

/** A day of the week; a click opens it. */
export function DayHead({ column, load, width, onPick }) {
	const { day, today, closed } = column;
	const name = fmtDate(day, "EEEE");
	return (
		<button
			type="button"
			onClick={() => onPick(day)}
			title={`Deschide ziua · ${loadWords(load)}`}
			aria-label={`${fmtDate(day, "EEEE, d MMMM")}, ${plural(load.count, "programare", "programări")}, ${loadWords(load)}. Deschide ziua`}
			aria-current={today ? "date" : undefined}
			className={cn(HEAD, HEAD_BUTTON)}
		>
			<span className="flex items-center gap-1.5">
				<span className={cn("text-[13px] first-letter:uppercase", today ? "font-semibold" : "font-medium text-muted-foreground")}>{width < 116 ? name.slice(0, 3) : name}</span>
				<span className={cn("flex h-6 items-center justify-center text-[15px] font-semibold tabular-nums", today && "min-w-6 rounded-full bg-foreground px-1.5 text-[13px] text-background")}>{Number(day.slice(8))}</span>
			</span>
			<LoadLine load={load} width={width} closed={closed} />
			<LoadBar share={load.share} />
		</button>
	);
}

/** A mechanic; a click shows their day, their week and their open jobs. */
export function PersonHead({ column, load, width }) {
	const [open, setOpen] = useState(false);
	const { staffId, name, tone, day, closed } = column;
	const body = (
		<>
			<span className="flex w-full items-center gap-1.5">
				{staffId ? <Initials name={name} tone={tone} size="sm" className="size-5 text-[9px]" /> : <UserRound className="size-4 text-muted-foreground" aria-hidden />}
				<span className="min-w-0 truncate text-[13px] leading-5 font-semibold">{width < 140 ? firstName(name) : name}</span>
			</span>
			<LoadLine load={load} width={width} closed={closed} />
			<LoadBar share={staffId ? load.share : null} />
		</>
	);
	if (!staffId) return <div className={HEAD}>{body}</div>;
	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<button type="button" data-mechanic={staffId} title={loadWords(load)} aria-label={`${name}: ${plural(load.count, "programare", "programări")}, ${loadWords(load)}`} className={cn(HEAD, HEAD_BUTTON)}>
					{body}
				</button>
			</PopoverTrigger>
			<PopoverContent side="bottom" align="start" className="w-72 rounded-xl p-3.5">
				<MechanicSummary staffId={staffId} name={name} color={tone} day={day} onClose={() => setOpen(false)} />
			</PopoverContent>
		</Popover>
	);
}

/** A lift. */
export function BayHead({ column, load, width }) {
	return (
		<div className={HEAD} title={column.bayId ? loadWords(load) : undefined}>
			<span className="flex w-full items-center gap-1.5">
				<Warehouse className="size-4 shrink-0 text-muted-foreground" aria-hidden />
				<span className="min-w-0 truncate text-[13px] leading-5 font-semibold">{column.name}</span>
			</span>
			<LoadLine load={load} width={width} closed={column.closed} />
			<LoadBar share={column.bayId ? load.share : null} />
		</div>
	);
}

/** On a phone: the mechanic's initial on their colour and the first name; a tap shows only them, another everybody. */
export function PhoneHead({ column, alone, onPick }) {
	return (
		<button type="button" aria-pressed={alone} onClick={() => onPick(alone ? null : column.key)} className="flex h-full w-full items-center justify-center gap-1.5 px-1 active:opacity-60">
			<span className="flex size-[22px] shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white" style={{ background: staffColor(column.tone) }} aria-hidden>
				{column.staffId ? column.name.slice(0, 1) : "?"}
			</span>
			<span className="truncate text-[13px] font-medium">{alone ? column.name : firstName(column.name)}</span>
			{alone && <X className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
		</button>
	);
}
