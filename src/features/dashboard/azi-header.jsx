"use client";

import Link from "next/link";
import { addMonthsISO, monthKey } from "@/domain/dates";
import { AREA, STATE } from "@/lib/colors";
import { fmtDate, formatMoney, plural } from "@/lib/format";
import { Change, METHOD_SHADE, lastWeekday } from "./money-row";

// The day's numbers (owner, 16 Dec 2026): the last row of Azi's first section, under the list of what waits. Flat
// and compact, each number a link to where it comes from; the title moved to the list's head (today-section.jsx).

const CELL = "flex min-w-0 flex-col gap-0.5 bg-card px-4 py-3 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

function Stat({ label, value, detail, href, onClick, children }) {
	const body = (
		<>
			<span className="truncate text-xs font-medium text-muted-foreground">{label}</span>
			<span className="azi-figure truncate text-xl leading-tight font-bold tabular-nums">{value}</span>
			<span className="block truncate text-xs text-muted-foreground">{detail}</span>
			<span className="mt-auto block pt-2">{children}</span>
		</>
	);
	if (href) {
		return (
			<Link href={href} className={CELL}>
				{body}
			</Link>
		);
	}
	return (
		<button type="button" onClick={onClick} className={CELL}>
			{body}
		</button>
	);
}

function Bar({ parts }) {
	const total = parts.reduce((sum, part) => sum + part.value, 0);
	return (
		<span className="flex h-[7px] gap-0.5 overflow-hidden rounded-full bg-muted" aria-hidden>
			{total > 0 && parts.filter((part) => part.value > 0).map((part) => <span key={part.key} className="block min-w-[3px]" style={{ flex: `${part.value} 1 0`, background: part.color }} />)}
		</span>
	);
}

/** The month so far over the whole month's width, so the empty part is the days still to come. */
function MonthLine({ month }) {
	const W = 300;
	const H = 30;
	const top = Math.max(month.value, month.previousTotal, 1);
	const x = (i) => (i / Math.max(1, month.days - 1)) * W;
	const y = (v) => H - 2 - (v / top) * (H - 4);
	const line = month.points.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
	const end = x(month.points.length - 1).toFixed(1);
	return (
		<svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-5 w-full" aria-hidden>
			<path d={`${line}L${end},${H}L0,${H}Z`} fill={AREA.rapoarte} opacity="0.14" />
			<path d={line} fill="none" stroke={AREA.rapoarte} strokeWidth="2" vectorEffect="non-scaling-stroke" />
		</svg>
	);
}

export function AziStats({ today, takings, still, month, currency, jobs, onShowShop, onShowReady }) {
	const money = (amount) => formatMoney(amount, currency, { decimals: 0 });
	const weekday = lastWeekday(today);
	const previousMonth = fmtDate(addMonthsISO(`${monthKey(today)}-01`, -1), "MMMM");
	const working = jobs.filter((job) => job.status === "in_progress").length;
	const ready = jobs.filter((job) => job.status === "ready").length;
	const waiting = jobs.length - working - ready;
	const stillParts = [still.cars.count > 0 && plural(still.cars.count, "mașină gata", "mașini gata"), still.invoices.count > 0 && plural(still.invoices.count, "factură scadentă", "facturi scadente")].filter(Boolean);
	const stillTarget = still.cars.count > 0 ? { onClick: onShowReady } : { href: "/invoices/" };

	return (
		<div role="group" aria-label="Cifrele zilei" className="grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 xl:grid-cols-4">
			<Stat
				label="Încasat azi"
				value={money(takings.total)}
				href="/reports/"
				detail={takings.total > 0 ? <Change change={takings.change} against={weekday} /> : takings.previous > 0 ? `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}: ${money(takings.previous)}` : "Nicio plată încă azi"}
			>
				<Bar parts={takings.methods.map((m) => ({ key: m.method, value: m.amount, color: METHOD_SHADE[m.method] }))} />
			</Stat>
			<Stat label="Mai poate intra azi" value={money(still.total)} detail={stillParts.join(" · ") || "Nimic de încasat azi"} {...stillTarget}>
				<Bar
					parts={[
						{ key: "cars", value: still.cars.amount, color: STATE.ok },
						{ key: "invoices", value: still.invoices.amount, color: STATE.wait },
					]}
				/>
			</Stat>
			<Stat label={`${fmtDate(today, "MMMM").replace(/^./, (letter) => letter.toUpperCase())} până azi`} value={money(month.value)} href="/reports/" detail={<Change change={month.change} against={previousMonth} />}>
				<MonthLine month={month} />
			</Stat>
			<Stat label="În atelier" value={plural(jobs.length, "mașină", "mașini")} detail={`${working} în lucru · ${waiting} așteaptă · ${ready} gata`} onClick={onShowShop}>
				<Bar
					parts={[
						{ key: "work", value: working, color: STATE.run },
						{ key: "wait", value: waiting, color: STATE.wait },
						{ key: "ready", value: ready, color: STATE.ok },
					]}
				/>
			</Stat>
		</div>
	);
}
