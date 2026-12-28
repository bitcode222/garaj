"use client";

import { PhoneVehicles } from "@/features/phone/registry-lists";
import { PHONE } from "@/components/ds/nav-bar";
import { useMediaQuery } from "@/lib/hooks";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo } from "react";
import { CarFront, Plus, Wrench } from "lucide-react";
import { EmptyState } from "@/components/ds/data";
import { MakeLogo } from "@/components/ds/make-logo";
import { DataList, ListHeader, ListRow } from "@/components/ds/list";
import { WorkspaceFilters, WorkspaceHeader, WorkspacePage } from "@/components/ds/workspace";
import { useListSearch, useWorkspaceChoice } from "@/lib/workspace-state";
import { useViewSwitch } from "@/components/ds/blocks";
import { CarCover, MakeTile } from "@/components/ds/car";
import { PEOPLE_LOOKS, PEOPLE_LOOK_KEY } from "@/features/common/people-look";
import { PlateTag, VehicleLabel } from "@/components/ds/make-logo";
import { ListPageSkeleton } from "@/components/ds/skeletons";
import { ToneBadge } from "@/components/ds/tone";
import { Button } from "@/components/ui/button";
import { fold, matchesTokens, queryTokens } from "@/domain/search";
import { deadline, lastReading, normalizePlate, serviceDue, vehicleName } from "@/domain/vehicle";
import { OPEN_STATUSES } from "@/domain/work-order";
import { fmtKm, plural } from "@/lib/format";
import { BODY_TYPES, DEADLINE_STATUS, FUELS, IN_SHOP_LABEL } from "@/lib/labels";
import { activeCount, emptyFilters, matchesListFilters } from "@/domain/vehicle-filters";
import { SmartSearch, VehicleFilterBar, filtersSummary, useFilterOptions, useVehicleFilters } from "./vehicle-filters";
import { useOpenDetail } from "@/lib/detail-mode";
import { openSheet } from "@/lib/sheets";
import { useCollection, useIsReady, useToday } from "@/lib/store/hooks";
import { SwipeRow } from "@/components/ds/swipe-row";
import { contactSwipeActions } from "@/features/common/swipe-actions";

const FILTERS = [
	{ value: "all", label: "Toate" },
	{ value: "shop", label: "În service", tone: "orange" },
	{ value: "itp", label: "ITP ≤ 30 zile", tone: "yellow" },
	{ value: "rca", label: "RCA ≤ 30 zile", tone: "purple" },
	{ value: "service", label: "Revizie scadentă", tone: "blue" },
];

function DeadlineChip({ label, info }) {
	if (info.status === "unknown") return <ToneBadge size="sm">{label} —</ToneBadge>;
	const text = info.days < 0 ? `${label} expirat` : info.days <= 30 ? `${label} ${info.days} z` : `${label} ok`;
	return (
		<ToneBadge tone={DEADLINE_STATUS[info.status].tone} size="sm">
			{text}
		</ToneBadge>
	);
}

