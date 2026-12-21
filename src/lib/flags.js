"use client";

import { useLocalPreference } from "@/lib/hooks";

// Feature flags, per device, switched in Setări → Admin.
//
// `sheets`: a record (booking, customer, car, job, invoice) opens in a side sheet (on) or on its
// own route (off, the default while the sheets are reworked; owner, 5 Dec 2026). Forms stay sheets.

export const SHEETS_FLAG_KEY = "garaj.flag.sheets";
export const FLAG_VALUES = ["on", "off"];

export function sheetsEnabled() {
	try {
		return localStorage.getItem(SHEETS_FLAG_KEY) === "on";
	} catch {
		return false;
	}
}

export function useSheetsFlag() {
	return useLocalPreference(SHEETS_FLAG_KEY, "off", FLAG_VALUES);
}
