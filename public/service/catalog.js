// What the storefront knows about a service from its name: the photo, and the words on its page.
// The public API returns Romanian category labels, including custom ones.
export const normalize = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/**
 * One entry per kind of work, the first match wins, so the narrow names stand before the wide ones ("lichid de frână"
 * before "frână"). `lead`: one line; `steps`: what the work usually includes; `signs`: when a car needs it. The shop's
 * own names, prices and durations always come from its catalog.
 */
const KINDS = [
	{ id: "ambreiaj", match: /ambreiaj|cutie|transmisi/, photo: "distributie", lead: "Ambreiaj nou, montat cu tot ce se schimbă odată cu el.", steps: ["Coborâm cutia de viteze", "Schimbăm discul, placa și rulmentul", "Verificăm volanta", "Facem o probă pe drum"], signs: ["Ambreiajul patinează în pantă", "Pedala prinde foarte sus", "Vitezele intră greu"] },
	{ id: "dpf", match: /\bdpf\b|particule/, photo: "itp", lead: "Curățăm filtrul de particule ca motorul să respire din nou.", steps: ["Citim gradul de încărcare al filtrului", "Curățăm filtrul", "Verificăm senzorii de presiune", "Ștergem erorile rămase"], signs: ["S-a aprins martorul filtrului de particule", "Mașina nu mai trage", "Faci mai ales drumuri scurte, prin oraș"] },
	{ id: "evacuare", match: /evacuare|esapament|toba|catalizator/, photo: "itp", lead: "O evacuare etanșă, fără zgomot și fără miros în habitaclu.", steps: ["Ridicăm mașina și căutăm scurgerile", "Reparăm sau schimbăm partea afectată", "Verificăm suporturile și garniturile", "Ascultăm motorul la cald"], signs: ["Mașina se aude mai tare ca înainte", "Simți miros de gaze", "Ceva vibrează sub podea"] },
	{ id: "igienizare", match: /igieniz|polen|habitaclu/, photo: "clima", lead: "Aer curat la guri, fără miros.", steps: ["Curățăm evaporatorul și canalele de aer", "Verificăm filtrul de habitaclu", "Aerisim instalația", "Verificăm mirosul la guri"], signs: ["Clima miroase când o pornești", "Geamurile se aburesc des", "Ai în mașină copii sau persoane alergice"] },
	{ id: "clima", match: /clima|freon|\bac\b|aer conditionat/, photo: "clima", lead: "Verificăm instalația și o umplem la cantitatea potrivită.", steps: ["Recuperăm agentul rămas", "Căutăm scurgeri cu instalația în vid", "Încărcăm agent după fișa mașinii", "Măsurăm temperatura la guri"], signs: ["Aerul iese doar răcoros, nu rece", "Geamurile se dezaburesc greu", "N-ai mai încărcat-o de câțiva ani"] },
	{ id: "revizie", match: /revizi/, photo: "revizie", lead: "Tot ce ține de întreținerea periodică, într-o singură vizită.", steps: ["Schimbăm uleiul și filtrele", "Verificăm frânele, suspensia și direcția", "Completăm lichidele", "Verificăm luminile și anvelopele"], signs: ["A trecut un an de la ultima revizie", "Pleci la drum lung", "Ai cumpărat mașina de curând"] },
	{ id: "lichid", match: /lichid.*fran/, photo: "lichid", lead: "Lichid nou în tot circuitul, fără bule de aer.", steps: ["Verificăm lichidul vechi", "Schimbăm lichidul la toate roțile", "Aerisim circuitul", "Verificăm furtunurile"], signs: ["Au trecut doi ani de la ultimul schimb", "Pedala e moale", "Urmează un drum lung la munte"] },
	{ id: "discuri", match: /disc/, photo: "discuri", lead: "Discuri și plăcuțe noi, montate împreună.", steps: ["Demontăm discurile și plăcuțele vechi", "Curățăm butucii și etrierii", "Montăm setul nou", "Facem o probă de frânare"], signs: ["Volanul tremură când frânezi", "Discul are un prag pe margine", "Plăcuțele noi au început iar să scârțâie"] },
	{ id: "frane", match: /fran|placut|etrier/, photo: "frane", lead: "Plăcuțe noi, cu discurile verificate pe loc.", steps: ["Demontăm roțile și curățăm etrierii", "Montăm plăcuțele noi", "Măsurăm grosimea discurilor", "Facem o probă de frânare"], signs: ["Se aude un scârțâit la frânare", "Pedala coboară mai mult ca de obicei", "S-a aprins martorul de frână"] },
	{ id: "itp", match: /\bitp\b|inspecti/, photo: "itp", lead: "Găsim din timp ce te-ar putea întoarce din drum.", steps: ["Verificăm frânele, direcția și suspensia", "Verificăm luminile", "Căutăm scurgeri și jocuri sub mașină", "Îți spunem ce trebuie rezolvat înainte de ITP"], signs: ["ITP-ul expiră în următoarele două luni", "Mașina a picat inspecția", "Nu știi când a fost verificată ultima dată"] },
	{ id: "rulment", match: /rulment/, photo: "amortizoare", lead: "Fără huruit și fără joc la roată.", steps: ["Demontăm roata și butucul", "Schimbăm rulmentul", "Verificăm jocul și senzorul ABS", "Facem o probă pe drum"], signs: ["Se aude un huruit care crește cu viteza", "Zgomotul se schimbă în viraje", "Roata are joc când o miști"] },
	{ id: "directie", match: /capete? de bara|directi|biel?let|bucs|pivot/, photo: "amortizoare", lead: "O direcție precisă, fără jocuri și ciocănituri.", steps: ["Căutăm jocurile cu mașina ridicată", "Schimbăm piesele uzate", "Strângem la cuplul cerut", "Îți spunem dacă trebuie refăcută geometria"], signs: ["Se aude un ciocănit la gropi", "Volanul are joc", "Mașina plutește la viteză"] },
	{ id: "geometrie", match: /geometri|convergen/, photo: "geometrie", lead: "Roțile reglate după valorile producătorului.", steps: ["Verificăm jocurile din direcție", "Măsurăm unghiurile roților", "Reglăm ce iese din valori", "Verificăm poziția volanului pe drum"], signs: ["Mașina trage într-o parte", "Anvelopele se tocesc inegal", "Ai prins o groapă zdravănă"] },
	{ id: "echilibrare", match: /echilibr/, photo: "roti", lead: "Roți echilibrate, volan liniștit.", steps: ["Curățăm jantele", "Măsurăm fiecare roată pe aparat", "Punem greutățile lipsă", "Verificăm presiunea"], signs: ["Volanul vibrează la drum", "Ai schimbat anvelopele de curând", "S-a dezlipit o greutate"] },
	{ id: "roti", match: /anvelop|cauciuc|\broti\b|\broata\b|\bjant/, photo: "roti", lead: "Anvelope montate, echilibrate și gata de drum.", steps: ["Demontăm și montăm anvelopele", "Echilibrăm fiecare roată", "Verificăm supapele și presiunea", "Strângem prezoanele la cuplu"], signs: ["Vine sezonul rece sau cel cald", "Profilul e aproape de limită", "Volanul vibrează la drum"] },
	{ id: "diagnoza", match: /diagno|eroare|erori|martor/, photo: "diagnoza", lead: "Citim erorile și îți spunem ce înseamnă, pe înțeles.", steps: ["Citim calculatoarele mașinii", "Verificăm valorile cu motorul pornit", "Căutăm cauza, nu doar codul", "Îți explicăm ce e urgent și ce poate aștepta"], signs: ["S-a aprins un martor în bord", "Mașina trage mai greu sau consumă mai mult", "Vrei să cumperi o mașină la mâna a doua"] },
	{ id: "distributie", match: /distribut|pompa.*apa/, photo: "distributie", lead: "Distribuția și pompa de apă, rezolvate într-o singură intervenție.", steps: ["Blocăm motorul în reper", "Schimbăm cureaua și rolele", "Schimbăm pompa de apă și antigelul", "Verificăm sincronizarea"], signs: ["Ai ajuns la kilometrajul din cartea service", "Au trecut cinci sau șase ani", "Nu știi dacă a fost schimbată"] },
	{ id: "bujii", match: /buji/, photo: "bujii", lead: "Porniri ușoare și mers rotund.", steps: ["Scoatem și citim bujiile vechi", "Montăm bujii potrivite cu motorul", "Verificăm contactele", "Ascultăm motorul la ralanti"], signs: ["Motorul merge neregulat la ralanti", "Pornește greu dimineața", "Ai ajuns la intervalul din cartea service"] },
	{ id: "amortizoare", match: /amortiz|suspensi|\barc/, photo: "amortizoare", lead: "Mașina stă din nou lipită de drum.", steps: ["Schimbăm amortizoarele", "Verificăm arcurile și flanșele", "Verificăm bucșele și bieletele", "Facem o probă pe drum"], signs: ["Mașina se leagănă după denivelări", "Se vede ulei pe amortizor", "Se aude un ciocănit la gropi"] },
	{ id: "baterie", match: /bateri|acumulator/, photo: "baterie", lead: "Pornire sigură și în diminețile reci.", steps: ["Testăm bateria", "Măsurăm încărcarea alternatorului", "Curățăm bornele", "Montăm bateria nouă, dacă e nevoie"], signs: ["Mașina pornește greu la frig", "Bateria are peste patru ani", "Farurile slăbesc la ralanti"] },
	{ id: "bec", match: /\bbec|\bfar(uri)?\b|lumini/, photo: "revizie", lead: "Vezi și ești văzut, din nou.", steps: ["Schimbăm becul ars", "Verificăm contactele și siguranța", "Verificăm restul luminilor", "Ne uităm la direcția farului"], signs: ["Un far luminează mai slab sau deloc", "Bordul arată un bec ars", "Urmează ITP-ul"] },
	{ id: "ulei", match: /ulei/, photo: "ulei", lead: "Ulei proaspăt și filtru nou, potrivite cu motorul tău.", steps: ["Golim uleiul vechi", "Schimbăm filtrul de ulei", "Punem uleiul cerut de producător", "Verificăm nivelul și scurgerile"], signs: ["Se apropie intervalul din cartea service", "S-a aprins martorul de ulei", "Motorul se aude mai aspru la rece"] },
];

