import { cn } from "@/lib/utils";

// A record's own page (owner, 12–15 Dec 2026), first on the car's page, then the job's and the booking's:
// a header in the car's solid colour with the breadcrumb on top; three columns on a desktop: the make's logo; the
// title, buttons, tabs and the tab's content; from xl a narrow column beside the tab's content (below the colour)
// for only what needs doing: alerts and what is under way. Below xl that column falls under the tab's content.

export const RECORD_WIDTH = "mx-auto w-full max-w-[62rem]";
export const RECORD_COLUMNS = "md:grid md:grid-cols-[72px_minmax(0,1fr)] md:gap-x-8 xl:grid-cols-[72px_minmax(0,1fr)_240px]";

/** The props that put a CarHeader on the record's columns: `<CarHeader {...RECORD_HEAD} … />`. */
export const RECORD_HEAD = {
	className: "mb-6",
	contentClassName: RECORD_WIDTH,
	rowClassName: cn("flex flex-col gap-5 md:items-center", RECORD_COLUMNS),
	logoSize: 72,
	solid: true,
};

/**
 * Under the header: `tabs` (a PageTabs), the tab's content (`children`), and `aside` (cards) in the right column.
 * The Page around it takes `width="wide"` and `className="max-w-none"` so the colour runs the full width.
 */
export function RecordBody({ tabs, tabLabel, aside, asideLabel = "De urmărit", children }) {
	return (
		<div className={cn(RECORD_WIDTH, RECORD_COLUMNS, "space-y-6 md:space-y-0 md:gap-y-6")}>
			<div className="-mt-2 min-w-0 md:col-start-2">{tabs}</div>
			<div role="tabpanel" aria-label={tabLabel} className="min-w-0 space-y-6 md:col-start-2">
				{children}
			</div>
			{aside && (
				<aside aria-label={asideLabel} className="grid min-w-0 items-start gap-6 md:col-start-2 md:grid-cols-2 xl:col-start-3 xl:row-start-2 xl:grid-cols-1">
					{aside}
				</aside>
			)}
		</div>
	);
}
