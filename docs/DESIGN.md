# Garaj · design language

One language for the web and the iPhone app, taken from the iPhone's look 3 "Coperți" ([`IOS-NATIVE.md`](IOS-NATIVE.md) §9).
It replaces the old web design system (removed 16 Nov 2026).

Status: **built** (16 Nov 2026, PRs #50–#57). Board: round 5, https://claude.ai/artifact/XjEeKzMcBaw2Kcg7fxUdds
(the professional pass, with the car-colour gradients kept as on the phone).

## 1. Rules

| # | Rule | In practice |
|---|---|---|
| 1 | Colour comes from the car | A job, a car and their pages take the make's colour (the phone's table, deepened so white text reads; yellow makes stay light with black text). Everything else is neutral. |
| 2 | Each area keeps one colour | Programare teal, Deviz violet, Lucrare orange, Factură blue, Clienți yellow, Mașini green, Catalog cyan, Rapoarte green, De contactat red. Used on its icon, its "Nou" tile and its kind label, never as a page background. |
| 3 | State is a small coloured dot with words | Green done/paid/ready, amber waiting, red late, grey closed. A kind colour never means a state. |
| 4 | One filled button per card | The black ink capsule (white on a car colour) for the next step. The rest are round buttons or the "…" menu, with grouped items. |
| 5 | Four text levels | Page title 34 bold → section 22 bold with "›" and a grey line → card title 17 → row 15. Eyebrows are 12 uppercase grey. Money is tabular. |
| 6 | The running job is always in view | A floating glass capsule at the bottom centre of every page. |
| 7 | Useful empty states | An icon, one sentence and the button that fixes it. |

## 2. Shell

**The sidebar is made of words** ("Cuvinte", the owner's pick of 23 Dec 2026 from https://claude.ai/artifact/781agneA4Jb4N5sWtpZgLc;
`shell/sidebar.jsx`, its pages in `shell/nav.js`). It replaces the narrow list with an icon and an area colour per row.

- **It lies on the page**, in the page's colour (Facturi's too), with no edge between them; the top bar's line stops
  where the page begins, clear of the logo. 256 px wide, in Manrope.
- **What is opened all day is big** (25 px): Azi, Lucrări, Agendă, Clienți, Mașini, De contactat. The rest is small under it
  (15.5 px): Facturi, Rapoarte, Catalog, Pagina publică, Setări. No icons, group titles, sub-items or recent records.
- **The open page is in full ink**, the others grey; an orange mark at the window's edge slides to the page you pick, at once.
- **What waits there is a small number** after the word: open jobs, bookings to confirm, and, in red, who is to be contacted.
  A lock stands by the pages that ask for the PIN.
- **On top, the shop** (owner, 26 Dec 2026): its whole logo, MOTORS under the mark (`shell/logo.jsx`), and beside it, on two rows,
  "Program" and today's hours (`shell/shop-hours.jsx`). The dot is green while the shop is open, red while it is closed. The logo
  opens the shop's menu (settings, demo data, theme) and follows the brand guide: orange on a light page and on a dark one, never with a
  border (owner, 31 Dec 2026). The browser's tab has the mark in orange on black for the app (`src/app/icon.svg`) and in white on orange for the public page (`public/service/brand/icon.svg`; owner, 1 Jan 2027);
  the phone's home screen has it in light orange on orange, no border (owner, 28 Dec 2026; `docs/app-icon/icon.svg`, the source of every PNG icon, the iPhone app's too).
- **"Program" opens a small panel**: today's date, the status, and the hours to change for today only, for this day of every week
  or for all of them. "Program complet" (`openSheet("hours")`, `features/settings/hours-sheet.jsx`, also from Setări → Program) has
  the week day by day, special days (a day off, a holiday, a shorter day), Romania's legal holidays in one press, and says which
  bookings the new hours leave out. Both ask for the administrator's PIN, as Setări does.
- **A day's hours come from `src/domain/shop-hours.js`** (`hoursOn(day, hours)`), never from `hours.open` and `hours.close`, which are
  only the usual ones. The storefront has a copy in `public/service/catalog.js`; a test keeps the two the same.
- **At the bottom, "Branding"** opens the company's brand guide in its own tab ([`BRANDING.md`](BRANDING.md)). It is not a page
  of the app: it stands apart, stays put when the pages scroll and never has the mark.
- **Folded** (the button at its foot; kept on the device) it is 72 px of icons, in the same order, a dot for what waits; the
  word comes out beside the icon under the mouse. A tablet always has the icons, with their names under them.
- **Its width is `--sidebar-w`** (`globals.css`). What has to know it (the content's padding, the running job's bar) takes it
  from there, never from a breakpoint: a page's columns have 256 px less than the window.

Over the content, a thin bar with the search (⌘K), the black "Nou" and the account. Under 768 px there is no sidebar and the
web looks like the iPhone app: tab bar Azi · Lucrări · Agendă · Registru · Caută.

