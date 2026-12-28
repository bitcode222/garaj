"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ReceiptText, Search, Users, Wrench } from "lucide-react";
import { MakeTile } from "@/components/ds/car";
import { PageTitle, SectionHeader } from "@/components/ds/blocks";
import { IosEmpty, IosGroup, IosPill, IosRow, IosSearchField } from "@/components/ds/ios";
import { PHONE } from "@/components/ds/nav-bar";
import { useMediaQuery, writeQuery } from "@/lib/hooks";
import { useListSearch, useWorkspaceChoice } from "@/lib/workspace-state";
import { WorkspacePage, WorkspaceHeader, WorkspaceFilters } from "@/components/ds/workspace";
import { EmptyState } from "@/components/ds/data";
import { Button } from "@/components/ui/button";
import { Page } from "@/components/ds/page";
import { Plate } from "@/components/ds/plate";
import { ListPageSkeleton } from "@/components/ds/skeletons";
import { GROUPS, useSearch } from "@/components/shell/command-results";
import { vehicleName } from "@/domain/vehicle";
import { AREA, TONE_COLOR } from "@/lib/colors";
import { plural } from "@/lib/format";
import { WORK_ORDER_STATUS } from "@/lib/labels";
import { useCollection, useIsReady } from "@/lib/store/hooks";
import { StatusDot } from "@/components/ds/blocks";

// Caută as a page (docs/DESIGN.md §4, "File"): one big field and every match, grouped. ⌘K stays the quick window; its
// "Vezi toate rezultatele" comes here.
const ICONS = { customer: Users, workOrder: Wrench, invoice: ReceiptText };
const COLORS = { customer: AREA.clienti, workOrder: AREA.lucrare, invoice: AREA.factura };

