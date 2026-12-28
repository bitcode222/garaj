"use client";

import Link from "next/link";
import { periodRange } from "@/domain/appointment-list";
import { useLocalPreference } from "@/lib/hooks";
import { cn } from "@/lib/utils";

const VIEWS = [
	{ value: "day", label: "Zi", href: "/calendar/?view=day", key: "D" },
	{ value: "week", label: "Săptămână", href: "/calendar/?view=week", key: "W" },
	{ value: "month", label: "Lună", href: "/calendar/?view=month", key: "M" },
	{ value: "list", label: "Listă", href: "/appointments/", key: null },
];

/**
 * How the agenda is seen: a day, a week, a month, or every booking as a list. One switch at the top of both pages (the
 * calendar and the list), looking like Segmented; it is links, and the calendar changes its own views in place
 * (`onView`), keeping the day. The view picked is the one Agendă opens on next time.
 */
export function AgendaSwitch({ value, day, staff, onView, className }) {
	// The list already understands arbitrary date ranges. Keep the calendar anchor too, even mid-week.
	const hrefFor = (view) => {
		if (!day || (value === "list" && view.value === "list")) return view.href;
		const scope = staff && (staff !== "all" || value === "list") ? `&staff=${encodeURIComponent(staff)}` : "";
		if (view.value !== "list") return `${view.href}&day=${day}${scope}`;
		const { from, to } = periodRange(value === "day" ? "today" : value, day);
		return `/appointments/?period=custom&from=${from}&to=${to}&day=${day}${scope}`;
	};
	const [, remember] = useLocalPreference("garaj.calendar.view", "week");
	return (
		<nav aria-label="Vedere" className={cn("inline-flex h-11 items-center gap-0.5 rounded-[8px] bg-muted p-0.5 md:h-[30px] md:pointer-coarse:h-10", className)}>
			{VIEWS.map((view) => {
				const here = view.value === value;
				return (
					<Link
						key={view.value}
						href={hrefFor(view)}
						aria-current={here ? "page" : undefined}
						title={view.key && onView ? `${view.label} (${view.key})` : undefined}
						onClick={(event) => {
							if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
							if (here) event.preventDefault();
							if (here || view.value === "list") return;
							remember(view.value);
							if (!onView) return;
							event.preventDefault();
							onView(view.value);
						}}
						className={cn(
							"inline-flex h-full flex-1 items-center justify-center rounded-[6px] px-2.5 text-[12.5px] font-medium transition-[background-color,color,box-shadow] duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring",
							here ? "bg-card text-foreground shadow-[0_1px_3px_rgb(0_0_0/0.1)]" : "text-muted-foreground hover:text-foreground",
						)}
					>
						{view.label}
					</Link>
				);
			})}
		</nav>
	);
}
