// Local Worker sample and fresh localhost preview.
export const DEMO_PROFILE = {
	shop: { name: "Garaj Auto Pro", phone: "+40722000111", address: "Str. Atelierului 12", city: "Cluj-Napoca" },
	hours: { open: "08:00", close: "18:00", days: [1, 2, 3, 4, 5, 6] },
	capacity: 3,
	services: [
		{ id: "demo-oil", name: "Schimb ulei și filtre", category: "Întreținere", minutes: 60, priceFrom: 18000 },
		{ id: "demo-brakes", name: "Plăcuțe de frână", category: "Frâne", minutes: 90, priceFrom: 22000 },
		{ id: "demo-discs", name: "Discuri și plăcuțe", category: "Frâne", minutes: 120, priceFrom: 42000 },
		{ id: "demo-fluid", name: "Schimb lichid de frână", category: "Frâne", minutes: 45, priceFrom: 13000 },
		{ id: "demo-check", name: "Diagnoză computerizată", category: "Diagnoză", minutes: 30, priceFrom: 12000 },
		{ id: "demo-itp", name: "Verificare înainte de ITP", category: "Întreținere", minutes: 60, priceFrom: 15000 },
		{ id: "demo-revision", name: "Revizie completă", category: "Întreținere", minutes: 120, priceFrom: 38000 },
		{ id: "demo-ac", name: "Încărcare climă", category: "Climatizare", minutes: 60, priceFrom: 25000 },
		{ id: "demo-tires", name: "Schimb anvelope", category: "Roți", minutes: 60, priceFrom: 16000 },
		{ id: "demo-alignment", name: "Geometrie roți", category: "Roți", minutes: 60, priceFrom: 17000 },
		{ id: "demo-timing", name: "Kit distribuție și pompă apă", category: "Motor", minutes: 240, priceFrom: 90000 },
		{ id: "demo-plugs", name: "Schimb bujii", category: "Motor", minutes: 45, priceFrom: 11000 },
		{ id: "demo-shocks", name: "Amortizoare față", category: "Suspensie", minutes: 150, priceFrom: 38000 },
		{ id: "demo-battery", name: "Verificare și schimb baterie", category: "Electrică", minutes: 30, priceFrom: 8000 },
	],
};
