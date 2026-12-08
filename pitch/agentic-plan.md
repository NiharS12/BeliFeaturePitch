# Where the demo could go next

Nihar Shankar, December 2026

Today the demo runs on plain rules: a state machine decides what to ask next, and binary search places each visit. That's on purpose. This note covers how it could get smarter without becoming a thin layer over someone else's language model. Most of the intelligence should live in models and data Beli owns. A language model can help read messy texts, but it should be easy to swap out or switch off.

## How each text is handled

1. Read the message: Turn the text into a place guess, dishes, a rough sentiment and any photo. Rules and a small trained parser do most of this. A language model is an optional fallback for messages they can't parse.
2. Decide the next step: A fixed policy looks at where the conversation is (draft waiting, comparison waiting, nothing pending) and picks the next message. The demo's `core/` package already works this way, and it's fully tested.
3. Act through tools: Place search, the visit log, the ranking model and the message senders are ordinary functions with defined inputs. Nothing talks to Beli or a carrier directly.
4. Remember: Each user's log, conversation state, pending comparisons and delivery receipts live in Postgres.

## A taste model

Every comparison a user answers is training data. A per-user Bradley-Terry or Elo model over places gives a ranking the system can query instantly. Over time it can add place features (cuisine, price, neighborhood, how recently someone went) and features from the notes people text in. New users would start from city-level averages and get more personal with each comparison.

That model would sit in Beli's database and improve with use, which is the part worth owning.

## Asking better questions

Binary search asks a fixed sequence of comparisons. With a preference model, the system can instead ask whichever comparison it's least sure about, which usually means fewer questions. The user sees the same thing: one short prompt, one tap. Before shipping, it can be checked against binary search by replaying past comparisons.

## Testing before it ships

- Parse accuracy on a fixed set of realistic text-ins, tracked every release.
- How often the taste model predicts the winner of a comparison it hasn't seen.
- Replays of logged comparisons through any new model or policy.
- An A/B test against binary search on questions asked and how far off placements end up.
- Safety checks: instructions hidden in incoming texts, leaks of personal data, off-topic messages.

## Guardrails

Every tool checks its inputs and outputs. If a language model is used, it can suggest an action but can't take one. Only the senders can reach Beli or a carrier, and nothing is written without a confirmed draft. Incoming texts are screened, personal data is kept to a minimum, and every user's actions are logged.

## Build order

1. Conversation core, tools and memory, with no language model. The demo has most of the first part.
2. Taste model v1: Elo over past comparisons, checked by replay.
3. Smarter question choice, A/B tested against binary search.
4. A small trained parser to replace the optional language-model fallback.
5. Ship behind a feature flag, off by default, so Beli can try it internally first.

## Open questions

- How many comparisons will people answer per visit before the savings stop mattering?
- Should the taste model serve only text-in, or one model shared with the app?
- How confident should the parser be before it asks a clarifying question instead of guessing?
