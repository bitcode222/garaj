import { Suspense } from "react";
import { ListPageSkeleton } from "@/components/ds/skeletons";
import { RemindersPage } from "@/features/reminders/reminders-page";

export const metadata = { title: "De contactat" };

export default function Page() {
	return (
		<Suspense fallback={<ListPageSkeleton />}>
			<RemindersPage />
		</Suspense>
	);
}
