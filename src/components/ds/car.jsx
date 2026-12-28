import { useGlass } from "@/components/ds/glass";
import { MakeLogo } from "@/components/ds/make-logo";
import { Plate } from "@/components/ds/plate";
import { formatPlate } from "@/domain/vehicle";
import { makeColor, makeCover, makeInk, makeSolid } from "@/lib/colors";
import { cn } from "@/lib/utils";
import { Breadcrumbs } from "./breadcrumbs";

// The car's colour (docs/DESIGN.md §1, rule 1): a job, a car and their pages take the make's colour, the way a
// podcast takes its artwork's. These are the pieces that carry it.

/** The art behind a logo: the make's colour glowing from the top right into the deepened cover. */
export function makeArt(make) {
	return `radial-gradient(circle at 100% 0, ${makeColor(make)}, color-mix(in srgb, ${makeCover(make)} 75%, #000) 80%)`;
}

/** A square of the make's colour with its logo, for list rows and cards. `reverse` turns the gradient round (dark
 * corner first), so the tile still stands out when it sits on the car's own cover. `solid`: one flat colour. */
export function MakeTile({ make, size = 40, reverse = false, solid = false, className }) {
	const [a, b] = reverse ? [makeCover(make), makeColor(make)] : [makeColor(make), makeCover(make)];
	return (
		<span
			aria-hidden
			className={cn("inline-flex shrink-0 items-center justify-center", className)}
			style={{ width: size, height: size, borderRadius: size * 0.26, background: solid ? makeSolid(make) : `linear-gradient(135deg, ${a}, ${b})`, color: makeInk(make) }}
		>
			<MakeLogo make={make} className="text-current" style={{ width: size * (solid ? 0.68 : 0.56), height: size * (solid ? 0.68 : 0.56) }} />
		</span>
	);
}

/** The make's logo large, on its art, for a page's header. */
export function MakeArt({ make, size = 120, className }) {
	return (
		<span
			aria-hidden
			className={cn("inline-flex shrink-0 items-center justify-center", className)}
			style={{ width: size, height: size, borderRadius: size * 0.22, background: makeArt(make), color: makeInk(make) }}
		>
			<MakeLogo make={make} className="text-current" style={{ width: size * 0.52, height: size * 0.52 }} />
		</span>
	);
}

/**
 * A record as a cover: the car's colour, its logo and plate, a short status, what it is about, and one button for the
 * next step (white on the colour). `menu` is the round "…" beside it.
 */
/** `statusColor` paints the status label in a state's colour (a booking still to accept: STATE.wait); grey glass otherwise. */
/** `solid`: flat colours, the art in the make's own shade on its deeper one, as wide as its place and a third taller (Azi's Lucrări). */
export function CarCover({ make, car, plate, code, status, statusColor, eyebrow, title, detail, action, menu, onOpen, outline = false, selected = false, solid = false, width = 238, height = 280, className }) {
	const ink = makeInk(make);
	const art = Math.round(height * 0.5);
	const box = solid ? undefined : { width, height };
	return (
		<article
			data-card
			data-selected={selected || undefined}
			className={cn("relative flex shrink-0 flex-col gap-0.5 rounded-[14px] p-3", solid && "aspect-[3/4] min-w-0", outline && "cover-outline bg-card text-foreground", selected && "cover-selected", className)}
			style={outline ? box : { ...box, background: makeCover(make), color: ink }}
		>
			<button type="button" onClick={onOpen} className={cn("flex min-h-0 flex-1 flex-col gap-0.5 text-left outline-none focus-visible:ring-2 rounded-[10px]", outline ? "focus-visible:ring-ring" : "focus-visible:ring-white/70")}>
				<span className={cn("relative flex shrink-0 items-center justify-center rounded-[9px]", solid ? "mb-3.5 aspect-[4/3] max-h-[62%] w-full" : "mb-2")} style={solid ? { background: makeSolid(make) } : { height: art, background: makeArt(make), color: ink }}>
					<MakeLogo make={make} className={cn("text-current", solid ? "aspect-square h-auto w-[34%]" : "-translate-y-2")} style={solid ? undefined : { width: art * 0.46, height: art * 0.46 }} />
					{code && (
						<span translate="no" className="absolute top-2.5 left-2.5 rounded-[5px] bg-black/30 px-2 py-0.5 text-[11px] font-semibold tracking-[0.04em] whitespace-nowrap text-white tabular-nums">
							{code}
						</span>
					)}
					{status && (
						<span className={cn("absolute top-2.5 right-2.5 rounded-[5px] px-2 py-0.5 text-[11px] font-medium text-white", !statusColor && "bg-black/30")} style={statusColor ? { background: statusColor } : undefined}>
							{status}
						</span>
					)}
					<CarLine car={car} plate={plate} className="absolute right-2.5 bottom-2.5 left-2.5 text-[12.5px]" />
				</span>
				{eyebrow && <span className="truncate text-[11px] font-semibold tracking-[0.05em] uppercase opacity-70">{eyebrow}</span>}
				<span className={cn("cover-title line-clamp-2 leading-tight font-semibold", solid ? "px-1.5 text-[17px]" : "text-[15px]")}>{title}</span>
				{detail && <span className={cn("truncate text-[12.5px]", solid ? "mt-1 px-1.5 font-medium opacity-80" : "opacity-70")}>{detail}</span>}
			</button>
			{(action || menu) && (
				<div className={cn("flex items-center gap-2 pt-2.5", solid && "justify-between px-1.5 pb-1")}>
					{action}
					{menu}
				</div>
			)}
		</article>
	);
}

