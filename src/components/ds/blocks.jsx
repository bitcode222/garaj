"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Glass } from "@/components/ds/glass";
import { PHONE, PhoneNavBar } from "@/components/ds/nav-bar";
import { useLocalPreference, useMediaQuery } from "@/lib/hooks";
import { useChoiceKeys } from "./choice-keys";
import { cn } from "@/lib/utils";

// Shared building blocks. WorkspaceHeader sets the desktop page title at 25 px, then a 15.5 px section heading with
// "›" and a grey line → card → row. A state is a dot with words; an area's kind is its colour in small capitals.

/**
 * The page's title, its grey line, and what sits at its right (a switch, chips, a search). On a phone it is the
 * iPhone's: the nav row above (round glass buttons, `actions`, default "+"), the title large (34 bold) until it scrolls
 * under the row, which then shows it small; `inline` keeps it small in the row from the start (as Lucrări).
 * `phoneTitle` replaces the large title on a phone (Azi's greeting).
 */
export function PageTitle({ title, subtitle, children, className, actions, inline = false, phoneTitle }) {
	const phone = useMediaQuery(PHONE);
	const heading = useRef(null);
	const [gone, setGone] = useState(false);
	useEffect(() => {
		const el = heading.current;
		if (!phone || inline || !el) return;
		// The title is "gone" once its last line has passed under the 44 px row.
		const observer = new IntersectionObserver(([entry]) => setGone(!entry.isIntersecting && entry.boundingClientRect.top < 120), { rootMargin: "-56px 0px 0px 0px" });
		observer.observe(el);
		return () => observer.disconnect();
	}, [phone, inline]);
	return (
		<div className={cn("flex flex-wrap items-end justify-between gap-x-4 gap-y-3", className)}>
			{phone && <PhoneNavBar title={title} collapsed={inline || gone} actions={actions} />}
			{phone && <div aria-hidden className="h-7 w-full" />}
			<div className="min-w-0">
				<h1 ref={heading} className={cn("text-[1.625rem] leading-tight font-semibold tracking-tight text-balance", "max-md:text-[34px] max-md:leading-[41px] max-md:font-bold max-md:tracking-[0.01em]", inline && "max-md:sr-only")}>
					{phone && phoneTitle ? phoneTitle : title}
				</h1>
				{subtitle && <p className="mt-0.5 text-[13.5px] text-muted-foreground">{subtitle}</p>}
			</div>
			{children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
		</div>
	);
}

/** A section's title; with `href` it reads "Title ›" and opens the whole list. */
/** `large`: a home section's title (Azi), 23 px with its grey line beside it. */
export function SectionHeader({ title, subtitle, href, large = false, children, className }) {
	const heading = (
		<h2 className={cn("flex items-center gap-0.5 font-semibold tracking-tight", large ? "text-[23px] leading-tight" : "text-[15.5px]")}>
			{title}
			{href && <ChevronRight className="size-4 text-muted-foreground" aria-hidden />}
		</h2>
	);
	return (
		<div className={cn("flex justify-between gap-3", large ? "flex-wrap items-center gap-y-1" : "items-end", className)}>
			<div className={cn("min-w-0", large && "flex flex-wrap items-baseline gap-x-3.5")}>
				{href ? (
					<Link href={href} className="rounded-sm outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring">
						{heading}
					</Link>
				) : (
					heading
				)}
				{subtitle && <p className={cn("text-muted-foreground", large ? "text-[14px]" : "mt-px text-[12.5px]")}>{subtitle}</p>}
			</div>
			{children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
		</div>
	);
}

/** Filters as plain words over a section, the chosen one underlined: [{ value, label, count }]. */
export function TextFilters({ value, onChange, options, label, className }) {
	return (
		<div role="group" aria-label={label} className={cn("flex items-center gap-5", className)}>
			{options.map((option) => (
				<button
					key={option.value}
					type="button"
					aria-pressed={value === option.value}
					onClick={() => onChange(option.value)}
					className={cn(
						"relative inline-flex h-8 items-center gap-1.5 rounded-sm text-[14px] font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11",
						"after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-current after:opacity-0",
						value === option.value && "font-semibold text-foreground after:opacity-100",
					)}
				>
					{option.label}
					{option.count != null && <span className="text-[13px] font-normal tabular-nums opacity-80">{option.count}</span>}
				</button>
			))}
		</div>
	);
}

/** A state: a small dot in its colour (src/lib/colors.js STATE) and its words. */
export function StatusDot({ color, children, className }) {
	return (
		<span className={cn("inline-flex items-center gap-1.5 text-[12.5px] font-medium whitespace-nowrap", className)}>
			<span className="size-[7px] shrink-0 rounded-full" style={{ background: color }} aria-hidden />
			{children}
		</span>
	);
}

/** A record's kind in its area's colour, small capitals (Lucrare, Factură…). */
export function KindLabel({ color, children, className }) {
	return (
		<span className={cn("text-[11px] font-bold tracking-[0.05em] uppercase", className)} style={{ color }}>
			{children}
		</span>
	);
}

/** One number of the day: a grey label, the figure, and a coloured line under it. */
export function StatCard({ label, value, note, color, className }) {
	return (
		<div className={cn("flex min-w-0 flex-col gap-0.5 rounded-xl border bg-card px-3.5 py-3", className)}>
			<span className="text-xs text-muted-foreground">{label}</span>
			<span className="text-[22px] leading-tight font-semibold tracking-tight tabular-nums">{value}</span>
			{note && (
				<span className="truncate text-xs font-medium text-(--stat-color) md:text-muted-foreground" style={{ "--stat-color": color }}>
					<span className="mr-1.5 hidden size-1.5 rounded-full bg-(--stat-color) align-middle md:inline-block" aria-hidden />
					{note}
				</span>
			)}
		</div>
	);
}

/** The small segmented control that changes how a page looks: [{ value, label, icon }]. */
export function ViewSwitch({ value, onChange, options, label = "Cum arată pagina" }) {
	const keys = useChoiceKeys();
	return (
		<Glass preset="pill" role="radiogroup" onKeyDown={keys} aria-label={label} className="inline-flex h-[30px] items-center gap-0.5 rounded-[8px] bg-muted p-0.5 pointer-coarse:h-10">
			{options.map((option) => {
				const on = option.value === value;
				return (
					<button
						key={option.value}
						type="button"
						tabIndex={keys && !on ? -1 : undefined}
						role="radio"
						aria-checked={on}
						onClick={() => onChange(option.value)}
						className={cn(
							"md:focus-visible:outline-2 md:focus-visible:-outline-offset-2 md:focus-visible:outline-current",
							"relative inline-flex h-full items-center gap-1.5 rounded-[6px] px-2.5 text-[12.5px] font-medium transition-[background-color,color,box-shadow] duration-150",
							"pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-1", // 44 px for a finger
							on ? "bg-card text-foreground shadow-[0_1px_3px_rgb(0_0_0/0.1)]" : "text-muted-foreground hover:text-foreground",
						)}
					>
						{option.icon && <option.icon className="size-3.5" aria-hidden />}
						{option.label}
					</button>
				);
			})}
		</Glass>
	);
}

/**
 * Where the owner kept two looks for one page (docs/DESIGN.md §4): a ViewSwitch remembered on this device under
 * `storageKey`. Returns [value, element].
 */
export function useViewSwitch(storageKey, options) {
	const values = options.map((option) => option.value);
	const [value, setValue] = useLocalPreference(storageKey, values[0], values);
	return [value, <ViewSwitch key={storageKey} value={value} onChange={setValue} options={options} />];
}

/** A keyboard key, as in the sidebar's "⌘K". */
export function KeyHint({ children, className }) {
	return <kbd className={cn("rounded-[5px] border px-1.5 font-sans text-[11px] leading-[17px] text-muted-foreground", className)}>{children}</kbd>;
}
