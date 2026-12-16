import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { canAccess, hasAdmin, isAdminSession, pinHash, pinMatches, pinProblem } from "./access.js";

const now = "2026-12-16T12:00:00.000Z";
const hoursAgo = (h) => new Date(Date.parse(now) - h * 3_600_000).toISOString();

describe("access", () => {
	test("no administrator yet: every area is open to everyone", () => {
		const staff = [{ id: "a", active: true }, { id: "b", active: true, admin: true }]; // an admin with no PIN does not count
		assert.equal(hasAdmin(staff), false);
		assert.equal(canAccess("settings", { staff, member: null, now }), true);
	});

	test("with an administrator: only their session reaches the admin areas, other areas stay open", () => {
		const boss = { id: "boss", active: true, admin: true, pinHash: "x" };
		const mech = { id: "mech", active: true };
		const staff = [boss, mech];
		assert.equal(canAccess("money", { staff, member: mech, now }), false);
		assert.equal(canAccess("money", { staff, member: boss, session: null, now }), false, "picked but no PIN typed");
		assert.equal(canAccess("money", { staff, member: boss, session: { id: "boss", at: hoursAgo(1) }, now }), true);
		assert.equal(canAccess("calendar", { staff, member: mech, now }), true);
	});

	test("the PIN wears off after 12 hours, and belongs to the member who typed it", () => {
		const boss = { id: "boss", admin: true, pinHash: "x" };
		assert.equal(isAdminSession({ member: boss, session: { id: "boss", at: hoursAgo(13) }, now }), false);
		assert.equal(isAdminSession({ member: boss, session: { id: "other", at: hoursAgo(1) }, now }), false);
	});

	test("an inactive administrator does not lock the shop", () => {
		assert.equal(hasAdmin([{ id: "a", active: false, admin: true, pinHash: "x" }]), false);
	});

	test("PIN rules", () => {
		assert.match(pinProblem("12"), /4–6/);
		assert.match(pinProblem("12a4"), /4–6/);
		assert.match(pinProblem("1111"), /ghicit/);
		assert.match(pinProblem("1234"), /ghicit/);
		assert.match(pinProblem("4821", "4822"), /la fel/);
		assert.equal(pinProblem("4821", "4821"), null);
	});

	test("the hash depends on the member, and checks the PIN", async () => {
		const hash = await pinHash("boss", "4821");
		assert.notEqual(hash, await pinHash("mech", "4821"));
		assert.equal(await pinMatches({ id: "boss", pinHash: hash }, "4821"), true);
		assert.equal(await pinMatches({ id: "boss", pinHash: hash }, "4822"), false);
		assert.equal(await pinMatches({ id: "boss" }, "4821"), false);
	});
});
