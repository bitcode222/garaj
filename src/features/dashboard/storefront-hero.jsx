"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronRight, Globe, LockKeyhole, TrendingDown, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { addDaysISO } from "@/domain/dates";
import { localRequests, SERIES_DAYS, storefrontStats } from "@/domain/storefront-stats";
import { STATE } from "@/lib/colors";
import { fmtDate, plural } from "@/lib/format";
import { useCollection, useSettings, useStoreValue } from "@/lib/store/hooks";
import { demoStorefront, useWorkerStorefront } from "@/lib/storefront-stats";
import styles from "./storefront-hero.module.css";

// The top of Azi (owner, 21 Dec 2026, from his sketch): the public page under a sky, its name and links on the left, the
// last two weeks' visits in the middle, the page itself as a tilted window sinking into the clouds on the right. The
// numbers are domain/storefront-stats.js; the requests' line opens the rest of them.

const STOREFRONT = "/service/";
// The same page, embed=1: no live socket, no minute timer, so the window costs one page load while it is on screen.
const EMBED = "/service/?embed=1";
const EDIT = "/storefront/";
const FRAME_WIDTH = 1280;
const LAST = SERIES_DAYS - 1;

const number = (n) => n.toLocaleString("ro-RO");
const visits = (n) => plural(n, "vizită", "vizite");

/** The series as points in a 100 × 100 box, with some air over the busiest day. */
function points(series) {
	const top = Math.max(...series, 1) / 0.88;
	return series.map((n, i) => [(i * 100) / (series.length - 1), 100 - (n / top) * 100]);
}

/** A smooth line through the points that never overshoots a day's value (monotone cubic). */
function smooth(list) {
	const slope = (i) => {
		if (i <= 0 || i >= list.length - 1) return 0;
		const before = list[i][1] - list[i - 1][1];
		const after = list[i + 1][1] - list[i][1];
		return before * after > 0 ? Math.sign(before) * Math.min(Math.abs(before), Math.abs(after)) : 0;
	};
	const step = 100 / (list.length - 1) / 3;
	return list.map(([x, y], i) => (i === 0 ? `M${x} ${y}` : `C${list[i - 1][0] + step} ${list[i - 1][1] + slope(i - 1) / 3} ${x - step} ${y - slope(i) / 3} ${x} ${y}`)).join(" ");
}

function Trend({ pct }) {
	if (pct == null) return null;
	const Icon = pct < 0 ? TrendingDown : TrendingUp;
	return (
		<span className={styles.trend} title="Ultimele 7 zile față de cele 7 dinainte">
			<Icon aria-hidden /> {pct > 0 ? "+" : pct < 0 ? "−" : ""}
			{Math.abs(pct)}%<span className="sr-only"> față de săptămâna trecută</span>
		</span>
	);
}

function Visits({ views, today }) {
	const [hover, setHover] = useState(null);
	if (!views) {
		return (
			<div className={styles.chart}>
				<p className={styles.caption}>Vizite azi</p>
				<span className={styles.dash}>—</span>
				<p className={styles.unknown}>Vizitele se numără pe pagina publicată pe Cloudflare.</p>
			</div>
		);
	}
	const list = points(views.series);
	const line = smooth(list);
	const at = hover ?? LAST;
	const [x, y] = list[at];
	const dayAt = (i) => addDaysISO(today, i - LAST);
	const point = (event) => {
		const box = event.currentTarget.getBoundingClientRect();
		setHover(Math.max(0, Math.min(LAST, Math.round(((event.clientX - box.left) / box.width) * LAST))));
	};
	// Today's number stands over the line's end, above the days just before it.
	const top = Math.min(...list.slice(-3).map((p) => p[1]));
	return (
		<figure className={styles.chart}>
			<figcaption className={styles.caption}>
				Vizite azi <Trend pct={views.weekChange} />
			</figcaption>
			<div
				role="slider"
				tabIndex={0}
				aria-label="Vizite zilnice"
				aria-valuemin={0}
				aria-valuemax={LAST}
				aria-valuenow={at}
				aria-valuetext={`${fmtDate(dayAt(at), "d MMM")} · ${visits(views.series[at])}`}
				onKeyDown={(event) => {
					const next = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, Home: 0, End: LAST }[event.key];
					if (next == null) return;
					event.preventDefault();
					setHover(Math.max(0, Math.min(LAST, next)));
				}}
				onBlur={() => setHover(null)}
				className={styles.plot}
				style={{ "--x": `${x}%`, "--y": `${y}%`, "--top": `${top}%` }}
				onPointerMove={point}
				onPointerDown={point}
				onPointerLeave={(event) => { if (event.pointerType !== "touch") setHover(null); }}
			>
				<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
					<defs>
						<linearGradient id="azi-visits" x1="0" x2="0" y1="0" y2="1">
							<stop stopColor="currentColor" stopOpacity=".33" />
							<stop offset="1" stopColor="currentColor" stopOpacity=".025" />
						</linearGradient>
					</defs>
					<path d="M0 25H100M0 62.5H100" fill="none" stroke="currentColor" strokeOpacity=".16" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
					<path d={`${line} L100 100 H0Z`} fill="url(#azi-visits)" />
					<path d={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
				</svg>
				{hover != null && <span className={styles.guide} />}
				<span className={styles.mark} />
				{hover == null ? (
					<span className={styles.value}>{number(views.today)}</span>
				) : (
					<span className={styles.tip}>
						{at === LAST ? "Azi" : fmtDate(dayAt(at), "d MMM")} · {visits(views.series[at])}
					</span>
				)}
			</div>
			<div className={styles.axis} aria-hidden>
				<span>{fmtDate(dayAt(0), "d MMM")}</span>
				<span>{fmtDate(dayAt(Math.floor(LAST / 2)), "d MMM")}</span>
				<span>Azi</span>
			</div>
		</figure>
	);
}

