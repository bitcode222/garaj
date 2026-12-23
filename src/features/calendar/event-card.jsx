"use client";

import { memo } from "react";
import { CarFront, Clock, TriangleAlert } from "lucide-react";
import { MakeLogo, logoKey } from "@/components/ds/make-logo";
import { fmtTime } from "@/lib/format";
import { TONE_COLOR, makeColor, makeCover, makeInk, makeSolid } from "@/lib/colors";
import { CALENDAR_STATE } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { alertSummary } from "./booking-warnings";
import { cardFacts } from "./card-facts";
import styles from "./calendar.module.css";

// How a booking is drawn on the calendar (owner's pick "Coperți", 23 Dec 2026): as its car's cover. The logo and the
// colour say which car it is; the surface says how it stands: a dashed outline while the customer has not confirmed, an
// outline in the car's colour once confirmed, solid colour with its way through the shop while the car is here, grey
// with a check when finished, struck through when it did not happen. Initials say who works on it.

/** A mechanic's colour (`name` as the team keeps it: "blue", "green"…); grey for nobody. */
export const staffColor = (name) => TONE_COLOR[name] ?? TONE_COLOR.neutral;

/** The car's colours for calendar.module.css. */
export const coverVars = (make) => ({ "--own": makeColor(make), "--cover": makeCover(make), "--solid": makeSolid(make), "--on": makeInk(make) });

const FLAT = ["ford", "audi", "dacia", "hyundai", "kia"]; // flat logos, drawn larger to weigh the same
export const isFlat = (make) => FLAT.includes(logoKey(make));

/** The logo on the car's own colour. */
export const CoverTile = ({ make, size }) => (
	<span aria-hidden className={cn(styles.tile, isFlat(make) && styles.flat)} style={{ "--size": `${size}px` }}>
		<MakeLogo make={make} />
	</span>
);

/** How far a car is along its stay in the shop (0–1). */
export const Way = ({ at }) => (
	<span aria-hidden className={styles.way} style={{ "--at": at }}>
		<CarFront />
	</span>
);

/** From when to when, with the car on its way between them while it is in the shop. */
export function Trip({ from, to, progress }) {
	return (
		<span className={styles.trip}>
			<time>{from}</time>
			{progress == null ? <i /> : <Way at={progress} />}
			<time>{to}</time>
		</span>
	);
}

/** The warnings worth a sign on the card. "Not confirmed" is not one: the dashed outline already says it. */
export function cardAlert(alert) {
	const list = alert?.list.filter((w) => w.kind !== "unconfirmed" && w.severity !== "info") ?? [];
	return list.length ? { severity: list[0].severity, list } : null;
}

/** The card's one sign: what needs attention, else finished, or not come. A car in the shop needs none: it is solid. */
function Sign({ state, alert }) {
	if (alert) {
		const Icon = alert.list[0].kind === "late" || alert.list[0].kind === "missed" ? Clock : TriangleAlert;
		return <Icon aria-hidden data-alert={alert.severity} strokeWidth={2.25} />;
	}
	const Icon = state === "shop" ? null : CALENDAR_STATE[state].icon;
	return Icon ? <Icon aria-hidden strokeWidth={2.5} /> : null;
}

/** A booking in words, for a screen reader and the mouse resting on it. */
export function eventWords(appointment, facts, look) {
	return [`${fmtTime(appointment.start)}–${fmtTime(appointment.end)}`, facts.name, facts.plate, facts.owner, facts.subject, facts.mechanic?.name, CALENDAR_STATE[look.state].label.toLowerCase(), alertSummary(look.alert)]
		.filter(Boolean)
		.join(" · ");
}

const initialsOf = (name) =>
	String(name ?? "")
		.trim()
		.split(/\s+/)
		.slice(0, 2)
		.map((word) => word[0])
		.join("")
		.toUpperCase();

/** A name's size in a narrow card: smaller before it is cut (a letter is about 0.6 of its size). */
const sizeFor = (name, room, size, least) => Math.max(least, Math.min(size, Math.floor((room / (name.length * 0.6)) * 2) / 2));

const SLIM_PX = 118; // the logo, and under it the model alone
const TINY_PX = 60; // no room beside the logo
const ONE_LINE_PX = 46; // too short for the logo over the name

/** What a card on the hours says, by its room: `width` × `height`. */
function HourWords({ facts, look, from, to, time, who, width, height }) {
	const { state, alert, progress } = look;
	const initials = who ? initialsOf(facts.mechanic?.name) : "";
	const sign = <Sign state={state} alert={alert} />;
	const model = facts.vehicle?.model || facts.name;
	const fits = (px, line, list) => list.filter(Boolean).slice(0, Math.max(0, Math.floor(px / line)));
	const lines = (list) =>
		list.map((text) => (
			<span key={text} className={styles.line} style={width < TINY_PX ? { fontSize: sizeFor(text, width - 9, 11.5, 9) } : undefined}>
				{text}
			</span>
		));
	if (height < ONE_LINE_PX) {
		return (
			<span className={cn(styles.top, styles.single)}>
				{height >= 26 && width >= 92 && <CoverTile make={facts.make} size={Math.min(20, height - 10)} />}
				<b style={{ fontSize: sizeFor(width < SLIM_PX ? model : facts.name, width - (width >= 92 ? 40 : 12), 12, 9.5) }}>{width < SLIM_PX ? model : facts.name}</b>
				{width >= SLIM_PX && <span>{time ?? from}</span>}
				{width >= 78 && <span className={styles.end}>{sign}</span>}
			</span>
		);
	}
	if (width < SLIM_PX) {
		const tiny = width < TINY_PX;
		const way = progress != null && height > 108 && !tiny;
		return (
			<span className={cn(styles.slim, tiny && styles.tiny)}>
				<span className={styles.top}>
					<CoverTile make={facts.make} size={22} />
					{!tiny && (
						<span className={styles.end}>
							{width >= 76 && initials}
							{sign}
						</span>
					)}
				</span>
				<b className={styles.model} style={{ fontSize: sizeFor(model, width - (tiny ? 9 : 14), 13, 9) }}>
					{model}
				</b>
				{lines(fits(height - 50 - (way ? 20 : 0), 15, [time ?? from, !tiny && facts.plate]))}
				{way && (
					<span className={styles.trip}>
						<Way at={progress} />
					</span>
				)}
			</span>
		);
	}
	const way = progress != null && height > 78;
	return (
		<>
			<span className={styles.top}>
				<CoverTile make={facts.make} size={26} />
				<span className={styles.name}>
					<b style={{ marginRight: (initials ? 20 : 0) + (alert || state !== "shop" ? 17 : 0) }}>{facts.name}</b>
					<span>{[(!way || time) && (time ?? from), facts.plate].filter(Boolean).join(" · ")}</span>
				</span>
				<span className={cn(styles.end, styles.corner)}>
					{sign}
					{initials}
				</span>
			</span>
			{lines(fits(height - 44 - (way ? 20 : 0), 15, [facts.owner, facts.subject]))}
			{way && <Trip from={from} to={to} progress={progress} />}
		</>
	);
}

