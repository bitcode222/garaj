"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { matchesWords, searchText, searchWords } from "@/domain/booking-search";
import { SearchInput } from "@/components/ds/inputs";
import { MakeTile } from "@/components/ds/car";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fmtDate, fmtTime, plural } from "@/lib/format";
import { CALENDAR_STATE } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { cardFacts } from "./card-facts";

const LIST = 8;

/** The bookings a query finds: the ones to come (soonest first), then the ones that passed (latest first). */
function useFound(query, { appointments, orders, lookups }) {
	const { customers, vehicles, services, staff } = lookups;
	// The text each booking is found by, built once for as long as the data stays the same.
	const index = useMemo(
		() =>
			Object.values(appointments).map((a) => ({
				appointment: a,
				text: searchText({
					appointment: a,
					order: orders.get(a.id) ?? null,
					customer: customers[a.customerId],
					vehicle: vehicles[a.vehicleId],
					mechanic: staff[a.staffId],
					serviceNames: (a.serviceIds ?? []).map((id) => services[id]?.name).filter(Boolean),
				}),
			})),
		[appointments, orders, customers, vehicles, services, staff],
	);
	return useMemo(() => {
		const words = searchWords(query);
		if (!words) return null;
		const now = new Date().toISOString();
		const found = index.filter((entry) => matchesWords(entry.text, words)).map((entry) => entry.appointment);
		found.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
		return [...found.filter((a) => a.end >= now), ...found.filter((a) => a.end < now).reverse()];
	}, [index, query]);
}

function SearchPanel({ appointments, orders, looks, lookups, onPick }) {
	const [query, setQuery] = useState("");
	const [active, setActive] = useState(0);
	const found = useFound(useDeferredValue(query), { appointments, orders, lookups });
	const list = found?.slice(0, LIST) ?? [];
	const onKeyDown = (event) => {
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			if (list.length) setActive((active + (event.key === "ArrowDown" ? 1 : -1) + list.length) % list.length);
		} else if (event.key === "Enter" && list[active]) {
			event.preventDefault();
			onPick(list[active]);
		}
	};
	return (
		<>
			<SearchInput
				value={query}
				onChange={(value) => {
					setQuery(value);
					setActive(0);
				}}
				onKeyDown={onKeyDown}
				placeholder="Mașină, număr, client, telefon, #nr"
				aria-label="Caută o programare"
				role="combobox"
				aria-expanded={list.length > 0}
				aria-controls="calendar-search-results"
				aria-activedescendant={list[active] ? `calendar-search-${list[active].id}` : undefined}
				autoFocus
			/>
			{!found ? (
				<p className="px-1 pt-3 pb-1 text-xs text-muted-foreground">Scrie cel puțin două litere sau cifre.</p>
			) : !list.length ? (
				<p className="px-1 pt-3 pb-1 text-sm text-muted-foreground">Nicio programare pentru „{query.trim()}”.</p>
			) : (
				<ul id="calendar-search-results" role="listbox" aria-label="Programări găsite" className="-mx-1.5 mt-2 max-h-[22rem] overflow-y-auto">
					{list.map((a, i) => {
						const { make, name, plate, owner } = cardFacts(a, lookups);
						return (
							<li key={a.id} id={`calendar-search-${a.id}`} role="option" aria-selected={i === active}>
								<button type="button" tabIndex={-1} onPointerMove={() => setActive(i)} onClick={() => onPick(a)} className={cn("flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left", i === active && "bg-accent")}>
									<MakeTile make={make} size={30} />
									<span className="min-w-0 flex-1">
										<span className="block truncate text-[13px] font-medium">{[name, plate].filter(Boolean).join(" · ")}</span>
										<span className="block truncate text-xs text-muted-foreground">{owner ?? CALENDAR_STATE[looks.get(a.id)?.state ?? "pending"].label}</span>
									</span>
									<span className="shrink-0 text-right text-xs tabular-nums">
										<span className="block font-medium">{fmtDate(a.start, "EEE d MMM")}</span>
										<span className="block text-muted-foreground">{fmtTime(a.start)}</span>
									</span>
								</button>
							</li>
						);
					})}
					{found.length > LIST && <li className="px-1.5 pt-1.5 text-xs text-muted-foreground">încă {plural(found.length - LIST, "programare", "programări")}: scrie mai mult</li>}
				</ul>
			)}
		</>
	);
}

/**
 * The calendar's search: a button (key /) that opens the field and what it finds. Picking a booking (`onPick`) shows it
 * in the calendar. `children` replaces the button (the phone's).
 */
export function CalendarSearch({ open, onOpenChange, onPick, children, ...data }) {
	return (
		<Popover open={open} onOpenChange={onOpenChange}>
			<PopoverTrigger asChild>
				{children ?? (
					<Button variant="outline" size="icon" aria-label="Caută o programare" title="Caută o programare (/)">
						<Search />
					</Button>
				)}
			</PopoverTrigger>
			<PopoverContent align="end" aria-label="Caută o programare" className="w-[23rem] rounded-xl p-3 max-md:p-3!">
				<SearchPanel
					{...data}
					onPick={(appointment) => {
						onOpenChange(false);
						onPick(appointment);
					}}
				/>
			</PopoverContent>
		</Popover>
	);
}
