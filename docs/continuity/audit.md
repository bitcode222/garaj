# Garaj · What interrupts a visit

The first break is visible at the top of each page. The more expensive break comes after a click. A receptionist who filters to seven companies, checks one balance and presses Back gets all 53 clients. They have to reconstruct the question they were answering.

[Method and criteria](audit-plan.md) · [Unification plan](plan.md) · [Interactive design study](study.html) · [Verification](verification.md)

## Baseline

The local production export was inspected in a fresh Chrome profile with a seeded Tuesday at 11∶20. Each of the 19 non-root pages, the 404, the booking home and the brand guide was rendered at 1440 × 900, 1140 × 900 dark, 768 × 900 and 430 × 900. Five detail URLs used the same completed Ford Kuga visit. The 88 loads produced no uncaught script exceptions. No dashboard findings are included. Public entry screens were sampled as separate destinations, with their own internal navigation.

| At 1440 px, expanded navigation | Heading origin in CSS px | Rendered type |
| --- | --- | --- |
| Lucrări / Facturi | x 316, y 85 / 83 | Manrope 25, weight 620 |
| Toate programările | x 332, y 84 | Manrope 20, weight 620 |
| Clienți, Mașini, De contactat, Rapoarte, Catalog, Pagina publică, Caută and design reference | x 316, y 80 | Inter 26, weight 600 |
| Setări and Registru | x 484, y 80 | Inter 26, weight 600 |
| Agendă calendar | x 331, y 128 | Manrope 20 inside its floating date picker |
| Client / car / booking / invoice | x 316 / 476 / 476 / 364 | Inter 24 or 26, plus distinct logo offsets |

The specialist calendar needs its floating controls. Separate records also earn a different hierarchy from a list. The repeated changes in base font, canvas, margins, control placement and interaction rules have no similar purpose.

## Findings by route

Priority reflects the cost of the interruption. The paths in parentheses identify the responsible files under `src/features/` unless prefixed with `src/`. Entries combine direct observations with code inspection. The last column is a test for the proposed change.

