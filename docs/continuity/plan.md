# One workshop · Implementation plan

[Audit](audit.md) · [Screen studies, maps and journeys](study.html) · [Verification](verification.md)

> **Owner, 28 Dec 2026:** Programare, Lucrare and Factură stay exactly as they were. Step 4 (Visit) is not built; the rest is.

## Decision

Adopt the useful parts of Lucrări and Facturi across the desktop workshop. The same left edge, heading, count, layout switch and primary action should tell people where to start. The next line narrows the work. Once a visit opens, the same route through Programare, Deviz, Lucrare, Factură and Recenzie should remain visible. Let the vehicle identify the visit. Keep the calendar grid, the printed invoice and the public site purpose-built.

## Sequence and release criteria

1. **Foundation** — Share desktop typography and surfaces on the workshop pages only. Use the existing Manrope face, 65 rem column, 32 px desktop gutter, 4% gutter on narrower columns, 25 px heading at weight 620, 14 px working text, tabular figures and a subdued hairline. Keep a single ink action adjacent to the layout switch. Reserve the orange global Nou action for the shell. Let controls wrap before they overlap. Verify the title origin at normal, tablet and folded-sidebar widths. Keep the phone branches and dashboard untouched.
2. **Registers** — Use underlined words and counts for data subsets, segmented controls for presentation, and a labelled search on the same row where space permits. Reuse shared rows and make contextual reset actions available in both list and gallery. Standardize keyboard focus, arrow selection and Home/End. Keep signifiers other than colour. Test no match, truly empty, long names and narrow screens.
3. **Continuity** — Store transient filters in route parameters using existing page conventions. Replace on typing so Back never steps through individual letters. Retain the vehicle facets’ deliberate history entries. Validate unfamiliar values. Carry a calendar date into Listă and back. Keep the breadcrumb hierarchical. Use browser Back to retrace a task with its filters intact.
4. **Visit** — Reuse the domain-backed visit bar in all three full record types and both invoice layouts. Keep forms, warnings, locks, edit flushing and creation rules intact. Preserve the active section when returning from another record. Check a completed visit and one with missing stages. Verify one bar, no duplicate record creation and no controls on paper.
5. **Supporting pages** — Link reminders to their actual sources and aging ranges to the corresponding unpaid invoices. Keep the selected report period and distinguish all-time debt from period revenue. Give Catalog, Setări, Registru and the public editor the same heading and legible actions. Connect the editor to the source of hours and prices. Bring the design reference and recovery page up to date.
6. **Regression** — Use a clean demo profile, inspect the same page matrix, exercise the journeys with real clicks and keys, run tests, lint, production export and applicable UI checks. Capture any remaining discrepancy with severity and reproduction steps. No deployment, publishing or modification of live data is part of this pass.

## Interaction rules

| Question | Consistent answer |
| --- | --- |
| Where am I? | Sidebar for the area, one page title or breadcrumb for the record, current visit stage marked in words and shape. |
| What can I do here? | Local create beside the view selector. Inside a record the next permitted action remains with its state. |
| Why is the list short? | Visible active scope, result count and local query. An unmatched query offers reset before creation. |
| What changes the data? | Explicit action buttons or existing autosaving fields. Labels and links to existing records only navigate. Creation through the visit bar follows the existing availability and confirmation rules. |
| What happens when I leave? | Device remembers presentation. The history entry remembers scope. Each real record can still be opened directly by ID. |
| How does the layout adapt? | Wrap toolbar groups, preserve the reading order, retain the calendar’s own responsive controls. Do not hide business data by clipping the page. |

If a regression appears, isolate the affected page family first. The presentation work does not require a database migration, new navigation graph or changes to invoicing, inventory or booking calculations.
