// The NC Motors brand as data: everything the guide shows, copies and packs comes from here (docs/BRANDING.md).

export const VERSION = "1.0";

// ── the logo ───────────────────────────────────────────────────────────────
// A logo is the settings it has in the NC logo studio; geometry.js, the studio's own file, draws it from them. FIRST,
// SLANTED and START are the studio's: what "Copy settings" gives are the differences from one of the three.
export const FIRST = {
	stroke: 30, slant: 10, nInner: 50, diag: 102, bend: 18, nEnd: 100, nFoot: 0, nDrop: 0, nTilt: 0, nRound: false, nIn: 0,
	gap: 12, linkH: 20, linkY: 0, linkR: 5,
	cForm: "letter", lock: true, cStroke: 30, cBack: 30, sameH: true, cHeight: 100, cWidth: 90, cUpper: 0, cLower: 0, cBackRound: 100,
	inside: "hexagon", inFlat: true, inMouth: 100, inWide: 100, inPoint: 11.5, inSoft: 0, inUp: true, cOuter: 50, cInner: 50, cCut: 0, cEdge: 0, cUnder: 0,
	twin: false, lOuter: 50, lInner: 50, lCut: 0, lEdge: 0, lUnder: 0,
	hTilt: 0, hLean: true, hLock: false, hOpen: 47.5, hBack: 41, hInside: "round", hRound: 58, hFlat: false, hSoft: 20,
	hUp: 0, hFull: 92, hNose: 4, hTip: 60, hLow: 0, hTwin: true, kFull: 92, kNose: 4, kTip: 60,
	wGap: 20, track: 65, wSlant: true,
};
const SLANTED = {
	...FIRST, stroke: 33.5, slant: 9, nInner: 30, diag: 92, bend: 34, nEnd: 0, gap: 3, linkH: 33,
	cForm: "wrench", lock: false, cStroke: 33.5, cBack: 32, cUpper: -4, cLower: -4, inSoft: 47, inUp: false, cOuter: 100, cInner: 0, cEdge: 22.5, twin: true,
	wGap: 5.5, track: -4,
};
const TILTED_N = { ...SLANTED, slant: 0, nTilt: 8.5 }; // upright, only the first stroke of the N leans
// The same with the last stroke of the N shorter and round, a longer bridge and a closer opening: the choice of 25 Dec 2026.
const ROUNDED = { ...TILTED_N, nEnd: 50, nDrop: 12, gap: 9, hOpen: 40, hBack: 37.5, hRound: 81 };
const START = { ...ROUNDED, nEnd: 10, linkH: 28.5, track: 28 }; // the N's end squarer, a lower bridge, MOTORS spaced wider
export const LOGOS = { actual: START }; // the owner's choice of 31 Dec 2026; the older mockups still show the one of 24 Dec
/** What the studio's settings are the differences from, by the version in the copied text. */
const FROM = { 1: FIRST, 2: { ...SLANTED, hTilt: 13 }, 3: SLANTED, 4: { ...TILTED_N, nTilt: 7 }, 5: TILTED_N, 6: ROUNDED, 7: START };

/** The settings in a text copied from the studio, or null when it has none. */
export function readSettings(text) {
	let given;
	try {
		given = JSON.parse(text.match(/\{[\s\S]*\}/)[0]);
	} catch {
		return null;
	}
	const from = FROM[text.match(/\(v(\d+)\)/)?.[1] ?? 1] ?? START;
	const fits = Object.keys(from).filter((key) => typeof given[key] === typeof from[key]);
	if (!fits.length && Object.keys(given).length) return null;
	return { ...from, ...Object.fromEntries(fits.map((key) => [key, given[key]])) };
}

