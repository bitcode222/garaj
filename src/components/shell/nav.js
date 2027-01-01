import {
	BellRing,
	Boxes,
	CalendarDays,
	CarFront,
	ChartColumn,
	Globe,
	House,
	LayoutGrid,
	ReceiptText,
	Search,
	Settings,
	Sun,
	SwatchBook,
	Users,
	Wrench,
} from "lucide-react";

import { BellRinging, CalendarDots, CarProfile, ChartBar, GearSix, Globe as GlobeGlyph, Package, Receipt, Sun as SunGlyph, Swatches, UsersThree, Wrench as WrenchGlyph } from "@phosphor-icons/react";
import { JOBS_LABEL } from "@/lib/labels";

// The sidebar (docs/DESIGN.md §2) in its order: what is opened all day, then the rest. `glyph` is the icon the folded
// sidebar shows (filled for the open page); `icon` is what the phone and the search show.
// `admin`: an admin area (domain/access.js); the sidebar marks it with a lock until the PIN is typed.
export const NAV = [
	{ href: "/", label: "Azi", icon: Sun, glyph: SunGlyph, group: "daily" },
	{ href: "/work-orders/", label: JOBS_LABEL, icon: Wrench, glyph: WrenchGlyph, group: "daily", badge: "openOrders" },
	{ href: "/calendar/", label: "Agendă", icon: CalendarDays, glyph: CalendarDots, group: "daily", badge: "toConfirm", matches: ["/calendar", "/appointments"] },
	{ href: "/customers/", label: "Clienți", icon: Users, glyph: UsersThree, group: "daily" },
	{ href: "/vehicles/", label: "Mașini", icon: CarFront, glyph: CarProfile, group: "daily" },
	{ href: "/reminders/", label: "De contactat", icon: BellRing, glyph: BellRinging, group: "daily", badge: "reminders", urgent: true },
	{ href: "/invoices/", label: "Facturi", icon: ReceiptText, glyph: Receipt, group: "rest", admin: "money" },
	{ href: "/reports/", label: "Rapoarte", icon: ChartColumn, glyph: ChartBar, group: "rest", admin: "money" },
	{ href: "/catalog/", label: "Catalog", icon: Boxes, glyph: Package, group: "rest" },
	{ href: "/storefront/", label: "Pagina publică", icon: Globe, glyph: GlobeGlyph, group: "rest", admin: "storefront" },
	{ href: "/branding/", label: "Branding", icon: SwatchBook, glyph: Swatches, group: "rest" },
	{ href: "/settings/", label: "Setări", icon: Settings, glyph: GearSix, group: "rest", admin: "settings" },
];

/** The phone's tab bar, as the iPhone app's: Azi · Lucrări · Agendă · Registru, and Caută (opens the search). */
// The phone's tabs, with the iPhone app's symbols (house, wrench, calendar, grid, magnifier).
export const TABS = [
	{ ...NAV[0], icon: House },
	{ ...NAV[1], icon: Wrench },
	{ ...NAV[2], icon: CalendarDays, badge: undefined },
	{ href: "/more/", label: "Registru", icon: LayoutGrid, badge: "reminders", matches: ["/customers", "/vehicles", "/reminders", "/catalog", "/reports", "/settings", "/design", "/more", "/invoices", "/storefront", "/branding"] },
	{ search: true, label: "Căutare", icon: Search },
];

/** The two Programări pages, as the phone's tab and the switch at the top of both name them. */
export const PROGRAMARI_PAGES = ["/calendar/", "/appointments/"];

export function isActive(item, pathname) {
	if (item.matches) return item.matches.some((m) => pathname.startsWith(m));
	if (item.href === "/") return pathname === "/";
	return pathname.startsWith(item.href.replace(/\/$/, ""));
}
