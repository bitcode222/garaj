import { AziPage } from "@/components/ds/azi-page";
import { PhoneNavBar } from "@/components/ds/nav-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { JOBS_LABEL } from "@/lib/labels";
import styles from "./work-orders.module.css";

/** Lucrări while it loads: the page's head, its words and a row of covers, so nothing moves when the cars arrive. */
export function WorkOrdersSkeleton() {
	return (
		<>
			<PhoneNavBar title={JOBS_LABEL} collapsed actions={null} />
			<AziPage className={styles.page} aria-busy="true">
				<div className={styles.head}>
					<Skeleton className="h-7 w-72 max-md:h-5 max-md:w-40" />
				</div>
				<div className={styles.words}>
					<Skeleton className="my-3.5 h-3.5 w-90" />
				</div>
				<div className={styles.stage}>
					<div className={styles.stageHead}>
						<Skeleton className="h-6 w-56" />
					</div>
					<div className={styles.shelf}>
						{[0, 1, 2, 3].map((i) => (
							<Skeleton key={i} className="h-[372px] rounded-[14px]" />
						))}
					</div>
				</div>
			</AziPage>
		</>
	);
}
