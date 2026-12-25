"use client";

import { useState } from "react";
import { BookOpen, Plus, Trash2 } from "lucide-react";
import { Money } from "@/components/ds/data";
import { Field, MoneyInput, NumberInput } from "@/components/ds/inputs";
import { Sheet } from "@/components/ds/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { pad2, toISODate } from "@/domain/dates";
import { lineNet } from "@/domain/lines";
import { OPERATION_STATES, isOffState, operationParts, operationState } from "@/domain/operations";
import { CatalogPicker } from "@/features/lines/catalog-picker";
import { TONE_COLOR } from "@/lib/colors";
import { OPERATION_STATE } from "@/lib/labels";
import { addWorkEntry, blankLine, removeWorkEntry, setWorkEntrySpan } from "@/lib/store/actions";
import { cn } from "@/lib/utils";
import { clockText } from "./job-text";
import styles from "./job-page.module.css";

/** An instant as a `datetime-local` input wants it, in local time. */
function toInput(iso) {
	const date = new Date(iso);
	return `${toISODate(date)}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}
const fromInput = (text) => (text ? new Date(text).toISOString() : "");

/**
 * Everything about one operation, saved as it is typed: how it stands, its price, its parts, the time worked and a note.
 * `fixed`: the invoice is out, so what is billed stays; `readOnly`: the job is closed. `actions`, `run`: job-operations.jsx.
 */
export function OperationSheet({ order, line, now, worked, staff, vatPayer, readOnly, fixed, actions, run, onLines, onClose }) {
	const [picker, setPicker] = useState(false);
	const state = operationState(line);
	const set = (change) => actions.patch(line.id, change);
	const parts = operationParts(order.lines, line.id);
	// Its parts stay with it when another operation is added, and leave the job with it.
	const addParts = (more) => {
		const off = isOffState(state) ? { refused: true, refusedWith: line.id } : null;
		const last = parts.at(-1) ?? line;
		const at = order.lines.findIndex((l) => l.id === last.id) + 1;
		onLines([...order.lines.slice(0, at), ...more.map((part) => ({ ...part, operationId: line.id, ...off })), ...order.lines.slice(at)]);
	};
	const hours = Math.round(worked / 360000) / 10;
	const total = [line, ...parts.filter((part) => !part.refused || part.refusedWith)].reduce((sum, l) => sum + lineNet(l), 0);
	return (
		<Sheet
			open
			onOpenChange={(open) => !open && onClose()}
			title={line.description || "Operație"}
			description={readOnly ? "Lucrarea e închisă" : fixed ? "Factura e emisă: prețul și piesele nu se mai schimbă" : "Se salvează singur"}
			footer={
				<>
					{!fixed && (
						<Button
							variant="outline"
							className="mr-auto text-destructive"
							onClick={() => {
								onClose();
								actions.remove(line);
							}}
						>
							<Trash2 /> Șterge
						</Button>
					)}
					<Button onClick={onClose}>Gata</Button>
				</>
			}
		>
			<div className="grid gap-7" data-operation-sheet>
				<div>
					<div role="radiogroup" aria-label="Starea operației" className="flex flex-wrap gap-1.5">
						{OPERATION_STATES.map((value) => (
							<button
								key={value}
								type="button"
								role="radio"
								aria-checked={value === state}
								disabled={readOnly || (fixed && isOffState(state) !== isOffState(value))}
								className={cn("inline-flex h-9 items-center gap-2 rounded-full border px-3 text-[13px] font-medium disabled:opacity-50", value === state ? "border-foreground bg-foreground text-background" : "hover:bg-accent")}
								onClick={() => value !== state && actions.setState(line, value, { quiet: true })}
							>
								<span aria-hidden className={styles.dot} style={{ background: TONE_COLOR[OPERATION_STATE[value].tone] }} />
								{OPERATION_STATE[value].label}
							</button>
						))}
					</div>
					{line.outcome && (
						<Field label="De ce" className="mt-3" hint={isOffState(state) ? "Operația și piesele ei nu mai intră în total și pe factură." : "Rămâne în total și pe factură."}>
							{(id) => (
								<>
									<Input id={id} list={`${id}-reasons`} readOnly={readOnly} value={line.outcomeReason ?? ""} onChange={(event) => set({ outcomeReason: event.target.value })} />
									<datalist id={`${id}-reasons`}>
										{OPERATION_STATE[state].reasons.map((reason) => (
											<option key={reason} value={reason} />
										))}
									</datalist>
								</>
							)}
						</Field>
					)}
				</div>

				<div className="grid gap-4">
					<Field label="Operație">{(id) => <Input id={id} readOnly={fixed} value={line.description} onChange={(event) => set({ description: event.target.value })} />}</Field>
					<div className="grid grid-cols-2 gap-3">
						<Field label="Ore">{(id) => <NumberInput id={id} readOnly={fixed} value={line.qty} onValueChange={(qty) => set({ qty: qty ?? 0 })} />}</Field>
						<Field label="Tarif pe oră (fără TVA)">{(id) => <MoneyInput id={id} readOnly={fixed} value={line.unitPrice} onValueChange={(unitPrice) => set({ unitPrice })} />}</Field>
						<Field label="Discount">{(id) => <NumberInput id={id} readOnly={fixed} decimals={2} suffix="%" value={line.discountPct} onValueChange={(value) => set({ discountPct: Math.min(100, Math.max(0, value ?? 0)) })} />}</Field>
						{vatPayer && <Field label="Cota TVA">{(id) => <NumberInput id={id} readOnly={fixed} decimals={2} suffix="%" value={line.vatRate} onValueChange={(vatRate) => set({ vatRate: vatRate ?? 0 })} />}</Field>}
						<Field label="Mecanic" className="col-span-2">
							{(id) => (
								<Select value={line.staffId ?? "none"} disabled={readOnly} onValueChange={(value) => set({ staffId: value === "none" ? null : value })}>
									<SelectTrigger id={id} className="w-full">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="none">Cel al lucrării</SelectItem>
										{staff.map((member) => (
											<SelectItem key={member.id} value={member.id}>
												{member.name}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							)}
						</Field>
					</div>
				</div>

				<section aria-label="Piese">
					<h3 className="mb-2 text-heading">Piese</h3>
					{parts.length > 0 && (
						<ul className="mb-3 divide-y rounded-xl border">
							{parts.map((part) => (
								<li key={part.id} className="grid grid-cols-[minmax(0,1fr)_64px_104px_32px] items-center gap-2 px-3 py-2">
									<Input aria-label="Piesă" readOnly={fixed} value={part.description} placeholder="Denumire" onChange={(event) => actions.patch(part.id, { description: event.target.value })} />
									<NumberInput aria-label={`Cantitate: ${part.description}`} className="text-right" readOnly={fixed} value={part.qty} onValueChange={(qty) => actions.patch(part.id, { qty: qty ?? 0 })} />
									<MoneyInput aria-label={`Preț: ${part.description}`} readOnly={fixed} value={part.unitPrice} onValueChange={(unitPrice) => actions.patch(part.id, { unitPrice })} />
									{!fixed && (
										<Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-destructive" aria-label={`Șterge piesa: ${part.description}`} onClick={() => onLines(order.lines.filter((l) => l.id !== part.id))}>
											<Trash2 />
										</Button>
									)}
								</li>
							))}
						</ul>
					)}
					{!fixed ? (
						<div className="flex flex-wrap gap-1.5">
							<Button variant="outline" onClick={() => setPicker(true)}>
								<BookOpen /> Din catalog
							</Button>
							<Button variant="ghost" onClick={() => addParts([blankLine("part")])}>
								<Plus /> Piesă
							</Button>
						</div>
					) : (
						!parts.length && <p className="text-sm text-muted-foreground">Nicio piesă.</p>
					)}
					<div className="mt-3 flex items-center justify-between rounded-lg bg-muted px-3 py-2.5 text-sm">
						<span className="text-muted-foreground">Manoperă și piese (fără TVA)</span>
						<Money value={total} className={cn("font-semibold", isOffState(state) && "line-through opacity-60")} />
					</div>
				</section>

				<section aria-label="Timp lucrat">
					<div className="mb-2 flex items-center gap-3">
						<h3 className="text-heading">Timp lucrat</h3>
						<span className="flex-1 text-sm text-muted-foreground tabular-nums">{worked > 0 ? clockText(worked) : "încă nimic"}</span>
						{!fixed && hours > 0 && hours !== line.qty && (
							<Button variant="ghost" size="sm" onClick={() => set({ qty: hours })}>
								Pune {String(hours).replace(".", ",")} h pe deviz
							</Button>
						)}
					</div>
					<WorkTimes order={order} line={line} now={now} staff={staff} readOnly={readOnly} run={run} />
				</section>

				<Field label="Notă internă" hint="Nu apare pe deviz sau pe factură">
					{(id) => <Textarea id={id} readOnly={readOnly} value={line.note ?? ""} onChange={(event) => set({ note: event.target.value })} />}
				</Field>
			</div>
			<CatalogPicker open={picker} onOpenChange={setPicker} onAdd={addParts} partsOnly />
		</Sheet>
	);
}

/** The stretches worked on an operation, each end correctable, and one added when nobody started the clock. */
function WorkTimes({ order, line, now, staff, readOnly, run }) {
	const [adding, setAdding] = useState(null);
	const entries = (order.timeLog ?? []).filter((entry) => entry.lineId === line.id);
	return (
		<div className="grid gap-2">
			{entries.map((entry) => (
				<WorkTime key={`${entry.id}-${entry.start}-${entry.end}`} entry={entry} now={now} who={staff.find((member) => member.id === entry.staffId)?.name} readOnly={readOnly} onSpan={(span) => run(() => setWorkEntrySpan(order.id, entry.id, span))} onRemove={() => run(() => removeWorkEntry(order.id, entry.id))} />
			))}
			{adding && (
				<form
					className={styles.span}
					onSubmit={(event) => {
						event.preventDefault();
						if (run(() => addWorkEntry(order.id, { lineId: line.id, staffId: line.staffId ?? order.staffId ?? null, start: fromInput(adding.start), end: fromInput(adding.end) }))) setAdding(null);
					}}
				>
					<Input type="datetime-local" aria-label="De la" value={adding.start} onChange={(event) => setAdding({ ...adding, start: event.target.value })} />
					<Input type="datetime-local" aria-label="Până la" value={adding.end} onChange={(event) => setAdding({ ...adding, end: event.target.value })} />
					<Button type="submit" size="sm" className="col-span-2">
						Adaugă
					</Button>
				</form>
			)}
			{!readOnly && !adding && (
				<Button variant="ghost" className="justify-self-start" onClick={() => setAdding({ start: toInput(Date.now() - 3600000), end: toInput(Date.now()) })}>
					<Plus /> Adaugă timp lucrat
				</Button>
			)}
		</div>
	);
}

function WorkTime({ entry, now, who, readOnly, onSpan, onRemove }) {
	const was = { start: toInput(entry.start), end: entry.end ? toInput(entry.end) : "" };
	const [value, setValue] = useState(was);
	const save = () => {
		if (value.start === was.start && value.end === was.end) return;
		// Only the end that was typed changes: the other keeps its seconds.
		const span = { start: value.start === was.start ? entry.start : fromInput(value.start), end: value.end === was.end ? entry.end : fromInput(value.end) };
		if (!span.start || (entry.end && !span.end) || !onSpan(span)) setValue(was);
	};
	return (
		<div className={styles.span} title={who}>
			<Input type="datetime-local" aria-label="De la" readOnly={readOnly} value={value.start} onChange={(event) => setValue({ ...value, start: event.target.value })} onBlur={save} />
			{entry.end ? <Input type="datetime-local" aria-label="Până la" readOnly={readOnly} value={value.end} onChange={(event) => setValue({ ...value, end: event.target.value })} onBlur={save} /> : <span className="px-3 text-sm font-medium">acum</span>}
			<span className="text-right text-sm tabular-nums">{clockText(Math.max(0, Date.parse(entry.end ?? now) - Date.parse(entry.start)))}</span>
			{!readOnly && (
				<Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-destructive" aria-label="Șterge intervalul" onClick={onRemove}>
					<Trash2 />
				</Button>
			)}
		</div>
	);
}