export function VehiclesPage() {
	const ready = useIsReady();
	const phone = useMediaQuery(PHONE); // a phone: the iPhone's list (docs/DESIGN.md "Telefon ca iPhone")
	const router = useRouter();
	const openDetail = useOpenDetail();
	const today = useToday();
	const vehicles = useCollection("vehicles");
	const customers = useCollection("customers");
	const workOrders = useCollection("workOrders");
	const [filter, setFilter] = useWorkspaceChoice("status", FILTERS.map((f) => f.value), "all");
	const [look, lookSwitch] = useViewSwitch(PEOPLE_LOOK_KEY, PEOPLE_LOOKS);
	const [query, setQuery] = useListSearch();
	const deferred = useDeferredValue(query);
	// Body types › makes › models, then fuel, year and owner, in the address (owner, 15 Dec 2026). A car page's
	// breadcrumb links here with its steps picked.
	const [filters, setFilters] = useVehicleFilters(!phone);
	const options = useFilterOptions(vehicles, customers, filters);
	const summary = filtersSummary(filters, options);
	const filtered = activeCount(filters) > 0;

	useEffect(() => {
		router.prefetch("/vehicles/detail/");
	}, [router]);

	const rows = useMemo(() => {
		if (!today) return [];
		const inShop = new Set(Object.values(workOrders).filter((o) => OPEN_STATUSES.includes(o.status)).map((o) => o.vehicleId));
		return Object.values(vehicles)
			.filter((vehicle) => matchesListFilters(vehicle, filters))
			.map((vehicle) => {
				const owner = customers[vehicle.customerId];
				return {
					vehicle,
					owner,
					inShop: inShop.has(vehicle.id),
					itp: deadline(vehicle.itpExpiry, today),
					rca: deadline(vehicle.rcaExpiry, today),
					service: serviceDue(vehicle, today),
					km: lastReading(vehicle)?.km ?? null,
					hay: fold(`${vehicle.plate} ${normalizePlate(vehicle.plate)} ${vehicle.vin} ${vehicleName(vehicle)} ${owner?.name ?? ""} ${FUELS[vehicle.fuel] ?? ""} ${BODY_TYPES[vehicle.bodyType] ?? ""}`),
				};
			})
			.sort((a, b) => normalizePlate(a.vehicle.plate).localeCompare(normalizePlate(b.vehicle.plate)));
	}, [vehicles, customers, workOrders, today, filters]);

	const matchers = {
		all: () => true,
		shop: (r) => r.inShop,
		itp: (r) => r.itp.status === "soon" || r.itp.status === "expired",
		rca: (r) => r.rca.status === "soon" || r.rca.status === "expired",
		service: (r) => r.service.status === "soon" || r.service.status === "expired",
	};
	const counts = Object.fromEntries(FILTERS.map((f) => [f.value, rows.filter(matchers[f.value]).length]));
	const tokens = queryTokens(deferred);
	const visible = rows.filter((r) => matchers[filter](r) && (!tokens.length || matchesTokens(r.hay, tokens)));

	if (!ready || !today) return <ListPageSkeleton />;
	if (phone) return <PhoneVehicles />;

	const clear = () => {
		if (filtered) setFilters(emptyFilters());
		setFilter("all");
		setQuery("");
	};
	const emptyState = filtered || filter !== "all" || deferred.trim() ? (
		<EmptyState
			icon={CarFront}
			title={deferred.trim() ? `Nimic pentru „${deferred.trim()}”` : "Nicio mașină pentru filtrele alese"}
			description={filtered ? `Caut doar în ${summary}.` : "Schimbă căutarea sau verifică filtrele alese."}
			action={<Button variant="outline" onClick={clear}>Șterge filtrele</Button>}
		/>
	) : (
		<EmptyState icon={CarFront} title="Nicio mașină încă" action={<Button onClick={() => openSheet("vehicle")}>Adaugă mașină</Button>} />
	);

	return (
		<WorkspacePage>
			<WorkspaceHeader title="Mașini" summary={`${plural(rows.length, "mașină", "mașini")} · ${counts.shop} ${IN_SHOP_LABEL.toLowerCase()}`}>
				{lookSwitch}
				<Button onClick={() => openSheet("vehicle")}><Plus /> Mașină nouă</Button>
			</WorkspaceHeader>
			<WorkspaceFilters
				label="Starea mașinii"
				value={filter}
				onChange={setFilter}
				options={FILTERS.map((f) => ({ ...f, count: counts[f.value] }))}
				search={<SmartSearch query={query} onQuery={setQuery} filters={filters} options={options} onChange={setFilters} summary={summary} />}
			/>
			<VehicleFilterBar filters={filters} options={options} onChange={setFilters} className="mb-4" />
			{look === "gallery" ? (
				visible.length ? (
					<div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
						{visible.slice(0, 120).map((r) => {
							const late = [r.itp, r.rca].find((d) => d.status === "expired");
							const soon = [r.itp, r.rca].find((d) => d.status === "soon");
							return (
								<CarCover
									key={r.vehicle.id}
									make={r.vehicle.make}
									car={vehicleName(r.vehicle) || "Mașină"}
									plate={r.vehicle.plate}
									status={r.inShop ? IN_SHOP_LABEL : late ? "Acte expirate" : soon ? "Acte expiră curând" : null}
									eyebrow={[r.vehicle.year, FUELS[r.vehicle.fuel]].filter(Boolean).join(" · ") || "Mașină"}
									title={r.owner?.name || "Fără proprietar"}
									detail={r.km != null ? fmtKm(r.km) : null}
									onOpen={() => openDetail("vehicle", r.vehicle.id)}
									width="auto"
									height={256}
								/>
							);
						})}
						{visible.length > 120 && <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-3 xl:col-span-4">Primele 120 din {visible.length}. Caută ca să le găsești pe celelalte.</p>}
					</div>
				) : (
					emptyState
				)
			) : (
				<DataList
					items={visible}
					getKey={(r) => r.vehicle.id}
					empty={emptyState}
					header={
						<ListHeader cols="md:grid-cols-[minmax(0,1.35fr)_94px_minmax(0,1fr)_90px_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.2fr)_120px_minmax(0,1fr)_110px_minmax(0,1fr)]">
							<span>Mașină</span>
							<span>Nr.</span>
							<span>Proprietar</span>
							<span className="text-right">Kilometraj</span>
							<span>Termene</span>
						</ListHeader>
					}
					renderRow={(r, index) => (
						<SwipeRow
							leading={contactSwipeActions(r.owner?.phone)}
							trailing={[{ key: "checkin", label: "Primire", icon: Wrench, tone: "orange", onSelect: () => openSheet("checkin", { vehicleId: r.vehicle.id }) }]}
							peek={index === 0}
						>
							<ListRow onClick={() => openDetail("vehicle", r.vehicle.id)} className="md:grid md:grid-cols-[minmax(0,1.35fr)_94px_minmax(0,1fr)_90px_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.2fr)_120px_minmax(0,1fr)_110px_minmax(0,1fr)] md:gap-3">
								<div className="flex min-w-0 flex-1 items-center gap-3">
									<MakeTile make={r.vehicle.make} size={32} className="max-md:hidden" />
									<div className="min-w-0 flex-1">
										<p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-medium md:text-sm">
											<MakeLogo make={r.vehicle.make} className="md:hidden" />
											<span className="min-w-0 [overflow-wrap:anywhere]">{vehicleName(r.vehicle) || "Mașină"}</span>
											{r.inShop && <ToneBadge tone="orange" size="sm">în service</ToneBadge>}
										</p>
										<p className="truncate text-xs text-muted-foreground">
											{[r.vehicle.year, r.vehicle.engine, FUELS[r.vehicle.fuel]].filter(Boolean).join(" · ")}
											<span className="md:hidden"> · {r.owner?.name}</span>
										</p>
									</div>
									<PlateTag value={r.vehicle.plate} className="md:hidden" />
								</div>
								<span className="hidden md:block">
									<PlateTag value={r.vehicle.plate} />
								</span>
								<span className="hidden truncate text-sm md:block">{r.owner?.name}</span>
								<span className="hidden text-right text-sm text-muted-foreground tabular-nums md:block">{fmtKm(r.km)}</span>
								<span className="hidden flex-wrap gap-1 md:flex">
									<DeadlineChip label="ITP" info={r.itp} />
									<DeadlineChip label="RCA" info={r.rca} />
								</span>
							</ListRow>
						</SwipeRow>
					)}
				/>
			)}
		</WorkspacePage>
	);
}
