"use client";

import { Download, Images, List } from "lucide-react";
import { useEffect, useRef } from "react";
import { PageTitle } from "@/components/ds/blocks";
import { PHONE } from "@/components/ds/nav-bar";
import { WorkspaceHeader, WorkspacePage } from "@/components/ds/workspace";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/lib/hooks";
import "./guide.css";

function GuideHeader() {
	const phone = useMediaQuery(PHONE);
	const contents = (
		<Button type="button" variant="outline" className="max-md:min-h-11" id="contents" aria-haspopup="dialog" aria-controls="menu">
			<List /> Cuprins
		</Button>
	);
	const files = (
		<>
			<Button variant="outline" className="max-md:min-h-11" asChild>
				<a href="#programari-online"><Images /> Programări online</a>
			</Button>
			<Button type="button" className="max-md:min-h-11" data-kit><Download /> Brand kit</Button>
		</>
	);

	if (phone) return <PageTitle title="Branding" actions={contents} className="mb-3">{files}</PageTitle>;
	return (
		<div className="sticky top-0 z-20 -mt-3 bg-background py-3">
			<WorkspaceHeader title="Branding">{contents}{files}</WorkspaceHeader>
		</div>
	);
}

// Mount inside WorkspacePage, which swaps its layout at the phone breakpoint.
function InteractiveGuide({ children }) {
	const root = useRef(null);
	useEffect(() => {
		const page = root.current;
		const controller = new AbortController();
		const { signal } = controller;
		import("./app").then(({ mountGuide }) => {
			if (!signal.aborted && page.isConnected) mountGuide(page, signal);
		});
		return () => controller.abort();
	}, []);

	return (
		<div ref={root} className="branding-page">
			<GuideHeader />
			<div className="nc-guide">{children}</div>
		</div>
	);
}

export function BrandingPage({ children }) {
	return (
		<WorkspacePage>
			<InteractiveGuide>{children}</InteractiveGuide>
		</WorkspacePage>
	);
}
