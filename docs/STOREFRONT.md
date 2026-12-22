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
- **Contact:** name, phone, city and address, the same ones as on invoices. Opening hours stay in Setări → Program.

Changes save as you type and reach the Worker on the next sync (live socket, or at most 30 s).

### Preview

The app writes the profile it would publish into this device's `localStorage` (`src/lib/storefront-preview.js`). `/service/` reads it, with a banner, in two cases: in the editor's frame (`?preview=1`), and when no Worker answers, as on the dev server, the Mac's nginx or for the demo shop. In the preview a visitor can pick services, but the booking stops before the hours. A fresh localhost tab with no saved profile and a 404 from the API uses the same sample shop as the local Worker. Other devices without a Worker or saved profile show the page's error instead.

### Pages

One `index.html`, hash-routed by `public/service/app.js`. Near-black, large workshop photos, one orange (owner, Dec 2026, from the mockup). Every address opens directly.

| Address | Page |
| --- | --- |
| `#/`, `#servicii`, `#pasi` | Home: the photo that opens as you scroll, up to six kinds of work, how a visit goes |
| `#/serviciu/<id>` | One service: price, duration, the first free hour, what the work includes, when a car needs it |
| `#/preturi` | The whole catalog by category (called "Toate serviciile" when prices are hidden) |
| `#/despre` | The shop's own "Despre noi" text and highlights |
| `#/contact` | Phone, map link, opening hours, questions |
| `#/programare`, `/ora`, `/telefon`, `/verifica`, `/trimisa` | Booking. A step opened too early sends to the one before it, so Back always works |
| `#/cont` | The customer's account |

- **Words about a service** come from its name (`KINDS` in `public/service/catalog.js`): what the work usually includes and when a car needs it. A name it does not know gets no made-up text, only its price, duration and a photo of its category.
- **Questions on Contact** state only what the booking rules do (`src/domain/online-booking.js`). Change them together.
- **Not on the site, because the shop has not confirmed them:** package discounts and the team.

### Photos

Free-licence [workshop photos](STOREFRONT-IMAGES.md), served from the same origin and credited in the footer, stand in until the shop has its own. The catalog and the booking picker search with or without Romanian diacritics. Opening status uses the shop's published weekly schedule in Europe/Bucharest.

The dashboard's window under Azi is the same page with `?embed=1`: no live socket and no minute timer, no preview banner, not counted as a visit, and it loads once, the first time it is on screen (`src/features/dashboard/storefront-hero.jsx`).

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

## Known limits

- One device should run the shop's app against the storefront, because each browser keeps its own IndexedDB. Moving the shop's data into D1 is the next step for several devices.
- Busy times refresh when the shop's app is open.
- A customer sees a confirmation live while the page is open. There is no SMS or push when it is closed.
- The iPhone app follows requests only while it is open (Setări → Programări online). It reads a separate feed, so it never takes a booking from the web app, and confirming stays on the web. Notifications with the app closed need a public deployment and an Apple push key.

## Run it locally

```bash
npm run cf:dev   # http://localhost:8787/service/ and the shop's app at http://localhost:8787/
```
