// A car's place in the Mașini list (owner, 15 Dec 2026): Mașini › body type › make › model › the car.
// Each step but the last is the list narrowed by every step before it (src/domain/vehicle-filters.js), one value
// per step: `/vehicles/?caroserie=break&marca=skoda&model=skoda/octavia`. A missing body type, make or model is
// left out, never shown as "unknown".

import { emptyFilters, filterKey, listHref } from "./vehicle-filters.js";
import { formatPlate, vehicleName } from "./vehicle.js";

/**
 * The steps from the list to a car: [{ label, href }], the last one the car itself (no href).
 * `bodyLabel(type)` names a body type; `base` is the list's address.
 */
export function vehicleTrail(vehicle, { bodyLabel = (type) => type, base = "/vehicles/" } = {}) {
	const steps = [{ label: "Mașini", href: base }];
	if (!vehicle) return [...steps, { label: "Mașina nu există" }];
	const f = emptyFilters();
	const body = vehicle.bodyType && bodyLabel(vehicle.bodyType);
	if (body) {
		f.caroserie = [vehicle.bodyType];
		steps.push({ label: body, href: listHref(base, f) });
	}
	const make = String(vehicle.make ?? "").trim();
	if (make) {
		f.marca = [filterKey(make, "marca")];
		steps.push({ label: make, href: listHref(base, f) });
	}
	const model = String(vehicle.model ?? "").trim();
	if (model && make) {
		f.model = [`${filterKey(make, "marca")}/${filterKey(model)}`];
		steps.push({ label: model, href: listHref(base, f) });
	}
	// The car: its full title (owner, 15 Dec 2026), as "Skoda Octavia AG 29 PYG".
	const plate = vehicle.plate ? formatPlate(vehicle.plate) : "";
	steps.push({ label: [vehicleName(vehicle), plate].filter(Boolean).join(" ") || "Mașină" });
	return steps;
}
