import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { activeCount, clearFilter, emptyFilters, filterKey, filterOptions, listHref, matchesListFilters, onlyFilter, parseListFilters, suggestFilters, toggleFilter } from "./vehicle-filters.js";

const cars = [
	{ id: "1", make: "Skoda", model: "Octavia", bodyType: "break", fuel: "diesel", year: 2018, customerId: "a" },
	{ id: "2", make: "Škoda", model: "Fabia", bodyType: "hatchback", fuel: "petrol", year: 2012, customerId: "b" },
	{ id: "3", make: "VW", model: "Golf", bodyType: "hatchback", fuel: "diesel", year: 2020, customerId: "a" },
	{ id: "4", make: "Volkswagen", model: "Passat", bodyType: "break", fuel: "diesel", year: 2016, customerId: "c" },
	{ id: "5", make: "Dacia", model: "Duster", bodyType: "", fuel: "", year: null, customerId: "c" },
];
const pick = (f) => cars.filter((c) => matchesListFilters(c, f)).map((c) => c.id);
const parse = (q) => parseListFilters(new URLSearchParams(q));

describe("parse and address", () => {
	test("several values per step, folded, makes' short names resolved", () => {
		const f = parse("caroserie=suv,break&marca=Škoda,VW&model=skoda/Octavia&combustibil=diesel&an=2015-2020&proprietar=a");
		assert.deepEqual(f, { caroserie: ["suv", "break"], marca: ["skoda", "volkswagen"], model: ["skoda/octavia"], combustibil: ["diesel"], an: { from: 2015, to: 2020 }, proprietar: ["a"] });
		assert.equal(activeCount(f), 8);
	});

	test("an address round-trips, keys in one order", () => {
		const q = "caroserie=break&marca=skoda,volkswagen&model=skoda/octavia&an=2015-2020";
		assert.equal(listHref("/vehicles/", parse(q)), `/vehicles/?${q}`);
		assert.equal(listHref("/vehicles/", emptyFilters()), "/vehicles/");
	});

	test("years: one year, open ends, reversed, nonsense", () => {
		assert.deepEqual(parse("an=2018").an, { from: 2018, to: 2018 });
		assert.deepEqual(parse("an=2015-").an, { from: 2015, to: null });
		assert.deepEqual(parse("an=-2015").an, { from: null, to: 2015 });
		assert.deepEqual(parse("an=2020-2015").an, { from: 2015, to: 2020 });
		assert.equal(parse("an=abc").an, null);
		assert.equal(listHref("/v/", parse("an=2018")), "/v/?an=2018");
	});

	test("an older link with a bare model means that model of any make", () => {
		assert.deepEqual(parse("model=octavia").model, ["*/octavia"]);
		assert.deepEqual(pick(parse("model=octavia")), ["1"]);
	});
});

describe("matching", () => {
	test("values in a step are OR, steps are AND", () => {
		assert.deepEqual(pick(parse("marca=skoda,vw")), ["1", "2", "3", "4"]);
		assert.deepEqual(pick(parse("marca=skoda,vw&caroserie=break")), ["1", "4"]);
	});

	test("a model narrows its own make only", () => {
		assert.deepEqual(pick(parse("marca=skoda,volkswagen&model=skoda/octavia")), ["1", "3", "4"]);
	});

	test("cars with no body type or fuel can be found as 'none'", () => {
		assert.deepEqual(pick(parse("caroserie=none")), ["5"]);
		assert.deepEqual(pick(parse("combustibil=none")), ["5"]);
	});

	test("years leave out cars with no year; owners", () => {
		assert.deepEqual(pick(parse("an=2015-2018")), ["1", "4"]);
		assert.deepEqual(pick(parse("proprietar=a,c")), ["1", "3", "4", "5"]);
	});
});

describe("changing filters", () => {
	test("dropping a make drops its models, keeps the others'", () => {
		const f = parse("marca=skoda,volkswagen&model=skoda/octavia,volkswagen/golf");
		assert.deepEqual(toggleFilter(f, "marca", "skoda").model, ["volkswagen/golf"]);
		assert.deepEqual(toggleFilter(f, "marca", "dacia").marca, ["skoda", "volkswagen", "dacia"]);
	});

	test("only one make keeps its models; clearing makes clears models", () => {
		const f = parse("marca=skoda,volkswagen&model=skoda/octavia,volkswagen/golf");
		assert.deepEqual(onlyFilter(f, "marca", "skoda"), { ...f, marca: ["skoda"], model: ["skoda/octavia"] });
		assert.deepEqual(clearFilter(f, "marca"), { ...f, marca: [], model: [] });
		assert.equal(clearFilter(parse("an=2018"), "an").an, null);
	});
});

describe("options and suggestions", () => {
	test("a step's counts leave its own filter out; empty options come last; 'none' last of all", () => {
		const f = parse("caroserie=break");
		const makes = filterOptions(cars, f, "marca", (value, v) => v.make);
		assert.deepEqual(makes.map((o) => [o.value, o.count]), [["skoda", 1], ["volkswagen", 1], ["dacia", 0]]);
		const bodies = filterOptions(cars, f, "caroserie");
		assert.deepEqual(bodies.map((o) => [o.value, o.count]), [["break", 2], ["hatchback", 2], ["none", 1]]);
	});

	test("models are listed for the picked makes only", () => {
		const models = filterOptions(cars, parse("marca=skoda"), "model", (value, v) => v.model);
		assert.deepEqual(models.map((o) => o.value), ["skoda/fabia", "skoda/octavia"]);
		assert.equal(models[0].make, "skoda");
	});

	test("smart search: the start of a word, 2 letters or more, nothing already picked", () => {
		const options = { marca: filterOptions(cars, emptyFilters(), "marca", (value, v) => v.make), model: filterOptions(cars, emptyFilters(), "model", (value, v) => v.model) };
		assert.deepEqual(suggestFilters("sk", options, emptyFilters()).map((s) => [s.key, s.value]), [["marca", "skoda"]]);
		assert.deepEqual(suggestFilters("s", options, emptyFilters()), []);
		assert.deepEqual(suggestFilters("sk", options, parse("marca=skoda")), []);
		assert.deepEqual(suggestFilters("oct", options, emptyFilters()).map((s) => s.value), ["skoda/octavia"]);
	});

	test("filter keys", () => {
		assert.equal(filterKey(" Mercedes  Benz ", "marca"), "mercedes-benz");
	});
});
