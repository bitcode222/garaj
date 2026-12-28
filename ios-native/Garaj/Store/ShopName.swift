import Foundation

/// The shop's old names, replaced when the data is read (src/lib/store/store.js, renamed): "NC Motors" since 25 Dec 2026.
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
        if var settings = out.meta["settings"]?.object, let shop = settings["shop"]?.object {
            settings["shop"] = .object(renamed(shop))
            out.meta["settings"] = .object(settings)
        }
        if case .bool(true)? = out.meta["demo"] {
            out.collections[.invoices] = out.collections[.invoices]?.map { record in
                guard var invoice = record.object, var document = invoice["snapshot"]?.object,
                      let seller = document["seller"]?.object else { return record }
                document["seller"] = .object(renamed(seller))
                invoice["snapshot"] = .object(document)
                return .object(invoice)
            }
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
