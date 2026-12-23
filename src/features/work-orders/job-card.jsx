"use client";

import { ExternalLink, Phone } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { WO_TRANSITIONS } from "@/domain/work-order";
import { WORK_ORDER_ACTIONS, WORK_ORDER_STATUS } from "@/lib/labels";
import { moveWorkOrder } from "./status";

/** The "…" of a job on Azi's phone page: open it, call the client, move it to another stage. */
export function JobMenu({ order, customer, onOpen, children }) {
	const moves = (WO_TRANSITIONS[order.status] ?? []).filter((to) => WORK_ORDER_STATUS[to]);
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-56" data-sheet-menu>
				<DropdownMenuItem onSelect={onOpen}>
					<ExternalLink /> Deschide
				</DropdownMenuItem>
				{customer?.phone && (
					<DropdownMenuItem asChild>
						<a href={`tel:${customer.phone}`}>
							<Phone /> Sună: {customer.name}
						</a>
					</DropdownMenuItem>
				)}
				{moves.length > 0 && (
					<>
						<DropdownMenuSeparator />
						<DropdownMenuLabel className="text-xs text-muted-foreground">Mută în</DropdownMenuLabel>
						{moves.map((to) => {
							const Icon = WORK_ORDER_STATUS[to].icon;
							return (
								<DropdownMenuItem key={to} variant={to === "cancelled" ? "destructive" : undefined} onSelect={() => moveWorkOrder(order, to)}>
									<Icon /> {WORK_ORDER_ACTIONS[to] ?? WORK_ORDER_STATUS[to].label}
								</DropdownMenuItem>
							);
						})}
					</>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
