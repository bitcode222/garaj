"use client";

import Link from "next/link";
import { ExternalLink, Laptop, Smartphone } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Field, Segmented } from "@/components/ds/inputs";
import { WorkspacePage, WorkspaceHeader } from "@/components/ds/workspace";
import { ListPageSkeleton } from "@/components/ds/skeletons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { STOREFRONT_DEFAULTS, STOREFRONT_LIMITS } from "@/domain/storefront";
import { formatMoney } from "@/lib/format";
import { useDraft, useMediaQuery } from "@/lib/hooks";
import { SERVICE_CATEGORIES } from "@/lib/labels";
import { setServicePublic, updateSettings } from "@/lib/store/actions";
import { useCollection, useIsReady, useSettings, useStoreValue } from "@/lib/store/hooks";
import { useWorkerStorefront } from "@/lib/storefront-stats";
import { cn } from "@/lib/utils";

// Pagina publică (owner, 16 Dec 2026: "storefront editable by the admin"): what customers see at /service/, edited in
// the shop's app, which on Cloudflare sits behind the shop's password. The form on the left saves as you type
// (settings.storefront, each service's `public`); the page on the right is the storefront itself in preview mode, fed
// live from this device (src/lib/storefront-preview.js). The Worker gets the same profile on the next sync.

const STOREFRONT = "/service/";
const PREVIEW = "/service/?preview=1#/";
const LAPTOP = 1280;

function Block({ title, description, children }) {
	return (
		<section className="space-y-3 rounded-xl border bg-card p-4 md:p-5">
			<div>
				<h2 className="text-[15px] font-semibold">{title}</h2>
				{description && <p className="text-[12.5px] text-muted-foreground">{description}</p>}
			</div>
			{children}
		</section>
	);
}

/** The page beside the form. "Calculator" is a laptop's width drawn small, because in a narrow frame the page shows its phone
 *  look. */
function Preview({ phone }) {
	const ref = useRef(null);
	const [scale, setScale] = useState(0.5);
	useEffect(() => {
		const watch = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / LAPTOP));
		watch.observe(ref.current);
		return () => watch.disconnect();
	}, []);
	return (
		<div ref={ref} className={cn("flex h-[calc(100dvh-10rem)] min-h-[32rem] overflow-hidden rounded-2xl border bg-muted/40", phone && "justify-center")}>
			<iframe
				title="Previzualizarea paginii publice"
				src={PREVIEW}
				className={cn("shrink-0 bg-background", phone ? "h-full w-[390px] border-x" : "origin-top-left")}
				style={phone ? undefined : { width: LAPTOP, height: `${100 / scale}%`, transform: `scale(${scale})` }}
			/>
		</div>
	);
}

const left = (value, max) => `${(value ?? "").length}/${max}`;

export function StorefrontEditor() {
	const ready = useIsReady();
	const settings = useSettings();
	if (!ready) return <ListPageSkeleton />;
	return <Editor settings={settings} />;
}

