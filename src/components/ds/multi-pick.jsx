"use client";

import { useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fold } from "@/domain/search";
import { cn } from "@/lib/utils";

/**
 * A list of options to tick, several at once (owner, 15 Dec 2026): a box, an optional icon (a make's logo), the
 * label and how many records it would show. Options that would show none sit greyed at the end, never hidden.
 * `onOnly` adds "Doar" on a row (keep only this one); a search field appears once there are many options.
 * Options with `group` are listed under that heading (a model under its make).
 */
export function PickList({ label, options, selected, onToggle, onOnly, icon: Icon, searchAt = 9, className }) {
	const [query, setQuery] = useState("");
	const q = fold(query).trim();
	const shown = q ? options.filter((o) => fold(o.label).includes(q)) : options;
	const groups = [];
	for (const o of shown) {
		const g = o.group ?? "";
		if (!groups.length || groups.at(-1)[0] !== g) groups.push([g, []]);
		groups.at(-1)[1].push(o);
	}
	return (
		<div className={cn("flex min-h-0 flex-col", className)}>
			{options.length >= searchAt && (
				<label className="relative mb-1.5 block">
					<span className="sr-only">Caută în {label}</span>
					<Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
					<input
						type="search"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder={`Caută ${label.toLowerCase()}…`}
						autoComplete="off"
						className="h-9 w-full rounded-md border bg-background pr-2 pl-8 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm"
					/>
				</label>
			)}
			<div role="group" aria-label={label} className="-mx-1 min-h-0 overflow-y-auto overscroll-contain px-1">
				{!shown.length && <p className="px-2 py-3 text-sm text-muted-foreground">Nimic pentru „{query}”.</p>}
				{groups.map(([group, rows]) => (
					<div key={group || "all"}>
						{group && <p className="px-2 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{group}</p>}
						{rows.map((o) => {
							const on = selected.includes(o.value);
							return (
								<div key={o.value} className="group/row relative flex items-center">
									<button
										type="button"
										role="checkbox"
										aria-checked={on}
										onClick={() => onToggle(o.value)}
										className={cn("flex min-h-11 w-full items-center gap-2.5 rounded-md px-2 text-left text-sm transition-colors hover:bg-accent md:min-h-9", !o.count && !on && "text-muted-foreground")}
									>
										<span className={cn("flex size-4 shrink-0 items-center justify-center rounded-[4px] border", on ? "border-primary bg-primary text-primary-foreground" : "border-foreground/30")} aria-hidden>
											{on && <Check className="size-3" strokeWidth={3} />}
										</span>
										{Icon && <Icon option={o} />}
										<span className="min-w-0 flex-1 truncate">{o.label}</span>
										<span className={cn("shrink-0 text-xs tabular-nums text-muted-foreground", onOnly && "md:group-hover/row:invisible md:group-focus-within/row:invisible")}>{o.count}</span>
									</button>
									{onOnly && (
										<button
											type="button"
											onClick={() => onOnly(o.value)}
											className="absolute right-1 hidden rounded px-1.5 py-0.5 text-xs font-medium text-muted-foreground hover:bg-background hover:text-foreground focus-visible:block md:group-hover/row:block md:group-focus-within/row:block"
										>
											Doar
										</button>
									)}
								</div>
							);
						})}
					</div>
				))}
			</div>
		</div>
	);
}

/** A step or filter as a button that opens its PickList. `active`: something is picked (the button stands out). */
export function PickButton({ active, children, className, ...props }) {
	return (
		<button
			type="button"
			className={cn(
				"inline-flex h-8 max-w-[16rem] min-w-0 items-center gap-1 rounded-full px-2.5 text-[13px] transition-colors pointer-coarse:h-11",
				active ? "bg-foreground/[0.08] font-medium text-foreground hover:bg-foreground/[0.12]" : "text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground",
				className,
			)}
			{...props}
		>
			<span className="truncate">{children}</span>
			<ChevronDown className="size-3.5 shrink-0 opacity-60" aria-hidden />
		</button>
	);
}

/** A PickList in a popover under its button, with "Toate" to clear the step. */
export function MultiPick({ label, buttonLabel, active, open, onOpenChange, onClear, footer, children, ...list }) {
	return (
		<Popover open={open} onOpenChange={onOpenChange}>
			<PopoverTrigger asChild>
				<PickButton active={active} aria-label={`${label}: ${buttonLabel}`}>
					{buttonLabel}
				</PickButton>
			</PopoverTrigger>
			<PopoverContent align="start" className="flex max-h-[min(28rem,var(--radix-popover-content-available-height))] w-72 flex-col p-2">
				<p className="px-2 pt-1 pb-2 text-xs font-semibold text-muted-foreground">{label}</p>
				{children ?? <PickList label={label} {...list} className="min-h-0 flex-1" />}
				{(onClear || footer) && (
					<div className="mt-1.5 flex items-center justify-between gap-2 border-t px-1 pt-1.5">
						{onClear && (
							<button type="button" onClick={onClear} disabled={!active} className="rounded px-1.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-40">
								Toate
							</button>
						)}
						{footer}
					</div>
				)}
			</PopoverContent>
		</Popover>
	);
}
