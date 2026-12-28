import Foundation
import Testing
@testable import Garaj

struct ShopNameTests {
    private func snapshot(shop: String, seller: String, demo: Bool) -> Backup.Snapshot {
        let invoice: JSONValue = .object(["id": .string("i1"), "number": .number(7),
                                          "snapshot": .object(["seller": .object(["name": .string(seller), "cui": .string("RO1")])])])
        return Backup.Snapshot(collections: [.invoices: [invoice]],
                               meta: ["demo": .bool(demo), "settings": .object(["laborRate": .number(1), "shop": .object(["name": .string(shop)])])])
    }

    private func names(_ s: Backup.Snapshot) -> [String?] {
        [s.meta["settings"]?["shop"]?["name"]?.string, s.collections[.invoices]?.first?["snapshot"]?["seller"]?["name"]?.string]
    }

    @Test func demoShopAndItsInvoicesGetTheNewName() {
        let out = ShopName.current(snapshot(shop: "Garaj Auto Pro", seller: "Garaj Auto Pro SRL", demo: true))
        #expect(names(out) == ["NC Motors", "NC Motors SRL"])
        #expect(out.meta["settings"]?["laborRate"]?.number == 1)
        #expect(out.collections[.invoices]?.first?["number"]?.number == 7)
        #expect(out.collections[.invoices]?.first?["snapshot"]?["seller"]?["cui"]?.string == "RO1")
    }

    @Test func aTypedNameAndRealInvoicesStay() {
        #expect(names(ShopName.current(snapshot(shop: "Atelier Ion", seller: "Garaj Auto Pro SRL", demo: false))) == ["Atelier Ion", "Garaj Auto Pro SRL"])
    }
}
