"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { sheetsEnabled } from "@/lib/flags";
import { navigateFromSheet, openSheet } from "@/lib/sheets";

// How a record opens from a list. On a phone it is always the real page (it
// pushes in from the right, like any native screen); there is no preview. From md
// up it is a side sheet or the full page, by the `sheets` flag (src/lib/flags.js, off by default).

export function getDetailMode() {
	return sheetsEnabled() ? "sheet" : "page";
}

/** True when a record opens as a side sheet here (md and up, with the sheet preference). */
export function opensInSheet() {
	return typeof window !== "undefined" && getDetailMode() === "sheet" && window.matchMedia("(min-width: 768px)").matches;
}

const ROUTES = {
	customer: "/customers/detail/",
	vehicle: "/vehicles/detail/",
	"work-order": "/work-orders/detail/",
	invoice: "/invoices/detail/",
	appointment: "/appointments/detail/",
};

export const detailHref = (type, id) => `${ROUTES[type]}?id=${id}`;

/**
 * `open(type, id)` for customer · vehicle · work-order · invoice · appointment.
 * With the `sheets` flag on, a booking opens its sheet on a phone too (it has no iPhone page of its own);
 * with it off, every record opens its own route.
 */
export function useOpenDetail() {
	const router = useRouter();
	return useCallback(
		(type, id) => {
			const sheet = getDetailMode() === "sheet" && window.matchMedia("(min-width: 768px)").matches;
			if (type === "appointment") openSheet("appointment-view", { id }); // openSheet routes it when the flag is off
			else if (sheet) openSheet(`${type}-view`, { id });
			else navigateFromSheet(router, detailHref(type, id));
		},
		[router],
	);
}