// A category the names above do not cover still gets a photo of that kind of work.
const CATEGORY_PHOTOS = {
	intretinere: "revizie", frane: "frane", motor: "distributie", transmisie: "distributie", diagnoza: "diagnoza",
	electrica: "baterie", roti: "roti", suspensie: "amortizoare", climatizare: "clima", itp: "itp", evacuare: "itp",
};

// One line under each photo, only where the photo shows exactly that work.
const CAPTIONS = {
	ulei: "Nivelul se verifică pe jojă.", clima: "Contează cât de rece e aerul la guri.", frane: "Se lucrează la butuc, cu roata demontată.",
	roti: "Aparatul arată exact unde lipsește greutatea.", diagnoza: "Testerul citește erorile direct din mașină.",
	itp: "Mașina urcă pe elevator, ca să se vadă dedesubt.", discuri: "Un disc ruginit ca acesta se schimbă.",
	lichid: "Întâi ne uităm la vasul de lichid.", geometrie: "Clemele de pe roată măsoară unghiurile.",
	distributie: "Aici lucrează cureaua, rolele și pompa.", bujii: "Bujia veche lângă cea nouă.",
	amortizoare: "Ansamblul arc și amortizor, scos de pe mașină.", baterie: "Bateria se testează înainte de schimb.",
	revizie: "Luăm la rând tot ce e sub capotă.",
};

