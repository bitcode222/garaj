"use client";

import { useCallback, useSyncExternalStore } from "react";
import { admins, canAccess, hasAdmin, isAdminSession, pinMatches } from "@/domain/access";
import { useLocalPreference } from "@/lib/hooks";
import { useCollection } from "@/lib/store/hooks";

// The device's side of domain/access.js: which administrator typed their PIN here and when ("id|instant" in
// localStorage), and the one PIN dialog the whole app opens (AdminPinDialog in the shell).

export const ADMIN_SESSION_KEY = "garaj.admin";
// The account is the team member working at this device: who is at the counter. Administrators prove it with a PIN.
export const ACCOUNT_KEY = "garaj.account";

/** The active team member the device is set to, or null when nobody is chosen (or the chosen one was removed or deactivated). */
export function useAccount() {
	const staff = useCollection("staff");
	const [id, setId] = useLocalPreference(ACCOUNT_KEY, "");
	const member = id && staff[id]?.active ? staff[id] : null;
	return { member, staff, setId };
}

const parseSession = (text) => {
	const [id, at] = String(text ?? "").split("|");
	return id && at ? { id, at } : null;
};

// ── the PIN dialog's request: who asked and what for ──
let request = null;
const listeners = new Set();
const emit = () => listeners.forEach((listener) => listener());

/** Opens the PIN dialog. `memberId`: the administrator picked in the account menu, if any; `area`: what it unlocks. */
export function requestAdmin({ memberId = null, area = null } = {}) {
	request = { memberId, area, at: Date.now() };
	emit();
}
export function closeAdminRequest() {
	request = null;
	emit();
}
export const useAdminRequest = () =>
	useSyncExternalStore(
		(listener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		() => request,
		() => null,
	);

/**
 * { member, staff, team, locked, admin, can(area), signIn(member, pin), signOut() }. `locked`: the shop has an
 * administrator; `admin`: this device's session is one.
 */
export function useAccess() {
	const { member, staff, setId } = useAccount();
	const [sessionText, setSession] = useLocalPreference(ADMIN_SESSION_KEY, "");
	const team = Object.values(staff);
	const session = parseSession(sessionText);
	const now = new Date().toISOString();
	const admin = isAdminSession({ member, session, now });
	const can = (area) => canAccess(area, { staff: team, member, session, now });
	const signIn = useCallback(
		async (who, pin) => {
			if (!(await pinMatches(who, pin))) return false;
			setId(who.id);
			setSession(`${who.id}|${new Date().toISOString()}`);
			return true;
		},
		[setId, setSession],
	);
	const signOut = useCallback(() => setSession(""), [setSession]);
	return { member, staff, team, admins: admins(team), locked: hasAdmin(team), admin, can, signIn, signOut, setId };
}

