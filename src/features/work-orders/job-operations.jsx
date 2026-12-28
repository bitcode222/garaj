"use client";

import { useState } from "react";
import { BookOpen, ChevronDown, ChevronUp, Plus } from "lucide-react";
import { Field, MoneyInput, NumberInput } from "@/components/ds/inputs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { dayOfInstant, todayISO } from "@/domain/dates";
import { uid } from "@/domain/ids";
import { partsByOperation } from "@/domain/line-parts";
import { copyOperation, isOffState, jobOperations, moveOperation, operationParts, operationState } from "@/domain/operations";
import { resumeLineId, runningEntry, runningLineId, steps, workedMs } from "@/domain/work-clock";
import { CatalogPicker } from "@/features/lines/catalog-picker";
import { useTick } from "@/features/running/running-job";
import { fmtDate, fmtHours, fmtTime, fmtWorkOrder } from "@/lib/format";
import { OPERATION_STATE } from "@/lib/labels";
import { getState } from "@/lib/store/store";
import { blankLine, setLineState, startWork, stopWork } from "@/lib/store/actions";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { Glide } from "./glide";
import { OperationCard } from "./operation-card";
import { OperationSheet } from "./operation-sheet";
import { useReorder } from "./use-reorder";
import styles from "./job-page.module.css";

/**
 * What is to do to the car, on its colour, once the client accepted the deviz: cards to drag into order; "Strânge" tucks
 * them behind the one worked on (or the next one). Each has its own clock (start, then pause or done; paused: go on, done or stop),
 * how it ended (src/domain/operations.js) and a note; the pencil opens everything about it (operation-sheet.jsx).
 * `fixed`: the invoice is out, so what is billed stays as it is; `readOnly`: the job is closed.
 */
