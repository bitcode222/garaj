"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Plus, Warehouse } from "lucide-react";
import { StatusDot } from "@/components/ds/blocks";
import { MakeTile } from "@/components/ds/car";
import { MakeLogo } from "@/components/ds/make-logo";
import { RecordLink } from "@/components/ds/record-link";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { vehicleName } from "@/domain/vehicle";
import { carsForLift, shopFloor } from "@/domain/work-order-list";
import { AREA, STATE, TONE_COLOR } from "@/lib/colors";
import { fmtTime, formatMoney, formatPlate } from "@/lib/format";
import { WORK_ORDER_STATUS } from "@/lib/labels";
import { openSheet } from "@/lib/sheets";
import { assignToLane, setWorkOrderStatus } from "@/lib/store/actions";
import { withUndo } from "./job-step";
import { ParkedCar, TallCover } from "./shop-covers";
import { cars, lengthText, sinceText, tripText } from "./shop-text";
import styles from "./work-orders.module.css";

// "Hală": the shop as it stands. On each lift the car being worked on and who comes after it, the finished ones outside,
// on the ground of Azi's pictures. What stands where is domain/work-order-list.js (shopFloor).

/** An entry of a queue: a car in the shop (`row`) or a booking whose car is still to come. */
const carOf = (entry) => entry.row?.vehicle ?? entry.vehicle ?? null;
const customerOf = (entry) => entry.row?.customer ?? entry.customer ?? null;
const nameOf = (entry) => {
	const car = carOf(entry);
	return car?.plate ? formatPlate(car.plate) : (customerOf(entry)?.name ?? (entry.row ? `Lucrarea #${entry.row.order.number}` : "Programare"));
};
/** Its car, or for one we don't know yet, what it comes for. */
const modelOf = (entry) => vehicleName(carOf(entry)) || entry.booking?.title || "Mașină";
function stateOf(entry) {
	if (entry.row) {
		const { label, tone } = WORK_ORDER_STATUS[entry.row.order.status];
		return { text: label, color: TONE_COLOR[tone] };
	}
	return entry.delay ? { text: `Întârzie ${lengthText(entry.delay)}`, color: STATE.late } : { text: "Programare", color: AREA.programare };
}
/** The hour it is planned for, or, for a car without one today, since when it is here. */
const hourOf = (entry, today) => (entry.at ? fmtTime(entry.at) : entry.row.trip.arrived ? sinceText(entry.row.trip.arrived, today) : "–:–");

function Queue({ entries, today }) {
	return (
		<ul className={styles.queue}>
			{entries.map((entry) => {
				const state = stateOf(entry);
				const make = carOf(entry)?.make;
				const label = [nameOf(entry), modelOf(entry), hourOf(entry, today), state.text].join(", ");
				return (
					<li key={entry.id} className={styles.queued} data-key={entry.id}>
						{entry.row ? (
							<MakeTile make={make} size={34} solid />
						) : (
							<span className={styles.planned}>
								<MakeLogo make={make} />
							</span>
						)}
						<div className={styles.lines}>
							<div>
								<strong>
									<RecordLink type={entry.row ? "work-order" : "appointment"} id={entry.id} className={styles.open} aria-label={label} translate="no">
										{nameOf(entry)}
									</RecordLink>
								</strong>
								<strong>{hourOf(entry, today)}</strong>
							</div>
							<div>
								<span>{modelOf(entry)}</span>
								<StatusDot color={state.color}>{state.text}</StatusDot>
							</div>
						</div>
					</li>
				);
			})}
		</ul>
	);
}

// ── a free lift ──

/** Puts a car on a lift and starts it, unless it was already being worked on; taken back from the toast. The clock is the mechanic's to start. */
function putOnLift({ order, appointment, vehicle }, bay) {
	const name = vehicle?.plate ? formatPlate(vehicle.plate) : `Lucrarea #${order.number}`;
	withUndo(`${name} e pe ${bay.name}`, [[order, appointment]], () => {
		assignToLane({ appointmentId: appointment?.id, workOrderId: order.id }, "bayId", bay.id);
		if (order.status !== "in_progress") setWorkOrderStatus(order.id, "in_progress");
	});
}

const receive = (props) => openSheet("checkin", { ...props, centered: true, status: "in_progress" });

function LiftItem({ entry, bay, today }) {
	const state = stateOf(entry);
	return (
		<DropdownMenuItem className="gap-2.5" onSelect={() => (entry.row ? putOnLift(entry.row, bay) : receive({ appointmentId: entry.id, bayId: bay.id }))}>
			<MakeTile make={carOf(entry)?.make} size={28} solid />
			<span className="min-w-0 flex-1">
				<span className="block truncate font-medium" translate="no">
					{nameOf(entry)}
				</span>
				<span className="block truncate text-xs text-muted-foreground">{modelOf(entry)}</span>
			</span>
			<span className="shrink-0 text-right text-xs">
				<StatusDot color={state.color} className="text-xs">
					{state.text}
				</StatusDot>
				{!entry.row && <span className="block text-muted-foreground">{hourOf(entry, today)}</span>}
			</span>
		</DropdownMenuItem>
	);
}

