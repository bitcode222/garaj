import Foundation
import Testing
@testable import Garaj

/// The same cases as src/domain/invoice-series.test.js.
struct InvoiceSeriesTests {
    @Test func movesOnceAndTypedAgainStays() {
        var moved = InvoiceSeries.moved(["series": .string("GRJ")])
        #expect(moved["series"]?.string == "NCM")
        moved["series"] = .string("GRJ")
        #expect(InvoiceSeries.moved(moved)["series"]?.string == "GRJ")
        #expect(InvoiceSeries.moved(["series": .string("ABC")])["series"]?.string == "ABC")
    }

    @Test func draftsFollowIssuedStay() {
        func series(_ status: String, _ number: JSONValue) -> String? {
            InvoiceSeries.draft(["status": .string(status), "number": number, "series": .string("GRJ")], series: "NCM")["series"]?.string
        }
        #expect(series("draft", .null) == "NCM")
        #expect(series("issued", .number(7)) == "GRJ")
        #expect(series("cancelled", .number(7)) == "GRJ")
    }
}
