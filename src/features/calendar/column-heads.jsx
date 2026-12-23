"use client";

import { useState } from "react";
import { UserRound, Warehouse, X } from "lucide-react";
import { Initials } from "@/components/ds/data";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fmtDate, fmtHours, fmtNumber, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { firstName } from "./card-facts";
import { staffColor } from "./event-card";
import { MechanicSummary } from "./mechanic-card";

// What names a column or a row: the day (Săptămână), the mechanic or the lift (Zi), and under it how many cars and hours.

const HEAD = "flex h-full w-full text-left outline-none";
const HEAD_BUTTON = "transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

const hoursOf = (load) => fmtHours(Math.round(load.minutes / 6) / 10);

/** "19 h programate din 40 h (48%)", or that the shop is closed. */
const loadWords = (load) => (load.share == null ? "Service-ul e închis" : `${hoursOf(load)} programate din ${fmtHours(load.open / 60)} (${fmtNumber(load.share * 100)}%)`);

/** "11 mașini, 19 h", shorter where there is no room (`short`). */
const loadLine = (load, { short, closed }) => (load.count ? `${short ? load.count : plural(load.count, "mașină", "mașini")}, ${hoursOf(load)}` : closed ? "închis" : "liber");

/** A day of the week; a click opens it. */
export function DayHead({ column, load, width, past, onPick }) {
	const { day, today, closed } = column;
	const name = fmtDate(day, "EEEE");
	return (
		<button
			type="button"
			onClick={() => onPick(day)}
			title={`Deschide ziua · ${loadWords(load)}`}
			aria-label={`${fmtDate(day, "EEEE, d MMMM")}, ${plural(load.count, "programare", "programări")}, ${loadWords(load)}. Deschide ziua`}
			aria-current={today ? "date" : undefined}
			className={cn(HEAD, HEAD_BUTTON, "relative flex-col justify-center px-[11px]", today && "after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-foreground")}
		>
			<span className={cn("block w-full truncate text-sm leading-[18px] font-semibold first-letter:uppercase", past && "text-muted-foreground")}>{`${width < 104 ? name.slice(0, 3) : name} ${Number(day.slice(8))}`}</span>
			<span className="block w-full truncate text-xs leading-[17px] text-muted-foreground tabular-nums">{loadLine(load, { short: width < 118, closed })}</span>
		</button>
	);
}

/** The picture, the name and the load of a row in Zi. */
const RowName = ({ icon, name, load, closed }) => (
	<>
		{icon}
		<span className="min-w-0">
			<span className="block truncate text-sm leading-[19px] font-semibold">{name}</span>
			<span className="block truncate text-xs leading-[17px] text-muted-foreground tabular-nums">{loadLine(load, { short: true, closed })}</span>
		</span>
	</>
);
const ROW = "items-center gap-2.5 pr-2 pl-3.5";

/** A mechanic; a click shows their day, their week and their open jobs. */
export function PersonHead({ column, load }) {
	const [open, setOpen] = useState(false);
	const { staffId, name, tone, day, closed } = column;
	const icon = staffId ? <Initials name={name} tone={tone} size="sm" className="size-7 text-[10.5px]" /> : <UserRound className="mx-1 size-5 shrink-0 text-muted-foreground" aria-hidden />;
	const body = <RowName icon={icon} name={staffId ? firstName(name) : name} load={load} closed={closed} />;
	if (!staffId) return <div className={cn(HEAD, ROW)}>{body}</div>;
	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<button type="button" data-mechanic={staffId} title={loadWords(load)} aria-label={`${name}: ${plural(load.count, "programare", "programări")}, ${loadWords(load)}`} className={cn(HEAD, HEAD_BUTTON, ROW)}>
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
export const BayHead = ({ column, load }) => (
	<div className={cn(HEAD, ROW)} title={column.bayId ? loadWords(load) : undefined}>
		<RowName icon={<Warehouse className="mx-1 size-5 shrink-0 text-muted-foreground" aria-hidden />} name={column.name} load={load} closed={column.closed} />
	</div>
);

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
