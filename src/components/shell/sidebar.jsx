"use client";

import Link from "next/link";
import { useServerInsertedHTML } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { ArrowUpRight, CaretUpDown, SidebarSimple, Swatches } from "@phosphor-icons/react";
import { Database, LockKeyhole, Palette, Store } from "lucide-react";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StatusDot } from "@/components/ds/blocks";
import { diffDaysISO } from "@/domain/dates";
import { shopStatus } from "@/domain/shop-hours";
import { atMinute } from "@/features/calendar/utils";
import { useTabMarker } from "@/features/dashboard/today-motion";
import { useAccess } from "@/lib/access";
import { STATE } from "@/lib/colors";
import { fmtDate } from "@/lib/format";
import { useHydrated, useNowMinute } from "@/lib/hooks";
import { useIsReady, useSettings, useStoreValue, useToday } from "@/lib/store/hooks";
import { cn } from "@/lib/utils";
import { LogoMark } from "./logo";
import { NAV, isActive } from "./nav";
import styles from "./sidebar.module.css";

// The sidebar of tablets and desktops (docs/DESIGN.md §2; "Cuvinte", the owner's pick of 23 Dec 2026): words, and icons
// where there is no room for them. Its two looks are CSS, by its own width (sidebar.module.css).

// Folded or not is one choice for every page, kept on the device. It is an attribute on <html>, from which globals.css
// takes the width.
const FOLD_KEY = "garaj.sidebar";
// Written into the page's <head> at build time: it runs before the first paint, so a folded sidebar never flashes open.
const FOLD_SCRIPT = `try{if(localStorage.getItem("${FOLD_KEY}")==="rail")document.documentElement.dataset.sidebar="rail"}catch(e){}`;
const watchers = new Set();
const isFolded = () => document.documentElement.dataset.sidebar === "rail";

function savedFold() {
	try {
		return localStorage.getItem(FOLD_KEY) === "rail";
	} catch {
		return false;
	}
}

function showFold(folded) {
	if (folded) document.documentElement.dataset.sidebar = "rail";
	else delete document.documentElement.dataset.sidebar;
	watchers.forEach((watcher) => watcher());
}

function toggleFold() {
	const folded = !isFolded();
	try {
		localStorage.setItem(FOLD_KEY, folded ? "rail" : "full");
	} catch {
		// private mode: for this page only
	}
	showFold(folded);
}

function watchFold(watcher) {
	watchers.add(watcher);
	return () => watchers.delete(watcher);
}

/** Whether the sidebar is folded, as kept on the device: read again with every navigation (another tab may have changed it). */
function useFold(pathname) {
	const written = useRef(false);
	useServerInsertedHTML(() => {
		// Asked once for every piece of the page that is written.
		if (written.current) return null;
		written.current = true;
		return <script dangerouslySetInnerHTML={{ __html: FOLD_SCRIPT }} />;
	});
	useLayoutEffect(() => showFold(savedFold()), [pathname]);
	return useSyncExternalStore(watchFold, isFolded, () => false);
}

/** The page the mark stands by: the one just picked (it moves at once, before the page arrives), else the open one. */
function useTarget(pathname) {
	const [picked, setPicked] = useState(null);
	const waiting = picked?.from === pathname ? picked.href : null;
	useEffect(() => {
		if (!waiting) return;
		// A navigation that never lands doesn't leave the mark by the wrong word.
		const timer = setTimeout(() => setPicked(null), 2500);
		return () => clearTimeout(timer);
	}, [waiting]);
	const pick = (event, href) => {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return;
		setPicked({ href, from: pathname });
	};
	return [waiting ?? NAV.find((item) => isActive(item, pathname))?.href ?? null, pick];
}

/** "Deschis până la 18:00", "Închis până mâine, 08:00", "Închis până luni, 08:00". */
function statusText(status, today) {
	if (status.open) return `Deschis până la ${status.until}`;
	const days = diffDaysISO(today, status.day);
	if (!days) return `Închis până la ${status.from}`;
	return `Închis până ${days === 1 ? "mâine" : fmtDate(status.day, "EEEE")}, ${status.from}`;
}

