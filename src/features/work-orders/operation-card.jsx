"use client";

import { useRef } from "react";
import { ArrowDown, ArrowUp, Check, Copy, Ellipsis, GripVertical, Minus, Pause, Pencil, Play, Square, StickyNote, Trash2, X } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { OPERATION_STATES, isOffState, operationState } from "@/domain/operations";
import { TONE_COLOR } from "@/lib/colors";
import { fmtHours } from "@/lib/format";
import { OPERATION_STATE } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { clockText } from "./job-text";
import styles from "./job-page.module.css";

const MARK = { done: Check, incomplete: Minus, impossible: X, cancelled: X };

/**
 * One operation on the car's colour. `panel` is what is being written on it: "note", "reason" or null. `actions` are
 * what can be done to it (job-operations.jsx); `grip` and `style` come from use-reorder.js when it can be dragged.
 */
export function OperationCard({ line, on, worked, facts, panel, grip, style, lifted, place, readOnly, fixed, actions }) {
	const card = useRef(null);
	const state = operationState(line);
	const off = isOffState(state);
	const name = line.description || "Operație fără nume";
	const Mark = MARK[state];
	const paused = !on && state === "todo" && worked > 0;
	const clock = on ? "Pauză" : paused ? "Continuă" : "Pornește";
	const planned = (Number(line.qty) || 0) * 3600000;
	const over = planned > 0 && worked > planned;
	// A menu gives the focus back to its button when it closes; what it opened here should have it.
	const focusPanel = (event) => {
		const field = card.current?.querySelector("[data-panel]");
		if (!field) return;
		event.preventDefault();
		field.focus();
	};
	return (
		<li ref={card} className={cn(styles.op, on && styles.on, state === "done" && styles.done, off && styles.off, lifted && styles.lifted)} style={style} data-key={line.id} data-operation={line.id} data-state={state}>
			<div className={styles.opRow}>
				{grip && (
					<button type="button" data-grip className={styles.grip} aria-label={`Mută: ${name}`} title="Trage ca să o muți, sau folosește săgețile" {...grip}>
						<GripVertical className="size-4" aria-hidden />
					</button>
				)}
				<button
					type="button"
					className={styles.tick}
					data-mark={state}
					aria-pressed={state === "done"}
					aria-label={`Gata: ${name}`}
					title={state === "todo" ? "Marchează gata" : "Pune înapoi la de făcut"}
					disabled={readOnly || (fixed && off)}
					onClick={() => actions.setState(line, state === "todo" ? "done" : "todo")}
				>
					{Mark && <Mark className="size-3.5 stroke-3" aria-hidden />}
				</button>
				<div className="min-w-0 flex-1">
					<p className={styles.opName}>
						<button type="button" className="text-left hover:underline" onClick={() => actions.edit(line)}>
							{name}
						</button>
					</p>
					<p className="flex flex-wrap items-center gap-x-1.5 text-[12.5px]">
						{state !== "todo" && state !== "done" && (
							<span className={styles.outcome}>
								<span aria-hidden className={styles.dot} style={{ background: TONE_COLOR[OPERATION_STATE[state].tone] }} />
								{OPERATION_STATE[state].label}
								{line.outcomeReason && panel !== "reason" && <span className="font-normal">: {line.outcomeReason}</span>}
							</span>
						)}
						<span className="opacity-80">{facts}</span>
					</p>
				</div>
				{(on || worked > 0) && (
					<span className="text-right text-[13.5px] font-semibold tabular-nums">
						{clockText(worked)}
						{planned > 0 && <span className={cn("block text-[11.5px] font-medium", over ? styles.over : "opacity-75")}>{over ? `peste ${fmtHours(line.qty)}` : `din ${fmtHours(line.qty)}`}</span>}
					</span>
				)}
				{!readOnly && (
					<>
						{!(fixed && off) && (
							<button type="button" className={cn(styles.round, styles.play)} aria-label={`${clock}: ${name}`} title={clock} onClick={() => (on ? actions.pause() : actions.start(line))}>
								{on ? <Pause className="size-3.5 fill-current" aria-hidden /> : <Play className="size-3.5 fill-current" aria-hidden />}
								<span>{clock}</span>
							</button>
						)}
						{(on || paused) && (
							<button type="button" className={cn(styles.round, styles.finish)} aria-label={`Termină: ${name}`} title="Oprește ceasul și marchează gata" onClick={() => actions.finish(line, "done")}>
								<Check className="size-3.5 stroke-3" aria-hidden />
								<span>Gata</span>
							</button>
						)}
						{paused && (
							<button type="button" className={cn(styles.round, styles.stop)} aria-label={`Stop: ${name}`} title="Renunță: rămâne neterminată, cu timpul lucrat" onClick={() => actions.finish(line, "incomplete")}>
								<Square className="size-3 fill-current" aria-hidden />
								<span>Stop</span>
							</button>
						)}
						<button type="button" className={styles.round} aria-label={`Modifică: ${name}`} title="Modifică" onClick={() => actions.edit(line)}>
							<Pencil className="size-4" aria-hidden />
						</button>
						{!fixed && (
							<button type="button" className={styles.round} aria-label={`Șterge: ${name}`} title="Șterge" onClick={() => actions.remove(line)}>
								<Trash2 className="size-4" aria-hidden />
							</button>
						)}
						<DropdownMenu>
							<DropdownMenuTrigger className={styles.round} aria-label={`Mai multe: ${name}`} title="Mai multe">
								<Ellipsis className="size-4" aria-hidden />
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end" className="w-60" onCloseAutoFocus={focusPanel}>
								{OPERATION_STATES.map((value) => {
									const { label, icon: Icon, tone } = OPERATION_STATE[value];
									return (
										<DropdownMenuItem key={value} disabled={fixed && off !== isOffState(value)} onSelect={() => value !== state && actions.setState(line, value)}>
											<Icon className="text-current" style={{ color: TONE_COLOR[tone] }} />
											<span className={cn("flex-1", value === state && "font-semibold")}>{label}</span>
											{value === state && <Check aria-label="Starea de acum" />}
										</DropdownMenuItem>
									);
								})}
								<DropdownMenuSeparator />
								<DropdownMenuItem onSelect={() => actions.write(line, "note")}>
									<StickyNote /> {line.note ? "Modifică nota" : "Adaugă o notă"}
								</DropdownMenuItem>
								{line.outcome && (
									<DropdownMenuItem onSelect={() => actions.write(line, "reason")}>
										<Pencil /> {line.outcomeReason ? "Modifică motivul" : "Spune de ce"}
									</DropdownMenuItem>
								)}
								{!fixed && (
									<>
										<DropdownMenuSeparator />
										{place.of > 1 && (
											<>
												<DropdownMenuItem disabled={place.index === 0} onSelect={() => actions.move(line.id, place.index - 1)}>
													<ArrowUp /> Mută mai sus
												</DropdownMenuItem>
												<DropdownMenuItem disabled={place.index === place.of - 1} onSelect={() => actions.move(line.id, place.index + 1)}>
													<ArrowDown /> Mută mai jos
												</DropdownMenuItem>
											</>
										)}
										<DropdownMenuItem onSelect={() => actions.copy(line)}>
											<Copy /> Duplică
										</DropdownMenuItem>
									</>
								)}
							</DropdownMenuContent>
						</DropdownMenu>
					</>
				)}
			</div>
			{panel === "reason" && line.outcome && <ReasonPanel line={line} onChange={(outcomeReason) => actions.patch(line.id, { outcomeReason })} onDone={() => actions.write(null)} />}
			{panel === "note" ? (
				<div className={styles.panel}>
					<textarea
						data-panel
						autoFocus
						rows={1}
						aria-label={`Notă: ${name}`}
						placeholder="Notă doar pentru service, ex. verifică și bucșele"
						value={line.note ?? ""}
						onChange={(event) => actions.patch(line.id, { note: event.target.value })}
						onBlur={() => actions.write(null)}
						onKeyDown={(event) => {
							if (event.key === "Escape" || (event.key === "Enter" && !event.shiftKey)) event.currentTarget.blur();
						}}
					/>
				</div>
			) : (
				line.note?.trim() && (
					<button type="button" className={styles.opNote} disabled={readOnly} aria-label={`Modifică nota: ${line.note}`} onClick={() => actions.write(line, "note")}>
						<StickyNote className="mt-0.5 size-3.5 shrink-0" aria-hidden />
						<span>{line.note}</span>
					</button>
				)
			)}
			{planned > 0 && worked > 0 && <span aria-hidden className={cn(styles.bar, over && styles.barOver)} style={{ width: `${Math.min(100, (worked / planned) * 100)}%` }} />}
		</li>
	);
}

/** Why it was not finished: one of the usual reasons or typed, and never asked for twice. */
function ReasonPanel({ line, onChange, onDone }) {
	return (
		<div className={styles.panel} onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && onDone()}>
			<input
				data-panel
				autoFocus
				aria-label="De ce"
				placeholder="De ce? (opțional)"
				value={line.outcomeReason ?? ""}
				onChange={(event) => onChange(event.target.value)}
				onKeyDown={(event) => (event.key === "Enter" || event.key === "Escape") && event.currentTarget.blur()}
			/>
			<div className="mt-1.5 flex flex-wrap gap-1.5">
				{OPERATION_STATE[line.outcome].reasons.map((reason) => (
					<button
						key={reason}
						type="button"
						className={styles.reason}
						onClick={() => {
							onChange(reason);
							onDone();
						}}
					>
						{reason}
					</button>
				))}
			</div>
		</div>
	);
}
