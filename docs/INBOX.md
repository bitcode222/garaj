# Customer messages on Azi (plan)

**Status (16 Dec 2026):** the design is built with demo messages; nothing receives real messages yet. The owner chose
"design now, connect later": pick a provider first, then build the server part below.

## What is built

- Azi's second section ([today-section.jsx](../src/features/dashboard/today-section.jsx)): categories on the left, the chosen
  one's tickets on the right, the most urgent first ([today-feed.js](../src/domain/today-feed.js)). Mesaje is one ticket per
  person; "Citește" opens the message whole, with the reply and every action.
- A `messages` collection (IndexedDB v3): `{ id, channel: sms · whatsapp · email · review, direction: in · out, customerId,
  vehicleId, appointmentId, workOrderId, from, subject, text, rating, receivedAt, readAt, handledAt }`.
- The demo shop gets five messages tied to its customers, a booking and a job, plus one from an unknown sender.
- A reply opens the phone's SMS or WhatsApp, or the mail app, with the text filled in. Nothing is sent from the app itself.

## To connect (later)

| Channel | Receive | Send from the app | Notes |
| --- | --- | --- | --- |
| SMS | Provider webhook (e.g. Twilio, or a Romanian SMS gateway) to the Worker | Provider API | A number per shop, about €1/month plus per message |
| WhatsApp | WhatsApp Business Cloud API webhook | Cloud API, templates outside the 24 h window | Needs a Meta business check |
| E-mail | An inbound address per shop (e.g. Cloudflare Email Routing to the Worker) | A transactional sender (Resend, Postmark) | Easiest to start with |
| Reviews | Google Business Profile API | Reply through the same API | Needs the shop's Google account |

The server side follows the storefront bookings ([online-sync.js](../src/lib/online-sync.js)): the Worker stores incoming
messages, pushes them over the same WebSocket, and the app imports them into `messages`. A message is matched to a customer
by phone or e-mail; an unknown sender stays a row of its own with "Adaugă client".

## Open questions for the owner

1. Which provider for SMS: an international one (Twilio) or a Romanian gateway?
2. WhatsApp Business: is the shop's number free to move to the Business API? (It can no longer be used in the WhatsApp app.)
3. One shared inbox for the whole team, or messages assigned to whoever handles the car?
4. Keep sent messages on the customer's page as a history?
