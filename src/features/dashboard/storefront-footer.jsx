"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import { CarFront, Check, ChevronRight, RotateCw } from "lucide-react";
import { StatusDot } from "@/components/ds/blocks";
import { Button } from "@/components/ui/button";
import { LIMITS, LINES, firstScreenSeconds, isHomeAddress, speedState, storefrontChecks } from "@/domain/storefront-health";
import { STATE } from "@/lib/colors";
import { fmtDate, fmtNumber, fmtTime, plural } from "@/lib/format";
import { useCollection, useSettings, useStoreValue } from "@/lib/store/hooks";
import { useStorefrontMeasure } from "@/lib/storefront-measure";
import { previewProfile } from "@/lib/storefront-preview";
import { homeHtml, homeView } from "../../../public/service/home.js";
import { REVIEWS } from "../../../public/service/reviews.js";
import { headTags, pageDescription, pageTitle, sitemapXml, structuredData } from "../../../public/service/seo.js";
import styles from "./storefront-footer.module.css";

// The footer of Azi (owner, 1 Jan 2027: "something more informative, like seo stuff, and speed"): how the public page looks
// in Google, how long a customer waits for its first screen, and what is left to do, the most important first. Everything is
// read from the page itself (docs/STOREFRONT.md, "How the page does, on Azi"); what nobody measured is not shown.

const EDIT = "/storefront/";
/** Seconds along the road: where Google calls a page slow. */
const ROAD = LIMITS.slow;

const size = (bytes) => (bytes >= 1024 * 1024 ? `${fmtNumber(bytes / 1024 / 1024, 1)} MB` : `${fmtNumber(bytes / 1024)} KB`);
const signs = (text) => plural(text.length, "semn", "semne");

// Each check's words: `good` once it is in place, otherwise what to do and why.
const WORDS = {
	public: { good: () => "Publicată pe internet", todo: () => ["Publică pagina", "Nu e pe internet încă, deci Google nu o arată."] },
	contact: {
		good: () => "Telefon și adresă",
		todo: ({ demo }) => (demo ? ["Pune telefonul și adresa reale", "Exact cum sunt în Profilul Google Business."] : ["Completează datele de contact", "Telefon, adresă și program, ca în Google Business."]),
		href: EDIT,
	},
	reviews: { good: () => "Recenzii reale", todo: () => ["Adaugă recenzii reale", "Cele de acum sunt exemple, clienții nu le văd."] },
	pages: { good: () => "O pagină pe serviciu", todo: ({ services }) => ["Dă fiecărui serviciu pagina lui", `Google vede o adresă pentru ${plural(services, "serviciu", "servicii")}.`] },
	steady: { good: () => "Stă pe loc la încărcare", todo: () => ["Oprește saltul de la încărcare", "Textul se mută după ce apare pe ecran."] },
	speed: { good: () => "Rapidă pe telefon", todo: ({ heaviest }) => ["Fă pagina mai ușoară pe telefon", `Cel mai mult cântărește ${heaviest.name}: ${size(heaviest.bytes)}.`] },
	about: { good: () => "Textul „Despre noi”", todo: () => ["Scrie „Despre noi”", "Câteva fraze despre atelier și oameni."], href: EDIT },
	title: { good: ({ title }) => `Titlu, ${signs(title)}`, todo: ({ title }) => ["Scurtează numele din titlu", `Are ${signs(title)}, iar Google arată cam ${LIMITS.title}.`], href: EDIT },
	description: { good: ({ description }) => `Descriere, ${signs(description)}`, todo: ({ description }) => ["Scurtează descrierea", `Are ${signs(description)}, iar Google arată cam ${LIMITS.description}.`] },
	heading: { good: () => "Un singur titlu mare", todo: () => ["Lasă un singur titlu mare", "Google ia din el despre ce e pagina."] },
	pictures: { good: () => "Poze cu descriere", todo: () => ["Descrie pozele", "Google și cititoarele de ecran nu văd poza, doar textul ei."] },
	services: { good: () => "Servicii citite de Google", todo: () => ["Arată serviciile pe pagină", "Fără ele, Google nu știe ce lucrezi."], href: EDIT },
	card: { good: () => "Link cu poză pe WhatsApp", todo: () => ["Pune poză la link", "Pe WhatsApp și Facebook linkul apare fără ea."] },
	address: { good: () => "Hartă a site-ului", todo: () => ["Dă-i lui Google harta site-ului", "Din ea află ce pagini sunt."] },
	fits: { good: () => "Încape pe telefon", todo: () => ["Fă pagina să încapă pe telefon", "Acum se mișcă în lateral."] },
};