/** What a card on a mechanic's row says: the hours are its width, so they close it. */
function RowWords({ facts, look, from, to, time, width }) {
	const { state, alert, progress } = look;
	const sign = <Sign state={state} alert={alert} />;
	const model = facts.vehicle?.model || facts.name;
	const [start, end] = time ? time.split("–") : [from, to];
	if (width < SLIM_PX) {
		const narrow = width < 84;
		return (
			<>
				<span className={styles.top}>
					<CoverTile make={facts.make} size={narrow ? 22 : 26} />
					{width >= 60 && <span className={styles.end}>{sign}</span>}
				</span>
				<b className={styles.model} style={{ fontSize: sizeFor(model, width - 20, 14, 9.5) }}>
					{model}
				</b>
				{width >= 72 && <span className={styles.line}>{facts.plate}</span>}
				<span className={cn(styles.trip, styles.tight)}>
					<time>{start}</time>
					{width >= 84 && <time>{end}</time>}
				</span>
			</>
		);
	}
	return (
		<>
			<span className={styles.top}>
				<CoverTile make={facts.make} size={32} />
				<span className={styles.name}>
					<b>{facts.name}</b>
					<span>{facts.plate}</span>
				</span>
				<span className={styles.end}>{sign}</span>
			</span>
			<span className={styles.line}>{facts.subject ?? facts.owner}</span>
			{facts.subject && facts.owner && <span className={styles.line}>{facts.owner}</span>}
			<Trip from={start} to={end} progress={progress} />
		</>
	);
}

/**
 * A booking where its hours are, `width` × `height` px at `left`, `top`: in a day's column (the hours go down) or, with
 * `row`, on a mechanic's row (they go to the right). What it says depends on its room, the car first. `who` adds the
 * mechanic's initials; `time` replaces the hours while it is dragged.
 */
export const EventCard = memo(function EventCard({ appointment, look, lookups, left, top, width, height, time, row = false, who = false, selected = false, dragging = false, lifted = false, movable = false, onOpen }) {
	const facts = cardFacts(appointment, lookups);
	const words = eventWords(appointment, facts, look);
	const Words = row ? RowWords : HourWords;
	const edge = "absolute pointer-coarse:hidden " + (row ? "inset-y-0 w-1.5 cursor-ew-resize" : "inset-x-0 h-1.5 cursor-ns-resize");
	return (
		<button
			type="button"
			data-appt={appointment.id}
			data-state={look.state}
			title={lifted ? undefined : words}
			aria-label={words}
			onClick={onOpen ? (event) => onOpen(appointment, event.currentTarget) : undefined}
			tabIndex={lifted ? -1 : undefined}
			className={cn(styles.card, styles.event, row && styles.big, selected && styles.selected, dragging && styles.dragging, lifted && styles.lifted)}
			style={{ ...coverVars(facts.make), left, top, width, height }}
		>
			<Words facts={facts} look={look} from={fmtTime(appointment.start)} to={fmtTime(appointment.end)} time={time} who={who} width={width} height={height} />
			{movable && (row ? width : height) >= 24 && (
				<>
					<span data-edge="start" aria-hidden className={cn(edge, row ? "left-0" : "top-0")} />
					<span data-edge="end" aria-hidden className={cn(edge, row ? "right-0" : "bottom-0")} />
				</>
			)}
		</button>
	);
});

/** A booking in a month's day: its car's logo on its colour. The words are in its label and one click away. */
export const EventStamp = memo(function EventStamp({ appointment, look, lookups, selected = false, dragging = false, lifted = false, style, onOpen }) {
	const facts = cardFacts(appointment, lookups);
	const words = eventWords(appointment, facts, look);
	return (
		<button
			type="button"
			data-appt={appointment.id}
			data-state={look.state}
			title={lifted ? undefined : words}
			aria-label={words}
			onClick={onOpen ? (event) => onOpen(appointment, event.currentTarget) : undefined}
			className={cn(styles.stamp, isFlat(facts.make) && styles.flat, selected && styles.selected, dragging && styles.dragging, lifted && cn(styles.lifted, "fixed"))}
			style={{ ...coverVars(facts.make), ...style }}
		>
			<MakeLogo make={facts.make} />
		</button>
	);
});

/** A state as its cards look, for the legend and the filter. */
export const StateSwatch = ({ state }) => <span aria-hidden data-state={state} className={styles.swatch} />;
