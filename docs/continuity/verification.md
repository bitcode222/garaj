# One workshop · Verification

Checked on 28 Dec 2026 on a production export of this work on top of `main`, with the demo shop, in headless Chrome. [Audit](audit.md) · [Plan](plan.md) · [Study](study.html)

| Check | Result |
| --- | --- |
| Unit tests, lint, build | 458 of 458 pass, lint clean, build succeeds |
| Browser checks before the dashboard | All 81 pass, 11 of them new ("Continuitate") |
| Programare, Lucrare, Factură | Identical to `main` to the pixel at 1440, 1140 and 768 px: the owner kept them as they were |
| Title position on 13 list and utility pages | One per width (1440, 1140, 768 px) |
| Sideways scroll, script errors, pages without exactly one h1 (from 768 px up) | None in 88 loads |
| Phone, 430 px | 18 of 22 screens are identical to `main` to the pixel. Three differ in avatar colours and the order of equal search results, which follow the demo shop's random ids; the public page moves by itself |

## Not covered

- The full browser suite stops at the dashboard's first check, with or without this work. The dashboard is out of scope.
- No WCAG conformance claim, no test with people, no real shop data, no native iPhone app. Chrome only.