const SPEED = { ok: "Bine", wait: "Peste limită", late: "Prea mult" };

/** The page as Google shows it in a search, in Google's own colours. */
function GoogleResult({ name, address, title, description }) {
	return (
		<div className={styles.result}>
			<div className={styles.site}>
				{/* eslint-disable-next-line @next/next/no-img-element */}
				<img src="/service/brand/icon.svg" alt="" width="28" height="28" />
				<p>
					{name}
					<span>{address}</span>
				</p>
			</div>
			<p className={styles.title}>{title}</p>
			<p className={styles.text}>{description}</p>
		</div>
	);
}

/** One customer's wait: the car drives for as long as they do, past Google's limit when the page is over it. */
function Lane({ who, line, seconds }) {
	const state = seconds != null && speedState(seconds);
	return (
		<li className={styles.lane}>
			<p>
				<span>
					{who} <small>{line}</small>
				</span>
				{state && <StatusDot color={STATE[state]}>{SPEED[state]}</StatusDot>}
				<strong className="azi-figure">{seconds == null ? "–" : `${fmtNumber(seconds, 1)} s`}</strong>
			</p>
			<span className={styles.road} style={seconds == null ? undefined : { "--at": Math.min(seconds / ROAD, 1), "--time": `${seconds}s` }} aria-hidden>
				<CarFront />
			</span>
		</li>
	);
}

function Speed({ result, failed }) {
	const seconds = (device) => result && firstScreenSeconds(result[device].bytes, LINES[device]);
	return (
		<section className={styles.part}>
			<h3>Viteză</h3>
			<p className={styles.lead}>{failed ? "Pagina nu s-a deschis, deci nu am ce măsura" : "Cât așteaptă un client primul ecran"}</p>
			<ul key={result?.at} className={styles.lanes} style={{ "--limit": LIMITS.screen / ROAD }}>
				<Lane who="Telefon" line="4G slab" seconds={seconds("phone")} />
				<Lane who="Calculator" line="cablu" seconds={seconds("computer")} />
				<li className={styles.limit}>limita Google, {fmtNumber(LIMITS.screen, 1)} s</li>
			</ul>
			<dl className={styles.facts}>
				{[
					["Primul ecran, pe telefon", result && size(result.phone.bytes)],
					["Primul ecran, pe calculator", result && size(result.computer.bytes)],
					["Cel mai greu pe telefon", result && `${result.phone.heaviest.name}, ${size(result.phone.heaviest.bytes)}`],
				].map(([label, value]) => (
					<div key={label}>
						<dt>{label}</dt>
						<dd>{value ?? "–"}</dd>
					</div>
				))}
			</dl>
		</section>
	);
}

function Todo({ items, context }) {
	return (
		<ol className={styles.todo}>
			{items.map(({ id }) => {
				const { todo, href } = WORDS[id];
				const [what, why] = todo(context);
				const text = (
					<span>
						<strong>{what}</strong>
						<span>{why}</span>
					</span>
				);
				return (
					<li key={id}>
						{href ? (
							<Link href={href}>
								{text}
								<ChevronRight aria-hidden />
							</Link>
						) : (
							text
						)}
					</li>
				);
			})}
		</ol>
	);
}

