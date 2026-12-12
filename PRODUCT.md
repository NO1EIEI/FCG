# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Founders and small product teams running digital (SaaS) businesses who need to decide what to build or fix next. The current audience is the judges at the Grok Bot Hackathon Chiang Mai, watching a 4-minute live demo.

## Product Purpose

FCG checks competitors' claims against first-party documentation, pricing pages and public user discussion, before a team commits to building a feature. It succeeds when a founder can see on one screen:

- which claim is disputed;
- which difference is real;
- what to test cheaply;
- when to stop.

## Positioning

Evidence first. Every conclusion links to a verbatim quote from a stored source. The system searches for counter-evidence to its own recommendation. It says "conflicting" or "unknown" instead of guessing.

## Operating Context

The UI is Thai-first, with English sources and an English toggle. Live research uses Exa (contents, search, answer) and streams progress through Convex. A run takes about 15 to 40 seconds. There are no accounts: research history is tied to a session token stored in the browser.

## Capabilities and Constraints

- Input is a website URL or a short description. Follow-up questions cover only missing details, and the profile is confirmed before any competitor research starts.
- Each run compares one competitor. It is either picked from up to three Exa suggestions or entered by the user, optionally with a competitor page that mentions the user's product.
- Each run is limited to 5 searches and 6 page reads. The demo allows a burst of 5 runs, then one more every 3 minutes.
- API keys live only in Convex, never in the client or the repository.
- Authentication is out of scope for now.

## Evidence on Hand

`app/recording.json` holds a recorded Tally vs Fillout run:

- A fee claim on fillout.com/vs/tally conflicts with Tally's own payment guide.
- Tally does not support recurring payments; Fillout does.

The product has no market sizes, traffic, review percentages, sentiment scores or forecasts, and must never display invented ones.

## Product Principles

1. A claim without a stored verbatim source is never shown as fact.
2. Input the owner typed is labeled as such and never counts as independent evidence.
3. What is unknown or failed is shown next to what was found.
4. Every recommendation comes with a counterargument, a cheap test and a stop rule.

## Accessibility & Inclusion

- Available in Thai and English.
- Fully keyboard operable.
- Follows the operating system's light or dark preference.
- Respects reduced-motion settings.
