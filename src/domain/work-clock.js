import { DomainError } from "./errors.js";
import { uid } from "./ids.js";
import { withOperationState } from "./operations.js";
import { canTransition, isOpen, transition } from "./work-order.js";

// The running job (docs/IOS-NATIVE.md §9, look 3 part 4): a job keeps a time log of who worked on
// it and when, `timeLog: [{ id, staffId, start, end }]` (instants; `end` null while running), and
// its lines can be ticked off as done (`line.done`). A mechanic works on one job at a time:
// starting another stops theirs. `lineId` in an entry (optional) is the operation it was worked on: each has its own time.

/** The open entry of a job's time log, or null. */
export const runningEntry = (order) => (order.timeLog ?? []).find((e) => !e.end) ?? null;

export const isRunning = (order) => runningEntry(order) != null;

/** Milliseconds worked on a job, or on one of its operations (`lineId`); a running entry counts up to `now`. */
export function workedMs(order, now, lineId = null) {
	return (order.timeLog ?? []).filter((e) => !lineId || e.lineId === lineId).reduce((sum, e) => sum + Math.max(0, Date.parse(e.end ?? now) - Date.parse(e.start)), 0);
}

/**
 * A stretch of logged work with new ends (dragged on the Agendă's day). `end` null keeps a running entry running; the
 * start must come before the end (and before `now` while running), and the entry must not overlap the job's others.
 */
export function setEntrySpan(order, entryId, { start, end }, { now }) {
	const entry = (order.timeLog ?? []).find((e) => e.id === entryId);
	if (!entry) throw new DomainError("not_found", "Intervalul de lucru nu mai există.");
	const nextEnd = entry.end ? end : null;
	if (!start || Number.isNaN(Date.parse(start))) throw new DomainError("invalid", "Ora de început nu e validă.");
	if (Date.parse(start) >= Date.parse(nextEnd ?? now)) throw new DomainError("invalid", "Începutul trebuie să fie înaintea sfârșitului.");
	if (Date.parse(start) > Date.parse(now)) throw new DomainError("invalid", "Lucrul nu poate începe în viitor.");
	const clash = order.timeLog.some((e) => e.id !== entryId && Date.parse(e.start) < Date.parse(nextEnd ?? now) && Date.parse(start) < Date.parse(e.end ?? now));
	if (clash) throw new DomainError("overlap", "Se suprapune cu alt interval lucrat la aceeași lucrare.");
	return { ...order, timeLog: order.timeLog.map((e) => (e.id === entryId ? { ...e, start, end: nextEnd } : e)), updatedAt: now };
}

/** Stops a job's clock at `now`; a job that is not running comes back unchanged. */
export function stopClock(order, { now }) {
	if (!isRunning(order)) return order;
	return { ...order, timeLog: order.timeLog.map((e) => (e.end ? e : { ...e, end: now })), updatedAt: now };
}

/**
 * Starts work on a job: moves it to "in progress" when it is elsewhere, opens a time entry for
 * the mechanic, and stops the same mechanic's other running job. Returns `{ order, stopped }`,
 * `stopped` being the other jobs as they are after their clock stopped. `lineId`: the operation
 * worked on; a job already running on another one moves its clock there.
 */
export function startWork(order, { staffId = null, now, orders = [], id = uid(), lineId = null }) {
	if (!isOpen(order)) throw new DomainError("job_closed", "Lucrarea e închisă. Redeschide-o ca să lucrezi la ea.");
	if (isRunning(order) && (!lineId || runningEntry(order).lineId === lineId)) return { order, stopped: [] };
	let next = stopClock(order, { now });
	if (order.status !== "in_progress") {
		if (!canTransition(order.status, "in_progress")) throw new DomainError("invalid_transition", "Lucrarea nu poate trece în lucru.");
		next = transition(order, "in_progress", { now });
	}
	next = { ...next, timeLog: [...(next.timeLog ?? []), { id, staffId, start: now, end: null, ...(lineId ? { lineId } : null) }], updatedAt: now };
	const stopped = orders
		.filter((o) => o.id !== order.id && isRunning(o) && (runningEntry(o).staffId ?? null) === staffId)
		.map((o) => stopClock(o, { now }));
	return { order: next, stopped };
}

/** The steps of a job: its labor lines (all lines when it has none), refused ones left out. One left incomplete is not the current one. */
export function steps(order) {
	const lines = (order.lines ?? []).filter((l) => !l.refused);
	const labor = lines.filter((l) => l.kind === "labor");
	const list = labor.length ? labor : lines;
	return { total: list.length, done: list.filter((l) => l.done).length, current: list.find((l) => !l.done && !l.outcome) ?? null };
}

/** The operation being worked on: the one the clock was started for, else the first one not done. Null when not running. */
export function runningLineId(order) {
	const entry = runningEntry(order);
	if (!entry) return null;
	const own = (order.lines ?? []).find((l) => l.id === entry.lineId);
	return own?.id ?? steps(order).current?.id ?? null;
}

/** The operation work goes on with: the last one worked on if it is not done, else the first not done. */
export function resumeLineId(order) {
	const last = (order.timeLog ?? []).at(-1)?.lineId;
	return (order.lines ?? []).find((l) => l.id === last && !l.done && !l.outcome && !l.refused)?.id ?? steps(order).current?.id ?? null;
}

/** Puts a line in one of OPERATION_STATES (operations.js), `reason` saying why it was not finished. */
export const setLineState = (order, lineId, state, { now, reason }) => ({ ...order, lines: withOperationState(order.lines, lineId, state, { reason }), updatedAt: now });

/** Ticks a line off as done, or back. */
export const setLineDone = (order, lineId, done, { now }) => setLineState(order, lineId, done ? "done" : "todo", { now });

/**
 * Work nobody started the clock for, added after the fact (`lineId`: on which operation). Checked as any other stretch:
 * see setEntrySpan; it must also be over by now.
 */
export function addEntry(order, { id = uid(), staffId = null, lineId = null, start, end }, { now }) {
	if (!end || Number.isNaN(Date.parse(end))) throw new DomainError("invalid", "Ora de sfârșit nu e validă.");
	if (Date.parse(end) > Date.parse(now)) throw new DomainError("invalid", "Lucrul nu poate fi în viitor.");
	const timeLog = [...(order.timeLog ?? []), { id, staffId, start, end, ...(lineId ? { lineId } : null) }];
	const next = setEntrySpan({ ...order, timeLog }, id, { start, end }, { now });
	return { ...next, timeLog: [...next.timeLog].sort((a, b) => Date.parse(a.start) - Date.parse(b.start)) };
}

/** Takes a stretch out of the time log. */
export function removeEntry(order, entryId, { now }) {
	if (!(order.timeLog ?? []).some((e) => e.id === entryId)) throw new DomainError("not_found", "Intervalul de lucru nu mai există.");
	return { ...order, timeLog: order.timeLog.filter((e) => e.id !== entryId), updatedAt: now };
}

/** The jobs whose clock runs, the most recently started first. */
export function runningJobs(orders) {
	return orders
		.filter((o) => isOpen(o) && isRunning(o))
		.sort((a, b) => runningEntry(b).start.localeCompare(runningEntry(a).start));
}