| Route | Finding and source | Acceptance test |
| --- | --- | --- |
| /calendar/ | **P1** Day, week and month retain a date in place. The link to the list carries none of it (`appointments/agenda-switch.jsx`). | Choose a non-today day. Open Listă and return to week anchored on that date. Keep the floating calendar controls. |
| /appointments/ | **P2** A second inset and a smaller title come from using calendar overlay styles in a normal list. Status choices disappear off the right at tablet width. | The title and results share a left edge. Statuses are reachable and the selected period is clear. |
| /appointments/detail/ | **P1** The full page moves visit links into a menu or a state-dependent card. The sheet has a visit bar (`calendar/appointment-view.jsx`). | From a completed booking, see which job and invoice are available and open either without a menu. |
| /work-orders/ | **P2** A strong pattern already exists with inline counts, underlined stages and car covers. Its create button, title row and top spacing are local inventions. | Keep covers, Hală and Istoric. Align the heading, view selector and action with the registers. |
| /work-orders/detail/ | **P1** The job has a state menu and log but lacks the invoice’s visit navigation. The estimate and job share one record (`work-orders/job-page.jsx`). | Follow the same booking and invoice, and open the estimate on this job without starting another one. |
| /customers/ | **P1** Reproduced Firme → Brutăria Bunica SRL → Back, changing 7 companies to all 53. Search is also local. A filtered miss offers to create a client. Gallery and list disagree on empty states. | Both views restore the query and group. A miss can be cleared without creating a customer. |
| /customers/detail/ | **P2** The plain and gallery headers change width and treatment. The breadcrumbs describe the category, not the filtered visit history. | Keep category links and contact tools. Back must restore the list independently of the hierarchy. |
| /vehicles/ | **P1** Body, make and model are in the URL. Search and deadline filters are not. Rebuilding the address drops unrelated parameters (`vehicles/vehicle-filters.jsx`). | Combine a make, a query and a deadline. Back restores all three, and reset clears all three. |
| /vehicles/detail/ | **P2** The page and appointment share a narrower 58 rem record grid. Keyboard traversal of section tabs requires repeated Tab presses (`src/components/ds/page.jsx`). | Align the outer grid and let arrows move between sections. A return from history should restore the selected section. |
| /reminders/ | **P1** The row has the customer and car but omits the linked invoice, job or booking. Resolving the last item in a category can hide the chosen filter and falsely say nobody is left. The call-only restriction uses pointer CSS, leaving SMS focusable with tab index 0. | Open the source record. Resolve the last filtered reminder and reach other work. Where only calls are allowed, render only the call channel. |
| /invoices/ | **P1** At 768 px the December tooltip extends to x 791, creating 23 px of horizontal scroll even at rest. The register otherwise preserves its filters well. | First and last tooltips stay within the page. Keyboard focus can reveal them. Keep due groups, sorting, view choices and money totals. |
| /invoices/detail/ | **P1** The visit bar disappears in Plăci because the amount header causes PageHeader to take its embedded branch. | Both draft and issued documents show one visit bar in both layouts. The printed document remains free of navigation. |
| /reports/ | **P2** Receivables by age use the same four ranges as Facturi but are dead ends. The report period resets when leaving. | Each age bracket opens the matching current outstanding register. Back restores period and chart/table. |
| /catalog/ | **P2** Tab, search and stock filter drift from the address. File can render an empty area for an unmatched service. Stats call every part in stock. | Search in either layout, switch stock filters, clear a miss and verify that the count describes catalog entries. |
| /storefront/ | **P2** The editor explains that prices and hours live elsewhere. Related navigation is inconsistent. | Offer adjacent links to catalog and hours, preserve publication status and distinguish opening the public site. |
| /settings/ | **P2** Switching Listă and File moves the entire heading and action row 168 px. In Listă a tall index consumes the first screen. | The same title stays put. The index and first editable fields are reachable on a laptop. |
| /search/ | **P1** A selected result kind can disappear after editing the query, leaving no rows despite a positive total. The custom selector resembles neither a register filter nor a view selector. | Switch from a match for cars to a customer-only query, see the results, then test Back and a true miss. |
| /more/ | **P3** A phone directory appears as an isolated narrow iOS list on desktop. | Retain the phone groups. Give the desktop directory the common heading and include the public editor with its access rules. |
| /design/ | **P3** Two h1s, an outdated type specimen and a visible reference to a removed document. | Show one page heading and demonstrate the implemented hierarchy. |
| /404/ | **P3** No h1. The only exit goes to Azi. | Name the error and offer a direct route to search while preserving the original exit. |
| /service/ | **Boundary** The public booking site has its own NC Motors typography, photography and customer-facing steps. | Keep that identity. Verify the editor preview, booking controls and return to the editor without publishing. |
| /branding/ | **Boundary** A separate NC Motors reference opens in another tab. | Keep the external destination and independent chapter navigation. Do not mark the workshop sidebar as active there. |

## Shared risks and limits

- `ViewSwitch` declares radios, and `PageTabs` declares tabs. Their buttons all start in the tab order with no arrow-key handling. Selection and focus should travel together. The APG patterns in the [criteria](audit-plan.md) describe this interaction.
- The existing device preferences for Listă/Galerie, Listă/File and Tabel/Plăci are useful. A visual preference should survive across pages. A one-off query belongs to the current history entry.
- Money and shop data must continue to be computed by the existing domain code. A navigation link must not bypass an access check. A missing stage must be distinguishable from a completed one.
- The phone has a separate baseline. Several phone record headers lack an h1, and the root viewport disables pinch zoom. Review those separately when the phone freeze is lifted. No formal WCAG conformance claim, user testing, production data review or native iOS evaluation is implied.
