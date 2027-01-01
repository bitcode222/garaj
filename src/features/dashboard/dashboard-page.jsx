"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, MoreHorizontal, Phone } from "lucide-react";
import { GlassPill } from "@/components/ds/glass";
import { CarCover, CoverButton, CoverIconButton } from "@/components/ds/car";
import { SectionHeader, TextFilters } from "@/components/ds/blocks";
import { Button } from "@/components/ui/button";
import { Page } from "@/components/ds/page";
import { Skeleton } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAccount } from "@/components/shell/account-menu";
import { plural } from "@/lib/format";
import { makeInk } from "@/lib/colors";
import { WORK_ORDER_STATUS } from "@/lib/labels";
import { openSheet, useIsSheetOpen } from "@/lib/sheets";
import { useCollection, useIsReady, useSettings, useToday } from "@/lib/store/hooks";
import { selectAziMoney } from "@/lib/store/selectors";
import { useNowMinute } from "@/lib/hooks";
import { atMinute } from "@/features/calendar/utils";
import { primaryAction } from "@/features/work-orders/job-action";
import { jobHeadline, jobSummary } from "@/features/work-orders/job-text";
import { DayBoard } from "@/features/calendar/day-board";
import { JOB_FILTERS, shopJobs } from "./azi-data";
import { StorefrontHero } from "./storefront-hero";
import { useCan } from "@/components/ds/admin-gate";
import { MoneyRow } from "./money-row";
import { PhoneAzi } from "./phone-azi";
import { TodaySection } from "./today-section";
import { PHONE } from "@/components/ds/nav-bar";
import { useMediaQuery } from "@/lib/hooks";

// Its own file: it brings the public page's texts with it, and it is the last thing on the page.
const StorefrontFooter = dynamic(() => import("./storefront-footer").then((m) => m.StorefrontFooter), { ssr: false });

// Azi (docs/DESIGN.md §4), one page: the public page under a sky, what waits today by category, the cars in the shop as
// solid covers, the day per lift, the money, and last the footer: how the public page does in Google.

// One column for every section, so their edges meet under the full-width sky.
const COLUMN = "mx-auto w-full max-w-[77rem] px-4 md:px-6 lg:px-8";

const carName = (vehicle) => [vehicle?.make, vehicle?.model].filter(Boolean).join(" ") || "Mașină";

function AziSkeleton() {
	return (
		<>
			<Skeleton className="hidden h-[clamp(272px,24vw,392px)] rounded-none md:block" />
			<Page width="wide" className={`${COLUMN} space-y-9`}>
				<div className="grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,17.5rem)_minmax(0,1fr)] xl:gap-x-14">
					<div className="space-y-2">
						<Skeleton className="mb-4 h-9 w-52" />
						{Array.from({ length: 5 }, (_, i) => (
							<Skeleton key={i} className="h-[62px] rounded-[10px]" />
						))}
					</div>
					<div className="space-y-3">
						<Skeleton className="mb-4 h-9 w-40" />
						{Array.from({ length: 4 }, (_, i) => (
							<Skeleton key={i} className="h-[109px] rounded-xl" />
						))}
					</div>
				</div>
				<div className="flex gap-4 overflow-hidden">
					{Array.from({ length: 4 }, (_, i) => (
						<Skeleton key={i} className="aspect-[3/4] w-[272px] shrink-0 rounded-[14px]" />
					))}
				</div>
			</Page>
		</>
	);
}

/** A job as a cover: its car's colour, the next step, and "…" for the rest. */
function JobCover({ order, vehicle, customer, staffId }) {
	const router = useRouter();
	const action = primaryAction(order, { staffId });
	// A tap opens the job's sheet over Azi; the full page stays one step away in "…".
	const open = () => openSheet("work-order-view", { id: order.id });
	const selected = useIsSheetOpen("work-order-view", order.id);
	const openPage = () => router.push(`/work-orders/detail/?id=${order.id}`);
	const light = makeInk(vehicle?.make) !== "#ffffff";
	return (
		<CarCover
			make={vehicle?.make}
			car={carName(vehicle)}
			code={`LUC #${order.number}`}
			plate={vehicle?.plate}
			status={WORK_ORDER_STATUS[order.status]?.label}
			title={jobHeadline(order)}
			detail={jobSummary(order)}
			selected={selected}
			solid
			onOpen={open}
			className="snap-start"
			action={
				action && (
					<CoverButton icon={action.icon} onClick={action.run}>
						{action.label}
					</CoverButton>
				)
			}
			menu={
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<CoverIconButton icon={MoreHorizontal} label="Mai multe" light={light} />
					</DropdownMenuTrigger>
					<DropdownMenuContent align="start" data-sheet-menu>
						<DropdownMenuItem onSelect={openPage}>
							<ExternalLink /> Deschide lucrarea
						</DropdownMenuItem>
						{customer?.phone && (
							<DropdownMenuItem asChild>
								<a href={`tel:${customer.phone}`}>
									<Phone /> Sună: {customer.name}
								</a>
							</DropdownMenuItem>
						)}
					</DropdownMenuContent>
				</DropdownMenu>
			}
		/>
	);
}

/** Which ends of a sideways shelf are in view, and a step of a full view either way. */
function useShelf(dep) {
	const ref = useRef(null);
	const [ends, setEnds] = useState({ start: true, end: true });
	const measure = () => {
		const el = ref.current;
		if (!el) return;
		const start = el.scrollLeft < 2;
		const end = el.scrollLeft >= el.scrollWidth - el.clientWidth - 2;
		setEnds((was) => (was.start === start && was.end === end ? was : { start, end }));
	};
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		el.scrollLeft = 0;
		const observer = new ResizeObserver(measure);
		observer.observe(el);
		return () => observer.disconnect();
	}, [dep]);
	const step = (dir) => {
		const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.95, behavior: calm ? "auto" : "smooth" });
	};
	return [ref, ends, measure, step];
}

