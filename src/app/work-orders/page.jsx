import { Suspense } from "react";
import { WorkOrdersPage } from "@/features/work-orders/work-orders-page";
import { WorkOrdersSkeleton } from "@/features/work-orders/work-orders-skeleton";

export const metadata = { title: "Lucrări" };

// The history and what is chosen are in the address (?view=…), read with useSearchParams: Suspense for the static export.
export default function Page() {
	return (
		<Suspense fallback={<WorkOrdersSkeleton />}>
			<WorkOrdersPage />
		</Suspense>
	);
}
