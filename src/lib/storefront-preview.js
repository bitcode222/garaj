// The storefront's preview (docs/STOREFRONT.md): the shop's app writes the profile it would publish on this device, and
// /service/ reads it when the Worker does not answer (the dev server, the Mac's nginx, the demo shop) or when the editor
// asks for ?preview=1. Same origin, so the page sees every change at once through the `storage` event.

import { storefrontProfile } from "@/domain/storefront";
import { SERVICE_CATEGORIES } from "@/lib/labels";
import { getState, subscribe } from "@/lib/store/store";

export const PREVIEW_KEY = "garaj.storefront.preview";
const WATCHED = ["settings", "services", "bays"];

export function previewProfile() {
	const state = getState();
	return storefrontProfile({ settings: state.settings, services: Object.values(state.services), bays: Object.values(state.bays), categoryLabel: (id) => SERVICE_CATEGORIES[id]?.label ?? "" });
}

/** Keeps the preview up to date; returns a stop function. */
export function startStorefrontPreview() {
	let last = null;
	const write = () => {
		try {
			const text = JSON.stringify({ profile: previewProfile(), demo: Boolean(getState().demo) });
			if (text === last) return;
			localStorage.setItem(PREVIEW_KEY, text);
			last = text;
		} catch {
			// Private window or storage full: the page then says the preview is not available.
		}
	};
	write();
	const stops = WATCHED.map((key) => subscribe(key, write));
	return () => stops.forEach((stop) => stop());
}
