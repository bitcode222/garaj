import { Suspense } from "react";
import { VehiclesPage } from "@/features/vehicles/vehicles-page";

export const metadata = { title: "Mașini" };

// Suspense: the list reads its filters from the address (static export).
export default function Page() {
	return (
		<Suspense>
			<VehiclesPage />
		</Suspense>
	);
}