/** `gutter`: the classes of the page's own column, so the footer's edges meet the sections above. */
export function StorefrontFooter({ today, gutter }) {
	const ref = useRef(null);
	const settings = useSettings();
	const services = useCollection("services");
	const bays = useCollection("bays");
	const demo = useStoreValue("demo");
	const { result, busy, failed, start, again } = useStorefrontMeasure();
	useEffect(() => {
		const observer = new IntersectionObserver(
			([entry]) => {
				if (!entry.isIntersecting) return;
				observer.disconnect();
				start();
			},
			{ threshold: 0.3 },
		);
		observer.observe(ref.current);
		return () => observer.disconnect();
	}, [start]);

	// What the Worker would send for the shop as it is now (the same code, public/service/).
	const page = useMemo(() => {
		const view = homeView(previewProfile({ settings, services, bays }));
		const { origin } = window.location;
		return { view, title: pageTitle(view), description: pageDescription(view), html: homeHtml(view), head: headTags(view, origin), sitemap: sitemapXml(origin), data: structuredData(view, `${origin}/service/`) };
	}, [settings, services, bays]);

	// The published page's own words; the demo shop is never published, so a page here is another shop's.
	const sent = demo ? null : result?.phone.sent;
	const title = sent?.title ?? page.title;
	const description = sent?.description ?? page.description;
	const published = demo ? false : result ? Boolean(sent) && !isHomeAddress(window.location.hostname) : null;
	const checks = storefrontChecks({
		...page,
		title,
		description,
		demo,
		sampleReviews: REVIEWS.sample,
		published,
		screen: result && firstScreenSeconds(result.phone.bytes, LINES.phone),
		jump: result && result.phone.jump != null ? Math.max(result.phone.jump, result.computer.jump ?? 0) : null,
		fits: result?.phone.fits ?? null,
	});
	const good = checks.filter(({ ok }) => ok);
	const left = checks.filter(({ ok }) => !ok);
	const context = { demo, title, description, services: page.view.services.length, heaviest: result?.phone.heaviest };
	const measuredOn = result && (result.day === today ? "azi" : fmtDate(result.day, "d MMMM"));

	return (
		<footer ref={ref} className={`azi-type ${styles.footer}`} aria-label="Pagina publică în Google">
			<div className={gutter}>
				<header className={styles.head}>
					<h2>{published ? "Google poate citi pagina publică" : published === false ? "Google nu vede încă pagina publică" : "Pagina publică în Google"}</h2>
					<p>
						{good.length} din {checks.length} sunt în regulă
					</p>
				</header>
				<div className={styles.parts}>
					<section className={styles.part}>
						<h3>În Google</h3>
						<p className={styles.lead}>Așa apare când o caută cineva</p>
						<GoogleResult name={page.view.shop.name} address={`${published ? window.location.host : "domeniul tău"} › service`} title={title} description={description} />
						<ul className={styles.good} style={{ "--ok": STATE.ok }}>
							{good.map(({ id }) => (
								<li key={id}>
									<Check aria-hidden />
									{WORDS[id].good(context)}
								</li>
							))}
						</ul>
					</section>
					<Speed result={result} failed={failed} />
					<section className={styles.part}>
						<h3>De făcut</h3>
						<p className={styles.lead}>{left.length ? "Începe de sus, contează cel mai mult" : "Nimic deocamdată"}</p>
						<Todo items={left} context={context} />
					</section>
				</div>
				<div className={styles.end}>
					<p>
						{result ? `Măsurată ${measuredOn} la ${fmtTime(result.at)} pe acest calculator; timpii sunt socotiți cu vitezele din testul Google (1,6 și 10 Mb/s).` : failed ? "Nu s-a putut măsura." : "Se măsoară pe acest calculator…"}
					</p>
					<Button variant="ghost" size="sm" onClick={again} disabled={busy}>
						<RotateCw className={busy ? "motion-safe:animate-spin" : undefined} aria-hidden /> {busy ? "Se măsoară…" : "Măsoară din nou"}
					</Button>
				</div>
			</div>
		</footer>
	);
}
