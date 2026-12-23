"use client";

import { ChevronDown, TrendingDown, TrendingUp } from "lucide-react";
import { StatusDot } from "@/components/ds/blocks";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { monthKey } from "@/domain/dates";
import { billedByMonth, billedYears, chartMonths, owedNow, periodBefore, periodFigures } from "@/domain/invoice-list";
import { METHOD_SHADE } from "@/features/dashboard/money-row";
import { STATE } from "@/lib/colors";
import { fmtDate, formatMoney, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AGE_LABEL, METHOD_LABEL, monthName, shortDay } from "./invoice-words";
import styles from "./invoices.module.css";

// The money over the register: what is owed and how late it is, what was billed month by month, what came in and how.
// The ages and the months are also the register's filters. The numbers are domain/invoice-list.js.

const AGE_FILL = { d30: "var(--late-1)", d60: "var(--late-2)", d90: "var(--late-3)" };
const lei = (bani, currency) => formatMoney(bani, currency, { decimals: 0 });
const facturi = (n) => plural(n, "factură", "facturi");

function Figure({ amount, currency }) {
	const text = lei(amount, currency);
	const cut = text.lastIndexOf(" ");
	return (
		<p className={styles.figure}>
			{text.slice(0, cut)}
			<span>{text.slice(cut + 1)}</span>
		</p>
	);
}

/** What a period is held against: "1–23 nov." while it runs, "noiembrie" once it is over. */
function against(period, until) {
	const before = periodBefore(period);
	if (before.length === 4) return until ? `aceleași zile din ${before}` : before;
	if (!until) return monthName(before, period);
	return `${until.endsWith("-01") ? "" : "1–"}${shortDay(until, period)}`;
}

function Trend({ change, than }) {
	if (!change) return null;
	const Icon = change.pct < 0 ? TrendingDown : TrendingUp;
	const pct = Math.round(Math.abs(change.pct));
	if (!pct) return <span className={styles.trend}>la fel ca {than}</span>;
	return (
		<span className={styles.trend} title={`față de ${than}`}>
			<Icon aria-hidden />
			<span>
				<b>
					{change.pct < 0 ? "−" : "+"}
					{pct.toLocaleString("ro-RO")}%
				</b>{" "}
				față de {than}
			</span>
		</span>
	);
}

/** What is owed now, cut by how late it is; a row keeps only its invoices in the register. `any`: the shop has billed something. */
function Owed({ owed, any, age, currency, onAge }) {
	return (
		<section className={cn(styles.block, styles.owed)}>
			<div className={styles.caption}>
				<h2>De încasat</h2>
				{owed.count > 0 && (
					<p>
						{facturi(owed.count)}
						<span> · {plural(owed.customers, "client", "clienți")}</span>
					</p>
				)}
			</div>
			<Figure amount={owed.amount} currency={currency} />
			<p className={styles.note}>
				{owed.late.count ? (
					<StatusDot color={STATE.late} className={styles.dot}>
						{plural(owed.late.count, "restantă", "restante")}
						{owed.late.count > 1 ? ", cel mult " : " de "}
						{plural(owed.late.days, "zi", "zile")}
					</StatusDot>
				) : owed.count ? (
					"Nicio restanță"
				) : any ? (
					"Toate facturile sunt plătite"
				) : (
					"Nicio factură emisă"
				)}
			</p>
			<div className={styles.split} aria-hidden>
				{owed.amount > 0 ? (
					owed.ages.filter((a) => a.amount > 0).map((a) => <span key={a.key} className={a.key === "current" ? styles.hollow : undefined} style={{ flex: `${a.amount} 0 0`, background: AGE_FILL[a.key] }} />)
				) : (
					<span style={{ flex: 1, background: "var(--hair)" }} />
				)}
			</div>
			<div className={styles.lines} role="group" aria-label="De încasat, după întârziere">
				{owed.ages.map((a) => (
					<button key={a.key} type="button" className={styles.line} aria-pressed={age === a.key} disabled={!a.count} onClick={() => onAge(a.key)}>
						<i className={a.key === "current" ? styles.hollow : undefined} style={{ background: AGE_FILL[a.key] }} aria-hidden />
						<span>{AGE_LABEL[a.key]}</span>
						<b>{a.count ? lei(a.amount, currency) : "—"}</b>
					</button>
				))}
			</div>
		</section>
	);
}

