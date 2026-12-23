"use client";

import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CALENDAR_STATES } from "@/domain/calendar";
import { CALENDAR_STATE } from "@/lib/labels";
import { updateSettings } from "@/lib/store/actions";
import { useSettings } from "@/lib/store/hooks";
import { StateSwatch } from "./event-card";
import { COLOR_BY, PhoneSwatch } from "./phone-event";

const LABEL = "text-xs text-muted-foreground";
const stay = (event) => event.preventDefault(); // a check does not close the menu

/**
 * "Afișare": which states are shown (each with the look its cards have, so the menu is the legend too), the
 * closed days, and asking before a booking is moved. A dot on the button says something other
 * than the cancelled ones is hidden. A phone also chooses what its colours stand for (`colorBy`).
 */
export function DisplayMenu({ hidden, onHidden, colorBy, onColorBy, closed, onClosed, children }) {
	const { calendar } = useSettings();
	const filtered = hidden.some((state) => state !== "cancelled");
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				{children ?? (
					<Button variant="outline" className="relative" title="Stări, zile închise">
						<SlidersHorizontal /> Afișare
						{filtered && <span aria-hidden className="size-1.5 rounded-full bg-brand" />}
						{filtered && <span className="sr-only">, unele stări sunt ascunse</span>}
					</Button>
				)}
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-60">
				<DropdownMenuLabel className={LABEL}>Arată programările</DropdownMenuLabel>
				{CALENDAR_STATES.map((state) => (
					<DropdownMenuCheckboxItem key={state} checked={!hidden.includes(state)} onSelect={stay} onCheckedChange={(on) => onHidden(on ? hidden.filter((s) => s !== state) : [...hidden, state])}>
						{colorBy ? <PhoneSwatch state={state} /> : <StateSwatch state={state} />} {CALENDAR_STATE[state].label}
					</DropdownMenuCheckboxItem>
				))}
				{filtered && (
					<DropdownMenuItem onSelect={() => onHidden(["cancelled"])} className="pl-8 text-muted-foreground">
						Arată-le pe toate
					</DropdownMenuItem>
				)}
				<DropdownMenuSeparator />
				{colorBy && (
					<>
						<DropdownMenuLabel className={LABEL}>Culoare după</DropdownMenuLabel>
						<DropdownMenuRadioGroup value={colorBy} onValueChange={onColorBy}>
							{COLOR_BY.map((option) => (
								<DropdownMenuRadioItem key={option.value} value={option.value} onSelect={stay} className="max-md:min-h-12 max-md:text-base">
									{option.label}
								</DropdownMenuRadioItem>
							))}
						</DropdownMenuRadioGroup>
						<DropdownMenuSeparator />
					</>
				)}
				<DropdownMenuCheckboxItem checked={closed} onSelect={stay} onCheckedChange={onClosed}>
					Zilele închise
				</DropdownMenuCheckboxItem>
				<DropdownMenuCheckboxItem checked={Boolean(calendar.confirmDrop)} onSelect={stay} onCheckedChange={(on) => updateSettings({ calendar: { ...calendar, confirmDrop: on } })}>
					Întreabă înainte de mutare
				</DropdownMenuCheckboxItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
