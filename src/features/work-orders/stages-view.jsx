"use client";

import { useMemo } from "react";
import { TextFilters } from "@/components/ds/blocks";
import { shopStages } from "@/domain/work-order-list";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { JobTicket, ShortCover, TallCover } from "./shop-covers";
import { cars } from "./shop-text";
import styles from "./work-orders.module.css";

// "Etape": the cars in the shop, a row per stage. Only the one being worked on is a whole cover; the others take the room
// of what there is still to do about them.

const some = (n, one, more) => (n === 1 ? `una ${one}` : `${n} ${more}`);

const STAGES = [
	{
		id: "work",
		title: "În lucru",
		empty: "Nicio mașină în lucru",
		note: (rows) => {
			const loose = rows.filter((row) => !row.bay).length;
			if (!loose) return `${cars(rows.length)} pe ${rows.length === 1 ? "elevator" : "elevatoare"}`;
			return loose === rows.length ? `${cars(loose)} fără loc` : `${cars(rows.length)}, ${some(loose, "fără loc", "fără loc")}`;
		},
		Car: TallCover,
	},
	{
		id: "wait",
		title: "Așteaptă",
		empty: "Nicio mașină nu așteaptă",
		note: (rows) => {
			const start = rows.filter((row) => row.order.status === "approved").length;
			const parts = rows.length - start;
			return [start > 0 && some(start, "poate începe", "pot începe"), parts > 0 && some(parts, "așteaptă piese", "așteaptă piese")].filter(Boolean).join(", ");
		},
		Car: ShortCover,
	},
	{ id: "estimate", title: "Devize", empty: "Niciun deviz fără răspuns", note: () => "așteaptă răspunsul clientului", Car: JobTicket, half: true },
	{ id: "ready", title: "De predat", short: "Gata", empty: "Nicio mașină gata", note: () => "clientul poate veni", Car: JobTicket, half: true },
];
export const STAGE_IDS = STAGES.map((stage) => stage.id);

function Stage({ stage, rows, amount, ctx }) {
	const { id, title, empty, note, Car, half } = stage;
	return (
		<section className={styles.stage} aria-labelledby={`stage-${id}`}>
			<header className={styles.stageHead}>
				<h2 id={`stage-${id}`}>{title}</h2>
				{rows.length > 0 && (
					<>
						<p>{note(rows)}</p>
						<p className={styles.sum}>
							{id === "ready" && amount <= 0 ? "totul e încasat" : <b>{formatMoney(amount, ctx.currency, { decimals: 0 })}</b>}
							{id === "ready" && amount > 0 && " de încasat"}
						</p>
					</>
				)}
			</header>
			{rows.length ? (
				<div className={half ? styles.tickets : styles.shelf}>
					{rows.map((row) => (
						<Car key={row.id} row={row} ctx={ctx} />
					))}
				</div>
			) : (
				<p className={styles.none}>{empty}</p>
			)}
		</section>
	);
}

/** `rows`: the cars in the shop. `only`: the one stage to show, or null for all of them. */
export function StagesView({ rows, only, onOnly, phone, ctx }) {
	const stages = useMemo(() => shopStages(rows), [rows]);
	const shown = STAGES.filter((stage) => !only || stage.id === only);
	const draw = (stage) => <Stage key={stage.id} stage={stage} {...stages[stage.id]} ctx={ctx} />;
	const halves = shown.filter((stage) => stage.half);
	return (
		<>
			<TextFilters
				label="Etapa"
				className={styles.words}
				value={only ?? "all"}
				onChange={(next) => onOnly(next === "all" ? null : next)}
				options={[{ value: "all", label: "Toate", count: rows.length }, ...STAGES.map(({ id, title, short }) => ({ value: id, label: phone && short ? short : title, count: stages[id].rows.length }))]}
			/>
			<div className={cn(styles.stages, only && styles.alone)}>
				{shown.filter((stage) => !stage.half).map(draw)}
				{halves.length > 0 && <div className={styles.halves}>{halves.map(draw)}</div>}
			</div>
		</>
	);
}
