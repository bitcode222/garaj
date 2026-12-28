# Garaj · Audit plan

**Goal** — A receptionist can find a customer, book a vehicle, follow a repair, settle the invoice and return to the same queue without learning a new interface or searching twice.

## 1. Draw the boundary

Enumerate every non-root Next page, its meaningful variants and the missing-page state. Include direct URLs, sheets opened from a list and the admin gates. Inspect the public booking site and brand reference separately at the points where users cross into or out of the app. Keep the existing Romanian vocabulary. Exclude the dashboard. Treat web below 768 px and SwiftUI as protected per the [phone decision](../PHONE-LATER.md). Use disposable demo data and never send a message, publish settings or charge a customer.

## 2. Establish observable baselines

1. Build the working tree, seed an isolated Chrome profile and follow the same visit through all five record types. Capture populated first views at 1440 × 900. Check the tablet boundary at 768 and phone at 430. Record the title typeface, size, offset, number of headings, page overflow and script errors. Check light and dark surfaces.
2. Trace the code paths for each title, local toolbar, breadcrumb, section, search, empty state and cross-record link. Distinguish shared defects from deliberate page types. Look for clipping, content jumps, competing primary actions, duplicated labels, false empty states and changes of language.
3. Exercise keyboard entry, arrow navigation in composite controls, dismissal, return focus and Back. Check invalid IDs, zero results and selected filters. Check existing admin boundaries, money formatting, printing and touch styles for regressions where relevant.

## 3. Walk tasks across boundaries

| Start | Handoff to inspect | What must survive |
| --- | --- | --- |
| Global search | Full results → client → car → back | Query, result kind, recognizable name and plate |
| Agendă | Day ↔ list → booking → reception → job | Day, visit identity, relevant next action |
| Lucrări | Active car → job → invoice → register | Plate, owner, job number, invoice status, original register selection |
| De contactat | Due reason → car or invoice → queue | Reason, filter, unambiguous reset and contact outcome |
| Rapoarte | Period → underlying figures and records | Scope and dates, clear route to source where supported |
| Catalog and Setări | Find an item → edit → close | Selected section, search, save/cancel and focus |
| Pagina publică | Editor → public preview → booking | Clear change of audience, correct shop, no accidental publication |

## 4. Evaluate against named criteria

- Use [Nielsen Norman Group’s usability heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) to check visible status, user control, consistent names, recognition and error recovery.
- Check keyboard operation, logical focus, heading structure, text contrast, selected states, focus visibility and target spacing against [WCAG 2.2](https://www.w3.org/TR/WCAG22/). Aim for 4.5∶1 for regular text, 3∶1 for large text and 24 CSS px minimum targets subject to the criterion’s exceptions. These are review criteria. A visual sweep alone cannot establish conformance.
- Check [breadcrumbs](https://www.w3.org/WAI/ARIA/apg/patterns/breadcrumb/), [dialogs](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), [radio groups](https://www.w3.org/WAI/ARIA/apg/patterns/radio/) and [tabs](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/) against WAI-ARIA APG keyboard and labelling patterns.
- Use [IBM Carbon’s data table guidance](https://carbondesignsystem.com/components/data-table/usage/) as a reference for predictable grouping of search, filters, table actions and per-row actions. Preserve the specialized calendar grid, printed invoices and editable estimate.

## 5. Prioritize and verify

Rank each finding by task impact and reach. P0 blocks a core task or risks data. P1 loses context or makes a common control inaccessible. P2 interrupts recognition or adds avoidable work. P3 affects supporting or exceptional states. Record the symptom, source, direction and a repeatable check. Draw the proposed relationships, journeys and representative screens before implementation. Re-run the baseline and the affected journeys on a fresh build. Report anything deferred or untested explicitly.
