"use client";

import { LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ADMIN_AREAS } from "@/domain/access";
import { requestAdmin, useAccess } from "@/lib/access";
import { useIsReady } from "@/lib/store/hooks";

// An admin area (domain/access.js): its content for an administrator, or for everyone while the shop has none; the
// others see what is locked and the way in. `inline`: a small note in place of a section, instead of a page.

export function AdminGate({ area, inline = false, children }) {
	const ready = useIsReady();
	const { can, member } = useAccess();
	if (!ready || can(area)) return children;
	const open = () => requestAdmin({ area, memberId: member?.admin ? member.id : null });
	if (inline) {
		return (
			<div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
				<LockKeyhole className="size-4 shrink-0" aria-hidden />
				<span className="min-w-0 flex-1">{ADMIN_AREAS[area]}: doar pentru administrator.</span>
				<Button variant="outline" size="sm" onClick={open}>
					Intră ca administrator
				</Button>
			</div>
		);
	}
	return (
		<div className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-24 text-center">
			<span className="flex size-12 items-center justify-center rounded-full bg-muted">
				<LockKeyhole className="size-5 text-muted-foreground" aria-hidden />
			</span>
			<h1 className="text-lg font-semibold">Doar pentru administrator</h1>
			<p className="text-sm text-muted-foreground">{ADMIN_AREAS[area]}: e nevoie de PIN-ul administratorului. Restul aplicației merge ca de obicei.</p>
			<Button onClick={open} className="mt-2 max-md:h-11">
				Intră ca administrator
			</Button>
		</div>
	);
}

/** Whether this device may see an admin area right now (for hiding a link or a row). */
export function useCan(area) {
	return useAccess().can(area);
}
