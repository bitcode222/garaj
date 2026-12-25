"use client";

import { useState } from "react";
import { Check, ChevronDown, ChevronUp, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { Field, MoneyInput, NumberInput } from "@/components/ds/inputs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { operationLines, partOperation, partsByOperation } from "@/domain/line-parts";
import { resumeLineId, runningEntry, runningLineId, steps, workedMs } from "@/domain/work-clock";
import { useTick } from "@/features/running/running-job";
import { fmtHours, fmtWorkOrder } from "@/lib/format";
import { getState } from "@/lib/store/store";
import { blankLine, setLineDone, startWork, stopWork } from "@/lib/store/actions";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { clockText } from "./job-text";
import styles from "./job-page.module.css";

/**
 * What is to do to the car, on its colour, once the client accepted the deviz: the operation worked on (or the next
 * one) with the others tucked behind it; "Vezi toate" opens them as rows. Each has its own clock, and can be ticked off,
 * changed or removed. `fixed`: the invoice is out, so the lines stay as they are; `readOnly`: the job is closed.
 */
export function JobOperations({ order, onLines, flush, staff, readOnly, fixed }) {
	const [open, setOpen] = useState(false);
	const [editing, setEditing] = useState(null);
	const running = runningLineId(order);
	const now = useTick(Boolean(running));
	const operations = operationLines(order.lines);
	const { done, total } = operations.length ? steps(order) : { done: 0, total: 0 };
	const { operations: counted } = partsByOperation(order.lines);
	const first = operations.find((line) => line.id === (running ?? resumeLineId(order))) ?? operations.at(-1);
	const folded = !open && !editing && operations.length > 1;

	// What is still being typed is saved first, or it would write the old lines over the change.
	const run = (action) => {
		try {
			flush();
			action();
		} catch (error) {
			toast.error(error.message);
		}
	};
	const start = (line) =>
		run(() => {
			const staffId = line.staffId ?? order.staffId ?? null;
			const other = Object.values(getState().workOrders).find((job) => job.id !== order.id && runningEntry(job) && (runningEntry(job).staffId ?? null) === staffId);
			if (line.done) setLineDone(order.id, line.id, false);
			startWork(order.id, { staffId, lineId: line.id });
			const stopped = other && !runningEntry(getState().workOrders[other.id]);
			if (stopped) toast.info(`S-a oprit ceasul la lucrarea ${fmtWorkOrder(other.number)}: un mecanic lucrează la o singură mașină.`);
		});
	const patch = (id, change) => onLines(order.lines.map((line) => (line.id === id ? { ...line, ...change } : line)));
	const remove = (line) => {
		const before = order.lines;
		// Its own parts go with it.
		const parts = before.filter((part) => part.kind === "part" && operations.length > 1 && partOperation(part, before)?.id === line.id);
		if (line.id === running) run(() => stopWork(order.id));
		const gone = new Set([line.id, ...parts.map((part) => part.id)]);
		onLines(before.filter((l) => !gone.has(l.id)));
		toast.success(`Șters: ${line.description || "operație"}${parts.length ? ` și ${parts.length === 1 ? "piesa ei" : "piesele ei"}` : ""}`, { action: { label: "Anulează", onClick: () => onLines(before) } });
	};
	const add = () => {
		const line = { ...blankLine("labor"), staffId: order.staffId ?? null };
		onLines([...order.lines, line]);
		setEditing(line.id);
	};
	const endEdit = (line) => {
		if (!line.description.trim() && !line.refId) onLines(order.lines.filter((l) => l.id !== line.id));
		setEditing(null);
	};

	const card = (line) => {
		if (line.id === editing) return <OperationForm key={line.id} line={line} staff={staff} onChange={(change) => patch(line.id, change)} onDone={() => endEdit(line)} />;
		const on = line.id === running;
		const parts = counted.find((entry) => entry.line.id === line.id)?.parts ?? 0;
		const mechanic = staff.find((member) => member.id === (line.staffId ?? order.staffId));
		// Time logged for no operation in particular shows on the one it runs on.
		const loose = on && !runningEntry(order).lineId ? Date.parse(now) - Date.parse(runningEntry(order).start) : 0;
		const worked = workedMs(order, now, line.id) + Math.max(0, loose);
		return (
			<li key={line.id} className={cn(styles.op, on && styles.on, line.done && styles.done)} data-operation={line.id}>
				<button type="button" className={styles.tick} aria-pressed={Boolean(line.done)} aria-label={`Gata: ${line.description || "operație"}`} disabled={readOnly} onClick={() => run(() => setLineDone(order.id, line.id, !line.done, { clock: "stop" }))}>
					{line.done && <Check className="size-3.5 stroke-3" aria-hidden />}
				</button>
				<div className="min-w-0 flex-1">
					<p className={styles.opName}>{line.description || "Operație fără nume"}</p>
					<p className="text-[12.5px] opacity-80">{[mechanic?.name, fmtHours(line.qty), parts > 0 && `${parts} ${parts === 1 ? "piesă" : "piese"}`].filter(Boolean).join(" · ")}</p>
				</div>
				{(on || worked > 0) && <span className="text-[13.5px] font-semibold tabular-nums">{clockText(worked)}</span>}
				{!readOnly && (
					<button type="button" className={cn(styles.round, styles.play)} aria-label={`${on ? "Pauză" : "Pornește"}: ${line.description || "operație"}`} onClick={() => (on ? run(() => stopWork(order.id)) : start(line))}>
						{on ? <Pause className="size-3.5 fill-current" aria-hidden /> : <Play className="size-3.5 fill-current" aria-hidden />}
					</button>
				)}
				{!fixed && (
					<>
						<button type="button" className={styles.round} aria-label={`Modifică: ${line.description || "operație"}`} onClick={() => setEditing(line.id)}>
							<Pencil className="size-4" aria-hidden />
						</button>
						<button type="button" className={styles.round} aria-label={`Șterge: ${line.description || "operație"}`} onClick={() => remove(line)}>
							<Trash2 className="size-4" aria-hidden />
						</button>
					</>
				)}
			</li>
		);
	};

	return (
		<section className={styles.ops} aria-label="De făcut">
			<div className="mb-2 flex items-center gap-2.5 text-[13px]">
				<h2 className="font-semibold">De făcut</h2>
				<span className="flex-1 opacity-80">{total ? `${done} din ${total} gata` : "nicio operație încă"}</span>
				{!fixed && (
					<button type="button" className={styles.quiet} onClick={add}>
						<Plus className="size-3.5" aria-hidden /> Adaugă
					</button>
				)}
				{operations.length > 1 && !editing && (
					<button type="button" className={styles.quiet} aria-expanded={open} onClick={() => setOpen(!open)}>
						{open ? "Strânge" : `Vezi toate ${operations.length}`}
						{open ? <ChevronUp className="size-3.5" aria-hidden /> : <ChevronDown className="size-3.5" aria-hidden />}
					</button>
				)}
			</div>
			{operations.length > 0 && <ul className={cn(styles.list, folded && styles.stack)}>{folded ? card(first) : operations.map(card)}</ul>}
		</section>
	);
}

function OperationForm({ line, staff, onChange, onDone }) {
	return (
		<li className={styles.form} onKeyDown={(event) => (event.key === "Enter" && event.target.tagName === "INPUT") || event.key === "Escape" ? onDone() : undefined}>
			<Field label="Operație" className={styles.formName}>
				{(id) => <Input id={id} autoFocus value={line.description} onChange={(event) => onChange({ description: event.target.value })} />}
			</Field>
			<Field label="Ore">{(id) => <NumberInput id={id} value={line.qty} onValueChange={(qty) => onChange({ qty: qty ?? 0 })} />}</Field>
			<Field label="Tarif pe oră">{(id) => <MoneyInput id={id} value={line.unitPrice} onValueChange={(unitPrice) => onChange({ unitPrice })} />}</Field>
			<Field label="Mecanic">
				{(id) => (
					<Select value={line.staffId ?? "none"} onValueChange={(value) => onChange({ staffId: value === "none" ? null : value })}>
						<SelectTrigger id={id} className="w-full">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="none">Nealocat</SelectItem>
							{staff.map((member) => (
								<SelectItem key={member.id} value={member.id}>
									{member.name}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				)}
			</Field>
			<Button onClick={onDone}>Gata</Button>
		</li>
	);
}
