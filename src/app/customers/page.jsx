import { Suspense } from "react";
import { ListPageSkeleton } from "@/components/ds/skeletons";
import { CustomersPage } from "@/features/customers/customers-page";

export const metadata = { title: "Clienți" };

// Suspense: the list reads `?tip=` from the address (static export).
export default function Page() {
	return (
		<Suspense fallback={<ListPageSkeleton />}>
			<CustomersPage />
		</Suspense>
	);
}
