import { Suspense } from "react";
import { InvoicesPage } from "@/features/invoices/invoices-page";
import { InvoicesSkeleton } from "@/features/invoices/invoices-skeleton";

export const metadata = { title: "Facturi" };

// What is chosen is in the address (?view=…), read with useSearchParams: Suspense for the static export.
export default function Page() {
	return (
		<Suspense fallback={<InvoicesSkeleton />}>
			<InvoicesPage />
		</Suspense>
	);
}
