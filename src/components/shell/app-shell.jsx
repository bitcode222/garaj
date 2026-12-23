"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCollection, useToday } from "@/lib/store/hooks";
import { selectReminders, selectToConfirm } from "@/lib/store/selectors";
import { OPEN_STATUSES } from "@/domain/work-order";
import { haptics } from "@/lib/haptics";
import { useLocalPreference, useNowMinute } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { atMinute } from "@/features/calendar/utils";
import { PageTransition } from "./page-transition";
import { PROGRAMARI_PAGES, TABS, isActive } from "./nav";
import { QuickCreate } from "./quick-create";
import { Sidebar } from "./sidebar";
import { openCommandMenu } from "./command-state";
import { AccountMenu } from "./account-menu";
import { AdminPinDialog } from "./admin-pin";
import { KeyHint } from "@/components/ds/blocks";
import { Glass } from "@/components/ds/glass";
import { RunningJobBar } from "@/features/running/running-job";
import { REST_LOOK_KEY, REST_VALUES } from "@/features/common/rest-look";

/** "Caută": the ⌘K window with "Listă", the results page with "File" (docs/DESIGN.md §4). ⌘K itself always opens the window. */
function useOpenSearch() {
	const router = useRouter();
	const [look] = useLocalPreference(REST_LOOK_KEY, REST_VALUES[0], REST_VALUES);
	return () => (look === "tabs" ? router.push("/search/") : openCommandMenu());
}

const CommandMenu = dynamic(() => import("./command-menu").then((m) => m.CommandMenu), { ssr: false });
const GlobalSheets = dynamic(() => import("./global-sheets").then((m) => m.GlobalSheets), { ssr: false });

function useBadges() {
	const today = useToday();
	const workOrders = useCollection("workOrders");
	const reminders = selectReminders(
		today,
		useCollection("vehicles"),
		useCollection("customers"),
		useCollection("invoices"),
		useCollection("payments"),
		workOrders,
		useCollection("appointments"),
		useCollection("contacts"),
	);
	const minute = useNowMinute();
	const appointments = useCollection("appointments");
	let openOrders = 0;
	for (const id in workOrders) if (OPEN_STATUSES.includes(workOrders[id].status)) openOrders++;
	// The same count as Azi's "De confirmat": what waits for a call or a decision.
	const toConfirm = today && minute != null ? selectToConfirm(appointments, atMinute(today, minute)).total : 0;
	return { openOrders, reminders: reminders.length, toConfirm };
}

const PROGRAMARI_KEY = "garaj.programari";
const PHONE = "(max-width: 767px)"; // the tab bar exists only there

// The tab in view sits in a grey pill, its icon and name orange, as the iPhone's tab bar.
const tabClass = (active) =>
	cn(
		"touch-none-callout relative flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-semibold transition-[color,background-color,transform,opacity] duration-150 active:scale-95 active:opacity-70",
		active ? "bg-foreground/[0.07] text-brand" : "text-foreground",
	);