## 3. Shapes and surfaces

Neutral canvas (`#F7F7F8` light, `#0F0F11` dark), white cards with radius 12 and a 1 px hairline, covers radius 14,
buttons 32 tall (28 small) with radius 8, square icon buttons with a hairline. Inter; page title 26, section 15.5
semibold, rows 13.5, eyebrows 11 uppercase. Car colours keep their gradients (cover art, the Lucrare, Mașină and
client headers fading into the page). The day board's blocks are a light tint of the car with a coloured edge; the
calendar's cards are the car's cover on the desktop and take their mechanic's colour on a phone (§4, Agendă).
The floating surfaces are liquid glass ([`LIQUID-GLASS.md`](LIQUID-GLASS.md), `ds/glass.jsx`): the phone's top bar, tab bar
and action bar, the running job (dark glass, light in dark mode), menus, popovers, selects, the ⌘K window and the
mini month. Setări › Aspect › "Sticlă lichidă" turns it off on the device; cards and pages are never glass.

## 4. Screens (owner's picks)

Where two variants were chosen, the page has a small switch at the top right (a segmented control) and remembers the
choice on that device. A detail page follows the view it was opened from.

| Group | Pick | The switch | Screens |
|---|---|---|---|
| Azi | one page | none | One page, no look switch (owner, 21 Nov 2026; the "Ziua" look is gone). From the top (desktop, 18 Nov 2026): the **header** ("Azi în teanc", owner's pick from https://claude.ai/artifact/QovhifVU8XqTQiuvXPppKn, 22 Nov 2026: the title is a solid ink card with the date and bookings to accept, and Încasat azi, Mai poate intra, the month and În atelier tuck behind it, each slightly offset), **De acceptat** (bookings still to accept as outlined covers — dashed border on the card colour (`bg-card`, as the money row; owner, 24 Nov 2026), the make tile in the car's colour — with an amber "De confirmat" label, in day order, each naming its day (no day labels in the row, so the covers sit on the În atelier grid), one-tap Confirmă with undo; when none, the section stays with a compact empty card and "Programare nouă"), **În atelier** (the jobs as covers), **Ziua în atelier** (the day board of Agendă → Zi, for today, under its own title), and last the **money row** (Încasat azi by method · Mai poate intra azi: ready cars + invoices due today · the month so far against the month before, cumulative; moved below the day board by the owner, 22 Nov 2026). Type on tablet and desktop: **Manrope**, titles and money at 800 with tight tracking (`.azi-type`; owner's pick D from https://claude.ai/artifact/UZ2E9kTM1UWSbTdsEfDViK, 21 Nov 2026); the other pages, the sheets and the phone keep their fonts. |
| Lucrări | A + D + Istoric | Etape · Hală · Istoric | The cars as covers by stage or on their lifts, and the ones that left by day (owner, 23 Dec 2026, see below). Lucrare and Deviz open as a full page with the car-coloured header (25 Dec 2026, see "Lucrare, one job's page"); Recepție is a centred sheet. |
| Agendă | one page | none | A calendar as everyone knows it: Zi · Săptămână · Lună · Listă (owner, 23 Dec 2026, see below). A booking opens as a centred sheet in the car's colour. |
| Bani | A + B | Tabel · Plăci | A: invoices as a register in columns; the invoice as the printed page with its status beside it; reports as simple charts. B: the same register as cards with the amount first; the invoice with the amount in a car-coloured header; reports as a dashboard. The Facturi page around them: 23 Dec 2026, see below. |
| Oameni și mașini | A + B | Listă · Galerie | A: dense tables; a plain client header. B: clients as cards, cars as a shelf of covers, the client page in their car's colour, De contactat with the message ready to send. Mașină is the same page in both. |
| Catalog, setări, căutare | A + B | Listă · File | A: catalog as a table, settings as the iPhone's grouped list, search as a floating ⌘K window, Nou as a menu of tiles under the button. B: catalog and settings with tabs on the left, search as a results page, Nou as a centred sheet. ⌘K always opens the window; "Vezi toate" opens the page. |

**Lucrare, one job's page** (tablet and desktop; owner, 25 Dec 2026, look A of https://claude.ai/artifact/FxaAAzxJD3FH3cKFjovb4S; `features/work-orders/job-page.jsx`):

- **In the car's colour** (owner, 26 Dec 2026), in the same columns as under it. Left: the trail with the job's number; its **stay** as on the covers (in, out, how far along); the title, typed in place (empty, it is again what the client said); the car, all of it a link to its page (the make's logo is not part of it: it stands alone in its own column at the left, 72 px, and nothing under it); and, once the deviz is accepted, **De făcut**: every operation as a row to drag into order ("Strânge" tucks them behind the one worked on). Each has a tick, its own clock with **Pornește**; running, **Pauză and Gata**; paused, **Continuă, Gata and Stop** (Stop leaves it Incomplet, with its time, and asks why) (against the hours sold: the thin bar, red once over), edit, remove and "…". Right: the **state pill** (its menu is every state the job can go to, cancelling last) and **the last four changes** from the job's log, the fourth fading when there are more; "Arată tot" opens Istoric. Under 60rem of room the log goes below the operations.
- The cards under the tabs have a **darker edge** (`--edge`) than elsewhere.
- **An operation's card** (owner, 25 Dec 2026; `operation-card.jsx`, rules in `domain/operations.js`): "…" says how it stands: De făcut, Gata, Incomplet (stays billed), Nu se poate face or Anulat (it and its parts leave the total, the stock and the invoice, and come back with it). The state applies at once and the reason is asked on the card, never required. A note is typed on the card and is only the shop's. Open cards are dragged into order by the grip, or moved with its arrow keys or from the menu; the parts follow in the deviz. The pencil or the name opens the sheet: price, mechanic, parts, note and the time worked, correctable and addable. Once the invoice is out, what is billed no longer changes; the clock, notes, Gata and Incomplet still do.
- **General**: who repairs it and on which post, first. Then the **deviz**: until the client accepts, a table typed in place with "Clientul a acceptat"; after, a card with the date and the accepted amount that opens to the same table. Then the complaint and the diagnosis. There is no Deviz tab.
- **Right column**: the owner of the car first (and whoever booked it, when that is someone else), then warnings and the total.
- Lines changed after the yes only **warn** ("S-a schimbat cu …"); nothing is blocked. A job has one clock running: starting another operation moves it there. Changing the state from the pill stops it.

The current home (hero search, day ruler, stage sections) is replaced by Azi; its analytics move into Rapoarte.

Azi was reworked on 18 Nov 2026 from the round-2 board (https://claude.ai/artifact/Fm5Xv1Xbzte3UzS36iW8QD): the owner
kept the covers, asked for the bookings to accept above them, and picked the lifts by the hour and three money blocks for
the area below. The day's four numbers, "Agendă azi" and "De încasat" left Azi. The money comes
from `src/domain/analytics.js` (`takingsToday`, `stillToCollectToday`, `monthToDate`), ported to `Analytics.swift`.

**The footer** (owner, 1 Jan 2027: "something more informative … like seo stuff, and speed"; earlier footers were "too bold"):
a quiet band of text across the page, under the money, with the public page in Google (its result, in Google's own colours
and type), its speed and what is left to do. One drawing: a car per device on a road of 4 s, with Google's limit across it at
2.5 s. The car drives for as long as the customer waits. Desktop only (`features/dashboard/storefront-footer.jsx`; what it
measures: [STOREFRONT.md](STOREFRONT.md), "How the page does, on Azi").

### Agendă, the calendar (owner, 23 Dec 2026: "simple but comprehensive", the way calendars usually work)

`/calendar/` was rebuilt; it replaces the passes of 16 Nov 2026 (the endless scroll and its direction button, the floating
mini month, the dark cards and the "Albume" look are gone). The rules it follows:

- **The look is "Coperți"** (owner's pick C, 24 Dec 2026, https://claude.ai/artifact/LmNKikCi1drJaQYZoC6Lj5): Azi's page
  (`ds/azi-page.jsx`) and Azi's car covers, in `features/calendar/calendar.module.css`. Desktop only: the phone is frozen
  with the cards it had (`phone-event.jsx`).
- **Two rows on top.** The days in view as the title (it opens a mini month), ‹ Azi ›, the search, "Afișare", "Programare
  nouă"; under them whose bookings (a word per mechanic) and Zi · Săptămână · Lună · Listă. The states' legend is at the foot.
- **Săptămână** starts on Monday; a closed day has a column only when something is booked in it (or by "Zilele închise").
  The whole working day fits the window. Today's column is wider; over each day, how many cars and how many hours.
- **Zi** goes to the right, a row per mechanic, or per lift (Mecanici · Elevatoare; `row-grid.jsx`). **Lună** has a car's
  logo per booking; "+N" and the day's number open the day. **Listă** is Toate programările, a strip of the car's cover per
  booking; the four share one switch (`appointments/agenda-switch.jsx`).
- **A card says two things without words.** Colour: the car. Surface: dashed outline to confirm, outline in the car's
  colour confirmed, solid with the car's way through the shop while it is here, grey with a check finished, struck through
  when it did not happen (`calendarState`, `src/domain/calendar.js`). Initials say who works on it, one small sign that
  something needs care. A narrow card shrinks the name before it cuts it.
- **A click shows the details** beside the card, on the car's cover, with the next step, the warnings and their fixes, call and WhatsApp; a
  click on free time books that half hour, a drag draws a longer booking. A card is dragged to another hour, day,
  mechanic or lift and stretched by its edges, always on the quarter hour and with one undo.
- **Keys**: D, W, M, T, ← →, / for the search, Esc. The day, the view and a booking are in the address
  (`?day=…&view=…&id=…`); the view and the filters are kept on the device (`garaj.calendar.*`).
- **On a phone** it is one day: the week as a row of days, a column per mechanic (a name shows only theirs), the cards
  in their mechanic's colour (or, by "Culoare după", the state's or the car's). A swipe
  changes the day; free time takes two taps (the first marks the place); a booking is held, then dragged.

### Lucrări, the cars in the shop (owner, 23 Dec 2026: "match the style of the dashboard"; picks A, D and + of https://claude.ai/artifact/FqdA9mwhb59PiMVu49qC6e)

`/work-orders/` has Azi's type, column and hairlines (`ds/azi-page.jsx`, which Facturi stands on too) and Azi's car covers,
under one switch, the same on a phone: **Etape · Hală · Istoric**. What stands where, in what order, and every sum come from
`src/domain/work-order-list.js`. The board with a column per stage, the table and the phone's sorted list are gone.

- **Etape**: a row per stage (În lucru, Așteaptă, Devize, De predat) with what it comes to. A car takes as much room as there
  is left to do about it: a tall cover while it is worked on (its stay as a boarding pass, the operations with their parts),
  a lower one while it waits (and what for), a ticket when it needs only a yes or its keys. A word on top keeps one stage.
- **Hală**: a lane per lift, with the car on it and who comes next: cars already here on a solid tile, today's bookings in
  outline. A free lift says until when, and "Pune o mașină" puts one of them on it, or a car that just came. The finished
  cars stand outside, on the ground of Azi's pictures, by day or at dusk with the theme.
- **Istoric**: the cars that left, by day, each with its invoice and whether it was paid; Anulate, with the reason. The search
  takes a plate, a client, a car, a job's or an invoice's number, and says which of what it finds is still in the shop.
- **One button per car**, the next step (`job-action.js`), with an undo; a car leaving without an invoice asks first. The rest
  is in its "…". A car glides to its new place (`glide.jsx`), so it can be followed from one stage to the next.
- **The device keeps** Etape or Hală (`garaj.atelier.look`). Istoric, the stage and the search are in the address
  (`?view=history&show=cancelled&q=…`, `?stage=…`), so a job opened from there comes back to it.
- **A narrower screen** puts the lifts two by two and folds Istoric's columns into two lines. On a phone covers, lifts and the
  car park are rows to push along; one stage alone is a list.

### Facturi, the register (owner, 23 Dec 2026: "more professional", in Azi's style, "mindful about what this page is about")

`/invoices/` has Azi's type (Manrope), column, hairlines, rail with its sliding marker and tinted tickets, without Azi's
artwork: the page is a register of documents and of money owed. The numbers and the order come from `src/domain/invoice-list.js`.

- **The money first**, in three blocks over the register. *De încasat*: the sum, how many are late, and how late (in term,
  1–30, 31–60, over 60 days). *Facturat*: the month against the same days of the month before, and twelve months as
  columns. *Încasat*: the month, by method. Hollow is money still to come in, red only what is late, methods are ink shades.
- **An age or a month is a filter**: a click keeps its invoices in the register, a chip takes it off.
- **The register**: views on the left with their sum and count (Toate, De încasat, Restante, Ciorne, Plătite, Stornate),
  rows by month; what is owed by due date, or **Pe client**, with one WhatsApp message for all a client owes. A column's
  name orders by it. The search takes a number, a client, a car, a plate or an amount as a bank statement gives it.
- **What is chosen is in the address** (`?view=…&month=…&age=…&by=…&sort=…&q=…`), so an invoice opened from a list comes
  back to it. The look, Tabel or Plăci, stays on the device (`garaj.bani.look`).
- **A narrower screen** folds the columns into two lines beside the car's tile; under 860 px the views are tabs over the list.
  A phone keeps the iPhone's list (owner, 24 Dec 2026; `PhoneInvoices` in `features/phone/registry-lists.jsx`).

### Sheets "A" with the card's head (owner's picks 19–20 Nov 2026, board https://claude.ai/artifact/GBUact6KBar7C7Qsbxo3Uc: S, S2, T5)

Replaces the "car's colour all over" look below. Only the head of a car's sheet is in the car's colour (`.car-sheet-*`
tokens on the head alone): the logo box at the left as on the cards (`cover.code` at its top left, the plate at its
bottom), beside it the state pill, the title and a few lines (`cover.car` • plate, `cover.lines`), then the main glass
button (`CoverButton`, stretched) and the round glass ones (`CoverIconButton`), then the visit bar. The head ends in a fade into the body (owner, 21 Nov 2026). The body has the
dashboard's background (`.sheet-a`), its sections rounded groups in the dashboard's card colour under big 20 px bold titles (`.sheet-a-body`). The job's sheet orders them as the desk asks: alert, Ce reclamă clientul, Recepția (km, fuel,
inspection), De făcut la mașină, Deviz, Factură, Note interne (yellow tint), Mai multe (mechanic, bay, stages, history).
22 Nov 2026 (owner): the first item of a booking's and a job's sheet is **Când** (`VisitDates`): one line of four stops, Programat → A intrat → Termen (Gata once finished) → Predat. Each stop opens its own editor, a real date says how it went against the plan (within 15 min is on time), and rules live in `src/domain/visit-dates.js`.
22 Nov 2026 (owner): a car's sheet has one left alignment: the logo, the section titles and the text inside the cards start `--sheet-inset` in from `--sheet-gutter` (`.sheet-a`), so changing either moves them together.
23 Nov 2026 (owner): the Lucrare sheet's content is split into tabs, rounded like the filters (`FilterChips`): **Detalii** (Când with Mecanic and Post, warnings, the complaint, what is to do, notes, Istoric), **Documente** (Deviz, Factură), **Recepție**, **Inspecție**. It opens on Detalii, and the visit bar's "Adaugă" returns there.
23 Nov 2026 (owner): "Mai multe" is gone. Mecanic and Post sit side by side at the bottom of **Când**; the head shows the state, and its "…" holds every state move (next step first, Așteaptă piese, then the jumps, Anulează last), with the same questions, reasons and undo as the job page. **Istoric** closes Detalii as one folded row.
22 Nov 2026 (owner): a car's sheet head is taller and ordered by importance: the bare make logo (no box, no plate; 80 px from tablet up, with room around it) at the left; at the right the state with the record's number at the far end, the title, the plate and car, then the people.
22 Nov 2026 (owner): in the dark theme a sheet's edge is a faint 6% white, not the brighter `--border`. The sheet's shadow is one soft 48 px layer in both themes.
22 Nov 2026 (owner): more room at the top of a sheet; "Toate detaliile" (the full page, with its icon) and close are round liquid glass, in one line at the top right, above a car's colour from tablet up.
22 Nov 2026 (owner): behind an open sheet the page is blurred, not darkened (`sheet-blur`: 8 px from tablet up, one layer, only its opacity animates; none on a phone, where the sheet covers the screen).
20 Nov 2026 (owner): the head scrolls away with the body; a car's sheet is 40 rem (640 px) wide (widened 21 Nov 2026), its content and the head's colour inset 36 px from tablet up (21 Nov 2026); a booking's sheet has no colour on its head, only a dashed left, top and right edge fading out at the bottom (21 Nov 2026), other sheets keep
42 rem; no visit bar in the head. A job's "…" (`JobMenu`, as on its card) holds every move of its state, the visit's
booking, invoice and review, the full page, writing to the client and deleting it; a booking's "…" (`BookingMenu`)
reaches its job and invoice and its edit form.

Receiving the car (owner, 20 Nov 2026: "the whole flow in a separate modal"; flow R1 "Pas cu pas"): `ReceptionFlow`
is a window of its own (full screen on a phone, 28 rem centred from md up) with five steps (Bord: km and fuel;
Martori aprinși; Caroserie: tap the car drawn from above, then the kind of mark; Problema and what was left in the car;
Confirmare: the summary and the client's word), saved on the last one (`src/domain/reception.js`,
`saveWorkOrderReception`). The job's sheet shows only `ReceptionCard`: "Începe recepția" before, then what was filled
in one line, the marks on a small drawing and whether the client confirmed; tapping it opens the window again. The
inspection checklist is its own section, after the work. Web only for now; the iPhone app gets it later.

### Sheets (owner's pick, 16 Nov 2026, board https://claude.ai/artifact/1yjxRSfQoMKsYEa6BPdeqJ: A)

A sheet about one car is in that car's colour all over, as the iPhone's `carSheet`: the cover colour behind, the logo on
its art, the title centred with the state as a quiet pill, rows and fields a light veil of the ink, the main button white
(black on yellow makes). Done in `Sheet` (`tint`, or `make` with a visit bar) by redefining the colour tokens inside the
panel (`.car-sheet-dark`, `.car-sheet-light` in `globals.css`), so every field stays editable as before. Car sheets:
a visit's records (booking, estimate, job, invoice), the car, the client (their first car), the booking form and the car
form once a car is chosen, Recepție once a car is chosen. Sheets with no car (parts, operations, payment, team) stay
neutral.

Second pass (owner's pick "A · Capsule sub titlu", board https://claude.ai/artifact/Rgsc7cfr41UCgzYQjRkiyU): on a car's
sheet the main buttons sit under the title (the sheet's `footer` moves there: the booking's next step, the job's next step
and call, the invoice's Încasează and PDF, a form's Renunță and Salvează); in forms each field is an iPhone row, label on
the left, value on the right, in rounded groups with their title above (`[data-field]` rows, `globals.css`); a view's
sections are rounded groups.

### The day board (owner's pick C, 16 Nov 2026, board https://claude.ai/artifact/2mZRpiUQRqgMNNrqcxgMgX)

On Azi ("Lucrările zilei"; until 23 Dec 2026 it was also Agendă's Zi),
`features/calendar/day-board.jsx`: one day, ‹ › and Azi move it. Rows by lift or by mechanic
(**Elevatoare / Mecanici**, `garaj.azi.lanes`; Mecanici leaves out the front desk), the days are one carousel (21 Nov 2026):
click-and-drag or a sideways scroll runs freely through them, ‹ › step, what is in view in the top-left corner. On Azi the
section has its own ‹ › and Azi and a **Zi / Săptămână** switch (`garaj.azi.range`; a week starts on Monday). Rows are
renamed in place, dragged by their handle into a new order and added at the bottom (a new lift or mechanic). Any card dragged
along the hours, to another day (the board's sides scroll while carrying it) or to another row takes that place on the quarter
hour, with its landing spot drawn under the pointer and one undo (21 Nov 2026). `src/domain/board-move.js` says what can't go
where, in red on the spot: a booking still to come into the past, logged work into the future or over the job's other
stretches, a running stretch, a closed job. A hand that hardly moved along the hours keeps the exact time. **Every change to a job
is in its Istoric** (`src/domain/job-log.js`): who, when, from what to what, for the booking's time, logged work, lift, mechanic,
lines and notes; typing folds into one entry, an undo is a new entry. A row change takes the booking's job along; dragged by an end it takes
a new start or end on the quarter hour — a booking through the calendar's reschedule (confirm setting, overlap warning,
undo), a job's logged work through `setEntrySpan` (`src/domain/work-clock.js`: no overlap with the job's other stretches,
a running one keeps running). Jobs on a lift on the car's cover; bookings a grey dashed outline with the make tile. A
tablet and the phone keep their own day. Cards that overlap on one row stack in levels and the row grows (20 Nov 2026); a card half under the row names keeps its logo and text in view; a narrow card shows only the logo; one day in view keeps every hour at 56 px or more.
**Overlaps** (21 Nov 2026, `src/domain/board-clashes.js`): only those still ahead, on a lift or mechanic. The shared time is hatched amber, the cards get an amber edge, a ⚠ marks the spot, and a line above the board names each one. Either opens the quick fixes, for whichever car you pick (the one still to come first): up to two free rows at the same time, the nearest time after or before, only the free part, the nearest hour on another row, the next open day. Logged work can only change row; each fix has an undo.

**Outside working hours** (owner, 21 Nov 2026): one day in view runs 00:00–24:00, opens on the working hours at their usual scale, and scrolls sideways to the rest. Closed hours and closed days are shaded. A card can be dropped there, and its landing spot says "în afara programului". Quick fixes still suggest working hours only. The week view keeps to the working hours so its cards stay readable. **Closed days fold** to a thin strip with their day and date: a click opens one and a small button folds it back, a card carried onto a strip opens it, and ‹ › walk past strips. Today and a closed day holding a card never fold.

### Telefon ca iPhone (owner, 17 Nov 2026, board https://claude.ai/artifact/XZjoSBj5YhRWmdHKBATf8d)

Under 768 px the web is a one-to-one copy of the iPhone app (`ios-native/`, checked side by side with the simulator at
the same width). The desktop keeps everything above. The phone has one look per screen, the iPhone's: the A/B switches
are a desktop thing. One exception, by the owner's choice: the Agendă calendar takes the iPhone's layout (Listă ·
Calendar, the week as a row of days) with the web's cards inside it, a column per mechanic. Lucrări, since it
was remade (23 Dec 2026), is one page for every width, with its switch, not the iPhone's list.

**The phone is frozen** (owner, 24 Dec 2026): its look and what it does stay as they are until the owner says otherwise. What
the desktop gets meanwhile is listed in [`PHONE-LATER.md`](PHONE-LATER.md).

| Step | What | Status |
|---|---|---|
| 1 | The frame: no top bar; each page's nav row (round glass buttons: "+" by default, "‹ Registru" on its pages, the account on Registru) over a 34 px bold title that shrinks into the row as it scrolls away (`ds/nav-bar.jsx`, `PageTitle` `actions`, `inline`, `phoneTitle`); the tab bar as a floating glass capsule, the tab in view in a grey pill, orange, "Căutare" a tab with its page; the iOS grouped grey and the system font; the running job a light capsule | done |
| 2 | Registru (three groups, bold headers, the iPhone's area colours `IOS_AREA`, values: to collect, how many) and Căutare (large title, the grey search capsule, the empty state, matches in capped groups with their state as a pill), from `ds/ios.jsx` (`IosGroup`, `IosRow`, `IosPill`, `IosEmpty`, `IosSearchField`) | done |
| 3 | Atelier: the iPhone's list with its sort, groups and search. Replaced on 23 Dec 2026 by Lucrări, one page for every width (above) | done |
| 4a | Agendă · Listă (`features/appointments/phone-appointments.jsx`): large title with the filters (period, mechanic, order) and "+", Listă · Calendar, the search, the four numbers (each a filter), a chip per state, the bookings by day (time and length, client, plate · what for, state, mechanic, number), swipes kept; the phone's Agendă tab opens on the Listă the first time | done |
| 4b | Agendă · Calendar (`features/calendar/phone-calendar.jsx`): "Agendă" small in the row with Azi, "Afișare" and "+", Listă · Calendar, the day as a title that opens the month, orange ‹ › for the weeks, the week as a row of days (the day in view filled, today orange, a dot where booked), the hours with a column per mechanic. Drag, warnings and the sheets as on the desktop | done |
| 5 | Azi (`features/dashboard/phone-azi.jsx`): the greeting as the title and the day with the hours under it; "În atelier ›" with its stage menu; the cars as 300 × 380 covers in their colour, one at a time sideways, "1 / 13" with its bar; Programare · Lucrare · Factură; four numbers (În service, De confirmat, De încasat, Venit în <lună> against last month), each scrolling to its section; De confirmat (Confirmă / A sosit), De încasat (state, when, balance), Analiză (7 zile · 30 de zile · 12 luni, two large and four small tiles with their line) | done |
| 6a | Registru's lists (`features/phone/registry-lists.jsx`): Clienți (avatars, phone · car, visits or what is overdue; sort and group), Mașini (the make's circle, plate, car · owner, the most urgent of ITP/RCA/service as a pill, km; sort and group), De contactat (by kind; WhatsApp, SMS, call with the message ready; swipe: contacted, snooze), Facturi (two numbers, state chips, by month; swipe: collect), Catalog (Operații · Piese, operations by category, parts with stock) | done |
| 6b | Record pages, strictly the iPhone's (owner: the web-only parts stay on the desktop). Job (`features/work-orders/phone-job.jsx`): the cover colour behind the top, logo, plate, state, LUCRAREA #n · CLIENT, the job, car · year · fuel · km, the next step, call and "…" (other states, WhatsApp, SMS), the clock line, the hint; Reclamație, Operații și piese (`features/lines/ios-lines.jsx`: the iPhone's rows, "Adaugă o operație sau o piesă", the total; swipe: done, delete), Factură, Note, Șterge | job done |
| 6b' | Booking (`features/calendar/phone-booking.jsx`): a page over everything, as the iPhone pushes it: back, "Programarea #n", Editează; its state (late in orange) with Confirmă / A sosit; Mașina, Client, the phone, Mecanic, Rampă, Număr; Operații · n with their estimate (a tap or "Adaugă" opens the booking form); Note; Lucrarea; Toate acțiunile, Mută sau editează, Șterge | done |
| 6b'' | Client and car (`features/phone/record-pages.jsx`): the client's card (avatar, person or company, Sună · SMS · WhatsApp), visits, last visit, no-shows, to collect; Contact; Mașini (+ Adaugă); Lucrări; Note; Șterge. The car on its cover: the logo large, name and plate, year · engine · fuel · km, VIN, the owner; Istoric as tiles; Termene (ITP, RCA, Revizie); Kilometraj with today's reading; Note; Șterge | done |
| 6b''' | Invoice (`features/phone/phone-invoice.jsx`): issued: state and amount, the page itself (tap: whole), Încasează, Trimite pe WhatsApp, Detalii, Plăți (swipe: delete), Lucrarea, Stornează, Reface, PDF. Draft: Emite factura, Emite și încasează integral, what blocks issuing, Client and dates, refresh from the job, Linii, Total, Mențiuni with Previzualizează, Șterge ciorna. `InvoiceDocument` lays itself out by its own width (container queries), so the phone's scaled page is the A4 one | done |
| 6c | Rapoarte (`features/phone/phone-reports.jsx`): the period, four tiles, the revenue chart (touch a column to read it) with "Pe luni, în tabel", the best-selling operations and the mechanics as bars, payments by method as a ring, Creanțe la zi; "Activitate" stays on the desktop. Setări (`features/phone/phone-settings.jsx`): one grouped form, label left and value right, saved as typed: Service (logo), Facturare (the next number with Aplică, TVA, the due days as a stepper), Tarife, the reviews link, Program, Echipă, Posturi de lucru, Aspect (with this device's liquid glass), Date și backup as its own page (counts, export, import, start fresh, demo) | done |

## 5. Building blocks (in code)

| Where | What |
|---|---|
| `src/lib/colors.js` | `AREA`, `STATE`, `MAKE_COLORS`; `makeColor`, `makeCover` (deepened), `makeInk` (white, black on yellow makes), `makeTint` (calendar blocks) |
| `src/components/ds/car.jsx` | `MakeTile`, `MakeArt`, `CarCover`, `CoverButton`, `CoverIconButton`, `CarHeader` (cover colour fading into the page) |
| `src/components/ds/glass.jsx` | `Glass` and `useGlass(preset)` (`bar`, `float`, `menu`): liquid glass on a floating surface, off with the device's switch (`garaj.glass`) |
| `src/components/ds/blocks.jsx` | `PageTitle`, `SectionHeader` (with "›" when it links), `StatusDot`, `KindLabel`, `StatCard`, `ViewSwitch` and `useViewSwitch` (the A/B switch, kept per device), `KeyHint` |
| `src/components/ds/azi-page.jsx` | `AziPage`: a page in Azi's look, its colours, type (Manrope) and column (Facturi, Lucrări) |
| `src/components/ds/workspace.jsx` | `WorkspacePage`, `WorkspaceHeader`, `WorkspaceFilters`: the one frame of every list and utility page from the tablet up (title at 25 px, underlined words choose the rows, the segmented switch only the look). Programare, Lucrare and Factură keep their own (owner, 28 Dec 2026). Why: [`continuity/`](continuity/plan.md) |
| `src/lib/workspace-state.js` | `useListSearch`, `useWorkspaceChoice`: the search and the filter in the address, so Back restores them |
| `src/components/ds/record-link.jsx` | `RecordLink`: a link to a record that opens it as every record opens here and keeps ⌘-click |
| `src/components/ui/button.jsx` | 32 px buttons (28 small, 40 on touch screens), radius 8; the default is the black one |
| `src/components/shell/` | The sidebar (`sidebar.jsx`; its pages, for ⌘K too, in `nav.js`); the top bar with "Nou"; ⌘K; the phone tab bar with Registru and Caută |

## 6. Build plan (one PR each, each one shippable)

| Part | Content | Status |
|---|---|---|
| 1 | Foundations: tokens (neutrals, area, state and make colours, Inter), the first building blocks, the shell (quiet sidebar, toolbar with Nou, phone tab bar), `/design/` rebuilt. Job card, list, table, sheet and side panel come with the pages that first use them | done |
| 2 | Azi A + B (`features/dashboard/dashboard-page.jsx`, data in `azi-data.js`), and the running job: `startWork`, `stopWork`, `setLineDone` in the store over `src/domain/work-clock.js`, the floating bar on every page (`features/running/running-job.jsx`), the next-step button (`features/work-orders/job-action.js`). The old home's pieces stay unused until part 7; its analytics stay at the bottom of Azi until part 5 | done |
| 3 | Atelier A + B: stages and board (drag between columns, only moves the rules allow), both replaced by Lucrări on 23 Dec 2026 (§4); Lucrare and Deviz as the full page with the car-coloured header, the clock line and the steps to tick (`job-progress.jsx`), or in the right panel from the board. Recepție stays the right panel in both looks for now | done |
| 4 | Agendă A, on the existing calendar (its drag, filters, search, warnings and day/week/month kept): bookings tinted with their car's colour and that colour as the left edge, dashed while only booked; "Colorează după" offers Mașină (the default; the old "Tip"), Mecanic, Operație; the list with car tiles and the new title. The booking's centred sheet in its car's colour comes with the sheets rework (part 7) | done |
| 5 | Bani A + B: invoices as "Tabel" (the table under the month's numbers) or "Plăci" (cards with the amount first, grouped: to collect, drafts, paid, cancelled); the invoice's full page follows the list's look (`garaj.bani.look`): the printed page with its state, or the amount first in a car-coloured header; Rapoarte as "Grafice" or "Panou" (the chart large beside the numbers as tiles), with the old home's analytics at the bottom. In the side panel an invoice keeps its sheet | done |
| 6 | Oameni și mașini A + B, one switch for the three lists (`garaj.oameni.look`): Clienți as the table or cards with their cars as tiles; Mașini as the table (car tiles) or covers; De contactat with the message folded or ready to send; the client page plain or in their car's colour; the car page with its car-coloured header in both | done |
| 7a | Catalog, Setări, Caută, Nou A + B, one switch (`garaj.rest.look`): Catalog as tables or with tabs on the left and cards; Setări as the iPhone's grouped list leading to the sections, or tabs on the left that follow the scroll; Caută as the ⌘K window or the results page `/search/` (⌘K always opens the window, its "Vezi toate rezultatele" opens the page); Nou as tiles under its button or a centred sheet | done |
| 7b | Sheets: a sheet about one car (a visit's records, Recepție once the car is chosen) has its head washed with the car's colour and its logo on a tile of that colour (`Sheet` `tint`); Recepție opens centred from Atelier "Etape" (`centered`). Removed: the old home (hero, day ruler, sections, its timeline and cards, `card-section`, `half-donut`). `scripts/ui-check.mjs` still drives the old home and needs rewriting for the new one | done |