/** On a cover's art: "Dacia Logan • B 385 RAK" as plain text, a small dot between the car and its plate. */
export function CarLine({ car, plate, className }) {
	if (!car && !plate) return null;
	return (
		<span className={cn("flex min-w-0 items-center gap-1.5 font-semibold", className)}>
			{car && <span className="truncate">{car}</span>}
			{car && plate && <span className="size-1 shrink-0 rounded-full bg-current opacity-70" aria-hidden />}
			{plate && (
				<span translate="no" className="shrink-0 whitespace-nowrap uppercase">
					{formatPlate(plate)}
				</span>
			)}
		</span>
	);
}

/** The one button on a cover (36 px on a card, `large` on a page's head): white on the car's colour; on an outlined cover, the page's ink. */
export function CoverButton({ icon: Icon, large, outline = false, ref, children, ...props }) {
	// Liquid glass: clear with a white tint on the car's colour (its text takes the ink), dark glass on an outlined cover.
	const glass = useGlass(outline ? "ink" : "clear", { outer: ref });
	return (
		<button ref={glass} type="button" className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full font-medium transition-transform active:scale-[0.98]", outline ? "bg-foreground text-background" : "bg-white text-zinc-900 [&.lg-pane]:text-[inherit]", large ? "h-8 px-3 text-[13px] pointer-coarse:h-10" : "h-9 px-3.5 text-[13.5px] pointer-coarse:h-11")} {...props}>
			{Icon && <Icon className={large ? "size-3.5" : "size-4"} aria-hidden />}
			{children}
		</button>
	);
}

/** The classes of a round button on a car's colour, for a link that looks like one. `light`: "outline" on an outlined cover. */
export const coverIconClass = (light, large = false) =>
	cn("inline-flex shrink-0 items-center justify-center rounded-full", large ? "size-8 pointer-coarse:size-10" : "size-9 pointer-coarse:size-11", light === "outline" ? "bg-foreground/[0.07] ring-1 ring-foreground/10 ring-inset" : light ? "bg-black/10" : "bg-white/15 ring-1 ring-white/20 ring-inset");

/** A round button on a car's colour (call, "…"), of liquid glass; `href` makes it a link (tel:). */
export function CoverIconButton({ icon: Icon, label, light, large, href, ref, ...props }) {
	const glass = useGlass(light === "outline" ? "pill" : "clear", { outer: ref });
	const Tag = href ? "a" : "button";
	return (
		<Tag ref={glass} {...(href ? { href } : { type: "button" })} aria-label={label} className={coverIconClass(light, large)} {...props}>
			<Icon className={large ? "size-3.5" : "size-4"} aria-hidden />
		</Tag>
	);
}

/**
 * The head of a car's page (a job, an estimate, the car itself): the cover colour fading into the page, the logo on
 * its art, then the plate and status, an eyebrow, the title, a line of facts and the actions. `solid`: one flat colour
 * with a clean bottom edge instead of the fade. `trail`: the page's breadcrumb (ds/breadcrumbs.jsx), on the page
 * above the colour (owner, 16 Dec 2026); the colour then starts below it instead of at the top edge.
 */
export function CarHeader({ heading: Heading = "h1", make, plate, status, eyebrow, title, facts, actions, footer, back, className, contentClassName, rowClassName, logoSize = 104, solid = false, trail }) {
	const header = (
		<header
			className={cn("-mx-4 -mt-4 px-4 pt-[calc(1.25rem+var(--safe-top))] md:pt-5", solid ? "pb-7" : "pb-10", "md:-mx-6 md:-mt-6 md:px-6 lg:-mx-8 lg:-mt-8 lg:px-8", trail && "md:mt-0 lg:mt-0", className)}
			style={{ background: solid ? makeCover(make) : `linear-gradient(to bottom, ${makeCover(make)} 0, ${makeCover(make)} 72%, var(--background) 100%)`, color: makeInk(make) }}
		>
			{/* `contentClassName` narrows the content to the page's column while the colour stays full width. */}
			<div className={contentClassName}>
			{back && <div className={trail ? "md:hidden" : undefined}>{back}</div>}
			{/* `rowClassName` replaces the logo-beside-text row, e.g. with the page's column grid. */}
			<div className={rowClassName ?? "flex flex-col gap-5 md:flex-row md:items-center md:gap-6"}>
				<MakeArt make={make} size={64} className="md:hidden" />
				<MakeArt make={make} size={logoSize} className="hidden md:inline-flex" />
				<div className="flex min-w-0 flex-1 flex-col gap-1.5">
					<div className="flex flex-wrap items-center gap-2">
						{plate && <Plate value={plate} size="sm" />}
						{status && <span className="rounded-[5px] bg-black/30 px-2 py-0.5 text-xs font-medium text-white">{status}</span>}
					</div>
					{eyebrow && <span className="text-[11px] font-semibold tracking-[0.05em] uppercase opacity-70">{eyebrow}</span>}
					<Heading className="text-[1.625rem] leading-tight font-semibold tracking-tight text-balance">{title}</Heading>
					{facts && <p className="text-sm opacity-75">{facts}</p>}
					{actions && <div className="mt-2.5 flex flex-wrap items-center gap-2">{actions}</div>}
					{footer}
				</div>
			</div>
			</div>
		</header>
	);
	if (!trail) return header;
	// The trail sits on the page above the colour on a tablet or desktop; the phone keeps its "‹ Back".
	return (
		<div>
			<div className={cn("md:-mt-2 md:mb-3", contentClassName)}>
				<Breadcrumbs items={trail} className="-ml-1" />
			</div>
			{header}
		</div>
	);
}
