# Texting a visit into Beli

Nihar Shankar, December 2026

Logging a visit in Beli means opening the app, finding the place and ranking it. At a table with friends that's easy to put off, and "later" often turns into never. I built a small prototype that lets you text the visit in instead.

Demo: https://nihars12.github.io/BeliFeaturePitch/

## What it does

You send something like "Lucali, Brooklyn - worth the wait", with a photo if you have one. It finds the place and shows you a draft, and you reply to save it. Then it asks how you felt (I liked it, it was fine, I didn't like it) and one or two this-or-that questions to place the visit on your list. That's the same comparison step the app uses.

The ranking doesn't have to happen at the table. In a real version it could come later, as a text or a push notification.

## Why it could help Beli

More logged visits means more accurate lists and better recommendations. Each texted visit is also a reason to open the app to confirm or rank it, which helps keep streaks going, the habit Weekly Streak Restore is built on.

It also fits what Beli's CEO has said she wants: people spending less time in the app and more time eating out ([BU School of Hospitality, April 2026](https://www.bu.edu/hospitality/2026/04/15/expedite-beli-ceo-highlights-data-driven-dining-at-hospitality-leadership-summit/)).

## Beyond SMS

SMS is only the first channel. The flow talks to a messaging layer, so WhatsApp, RCS or Apple Messages for Business could sit behind it later without changing the logic. If Beli ever wanted a partner API, the consent, rate-limit and audit pieces would carry over. I'd treat both as later questions.

## What I'm asking for

Fifteen minutes over coffee to show you the demo and hear how your team thinks about logging. I'd also like to learn more about the team and where I might be useful.

The spec and code are at https://github.com/NiharS12/BeliFeaturePitch.
