"use client";

import { useEffect, useState } from "react";
import { addDaysISO } from "@/domain/dates";
import { STATS_DAYS } from "@/domain/storefront-stats";

// The storefront's raw numbers for Azi: the Worker's /api/shop/stats where it answers (docs/STOREFRONT.md), made-up
// ones for the demo shop (which is never published), and null elsewhere (the dev server, the Mac's nginx), where Azi
// falls back to the bookings the app imported.

const REFRESH_MS = 5 * 60_000;

/** A steady, believable month for the demo: more on Mondays, fewer on Sundays, a request every couple of days. */
export function demoStorefront(today) {
	const views = [];
	const requests = [];
	for (let back = STATS_DAYS + 6; back >= 0; back--) {
		const day = addDaysISO(today, -back);
		const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
		const wobble = [...day].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7) % 17;
		views.push({ day, views: (weekday === 0 ? 14 : weekday === 1 ? 52 : 38) + wobble - (back > 14 ? 6 : 0) });
		if (wobble % 3 === 0) requests.push({ day, status: back <= 1 ? "requested" : wobble % 5 === 0 ? "declined" : "confirmed" });
	}
	return { views, requests, accounts: 64 };
}

/** { views, requests, accounts } from the Worker, or null when it does not answer. */
export function useWorkerStorefront(enabled) {
	const [stats, setStats] = useState(null);
	useEffect(() => {
		if (!enabled) return;
		let stop = false;
		const load = async () => {
			try {
				const response = await fetch("/api/shop/stats", { credentials: "same-origin", cache: "no-store" });
				if (!response.ok || !(response.headers.get("Content-Type") ?? "").includes("application/json")) return;
				const data = await response.json();
				if (!stop) setStats(data);
			} catch {
				// No Worker here: Azi shows what the app knows.
			}
		};
		load();
		const timer = setInterval(load, REFRESH_MS);
		return () => {
			stop = true;
			clearInterval(timer);
		};
	}, [enabled]);
	return stats;
}
