# Logging a Beli visit by text

A concept I built for Beli, December 2026: text a restaurant and what you thought, and it drafts the entry and helps you rank it. Independent work by Nihar Shankar, not affiliated with or endorsed by Beli. Nothing here signs in to or writes to a real Beli account.

Live demo: https://nihars12.github.io/BeliFeaturePitch/

![The demo: a text thread on the left and the ranked list on the right](docs/img/demo.png)

## What's here

| Folder | What it is |
| --- | --- |
| `pitch/` | The [one-pager](pitch/one-pager.md), the [spec](pitch/spec.md) and [ideas for later](pitch/agentic-plan.md) |
| `demo/` | The web demo (React and Vite). No backend or keys needed |
| `core/` | The conversation logic, ranking and place search, shared by the web demo and the SMS server |
| `server/` | A real SMS version using Twilio. Off by default |
| `docs/` | [Compliance notes](docs/COMPLIANCE.md) and a [scaling plan](docs/SCALING.md) |

## Run it

You need Node 20 or newer.

```bash
npm install
npm run dev        # web demo at http://localhost:5173
npm run check      # typecheck, tests and a production build
```

A handful of well-known places work offline (try Lucali, Joe's Pizza or Katz's). Anything else goes to OpenStreetMap.

## What the demo does and doesn't do

Place search is live. It checks the built-in list first, then OpenStreetMap's Nominatim service, one request at a time and no more than one a second, with results cached, as [Nominatim's usage policy](https://operations.osmfoundation.org/policies/nominatim/) asks. Restaurants rank above streets with the same name. Beli would swap in its own place data behind the same `PlaceResolver` interface.

Ranking works like Beli's: you say whether you liked it, it was fine, or you didn't like it, then a binary search places the visit. That's at most ⌈log₂(n+1)⌉ questions, about ten for a list of 1,000. Each rating has its own score range, so a place you liked always scores above one that was fine. The ranges are my guess. Beli's formula isn't public.

The web demo saves your list in your browser and never saves photos.

## The SMS version

`server/` runs the same conversation over text messages. It asks for consent before anything else and records which wording the person agreed to. STOP and the other carrier opt-out words (CANCEL, END, QUIT, UNSUBSCRIBE and so on) work, and after one the server stays silent. HELP always answers, DELETE erases a person's data, LIST shows their top five, and RESTART drops a draft. "Start over" is RESTART rather than CANCEL because carriers treat CANCEL as STOP.

Every request has to carry a valid Twilio signature, and replies go through Twilio's `MessagingResponse`, which escapes characters like the "&" in "Bread & Butter". Twilio sometimes retries a webhook, so repeats are dropped by message ID. Each number is rate-limited, a slow place search gives up before Twilio's 15-second timeout, and an unfinished draft expires after 30 minutes.

It stores only the phone number, the consent record and the entries a person creates. Photos are never downloaded, logs show only the last four digits of a number and never the message, and entries are deleted after 30 days without activity.

To turn it on, copy `server/.env.example` to `server/.env`, fill it in, set `SMS_ENABLED=true`, run `npm run sms`, and point your Twilio number's incoming-message webhook at `https://<your-host>/sms`. The server won't start with `SMS_ENABLED=true` if a credential is missing. US carriers also require A2P 10DLC registration before they'll deliver anything; see [docs/COMPLIANCE.md](docs/COMPLIANCE.md).

## Deploying

`.github/workflows/pages.yml` builds `demo/` and publishes it to GitHub Pages on every push to `main`. The build uses relative paths, so `demo/dist` also works on Netlify, Vercel or any static host.

## Tests

`npm test` covers the score ranges, every position binary search can land on, place matching and throttling, the full conversation, and the SMS edge cases: consent, STOP, CANCEL, HELP, START, DELETE, repeated webhooks, rate limits, failed searches, signature checks and escaping. CI runs the typecheck, tests and build on every push.

Place data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
