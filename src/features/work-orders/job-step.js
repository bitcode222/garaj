import { WO_NEXT } from "@/domain/work-order";
import { runningEntry } from "@/domain/work-clock";
import { WORK_ORDER_STATUS } from "@/lib/labels";
import { restoreWorkOrder, startWork } from "@/lib/store/actions";
import { toast } from "@/lib/toast";
import { primaryAction } from "./job-action";
import { useJobMoves } from "./job-state";

/** Does something to jobs and says it in a toast that takes it back. `before`: [job, its booking] pairs, as they were. */
export function withUndo(text, before, run) {
	const attempt = (fn) => {
		try {
			fn();
			return true;
		} catch (error) {
			toast.error(error.message);
			return false;
		}
	};
	const undo = () => attempt(() => before.forEach(([order, appointment]) => restoreWorkOrder(order, appointment)));
	if (attempt(run)) toast.success(text, { action: { label: "Anulează", onClick: undo } });
}

/** Starts the clock on a job. Taking it back also starts again the one it stopped: a mechanic works on one job at a time. */
function start({ order, appointment }, { staffId, running }) {
	const stopped = running.filter((other) => other.id !== order.id && (runningEntry(other).staffId ?? null) === staffId);
	withUndo(`Lucrarea #${order.number}: ${WORK_ORDER_STATUS.in_progress.label}`, [[order, appointment], ...stopped.map((other) => [other])], () => startWork(order.id, { staffId }));
}

/**
 * The one button of a car on Lucrări: `{ label, icon, run }`, as everywhere else (job-action.js), but a click here moves
 * the car to another stage, so each one can be taken back, and handing over a car without an invoice asks first.
 */
export function useJobStep(row, ctx) {
	const { order, invoice, appointment } = row;
	const { flow, perform } = useJobMoves({ order, invoice, appointment });
	const action = primaryAction(order, { staffId: ctx.staffId });
	if (!action || order.status === "in_progress") return action; // pause and continue: the same button takes it back
	return { ...action, run: () => (WO_NEXT[order.status] === "in_progress" ? start(row, ctx) : perform(flow.next)) };
}