/** The open jobs as solid covers in their cars' colours, filtered by stage. */
function InShop({ jobs, vehicles, customers, staffId, filter, setFilter, sectionRef }) {
	const keep = JOB_FILTERS.find((f) => f.value === filter)?.keep ?? (() => true);
	const shown = jobs.filter(keep);
	const [shelfRef, ends, measure, step] = useShelf(`${filter}:${shown.length}`);
	// The shelf's last height, kept while a filter has no cars, so the section does not shrink under the empty state.
	const [shelfHeight, setShelfHeight] = useState(0);
	const hasCars = shown.length > 0;
	useEffect(() => {
		const shelf = shelfRef.current;
		if (!shelf) return;
		// A shelf that has just left the page measures 0: keep the height it had.
		const sync = () => {
			if (shelf.offsetHeight) setShelfHeight(shelf.offsetHeight);
		};
		sync();
		const observer = new ResizeObserver(sync);
		observer.observe(shelf);
		return () => observer.disconnect();
	}, [hasCars, shelfRef]);
	const working = jobs.filter((o) => o.status === "in_progress").length;
	const ready = jobs.filter((o) => o.status === "ready").length;
	const filters = JOB_FILTERS.map((f) => ({ value: f.value, label: f.label, count: f.value === "all" ? null : jobs.filter(f.keep).length })).filter((f) => f.count !== 0 || f.value === filter);
	return (
		<section ref={sectionRef} className="@container scroll-mt-6 space-y-5 border-t pt-7" aria-label="Lucrări">
			<SectionHeader large title="Lucrări" subtitle={`${plural(jobs.length, "mașină", "mașini")} · ${working} în lucru, ${ready} gata de predat`} href="/work-orders/">
				<TextFilters label="Arată" value={filter} onChange={setFilter} options={filters} />
				<div className="ml-2 flex">
					<Button variant="ghost" size="icon" className="rounded-lg" aria-label="Lucrările anterioare" disabled={ends.start} onClick={() => step(-1)}>
						<ChevronLeft />
					</Button>
					<Button variant="ghost" size="icon" className="rounded-lg" aria-label="Următoarele lucrări" disabled={ends.end} onClick={() => step(1)}>
						<ChevronRight />
					</Button>
				</div>
			</SectionHeader>
			{shown.length ? (
				<div
					ref={shelfRef}
					onScroll={measure}
					className="no-scrollbar -mx-1 -my-1 grid snap-x scroll-px-1 grid-flow-col auto-cols-[max(15rem,calc((100%-2rem)/3))] gap-4 overflow-x-auto px-1 py-1 @min-[58rem]:auto-cols-[calc((100%-3rem)/4)]"
				>
					{shown.map((order) => (
						<JobCover key={order.id} order={order} vehicle={vehicles[order.vehicleId]} customer={customers[order.customerId]} staffId={staffId} />
					))}
				</div>
			) : (
				<div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-card px-6 py-10 text-center" style={{ minHeight: shelfHeight || undefined }}>
					<p className="text-[15px] font-semibold">Nicio mașină aici</p>
					<p className="text-sm text-muted-foreground">Când primești o mașină, apare aici în culoarea ei.</p>
					<GlassPill active onClick={() => openSheet("checkin")} className="mt-1 h-8 rounded-[8px] px-3 text-[13px]">
						Primește o mașină
					</GlassPill>
				</div>
			)}
		</section>
	);
}

/** Azi on tablet and desktop; a phone gets its own. */
export function DashboardPage() {
	const ready = useIsReady();
	const today = useToday();
	const minute = useNowMinute();
	const settings = useSettings();
	const workOrders = useCollection("workOrders");
	const vehicles = useCollection("vehicles");
	const customers = useCollection("customers");
	const appointments = useCollection("appointments");
	const invoices = useCollection("invoices");
	const payments = useCollection("payments");
	const staff = useCollection("staff");
	const bays = useCollection("bays");
	const { member } = useAccount();
	const [shopFilter, setShopFilter] = useState("all");
	const shopRef = useRef(null);
	const phone = useMediaQuery(PHONE);
	const canMoney = useCan("money");
	if (!ready || !today || minute == null) return <AziSkeleton />;

	const now = atMinute(today, minute);
	// A phone is the iPhone's Azi (docs/DESIGN.md "Telefon ca iPhone").
	if (phone) return <PhoneAzi today={today} now={now} />;
	const currency = settings.currency;
	const jobs = shopJobs(workOrders);
	const aziMoney = selectAziMoney(payments, workOrders, invoices, settings, today);
	const showShop = (filter) => {
		setShopFilter(filter);
		shopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
	};

	return (
		<div className="azi-type">
			<StorefrontHero today={today} gutter={COLUMN} />
			<Page width="wide" className={`${COLUMN} space-y-9`}>
				<TodaySection today={today} now={now} />
				<InShop jobs={jobs} vehicles={vehicles} customers={customers} staffId={member?.id ?? null} filter={shopFilter} setFilter={setShopFilter} sectionRef={shopRef} />
				<DayBoard section initialDay={today} today={today} bays={bays} staff={staff} appointments={appointments} workOrders={workOrders} vehicles={vehicles} settings={settings} />
				{/* The day's money is an admin area (domain/access.js). */}
				{canMoney && <MoneyRow {...aziMoney} today={today} currency={currency} onShowReady={() => showShop("ready")} />}
			</Page>
			<StorefrontFooter today={today} gutter={COLUMN} />
		</div>
	);
}
