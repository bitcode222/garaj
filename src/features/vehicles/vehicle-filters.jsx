"use client";

import { useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Plus, Search, X } from "lucide-react";
import { MakeLogo } from "@/components/ds/make-logo";
import { MultiPick, PickButton, PickList } from "@/components/ds/multi-pick";
import { Sheet } from "@/components/ds/sheet";
import { NumberInput } from "@/components/ds/inputs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { activeCount, clearFilter, emptyFilters, filterOptions, listHref, makeKey, NONE, onlyFilter, parseListFilters, suggestFilters, toggleFilter } from "@/domain/vehicle-filters";
import { BODY_TYPES, FUELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

// The Mașini list's filters (owner, 15 Dec 2026): Mașini › body types › makes › models, each step several values,
// then fuel, year and owner as pills after "+ Filtru", and a search that turns what you type into a filter.
// Everything is in the address (src/domain/vehicle-filters.js), so Back undoes the last change.

const STEP = {
	caroserie: { label: "Caroserie", all: "Toate caroseriile", many: "caroserii", none: "Fără caroserie" },
	marca: { label: "Marcă", all: "Toate mărcile", many: "mărci", none: "Fără marcă" },
	model: { label: "Model", all: "Toate modelele", many: "modele", none: "Fără model" },
	combustibil: { label: "Combustibil", all: "Orice combustibil", many: "combustibili", none: "Necompletat" },
	proprietar: { label: "Proprietar", all: "Orice proprietar", many: "proprietari", none: "Fără proprietar" },
	an: { label: "An fabricație" },
};
const SUGGEST_VERB = { marca: "marca", model: "modelul", caroserie: "caroseria", combustibil: "combustibilul", proprietar: "proprietarul" };

/** The list's filters, read from and written to the address. A change is a new history entry: Back undoes it. */
export function useVehicleFilters(keepScope = false) {
	const params = useSearchParams();
	const router = useRouter();
	const pathname = usePathname() ?? "/vehicles/";
	const filters = useMemo(() => parseListFilters(params), [params]);
	const setFilters = (next) => {
		const href = listHref(pathname, next);
		if (!keepScope) return router.push(href, { scroll: false });
		// One history entry per facet change. A suggestion can also clear the text in the same event.
		const url = new URL(href, window.location.origin);
		const current = new URLSearchParams(window.location.search);
		for (const key of ["status", "q"]) if (current.get(key)) url.searchParams.set(key, current.get(key));
		window.history.pushState(null, "", url.pathname + url.search);
	};
	return [filters, setFilters];
}

/** Every filter's options with their counts, given the others. */
export function useFilterOptions(vehicles, customers, filters) {
	return useMemo(() => {
		const list = Object.values(vehicles);
		// A model is listed under its make, as the cars spell it.
		const makeName = new Map();
		for (const v of list) if (v.make?.trim() && !makeName.has(makeKey(v))) makeName.set(makeKey(v), v.make.trim());
		return {
			caroserie: filterOptions(list, filters, "caroserie", (value) => (value === NONE ? STEP.caroserie.none : (BODY_TYPES[value] ?? value))),
			marca: filterOptions(list, filters, "marca", (value, v) => (value === NONE ? STEP.marca.none : v.make.trim())),
			model: filterOptions(list, filters, "model", (value, v) => (value.endsWith(`/${NONE}`) ? STEP.model.none : v.model.trim())).map((o) => ({
				...o,
				group: makeName.get(o.make) ?? STEP.marca.none,
			})),
			combustibil: filterOptions(list, filters, "combustibil", (value) => (value === NONE ? STEP.combustibil.none : (FUELS[value] ?? value))),
			proprietar: filterOptions(list, filters, "proprietar", (value) => customers[value]?.name ?? STEP.proprietar.none),
		};
	}, [vehicles, customers, filters]);
}
/** A step's or pill's text: nothing picked, one, two ("Skoda + VW"), or a count. */
function pickedLabel(key, options, picked) {
	if (key === "an") return null;
	if (!picked.length) return STEP[key].all;
	// A value no car has any more (an old link) shows as typed, without its make ("skoda/octavia" → "octavia").
	const names = picked.map((p) => options.find((o) => o.value === p)?.label ?? p.slice(p.indexOf("/") + 1));
	if (names.length === 1) return names[0];
	if (names.length === 2 && names.join(" + ").length <= 22) return names.join(" + ");
	return `${names.length} ${STEP[key].many}`;
}

const yearLabel = (an) => (!an ? "An" : an.from === an.to ? `An ${an.from}` : an.from && an.to ? `${an.from}–${an.to}` : an.from ? `Din ${an.from}` : `Până în ${an.to}`);

/** "Skoda Break", "2 mărci · SUV": what the list is narrowed to, for the subtitle and the search's hint. */
export function filtersSummary(filters, options) {
	const parts = [];
	for (const key of ["marca", "model", "caroserie", "combustibil"]) {
		if (filters[key].length) parts.push(pickedLabel(key, options[key], filters[key]));
	}
	if (filters.an) parts.push(yearLabel(filters.an).replace(/^An /, ""));
	if (filters.proprietar.length) parts.push(pickedLabel("proprietar", options.proprietar, filters.proprietar));
	return parts.join(" · ");
}

function MakeIcon({ option }) {
	return option.value === NONE || option.value.endsWith?.(`/${NONE}`) ? <span className="size-4 shrink-0" /> : <MakeLogo make={option.label} className="size-4 shrink-0 text-foreground/80" />;
}

function YearPicker({ an, onChange }) {
	const [from, setFrom] = useState(an?.from ?? null);
	const [to, setTo] = useState(an?.to ?? null);
	return (
		<div className="space-y-3 p-1">
			<div className="flex items-center gap-2">
				<NumberInput decimals={0} value={from} onValueChange={setFrom} placeholder="De la" aria-label="De la anul" />
				<span className="text-muted-foreground">–</span>
				<NumberInput decimals={0} value={to} onValueChange={setTo} placeholder="Până la" aria-label="Până la anul" />
			</div>
			<div className="flex justify-end gap-2">
				<Button size="sm" onClick={() => onChange(from || to ? { from: from || null, to: to || null } : null)}>
					Aplică
				</Button>
			</div>
		</div>
	);
}

/**
 * The bar over the Mașini list: the trail of steps, the extra filters as pills, "+ Filtru", "Șterge tot".
 * `options` from useFilterOptions; `onChange(next)` with the whole new set of filters.
 */
export function VehicleFilterBar({ filters, options, onChange, className }) {
	const [open, setOpen] = useState(null);
	// An extra filter just added from "+ Filtru" shows as an empty pill, open, until something is picked.
	const [adding, setAdding] = useState(null);
	const shownExtras = ["combustibil", "an", "proprietar"].filter((key) => (key === "an" ? filters.an : filters[key].length) || adding === key);
	const addable = ["combustibil", "an", "proprietar"].filter((key) => !shownExtras.includes(key));
	const showModel = filters.marca.length > 0 || filters.model.length > 0;
	const set = (next) => {
		setAdding(null);
		onChange(next);
	};
	const openChange = (key) => (isOpen) => {
		setOpen(isOpen ? key : null);
		if (!isOpen && adding === key) setAdding(null);
	};

	const step = (key) => (
		<MultiPick
			key={key}
			label={STEP[key].label}
			buttonLabel={pickedLabel(key, options[key], filters[key])}
			active={filters[key].length > 0}
			open={open === key}
			onOpenChange={openChange(key)}
			options={options[key]}
			selected={filters[key]}
			onToggle={(v) => set(toggleFilter(filters, key, v))}
			onOnly={(v) => set(onlyFilter(filters, key, v))}
			onClear={() => set(clearFilter(filters, key))}
			icon={key === "marca" ? MakeIcon : undefined}
		/>
	);

	const sep = <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" aria-hidden />;
	return (
		<div className={cn("flex min-w-0 flex-wrap items-center gap-x-1 gap-y-2", className)}>
			<nav aria-label="Filtre: caroserie, marcă, model" className="flex min-w-0 flex-wrap items-center gap-0.5">
				<button type="button" onClick={() => set(emptyFilters())} className="rounded-md px-1.5 py-1 text-[13px] font-medium text-foreground hover:bg-foreground/[0.05]">
					Mașini
				</button>
				{sep}
				{step("caroserie")}
				{sep}
				{step("marca")}
				{showModel && (
					<>
						{sep}
						{step("model")}
					</>
				)}
			</nav>
			{(shownExtras.length > 0 || addable.length > 0) && <span className="mx-1 h-5 w-px bg-border max-sm:hidden" aria-hidden />}
			{shownExtras.map((key) =>
				key === "an" ? (
					<Popover key="an" open={open === "an"} onOpenChange={openChange("an")}>
						<PopoverTrigger asChild>
							<PickButton active={Boolean(filters.an)} aria-label={`${STEP.an.label}: ${yearLabel(filters.an)}`}>
								{yearLabel(filters.an)}
							</PickButton>
						</PopoverTrigger>
						<PopoverContent align="start" className="w-72 p-2">
							<p className="px-1 pt-1 pb-2 text-xs font-semibold text-muted-foreground">{STEP.an.label}</p>
							<YearPicker
								an={filters.an}
								onChange={(an) => {
									setOpen(null);
									set({ ...filters, an });
								}}
							/>
						</PopoverContent>
					</Popover>
				) : (
					step(key)
				),
			)}
			{addable.length > 0 && (
				<Popover open={open === "add"} onOpenChange={openChange("add")}>
					<PopoverTrigger asChild>
						<button type="button" className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed px-2.5 text-[13px] text-muted-foreground hover:text-foreground pointer-coarse:h-11">
							<Plus className="size-3.5" aria-hidden /> Filtru
						</button>
					</PopoverTrigger>
					<PopoverContent align="start" className="w-52 p-1" onCloseAutoFocus={(e) => e.preventDefault()}>
						{addable.map((key) => (
							<button
								key={key}
								type="button"
								onClick={() => {
									setAdding(key);
									setOpen(null);
									// The new pill opens itself once it is on screen and this menu has gone.
									setTimeout(() => setOpen(key), 60);
								}}
								className="flex min-h-10 w-full items-center rounded-md px-2.5 text-left text-sm hover:bg-accent"
							>
								{STEP[key].label}
							</button>
						))}
					</PopoverContent>
				</Popover>
			)}
			{activeCount(filters) > 0 && (
				<button type="button" onClick={() => set(emptyFilters())} className="ml-1 inline-flex h-8 items-center gap-1 rounded-full px-2 text-[13px] font-medium text-muted-foreground hover:text-foreground pointer-coarse:h-11">
					<X className="size-3.5" aria-hidden /> Șterge tot
				</button>
			)}
		</div>
	);
}

/**
 * The list's search, which also offers what you type as a filter ("sko" → "Adaugă marca Skoda · 12"); arrows and
 * Enter pick one, Escape closes. The hint names what the list is narrowed to.
 */
export function SmartSearch({ query, onQuery, filters, options, onChange, summary, className }) {
	const [focus, setFocus] = useState(false);
	const [active, setActive] = useState(-1);
	const box = useRef(null);
	const suggestions = suggestFilters(query, options, filters);
	const show = focus && suggestions.length > 0;
	const apply = (s) => {
		onChange(toggleFilter(filters, s.key, s.value));
		onQuery("");
		setActive(-1);
	};
	return (
		<div ref={box} className={cn("relative", className)} onBlur={(e) => !box.current?.contains(e.relatedTarget) && setFocus(false)}>
			<Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
			<input
				type="search"
				role="combobox"
				aria-label="Caută în mașini"
				aria-expanded={show}
				aria-controls={show ? "vehicle-suggestions" : undefined}
				aria-activedescendant={show && suggestions[active] ? `vehicle-suggestion-${active}` : undefined}
				aria-autocomplete="list"
				value={query}
				onChange={(e) => {
					onQuery(e.target.value);
					setActive(-1);
				}}
				onFocus={() => setFocus(true)}
				onKeyDown={(e) => {
					if (!show) return;
					if (e.key === "ArrowDown") {
						e.preventDefault();
						setActive((i) => (i + 1) % suggestions.length);
					} else if (e.key === "ArrowUp") {
						e.preventDefault();
						setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
					} else if (e.key === "Enter" && suggestions[active]) {
						e.preventDefault();
						apply(suggestions[active]);
					} else if (e.key === "Escape") {
						setFocus(false);
					}
				}}
				placeholder={summary ? `Caută în ${summary}…` : "Nr. auto, VIN, marcă, proprietar…"}
				autoComplete="off"
				autoCapitalize="characters"
				spellCheck={false}
				className="h-10 w-full rounded-md border bg-background pr-9 pl-9 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring md:h-9 md:text-sm [&::-webkit-search-cancel-button]:hidden"
			/>
			{query && (
				<button type="button" aria-label="Șterge căutarea" className="absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:text-foreground" onClick={() => { onQuery(""); setActive(-1); }}>
					<X className="size-4" />
				</button>
			)}
			{show && (
				<ul id="vehicle-suggestions" role="listbox" aria-label="Filtre sugerate" className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-md border bg-popover p-1 shadow-md">
					{suggestions.map((s, i) => (
						<li key={`${s.key}-${s.value}`} id={`vehicle-suggestion-${i}`} role="option" aria-selected={i === active}>
							<button
								type="button"
								tabIndex={-1}
								onMouseDown={(e) => e.preventDefault()}
								onClick={() => apply(s)}
								className={cn("flex min-h-10 w-full items-center gap-2 rounded px-2 text-left text-sm", i === active ? "bg-accent" : "hover:bg-accent")}
							>
								<Plus className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
								<span className="min-w-0 flex-1 truncate">
									Adaugă {SUGGEST_VERB[s.key]} <span className="font-medium">{s.label}</span>
								</span>
								<span className="text-xs tabular-nums text-muted-foreground">{s.count}</span>
							</button>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

/**
 * The phone's filters (owner, 15 Dec 2026): a "Filtre" button with how many are on, a sheet with the same steps in
 * the same order (ticks, no "Doar"), the picked ones as chips to remove, and what you type offered as a filter.
 */
export function PhoneVehicleFilters({ filters, options, onChange, query, onQuery }) {
	const [open, setOpen] = useState(false);
	const n = activeCount(filters);
	const suggestions = suggestFilters(query, options, filters, 4);
	const chips = [];
	for (const key of ["caroserie", "marca", "model", "combustibil", "proprietar"]) {
		for (const v of filters[key]) chips.push({ key, value: v, label: options[key].find((o) => o.value === v)?.label ?? v });
	}
	if (filters.an) chips.push({ key: "an", label: yearLabel(filters.an) });
	return (
		<>
			<div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
				<button type="button" onClick={() => setOpen(true)} className={cn("inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[15px] font-medium", n ? "border-primary bg-primary text-primary-foreground" : "bg-card")}>
					Filtre{n ? ` (${n})` : ""}
				</button>
				{suggestions.map((s) => (
					<button
						key={`s-${s.key}-${s.value}`}
						type="button"
						onClick={() => {
							onChange(toggleFilter(filters, s.key, s.value));
							onQuery("");
						}}
						className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border border-dashed px-3 text-[15px]"
					>
						<Plus className="size-4" aria-hidden /> {s.label} <span className="text-muted-foreground tabular-nums">{s.count}</span>
					</button>
				))}
				{!suggestions.length &&
					chips.map((c) => (
						<button
							key={`${c.key}-${c.value ?? "an"}`}
							type="button"
							onClick={() => onChange(c.key === "an" ? clearFilter(filters, "an") : toggleFilter(filters, c.key, c.value))}
							aria-label={`Scoate ${c.label}`}
							className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-foreground/[0.07] px-3 text-[15px]"
						>
							{c.label} <X className="size-4 opacity-60" aria-hidden />
						</button>
					))}
			</div>
			<FilterSheet open={open} onOpenChange={setOpen} filters={filters} options={options} onChange={onChange} />
		</>
	);
}

function FilterSheet({ open, onOpenChange, filters, options, onChange }) {
	const keys = ["caroserie", "marca", ...(filters.marca.length || filters.model.length ? ["model"] : []), "combustibil", "proprietar"];
	return (
		<Sheet
			open={open}
			onOpenChange={onOpenChange}
			title="Filtre"
			footer={
				<>
					<Button variant="outline" onClick={() => onChange(emptyFilters())} disabled={!activeCount(filters)}>
						Șterge tot
					</Button>
					<Button onClick={() => onOpenChange(false)}>Gata</Button>
				</>
			}
		>
			<div className="space-y-6">
				{keys.map((key) => (
					<section key={key} className="space-y-1">
						<h3 className="text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">{STEP[key].label}</h3>
						<PickList label={STEP[key].label} options={options[key]} selected={filters[key]} onToggle={(v) => onChange(toggleFilter(filters, key, v))} icon={key === "marca" ? MakeIcon : undefined} searchAt={9} />
					</section>
				))}
				<section className="space-y-1">
					<h3 className="text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">{STEP.an.label}</h3>
					<YearPicker key={`${filters.an?.from}-${filters.an?.to}`} an={filters.an} onChange={(an) => onChange({ ...filters, an })} />
				</section>
			</div>
		</Sheet>
	);
}
