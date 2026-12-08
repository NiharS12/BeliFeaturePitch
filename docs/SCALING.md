# Scaling plan

The demo runs as one process with in-memory storage, which is enough for a pitch. This page covers what changes for real traffic. The design keeps those changes small.

## What already scales

- **One flow, two channels.** `core/` is a pure function: `step(state, event)` returns the new state, the replies and any side effect. It does no input or output itself, so it runs the same way in a browser, a webhook or a background worker, and it's easy to test.
- **Storage behind interfaces.** Every piece of state goes through `KeyValueStore` (`server/src/stores.ts`). To swap storage, implement `get`, `set` and `delete`. Nothing else changes.
- **Stateless webhook.** Any number of server instances can sit behind a load balancer once the stores are shared.
- **Retries are safe.** Twilio retries are deduplicated by `MessageSid`, so a retry never creates a second entry.
- **Cost and abuse caps.** Each number is rate-limited, nothing is sent while the flag is off, and the consent prompt goes out at most once a day per number.

## Production swaps

| Piece | Demo | Production |
| --- | --- | --- |
| Sessions (draft state) | Memory with a time limit | Redis, with a time limit per key |
| Message dedupe and rate windows | Memory | Redis (`SET NX` with expiry, `INCR` with expiry) |
| Consent records | Memory | Postgres, append-only, so there is an audit trail |
| Entries | Inside the session | Beli's own entries table, through an internal API |
| Place search | Built-in list, then OpenStreetMap (1 request/sec) | Beli's place database, behind `PlaceResolver` |
| Photos | Not stored | Fetch the MMS media with Twilio auth, store it in Beli's media pipeline, then delete it from Twilio |
| Ranking prompts | Inline in the text thread | Either the text thread or a push notification that opens the comparison in the app |

## Throughput and latency

- Twilio waits up to 15 seconds for a webhook. The demo resolves places inside the request with an 8-second timeout. At scale, the webhook should acknowledge right away, put the message on a queue, and send the reply through Twilio's REST API once the work is done.
- A2P 10DLC throughput depends on the brand's trust score. If the volume needs it, use a Messaging Service with a pool of numbers, or a short code.
- Ranking needs at most ⌈log₂(n+1)⌉ comparisons (about 10 for 1,000 places), so time per visit stays flat as lists grow.

## What to measure in a pilot

1. Share of visits logged within 2 hours of the meal, text-in versus in-app.
2. Completion rate from first text to ranked entry, and where people drop off: place match, confirm, bucket or compare.
3. Whether text-in users open the app more often in the following week (the "brings people back" claim).
4. Cost per logged visit in SMS fees.
