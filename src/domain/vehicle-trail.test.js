import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { vehicleTrail } from "./vehicle-trail.js";

const BODY = { suv: "SUV", break: "Break" };
const bodyLabel = (type) => BODY[type];
const octavia = { make: "Skoda", model: "Octavia", bodyType: "break", plate: "AG29PYG" };
const labels = (v) => vehicleTrail(v, { bodyLabel }).map((s) => s.label);

describe("vehicleTrail", () => {
	test("list › body › make › model › the car's full title, each step the list narrowed so far", () => {
		assert.deepEqual(vehicleTrail(octavia, { bodyLabel }), [
			{ label: "Mașini", href: "/vehicles/" },
			{ label: "Break", href: "/vehicles/?caroserie=break" },
			{ label: "Skoda", href: "/vehicles/?caroserie=break&marca=skoda" },
			{ label: "Octavia", href: "/vehicles/?caroserie=break&marca=skoda&model=skoda/octavia" },
			{ label: "Skoda Octavia AG 29 PYG" },
		]);
	});

	test("a missing body type, make or model is left out, never shown as unknown", () => {
		assert.deepEqual(labels({ ...octavia, bodyType: "" }), ["Mașini", "Skoda", "Octavia", "Skoda Octavia AG 29 PYG"]);
		assert.deepEqual(labels({ ...octavia, model: "" }), ["Mașini", "Break", "Skoda", "Skoda AG 29 PYG"]);
		assert.deepEqual(labels({ plate: "B123ABC" }), ["Mașini", "B 123 ABC"]);
		assert.deepEqual(labels({}), ["Mașini", "Mașină"]);
		assert.deepEqual(labels({ ...octavia, bodyType: "hover" }), ["Mașini", "Skoda", "Octavia", "Skoda Octavia AG 29 PYG"]);
	});

	test("odd model names are safe in the address", () => {
		const trail = vehicleTrail({ make: "Mercedes", model: "Clasa C", plate: "B1XYZ" }, { bodyLabel });
		assert.equal(trail[2].href, "/vehicles/?marca=mercedes-benz&model=mercedes-benz/clasa%20c");
	});

	test("a deleted car or a wrong link", () => {
		assert.deepEqual(vehicleTrail(undefined), [{ label: "Mașini", href: "/vehicles/" }, { label: "Mașina nu există" }]);
	});
});
