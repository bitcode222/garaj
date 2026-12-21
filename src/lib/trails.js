// The breadcrumb of each record's page (owner, 15 Dec 2026): its list, any step between, then the record.
// A step is a link to a real page (never a side-nav group); the last one is the page itself. The car's trail
// lives in src/domain/vehicle-trail.js, since it narrows the Mașini list by body type, make and model.

import { formatInvoiceNumber } from "@/domain/invoice";
import { fmtWorkOrder } from "@/lib/format";
import { JOBS_LABEL } from "@/lib/labels";

/** Clienți › Persoane fizice | Firme › the customer. The middle step opens the list on that kind. */
export function customerTrail(customer) {
	const list = { label: "Clienți", href: "/customers/" };
	if (!customer) return [list, { label: "Clientul nu există" }];
	const company = customer.type === "company";
	return [list, { label: company ? "Firme" : "Persoane fizice", href: `/customers/?tip=${company ? "company" : "person"}` }, { label: customer.name || "Client" }];
}

/** Lucrări › Lucrarea #1557 (or Devizul #1557 while it waits for approval). */
export function workOrderTrail(order) {
	const list = { label: JOBS_LABEL, href: "/work-orders/" };
	if (!order) return [list, { label: "Lucrarea nu există" }];
	return [list, { label: `${order.status === "estimate" ? "Devizul" : "Lucrarea"} ${fmtWorkOrder(order.number)}` }];
}

/** Facturi › Factura GRJ 0538 (a draft: Ciornă; a credit note: Stornarea …). */
export function invoiceTrail(invoice) {
	const list = { label: "Facturi", href: "/invoices/" };
	if (!invoice) return [list, { label: "Factura nu există" }];
	if (invoice.number == null) return [list, { label: "Ciornă" }];
	return [list, { label: `${invoice.stornoOf ? "Stornarea" : "Factura"} ${formatInvoiceNumber(invoice.series, invoice.number)}` }];
}

/** Agendă › Programări › Programarea #126. */
export function appointmentTrail(appointment) {
	const steps = [{ label: "Agendă", href: "/calendar/" }, { label: "Programări", href: "/appointments/" }];
	if (!appointment) return [...steps, { label: "Programarea nu există" }];
	return [...steps, { label: appointment.number != null ? `Programarea #${appointment.number}` : "Programare" }];
}