/** Twelve months of billing: solid is the part already paid, hollow what is still owed. A column keeps its month in the register. */
function Months({ months, shown, month, currency, onMonth }) {
	const top = Math.max(...months.map((m) => m.billed), 1);
	// One stop for the Tab key; the arrows walk the months.
	const last = months.findLast((m) => m.count)?.month;
	const stop = months.some((m) => m.month === shown && m.count) ? shown : last;
	const walk = (event) => {
		const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
		if (!step) return;
		event.preventDefault();
		const buttons = [...event.currentTarget.querySelectorAll("button:not(:disabled)")];
		buttons[buttons.indexOf(document.activeElement) + step]?.focus();
	};
	return (
		<div className={styles.bars} role="group" aria-label="Facturat pe luni" onKeyDown={walk}>
			{months.map((m) => {
				const height = (Math.max(0, m.billed) / top) * 100;
				const out = m.billed > 0 ? Math.min(1, m.owed / m.billed) * height : 0;
				const name = monthName(m.month);
				return (
					<button
						key={m.month}
						type="button"
						className={styles.bar}
						data-on={!shown || m.month === shown ? "" : undefined}
						aria-pressed={m.month === month}
						aria-label={`${name}: ${lei(m.billed, currency)}, ${facturi(m.count)}${m.owed ? `, ${lei(m.owed, currency)} de încasat` : ""}`}
						tabIndex={m.month === stop ? 0 : -1}
						disabled={!m.count}
						onClick={() => onMonth(m.month)}
						style={{ "--in": height - out, "--out": out, "--height": height / 100 }}
					>
						<span className={styles.plot}>
							{out > 0 && <span className={cn(styles.out, styles.hollow)} />}
							{height > out && <span className={styles.in} />}
						</span>
						<span className={styles.month}>{fmtDate(`${m.month}-01`, "MMM").replace(".", "")}</span>
						{m.count > 0 && (
							<span className={styles.tip} aria-hidden>
								<span>{name}</span>
								{lei(m.billed, currency)} · {facturi(m.count)}
								{m.owed > 0 && <span>{lei(m.owed, currency)} de încasat</span>}
							</span>
						)}
					</button>
				);
			})}
		</div>
	);
}

/** The chart's range: the last 12 months, or a whole year. */
function YearMenu({ years, year, onYear }) {
	const LAST = "last";
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<button type="button" className={styles.period} aria-label={`Perioada: ${year ?? "ultimele 12 luni"}`}>
					<span>{year ?? "Ultimele 12 luni"}</span> <ChevronDown aria-hidden />
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-48">
				<DropdownMenuLabel className="text-xs text-muted-foreground">Perioada</DropdownMenuLabel>
				<DropdownMenuRadioGroup value={year ?? LAST} onValueChange={(value) => onYear(value === LAST ? null : value)}>
					<DropdownMenuRadioItem value={LAST}>Ultimele 12 luni</DropdownMenuRadioItem>
					{years.map((y) => (
						<DropdownMenuRadioItem key={y} value={y}>
							{y}
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/** `year`, `month`: the period chosen for the register too; without one the figures are the running month's. */
export function InvoiceMoney({ rows, payments, today, currency, year, month, age, onYear, onMonth, onAge }) {
	const period = month ?? year ?? monthKey(today);
	const owed = owedNow(rows, today);
	const figures = periodFigures(rows, Object.values(payments), period, today);
	const years = billedYears(rows);
	const recent = chartMonths(today);
	// A month before the last 12 shows in its own year.
	const range = year ?? (month && !recent.includes(month) ? month.slice(0, 4) : null);
	const months = billedByMonth(rows, range ? chartMonths(today, range) : recent);
	const name = monthName(period, today);
	const than = against(period, figures.until);
	return (
		<section className={styles.money} aria-label="Bani">
			<Owed owed={owed} any={years.length > 0} age={age} currency={currency} onAge={onAge} />
			<section className={cn(styles.block, styles.billed)}>
				<div className={styles.caption}>
					<h2>Facturat în {name}</h2>
					{figures.count > 0 && <p>{facturi(figures.count)}</p>}
					<YearMenu years={years} year={range} onYear={onYear} />
				</div>
				<Figure amount={figures.billed} currency={currency} />
				<div className={styles.note}>
					<Trend change={figures.change.billed} than={than} />
					{months.some((m) => m.owed > 0) && (
						<span className={styles.key}>
							<i className={styles.hollow} aria-hidden /> de încasat
						</span>
					)}
				</div>
				<Months months={months} shown={month ?? (year ? null : period)} month={month} currency={currency} onMonth={onMonth} />
			</section>
			<section className={cn(styles.block, styles.collected)}>
				<div className={styles.caption}>
					<h2>Încasat în {name}</h2>
					{figures.payments > 0 && <p>{plural(figures.payments, "plată", "plăți")}</p>}
				</div>
				<Figure amount={figures.collected} currency={currency} />
				<div className={styles.note}>
					<Trend change={figures.change.collected} than={than} />
				</div>
				<div className={styles.split} aria-hidden>
					{figures.methods.length ? figures.methods.map((m) => <span key={m.method} style={{ flex: `${m.amount} 0 0`, background: METHOD_SHADE[m.method] }} />) : <span style={{ flex: 1, background: "var(--hair)" }} />}
				</div>
				<ul className={styles.lines} aria-label="Încasat, după cum s-a plătit">
					{figures.methods.map((m) => (
						<li key={m.method} className={styles.line}>
							<i style={{ background: METHOD_SHADE[m.method] }} aria-hidden />
							<span className="first-letter:uppercase">{METHOD_LABEL[m.method]}</span>
							<b>{lei(m.amount, currency)}</b>
						</li>
					))}
				</ul>
			</section>
		</section>
	);
}
