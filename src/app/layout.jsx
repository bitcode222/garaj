import { Geist_Mono, Inter, Manrope } from "next/font/google";
import { AppShell } from "@/components/shell/app-shell";
import { Providers } from "@/components/shell/providers";
import "./globals.css";

// latin-ext carries ă, ș, ț.
const inter = Inter({
	variable: "--font-inter",
	subsets: ["latin", "latin-ext"],
	display: "swap",
});

// The type of Azi (the owner's pick, 21 Nov 2026), Facturi and the sidebar, so of every page.
const manrope = Manrope({
	variable: "--font-manrope",
	subsets: ["latin", "latin-ext"],
	display: "swap",
});

const geistMono = Geist_Mono({
	variable: "--font-geist-mono",
	subsets: ["latin", "latin-ext"],
	display: "swap",
	preload: false,
});

export const metadata = {
	title: { default: "NC Motors", template: "%s · NC Motors" },
	description: "Programări, lucrări, facturi și clienți — tot service-ul auto într-un singur loc.",
	applicationName: "NC Motors",
	appleWebApp: { capable: true, title: "NC Motors", statusBarStyle: "default" },
	icons: {
		// The browser's tab: the shop's logo (src/app/icon.svg). Said here, because Next.js links no icon file by itself once
		// `icons` is set. Not under 768 px: the phone stays as it is (docs/PHONE-LATER.md).
		icon: [{ url: "/icon.svg", type: "image/svg+xml", media: "(min-width: 768px)" }],
		// The home-screen icon on an iPhone: the orange G in glass (owner, 15 Dec 2026), as the iPhone app's.
		apple: "/apple-touch-icon.png",
	},
	formatDetection: { telephone: false, email: false, address: false },
};

export const viewport = {
	width: "device-width",
	initialScale: 1,
	viewportFit: "cover",
	// An installed app, not a page: no pinch-zoom or zoom-out, which also keeps a
	// stray overflowing element from shrinking the whole UI.
	minimumScale: 1,
	maximumScale: 1,
	userScalable: false,
	themeColor: [
		{ media: "(prefers-color-scheme: light)", color: "#f7f7f8" },
		{ media: "(prefers-color-scheme: dark)", color: "#0f0f11" },
	],
};

// <body suppressHydrationWarning>: browser extensions (e.g. ColorZilla's cz-shortcut-listen)
// add attributes to <body> before React hydrates, which is harmless.
export default function RootLayout({ children }) {
	return (
		<html lang="ro" suppressHydrationWarning>
			<body suppressHydrationWarning className={`${inter.variable} ${manrope.variable} ${geistMono.variable} font-sans antialiased`}>
				<Providers>
					<AppShell>{children}</AppShell>
				</Providers>
			</body>
		</html>
	);
}