/** The kind of work behind a service's name, or null for one the page has no words for. */
export function kindOf(service) {
	const label = normalize(service.name);
	return KINDS.find((kind) => kind.match.test(label)) ?? null;
}

/**
 * Whether a service answers what someone typed: null when not, else { sign } with the symptom that led to it ("" when its
 * name, category or line did). Long words match without their ending: "scârțâie" finds "scârțâit".
 */
export function answers(service, text) {
	const words = normalize(text).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2 || /\d/.test(word)).map((word) => (word.length > 5 ? word.slice(0, -2) : word));
	const has = (line) => words.every((word) => normalize(line).includes(word));
	const kind = kindOf(service);
	if (has(`${service.name} ${service.category ?? ""} ${kind?.lead ?? ""}`)) return { sign: "" };
	const sign = kind?.signs.find(has);
	return sign ? { sign } : null;
}

export const photo = (service) => kindOf(service)?.photo ?? CATEGORY_PHOTOS[normalize(service.category || "")] ?? "scule";

export function caption(service) {
	const kind = kindOf(service);
	return kind && kind.id === kind.photo ? CAPTIONS[kind.id] : "";
}

/** The services the home page leads with: different kinds of work first, then the rest in the catalog's order. */
export function featured(services, count = 6) {
	const picks = ["ulei", "diagnoza", "frane", "roti", "clima", "itp", "revizie", "geometrie", "distributie"]
		.map((id) => services.find((service) => kindOf(service)?.id === id))
		.filter(Boolean);
	return [...new Set([...picks, ...services])].slice(0, count);
}

