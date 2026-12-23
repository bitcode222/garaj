"use client";

import { memo } from "react";
import { Clock, TriangleAlert } from "lucide-react";
import { MakeLogo } from "@/components/ds/make-logo";
import { fmtTime } from "@/lib/format";
import { STATE, TONE_COLOR, makeSolid } from "@/lib/colors";
import { CALENDAR_STATE } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { alertSummary } from "./booking-warnings";
import { cardFacts, firstName } from "./card-facts";

// How a booking is drawn on the calendar. Two things only: the colour says who works on it (or, by choice, its state
// or its car), and the surface says how it stands: outlined and dashed while the customer has not confirmed, filled
// once confirmed, filled stronger with a wrench while the car is in the shop, grey with a check when finished, struck
// through when it did not happen. A small sign asks for attention. The words are in the details, one click away.

/** What the colours stand for: the choices of "Culoare după". */
export const COLOR_BY = [
	{ value: "mechanic", label: "Mecanic" },
	{ value: "state", label: "Stare" },
	{ value: "car", label: "Mașină" },
];

/** A mechanic's colour (`name` as the team keeps it: "blue", "green"…); grey for nobody. */
export const staffColor = (name) => TONE_COLOR[name] ?? TONE_COLOR.neutral;

/** A booking's colour, by the choice of the "Afișare" menu. */
export function eventColor(appointment, state, colorBy, { staff, vehicles }) {
	if (colorBy === "state") return TONE_COLOR[CALENDAR_STATE[state].tone];
	if (colorBy === "car") return makeSolid(vehicles[appointment.vehicleId]?.make);
	return staffColor(staff[appointment.staffId]?.color);
}

// The surface of each state, over the booking's colour (`--c`).
const SURFACE = {
	pending: "border-dashed border-[color-mix(in_srgb,var(--c)_70%,var(--card))] bg-card hover:bg-[color-mix(in_srgb,var(--c)_7%,var(--card))]",
	confirmed: "border-transparent bg-[color-mix(in_srgb,var(--c)_15%,var(--card))] hover:bg-[color-mix(in_srgb,var(--c)_22%,var(--card))] dark:bg-[color-mix(in_srgb,var(--c)_26%,var(--card))] dark:hover:bg-[color-mix(in_srgb,var(--c)_34%,var(--card))]",
	shop: "border-transparent bg-[color-mix(in_srgb,var(--c)_30%,var(--card))] hover:bg-[color-mix(in_srgb,var(--c)_37%,var(--card))] dark:bg-[color-mix(in_srgb,var(--c)_44%,var(--card))] dark:hover:bg-[color-mix(in_srgb,var(--c)_52%,var(--card))]",
	done: "border-transparent bg-[color-mix(in_srgb,var(--foreground)_6%,var(--card))] text-muted-foreground hover:bg-[color-mix(in_srgb,var(--foreground)_10%,var(--card))]",
	no_show: "border-border bg-card text-muted-foreground line-through hover:bg-accent",
	cancelled: "border-border bg-card text-muted-foreground line-through hover:bg-accent",
};

// The strip of colour at the card's left.
const STRIP = {
	pending: "bg-(--c)",
	confirmed: "bg-(--c)",
	shop: "bg-(--c)",
	done: "bg-[color-mix(in_srgb,var(--c)_45%,var(--card))]",
	no_show: "bg-border",
	cancelled: "bg-border",
};

/** The warnings worth a sign on the card. "Not confirmed" is not one: the dashed outline already says it. */
export function cardAlert(alert) {
	const list = alert?.list.filter((w) => w.kind !== "unconfirmed" && w.severity !== "info") ?? [];
	return list.length ? { severity: list[0].severity, list } : null;
}

/** The card's one sign: what needs attention, else the car in the shop, finished, or not come. */
function Sign({ state, alert, className }) {
	if (alert) {
		const Icon = alert.list[0].kind === "late" || alert.list[0].kind === "missed" ? Clock : TriangleAlert;
		return <Icon aria-hidden data-alert={alert.severity} className={cn("size-3 shrink-0", className)} strokeWidth={2.75} style={{ color: alert.severity === "danger" ? STATE.late : STATE.wait }} />;
	}
	const Icon = CALENDAR_STATE[state].icon;
	return Icon ? <Icon aria-hidden className={cn("size-3 shrink-0 opacity-70", className)} strokeWidth={2.5} /> : null;
}

