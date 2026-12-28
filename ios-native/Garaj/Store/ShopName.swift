import Foundation

/// The shop's old names and invoice series, replaced when the data is read (src/lib/store/store.js, brought): "NC Motors" since 25 Dec 2026.
/// A name somebody typed stays. Only the demo's invoices are renamed, never real ones.
enum ShopName {
    private static let names = [
        "Garajul meu": "NC Motors",
        "Garaj Auto Pro": "NC Motors",
        "Garaj Auto Pro SRL": "NC Motors SRL",
        "programari@garaj-demo.ro": "programari@ncmotors.example",
    ]

    static func current(_ snapshot: Backup.Snapshot) -> Backup.Snapshot {
        var out = snapshot
        var settings = out.meta["settings"]?.object ?? [:]
        if let shop = settings["shop"]?.object { settings["shop"] = .object(renamed(shop)) }
        let invoicing = InvoiceSeries.moved(settings["invoicing"]?.object ?? [:])
        settings["invoicing"] = .object(invoicing)
        out.meta["settings"] = .object(settings)
        let series = ShopSettings(settings).series
        var demo = false
        if case .bool(true)? = out.meta["demo"] { demo = true }
        out.collections[.invoices] = out.collections[.invoices]?.map { record in
            guard var invoice = record.object else { return record }
            invoice = InvoiceSeries.draft(invoice, series: series)
            if demo, var document = invoice["snapshot"]?.object, let seller = document["seller"]?.object {
                document["seller"] = .object(renamed(seller))
                invoice["snapshot"] = .object(document)
            }
            return .object(invoice)
        }
        return out
    }

    private static func renamed(_ shop: JSONObject) -> JSONObject {
        var out = shop
        for key in ["name", "legalName", "brand", "email"] {
            if let old = shop[key]?.string, let new = names[old] { out[key] = .string(new) }
        }
        return out
    }
}