export const DAY_NAMES = ["duminică", "luni", "marți", "miercuri", "joi", "vineri", "sâmbătă"];

export function daysText(days) {
	const ranges = [];
	for (const [index, day] of [1, 2, 3, 4, 5, 6, 0].entries()) {
		if (!days.includes(day)) continue;
		const last = ranges.at(-1);
		if (last && last.end === index - 1) last.end = index;
		else ranges.push({ start: index, end: index });
	}
	const label = (index) => DAY_NAMES[(index + 1) % 7];
	const text = ranges.map(({ start, end }) => start === end ? label(start) : label(start) + " – " + label(end)).join(", ");
	return text ? text[0].toUpperCase() + text.slice(1) : "Închis";
}

// The hours of a day, as the shop's app reads them (src/domain/shop-hours.js, which says what is in `hours`).
const utc = (day) => new Date(`${day}T12:00:00Z`);
export const addDays = (day, count) => new Date(utc(day).getTime() + count * 86_400_000).toISOString().slice(0, 10);

/** The usual hours of a day of the week (0 is Sunday), or null when it is closed. */
export function weekdayHours(weekday, hours) {
	if (!hours.days.includes(weekday)) return null;
	const { open, close } = (hours.week ?? []).find((item) => item.day === weekday) ?? hours;
	return { open, close };
}

/** The special day a date falls in, or null: of two the shorter wins, then the later. */
export function specialOn(day, hours) {
	const length = ({ from, to }) => utc(to) - utc(from);
	return (hours.special ?? []).filter(({ from, to }) => from <= day && day <= to).reduce((best, item) => (!best || length(item) <= length(best) ? item : best), null);
}

/** The hours of a date, or null when the shop is closed. */
export function hoursOn(day, hours) {
	const special = specialOn(day, hours);
	if (special) return special.open ? { open: special.open, close: special.close } : null;
	return weekdayHours(utc(day).getUTCDay(), hours);
}

/** The special days of the next two months, for the lists of hours. */
export const specialSoon = (hours, today) => (hours.special ?? []).filter(({ from, to }) => to >= today && from <= addDays(today, 60));

/** What the door says now, and when that changes. `day` and `clock` ("HH:MM") are the shop's own. */
export function openingText(hours, day, clock) {
	for (let ahead = 0; ahead <= 60; ahead++) {
		const at = addDays(day, ahead);
		const own = hoursOn(at, hours);
		if (!own || !(own.open < own.close) || (!ahead && clock >= own.close)) continue;
		if (!ahead && clock >= own.open) return { open: true, text: `Deschis acum, până la ${own.close}` };
		const weekday = DAY_NAMES[utc(at).getUTCDay()];
		const when = ["azi", "mâine"][ahead] ?? (ahead < 7 ? weekday : `${weekday}, ${utc(at).getUTCDate()}.${at.slice(5, 7)},`);
		return { open: false, text: `Închis acum, deschidem ${when} la ${own.open}` };
	}
	return { open: false, text: "Închis" };
}

/** The shop's title in two sizes: a short first sentence stands alone on the photo, the rest goes under it. */
export function splitHeadline(text) {
	const [, first, rest] = text.match(/^(.{2,18}?)[.!]\s+(.+)$/) ?? [];
	return first ? { big: first, small: rest } : { big: text, small: "" };
}
