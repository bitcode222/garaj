"use client";

import Link from "next/link";
import { ChevronRight, Ellipsis } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/**
 * A page's trail (owner, 15 Dec 2026), at the top of its header: where this page sits, each step a link to that
 * place, the last one the page itself. The WAI-ARIA breadcrumb pattern: a labelled <nav>, an ordered list,
 * `aria-current="page"` on the last step, the separators hidden from screen readers.
 *
 * - `items`: [{ label, href }], the last one without `href`.
 * - `onColor`: on a car's colour (CarHeader): the text takes the header's ink, links dimmed until pointed at.
 * - A long trail folds its middle steps into "…" (a menu) below xl; the first step and the page stay.
 * - Tablet and desktop only: the phone keeps the page's own "‹ Back" link, as the iPhone does.
 */
export function Breadcrumbs({ items, onColor = false, className }) {
	if (!items?.length) return null;
	const middle = items.length > 3 ? items.slice(1, -2) : [];
	const link = cn(
		"inline-flex min-w-0 items-center rounded-md px-1 py-0.5 transition-colors pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-offset-1",
		onColor ? "opacity-75 hover:opacity-100 focus-visible:outline-current" : "text-muted-foreground hover:text-foreground focus-visible:outline-ring",
	);
	const separator = <ChevronRight className={cn("size-3.5 shrink-0", onColor ? "opacity-60" : "text-muted-foreground/70")} aria-hidden />;
	return (
		<nav aria-label="Breadcrumb" className={cn("hidden min-w-0 md:block", className)}>
			<ol className="flex min-w-0 items-center gap-0.5 text-[13px]">
				{items.map((step, i) => {
					const last = i === items.length - 1;
					const folded = middle.includes(step);
					return (
						<li key={`${i}-${step.label}`} className={cn("flex min-w-0 items-center gap-0.5", !last && "shrink-0", folded && "max-xl:hidden")}>
							{last ? (
								<span aria-current="page" title={step.label} className={cn("truncate px-1 py-0.5 font-medium", !onColor && "text-foreground")}>
									{step.label}
								</span>
							) : (
								<Link href={step.href} className={link}>
									<span className="max-w-[14rem] truncate">{step.label}</span>
								</Link>
							)}
							{!last && separator}
							{/* Below xl the folded steps sit behind "…", after the first step. */}
							{i === 0 && middle.length > 0 && (
								<span className="flex items-center gap-0.5 xl:hidden">
									<DropdownMenu>
										<DropdownMenuTrigger className={link} aria-label={`Încă ${middle.length} pași`}>
											<Ellipsis className="size-4" aria-hidden />
										</DropdownMenuTrigger>
										<DropdownMenuContent align="start">
											{middle.map((m) => (
												<DropdownMenuItem key={m.href} asChild>
													<Link href={m.href}>{m.label}</Link>
												</DropdownMenuItem>
											))}
										</DropdownMenuContent>
									</DropdownMenu>
									{separator}
								</span>
							)}
						</li>
					);
				})}
			</ol>
		</nav>
	);
}