/** A booking in words, for a screen reader and the mouse resting on it. */
export function eventWords(appointment, facts, look) {
	return [`${fmtTime(appointment.start)}–${fmtTime(appointment.end)}`, facts.name, facts.plate, facts.owner, facts.subject, facts.mechanic?.name, CALENDAR_STATE[look.state].label.toLowerCase(), alertSummary(look.alert)]
		.filter(Boolean)
		.join(" · ");
}

const LINE_PX = 15;
// What a card can still say in full as it gets narrower (several bookings at the same time, a small window).
const NARROW_PX = 104; // the model without the make
const SLIVER_PX = 84; // the model and the hour, the sign on a line of its own
const LOGO_PX = 46; // the make's logo

/** What a card says under its name, most important first, as far as its room goes. */
function underName({ hours, facts, who, width, lines }) {
	if (lines < 2 || width < LOGO_PX) return [];
	if (width < SLIVER_PX) return [hours];
	const together = width >= 176 && facts.plate;
	return [together ? `${hours} · ${facts.plate}` : hours, !together && facts.plate, facts.owner, facts.subject, who && firstName(facts.mechanic?.name)].filter(Boolean).slice(0, lines - 1);
}

/**
 * A booking on the hour grid, `width` × `height` px at `left`, `top`. What it says depends on its room, most important
 * first: the car, the hours, the plate, the customer, what it is in for and (`who`) the mechanic. `time` replaces the
 * hours while it is dragged.
 */
export const EventCard = memo(function EventCard({ appointment, look, lookups, left, top, width, height, time, who = false, selected = false, dragging = false, lifted = false, movable = false, onOpen }) {
	const facts = cardFacts(appointment, lookups);
	const { state, alert } = look;
	const lines = Math.max(1, Math.floor((height - 5) / LINE_PX));
	const narrow = width < NARROW_PX;
	const from = fmtTime(appointment.start);
	const rows = underName({ hours: time ?? (narrow ? from : `${from}–${fmtTime(appointment.end)}`), facts, who, width, lines });
	const spare = lines - 1 - rows.length; // the last line may wrap into the room that is left (a list of operations)
	const words = eventWords(appointment, facts, look);
	const sliver = width < SLIVER_PX;
	const sign = <Sign state={state} alert={alert} className={cn(!sliver && "ml-auto")} />;
	const model = narrow && facts.vehicle?.model;
	return (
		<button
			type="button"
			data-appt={appointment.id}
			data-state={state}
			title={lifted ? undefined : words}
			aria-label={words}
			onClick={onOpen ? (event) => onOpen(appointment, event.currentTarget) : undefined}
			tabIndex={lifted ? -1 : undefined}
			className={cn(
				"absolute flex flex-col overflow-hidden rounded-[6px] border pr-1 pl-[9px] text-left text-[11px] leading-[15px] outline-none select-none [-webkit-touch-callout:none]",
				"transition-[background-color,box-shadow,opacity] duration-150 focus-visible:z-[7] focus-visible:ring-2 focus-visible:ring-ring",
				lines === 1 ? "justify-center" : "pt-0.5",
				SURFACE[state],
				selected && "z-[6] shadow-md ring-2 ring-foreground",
				dragging && "opacity-35",
				lifted && "pointer-events-none z-[9] shadow-lg ring-1 ring-foreground/25",
			)}
			style={{ "--c": look.color, left, top, width, height }}
		>
			<span aria-hidden className={cn("absolute inset-y-[3px] left-[3px] w-[3px] rounded-full", STRIP[state])} />
			{width < LOGO_PX && facts.make ? (
				<MakeLogo make={facts.make} className="my-px size-3.5 opacity-85" />
			) : (
				<span className="flex w-full min-w-0 items-center gap-1">
					{lines === 1 && !narrow && <span className="shrink-0 tabular-nums">{time ?? from}</span>}
					{lines > 1 && !sliver && facts.make && <MakeLogo make={facts.make} className="size-3 opacity-75" />}
					<span className={cn("min-w-0 truncate font-semibold", lines > 1 && !narrow && "text-xs leading-[15px]")}>{model || facts.name}</span>
					{lines === 1 && !sliver && sign}
				</span>
			)}
			{rows.map((row, i) =>
				i === 0 ? (
					<span key={i} className="flex w-full min-w-0 items-center gap-1 tabular-nums">
						<span className={cn("truncate", state !== "done" && "opacity-80")}>{row}</span>
						{!sliver && sign}
					</span>
				) : (
					<span
						key={i}
						className={cn("w-full", state !== "done" && "opacity-80", i === rows.length - 1 && spare > 0 ? "overflow-hidden [-webkit-box-orient:vertical] [display:-webkit-box]" : "truncate")}
						style={i === rows.length - 1 && spare > 0 ? { WebkitLineClamp: spare + 1 } : undefined}
					>
						{row}
					</span>
				),
			)}
			{sliver && spare > 0 && <span className="flex h-[15px] items-center">{sign}</span>}
			{movable && height >= 24 && (
				<>
					<span data-edge="start" aria-hidden className="absolute inset-x-0 top-0 h-1.5 cursor-ns-resize pointer-coarse:hidden" />
					<span data-edge="end" aria-hidden className="absolute inset-x-0 bottom-0 h-1.5 cursor-ns-resize pointer-coarse:hidden" />
				</>
			)}
		</button>
	);
});

