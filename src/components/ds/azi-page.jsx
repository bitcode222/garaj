import { cn } from "@/lib/utils";
import styles from "./azi-page.module.css";

/** A page in Azi's look: its colours, type and column (docs/DESIGN.md §4). Facturi and Lucrări stand on it. */
export function AziPage({ className, children, ...props }) {
	return (
		<div className={cn(styles.page, className)} {...props}>
			<div className={styles.column}>{children}</div>
		</div>
	);
}
