import { SERIES } from "@/domain/invoice-series";

export const SCHEMA_VERSION = 1;

export const DEFAULT_SETTINGS = {
	currency: "RON",
	shop: {
		name: "NC Motors",
		legalName: "",
		cui: "",
		regCom: "",
		address: "",
		city: "",
		county: "",
		phone: "",
		email: "",
		iban: "",
		bank: "",
		logo: null,
	},
	invoicing: {
		series: SERIES,
		startNumber: 1,
		vatPayer: true,
		vatRate: 21,
		dueDays: 14,
		notes: "",
	},
	laborRate: 15000,
	partsMarkup: 35,
	hours: { open: "08:00", close: "18:00", days: [1, 2, 3, 4, 5, 6] },
	service: { intervalKm: 15000, intervalMonths: 12 },
	storefront: { shareHistory: false },
	calendar: {
		view: "day",
		colorBy: "status",
		badge: "colored",
		agendaGroupBy: "date",
		confirmDrop: false,
		showService: true, // the calendar's row of cars in service
		defaultDuration: 60,
	},
	appearance: { theme: "system" },
	// The page a customer is sent to for a review (e.g. the shop's Google reviews), docs/VISIT-FLOW.md §6.4.
	reviews: { link: "" },
};

const isObject = (v) => v && typeof v === "object" && !Array.isArray(v);

/** Stored settings on top of defaults, so new keys appear after an update. */
export function mergeSettings(stored, base = DEFAULT_SETTINGS) {
	if (!isObject(stored)) return base;
	const out = { ...base };
	for (const [key, value] of Object.entries(stored)) {
		out[key] = isObject(value) && isObject(base[key]) ? mergeSettings(value, base[key]) : value;
	}
	return out;
}
