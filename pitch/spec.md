# Text-in logging and an official integration for Beli

Draft v2, Dec 8, 2026. Product spec for two connected features: logging a Beli visit by text message, and, later, a supported way for approved tools to manage entries. Prepared by Nihar Shankar to discuss with the Beli product team.

## Summary

Beli gets better with every visit someone logs. But logging means opening the app at the moment people are least likely to: sitting at the table with friends. This spec proposes a text-in channel. You text a restaurant, a photo and a quick take, and Beli drafts the entry. The ranking step still happens, a little later, in a few taps. A working demo of this flow is ready to try. A permissioned partner API is a possible second step, not part of the first ask.

## The problem

- Visits that aren't logged in the moment often never get logged. Every missed visit makes a person's list less accurate and their recommendations weaker.
- A list that falls behind gets opened less, so the habit weakens.
- Beli's CEO has said the company wants people to spend less time in the app and more time eating out ([BU School of Hospitality, April 2026](https://www.bu.edu/hospitality/2026/04/15/expedite-beli-ceo-highlights-data-driven-dining-at-hospitality-leadership-summit/)). A quick text at the table fits that aim.
- Text-in starts the log and the app finishes it. Confirmations and ranking prompts bring people back into the app and keep streaks alive, the same habit Weekly Streak Restore is built around.

## Try it: the working demo

A standalone demo runs the text-in flow end to end without touching Beli's systems. Send it a restaurant and a take, with a photo if you like. It finds the place, drafts the entry, then asks a few this-or-that questions to rank the visit. It stops at the draft on purpose: writing to a real account should only happen with Beli's blessing. The SMS version is built too, with consent, STOP and HELP handled, and is switched off.

## Goals

- Log a visit end to end by text in under 30 seconds, photo included.
- Keep Beli's comparative ranking without a long in-app session.
- Later: give approved tools a supported, revocable way to create entries on a user's behalf.

## Non-goals

- Replacing the app's ranking interface.
- A public write API for unvetted developers.
- Auto-publishing visits without the user's confirmation.

## Track A: text-in logging

A user sends one message. Beli matches the place and drafts the entry, and the user confirms with a reply. The ranking step that makes Beli Beli stays, but moves off the dinner table.