// ── colours ────────────────────────────────────────────────────────────────
// print: how the CMYK values look on paper, worked out with macOS's generic CMYK profile. share: out of 100.
export const COLORS = [
	{ id: "orange", name: "Portocaliu NC", hex: "#FF5809", cmyk: [0, 78, 100, 0], print: "#E0582A", share: 45, use: "Fundaluri mari, logo, butoane. După el ne recunoști." },
	{ id: "asphalt", name: "Asfalt", hex: "#17181A", cmyk: [60, 50, 50, 90], print: "#141514", share: 25, use: "Text, fundaluri închise, numele de sub logo pe hârtie." },
	{ id: "paper", name: "Hârtie", hex: "#F7F4EE", cmyk: [2, 3, 6, 0], print: "#FAF4E9", share: 18, use: "Fundal pentru documente și ecrane." },
	{ id: "apricot", name: "Caisă", hex: "#FF9361", cmyk: [0, 52, 62, 0], print: "#E98C65", share: 4, use: "Fundal cald, când portocaliul plin ar fi prea mult." },
	{ id: "peach", name: "Piersică", hex: "#FFD9BF", cmyk: [0, 17, 23, 0], print: "#F8D4B8", share: 3, use: "Fundal pentru sfaturi și mesaje." },
	{ id: "steel", name: "Oțel", hex: "#C2C5C9", cmyk: [23, 17, 16, 0], print: "#BEC0BE", share: 3, use: "Linii, piulițe și text mic pe negru." },
	{ id: "burnt", name: "Portocaliu ars", hex: "#C94300", cmyk: [12, 85, 100, 3], print: "#C0462B", share: 1, use: "Butonul portocaliu când e apăsat." },
	{ id: "oxide", name: "Oxid", hex: "#A93100", cmyk: [20, 90, 100, 15], print: "#9E3729", share: 1, use: "Text și linkuri pe hârtie." },
];
export const hex = Object.fromEntries(COLORS.map((color) => [color.id, color.hex]));