function Ring({ pct }) {
	return (
		<span className="relative grid size-28 shrink-0 place-items-center">
			<svg viewBox="0 0 120 120" className="absolute inset-0 size-full -rotate-90" aria-hidden>
				<circle cx="60" cy="60" r="52" fill="none" strokeWidth="12" className="stroke-muted" />
				{pct > 0 && <circle cx="60" cy="60" r="52" fill="none" strokeWidth="12" pathLength="100" strokeDasharray={`${pct} 100`} stroke={STATE.ok} />}
			</svg>
			<span className="azi-figure text-2xl tabular-nums">{pct == null ? "—" : `${pct}%`}</span>
		</span>
	);
}

function Rows({ rows }) {
	return (
		<dl className="min-w-0 flex-1 divide-y text-[14px]">
			{rows.map(([label, value]) => (
				<div key={label} className="flex items-baseline justify-between gap-4 py-2.5">
					<dt className="text-muted-foreground">{label}</dt>
					<dd className="font-medium tabular-nums">{value}</dd>
				</div>
			))}
		</dl>
	);
}

/** The month behind the hero's one line: visits, requests, and what became of them. */
function RequestsDialog({ open, onOpenChange, stats, demo }) {
	const { views, requests, conversionPct } = stats;
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="azi-type sm:max-w-md">
				<div>
					<DialogTitle>Cereri online</DialogTitle>
					<DialogDescription className="mt-1">Ultimele 30 de zile{demo ? " · cifre de probă" : ""}</DialogDescription>
				</div>
				<Rows
					rows={[
						["Vizite", views ? number(views.month) : "Necunoscute aici"],
						["Cereri", number(requests.month)],
						["Din vizite, cereri", conversionPct == null ? "—" : `${conversionPct.toLocaleString("ro-RO")}%`],
					]}
				/>
				<div className="flex items-center gap-6">
					<Ring pct={requests.takenPct} />
					<Rows
						rows={[
							["Acceptate", number(requests.taken)],
							["Refuzate sau expirate", number(requests.turnedDown)],
							["Așteaptă răspuns", number(requests.waiting)],
						]}
					/>
				</div>
				<Button asChild variant="outline" className="justify-self-end">
					<Link href="/appointments/">Vezi programările</Link>
				</Button>
			</DialogContent>
		</Dialog>
	);
}

/** The public page itself, scaled into the window. It mounts only while the card is on screen and the tab is showing. */
function LivePage() {
	const ref = useRef(null);
	const [on, setOn] = useState(false);
	const [scale, setScale] = useState(0.3);
	useEffect(() => {
		const el = ref.current;
		const seen = { inView: false, showing: !document.hidden };
		const update = () => setOn(seen.inView && seen.showing);
		const observer = new IntersectionObserver(([entry]) => {
			seen.inView = entry.isIntersecting;
			update();
		});
		const sizer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / FRAME_WIDTH));
		const onVisibility = () => {
			seen.showing = !document.hidden;
			update();
		};
		observer.observe(el);
		sizer.observe(el);
		document.addEventListener("visibilitychange", onVisibility);
		return () => {
			observer.disconnect();
			sizer.disconnect();
			document.removeEventListener("visibilitychange", onVisibility);
		};
	}, []);
	return (
		<div ref={ref} className={styles.window} style={{ "--scale": scale }} aria-hidden>
			{on && <iframe title="Pagina publică" src={EMBED} scrolling="no" tabIndex={-1} />}
		</div>
	);
}

/** `gutter`: the classes of the page's own column, so the hero's edges meet the sections below. */
export function StorefrontHero({ today, gutter }) {
	const settings = useSettings();
	const demo = useStoreValue("demo");
	const appointments = useCollection("appointments");
	const [details, setDetails] = useState(false);
	const worker = useWorkerStorefront(!demo);
	const source = demo ? demoStorefront(today) : worker;
	const stats = storefrontStats({
		today,
		views: source?.views ?? null,
		requests: source?.requests ?? localRequests(Object.values(appointments)),
		accounts: source?.accounts ?? null,
	});
	return (
		<section aria-label="Pagina publică" className={styles.hero}>
			<div className={styles.scene}>
				<div className={styles.sky} aria-hidden />
				<div className={gutter} style={{ height: "100%" }}>
					<div className={styles.row}>
						<div className={styles.intro}>
							<p className={styles.eyebrow}>
								<Globe className="size-4 shrink-0" aria-hidden /> Pagina publică
							</p>
							<h2 className={styles.name}>{settings.shop.name}</h2>
							<button type="button" className={styles.requests} onClick={() => setDetails(true)}>
								<span>
									<b>{plural(stats.requests.month, "cerere", "cereri")}</b> în ultimele 30 de zile
								</span>
								<ChevronRight className="size-3.5 shrink-0" aria-hidden />
							</button>
							<div className={styles.links}>
								<a href={STOREFRONT} target="_blank" rel="noreferrer" className={styles.go}>
									Deschide <ArrowUpRight className="size-4" aria-hidden />
								</a>
								<Link href={EDIT} className={styles.edit}>
									Editează
								</Link>
							</div>
						</div>
						<Visits views={stats.views} today={today} />
						<LivePage />
					</div>
				</div>
				<div className={styles.clouds} aria-hidden />
			</div>
			<RequestsDialog open={details} onOpenChange={setDetails} stats={stats} demo={demo} />
		</section>
	);
}
