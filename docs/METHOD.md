# The FlakyHunter Method

An original, deliberately simple statistic. It answers one question:
*how often does this test change its verdict between consecutive runs,
and how much should we trust that measurement?*

## Formula

```
flipRate   = status changes / (runs − 1)          0..1
balance    = 1 − |passRate − 0.5| × 2             1 at 50/50, 0 at all-same
raw        = flipRate × (0.65 + 0.35 × balance)
confidence = runs / (runs + 10)                   shrinkage
score      = round(raw × confidence × 100)        0..100
```

Stamps: score ≥ 25 **FLAKY**, 10–24 **WATCH**, < 10 **STABLE**.
Fewer than 5 runs: **INSUFFICIENT**, score withheld. 100% failures:
**FAILING** regardless of score.

## Why these ingredients

- **Flip rate, not failure rate.** A test failing 50% of runs in one long
  block (broken Monday, fixed Friday) is not flaky; a test alternating
  pass/fail on the same commit is. Consecutive-run flips separate the two.
  Failure rate alone cannot.
- **Balance weight (0.65–1.0).** The purest flake is a coin flip. Balance
  nudges 50/50 tests up without letting a rarely-failing test (balance ≈ 0.1)
  be convicted on a couple of flips.
- **Shrinkage `n/(n+10)`.** A Bayesian-flavoured prior: at 5 runs confidence
  is 0.33, at 40 runs 0.80, at 90 runs 0.90. Small samples must flip a lot
  to score; large samples speak for themselves. This is why the hard
  5-run floor plus shrinkage beats a raw percentage.
- **FAILING is its own stamp.** Quarantining an always-red test hides a real
  bug. The method refuses to call it flaky.

## Worked examples

| History | flipRate | balance | confidence | Score | Stamp |
|---|---:|---:|---:|---:|---|
| 40 runs, alternating | 1.00 | 1.00 | 0.80 | 80 | FLAKY |
| 40 runs, 17 fails scattered | ~0.64 | 0.85 | 0.80 | ~39 | FLAKY |
| 40 runs, 2 isolated fails | 0.10 | 0.10 | 0.80 | ~5 | STABLE |
| 6 runs, alternating | 1.00 | 1.00 | 0.38 | 38 | FLAKY (small sample — treat with care) |
| 4 runs, alternating | 1.00 | 1.00 | — | withheld | INSUFFICIENT |
| 40 runs, all fail | 0.00 | 0.00 | 0.80 | 0 | FAILING |

## Limitations (read before quarantining)

- **Order matters.** Runs are sorted by date; missing dates fall back to row
  order and are flagged in the UI. Shuffled input gives a shuffled verdict.
- **Commits are shown, not modelled.** A flip across a big merge is weaker
  evidence than a flip on the same commit. v1 does not weight by commit —
  check the case file's commit column before acting.
- **Branch mixing.** Feature-branch failures can inflate flips. Filter your
  export to one branch for the cleanest read.
- **Thresholds are policy, not physics.** 25/10 are defaults chosen so the
  sample case separates cleanly; the quarantine slider exists because your
  team's tolerance is yours.
- **Duration is not evidence.** Slow tests are not flaky tests; duration only
  feeds the rerun-cost estimate.