function Editor({ settings }) {
	const demo = useStoreValue("demo");
	const services = Object.values(useCollection("services")).sort((a, b) => a.name.localeCompare(b.name, "ro"));
	const [draft, update] = useDraft(settings, (next) => updateSettings(next), 400);
	const [frame, setFrame] = useState("desktop");
	const wide = useMediaQuery("(min-width: 1024px)");
	const live = useWorkerStorefront(!demo);
	const store = { ...STOREFRONT_DEFAULTS, ...draft.storefront };
	const highlights = [...(store.highlights ?? []), "", "", "", ""].slice(0, STOREFRONT_LIMITS.highlights);
	const setStore = (patch) => update((d) => ({ ...d, storefront: { ...d.storefront, ...patch } }));
	const setShop = (patch) => update((d) => ({ ...d, shop: { ...d.shop, ...patch } }));
	const shown = services.filter((service) => service.public !== false).length;
	const status = demo ? "Magazinul demo nu se publică: vezi doar previzualizarea." : live ? "Publicată: modificările ajung pe pagină în câteva secunde." : "Nepublicată aici: pagina se publică pe Cloudflare. Până atunci o vezi ca previzualizare.";

	return (
		<WorkspacePage className="space-y-6">
			<WorkspaceHeader title="Pagina publică" description={status}>
				<Button asChild variant="outline" size="sm">
					<a href={STOREFRONT} target="_blank" rel="noreferrer">
						<ExternalLink /> Deschide pagina
					</a>
				</Button>
			</WorkspaceHeader>
			<div className="grid gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,27rem)_minmax(0,1fr)]">
				<div className="min-w-0 space-y-4">
					<Block title="Textele paginii" description="Primul lucru pe care îl văd clienții.">
						<Field label="Titlu" hint={left(store.headline, STOREFRONT_LIMITS.headline)}>
							{(id) => <Input id={id} value={store.headline} maxLength={STOREFRONT_LIMITS.headline} onChange={(e) => setStore({ headline: e.target.value })} placeholder={STOREFRONT_DEFAULTS.headline} />}
						</Field>
						<Field label="Descriere" hint={left(store.intro, STOREFRONT_LIMITS.intro)}>
							{(id) => <Textarea id={id} rows={3} value={store.intro} maxLength={STOREFRONT_LIMITS.intro} onChange={(e) => setStore({ intro: e.target.value })} placeholder={STOREFRONT_DEFAULTS.intro} />}
						</Field>
						<Field label="Puncte forte" hint="Până la 4, scurte: apar pe prima pagină și la Despre noi.">
							<div className="grid gap-2 sm:grid-cols-2">
								{highlights.map((line, i) => (
									<Input
										key={i}
										aria-label={`Punct forte ${i + 1}`}
										value={line}
										maxLength={STOREFRONT_LIMITS.highlight}
										placeholder={["Garanție 12 luni", "Piese originale", "Diagnoză gratuită", "Mașină la schimb"][i]}
										onChange={(e) => setStore({ highlights: highlights.map((other, j) => (j === i ? e.target.value : other)).filter((text, j, all) => text || all.slice(j + 1).some(Boolean)) })}
									/>
								))}
							</div>
						</Field>
						<Field label="Despre noi" hint={`Opțional · ${left(store.about, STOREFRONT_LIMITS.about)}`}>
							{(id) => <Textarea id={id} rows={4} value={store.about} maxLength={STOREFRONT_LIMITS.about} onChange={(e) => setStore({ about: e.target.value })} placeholder="De când lucrați, ce mărci cunoașteți cel mai bine, ce vă deosebește." />}
						</Field>
					</Block>

					<Block title="Servicii" description={`${shown} din ${services.length} apar pe pagină. Prețurile și duratele vin din Catalog.`}>
						<label className="flex items-center justify-between gap-4">
							<span className="text-sm font-medium">Arată prețurile „de la”</span>
							<Switch checked={store.showPrices !== false} onCheckedChange={(showPrices) => setStore({ showPrices })} aria-label="Arată prețurile" />
						</label>
						<ul className="-mx-4 max-h-80 divide-y overflow-y-auto border-y md:-mx-5">
							{services.map((service) => (
								<li key={service.id}>
									<label className="flex min-h-11 items-center gap-3 px-4 py-2 md:px-5">
										<span className="min-w-0 flex-1">
											<span className={cn("block truncate text-sm", service.public === false && "text-muted-foreground")}>{service.name}</span>
											<span className="block text-xs text-muted-foreground">
												{SERVICE_CATEGORIES[service.category]?.label ?? "Fără categorie"}
												{store.showPrices !== false && service.price ? ` · de la ${formatMoney(service.price, settings.currency, { decimals: 0 })}` : ""}
											</span>
										</span>
										<Switch checked={service.public !== false} onCheckedChange={(on) => setServicePublic(service.id, on)} aria-label={`Arată ${service.name} pe pagină`} />
									</label>
								</li>
							))}
						</ul>
						<Link href="/catalog/" className="text-sm font-medium underline underline-offset-4 md:inline-flex md:min-h-8 md:items-center md:gap-1">
							Schimbă prețurile în Catalog
						</Link>
					</Block>

					<Block title="Contact" description="Același nume și aceeași adresă ca pe facturi.">
						<div className="grid gap-3 sm:grid-cols-2">
							<Field label="Nume" className="sm:col-span-2">{(id) => <Input id={id} value={draft.shop.name} onChange={(e) => setShop({ name: e.target.value })} />}</Field>
							<Field label="Telefon">{(id) => <Input id={id} type="tel" value={draft.shop.phone ?? ""} onChange={(e) => setShop({ phone: e.target.value })} />}</Field>
							<Field label="Localitate">{(id) => <Input id={id} value={draft.shop.city ?? ""} onChange={(e) => setShop({ city: e.target.value })} />}</Field>
							<Field label="Adresă" className="sm:col-span-2">{(id) => <Input id={id} value={draft.shop.address ?? ""} onChange={(e) => setShop({ address: e.target.value })} />}</Field>
						</div>
						<Link href="/settings/#program" className="text-sm font-medium underline underline-offset-4 md:inline-flex md:min-h-8 md:items-center md:gap-1">
							Programul se schimbă în Setări
						</Link>
					</Block>

					<Block title="Contul clienților">
						<label className="flex items-center justify-between gap-4">
							<span>
								<span className="block text-sm font-medium">Arată clienților istoricul</span>
								<span className="block text-xs text-muted-foreground">Vizitele și numerele facturilor apar în contul celor care au programat online.</span>
							</span>
							<Switch checked={Boolean(store.shareHistory)} onCheckedChange={(shareHistory) => setStore({ shareHistory })} aria-label="Arată clienților istoricul" />
						</label>
					</Block>
				</div>

				{wide && (
					<div className="min-w-0 lg:sticky lg:top-20 lg:self-start">
						<div className="mb-2 flex items-center gap-2">
							<span className="text-[13px] font-medium text-muted-foreground">Previzualizare</span>
							<Segmented
								className="ml-auto"
								value={frame}
								onValueChange={setFrame}
								aria-label="Mărimea previzualizării"
								options={[
									{ value: "desktop", label: "Calculator", icon: Laptop },
									{ value: "phone", label: "Telefon", icon: Smartphone },
								]}
							/>
						</div>
						<Preview phone={frame === "phone"} />
					</div>
				)}
			</div>
		</WorkspacePage>
	);
}