/** The shop: its logo and its name, open or closed by its hours (Setări → Program), and a menu for what belongs to it. */
function Shop({ demo, folded }) {
	const { shop, hours } = useSettings();
	const ready = useIsReady();
	const today = useToday();
	const minute = useNowMinute();
	const { theme, setTheme } = useTheme();
	const mounted = useHydrated();
	const known = ready && today && minute != null;
	const status = known ? shopStatus(atMinute(today, minute), hours) : null;
	const text = status && statusText(status, today);
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<button
					type="button"
					className={styles.shop}
					aria-label={known ? [shop.name, text, "meniul service-ului"].filter(Boolean).join(", ") : "Meniul service-ului"}
					title={known && folded ? [shop.name, text].filter(Boolean).join(" · ") : undefined}
				>
					<LogoMark className={styles.logo} />
					{/* The name is the shop's own, so nothing is written until its data is here. */}
					{known && (
						<span className={styles.who}>
							<b title={shop.name}>{shop.name}</b>
							{status && (
								<StatusDot color={status.open ? STATE.ok : STATE.off} className={styles.status}>
									{text}
								</StatusDot>
							)}
						</span>
					)}
					<CaretUpDown className={styles.caret} aria-hidden />
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="w-60">
				<DropdownMenuItem asChild>
					<Link href="/settings/#service">
						<Store /> Setările service-ului
					</Link>
				</DropdownMenuItem>
				{demo && (
					<DropdownMenuItem asChild>
						<Link href="/settings/#date">
							<Database /> Date demo
						</Link>
					</DropdownMenuItem>
				)}
				<DropdownMenuSeparator />
				<DropdownMenuLabel className="text-xs text-muted-foreground">Temă</DropdownMenuLabel>
				<DropdownMenuRadioGroup value={mounted ? (theme ?? "system") : "system"} onValueChange={setTheme}>
					<DropdownMenuRadioItem value="system">Automată</DropdownMenuRadioItem>
					<DropdownMenuRadioItem value="light">Luminoasă</DropdownMenuRadioItem>
					<DropdownMenuRadioItem value="dark">Întunecată</DropdownMenuRadioItem>
				</DropdownMenuRadioGroup>
				<DropdownMenuSeparator />
				<DropdownMenuItem asChild>
					<Link href="/design/">
						<Palette /> Limbajul de design
					</Link>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/** One page: its word and, when something waits there, how much; folded, its icon with a dot. */
function Row({ item, count, locked, picked, open, onPick }) {
	return (
		<Link
			href={item.href}
			data-picked={picked || undefined}
			data-waits={count > 0 ? (item.urgent ? "urgent" : "some") : undefined}
			aria-current={open ? "page" : undefined}
			onClick={onPick}
			className={styles.row}
		>
			<item.glyph weight={picked ? "fill" : "regular"} className={styles.glyph} aria-hidden />
			<span className={styles.label}>
				<span className={styles.word}>{item.label}</span>
				{locked && <LockKeyhole className={styles.lock} role="img" aria-label="doar pentru administrator" />}
				{count > 0 && <span className={styles.count}> {count > 99 ? "99+" : count}</span>}
			</span>
		</Link>
	);
}

/** The brand guide (docs/BRANDING.md): not a page of the app, so it stands apart from them and opens in its own tab. */
function Branding() {
	return (
		<div className={cn(styles.rest, styles.apart)}>
			<a href="/branding/" target="_blank" rel="noreferrer" aria-label="Branding, în filă nouă" className={styles.row}>
				<Swatches className={styles.glyph} aria-hidden />
				<span className={styles.label}>
					<span className={styles.word}>Branding</span>
					<ArrowUpRight weight="bold" className={styles.out} aria-hidden />
				</span>
			</a>
		</div>
	);
}

const GROUPS = [
	["daily", "Zi de zi"],
	["rest", "Administrare"],
];

export function Sidebar({ pathname, badges }) {
	const folded = useFold(pathname);
	const [target, pick] = useTarget(pathname);
	const mark = useTabMarker(target, "[data-picked]");
	const demo = useStoreValue("demo");
	const { can } = useAccess();
	const foldText = folded ? "Extinde bara laterală" : "Restrânge bara laterală";
	return (
		// Azi begins with its sky, so there the top bar's line stops at the page.
		<aside data-shell="sidebar" className={cn(styles.side, pathname !== "/" && styles.lined)}>
			<Shop demo={demo} folded={folded} />
			<nav className={styles.nav} aria-label="Navigare principală">
				<div className={styles.list}>
					{GROUPS.map(([group, name]) => (
						<ul key={group} aria-label={name} className={styles[group]}>
							{NAV.filter((item) => item.group === group).map((item) => (
								<li key={item.href}>
									<Row
										item={item}
										count={item.badge ? badges[item.badge] : 0}
										locked={Boolean(item.admin) && !can(item.admin)}
										picked={target === item.href}
										open={isActive(item, pathname)}
										onPick={(event) => pick(event, item.href)}
									/>
								</li>
							))}
						</ul>
					))}
					<span ref={mark} aria-hidden className={styles.mark} />
				</div>
			</nav>
			<Branding />
			<div className={styles.foot}>
				<button type="button" className={styles.fold} onClick={toggleFold} aria-label={foldText} title={foldText}>
					<SidebarSimple aria-hidden />
				</button>
				{demo && (
					<Link href="/settings/#date" className={styles.demo}>
						Date demo
					</Link>
				)}
			</div>
		</aside>
	);
}
