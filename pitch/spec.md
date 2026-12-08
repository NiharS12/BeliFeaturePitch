# Spec: logging a Beli visit by text

Nihar Shankar, draft v2, December 8, 2026. Written to discuss with Beli's product team.

## Summary

Beli gets better with every visit someone logs, but logging means opening the app while you're still at the table. This spec proposes texting the visit in instead: a restaurant, a photo and a quick take become a draft entry, and ranking happens a little later in a few taps. There's a working demo at https://nihars12.github.io/BeliFeaturePitch/. A partner API for other apps could come after that, if text-in works.

## The problem

A visit that doesn't get logged in the moment often doesn't get logged at all. Each one makes that person's list a little less accurate and their recommendations a little weaker, and a list that falls behind gets opened less.

Beli's CEO has said she wants people spending less time in the app and more time eating out ([BU School of Hospitality, April 2026](https://www.bu.edu/hospitality/2026/04/15/expedite-beli-ceo-highlights-data-driven-dining-at-hospitality-leadership-summit/)). A quick text fits that. It also brings people back: confirming a draft or answering a ranking prompt happens in the app, which helps keep streaks going.

## The demo

The demo runs the whole flow without touching Beli's systems. Send it a restaurant and a take, and it finds the place, drafts the entry, then asks a few this-or-that questions to rank the visit. It stops short of writing to a real account, since that should only happen with Beli's agreement. An SMS version is built too, with consent, STOP and HELP handled. It's switched off.

## Goals

- Log a visit end to end by text in under 30 seconds, photo included.
- Keep Beli's comparative ranking without a long in-app session.
- Later: give approved tools a supported, revocable way to create entries on a user's behalf.

## Non-goals

- Replacing the app's ranking interface.
- A public write API for unvetted developers.
- Auto-publishing visits without the user's confirmation.

## Track A: text-in logging

A user sends one message, Beli drafts the entry, and the user confirms with a reply. Ranking still happens, just not at the table.

