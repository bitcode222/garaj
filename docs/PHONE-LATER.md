# For the phone, later

The owner froze the phone on 24 Dec 2026: its look and what it does (the web under 768 px and the iPhone app) stay as they
are until they say otherwise. This is the list of what the desktop has and the phone does not, to build when they do.

**Adding to it:** a desktop change the phone does not get adds a row, in the same pull request. One row per thing a person
can do or see, in plain words. When something is built on the phone, take its row out.

## The list

| Page | On the desktop, not on the phone | Since | Where it is |
|---|---|---|---|
| Azi | The header on a brushed aluminium workbench with a rule, in graphite and orange, under the same clouds (the phone keeps the sky) | 1 Jan 2027 | `dashboard/storefront-hero.module.css` |
| Agendă | The covers: a booking in its car's colour, with the logo (the phone: in the mechanic's colour) | 24 Dec 2026 | `calendar/event-card.jsx` |
| Agendă | How far a car is along its stay in the shop, on its card | 24 Dec 2026 | `calendar/event-card.jsx` |
| Agendă | Săptămână and Lună (the iPhone app has the day as a list, a timeline and columns); the month as the cars' logos | 23 Dec 2026, #157 | `calendar/time-grid.jsx`, `calendar/month-grid.jsx` |
| Agendă | Zi by lift (Elevatoare), and to the right, a row per mechanic or lift | 24 Dec 2026 | `calendar/row-grid.jsx` |
| Agendă | A booking's details beside its card, without leaving the calendar | #157 | `calendar/event-popover.jsx` |
| Agendă | The search over the calendar | #157 | `calendar/calendar-search.jsx` |
| Agendă | Hours booked per day and per mechanic; a mechanic's name shows their week and open jobs | #157 | `calendar/column-heads.jsx` |
| Agendă | Listă as strips of the car's cover | 24 Dec 2026 | `appointments/appointments-page.jsx` |
| Lucrare | A title of its own, typed in place (the phone shows it, and edits only what the client said) | 25 Dec 2026 | `work-orders/job-page.jsx` |
| Lucrare | A clock for each operation, started and paused on its row (the phone: one clock per job) | 25 Dec 2026 | `work-orders/job-operations.jsx` |
| Lucrare | How an operation ended: incomplete, impossible, cancelled, with why (the phone shows the last two as "Refuzată de client", an incomplete one as not done) | 25 Dec 2026 | `work-orders/operation-card.jsx` |
| Lucrare | A note on an operation | 25 Dec 2026 | `work-orders/operation-card.jsx` |
| Lucrare | The operations put in order by dragging; an operation duplicated | 25 Dec 2026 | `work-orders/use-reorder.js` |
| Lucrare | The time worked on an operation, corrected, added or removed | 25 Dec 2026 | `work-orders/operation-sheet.jsx` |
| Lucrare | The amount the client accepted, and a warning when the lines are no longer that | 25 Dec 2026 | `work-orders/job-page.jsx` |
| Lucrare | The stay (in, out, how far along) above the title; the last four changes beside it | 26 Dec 2026 | `work-orders/job-page.jsx`, `work-orders/job-history.jsx` |
| Lucrare | Pauză and Gata on a running operation; Continuă, Gata and Stop (left incomplete, asks why) on a paused one, with Anulează | 29 Dec 2026 | `work-orders/operation-card.jsx` |
| Lucrare | The log says on which operation a clock was started or stopped | 26 Dec 2026 | `work-orders/job-history.jsx` |
| Facturi | How late the money owed is: in term, 1–30, 31–60, over 60 days; a click shows those invoices | 23 Dec 2026, #158 | `invoices/invoice-money.jsx` |
| Facturi | Billed this month, against the same days of last month | #158 | `invoices/invoice-money.jsx` |
| Facturi | Collected this month against last month, and by method (card, transfer, cash) | #158 | `invoices/invoice-money.jsx` |
| Facturi | A chart of the last 12 months or of a year; a click on a month shows its invoices | #158 | `invoices/invoice-money.jsx` |
| Facturi | What is owed, by client, with one WhatsApp message for all a client owes | #158 | `invoices/invoice-register.jsx` |
| Facturi | Unpaid invoices grouped by due date | #158 | `invoices/invoice-register.jsx` |
| Facturi | Search by amount, car and plate (the phone: number and client) | #158 | `domain/invoice-list.js` |
| Facturi | Cancelled invoices (Stornate) as a list of their own | #158 | `domain/invoice-list.js` |
| Facturi | The filters stay when you open an invoice and come back | #158 | `invoices/invoices-page.jsx` |
| Facturi | Call or write to the client from the invoice's row | #158 | `invoices/invoice-register.jsx` |
| Menu | "Deschis până la 18:00" under the shop's name | 23 Dec 2026, #159 | `shell/sidebar.jsx` |
| Menu | "Branding", the way to the brand guide (its page already fits a phone, at `/branding/`) | 25 Dec 2026 | `shell/sidebar.jsx` |
| Menu | The NC Motors logo, on top of the menu and in the browser's tab (the phone has the mark on its home screen since 28 Dec 2026) | 25 Dec 2026 | `shell/logo.jsx`, `src/app/icon.svg` |
| Lists | Back brings back the search, the filter and the car's section that were left | 28 Dec 2026 | `src/lib/workspace-state.js` |
| De contactat | A link to the invoice, the job or the booking behind a reminder | 28 Dec 2026 | `reminders/reminders-page.jsx` |
| Rapoarte | Each age of the money owed opens those invoices | 28 Dec 2026 | `reports/reports-page.jsx` |
| Home screen | The icon with the logo of 31 Dec 2026 (the N's end squarer, a lower bridge, peach on orange); the phone's icon keeps the one of 25 Dec | 31 Dec 2026 | `docs/app-icon/icon.svg` |
| Menu | The whole logo with "Program" beside it: a green or red dot, today's hours, and a press to change them | 26 Dec 2026 | `shell/shop-hours.jsx` |
| Setări | The full schedule: hours for each day of the week, special days, the legal holidays (the phone changes only the usual hours and the days; it obeys the rest) | 26 Dec 2026 | `settings/hours-sheet.jsx` |
| Pagina publică | "Cum decurge o vizită" with a smaller title on the web (the phone keeps the large one) | 29 Dec 2026 | `public/service/home.css` |
| Pagina publică | A way to its editor: neither Registru nor Setări on a phone leads there | before the freeze | `storefront/storefront-editor.jsx` |
| Rapoarte | "Activitate" | before the freeze | `reports/reports-page.jsx` |

Paths are under `src/features/`, except `domain/` (`src/domain/`) and `shell/` (`src/components/shell/`).

## Good to know

- **Pagina publică, the page customers see, is not frozen any more:** the owner had it built for the phone too on 26 Dec 2026
  ([STOREFRONT.md](STOREFRONT.md)). Its editor is still on the list.
- **Facturi was already built for the phone once**, on the desktop page's own code (23 Dec 2026); the owner preferred the
  iPhone's list. It is in git at `709177e` if parts of it are wanted.
- **Lucrări** is not on the list: since #160 (23 Dec 2026, before the freeze) the phone has the same page as the desktop.
