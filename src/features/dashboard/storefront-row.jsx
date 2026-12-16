"use client";

import Link from "next/link";
import { ExternalLink, Globe, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { localRequests, SERIES_DAYS, storefrontStats } from "@/domain/storefront-stats";
import { AREA, STATE } from "@/lib/colors";
import { plural } from "@/lib/format";
import { useCollection, useSettings, useStoreValue } from "@/lib/store/hooks";
import { demoStorefront, useWorkerStorefront } from "@/lib/storefront-stats";

// The storefront on Azi (owner, 16 Dec 2026, in place of the day's money, which stays in the Bani row further down):
// the last row of the first section. How many opened the public page, how many asked for a time and how many of those
// the shop took, with the page itself one click away and its settings one more. Numbers: domain/storefront-stats.js.

const STOREFRONT = "/service/";
const EDIT = "/settings/#online";
const CELL = "flex min-w-0 flex-col gap-0.5 bg-card px-4 py-3 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

const number = (n) => n.toLocaleString("ro-RO");

function Stat({ label, value, detail, href, external, children }) {
	const body = (
		<>
			<span className="truncate text-xs font-medium text-muted-foreground">{label}</span>
			<span className="azi-figure truncate text-xl leading-tight font-bold tabular-nums">{value}</span>
			<span className="block truncate text-xs text-muted-foreground">{detail}</span>
			<span className="mt-auto block pt-2">{children}</span>
		</>
	);
	return external ? (
		<a href={href} target="_blank" rel="noreferrer" className={CELL}>
			{body}
		</a>
	) : (
		<Link href={href} className={CELL}>
			{body}
		</Link>
	);
}

function WeekChange({ pct }) {
	if (pct == null) return null;
	if (pct === 0) return <span>la fel ca săptămâna trecută</span>;
	return (
		<span className="font-medium" style={{ color: pct > 0 ? STATE.ok : STATE.late }}>
			{pct > 0 ? "↗" : "↘"} {Math.abs(pct)}% <span className="font-normal text-muted-foreground">față de săpt. trecută</span>
		</span>
	);
}

/** The last 14 days as bars, today the darkest. */
function Days({ series }) {
	const top = Math.max(...series, 1);
	return (
		<span className="flex h-5 items-end gap-[3px]" aria-hidden>
			{series.map((n, i) => (
				<span key={i} className="block flex-1 rounded-[2px]" style={{ height: `${Math.max(8, (n / top) * 100)}%`, background: AREA.programare, opacity: i === series.length - 1 ? 1 : 0.35 }} />
			))}
		</span>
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

export function StorefrontRow({ today }) {
	const settings = useSettings();
	const demo = useStoreValue("demo");
	const appointments = useCollection("appointments");
	const services = useCollection("services");
	const worker = useWorkerStorefront(!demo);
	const source = demo ? demoStorefront(today) : worker;
	const stats = storefrontStats({
		today,
		views: source?.views ?? null,
		requests: source?.requests ?? localRequests(Object.values(appointments)),
		accounts: source?.accounts ?? null,
	});
	const { views, requests } = stats;
	const published = Object.values(services).filter((service) => service.public !== false).length;
	const unknown = "—";
	const where = demo ? "Cifre de probă: magazinul demo nu se publică." : views ? `${plural(published, "serviciu publicat", "servicii publicate")}` : "Vizitele se numără pe pagina publicată pe Cloudflare.";

	return (
		<div role="group" aria-label="Pagina publică" className="overflow-hidden rounded-2xl border">
			<div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-card px-4 py-2.5">
				<Globe className="size-4 shrink-0" style={{ color: AREA.programare }} aria-hidden />
				<span className="min-w-0">
					<span className="text-[14px] font-semibold">Pagina publică</span>
					<span className="text-[13px] text-muted-foreground"> · {settings.shop.name} · {where}</span>
				</span>
				<span className="ml-auto flex gap-2">
					<Button asChild variant="outline" size="sm">
						<a href={STOREFRONT} target="_blank" rel="noreferrer">
							<ExternalLink /> Deschide
						</a>
					</Button>
					<Button asChild variant="outline" size="sm">
						<Link href={EDIT}>
							<Pencil /> Editează
						</Link>
					</Button>
				</span>
			</div>
			<div className="grid gap-px bg-border sm:grid-cols-2 xl:grid-cols-4">
				<Stat label="Vizite azi" value={views ? number(views.today) : unknown} href={STOREFRONT} external detail={views ? <WeekChange pct={views.weekChange} /> : "Necunoscute aici"}>
					{views && <Days series={views.series} />}
					{views && <span className="sr-only">{`Ultimele ${SERIES_DAYS} zile: ${views.series.join(", ")}`}</span>}
				</Stat>
				<Stat label="Cereri online · 30 de zile" value={number(requests.month)} href="/appointments/" detail={requests.waiting ? `${number(requests.waiting)} așteaptă răspuns` : "Toate au primit răspuns"}>
					<Bar
						parts={[
							{ key: "wait", value: requests.waiting, color: STATE.wait },
							{ key: "taken", value: requests.taken, color: STATE.ok },
							{ key: "down", value: requests.turnedDown, color: STATE.off },
						]}
					/>
				</Stat>
				<Stat label="Din vizite, cereri" value={stats.conversionPct == null ? unknown : `${stats.conversionPct.toLocaleString("ro-RO")}%`} href={STOREFRONT} external detail={views ? `${number(requests.month)} din ${number(views.month)} vizite în 30 de zile` : "Apare odată cu vizitele"} />
				<Stat
					label="Acceptate"
					value={requests.takenPct == null ? unknown : `${requests.takenPct}%`}
					href="/appointments/"
					detail={requests.taken + requests.turnedDown ? `${number(requests.taken)} acceptate · ${number(requests.turnedDown)} refuzate sau expirate` : "Nicio cerere decisă încă"}
				>
					<Bar
						parts={[
							{ key: "taken", value: requests.taken, color: STATE.ok },
							{ key: "down", value: requests.turnedDown, color: STATE.late },
						]}
					/>
				</Stat>
			</div>
		</div>
	);
}
