# Storefront on Cloudflare

Customers open a public page, sign in with their phone, ask for a time, and follow their visits. The request lands in the shop's **De acceptat**, and the shop confirms it there. Owner's decisions, 22 Nov 2026: everything on Cloudflare, request then confirm, site plus customer accounts, phone login with dummy data for now.

## How it fits together

```
Customer ──► /service/ ──► Worker /api ──► D1 (customers, cars, bookings, busy times)
                                 ▲
Shop's app (behind a password) ──┘  live socket, plus every 30 s: pull requests · push decisions · publish services, hours, busy times
      │
      └── IndexedDB stays the shop's own record
```

| Path | Who | What |
| --- | --- | --- |
| `/service/` | Everyone | Site, booking flow, customer account |
| `/api/*` | Customers | Profile, free times, login, cars, bookings |
| `/api/shop/*` | Shop session | Inbox, acknowledgements, decisions, publishing, live socket |
| `/shop-login` | Shop | Password page |
| Everything else | Shop session | The existing Garaj app |

The Worker and the database are in `cloudflare/`; the page itself is plain files in `public/service/`, so every host that serves the app serves it at `/service/`. Booking rules are pure and tested in `src/domain/online-booking.js`.

## Editing the page

The shop edits the page in its app, at **Pagina publică** (`/storefront/`, from Azi's "Editează" and from Setări → Programări online). On Cloudflare the app sits behind the shop's password, so only the shop can change it.

- **Texts:** a title, a description, up to four highlights and an optional "Despre noi" (`settings.storefront`). They are limited and cleaned by `src/domain/storefront.js`, and the Worker cleans them again with the same rules.
- **Services:** each one can be shown or hidden (`public`), and prices can be hidden altogether. Prices and durations come from Catalog.
- **Contact:** name, phone, city and address, the same ones as on invoices. Opening hours stay in Setări → Program: each day's own hours and the special days reach the page, the free hours and the search engines' data.

Changes save as you type and reach the Worker on the next sync (live socket, or at most 30 s).

### Preview

The app writes the profile it would publish into this device's `localStorage` (`src/lib/storefront-preview.js`). `/service/` reads it in two cases, with no label on the page (owner, 29 Dec 2026; the samples still say "exemplu"): in the editor's frame (`?preview=1`), and when no Worker answers, as on the dev server, the Mac's nginx or for the demo shop. In the preview the next free hour comes from the shop's schedule, without its bookings; the booking stops before the phone login and nothing is sent. A fresh tab on localhost or on the computer's home-network address (a phone on the same Wi-Fi), with no saved profile and a 404 from the API, uses the same sample shop as the local Worker. Other devices without a Worker or saved profile show the page's error instead.

The editor's "Calculator" frame draws the page 1280 px wide and scales it down, because in a narrow frame the page shows its phone look.

### Pages

One `index.html`, hash-routed by `public/service/app.js`. Light pages with large workshop photos, one orange, and a little asphalt where it helps (owner, 26 Dec 2026). The same on a phone. Every address opens directly.

| Address | Page |
| --- | --- |
| `#/`, `#servicii`, `#pasi` | Home: the shop on the map, the services, what customers say, how a visit goes |
| `#/serviciu/<id>` | One service: price, duration, the first free hour, what the work includes, when a car needs it |
| `#/preturi` | The whole catalog by category (called "Toate serviciile" when prices are hidden). On the web it looks like "Ce facem" on the home, with a search that also knows symptoms (`signs` in `catalog.js`) and "Nu știi ce are mașina?" at the end; the phone keeps the plain list. "Servicii" in the bar opens it |
| `#/despre` | The shop's own "Despre noi" text and highlights |
| `#/contact` | Phone, map link, opening hours, questions |
| `#/programare`, `/ora`, `/telefon`, `/verifica`, `/trimisa` | Booking. A step opened too early sends to the one before it, so Back always works |
| `#/cont` | The customer's account |

- **Words about a service** come from its name (`KINDS` in `public/service/catalog.js`): what the work usually includes and when a car needs it. A name it does not know gets no made-up text, only its price, duration and a photo of its category.
- **Questions** (Contact, `questions` in `home.js`) state only what the booking rules do (`src/domain/online-booking.js`). Change them together.
- **Not on the site, because the shop has not confirmed them:** package discounts and the team.

### The home page

Owner, 25–26 Dec 2026: the first home of Dec 2026 (large type on hairlines, big photos), made light. **"Cum decurge o vizită" is the part the owner loves: `visitSheet` in `home.js` and `.sheet` in `style.css` stay as they are**; on the web its title is smaller (owner, 29 Dec 2026, `home.css`) (a test holds its words).

- **Order on the web** (owner, 29 Dec 2026): the first screen; how a visit goes; the services; "Vezi cum lucrăm" in a dark panel with the reviews; two kinds of work as pictures; the phone number in the dark footer. **On a phone** (up to 820 px) the services and the reviews still come before the visit.
- **"Ce facem" on the web:** no photo; the categories over the list ("Frecvente" is the first six), smaller names, the paper of "Cum decurge o vizită", and at the end "Toate cele … servicii și prețuri" with "Programează acum" at the right. The first screen shows no text under the title and no booking button in its last row; the card and the bar have theirs, and the bar's is orange. A phone keeps the plain list, and the text and the button on its first screen.
- **First screen** (owner, 27 Dec 2026; picked from four), two looks of one text in `town`, `home.js`. **From 821 px up:** the workshop's photo with the logo on its wall, the title on it, and the shop's card with a small map; under them the phone number and the hours. **Up to 820 px** (28 Dec 2026): the shop on the map of its town at the top, a little darker than the drawing and with no white over it, then the title in one line, the text and the two buttons; the pin opens and closes the card. The card says the address, open or closed, stars and the next free hour, and has "Programează" and "Direcții" (Google Maps).
- **The next free hour** (`findNextHour` in `app.js`) is the first one where the shop's shortest service fits, from the same `/slots` as the booking. With none in the next five open days the line is not shown.
- **Reviews** (`public/service/reviews.js`): the ones there now are samples. **They are shown only in a preview, marked "exemplu"; the published page leaves out both the stars and the reviews until the file has real ones and says `sample: false`** (a test holds this). One review at a time, by arrows or by swiping.
- **Under the title**, while Pagina publică still has the first texts: only one sentence, with the first services by name (`introText`), and no second title (owner, 29 Dec 2026). Any other text written in Pagina publică replaces it, on every width.
- **The shop's own words** (Pagina publică): a title of its own is shown smaller, as a sentence; its highlights stand in the dark panel and on Despre noi.
- **The bar** stays at the top of the window while the page scrolls: on a phone transparent at the start of the page and clear glass once something passes under it. **On the web it has no background at all** (owner, 29 Dec 2026): the buttons' words and borders (they have no fill) are black on light and white on dark, and the schedule and the logo turn too, each by what is under it (`bar.js` reads the colour or the photo there). "Programează" stays orange. While booking the buttons stay white, because the photo's edge cuts through them.
- **The logo** is in the bar of every page, with the day's hours beside it: a green dot while the shop is open, a red one while it is closed (owner, 26 Dec 2026). `public/service/brand/` holds copies of the owner's exports (`Logo-curent`), because the guide itself is behind the shop's login. When the logo changes, replace them too, and the photo `atelier-nc`, which has it on the wall.
- **Files:** `home.js` is the page as text, with no DOM, so the Worker uses it too; `home.css` is its look; `parts.js` holds the pieces every page shares.
- **The iPhone-width page is the same one** (owner, 26 Dec 2026: "build it on the real storefront"). The dark phone home of 23 Dec is in git at `fcce3d6`.

**The map** (`images/harta-sibiu.svg`) is one drawing of Sibiu made by `scripts/storefront-map.py` from OpenStreetMap; "© OpenStreetMap" stays on it, its licence asks for it. **The pin stands on a sample place near Gara Sibiu, not on the shop's address.** When the shop has its real one, the map is drawn again around it (the script says how). Only the part a screen can show is drawn (`SEEN` in the script) and the rest of the sheet is plain land: drawn whole, it was the heaviest file on a phone's first screen (126 KB on its way there, now 23). If `home.css` ever shows more of the map, draw more.

### Search engines

The Worker sends `/service/` with the home already in it (`storefrontPage`), so the shop's name, city, services, prices and hours can be read without running the page, which then keeps that text instead of drawing it again. The sent home stands first in `#home`, and `style.css` hides "Se încarcă…" while it is shown, so nothing moves when the page's code runs; the other addresses (`#/preturi`) still say that they load. From `public/service/seo.js` come the title and description with the city in them, the canonical address, the link card (`share.jpg`) and the shop as `AutoRepair` structured data. The Worker also answers `/robots.txt` and `/sitemap.xml`.

- Only what the page shows is said there: no prices when the shop hides them, no online booking while phone login is off.
- Before the shop publishes anything, the bare page goes out with `noindex`.
- The stars are not in the structured data: Google does not accept a business's reviews of itself.
- The other pages are `#` addresses, so a search engine knows one page. An address of its own for each service is the next step.

### Photos

Free-licence [workshop photos](STOREFRONT-IMAGES.md), served from the same origin and credited in the footer, stand in until the shop has its own. The catalog and the booking picker search with or without Romanian diacritics. Opening status uses the shop's published weekly schedule in Europe/Bucharest.

The dashboard's window under Azi is the same page with `?embed=1`: no live socket and no minute timer, not counted as a visit, and it loads once, the first time it is on screen (`src/features/dashboard/storefront-hero.jsx`).

When the Worker reports that phone login is unavailable, visitors can still inspect free times and call the shop if it has a published number. No booking is sent in this flow.

## Live updates

The `LiveHub` Durable Object holds one WebSocket per open shop app or signed-in customer page. After a booking changes, it sends a bare "look again" message to the shop and to that customer only. The data still comes from the normal API behind its login, so a socket carries no personal data.

A missed message is harmless: each client catches up when it reconnects or returns to the foreground, and the shop's 30-second sync stays as the safety net. The socket refuses foreign origins.

## What leaves the shop's device

- **Always:** shop name, phone, address, opening hours, service names, durations and starting prices, the number of lifts, and busy times with no names or cars.
- **Only with "Arată clienților istoricul" on (off by default):** visit summaries and invoice numbers, only for people who booked online.
- **Never:** costs, notes, other customers, the demo shop.

## Numbers on Azi

The storefront counts how many times its page is opened, one number per day (`page_views`, migration 0002), on the page's first
profile load. It keeps no IP, cookie or visitor. The shop's app reads `/api/shop/stats` (views for 30 days, the requests and
what became of them, how many accounts) every 5 minutes and shows them at the top of Azi (`storefront-hero.jsx`): today's
visits and the last 14 days as a line, the month's requests, and the rest of the numbers behind that line. Beside them is
a small drawing of the page with the shop's own texts, hours and services. Where the Worker does not answer, the requests
come from the imported bookings and the views show as unknown. The demo shop shows made-up numbers.

