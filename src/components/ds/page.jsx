import { useMediaQuery } from "@/lib/hooks";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Glass } from "@/components/ds/glass";
import { MakeLogo } from "@/components/ds/make-logo";
import { KindMark, StateTag, kindText } from "@/components/ds/tone";
import { tone } from "@/lib/tones";
import { useChoiceKeys } from "./choice-keys";
import { cn } from "@/lib/utils";
import styles from "./azi-page.module.css";
import { Breadcrumbs } from "./breadcrumbs";

const WIDTHS = {
	narrow: "max-w-3xl",
	default: "max-w-6xl",
	wide: "max-w-[1440px]",
};

/** Page gutters and max width. Every route renders inside one Page. */
export function Page({ width = "default", embedded = false, className, children }) {
	// Embedded: rendered inside a sheet, which already provides gutters and scrolling.
	if (embedded) return <div className={cn("space-y-5", className)}>{children}</div>;
	return (
		<div className={cn("mx-auto w-full px-4 pt-4 pb-10 md:px-6 md:pt-6 lg:px-8 lg:pt-8", WIDTHS[width], className)}>
			{children}
		</div>
	);
}

/** Record covers can bleed to the window edge. Keep Page's gutters and avoid creating a new containing block. */
export function RecordPage({ embedded, className, ...props }) {
	const desktop = useMediaQuery("(min-width: 768px)");
	return <Page {...props} embedded={embedded} className={cn(!embedded && desktop && styles.record, className)} />;
}

/**
 * Title block: optional back link, title, description, actions, extra meta row. A record's page passes its `kind`
 * (the title in its colour, after its KindMark) and its `state` (the StateTag beside the title), docs/RECORD-COLORS.md.
 * A record of a visit passes its `bar` and its car's `make` instead, as its sheet does: the bar first, then the maker's
 * logo, the title in the text colour and the state as a pill.
 */
export function PageHeader({ title, description, back, trail, actions, meta, kind, state, bar, make, embedded = false, className }) {
	// Embedded: the sheet's own header carries the title and back/close controls.
	if (embedded) {
		return (
			<header className={cn("flex flex-col gap-3", className)}>
				{meta}
				{actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
			</header>
		);
	}
	return (
		<header className={cn("mb-5 flex flex-col gap-3 md:mb-6", className)}>
			{trail && <Breadcrumbs items={trail} className="-ml-1" />}
			{back && (
				<Link
					href={back.href}
					className={cn("-ml-1 inline-flex w-fit items-center gap-0.5 rounded-md py-0.5 pr-2 text-sm text-muted-foreground transition-colors hover:text-foreground", trail && "md:hidden")}
				>
					<ChevronLeft className="size-4" aria-hidden />
					{back.label}
				</Link>
			)}
			{bar && <div className="-mx-1 max-w-3xl">{bar}</div>}
			<div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
				<div className="min-w-0 space-y-1">
					<div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
						{bar ? (
							<span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
								<MakeLogo make={make} className="text-foreground/80" />
							</span>
						) : (
							kind && <KindMark kind={kind} />
						)}
						<h1 className={cn("text-[1.375rem] leading-7 font-semibold tracking-tight md:text-title", !bar && kind && kindText(kind))}>{title}</h1>
						{state &&
							(bar ? (
								<span className="flex shrink-0 items-center rounded-full border bg-card px-3 py-1">
									<StateTag state={state} size="md" />
								</span>
							) : (
								<StateTag state={state} size="lg" />
							))}
					</div>
					{description && <p className="text-sm text-muted-foreground">{description}</p>}
				</div>
				{actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
			</div>
			{meta}
		</header>
	);
}

export function Section({ title, description, action, className, children, id }) {
	return (
		<section id={id} className={cn("space-y-3", className)}>
			{(title || action) && (
				<div className="flex items-end justify-between gap-3">
					<div className="min-w-0">
						{title && <h2 className="text-heading">{title}</h2>}
						{description && <p className="text-xs text-muted-foreground">{description}</p>}
					</div>
					{action}
				</div>
			)}
			{children}
		</section>
	);
}

export function Toolbar({ className, children }) {
	return <div className={cn("mb-4 flex flex-wrap items-center gap-2", className)}>{children}</div>;
}

/** Detail layout: content + a sticky summary column from xl up. */
export function SplitView({ main, aside, stacked = false, className }) {
	if (stacked) {
		return (
			<div className={cn("space-y-6", className)}>
				{main}
				{aside}
			</div>
		);
	}
	return (
		<div className={cn("grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]", className)}>
			<div className="min-w-0 space-y-6">{main}</div>
			<aside className="min-w-0 space-y-6 xl:sticky xl:top-8 xl:self-start">{aside}</aside>
		</div>
	);
}

/**
 * A record page's tabs, under its head (owner's sketch, 12 Dec 2026): underlined, with an optional count. `options`:
 * [{ value, label, count?, alert? }]; `alert` paints the count orange (something to act on).
 */
export function PageTabs({ value, onValueChange, options, label, panelId, className }) {
	// Arrow keys where the page names its panel; Programare and Lucrare stay as they are (owner, 28 Dec 2026).
	const move = useChoiceKeys();
	const keys = panelId ? move : undefined;
	return (
		<div role="tablist" onKeyDown={keys} aria-label={label} className={cn("flex gap-1 overflow-x-auto border-b [scrollbar-width:none]", className)}>
			{options.map((option) => {
				const active = option.value === value;
				return (
					<button
						key={option.value}
						type="button"
						tabIndex={keys && !active ? -1 : undefined}
						role="tab"
						aria-controls={panelId}
						aria-selected={active}
						onClick={() => onValueChange(option.value)}
						className={cn(
							"md:focus-visible:outline-2 md:focus-visible:-outline-offset-2 md:focus-visible:outline-current",
							"relative flex h-11 shrink-0 items-center gap-2 rounded-t-md px-2.5 text-[15px] font-medium transition-colors md:px-3 md:text-[14px]",
							active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
						)}
					>
						{option.label}
						{option.count != null && (
							<span className={cn("min-w-5 rounded-full px-1.5 text-center text-xs tabular-nums", option.alert ? cn("border", tone("orange").chip) : "bg-foreground/[0.07] text-muted-foreground")}>{option.count}</span>
						)}
						{active && <span aria-hidden className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-foreground" />}
					</button>
				);
			})}
		</div>
	);
}

export function Overline({ className, children }) {
	return <p className={cn("text-2xs font-medium tracking-wider text-muted-foreground uppercase", className)}>{children}</p>;
}

/** Bottom action bar on phones (above the tab bar); inline from md up. */
export function StickyBar({ inline = false, className, children }) {
	if (inline) return <div className={cn("flex gap-2", className)}>{children}</div>;
	return (
		<Glass
			preset="bar"
			media="(max-width: 767px)"
			data-print="hide"
			className={cn(
				"fixed inset-x-0 bottom-[calc(var(--tabbar-h)+var(--safe-bottom))] z-30 flex gap-2 border-t bg-card/95 px-4 py-3 backdrop-blur md:static md:z-auto md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none",
				className,
			)}
		>
			{children}
		</Glass>
	);
}
