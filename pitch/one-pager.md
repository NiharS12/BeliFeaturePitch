# Text a meal, Beli logs it

A pitch by Nihar Shankar

Beli is the best way to keep track of restaurants, but only when every visit gets logged. Here is a simple idea for closing that gap: let people text a visit in. There's a working demo to try.

## The problem

Beli's recommendations are only as good as the visits behind them. Logging a visit means opening the app, finding the place, and ranking it, and at a table with friends that step is easy to skip.

**Every missed visit is data Beli never gets, and a list that goes stale gets opened less.**

## The idea

1. **Text-in logging.** Send Beli a text with the restaurant, a photo, and a quick take. Beli matches the place, drafts the entry, and you confirm with a reply. The ranking comparison arrives later as a short prompt you can answer in seconds.
2. **Later, if it proves out: an official integration.** A permissioned way for approved apps and assistants to add entries on a user's behalf, on Beli's terms.

## How texting in would work

1. Text the restaurant name, a photo, and a sentence about the meal.
2. Beli matches the place and drafts the entry with your note and photos.
3. Reply to confirm, or fix anything with a tap.
4. Later, a short prompt asks the one or two comparisons that place the visit in your ranking.

## Why it helps Beli

- More visits logged means fresher rankings and better recommendations for everyone on the platform.
- A reply-based flow creates a natural re-engagement loop between visits, straight from the messages people already send.
- Text-in starts the log and the app finishes it: confirmations and ranking prompts pull people back into the app, feeding the streak habit Beli already monetizes with Weekly Streak Restore.
- It fits where Beli is already headed: the goal is more time eating out and less time in the app, and a quick text at the table does exactly that.
- Texting meets people at the table, where the meal actually happens. No new habit to build.

## Scaling it

- **Channel-agnostic by design:** the text-in flow talks to a messaging interface, not to Twilio. SMS is the first transport; WhatsApp, RCS, and Apple Messages for Business plug in behind the same interface, so no single vendor owns the channel.
- **A path off Twilio:** once volume justifies it, the same interface can run on direct carrier connections or a bring-your-own telephony provider, turning per-message fees into negotiated rates without touching the product logic.
- **Enterprise-grade integration:** tiered partner access, per-partner rate limits, audit logs, and data processing agreements make an official API, if Beli wants one later, something platforms and restaurant-tech vendors can build on under contract.
- **Built for spikes:** ranking prompts and confirmations ride queues, so a viral weekend backs up instead of dropping, and partners get delivery SLAs rather than best effort.

## The ask

Fifteen minutes over coffee to walk through the idea and a working demo of the text-in flow. I'm also interested in the team, and I'd love to talk about where I could help.

A working demo and a full product spec are available to go with this page.

Nihar Shankar, December 2026.
