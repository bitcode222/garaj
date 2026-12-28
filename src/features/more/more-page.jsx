"use client";

import Link from "next/link";
import { ChevronRight, LockKeyhole, Bell, CarFront, ChartColumn, FileText, Package, Settings, Users } from "lucide-react";
import { Page } from "@/components/ds/page";
import { WorkspaceHeader, WorkspacePage } from "@/components/ds/workspace";
import { PHONE } from "@/components/ds/nav-bar";
import { NAV } from "@/components/shell/nav";
import { useMediaQuery } from "@/lib/hooks";
import { useAccess } from "@/lib/access";
import { PageTitle } from "@/components/ds/blocks";
import { IosGroup, IosRow } from "@/components/ds/ios";
import { AccountMenu } from "@/components/shell/account-menu";
import { IOS_AREA as AREA } from "@/lib/colors";
import { formatMoney } from "@/lib/format";
import { useCollection, useSettings, useToday } from "@/lib/store/hooks";
import { selectReminders, selectToCollect } from "@/lib/store/selectors";

// Registru, as the iPhone app's (ios-native/Garaj/Views/RegistryView.swift): the collections in three groups, each with
// its area's colour and, where it says something, a value (what is to collect, how many).
const count = (n) => n.toLocaleString("ro-RO");

const SECTIONS = [
	["Oameni și mașini", ["/customers/", "/vehicles/", "/reminders/"]],
	["Atelier", ["/calendar/", "/work-orders/", "/catalog/"]],
	["Bani", ["/invoices/", "/reports/"]],
	["Service", ["/storefront/", "/settings/"]],
];

function Directory({ totals }) {
	const { can } = useAccess();
	return (
		<WorkspacePage>
			<WorkspaceHeader title="Registru" className="mb-6" />
			<div className="grid gap-6 lg:grid-cols-2">
				{SECTIONS.map(([title, paths]) => (
					<section key={title}>
						<h2 className="mb-3 text-[18px]">{title}</h2>
						<ul className="divide-y overflow-hidden rounded-xl border bg-card">
							{paths.map((path) => {
								const { label, icon: Icon, admin } = NAV.find((item) => item.href === path);
								const locked = admin && !can(admin);
								return (
									<li key={path}>
										<Link href={path} className="flex min-h-14 items-center gap-3 px-4 font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2">
											<Icon className="size-4 text-muted-foreground" aria-hidden />
											{label}
											<span className="ml-auto text-[13px] font-medium text-muted-foreground">
												{locked ? <LockKeyhole className="size-4" aria-label="Doar pentru administrator" /> : totals[path]}
											</span>
											<ChevronRight className="size-4 text-muted-foreground" aria-hidden />
										</Link>
									</li>
								);
							})}
						</ul>
					</section>
				))}
			</div>
		</WorkspacePage>
	);
}

export function MorePage() {
	const phone = useMediaQuery(PHONE);
	const today = useToday();
	const settings = useSettings();
	const invoices = useCollection("invoices");
	const payments = useCollection("payments");
	const customers = useCollection("customers");
	const vehicles = useCollection("vehicles");
	const reminders = selectReminders(today, vehicles, customers, invoices, payments, useCollection("workOrders"), useCollection("appointments"), useCollection("contacts"));
	const due = today ? selectToCollect(invoices, payments, today).due : 0;
	if (!phone) {
		return <Directory totals={{
			"/customers/": count(Object.keys(customers).length),
			"/vehicles/": count(Object.keys(vehicles).length),
			"/reminders/": count(reminders.length),
			"/invoices/": due > 0 ? `${formatMoney(due, settings.currency, { decimals: 0 })} de încasat` : null,
		}} />;
	}
	return (
		<Page width="narrow" className="space-y-7">
			{/* The account sits in the nav row: the phone has no top bar, as on the iPhone. */}
			<PageTitle title="Registru" actions={<AccountMenu className="size-11 border-0 bg-transparent" />} />
			<IosGroup title="Bani" subtitle={due > 0 ? "De încasat, pe facturi emise" : undefined}>
				<IosRow href="/invoices/" icon={FileText} color={AREA.facturi} title="Facturi" value={due > 0 ? formatMoney(due, settings.currency, { decimals: 0 }) : undefined} />
				<IosRow href="/reports/" icon={ChartColumn} color={AREA.rapoarte} title="Rapoarte" />
			</IosGroup>
			<IosGroup title="Oameni și mașini">
				<IosRow href="/customers/" icon={Users} color={AREA.clienti} title="Clienți" value={count(Object.keys(customers).length)} />
				<IosRow href="/vehicles/" icon={CarFront} color={AREA.masini} title="Mașini" value={count(Object.keys(vehicles).length)} />
				<IosRow href="/reminders/" icon={Bell} color={AREA.contact} title="De contactat" value={count(reminders.length)} />
			</IosGroup>
			<IosGroup title="Service">
				<IosRow href="/catalog/" icon={Package} color={AREA.catalog} title="Catalog" />
				<IosRow href="/settings/" icon={Settings} color={AREA.setari} title="Setări" />
			</IosGroup>
		</Page>
	);
}
