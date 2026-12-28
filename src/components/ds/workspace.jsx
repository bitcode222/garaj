"use client";

import { useMediaQuery } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { AziPage } from "./azi-page";
import { PageTitle, TextFilters } from "./blocks";
import { PHONE } from "./nav-bar";
import { Page } from "./page";
import styles from "./workspace.module.css";

/** Standard list and utility pages. Phone routes with a separate native-style layout keep their original Page. */
export function WorkspacePage({ className, children, phoneWidth }) {
	const phone = useMediaQuery(PHONE);
	if (phone) return <Page width={phoneWidth} className={className}>{children}</Page>;
	return (
		<AziPage className={styles.workspace}>
			<div className={className}>{children}</div>
		</AziPage>
	);
}

/** Short counts sit beside the title. Longer explanations get the full line below. */
export function WorkspaceHeader({ title, summary, description, children, className }) {
	const phone = useMediaQuery(PHONE);
	if (phone) return <PageTitle title={title} subtitle={description ?? summary} className={className}>{children}</PageTitle>;
	return (
		<header className={cn(styles.header, className)}>
			<h1>{title}</h1>
			{summary && (typeof summary === "string" ? <p>{summary}</p> : summary)}
			{children && <div className={styles.actions}>{children}</div>}
			{description && <p className={styles.description}>{description}</p>}
		</header>
	);
}

/** Underlines select rows. The segmented switch in the heading only changes how they are displayed. */
export function WorkspaceFilters({ search, className, ...props }) {
	return (
		<div className={cn(styles.filters, className)}>
			<TextFilters className={styles.words} {...props} />
			{search && <div className={styles.search}>{search}</div>}
		</div>
	);
}
