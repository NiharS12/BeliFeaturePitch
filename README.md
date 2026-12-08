# Beli pitch: text-in logging

Materials for a pitch to Beli: text-in logging (with an optional partner API later) and an agentic design that isn't an LLM API wrapper. By Nihar Shankar, December 2026. **Independent work, not affiliated with or endorsed by Beli.** Nothing here signs in to or writes to a real Beli account; the demo stops at drafted entries by design.

## The idea in one paragraph

Most visits never get logged because the moment passes. Text-in turns "Lucali, Brooklyn - worth the wait" into a drafted entry: it finds the place, keeps your note, then asks one to a few this-or-that questions to place the visit on your list. The text is the start of the log, not the whole of it. Ranking, photos, friends and the list still live in the app, so every text is a reason to open it.

## What's in the repo

| Folder | What it is |
| --- | --- |
| `pitch/` | [One-pager](pitch/one-pager.md), [product spec](pitch/spec.md) (including privacy and compliance) and [agentic design plan](pitch/agentic-plan.md). |
| `core/` | The conversation as a pure state machine, plus ranking and place search. The web demo and SMS share it, so they can't drift apart. This is step 1 of the agentic plan: explicit state, a deterministic policy and plain tool functions, with no LLM. |
| `demo/` | The web demo (React + Vite). Runs with no backend and no keys. |
| `server/` | The real-SMS version (Express + Twilio). **Off by default.** |
| `docs/` | [Compliance notes](docs/COMPLIANCE.md) and the [scaling plan](docs/SCALING.md) for this code. |

## Live demo

https://nihars12.github.io/BeliFeaturePitch/

## Run it

Needs Node 20 or newer.

```bash
npm install
npm run dev        # web demo at http://localhost:5173
npm run check      # typecheck, 33 tests, production build
```

The web demo works offline with a built-in list of well-known places (try "Lucali", "Joe's Pizza", "Katz's"). Anything else goes to live OpenStreetMap search.

## What's real and what isn't

- **Place lookup is real.** It checks a small built-in list first, then OpenStreetMap's Nominatim search. Calls go out one at a time, at most one per second, and are cached, following [Nominatim's usage policy](https://operations.osmfoundation.org/policies/nominatim/). Food places rank above streets with the same name. In production this would be Beli's own place database, behind the same `PlaceResolver` interface.
- **Ranking is real.** You pick a bucket (loved it / it was okay / not for me), then a binary search places the visit. That takes at most ⌈log₂(n+1)⌉ questions: 1 for a list of 1, about 10 for 1,000.
- **Scores are illustrative.** Each bucket has its own score band, so a "loved" place always outscores an "okay" one. The bands are made up for the demo. Beli's real formula isn't public.
- **Storage is local.** The web demo saves the list in your browser only and never saves photos.
- **SMS is real but switched off.** See below.

## Real texting (server)

The webhook runs the same `core` flow over SMS:

- **Consent first.** The first text gets a consent prompt, and the flow starts only after YES. The consent wording version and time are recorded.
- **Keywords.** STOP and the other carrier opt-out words (CANCEL, END, QUIT, UNSUBSCRIBE, …) are honored, and the server goes silent after them. HELP always answers. DELETE erases a person's data. LIST shows the top 5. RESTART drops a draft. CANCEL is never used for "start over", because carriers treat it as STOP.
- **Security.** Every request must carry a valid Twilio signature. Replies are built with Twilio's `MessagingResponse`, so text like "Bread & Butter" is XML-escaped.
- **Reliability and cost.** Twilio retries are deduplicated by `MessageSid`. Each number is rate-limited. A slow place search times out before Twilio's 15-second limit. Half-finished drafts expire after 30 minutes.
- **Privacy.** Only the phone number, consent record and the entries a person creates are stored. Photos are never downloaded. Logs mask phone numbers and never include message text. Entries are deleted after 30 days without activity.

To turn it on, copy `server/.env.example` to `server/.env`, fill it in, set `SMS_ENABLED=true`, run `npm run sms`, and point the Twilio number's inbound webhook at `https://<your-host>/sms`. The server refuses to start if `SMS_ENABLED=true` and any credential is missing. US texting also needs A2P 10DLC registration before carriers will deliver messages; see [docs/COMPLIANCE.md](docs/COMPLIANCE.md).

## Deploy the web demo

`.github/workflows/pages.yml` builds `demo/` and publishes it to GitHub Pages on every push to `main`. Turn it on once under **Settings → Pages → Source: GitHub Actions**. The build uses relative paths, so the same `demo/dist` folder also works on Netlify, Vercel or any static host.

## Tests

`npm test` runs 33 tests, covering:

- ranking bands and every binary-search position;
- place matching, throttling and caching;
- the full flow;
- over SMS: consent, STOP/CANCEL/HELP/START, DELETE, dedupe, rate limits, failed searches, signature checks and XML escaping.

CI runs typecheck, tests and the build on every push.

Place data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