## How the page does, on Azi

The footer of Azi (owner, 1 Jan 2027; `src/features/dashboard/storefront-footer.jsx`) says how the page looks in Google, how
long a customer waits for its first screen, and what is left to do, the most important first. It shows only what the app can
find out by itself; a position in Google or a number of clicks needs Search Console, once the page is public.

- **In Google:** the title and description come from the same code the Worker sends (`seo.js`), for the shop as it is now.
  Once the page is published, from the published page.
- **The checks** are in `src/domain/storefront-health.js`: what Google's Lighthouse looks at (title, description, one large
  title, pictures with words, a canonical address and a sitemap, fits a phone) and what a local shop needs (its real contact
  details, real reviews, an "about" text, a page for each service). "A page for each service" turns good by itself when the
  sitemap has more than one address.
- **Speed** is measured on the page itself (`src/lib/storefront-measure.js`): opened in a hidden frame the size of Lighthouse's
  phone, then of its computer, once a day when the footer comes on screen, or with "Măsoară din nou". Counted: every file the
  first screen waits for, without the pictures further down. The seconds are worked out from that weight for the two
  connections Lighthouse tests with (1.6 Mb/s and 150 ms, 10 Mb/s and 40 ms). Against real loads slowed down to the same
  connections, three versions of the page: 2.5, 2.7 and 2.0 s on the phone (2.6, 2.8 and 1.9 measured), 0.7 s on the
  computer (0.7).
