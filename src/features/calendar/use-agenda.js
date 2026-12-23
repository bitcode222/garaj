"use client";

import { useMemo } from "react";
import { bookingAlert } from "@/domain/booking-warnings";
import { calendarState } from "@/domain/calendar";
import { dayOfInstant } from "@/domain/dates";
import { visitTrip } from "@/domain/visit-dates";
import { useNowMinute } from "@/lib/hooks";
import { useCollection, useSettings } from "@/lib/store/hooks";
import { selectActive, selectAppointmentsByDay } from "@/lib/store/selectors";
import { cardAlert } from "./event-card";
import { eventColor } from "./phone-event";
import { placeEvents } from "./grid-maths";
import { minuteOfDay } from "./utils";

export const EVERYBODY = "all";
export const NOBODY = "none"; // bookings without a mechanic (or with one who left)

const DRAWN_MIN = 15; // a booking is drawn at least this long, in minutes

/**
 * What the calendar draws, from the store: each day's bookings under the filters (`who`: a mechanic's id, EVERYBODY or
 * NOBODY; `hidden`: the states left out), how each one looks ({ state, alert, progress }: `progress` is how far a car in the shop is
 * along its stay, 0–1; with `colorBy`, on a phone, also its `color`), and the job it became.
 *   who           as asked, or EVERYBODY when that mechanic is gone
 *   byState(day)  the day's bookings in the states shown, whoever works on them (for the counts)
 *   shown(day)    the same, for `who` alone
 */
export function useAgenda({ who: wanted, hidden, colorBy }) {
	const { hours } = useSettings();
	const appointments = useCollection("appointments");
	const workOrders = useCollection("workOrders");
	const staff = useCollection("staff");
	const customers = useCollection("customers");
	const vehicles = useCollection("vehicles");
	const services = useCollection("services");
	const nowMinute = useNowMinute();
	const team = selectActive(staff);
	const all = selectAppointmentsByDay(appointments);
	const lookups = useMemo(() => ({ customers, vehicles, services, staff }), [customers, vehicles, services, staff]);

	// The job each booking became: the booking's own link first, then the job's.
	const orders = useMemo(() => {
		const map = new Map();
		for (const order of Object.values(workOrders)) if (order.appointmentId) map.set(order.appointmentId, order);
		for (const a of Object.values(appointments)) if (a.workOrderId && workOrders[a.workOrderId]) map.set(a.id, workOrders[a.workOrderId]);
		return map;
	}, [appointments, workOrders]);

	// How each booking looks, again every minute (a car becomes late). The warnings are checked against every booking of
	// the day: a filter does not hide a conflict.
	const looks = useMemo(() => {
		const map = new Map();
		const now = nowMinute == null ? null : new Date().toISOString();
		for (const list of all.values()) {
			for (const a of list) {
				const order = orders.get(a.id) ?? null;
				const state = calendarState(a, order);
				const settled = state === "done" || state === "no_show" || state === "cancelled";
				const alert = !now || (settled && !order) || state === "cancelled" ? null : cardAlert(bookingAlert(a, { now, order, sameDay: list, staff: team, hours }));
				const progress = now && order && state === "shop" ? visitTrip({ order, appointment: a, now }).progress : null;
				map.set(a.id, { state, alert, progress, color: colorBy && eventColor(a, state, colorBy, lookups) });
			}
		}
		return map;
	}, [all, orders, team, hours, colorBy, lookups, nowMinute]);

	// A mechanic who has left since the choice was made: everybody again.
	const who = wanted === NOBODY || team.some((person) => person.id === wanted) ? wanted : EVERYBODY;
	const mechanicOf = (a) => (a.staffId && staff[a.staffId] && staff[a.staffId].active !== false ? a.staffId : NOBODY);
	const byState = (day) => (all.get(day) ?? []).filter((a) => !hidden.includes(looks.get(a.id).state));
	const shown = (day) => byState(day).filter((a) => who === EVERYBODY || mechanicOf(a) === who);

	const rank = new Map(team.map((person, i) => [person.id, i]));
	/** A column's bookings with their minutes and their places side by side. */
	const place = (list) =>
		placeEvents(
			list.map((a) => {
				const start = minuteOfDay(a.start);
				const end = dayOfInstant(a.end) === dayOfInstant(a.start) ? minuteOfDay(a.end) : 24 * 60;
				return { appointment: a, start, end: Math.max(end, start + DRAWN_MIN), rank: rank.get(a.staffId) ?? team.length };
			}),
		);

	return { who, appointments, all, orders, looks, lookups, team, nowMinute, mechanicOf, byState, shown, place };
}