export function JobOperations({ order, onLines, flush, staff, vatPayer, readOnly, fixed }) {
	const [open, setOpen] = useState(true);
	const [adding, setAdding] = useState(null); // the operation just added, still being named
	const [editing, setEditing] = useState(null); // the one open in the sheet
	const [panel, setPanel] = useState(null); // { id, kind: "note" | "reason" } written on its card
	const [picker, setPicker] = useState(false);
	const running = runningLineId(order);
	const now = useTick(Boolean(running));
	const operations = jobOperations(order.lines);
	const wanted = operations.filter((line) => !line.refused);
	const { done, total } = wanted.length ? steps(order) : { done: 0, total: 0 };
	const { operations: counted } = partsByOperation(order.lines);
	const first = operations.find((line) => line.id === (panel?.id ?? running ?? resumeLineId(order))) ?? operations.at(-1);
	const folded = !open && !adding && operations.length > 1;
	const sheet = editing && operations.find((line) => line.id === editing);

	// What is still being typed is saved first, or it would write the old lines over the change.
	const run = (action) => {
		try {
			flush();
			action();
			return true;
		} catch (error) {
			toast.error(error.message);
			return false;
		}
	};
	const workedOn = (line) => {
		// Time logged for no operation in particular shows on the one it runs on.
		const loose = line.id === running && !runningEntry(order).lineId ? Date.parse(now) - Date.parse(runningEntry(order).start) : 0;
		return workedMs(order, now, line.id) + Math.max(0, loose);
	};
	const patch = (id, change) => onLines(order.lines.map((line) => (line.id === id ? { ...line, ...change } : line)));
	const move = (id, to) => onLines(moveOperation(order.lines, id, to));
	const actions = {
		patch,
		move,
		edit: (line) => setEditing(line.id),
		write: (line, kind) => setPanel(line ? { id: line.id, kind } : null),
		pause: () => run(() => stopWork(order.id)),
		// Ends it, from its running or its paused clock: "done", or "incomplete" for Stop, which asks why. Undo puts it back as it was.
		finish: (line, state) => {
			const ran = line.id === running;
			if (!run(() => setLineState(order.id, line.id, state))) return;
			setPanel(state === "incomplete" ? { id: line.id, kind: "reason" } : null);
			toast.success(`${state === "done" ? "Gata" : "Oprit, neterminat"}: ${line.description || "operație"}`, {
				action: {
					label: "Anulează",
					onClick: () => {
						setPanel(null);
						run(() => {
							setLineState(order.id, line.id, "todo");
							if (ran) startWork(order.id, { staffId: line.staffId ?? order.staffId ?? null, lineId: line.id });
						});
					},
				},
			});
		},
		start: (line) =>
			run(() => {
				const staffId = line.staffId ?? order.staffId ?? null;
				const other = Object.values(getState().workOrders).find((job) => job.id !== order.id && runningEntry(job) && (runningEntry(job).staffId ?? null) === staffId);
				if (operationState(line) !== "todo") setLineState(order.id, line.id, "todo");
				startWork(order.id, { staffId, lineId: line.id });
				const stopped = other && !runningEntry(getState().workOrders[other.id]);
				if (stopped) toast.info(`S-a oprit ceasul la lucrarea ${fmtWorkOrder(other.number)}: un mecanic lucrează la o singură mașină.`);
			}),
		// `quiet`: from the sheet, which has its own place for the reason and says what the state means.
		setState: (line, state, { quiet = false } = {}) => {
			const was = { state: operationState(line), reason: line.outcomeReason };
			if (!run(() => setLineState(order.id, line.id, state))) return;
			setPanel(null);
			if (quiet || !OPERATION_STATE[state].reasons) return;
			setPanel({ id: line.id, kind: "reason" });
			if (isOffState(state) && !isOffState(was.state)) {
				toast.success(`${OPERATION_STATE[state].label}: ${line.description || "operație"}. Nu mai intră în total și pe factură.`, {
					action: {
						label: "Anulează",
						onClick: () => {
							setPanel(null);
							run(() => setLineState(order.id, line.id, was.state, { reason: was.reason }));
						},
					},
				});
			}
		},
		copy: (line) => {
			onLines(copyOperation(order.lines, line.id, uid));
			setOpen(true);
		},
		remove: (line) => {
			const before = order.lines;
			// Its own parts go with it.
			const parts = operations.length > 1 || line.refused ? operationParts(before, line.id) : [];
			if (line.id === running) run(() => stopWork(order.id));
			const gone = new Set([line.id, ...parts.map((part) => part.id)]);
			onLines(before.filter((l) => !gone.has(l.id)));
			toast.success(`Șters: ${line.description || "operație"}${parts.length ? ` și ${parts.length === 1 ? "piesa ei" : "piesele ei"}` : ""}`, { action: { label: "Anulează", onClick: () => onLines(before) } });
		},
	};
	const { dragging, grip, style } = useReorder(move);

	const add = () => {
		const line = { ...blankLine("labor"), staffId: order.staffId ?? null };
		onLines([...order.lines, line]);
		setAdding(line.id);
	};
	const endAdd = (line) => {
		if (!line.description.trim() && !line.refId) onLines(order.lines.filter((l) => l.id !== line.id));
		setAdding(null);
	};

	const card = (line) => {
		if (line.id === adding) return <OperationForm key={line.id} line={line} staff={staff} onChange={(change) => patch(line.id, change)} onDone={() => endAdd(line)} />;
		const index = operations.indexOf(line);
		const parts = counted.find((entry) => entry.line.id === line.id)?.parts ?? 0;
		const mechanic = staff.find((member) => member.id === (line.staffId ?? order.staffId));
		const sortable = !fixed && !folded && !adding && operations.length > 1;
		return (
			<OperationCard
				key={line.id}
				line={line}
				on={line.id === running}
				worked={workedOn(line)}
				facts={[workSpan(order, line, running), mechanic?.name, fmtHours(line.qty), parts > 0 && `${parts} ${parts === 1 ? "piesă" : "piese"}`].filter(Boolean).join(" · ")}
				panel={panel?.id === line.id ? panel.kind : null}
				grip={sortable ? grip(line.id, index) : null}
				style={sortable ? style(line.id, index) : undefined}
				lifted={dragging === line.id}
				place={{ index, of: operations.length }}
				readOnly={readOnly}
				fixed={fixed}
				actions={actions}
			/>
		);
	};
	const workedHours = Math.round(workedMs(order, now) / 360000) / 10;
	const planned = wanted.reduce((sum, line) => sum + (Number(line.qty) || 0), 0);
	const progress = [total ? `${done} din ${total} gata` : operations.length ? "nimic de făcut" : "nicio operație încă", workedHours > 0 && planned > 0 && `${fmtHours(workedHours)} lucrate din ${fmtHours(planned)}`];

	return (
		<section className={styles.ops} aria-label="De făcut">
			<div className="mb-2 flex items-center gap-2.5 text-[13px]">
				<h2 className="font-semibold">De făcut</h2>
				<span className="flex-1 opacity-80">{progress.filter(Boolean).join(" · ")}</span>
				{!fixed && (
					<>
						<button type="button" className={styles.quiet} onClick={add}>
							<Plus className="size-3.5" aria-hidden /> Adaugă
						</button>
						<button type="button" className={styles.quiet} onClick={() => setPicker(true)}>
							<BookOpen className="size-3.5" aria-hidden /> Din catalog
						</button>
					</>
				)}
				{operations.length > 1 && !adding && (
					<button type="button" className={styles.quiet} aria-expanded={open} onClick={() => setOpen(!open)}>
						{open ? "Strânge" : `Vezi toate ${operations.length}`}
						{open ? <ChevronUp className="size-3.5" aria-hidden /> : <ChevronDown className="size-3.5" aria-hidden />}
					</button>
				)}
			</div>
			{operations.length > 0 && (
				<Glide still={dragging != null}>
					<ul className={cn(styles.list, folded && styles.stack)}>{folded ? card(first) : operations.map(card)}</ul>
				</Glide>
			)}
			{sheet && <OperationSheet order={order} line={sheet} now={now} worked={workedOn(sheet)} staff={staff} vatPayer={vatPayer} readOnly={readOnly} fixed={fixed} actions={actions} run={run} onLines={onLines} onClose={() => setEditing(null)} />}
			{!fixed && <CatalogPicker open={picker} onOpenChange={setPicker} onAdd={(more) => onLines([...order.lines, ...more])} staffId={order.staffId ?? null} />}
		</section>
	);
}

/** When it was worked on: "09:10–10:25", "din 09:10" while its clock runs. */
function workSpan(order, line, running) {
	const entries = (order.timeLog ?? []).filter((entry) => entry.lineId === line.id);
	if (!entries.length) return null;
	const [first, last] = [entries[0], entries.at(-1)];
	const time = (at) => (dayOfInstant(at) === todayISO() ? fmtTime(at) : fmtDate(at, "d MMM, HH:mm"));
	return line.id === running || !last.end ? `din ${time(first.start)}` : `${time(first.start)}–${dayOfInstant(first.start) === dayOfInstant(last.end) ? fmtTime(last.end) : time(last.end)}`;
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
