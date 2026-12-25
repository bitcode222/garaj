"use client";

import { useState } from "react";
import { BookOpen, EllipsisVertical, Package, Plus, Receipt, Trash2, Wrench } from "lucide-react";
import { MoneyInput, NumberInput } from "@/components/ds/inputs";
import { Money } from "@/components/ds/data";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { lineNet } from "@/domain/lines";
import { CatalogPicker } from "@/features/lines/catalog-picker";
import { LineSheet } from "@/features/lines/lines-editor";
import { LINE_KINDS, OPERATION_STATE, UNITS } from "@/lib/labels";
import { blankLine } from "@/lib/store/actions";
import { cn } from "@/lib/utils";
import styles from "./job-page.module.css";

const ICON = { labor: Wrench, part: Package, fee: Receipt };

/** The deviz of a job's page: every cell is typed in place; "…" holds what has no column (VAT, cost, the mechanic). */
export function DevizTable({ lines, onChange, staff, vatPayer, readOnly, defaultStaffId = null }) {
	const [editing, setEditing] = useState(null);
	const [picker, setPicker] = useState(false);
	const [added, setAdded] = useState(null);
	const update = (id, patch) => onChange(lines.map((line) => (line.id === id ? { ...line, ...patch } : line)));
	const remove = (id) => onChange(lines.filter((line) => line.id !== id));
	const add = (kind) => {
		const line = { ...blankLine(kind), staffId: kind === "labor" ? defaultStaffId : null };
		setAdded(line.id);
		onChange([...lines, line]);
	};
	const sheet = editing && lines.find((line) => line.id === editing);
	return (
		<div>
			{lines.length > 0 ? (
				<div className={styles.scroller}>
					<div className={styles.table} role="table" aria-label="Deviz">
						<div className={cn(styles.tr, styles.th)} role="row">
							<span role="columnheader" aria-label="Fel" />
							<span role="columnheader">Descriere</span>
							<span role="columnheader">Cant.</span>
							<span role="columnheader">UM</span>
							<span role="columnheader">Preț</span>
							<span role="columnheader">Disc.</span>
							<span role="columnheader">Valoare</span>
							<span role="columnheader" aria-label="Acțiuni" />
						</div>
						{lines.map((line) => {
							const Icon = ICON[line.kind] ?? Receipt;
							const name = line.description || LINE_KINDS[line.kind]?.label;
							return (
								<div key={line.id} className={cn(styles.tr, line.refused && "opacity-50")} role="row" data-line={line.id}>
									<span role="cell">
										<Icon className="size-4 text-muted-foreground" aria-label={LINE_KINDS[line.kind]?.label} />
									</span>
									<span role="cell">
										<textarea rows={1} autoFocus={line.id === added} className={styles.cell} readOnly={readOnly} aria-label="Descriere" placeholder="Descriere" value={line.description} onChange={(event) => update(line.id, { description: event.target.value.replace(/\n/g, " ") })} />
										{line.refused && <span className="block px-1.5 pb-1 text-xs">{line.outcome ? OPERATION_STATE[line.outcome].label : line.refusedWith ? "Scoasă odată cu operația" : "Refuzată de client"} · nu intră în total</span>}
									</span>
									<span role="cell">
										<NumberInput className={cn(styles.cell, "text-right")} readOnly={readOnly} aria-label={`Cantitate: ${name}`} value={line.qty} onValueChange={(qty) => update(line.id, { qty: qty ?? 0 })} />
									</span>
									<span role="cell">
										<Select value={line.unit} disabled={readOnly} onValueChange={(unit) => update(line.id, { unit })}>
											<SelectTrigger aria-label={`Unitate: ${name}`} className={cn(styles.cell, "h-8! w-full gap-0.5 disabled:opacity-100")}>
												<SelectValue />
											</SelectTrigger>
											<SelectContent>
												{UNITS.map((unit) => (
													<SelectItem key={unit} value={unit}>
														{unit}
													</SelectItem>
												))}
											</SelectContent>
										</Select>
									</span>
									<span role="cell">
										<MoneyInput className={styles.cell} readOnly={readOnly} aria-label={`Preț: ${name}`} value={line.unitPrice} onValueChange={(unitPrice) => update(line.id, { unitPrice })} />
									</span>
									<span role="cell">
										<NumberInput decimals={2} suffix="%" className={cn(styles.cell, "text-right")} readOnly={readOnly} aria-label={`Discount: ${name}`} value={line.discountPct} onValueChange={(value) => update(line.id, { discountPct: Math.min(100, Math.max(0, value ?? 0)) })} />
									</span>
									<span role="cell" className="text-right text-sm font-medium">
										<Money value={lineNet(line)} />
									</span>
									<span role="cell" className="flex justify-end">
										{!readOnly && (
											<>
												<Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label={`Detalii: ${name}`} onClick={() => setEditing(line.id)}>
													<EllipsisVertical />
												</Button>
												<Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-destructive" aria-label={`Șterge: ${name}`} onClick={() => remove(line.id)}>
													<Trash2 />
												</Button>
											</>
										)}
									</span>
								</div>
							);
						})}
					</div>
				</div>
			) : (
				<p className="text-sm text-muted-foreground">Nicio linie încă.</p>
			)}
			{!readOnly && (
				<div className="mt-3 flex flex-wrap gap-1.5">
					<Button variant="outline" onClick={() => setPicker(true)}>
						<BookOpen /> Din catalog
					</Button>
					{["labor", "part", "fee"].map((kind) => (
						<Button key={kind} variant="ghost" onClick={() => add(kind)}>
							<Plus /> {LINE_KINDS[kind].label}
						</Button>
					))}
				</div>
			)}
			{sheet && (
				<LineSheet
					key={sheet.id}
					line={sheet}
					open
					staff={staff}
					vatPayer={vatPayer}
					onOpenChange={(open) => !open && setEditing(null)}
					onSave={(form) => {
						update(form.id, form);
						setEditing(null);
					}}
					onRemove={() => {
						remove(sheet.id);
						setEditing(null);
					}}
				/>
			)}
			<CatalogPicker open={picker} onOpenChange={setPicker} onAdd={(more) => onChange([...lines, ...more])} staffId={defaultStaffId} />
		</div>
	);
}
