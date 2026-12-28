import { Suspense } from "react";
import { ListPageSkeleton } from "@/components/ds/skeletons";
import { ReportsPage } from "@/features/reports/reports-page";

export const metadata = { title: "Rapoarte" };

export default function Page() {
	return (
		<Suspense fallback={<ListPageSkeleton stats />}>
			<ReportsPage />
		</Suspense>
	);
}
