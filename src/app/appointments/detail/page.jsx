import { Suspense } from "react";
import { DetailPageSkeleton } from "@/components/ds/skeletons";
import { AppointmentDetail } from "@/features/calendar/appointment-detail";

export const metadata = { title: "Programare" };

export default function Page() {
	return (
		<Suspense fallback={<DetailPageSkeleton />}>
			<AppointmentDetail />
		</Suspense>
	);
}
