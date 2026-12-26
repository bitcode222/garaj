"use client";

import { CarFront, Package, Phone } from "lucide-react";
import { CoverButton, CoverIconButton } from "@/components/ds/car";
import { MakeLogo, logoKey } from "@/components/ds/make-logo";
import { RecordLink } from "@/components/ds/record-link";
import { normalizePhone, telHref } from "@/domain/customer";
import { partsByOperation } from "@/domain/line-parts";
import { vehicleName } from "@/domain/vehicle";
import { workDone } from "@/domain/work-order-list";
import { makeCover, makeInk } from "@/lib/colors";
import { fmtTime, formatMoney, formatPlate, plural } from "@/lib/format";
import { WORK_ORDER_STATUS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { JobMenu } from "./job-menu";
import { useJobStep } from "./job-step";
import { jobHeadline, jobSummary } from "./job-text";
import { dayText, messageOf, pieces, placeText, sinceText, tripText, waitsFor, whenText } from "./shop-text";
import styles from "./shop-covers.module.css";

// The cars of Lucrări as the dashboard draws them (features/dashboard/job-cover.jsx on Azi's shelf), in four sizes: tall
// for one being worked on, short for one that waits, a ticket for one that needs only a yes or its keys, and the one
// parked outside. `row` is a car of domain/work-order-list.js, `ctx` what the whole page knows: { today, currency,
// settings, staffId, running }.

const WIDE = ["ford", "audi", "dacia"]; // flat logos, drawn larger to weigh the same
const isLight = (vehicle) => makeInk(vehicle?.make) !== "#ffffff";
const money = (bani, { currency }) => formatMoney(bani, currency, { decimals: 0 });
const priceOf = (row, ctx) => (row.order.lines?.length ? money(row.total, ctx) : null);
const nameOf = ({ order, vehicle }) => (vehicle?.plate ? formatPlate(vehicle.plate) : `Lucrarea #${order.number}`);

function Card({ row, kind, children }) {
	const make = row.vehicle?.make;
	return (
		<article className={cn(styles.card, styles[kind])} style={{ "--cover": makeCover(make), "--ink": makeInk(make) }} data-key={row.id}>
			{children}
		</article>
	);
}

/** The plate, as the link that covers its whole card. */
function OpenJob({ row }) {
	const { order, vehicle, customer, trip, late } = row;
	const label = [nameOf(row), vehicleName(vehicle), customer?.name, WORK_ORDER_STATUS[order.status]?.label, late && tripText(trip)].filter(Boolean).join(", ");
	return (
		<strong>
			<RecordLink type="work-order" id={order.id} className={styles.open} aria-label={label} translate="no">
				{nameOf(row)}
			</RecordLink>
		</strong>
	);
}

const Logo = ({ vehicle }) => <MakeLogo make={vehicle?.make} className={cn(styles.logo, WIDE.includes(logoKey(vehicle?.make)) && styles.wide)} />;

const Vehicle = ({ row }) => (
	<div className={styles.vehicle}>
		<OpenJob row={row} />
		<span>{vehicleName(row.vehicle) || "Mașină"}</span>
	</div>
);

/** The job's number and its state (or `pill`), over the art. */
const ArtTop = ({ order, pill }) => (
	<div className={styles.top}>
		<span translate="no">LUC #{order.number}</span>
		<span className={styles.pill}>{pill ?? WORK_ORDER_STATUS[order.status]?.label}</span>
	</div>
);

// ── the stay, as a journey ──

const Way = ({ at }) => (
	<span className={styles.way} style={{ "--at": at }} aria-hidden>
		<CarFront />
	</span>
);

/** What is left of the stay; inverted once it is over its promise. */
const Left = ({ trip }) => <span className={trip.minutesLeft < 0 ? styles.late : undefined}>{tripText(trip)}</span>;

const Stop = ({ label, at, today }) => (
	<span className={styles.stop}>
		<span>{label}</span>
		<time dateTime={at ?? undefined}>{at ? fmtTime(at) : "–:–"}</time>
		<span>{at ? dayText(at, today) : "\u00a0"}</span>
	</span>
);

/** Like a boarding pass: in on the left, out on the right, the car as far along the line as the time that passed. */
export const Trip = ({ trip, today }) => (
	<div className={styles.trip}>
		<Stop label="Intrare" at={trip.arrived} today={today} />
		<span className={styles.route}>
			<Way at={trip.progress} />
			<Left trip={trip} />
		</span>
		<Stop label="Ieșire" at={trip.exit} today={today} />
	</div>
);

/** The same on one line. */
function MiniTrip({ trip, today }) {
	const time = (at) => <time dateTime={at}>{[dayText(at, today) !== "azi" && dayText(at, today), fmtTime(at)].filter(Boolean).join(" ")}</time>;
	return (
		<div className={styles.mini}>
			{trip.arrived && time(trip.arrived)}
			<Way at={trip.progress} />
			{trip.exit && trip.minutesLeft >= 0 ? time(trip.exit) : <Left trip={trip} />}
		</div>
	);
}

// ── what is done to it ──

/** The job's first `max` operations, each with its parts, then how many more there are. Without any, what the client asked for. */
function Operations({ order, max }) {
	const { operations, loose } = partsByOperation(order.lines);
	if (!operations.length) {
		return (
			<>
				<div className={styles.operation}>
					<strong>{jobHeadline(order)}</strong>
				</div>
				<span className={styles.more}>{jobSummary(order)}</span>
			</>
		);
	}
	const others = operations.length - max;
	const rest = [others > 0 && `+ ${plural(others, "operație", "operații")}`, loose > 0 && `${pieces(loose)} fără operație`].filter(Boolean).join(" · ");
	return (
		<>
			{operations.slice(0, max).map(({ line, parts }) => (
				<div key={line.id} className={cn(styles.operation, operations.length > 1 && styles.one)}>
					<strong>{line.description || "Operație"}</strong>
					{parts > 0 && <span>{pieces(parts)}</span>}
				</div>
			))}
			{rest && <span className={styles.more}>{rest}</span>}
		</>
	);
}

// ── what can be done ──

function Step({ row, ctx }) {
	const step = useJobStep(row, ctx);
	if (!step) return null;
	return (
		<CoverButton icon={step.icon} onClick={step.run} aria-label={`${step.label}, ${nameOf(row)}`} data-step>
			{step.label}
		</CoverButton>
	);
}

const Actions = ({ row, ctx }) => (
	<div className={styles.actions}>
		<Step row={row} ctx={ctx} />
		<JobMenu order={row.order} customer={row.customer} message={messageOf(row, ctx.settings)} light={isLight(row.vehicle)} label={`Mai multe pentru ${nameOf(row)}`} />
	</div>
);

function Call({ customer, vehicle }) {
	const phone = normalizePhone(customer?.phone);
	return phone ? <CoverIconButton icon={Phone} label={`Sună: ${customer.name}`} light={isLight(vehicle)} href={telHref(phone)} /> : null;
}

// ── the four sizes ──

/** A car being worked on. `place`: who has it and where it stands, unless the page already says where. */
export function TallCover({ row, ctx, place = placeText(row.mechanic?.name, row.bay?.name) }) {
	const { order, customer, vehicle, trip } = row;
	return (
		<Card row={row} kind="tall">
			<div className={styles.art}>
				<ArtTop order={order} />
				<Logo vehicle={vehicle} />
				<div className={styles.who}>
					<Vehicle row={row} />
					<strong className={styles.owner}>{customer?.name ?? "Client nou"}</strong>
				</div>
			</div>
			<Trip trip={trip} today={ctx.today} />
			<div className={styles.body}>
				<Operations order={order} max={3} />
			</div>
			<div className={cn(styles.pair, styles.foot)}>
				<span>{place}</span>
				<strong>{priceOf(row, ctx)}</strong>
			</div>
			<Actions row={row} ctx={ctx} />
		</Card>
	);
}

/** A car that waits: a lower cover, its stay on one line, and what it waits for. */
export function ShortCover({ row, ctx }) {
	const { order, customer, vehicle, mechanic, bay, trip } = row;
	const reason = waitsFor(order);
	return (
		<Card row={row} kind="short">
			<div className={styles.art}>
				<ArtTop order={order} />
				<div className={styles.who}>
					<Vehicle row={row} />
					<Logo vehicle={vehicle} />
				</div>
			</div>
			<MiniTrip trip={trip} today={ctx.today} />
			<div className={styles.body}>
				<Operations order={order} max={2} />
				<div className={styles.pair}>
					<span>{customer?.name ?? "Client nou"}</span>
					<strong>{priceOf(row, ctx)}</strong>
				</div>
				{reason ? (
					<p className={styles.reason}>
						<Package aria-hidden />
						<span>{reason}</span>
					</p>
				) : (
					<div className={styles.pair}>
						<span>{placeText(mechanic?.name, bay?.name)}</span>
					</div>
				)}
			</div>
			<Actions row={row} ctx={ctx} />
		</Card>
	);
}

/** Its price, and what there is to know about it: since when it waits, or what was paid. */
function ticketPrice(row, ctx) {
	const { order, total, left, late, trip } = row;
	if (order.status !== "ready") {
		if (!order.lines?.length) return ["–", "de completat"];
		return [money(total, ctx), late ? <Left trip={trip} /> : `făcut ${whenText(order.createdAt, ctx.today)}`];
	}
	if (total > 0 && left <= 0) return [money(total, ctx), "plătită"];
	return [money(left, ctx), left < total ? `din ${money(total, ctx)}` : `gata ${sinceText(order.dates?.ready ?? order.updatedAt, ctx.today)}`];
}

/** Nothing left to do to it but a yes from the client, or the keys: one line, the price in front. */
export function JobTicket({ row, ctx }) {
	const { order, customer, vehicle } = row;
	const [price, note] = ticketPrice(row, ctx);
	return (
		<Card row={row} kind="ticket">
			<span className={styles.stamp}>
				<Logo vehicle={vehicle} />
			</span>
			<div className={styles.id}>
				<OpenJob row={row} />
				<span>{[vehicleName(vehicle), customer?.name ?? "Client nou"].filter(Boolean).join(" · ")}</span>
				<span>{workDone(order) || "Fără operații încă"}</span>
			</div>
			<div className={styles.price}>
				<strong>{price}</strong>
				<span>{note}</span>
			</div>
			<div className={styles.go}>
				<Step row={row} ctx={ctx} />
				<Call customer={customer} vehicle={vehicle} />
			</div>
		</Card>
	);
}

/** A finished car, out in the car park until its owner comes. */
export function ParkedCar({ row, ctx }) {
	const { order, customer, vehicle, total, left } = row;
	return (
		<Card row={row} kind="parked">
			<div className={styles.art}>
				<ArtTop order={order} pill={sinceText(order.dates?.ready ?? order.updatedAt, ctx.today)} />
				<div className={styles.who}>
					<Vehicle row={row} />
					<Logo vehicle={vehicle} />
				</div>
			</div>
			<div className={cn(styles.pair, styles.owes)}>
				<span>{customer?.name ?? "Client nou"}</span>
				<strong>{total > 0 && left <= 0 ? "Plătită" : money(left, ctx)}</strong>
			</div>
			<div className={styles.actions}>
				<Step row={row} ctx={ctx} />
				<Call customer={customer} vehicle={vehicle} />
			</div>
		</Card>
	);
}
