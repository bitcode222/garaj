// Who may do what at this device (owner, 16 Dec 2026). A team member can be an administrator, with a PIN; once the
// shop has one, only an administrator who typed the PIN reaches the admin areas below. Until then everything stays
// open, so a new shop is never locked out. The PIN is kept as a hash in the team member's record.
//
// This is a lock for the counter, not a security boundary: the data lives on the device, and someone with the
// browser's developer tools can read it. On Cloudflare, the shop's password still guards the whole app.

export const ADMIN_AREAS = {
	storefront: "Pagina publică",
	settings: "Setări",
	prices: "Prețurile din Catalog",
	money: "Bani, Facturi și Rapoarte",
};

export const PIN_LENGTH = { min: 4, max: 6 };
export const ADMIN_HOURS = 12;

/** The team's active administrators who have a PIN set. */
export const admins = (staff) => staff.filter((s) => s.active !== false && s.admin && s.pinHash);

/** Whether the shop has an administrator, so the admin areas are locked for everyone else. */
export const hasAdmin = (staff) => admins(staff).length > 0;

/** A PIN is 4 to 6 digits; returns an error message, or null when it is fine. */
export function pinProblem(pin, repeat) {
	const text = String(pin ?? "");
	if (!/^\d+$/.test(text) || text.length < PIN_LENGTH.min || text.length > PIN_LENGTH.max) return `PIN-ul are ${PIN_LENGTH.min}–${PIN_LENGTH.max} cifre.`;
	if (/^(\d)\1+$/.test(text) || "0123456789".includes(text) || "9876543210".includes(text)) return "Alege un PIN mai greu de ghicit.";
	if (repeat !== undefined && repeat !== text) return "Cele două PIN-uri nu sunt la fel.";
	return null;
}

/** The PIN's hash, salted with the member's id so two people with the same PIN do not share a hash. */
export async function pinHash(memberId, pin) {
	const bytes = new TextEncoder().encode(`garaj-pin:${memberId}:${pin}`);
	const digest = await crypto.subtle.digest("SHA-256", bytes);
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function pinMatches(member, pin) {
	return Boolean(member?.pinHash) && (await pinHash(member.id, pin)) === member.pinHash;
}

/**
 * Whether this device's session is an administrator's: the member is an admin and typed the PIN within ADMIN_HOURS.
 * `session`: { id, at } saved when the PIN was typed.
 */
export function isAdminSession({ member, session, now }) {
	if (!member?.admin || !member.pinHash || session?.id !== member.id || !session.at) return false;
	return Date.parse(now) - Date.parse(session.at) < ADMIN_HOURS * 3_600_000;
}

/** May this device enter an admin area? Everyone may while the shop has no administrator. */
export function canAccess(area, { staff, member, session, now }) {
	if (!(area in ADMIN_AREAS)) return true;
	if (!hasAdmin(staff)) return true;
	return isAdminSession({ member, session, now });
}
