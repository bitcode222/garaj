// What the public storefront shows (owner, 16 Dec 2026: "storefront editable by the admin"). The shop's app edits it in
// Pagina publică (settings.storefront plus each service's `public`), publishes it to the Worker (docs/STOREFRONT.md),
// and writes the same profile on the device for the page's preview. The Worker cleans what it receives with the same
// rules, so a text can never be longer, or a list longer, than here.

export const STOREFRONT_LIMITS = { headline: 90, intro: 280, about: 1200, highlight: 60, highlights: 4 };

export const STOREFRONT_DEFAULTS = {
	headline: "Programează mașina în service, fără telefoane.",
	intro: "Alegi ce are nevoie mașina, vezi orele libere și trimiți cererea. Te confirmăm cât mai repede.",
	about: "",
	highlights: [],
	showPrices: true,
};

const clip = (value, max) => String(value ?? "").trim().slice(0, max);

/** The page's own texts, cleaned: defaults for what is empty, every text and list within its limit. */
export function storefrontContent(input = {}) {
	const L = STOREFRONT_LIMITS;
	const highlights = (Array.isArray(input.highlights) ? input.highlights : [])
		.map((line) => clip(line, L.highlight))
		.filter(Boolean)
		.slice(0, L.highlights);
	return {
		headline: clip(input.headline, L.headline) || STOREFRONT_DEFAULTS.headline,
		intro: clip(input.intro, L.intro) || STOREFRONT_DEFAULTS.intro,
		about: clip(input.about, L.about),
		highlights,
		showPrices: input.showPrices !== false,
	};
}

/**
 * The profile the storefront reads: { shop, hours, capacity, services, content }. `services`: the catalog's services;
 * those with `public: false` stay off the page. `categoryLabel(id)`: the category's name.
 */
export function storefrontProfile({ settings, services = [], bays = [], categoryLabel = () => "" }) {
	const content = storefrontContent(settings.storefront);
	const shop = settings.shop ?? {};
	return {
		shop: { name: shop.name ?? "", phone: shop.phone ?? "", address: shop.address ?? "", city: shop.city ?? "" },
		hours: settings.hours,
		capacity: bays.length || 1,
		services: services
			.filter((service) => service.public !== false)
			.sort((a, b) => a.name.localeCompare(b.name, "ro"))
			.map((service) => ({ id: service.id, name: service.name, category: categoryLabel(service.category), minutes: Math.round((Number(service.hours) || 1) * 60), priceFrom: content.showPrices ? (service.price ?? 0) : 0 })),
		content,
	};
}
