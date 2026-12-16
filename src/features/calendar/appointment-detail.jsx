"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { FileSearch } from "lucide-react";
import { EmptyState } from "@/components/ds/data";
import { Page, PageHeader } from "@/components/ds/page";
import { SheetAsPage } from "@/components/ds/sheet";
import { DetailPageSkeleton } from "@/components/ds/skeletons";
import { useQueryId } from "@/lib/hooks";
import { useEntity, useIsReady } from "@/lib/store/hooks";
import { appointmentTrail } from "@/lib/trails";
import AppointmentView from "./appointment-view";

/**
 * A booking's own page (`/appointments/detail/?id=`), where it opens while the `sheets` flag is off (src/lib/flags.js):
 * the same booking view as the sheet, in the page. `?panel=` opens a panel in place (reschedule, delay, no_show, cancel).
 */
export function AppointmentDetail() {
	const id = useQueryId();
	const panel = useSearchParams().get("panel");
	const ready = useIsReady();
	const router = useRouter();
	const appointment = useEntity("appointments", id);
	if (!ready) return <DetailPageSkeleton />;
	if (!appointment) {
		return (
			<Page>
				<PageHeader title="Programare" back={{ href: "/appointments/", label: "Programări" }} trail={appointmentTrail(null)} />
				<EmptyState icon={FileSearch} title="Programarea nu există" description="A fost ștearsă sau linkul este greșit." />
			</Page>
		);
	}
	// Back and ✕ return where the booking was opened from; opened from a link, to the list.
	const leave = (open) => {
		if (open) return;
		if (window.history.length > 1) router.back();
		else router.push("/appointments/");
	};
	return (
		<SheetAsPage.Provider value>
			{/* A tablet or desktop: the car page's layout, the trail in its header (appointment-view.jsx BookingPage). */}
			<AppointmentView key={appointment.id} id={appointment.id} panel={panel} open onOpenChange={leave} />
		</SheetAsPage.Provider>
	);
}
