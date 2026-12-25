"use client";

import { useState } from "react";
import { Undo2 } from "lucide-react";
import { toast } from "@/lib/toast";
import { useConfirm } from "@/components/ds/confirm";
import { Field } from "@/components/ds/inputs";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { jobFlow } from "@/domain/flow";
import { WORK_ORDER_STATUS } from "@/lib/labels";
import { restoreWorkOrder, setWorkOrderStatus } from "@/lib/store/actions";

const label = (status) => WORK_ORDER_STATUS[status].label;

/** What the next move is called on its button. */
export function nextLabel(move) {
	if (!move) return null;
	if (move.id === "resume") return "Piesele au sosit";
	if (move.id === "reactivate") return "Reactivează";
	return { approved: "Aprobă devizul", in_progress: "Începe lucrul", ready: "Marchează gata", delivered: "Predă mașina" }[move.to] ?? label(move.to);
}

/**
 * A job's moves (docs/VISIT-FLOW.md §6.2), shared by the state pill of its page and its
 * menu: the flow, `perform(move)` (asks first when the move needs it, opens a panel for the moves
 * that take a reason), and the open panel. Every change can be undone from its toast; the
 * booking that followed the job is put back too. `beforeMove` saves edits still being typed.
 */
export function useJobMoves({ order, invoice, appointment, beforeMove }) {
	const confirm = useConfirm();
	const [panel, setPanel] = useState(null); // cancel · reopen · pause
	const flow = jobFlow(order, { invoice });

	const apply = (to, reason = "") => {
		beforeMove?.();
		const previous = order;
		const previousAppointment = appointment ?? null;
		try {
			setWorkOrderStatus(order.id, to, { reason });
			setPanel(null);
			toast.success(`Lucrarea #${order.number}: ${label(to)}`, {
				action: {
					label: "Anulează",
					onClick: () => {
						try {
							restoreWorkOrder(previous, previousAppointment);
						} catch (error) {
							toast.error(error.message);
						}
					},
				},
			});
		} catch (error) {
			toast.error(error.message);
		}
	};

	const perform = async (move) => {
		if (!move.allowed) {
			toast.info(move.reason);
			return;
		}
		if (move.id === "cancel" || move.id === "reopen" || move.id === "pause") {
			setPanel(move.id);
			return;
		}
		if (move.confirm) {
			const skipping = move.skipped?.length > 0;
			const unbilled = move.to === "delivered" && !flow.invoiced;
			const ok = await confirm({
				title: skipping ? `Sari la ${label(move.to)}?` : "Mașina nu are factură emisă",
				description: [
					skipping ? `${move.skipped.map(label).join(", ")} ${move.skipped.length === 1 ? "rămâne marcat" : "rămân marcate"} „sărit”.` : null,
					unbilled ? "O poți preda acum și factura ulterior (ex. flote cu facturare lunară)." : null,
				]
					.filter(Boolean)
					.join(" "),
				confirmLabel: skipping ? `Sari la ${label(move.to)}` : "Predă fără factură",
			});
			if (!ok) return;
		}
		apply(move.to);
	};

	return { flow, perform, apply, panel, setPanel };
}

/** The panel that asks why (cancel · reopen · pause), over the page. */
export function JobReasonDialog({ moves }) {
	return (
		<Dialog open={Boolean(moves.panel)} onOpenChange={(open) => !open && moves.setPanel(null)}>
			<DialogContent showCloseButton={false} className="border-0 bg-transparent p-0 shadow-none sm:max-w-md [&>div]:bg-popover">
				<DialogTitle className="sr-only">{{ cancel: "Anulează lucrarea", pause: "Așteaptă piese", reopen: "Redeschide lucrarea" }[moves.panel] ?? "Lucrare"}</DialogTitle>
				<JobReasonPanel moves={moves} />
			</DialogContent>
		</Dialog>
	);
}

/** The open reason panel of `useJobMoves` (cancel · reopen · pause), or nothing. */
function JobReasonPanel({ moves }) {
	const { flow, apply, panel, setPanel } = moves;
	const close = () => setPanel(null);
	if (panel === "cancel") return <ReasonPanel title="Anulezi lucrarea?" placeholder="ex. clientul a renunțat" saveLabel="Anulează lucrarea" destructive onSave={(reason) => apply("cancelled", reason)} onClose={close} />;
	if (panel === "pause") return <ReasonPanel title="Ce piesă așteptați?" placeholder="ex. plăcuțe frână, vin joi" saveLabel="Așteaptă piese" onSave={(reason) => apply("waiting_parts", reason)} onClose={close} optional />;
	if (panel === "reopen")
		return (
			<ReasonPanel
				title="Redeschizi lucrarea?"
				placeholder="ex. clientul a revenit cu aceeași problemă"
				saveLabel="Redeschide"
				note={flow.invoiced ? "Factura e emisă, așa că liniile rămân blocate. Pentru alte linii: stornează și refă factura." : "Revine la Gata; mașina apare din nou în service."}
				onSave={(reason) => apply("ready", reason)}
				onClose={close}
			/>
		);
	return null;
}

/** A move that takes a few words (why it was cancelled, why it was reopened, which part it waits for). */
function ReasonPanel({ title, placeholder, note, saveLabel, onSave, onClose, destructive = false, optional = true }) {
	const [reason, setReason] = useState("");
	return (
		<div className="space-y-3 rounded-lg border p-4">
			<p className="text-sm font-semibold">{title}</p>
			{note && <p className="text-xs text-muted-foreground">{note}</p>}
			<Field label={optional ? "Motiv (opțional)" : "Motiv"}>{(id) => <Input id={id} autoFocus value={reason} onChange={(event) => setReason(event.target.value)} placeholder={placeholder} onKeyDown={(event) => event.key === "Enter" && onSave(reason)} />}</Field>
			<div className="flex flex-wrap justify-end gap-2">
				<Button variant="outline" className="max-md:h-11 max-md:flex-1" onClick={onClose}>
					<Undo2 /> Renunță
				</Button>
				<Button variant={destructive ? "destructive" : "default"} className="max-md:h-11 max-md:flex-1" onClick={() => onSave(reason)}>
					{saveLabel}
				</Button>
			</div>
		</div>
	);
}
