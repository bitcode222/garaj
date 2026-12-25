import { DomainError } from "./errors.js";
import { partOperation } from "./line-parts.js";

// How each operation (labor line) of a job ended, and their order. Beside `done`, a line may carry `outcome`:
// "incomplete" (begun, not finished: it stays on the invoice), "impossible" (it cannot be done) or "cancelled" (no longer
// wanted), with `outcomeReason`. The last two take the operation and its parts off the job: they are `refused`, as a line
// the client said no to, so totals, stock and the invoice skip them; its parts remember it in `refusedWith` and come
// back with it. `note` is the shop's own note on a line. None of this is ever billed or printed.

export const OPERATION_STATES = ["todo", "done", "incomplete", "impossible", "cancelled"];
/** What an invoice line must not take along from the job's line. */
export const SHOP_FIELDS = ["operationId", "note", "outcome", "outcomeReason", "refusedWith"];

const without = (line, fields) => Object.fromEntries(Object.entries(line).filter(([key]) => !fields.includes(key)));

export const isOffState = (state) => state === "impossible" || state === "cancelled";
/** Taken off by the shop, not by the client: a later yes to the deviz does not bring it back. */
export const isTakenOff = (line) => isOffState(line.outcome) || Boolean(line.refusedWith);
export const operationState = (line) => line.outcome ?? (line.done ? "done" : "todo");

/** The operations to show on a job: its labor lines, with the ones taken off but not those the client refused. */
export const jobOperations = (lines) => (lines ?? []).filter((line) => line.kind === "labor" && (!line.refused || isTakenOff(line)));

/** The parts of an operation, also of one that was taken off. */
export const operationParts = (lines, id) => (lines ?? []).filter((line) => line.kind === "part" && (line.refusedWith === id || line.operationId === id || partOperation(line, lines)?.id === id));

/** The lines with one operation in another state (OPERATION_STATES), its parts following it off the job and back. */
export function withOperationState(lines, id, state, { reason = "" } = {}) {
	const line = (lines ?? []).find((l) => l.id === id);
	if (!line) throw new DomainError("line_not_found", "Linia nu mai există.");
	if (!OPERATION_STATES.includes(state)) throw new DomainError("invalid", "Starea nu există.");
	const off = isOffState(state);
	const wasOff = isOffState(line.outcome);
	const parts = new Set(off && !wasOff ? operationParts(lines, id).filter((part) => !part.refused).map((part) => part.id) : []);
	return lines.map((l) => {
		if (l.id === id) {
			const next = { ...without(l, ["outcome", "outcomeReason", ...(wasOff ? ["refused"] : [])]), done: state === "done" };
			if (off) next.refused = true;
			if (state === "todo" || state === "done") return next;
			return { ...next, outcome: state, ...(reason.trim() ? { outcomeReason: reason.trim() } : null) };
		}
		if (parts.has(l.id)) return { ...l, operationId: id, refused: true, refusedWith: id };
		if (!off && l.refusedWith === id) return without(l, ["refused", "refusedWith"]);
		return l;
	});
}

/** The lines with an operation moved to place `to` among the job's operations, its parts right after it; other lines last. */
export function moveOperation(lines, id, to) {
	const order = jobOperations(lines);
	const from = order.findIndex((line) => line.id === id);
	const place = Math.max(0, Math.min(order.length - 1, to));
	if (from < 0 || place === from) return lines;
	const [moved] = order.splice(from, 1);
	order.splice(place, 0, moved);
	const placed = new Set();
	const next = [];
	for (const line of order.flatMap((operation) => [operation, ...operationParts(lines, operation.id)])) {
		if (placed.has(line.id)) continue;
		placed.add(line.id);
		next.push(line);
	}
	return [...next, ...lines.filter((line) => !placed.has(line.id))];
}

/** The lines with a second, untouched copy of an operation and its parts right after it. `newId()` names each copy. */
export function copyOperation(lines, id, newId) {
	const line = lines.find((l) => l.id === id);
	if (!line) throw new DomainError("line_not_found", "Linia nu mai există.");
	const fresh = (l) => without(l, ["done", "refused", "refusedWith", "outcome", "outcomeReason", "note"]);
	const parts = operationParts(lines, id);
	const copy = { ...fresh(line), id: newId() };
	const copies = [copy, ...parts.map((part) => ({ ...fresh(part), id: newId(), operationId: copy.id }))];
	const own = new Set(parts.map((part) => part.id));
	// With a second operation, parts nobody placed would no longer be the first one's.
	const kept = lines.map((l) => (own.has(l.id) ? { ...l, operationId: id } : l));
	const last = kept.findLastIndex((l) => l.id === id || own.has(l.id));
	return [...kept.slice(0, last + 1), ...copies, ...kept.slice(last + 1)];
}