/** The phone's tab bar, as the iPhone app's: a floating glass capsule, Azi · Lucrări · Agendă · Registru · Căutare. */
function TabBar({ pathname, badges }) {
	// Agendă opens where it was left; the first time on the Listă, as the iPhone's.
	const [programari] = useLocalPreference(PROGRAMARI_KEY, "/appointments/", PROGRAMARI_PAGES);
	return (
		<Glass
			as="nav"
			preset="capsule"
			media={PHONE}
			data-print="hide"
			className="fixed inset-x-3 bottom-[calc(var(--safe-bottom)+0.625rem)] z-40 h-[62px] rounded-full border bg-card/90 shadow-[0_8px_30px_-12px_rgb(0_0_0/0.3)] backdrop-blur-xl md:hidden"
			aria-label="Navigare principală"
		>
			<ul className="grid h-full grid-cols-5 p-1">
				{TABS.map((item) => {
					// Căutare is a tab with its page, as on the iPhone (⌘K stays the window on a desktop).
					if (item.search) {
						const here = pathname.startsWith("/search");
						return (
							<li key="search">
								<Link href="/search/" aria-current={here ? "page" : undefined} onClick={() => haptics.selection()} className={tabClass(here)}>
									<item.icon className={cn("size-6", here ? "stroke-[2.25]" : "stroke-[1.9]")} aria-hidden />
									{item.label}
								</Link>
							</li>
						);
					}
					const active = isActive(item, pathname);
					const count = item.badge ? badges[item.badge] : 0;
					return (
						<li key={item.href}>
							<Link
								href={item.href === "/calendar/" ? programari : item.href}
								aria-current={active ? "page" : undefined}
								onClick={(event) => {
									haptics.selection();
									// Like a native tab bar: tapping the current tab goes back to the top.
									if (active && pathname.replace(/\/$/, "") === item.href.replace(/\/$/, "")) {
										event.preventDefault();
										window.scrollTo({ top: 0, behavior: "smooth" });
									}
								}}
								className={tabClass(active)}
							>
								<span className="relative">
									<item.icon className={cn("size-6", active ? "stroke-[2.25]" : "stroke-[1.9]")} aria-hidden />
									{count > 0 && (
										<span className="absolute -top-1 -right-2.5 min-w-4 rounded-full bg-[#ff3b30] px-1 text-center text-[9px] leading-4 font-semibold text-white tabular-nums">
											{count > 99 ? "99+" : count}
										</span>
									)}
								</span>
								{item.label}
							</Link>
						</li>
					);
				})}
			</ul>
		</Glass>
	);
}

/**
 * Desktop and tablet: a thin bar over the page: the search on the left (⌘K), "Nou" and the account on the right
 * (owner, 15 Dec 2026). Where you are is the page's own breadcrumb, at the top of its header. It scrolls with the page.
 */
function Toolbar() {
	const openSearch = useOpenSearch();
	return (
		<div data-print="hide" className="hidden h-12 items-center gap-3 border-b bg-background px-4 md:flex md:px-6 lg:px-8">
			<button
				type="button"
				onClick={openSearch}
				className="flex h-8 w-full max-w-sm min-w-0 items-center gap-2 rounded-[8px] border bg-card px-2.5 text-[13px] text-muted-foreground transition-colors hover:border-foreground/20 hover:text-foreground"
			>
				<Search className="size-4 shrink-0" aria-hidden />
				<span className="flex-1 truncate text-left">Caută clienți, mașini, lucrări…</span>
				<KeyHint>⌘K</KeyHint>
			</button>
			<div className="ml-auto flex items-center gap-2">
				<QuickCreate>
					<Button size="sm" aria-label="Nou">
						<Plus /> Nou
					</Button>
				</QuickCreate>
				<AccountMenu className="size-8 border bg-card hover:bg-accent" />
			</div>
		</div>
	);
}

export function AppShell({ children }) {
	const pathname = usePathname() ?? "/";
	const badges = useBadges();
	const [, setProgramari] = useLocalPreference(PROGRAMARI_KEY, PROGRAMARI_PAGES[0], PROGRAMARI_PAGES);
	useEffect(() => {
		const page = PROGRAMARI_PAGES.find((href) => pathname.startsWith(href.replace(/\/$/, "")));
		if (page) setProgramari(page);
	}, [pathname, setProgramari]);
	// ⌘K (Ctrl+K elsewhere) opens the search from anywhere, as the top bar's field says.
	useEffect(() => {
		const onKey = (event) => {
			if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
				event.preventDefault();
				openCommandMenu();
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);
	return (
		<>
			<Sidebar pathname={pathname} badges={badges} />
			<main
				id="main"
				className="min-h-dvh pt-[var(--safe-top)] pb-[calc(var(--tabbar-h)+var(--safe-bottom))] md:pt-0 md:pb-0 md:pl-(--sidebar-w)"
			>
				<Toolbar />
				<PageTransition>{children}</PageTransition>
				<RunningJobBar />
			</main>
			<TabBar pathname={pathname} badges={badges} />
			<CommandMenu />
			<GlobalSheets />
			<AdminPinDialog />
		</>
	);
}
