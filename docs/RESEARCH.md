# Research notes

How flakiness is commonly measured, and where FlakyHunter sits.

- **Failure-rate ranking** (most CI dashboards): sorts by % failed. Simple,
  but a permanently broken test tops the list and a true coin-flip test at
  50% looks identical to one broken for half the window. FlakyHunter uses
  consecutive-run flips instead.
- **Flip / transition counting** is used in academic flaky-test studies
  (e.g. rerunning the same commit and counting verdict changes). FlakyHunter
  adapts it to history you already have — no reruns required — at the cost
  of commit-level purity (see METHOD.md limitations).
- **Wilson score interval** is the classic small-sample correction for a
  proportion. FlakyHunter's `n/(n+10)` shrinkage plays the same role for the
  flip proportion with arithmetic a maintainer can verify on paper; Wilson
  bounds are a candidate for a future "score range" display.
- **Quarantine practice**: large engineering orgs (Google, Meta, Microsoft
  write-ups) quarantine flaky tests out of the blocking path with an owner
  and an expiry. FlakyHunter exports the list; ownership/expiry belong in
  your tracker — the roadmap includes stamping both into the export.
- **Cost framing**: rerun minutes are easy to count and easy to ignore;
  developer wait time is the real bill. The calculator keeps both, with
  assumptions exposed rather than baked in.
