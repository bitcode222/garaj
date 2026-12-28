import Foundation

/// Port of src/domain/invoice-series.js: the series is NCM since 28 Dec 2026, it was GRJ. What is not issued yet goes to
/// the new series, which starts its own numbers; an issued invoice keeps its own.
enum InvoiceSeries {
    private static let old = "GRJ"
    static let current = "NCM"

    /// Once: `seriesMoved` is saved with the settings, so a shop that types GRJ again keeps it.
    static func moved(_ invoicing: JSONObject) -> JSONObject {
        if case .bool(true)? = invoicing["seriesMoved"] { return invoicing }
        var out = invoicing
        if out["series"]?.string == old { out["series"] = .string(current) }
        out["seriesMoved"] = .bool(true)
        return out
    }

    /// A draft made under the old series takes the shop's current one.
    static func draft(_ invoice: JSONObject, series: String) -> JSONObject {
        guard invoice["status"]?.string == "draft", invoice["number"]?.number == nil,
              invoice["series"]?.string == old, !series.isEmpty else { return invoice }
        var out = invoice
        out["series"] = .string(series)
        return out
    }
}
