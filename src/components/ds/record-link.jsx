"use client";

import Link from "next/link";
import { detailHref, useOpenDetail } from "@/lib/detail-mode";

/** A link to a record (customer · vehicle · work-order · invoice · appointment): a plain click opens it as every record opens here (a page, or its sheet); ⌘-click keeps its new tab. */
export function RecordLink({ type, id, ...props }) {
	const openDetail = useOpenDetail();
	return (
		<Link
			href={detailHref(type, id)}
			prefetch={false}
			onNavigate={(event) => {
				event.preventDefault();
				openDetail(type, id);
			}}
			{...props}
		/>
	);
}