- **The jump** is how far the title moves between the page as sent and the page after its code ran, as a share of the
  screen. It is known only where the Worker sends the page.
- Nothing leaves the device and the frame is not counted as a visit (`embed=1`).

**Lighthouse 13 on 1 Jan 2027**, the page as the Worker sends it, three runs each: SEO 100, good practices 100, accessibility
96 (white on the brand's orange is 3.15:1), and the speed before and after the same day's two fixes (nothing says "Se
încarcă…" over the sent page any more; the map holds only what a screen shows):

| | Phone, before | Phone, now | Computer, before | Computer, now |
|---|---|---|---|---|
| Speed (of 100) | 73 | 99–100 | 79 | 100 |
| Jump (limit 0.1) | 0.73 | 0.00 | 0.51 | 0.00 |
| First screen complete | 2.7 s | 1.5–1.7 s | 0.6 s | 0.6 s |

## Edge cases

| Case | What happens |
| --- | --- |
| Two people take the last slot | The insert re-checks the load in one statement. The loser is told and goes back to the times |
| Double tap, or a retry after a lost connection | One idempotency key per request returns the same booking |
| Time zones and clock changes | Slots are computed in Europe/Bucharest. A skipped hour is never offered |
| Job longer than the day, or past closing | Not offered. A job must end by closing time |
| Same-day booking | Needs two hours' notice |
| Shop closed, past day, more than 60 days ahead | No slots, also refused by the API |
| Services or prices changed mid-booking | The server re-reads them. The customer chooses again |
| Too many open requests | Three per customer |
| Same car booked twice at once | Refused |
| Login interrupted | The draft survives in the tab and resumes after the code |
| Wrong or expired code | Five attempts, five minutes, resend limit, rate limits by phone and IP |
| Unanswered request | Shows as expired once its time passes and stops holding the slot |
| Customer cancels | Free while requested. A confirmed visit needs two hours' notice, otherwise a phone call |
| Customer cancels while the shop confirms | The cancellation wins and the shop is told |
| Car already in the shop when a cancel arrives | The local booking is kept |
| Shop deletes an imported booking | The customer sees it as refused |
| Shop reschedules | The customer sees the new time |
| Existing customer books online | Matched by phone. Name and notes are not overwritten |
| Plate belongs to another customer | Never attached. The booking carries a warning to check it |
| Several shop tabs | A browser lock lets one sync at a time |
| Shop offline | Requests wait in D1 and import on the next sync |
| Account deleted | Contact data, cars and history go, and open requests are cancelled |
| Forged cross-site requests | SameSite cookies, an origin check and JSON-only writes |

## Before going public

1. **Connect a real SMS provider.** Demo login accepts `123456` and works only on localhost. On any public host, login is off, so nobody can enter someone else's account.
2. **Create the database** with `npx wrangler d1 create garaj` and put its id in `cloudflare/wrangler.jsonc`.
3. **Set the shop password** with `npx wrangler secret put SHOP_PASSWORD`. Without it, the shop's app stays locked on public hosts.
4. **Add a privacy policy** that names the shop as data controller, since the site collects personal data.
5. Run `npm run cf:deploy`.
6. **Tell Google:** add the address in Search Console and send it `/sitemap.xml`. The shop's Google Business Profile should have the same name, address and phone as the page.
7. **Put the pin on the real address** ("The map" above) **and the real reviews in `reviews.js`.**

## Known limits

- One device should run the shop's app against the storefront, because each browser keeps its own IndexedDB. Moving the shop's data into D1 is the next step for several devices.
- Busy times refresh when the shop's app is open.
- A customer sees a confirmation live while the page is open. There is no SMS or push when it is closed.
- The iPhone app follows requests only while it is open (Setări → Programări online). It reads a separate feed, so it never takes a booking from the web app, and confirming stays on the web. Notifications with the app closed need a public deployment and an Apple push key.

## Run it locally

```bash
npm run cf:dev   # http://localhost:8787/service/ and the shop's app at http://localhost:8787/
```