1. The user texts a dedicated Beli number (SMS, WhatsApp, or Apple Messages for Business) with the restaurant name, a photo, and a short take.
2. Beli matches the restaurant against its own place search and drafts an entry with the note, photos and a timestamp.
3. The user replies to confirm, or taps a link to adjust details in the app.
4. Ranking happens a little later. A follow-up text or push notification asks the user to bucket the visit (the existing liked / fine / didn't like step), then one or two better-or-worse comparisons, keeping Beli's binary-search ranking.
5. The confirmed visit appears in the user's list, map and feed like any app-logged entry.

## Track B (later): an official integration

**Partner API.** Approved apps and assistants get per-user consent with scoped permissions: create and update draft entries, attach photos, read and write bookmarks, and read rankings. Every token is rate-limited, logged, and revocable by the user at any time.

**Why it could matter.** Calendar-aware logging prompts, assistant-driven entry management, and imports from photos and receipts, all inside rules Beli sets. This is a conversation for later, if text-in proves out.

## How it could fit Beli's stack

Beli's public job posts list Python and Django, Postgres, Google Cloud (Cloud Run, GKE, Cloud SQL, Pub/Sub, Cloud Tasks, Load Balancing), Docker, GitHub Actions, and TypeScript with Angular ([Software Engineer](https://beli.breezy.hr/p/f5e1ac51ce99-software-engineer), [Senior Backend Infrastructure Engineer](https://beli.breezy.hr/p/893b5379a9f6-senior-backend-infrastructure-engineer)). The plan below uses only those pieces, so the work is new services, not new infrastructure. It's a proposal from the outside, not inside knowledge.

- **Messaging ingress:** a new Cloud Run service that receives Twilio, WhatsApp or Apple Messages for Business webhooks, deployed through the existing Docker and GitHub Actions pipeline.
- **Place matching:** a Django service that calls the same place search the app already uses. If it can't match, it asks a clarifying question.
- **Draft entries:** a pending-entry state in Postgres. Confirming writes through the same code path the app uses, so a texted visit is indistinguishable from an app-logged one.
- **Ranking prompts later on:** Cloud Tasks schedules the follow-up, and push or text asks the bucket question, then one or two comparisons.
- **Partner API (Track B):** scoped, revocable tokens issued alongside Beli's existing sign-in, with rate limits at the load balancer. Piloted behind a feature flag.
- **Abuse controls:** a verified phone number bound to one account, per-account rate limits, and the same abuse checks the app already applies.

## Privacy and compliance

This section is designed to fit the rules Beli already works under, plus the ones a texting feature adds. Which obligations bind Beli today is a question for its counsel. Nothing about Beli's internal compliance is public, and this section doesn't claim otherwise.

- **TCPA, CTIA and carrier rules (SMS).** Texting is the most regulated part of this spec.
  - Every number opts in explicitly before the first message, and consent records keep the wording the person saw.
  - STOP and HELP are honored immediately.
  - Sends respect quiet hours.
  - The number completes A2P 10DLC carrier registration before launch.
  - Ranking prompts and confirmations are transactional messages to an opted-in user, which keeps them clearly within consent.
- **GDPR.** If Beli has EU users, texted visits are personal data. The design:
  - collects only what's needed (phone number, place, note, photo);
  - records a lawful basis for each message type;
  - honors access, erasure and portability requests across both entries and message logs;
  - signs data processing agreements with every processor (Twilio for messaging, Google Cloud for hosting);
  - sets retention limits on raw message content.
- **CCPA/CPRA and other US state laws.** Phone numbers and message contents are personal information under California and similar laws. The feature needs a notice at collection, deletion and correction rights that cover texted entries, and no sale or sharing of message data with partners without explicit opt-in.
- **Photo metadata.** Photos sent by text can carry location data. The pipeline strips that data before storing the photo, and only attaches a location when the user names the place.
- **Age gates.** The texting channel enforces the same minimum age as the app and doesn't knowingly collect visits from anyone below it.
- **Partner API obligations.** Track B partners act under per-user consent with scoped tokens and sign data processing agreements. They appear in a connected-apps list the user can see, and lose access as soon as consent is revoked. Every partner write is logged.

## Abuse and integrity

- Bind each texting identity to one verified Beli account and one phone number.
- Rate-limit inbound entries and cap drafts per account per day.
- Treat a photo plus a place match as a light proof of visit, and flag entries that fail both.
- Keep ranking confirmations inside signed-in or verified surfaces, since rankings drive recommendations.
- Beli's comparative ranking is already hard to game, because every rating is a relative placement, not an absolute score. Text-in should keep that property, not bypass it.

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
- Beli may keep its platform closed on purpose. This spec treats that as a real position, which is why Track B comes later and is optional.

## Sources

- Beli (official site): https://beliapp.com/
- Beli careers, Software Engineer (Django, Postgres, Angular): https://beli.breezy.hr/p/f5e1ac51ce99-software-engineer
- Beli careers, Senior Backend Infrastructure Engineer (GCP, Cloud Run, Cloud SQL, Pub/Sub, Cloud Tasks): https://beli.breezy.hr/p/893b5379a9f6-senior-backend-infrastructure-engineer
- Beli CEO on data-driven dining (BU School of Hospitality): https://www.bu.edu/hospitality/2026/04/15/expedite-beli-ceo-highlights-data-driven-dining-at-hospitality-leadership-summit/
- Beli's binary-search rating system explained (Hackernoon): https://hackernoon.com/belis-binary-search-rating-system-explained

Draft for discussion. Public sources checked Dec 8, 2026.