/** A state in a month's line: hollow until confirmed, filled, faded once finished. */
function Dot({ state }) {
	const off = state === "no_show" || state === "cancelled";
	return <span aria-hidden className={cn("size-2 shrink-0 rounded-full", state === "pending" ? "border-[1.5px] border-(--c)" : off ? "bg-border" : state === "done" ? "bg-[color-mix(in_srgb,var(--c)_45%,var(--card))]" : "bg-(--c)")} />;
}

/** A booking in a month's day: its dot, the hour and the car, on one line. */
export const EventChip = memo(function EventChip({ appointment, look, lookups, selected = false, dragging = false, lifted = false, style, onOpen }) {
	const facts = cardFacts(appointment, lookups);
	const { state, alert } = look;
	const off = state === "no_show" || state === "cancelled";
	return (
		<button
			type="button"
			data-appt={appointment.id}
			data-state={state}
			title={lifted ? undefined : eventWords(appointment, facts, look)}
			aria-label={eventWords(appointment, facts, look)}
			onClick={onOpen ? (event) => onOpen(appointment, event.currentTarget) : undefined}
			className={cn(
				"flex h-5 w-full min-w-0 shrink-0 items-center gap-1.5 rounded-[5px] px-1.5 text-left text-[11.5px] leading-none transition-colors outline-none select-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
				(off || state === "done") && "text-muted-foreground",
				off && "line-through",
				selected && "bg-accent ring-2 ring-foreground",
				dragging && "opacity-35",
				lifted && "pointer-events-none fixed z-50 bg-card shadow-lg ring-1 ring-foreground/25",
			)}
			style={{ "--c": look.color, ...style }}
		>
			<Dot state={state} />
			<span className="shrink-0 tabular-nums opacity-75">{fmtTime(appointment.start)}</span>
			<span className="min-w-0 flex-1 truncate font-medium">{facts.name}</span>
			{(alert || state !== "done") && <Sign state={state} alert={alert} />}
		</button>
	);
});

/** A state as its cards look, or (`dot`) as a month's lines do, for the legend and the filter. */
export function StateSwatch({ state, color = "var(--muted-foreground)", dot = false, className }) {
	if (dot) {
		return (
			<span aria-hidden className={cn("inline-flex shrink-0 items-center gap-1", className)} style={{ "--c": color }}>
				<Dot state={state} />
				{state !== "done" && <Sign state={state} />}
			</span>
		);
	}
	return (
		<span aria-hidden className={cn("relative inline-flex h-3.5 w-5 shrink-0 items-center justify-center rounded-[4px] border pl-1", SURFACE[state], "pointer-events-none", className)} style={{ "--c": color }}>
			<span className={cn("absolute inset-y-[1.5px] left-[1.5px] w-[2.5px] rounded-full", STRIP[state])} />
			{state === "cancelled" ? <span className="h-px w-2 bg-current" /> : <Sign state={state} className="size-2.5 opacity-100" />}
		</span>
	);
}