export const rgbOf = (code) => [1, 3, 5].map((at) => parseInt(code.slice(at, at + 2), 16));
const light = (code) => {
	const [r, g, b] = rgbOf(code).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG contrast between two colours, 1 to 21. */
export function contrast(a, b) {
	const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
	return (high + 0.05) / (low + 0.05);
}

// ── icons: 24 px, a 1.75 px line, round ends ───────────────────────────────
export const ICONS = [
	["programare", "Programare", '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4m9-4v4M3 10h18m-12 5.5 2 2 4.5-4.5"/>'],
	["diagnoza", "Diagnoză", '<rect x="2" y="4" width="20" height="14" rx="3"/><path d="M5 12h3l2.5-4 3 6 2-4 1 2H19M8 21h8M12 18v3"/>'],
	["mecanica", "Mecanică", '<path d="M20.9 8a6 6 0 0 1-7.8 6.4L7 20.5a2.5 2.5 0 0 1-3.5-3.6l6.1-6.1A6 6 0 0 1 16 3l-3.3 3.3.9 3.1 3.2.9 4.1-2.3Z"/>'],
	["ulei", "Schimb de ulei", '<path d="M5 14.5C5 10 10 5 12 2c2 3 7 8 7 12.5a7 7 0 0 1-14 0Zm4 0a3 3 0 0 0 3 3"/>'],
	["frane", "Frâne", '<circle cx="12" cy="12" r="7"/><path d="M4.6 4.4a10.6 10.6 0 0 0 0 15.2m14.8 0a10.6 10.6 0 0 0 0-15.2M12 8.6V13m0 2.4v.1"/>'],
	["anvelopa", "Anvelope", '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><path d="M12 9v.1M9 12h.1m5.9 0h-.1M12 15v-.1"/>'],
	["baterie", "Baterie", '<rect x="2" y="7" width="20" height="13" rx="2.3"/><path d="M5 7V4h4v3m6 0V4h4v3M5.5 13.5h4m-2-2v4m7-2h4"/>'],
	["deviz", "Deviz", '<path d="M5 2.5h14v19l-3.5-2-3.5 2-3.5-2-3.5 2Zm4 5h6M9 11h6m-6 3.5h3"/>'],
	["durata", "Durată", '<circle cx="12" cy="12" r="9.5"/><path d="M12 6.5V12l4 2.5"/>'],
	["masina", "Mașină", '<path d="M3 18h18v-5l-2-3-1.6-4.1A1.5 1.5 0 0 0 16 5H8a1.5 1.5 0 0 0-1.4.9L5 10l-2 3v5Zm2 0v2m14-2v2M5 10h14m-14 0L2 9m17 1 3-1M6 14l2 .5m10-.5-2 .5"/>'],
	["locatie", "Locație", '<path d="M20 10c0 5-5 9.5-8 12-3-2.5-8-7-8-12a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>'],
	["predare", "Predare", '<path d="M16 3a5.8 5.8 0 1 1-2.7 11L11 16.3H8.5v2.5H6V21H3v-4.5l7.4-7.4A5.8 5.8 0 0 1 16 3Z"/><circle cx="17" cy="7.5" r="1.1"/>'],
];
export const iconSvg = (body, size = 24) =>
	`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

// ── voice ──────────────────────────────────────────────────────────────────
export const VOICE = [
	["Piesă uzată", "Se recomandă înlocuirea elementelor de fricțiune.", "Plăcuțele mai țin cam 3.000 km. Le schimbăm acum sau la revizie?"],
	["Problemă nouă", "Au fost constatate defecțiuni suplimentare.", "Am găsit încă o problemă. Îți trimitem poza și prețul."],
	["Mașina e gata", "Vă informăm că vehiculul dvs. poate fi ridicat.", "Mașina e gata. Te așteptăm până la 18:00."],
	["Întârziere", "Ne cerem scuze pentru eventualele neplăceri create.", "Nu ajungem azi. O terminăm mâine până la prânz."],
	["Preț", "Costurile finale pot suferi modificări.", "Costă 640 de lei, cu tot cu manoperă. Dacă se schimbă ceva, te întrebăm înainte."],
];

// ── photos ─────────────────────────────────────────────────────────────────
// Campaign artwork has its own ready-to-use JPEG and double-resolution PNG.
export const CAMPAIGNS = {
	"revizie-mini": ["Tu alegi ora. Noi facem revizia.", 815, 1151, "O șoferiță primește confirmarea programării la volanul unui MINI portocaliu"],
	"programari-online": ["Programări online", 1890, 1267, "O femeie își verifică telefonul pe o stradă din centrul vechi, lângă un calendar desenat de mână"],
};

// id: [title, width, height, what it shows, author]. The logo was added to real photos; the ones without an author are 3D.
export const PHOTOS = {
	"breloc": ["Breloc", 1376, 1600, "Breloc metalic cu simbolul NC, lângă o cheie de mașină, pe o masă portocalie"],
	"carti-de-vizita": ["Cărți de vizită", 1600, 1200, "Teanc de cărți de vizită negre, cu muchia portocalie"],
	"factura": ["Factură", 1280, 1600, "Factură NC Motors pe un suport cu clemă, cu un pix și o bujie alături"],
	"pungi": ["Pungi", 1280, 1600, "Două pungi de hârtie cu logo, una portocalie și una neagră"],
	"cutii": ["Cutii", 1600, 1333, "Cutii de carton cu logo, lângă un disc de frână uzat"],
	"placute": ["Plăcuțe de perete", 1600, 1126, "Trei plăcuțe cu logo, în trei mărimi, pe un perete portocaliu"],
	"bareta": ["Baretă pentru chei", 1185, 1600, "Baretă neagră din piele cu logo, prinsă de un inel de chei"],
	"aplicatia": ["Pe telefon", 1600, 1600, "Pictograma NC Motors pe ecranul unui telefon"],
	"card-client": ["Card de client", 1600, 1045, "O mână ține un card negru cu simbolul NC", "Giorgio Trovato"],
	"butoi": ["Butoi", 1280, 1600, "Butoaie portocalii și negre, cu logo și cu numele lucrărilor"],
	"schimb-de-ulei": ["Schimb de ulei", 1600, 1067, "Un mecanic toarnă ulei dintr-un bidon NC Motors", "Dextar Studio"],
	"piese-vechi": ["Piesele vechi", 1600, 1067, "Portbagaj cu cutii și saci NC Motors, cu piesele schimbate", "Andreas Conrad"],
	"gata-de-plecare": ["Gata de plecare", 1600, 1067, "BMW X4 parcat, cu cutiile NC Motors lângă roată", "David Moffatt"],
	"duba": ["Duba", 1600, 1067, "Dubă portocalie cu alb, cu logo mare pe lateral", "Mathias Reding"],
	"atelier": ["Atelier", 1600, 1067, "Mașină pe elevator, cu logo-ul mare pe perete", "SL Autowerkes"],
	"fatada": ["Fațada", 1600, 1067, "Litere volumetrice NC Motors deasupra unei uși portocalii de atelier", "Neil Daftary"],
	"noaptea": ["Noaptea", 1600, 1288, "Intrarea în service noaptea, cu firma luminată", "Birk Enwald"],
	"jacheta": ["Jacheta", 1600, 1067, "Un mecanic, din spate, cu logo-ul mare pe jachetă", "Cemrecan Yurtman"],
	"anvelope": ["Schimb de anvelope", 1600, 1067, "Mâini cu mănuși pe o anvelopă, cu ecusonul NC Motors pe mânecă", "Jimmy Nilsson Masth"],
	"dulap-de-scule": ["Dulap de scule", 1600, 1067, "Dulap de scule cu logo și clești cu mânere portocalii", "Tekton"],
	"filtru-de-ulei": ["Filtru de ulei", 1600, 1067, "Filtru de ulei montat, cu eticheta NC Motors", "Erik Mclean"],
	"suport-de-numar": ["Suport de număr", 1280, 1600, "Suport de număr de înmatriculare cu NC Motors pe margine", "Vadim Yefremov"],
	"receptie": ["Recepție", 1600, 1067, "Birou de recepție din beton, cu logo-ul pe peretele din spate", "Performance Medicine"],
	"cheie-auto": ["Cheia mașinii", 1600, 1280, "O mână ține o cheie de mașină în husă portocalie", "Thai Nguyen"],
	"intrare": ["Intrarea", 1280, 1600, "Intrarea în service, cu logo-ul deasupra ușii", "Jakob Rosen"],
	"sacosa": ["Sacoșă", 1280, 1600, "Sacoșă portocalie din pânză, cu logo negru", "Mediamodifier"],
	"carte-in-mana": ["Carte de vizită", 1600, 1280, "O carte de vizită portocalie trece dintr-o mână în alta", "Taylor Cole"],
	"afis-sibiu": ["Afiș în stație", 1280, 1600, "Afiș NC Motors cu un acoperiș din Sibiu, într-o stație, noaptea", "Patrick Robert Doyle și BRADLEY"],
};
export const MODELS_3D = [
	["Electronic Car Key", "neeb17"],
	["Free Key Download (2 of 3)", "aclund3"],
	["Door key", "SusanKing"],
	["Spark Plug", "mr.barbados"],
];

// ── files made for the kit ─────────────────────────────────────────────────
const list = (cmyk) => cmyk.join(" ");
export const FILES = {
	"nc-colors.css": () => `/* NC Motors ${VERSION} */\n:root {\n${COLORS.map((c) => `\t--nc-${c.id}: ${c.hex}; /* ${c.name}, CMYK ${list(c.cmyk)} */`).join("\n")}\n}\n`,
	"nc-colors.json": () => `${JSON.stringify(Object.fromEntries(COLORS.map((c) => [c.id, { name: c.name, hex: c.hex, rgb: rgbOf(c.hex), cmyk: c.cmyk }])), null, "\t")}\n`,
	"nc-colors.gpl": () => `GIMP Palette\nName: NC Motors\nColumns: 4\n#\n${COLORS.map((c) => `${rgbOf(c.hex).map((v) => String(v).padStart(3)).join(" ")}\t${c.name}`).join("\n")}\n`,
	"nc-colors.ase": () => {
		// Adobe Swatch Exchange, for Illustrator, Photoshop and InDesign.
		const bytes = [];
		const u16 = (n) => bytes.push((n >> 8) & 255, n & 255);
		const u32 = (n) => (u16(n >>> 16), u16(n & 65535));
		const chars = (s) => bytes.push(...[...s].map((c) => c.charCodeAt(0)));
		chars("ASEF");
		u16(1);
		u16(0);
		u32(COLORS.length);
		for (const color of COLORS) {
			u16(1);
			u32(2 + (color.name.length + 1) * 2 + 4 + 12 + 2);
			u16(color.name.length + 1);
			for (const c of `${color.name}\0`) u16(c.charCodeAt(0));
			chars("RGB ");
			for (const v of rgbOf(color.hex)) bytes.push(...new Uint8Array(new Float32Array([v / 255]).buffer).reverse());
			u16(2);
		}
		return new Uint8Array(bytes);
	},
};
