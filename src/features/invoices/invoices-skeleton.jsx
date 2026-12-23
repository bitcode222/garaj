import { PhoneNavBar } from "@/components/ds/nav-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import styles from "./invoices.module.css";

const DETAIL = {
	owed: "mt-4.5 h-[123px] max-md:mt-2.5 max-md:h-16 md:pointer-coarse:h-[195px]",
	billed: styles.bars,
	collected: "mt-4.5 h-[123px] max-md:hidden",
};

/** Facturi while it loads: grey bars in the page's own boxes, so nothing moves when the data arrives. */
export function InvoicesSkeleton() {
	return (
		<>
			<PhoneNavBar title="Facturi" collapsed actions={null} />
			<div className={styles.page} aria-busy="true">
				<div className={styles.column}>
					<div className={styles.head}>
						<Skeleton className="h-7 w-60" />
					</div>
					<div className={styles.money}>
						{Object.entries(DETAIL).map(([block, detail]) => (
							<div key={block} className={cn(styles.block, styles[block])}>
								<div className={styles.caption}>
									<Skeleton className="h-3.5 w-32" />
								</div>
								<div className={styles.figure}>
									<Skeleton className="my-[0.15em] h-[0.9em] w-32" />
								</div>
								<div className={cn(styles.note, block === "owed" && "max-md:self-end")}>
									<Skeleton className="h-3 w-36" />
								</div>
								<Skeleton className={detail} />
							</div>
						))}
					</div>
					<div className={styles.register}>
						<div className={styles.rail}>
							<Skeleton className={cn(styles.search, "h-9 pointer-coarse:h-11")} />
							<Skeleton className="h-79 max-[860px]:mb-5 max-[860px]:h-11 max-md:mb-1.5" />
						</div>
						<div className={styles.panel}>
							<div className={styles.heading}>
								<Skeleton className="h-7 w-64" />
							</div>
							<div className={styles.columns} />
							<Skeleton className="h-[34rem] rounded-[14px]" />
						</div>
					</div>
				</div>
			</div>
		</>
	);
}