/** Which car goes on it: the ones planned here, the ones waiting elsewhere, or one that just came. */
function LiftMenu({ bay, floor, today }) {
	const { own, others } = carsForLift(floor, bay.id);
	const groups = [
		[`Planificate pe ${bay.name}`, own],
		[own.length ? "Celelalte mașini" : "Mașinile care așteaptă", others],
	].filter(([, entries]) => entries.length);
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<button type="button" className={styles.button} aria-label={`Pune o mașină pe ${bay.name}`}>
					<Plus aria-hidden /> Pune o mașină
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="center" className="w-76">
				{groups.map(([title, entries]) => (
					<div key={title} role="group" aria-label={title}>
						<DropdownMenuLabel className="text-xs text-muted-foreground">{title}</DropdownMenuLabel>
						{entries.map((entry) => (
							<LiftItem key={entry.id} entry={entry} bay={bay} today={today} />
						))}
						<DropdownMenuSeparator />
					</div>
				))}
				<DropdownMenuItem onSelect={() => receive({ bayId: bay.id })}>
					<Plus /> Primește o mașină nouă
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/** "Schimb plăcuțe" in the middle of a sentence; "ITP" stays as it is. */
const inSentence = (text) => (/^\p{Lu}\p{Ll}/u.test(text) ? text.charAt(0).toLocaleLowerCase("ro-RO") + text.slice(1) : text);

/** How long a lift stays free, and who comes on it next. */
function freeWords({ queue, until }, now) {
	const next = queue.find((entry) => entry.at === until && until);
	if (next) return [`Liber până la ${fmtTime(until)}`, `Apoi ${[vehicleName(carOf(next)) || nameOf(next), inSentence(next.booking?.title ?? "")].filter(Boolean).join(", ")}`];
	const waiting = queue.find((entry) => entry.row?.order.status === "approved");
	if (waiting) return ["Liber acum", `${modelOf(waiting)} poate intra`];
	const late = queue.find((entry) => entry.booking && entry.at <= now);
	if (late) return ["Liber acum", `${vehicleName(carOf(late)) || nameOf(late)} trebuia să vină la ${fmtTime(late.at)}`];
	return ["Liber azi", null];
}

function FreeLift({ lane, floor, now, today }) {
	const [title, text] = freeWords(lane, now);
	return (
		<div className={styles.free}>
			<strong>{title}</strong>
			{text && <p>{text}</p>}
			<LiftMenu bay={lane.bay} floor={floor} today={today} />
		</div>
	);
}

// ── the hall ──

function Lane({ lane, floor, now, ctx }) {
	const { bay, on, queue } = lane;
	return (
		<section className={styles.lane} aria-label={bay.name}>
			<header>
				<h2>{bay.name}</h2>
				<span className={on?.late ? styles.alert : undefined}>{on ? tripText(on.trip) : "liber"}</span>
			</header>
			{on ? <TallCover row={on} ctx={ctx} place={on.mechanic?.name ?? "Fără mecanic"} /> : <FreeLift lane={lane} floor={floor} now={now} today={ctx.today} />}
			{queue.length > 0 && <Queue entries={queue} today={ctx.today} />}
		</section>
	);
}

/** The finished cars, parked outside. On a phone the car park is pushed along; past six cars it has two rows (`--cols`). */
function Yard({ rows, amount, ctx }) {
	const money = amount > 0 ? `${formatMoney(amount, ctx.currency, { decimals: 0 })} de încasat` : "totul e încasat";
	return (
		<section className={styles.yard} style={{ "--cols": rows.length > 6 ? Math.ceil(rows.length / 2) : rows.length }} aria-labelledby="yard">
			<header>
				<h2 id="yard">Gata, în parcare</h2>
				<p>{rows.length ? `${cars(rows.length)} · ${money}` : "nicio mașină"}</p>
			</header>
			<div className={styles.ground}>
				{rows.length > 0 && (
					<div className={styles.bays}>
						{rows.map((row) => (
							<ParkedCar key={row.id} row={row} ctx={ctx} />
						))}
					</div>
				)}
			</div>
		</section>
	);
}

/** How many lanes stand side by side when `most` fit, so that four go two by two rather than three and one. */
const side = (lanes, most) => Math.ceil(lanes / Math.ceil(lanes / most));

/** `bays`: the shop's lifts. `expected`: today's bookings still to come (expectedToday). */
export function HallView({ rows, bays, expected, now, ctx }) {
	const floor = useMemo(() => shopFloor(rows, { bays, expected, now }), [rows, bays, expected, now]);
	return (
		<>
			{bays.length ? (
				<div className={styles.lanes} style={{ "--n": bays.length, "--of4": side(bays.length, 4), "--of3": side(bays.length, 3), "--of2": side(bays.length, 2) }}>
					{floor.lanes.map((lane) => (
						<Lane key={lane.bay.id} lane={lane} floor={floor} now={now} ctx={ctx} />
					))}
				</div>
			) : (
				<div className={styles.empty}>
					<Warehouse aria-hidden />
					<strong>Niciun elevator</strong>
					<p>Adaugă-le în Setări și mașinile apar aici pe locul lor.</p>
					<Link href="/settings/#posturi" className={styles.button}>
						Deschide Setări
					</Link>
				</div>
			)}
			{floor.loose.length > 0 && (
				<section className={styles.loose} aria-labelledby="loose">
					<header>
						<h2 id="loose">Fără loc</h2>
						<span>nu au un elevator</span>
					</header>
					<Queue entries={floor.loose} today={ctx.today} />
				</section>
			)}
			<Yard {...floor.ready} ctx={ctx} />
		</>
	);
}