1. The user texts a dedicated Beli number (SMS, WhatsApp, or Apple Messages for Business) with the restaurant name, a photo, and a short take.
2. Beli matches the restaurant against its own place search and drafts an entry with the note, photos and a timestamp.
3. The user replies to confirm, or taps a link to adjust details in the app.
4. Ranking happens a little later. A follow-up text or push notification asks the user to bucket the visit (the existing liked / fine / didn't like step), then one or two better-or-worse comparisons, keeping Beli's binary-search ranking.
5. The confirmed visit appears in the user's list, map and feed like any app-logged entry.

## Track B (later): an official integration

Approved apps and assistants would get per-user consent with limited permissions: create and update draft entries, attach photos, read and write bookmarks, read rankings. Every token is rate-limited, logged, and can be revoked by the user at any time.

That would allow things like calendar-based logging reminders or importing visits from receipts, under rules Beli sets. It's a conversation for later, if text-in works.

## How it could fit Beli's stack

Beli's public job posts list Python and Django, Postgres, Google Cloud (Cloud Run, GKE, Cloud SQL, Pub/Sub, Cloud Tasks, Load Balancing), Docker, GitHub Actions, and TypeScript with Angular ([Software Engineer](https://beli.breezy.hr/p/f5e1ac51ce99-software-engineer), [Senior Backend Infrastructure Engineer](https://beli.breezy.hr/p/893b5379a9f6-senior-backend-infrastructure-engineer)). The plan below only uses those pieces. I'm working from the outside, so treat it as a starting point.

| Part | How it could work |
| --- | --- |
| Incoming messages | A new Cloud Run service receives Twilio, WhatsApp or Apple Messages for Business webhooks. It deploys through the existing Docker and GitHub Actions setup. |
| Place matching | Calls the same place search the app uses. If there's no match, it asks a clarifying question. |
| Drafts | A pending-entry state in Postgres. Confirming writes through the same code path as the app, so a texted visit looks like any other. |
| Ranking prompts | Cloud Tasks schedules the follow-up; push or text asks how it was, then one or two comparisons. |
| Partner API (Track B) | Limited, revocable tokens issued alongside Beli's existing sign-in, rate-limited at the load balancer, piloted behind a feature flag. |
| Abuse controls | One verified phone number per account, per-account rate limits, and the abuse checks the app already runs. |

## Privacy and compliance

Which rules apply to Beli today is a question for its lawyers; I don't know its internal setup. These are the obligations a texting feature would add.

### Texting rules (TCPA, CTIA, carriers)

This is the most regulated part.

- Every number opts in before the first message, and the consent record keeps the wording the person saw.
- STOP and HELP work immediately.
- Messages respect quiet hours.
- The number completes A2P 10DLC carrier registration before launch.
- Ranking prompts and confirmations go only to people who opted in, as transactional messages.

### GDPR

If Beli has EU users, texted visits are personal data. The design collects only the phone number, place, note and photo; records a lawful basis for each message type; handles access, erasure and portability requests across entries and message logs; signs data processing agreements with Twilio and Google Cloud; and limits how long raw messages are kept.

### CCPA/CPRA and other US state laws

Phone numbers and message contents are personal information under California and similar laws. The feature needs a notice at collection, deletion and correction rights that cover texted entries, and no sale or sharing of message data with partners without explicit opt-in.

### Photos, age and partners

Photos sent by text can carry location data, so it's stripped before storage; a location is only attached when the user names the place. The texting channel uses the same minimum age as the app. Track B partners act under per-user consent with scoped tokens and sign data processing agreements. They appear in a connected-apps list the user can see, and lose access as soon as consent is revoked. Every partner write is logged.

## Abuse and integrity

- Bind each texting identity to one verified Beli account and one phone number.
- Rate-limit inbound entries and cap drafts per account per day.
- Treat a photo plus a place match as a light proof of visit, and flag entries that fail both.
- Keep ranking confirmations inside signed-in or verified surfaces, since rankings drive recommendations.
- Beli's comparative ranking is already hard to game because every rating is a placement relative to other places. Text-in keeps that.

## Success metrics

- Consistency: share of active users who log at least 90% of their restaurant visits, measured against a prompted sample.
- Confirmation rate and median time-to-confirm for texted drafts.
- Week-4 and week-12 retention of text-in users compared with matched app-only users.
- Track B, if pursued: number of vetted partner integrations and entries written through them.

## Rollout

1. Dogfood text-in internally on one SMS number with a simple parser.
2. Closed beta with power users in one city, with a feedback loop on parse errors and missed place matches.
3. If Track B goes ahead, pilot the partner API with two or three vetted developers.

## Open questions

- Which channel ships first: SMS (works everywhere, costs per message), WhatsApp (rich media, needs business API approval), or Apple Messages for Business?
- Do texted entries need confirming every time, or can trusted senders auto-publish with an undo window?
- How much ranking friction is acceptable over text before people drop the comparison prompts?
- Is there appetite for a partner API at all, and what vetting would make it comfortable?

## Limitations

- The stack mapping is based on public job posts. It's a proposal, not inside knowledge of Beli's systems.
- Beli may keep its platform closed on purpose. That's a fair position, and it's why Track B is optional.

## Sources

- Beli (official site): https://beliapp.com/
- Beli careers, Software Engineer (Django, Postgres, Angular): https://beli.breezy.hr/p/f5e1ac51ce99-software-engineer
- Beli careers, Senior Backend Infrastructure Engineer (GCP, Cloud Run, Cloud SQL, Pub/Sub, Cloud Tasks): https://beli.breezy.hr/p/893b5379a9f6-senior-backend-infrastructure-engineer
- Beli CEO on data-driven dining (BU School of Hospitality): https://www.bu.edu/hospitality/2026/04/15/expedite-beli-ceo-highlights-data-driven-dining-at-hospitality-leadership-summit/
- Beli's binary-search rating system explained (Hackernoon): https://hackernoon.com/belis-binary-search-rating-system-explained

Public sources checked December 8, 2026.
