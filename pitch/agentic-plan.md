# An agentic Beli, not an API wrapper

A design plan by Nihar Shankar

The text-in demo today runs on rules. This plan lays out how it becomes genuinely agentic: a system whose intelligence lives in models and state that Beli owns, where an LLM, if used at all, is a replaceable component and never the product.

## The principle

**If you can swap the LLM out and the product still works, it is not a wrapper.**

Three pieces carry the intelligence: a learned taste model per user, an active-learning engine that chooses which comparison to ask, and explicit agent state with a deterministic policy. An LLM may help parse messy free text, but it sits behind an interface and the system degrades gracefully to templates without it.

## The agent loop

1. **Perceive.** An inbound text becomes a structured intent: place guess, dishes, sentiment, photo. Rules and a small fine-tuned parser do this; an LLM is only an optional fallback behind an interface, never the front door.
2. **Decide.** A deterministic policy over explicit state (draft pending, comparison pending, idle) picks the next action. The driver is a testable state machine, not free-form generation.
3. **Act through tools.** Place resolution, the visit log, the taste model, the comparison scheduler, and the channel senders are plain functions with schemas. The agent never touches Beli or the carriers directly.
4. **Remember.** Per-user memory in Postgres: the log, taste-model version, conversation state, pending comparisons, delivery receipts. Memory is what makes reply two feel smarter than reply one.

## A taste model Beli owns

- Start with what Beli already collects: every pairwise ranking comparison is training data. A per-user Bradley-Terry/Elo model over places gives a latent ranking the agent can query in milliseconds.
- Grow it with place embeddings: cuisine, price, neighborhood, recency, plus features from the notes people text in. New users cold-start from city-level priors and personalize with every comparison.
- This model is the asset. It lives in Beli's own database, improves per user and per city, and no model-vendor API can hand it to you.

## Active learning, not binary search

- Binary search asks a fixed sequence of comparisons. An agentic system asks the comparison with the highest information gain under the current preference posterior, so it usually needs fewer questions and picks the ones that actually discriminate.
- Same user-facing flow: one short prompt, one tap. The intelligence is in which comparison gets asked, and it is measurable against binary search in offline replay before it ever ships.

## Evals before it ships

- Parse accuracy on a golden set of real-style text-in messages, tracked per release.
- Held-out accuracy of the taste model: given a user's past comparisons, how often does it predict the winner of a withheld one.
- Offline replay: rerun logged comparisons through new policies and models before they ship.
- A/B against plain binary search on questions asked and placement regret.
- Guardrail evals: prompt injection in inbound texts, PII leakage, off-topic handling, and refusal behavior.

## Guardrails

- Deterministic validators on every tool input and output; the LLM, when present, can propose but never directly act.
- A tool allowlist; nothing reaches Beli or a carrier except through the senders, and nothing writes without a confirmed draft.
- Prompt-injection screening on inbound text, PII minimization, rate limits, quiet hours, and a full audit log per user.

## Build plan

1. Agent core: state machine, tool layer, and memory schema. No LLM anywhere; rules-only parsing. This alone makes the demo non-scripted.
2. Taste model v1: Elo over comparison history, evaluated by offline replay.
3. Active-learning comparison selection, A/B-tested against binary search.
4. Parser upgrade: fine-tune a small model on logged parses to remove the last optional LLM dependency.
5. Ship behind the existing feature flag with eval dashboards and guardrail monitors.

## Built on Beli's stack

- Django endpoints expose the tools; Postgres holds memory and the taste model; Pub/Sub and Cloud Tasks run async comparison prompts, exactly the pattern in the product spec.
- Everything ships behind the feature flag from the spec, off by default, so Beli can dogfood it internally first.

## Open questions

- How many comparisons does a user tolerate per visit before the active-learning savings matter?
- Does the taste model feed only text-in, or does Beli want one preference model shared with the app?
- What is the floor for parse confidence before the agent asks a clarifying question instead of guessing?

Nihar Shankar, December 2026.
