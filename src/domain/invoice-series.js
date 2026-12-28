// The shop's invoice series is NCM since 28 Dec 2026 (owner); it was GRJ. Data saved before that is brought to it when it
// is read: what is not issued yet goes to the new series, which starts its own numbers; an issued invoice keeps its own.
const OLD = "GRJ";
export const SERIES = "NCM";

/**
 * The invoicing settings with the new series, once. `seriesMoved` is saved with them from then on, so a shop that types
 * GRJ again keeps it.
 */
export function withNewSeries(invoicing) {
	if (invoicing.seriesMoved) return invoicing;
	return { ...invoicing, series: invoicing.series === OLD ? SERIES : invoicing.series, seriesMoved: true };
}

/** A draft has no number yet, so one made under the old series takes the shop's current one. */
export function draftSeries(invoice, series) {
	return invoice.status === "draft" && invoice.number == null && invoice.series === OLD && series ? { ...invoice, series } : invoice;
}