export function SearchPage() {
	const ready = useIsReady();
	const phone = useMediaQuery(PHONE);
	const router = useRouter();
	const [query, change] = useListSearch((text) => {
		if (!phone) return writeQuery({ q: text, kind: null });
		router.replace(text ? `/search/?q=${encodeURIComponent(text)}` : "/search/", { scroll: false });
	});
	const [only, setOnly] = useWorkspaceChoice("kind", GROUPS.map((g) => g.type), "all");
	const vehicles = useCollection("vehicles");
	const workOrders = useCollection("workOrders");
	const search = useSearch(query, 60);
	if (!ready) return <ListPageSkeleton />;

	const counts = Object.fromEntries(GROUPS.map((group) => [group.type, search.results[group.type]?.length ?? 0]));
	const total = Object.values(counts).reduce((n, count) => n + count, 0);
	const selected = counts[only] ? only : "all";
	const matches = GROUPS.filter((group) => counts[group.type]);
	const shown = matches.filter((group) => selected === "all" || selected === group.type);

	// The phone: the iPhone's Caută (ios-native/Garaj/Views/HomeView.swift, SearchView): the large title, the field under
	// it, the empty state while nothing is typed, the matches in grey-capped groups with their state as a pill.
	if (phone) {
		return (
			<Page width="narrow" className="space-y-5">
				<PageTitle title="Caută" actions={null} />
				<IosSearchField value={query} onChange={change} placeholder="Mașină, client, lucrare, factură" />
				{!search.tokens.length ? (
					<IosEmpty icon={Search} title="Caută clienți, mașini, lucrări" className="pt-10">
						Număr de înmatriculare, client, telefon, VIN, număr de lucrare sau de factură.
					</IosEmpty>
				) : !total ? (
					<IosEmpty icon={Search} title={`Niciun rezultat pentru „${search.deferred}”`} className="pt-10">
						Verifică ce ai scris sau încearcă altceva.
					</IosEmpty>
				) : (
					shown.map((group) => (
						<IosGroup key={group.type} caps={group.heading}>
							{search.results[group.type].map((item) => {
								const status = item.status && WORK_ORDER_STATUS[item.status];
								return <IosRow key={item.id} href={group.href(item.id)} title={item.title} detail={item.subtitle} trailing={status ? <IosPill color={TONE_COLOR[status.tone]}>{status.label}</IosPill> : null} />;
							})}
						</IosGroup>
					))
				)}
			</Page>
		);
	}

	return (
		<WorkspacePage className="space-y-5">
			<WorkspaceHeader title="Caută" description="Număr de înmatriculare, VIN, nume, telefon sau număr de document" />
			<label className="flex h-14 items-center gap-3 rounded-2xl border bg-card px-4 focus-within:ring-2 focus-within:ring-ring">
				<Search className="size-5 text-muted-foreground" aria-hidden />
				<input
					autoFocus
					value={query}
					onChange={(event) => change(event.target.value)}
					placeholder="ex. B 123 ABC, Popescu, 0722…"
					className="min-w-0 flex-1 bg-transparent text-[20px] outline-none placeholder:text-muted-foreground/70"
					aria-label="Caută"
				/>
				{search.tokens.length > 0 && <span role="status" className="shrink-0 text-sm text-muted-foreground">{plural(total, "rezultat", "rezultate")}</span>}
			</label>
			{total > 0 && (
				<WorkspaceFilters
					value={selected}
					onChange={setOnly}
					label="Tip de rezultat"
					options={[{ value: "all", label: "Tot", count: total }, ...matches.map(({ type, heading }) => ({ value: type, label: heading, count: counts[type] }))]}
				/>
			)}
			{!search.tokens.length ? (
				<p className="rounded-xl border border-dashed bg-card px-6 py-10 text-center text-sm text-muted-foreground">Scrie ce cauți. Merge și cu o parte din număr sau din nume.</p>
			) : !total ? (
				<EmptyState icon={Search} title={`Nimic găsit pentru „${search.deferred}”`} description="Încearcă o parte din număr sau din nume." action={<Button variant="outline" onClick={() => change("")}>Șterge căutarea</Button>} />
			) : (
				shown.map((group) => (
					<section key={group.type} className="space-y-3" aria-label={group.heading}>
						<SectionHeader title={group.heading} subtitle={plural(counts[group.type], "rezultat", "rezultate")} />
						{group.type === "vehicle" ? (
							<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
								{search.results.vehicle.map((item) => {
									const vehicle = vehicles[item.id];
									return (
										<Link key={item.id} href={group.href(item.id)} className="flex min-w-0 items-center gap-3 rounded-xl border bg-card p-3 hover:bg-accent/40">
											<MakeTile make={vehicle?.make} size={44} />
											<span className="min-w-0">
												<span className="block truncate text-[14px] font-semibold">{vehicleName(vehicle) || "Mașină"}</span>
												<span className="mt-0.5 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
													<Plate value={item.plate} size="sm" />
													<span className="truncate">{item.subtitle.split(" · ").slice(1).join(" · ")}</span>
												</span>
											</span>
										</Link>
									);
								})}
							</div>
						) : (
							<ul className="divide-y overflow-hidden rounded-xl border bg-card">
								{search.results[group.type].map((item) => {
									const Icon = ICONS[item.type];
									const order = item.type === "workOrder" ? workOrders[item.id] : null;
									const make = order ? vehicles[order.vehicleId]?.make : null;
									return (
										<li key={item.id}>
											<Link href={group.href(item.id)} className="flex min-h-12 items-center gap-3 px-3.5 py-2 hover:bg-accent/40">
												{make ? (
													<MakeTile make={make} size={32} />
												) : (
													<span className="flex size-8 shrink-0 items-center justify-center rounded-[8px]" style={{ background: `color-mix(in srgb, ${COLORS[item.type]} 14%, transparent)`, color: COLORS[item.type] }}>
														<Icon className="size-4" aria-hidden />
													</span>
												)}
												<span className="min-w-0 flex-1">
													<span className="block truncate text-[13.5px] font-medium">{item.title}</span>
													{item.subtitle && <span className="block truncate text-xs text-muted-foreground">{item.subtitle}</span>}
												</span>
												{item.status && WORK_ORDER_STATUS[item.status] && <StatusDot color={TONE_COLOR[WORK_ORDER_STATUS[item.status].tone]}>{WORK_ORDER_STATUS[item.status].label}</StatusDot>}
											</Link>
										</li>
									);
								})}
							</ul>
						)}
					</section>
				))
			)}
		</WorkspacePage>
	);
}
