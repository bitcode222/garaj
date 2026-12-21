import { uid } from "@/domain/ids";

// The demo shop's messages (owner, 16 Dec 2026): what Azi's inbox will look like once SMS, WhatsApp and e-mail are
// connected (docs/INBOX.md). Each is tied to a real demo customer, car, booking or job, so its card has something to do.

const minutesAgo = (now, minutes) => new Date(new Date(now).getTime() - minutes * 60_000).toISOString();
const by = (list, keep) => list.find(keep) ?? null;

export function buildDemoMessages({ customers, vehicles, appointments, workOrders, now }) {
	const people = Object.fromEntries(customers.map((c) => [c.id, c]));
	const out = [];
	const add = (minutes, fields) => {
		const at = minutesAgo(now, minutes);
		out.push({ id: uid(), direction: "in", from: "", subject: "", rating: null, readAt: null, handledAt: null, customerId: null, vehicleId: null, appointmentId: null, workOrderId: null, ...fields, receivedAt: at, createdAt: at });
	};
	const upcoming = appointments.filter((a) => a.start > now && a.status === "scheduled" && people[a.customerId]).sort((a, b) => (a.start < b.start ? -1 : 1));
	const booked = upcoming[0];
	if (booked) {
		add(18, { channel: "sms", customerId: booked.customerId, vehicleId: booked.vehicleId, appointmentId: booked.id, text: "Bună ziua, pot veni cu o oră mai târziu la programare? Mulțumesc." });
	}
	const working = by(workOrders, (o) => (o.status === "in_progress" || o.status === "waiting_parts") && people[o.customerId] && o.customerId !== booked?.customerId);
	if (working) {
		add(42, { channel: "whatsapp", customerId: working.customerId, vehicleId: working.vehicleId, workOrderId: working.id, text: "Salut! E gata mașina azi? Aș putea trece după 17:00." });
	}
	const asking = customers.find((c) => c.email && c.id !== booked?.customerId && c.id !== working?.customerId) ?? customers.find((c) => c.id !== booked?.customerId && c.id !== working?.customerId);
	if (asking) {
		const car = vehicles.find((v) => v.customerId === asking.id);
		const name = car ? `${car.make} ${car.model}` : "mașina mea";
		add(95, { channel: "email", customerId: asking.id, vehicleId: car?.id ?? null, from: asking.email || "", subject: `Ofertă plăcuțe de frână ${name}`, text: `Bună ziua,\n\nCât ar costa înlocuirea plăcuțelor și a discurilor față la ${name}? Aș putea veni săptămâna viitoare, oricând după 10.\n\nMulțumesc!` });
	}
	const delivered = by(workOrders, (o) => o.status === "delivered" && people[o.customerId] && ![booked?.customerId, working?.customerId, asking?.id].includes(o.customerId));
	if (delivered) {
		add(160, { channel: "review", customerId: delivered.customerId, vehicleId: delivered.vehicleId, workOrderId: delivered.id, rating: 5, text: "Foarte mulțumit, au terminat în aceeași zi și mi-au explicat tot ce au schimbat. Recomand!" });
	}
	// Someone not in the shop's list yet: a company asking for a quote.
	add(230, { channel: "email", from: "office@transcom-logistic.ro", subject: "Revizie pentru 3 autoutilitare", text: "Bună ziua,\n\nAvem trei Ford Transit (2019–2021) care au nevoie de revizie în ianuarie. Puteți să ne trimiteți o ofertă și când ați avea loc?\n\nCu stimă,\nMihai Ene\nTranscom Logistic SRL" });
	// An earlier one, already answered: history, not in the list.
	if (booked) {
		add(300, { channel: "sms", customerId: booked.customerId, vehicleId: booked.vehicleId, appointmentId: booked.id, text: "Am primit confirmarea, mulțumesc!", readAt: minutesAgo(now, 290), handledAt: minutesAgo(now, 290) });
	}
	return out;
}
