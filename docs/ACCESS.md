# Administrator and PIN

Owner's decisions, 16 Dec 2026: a PIN for administrators, the first one set up by whoever starts it, and these areas for administrators only.

| Area | What is locked |
| --- | --- |
| Pagina publică | The storefront editor (`/storefront/`) |
| Setări | The whole page, including Echipă |
| Catalog prices | Price and cost fields in the service and part sheets (the rest of Catalog stays open) |
| Bani | Facturi, Rapoarte, the Bani row and the Bani category on Azi |

## How it works

- **Becoming an administrator:** in Setări → Echipă, a member's sheet has an **Administrator** switch and a PIN of 4–6 digits. Easy PINs like 1111 or 1234 are refused. The PIN is kept as a salted SHA-256 hash in the member's record.
- **Before any administrator exists**, everything is open, so a new shop is never locked out. Whoever saves the first administrator is signed in as them.
- **Signing in:** picking an administrator in the account menu asks for the PIN, and so does "Intră ca administrator" on a locked page. The session lasts 12 hours on that device, until someone else is picked, or until "Deconectează-te". Five wrong PINs wait 30 seconds.
- **Ending it:** removing your own administrator ends your session. If the last administrator is removed or deactivated, the shop opens again.

The rules are in `src/domain/access.js` (tested), the device side in `src/lib/access.js`, the lock in `src/components/ds/admin-gate.jsx`, the dialog in `src/components/shell/admin-pin.jsx`.

## Limits

This is a lock for the counter, not security. The data lives in the browser, so someone with its developer tools can read or change it. On Cloudflare the shop's password still guards the whole app. Invoicing a job opens the invoice in Facturi, so that step asks for the PIN too.
