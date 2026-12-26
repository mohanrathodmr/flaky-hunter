# FlakyHunter — CI Flakiness Detective

![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)
![Tests](https://img.shields.io/badge/tests-node%20--test-brightgreen.svg)
![No tracking](https://img.shields.io/badge/analytics-none-blue.svg)
![Vanilla JS](https://img.shields.io/badge/stack-vanilla%20JS-yellow.svg)
![Python CLI](https://img.shields.io/badge/CLI-Python%20stdlib-blue.svg)

Some of your tests are lying. FlakyHunter pins your CI run history to a
detective's evidence board, scores every test for flakiness with a documented
statistic, builds a quarantine list you can drop into CI config, and counts
the rerun minutes flaky tests burn. Everything runs in your browser — no
upload, no account, no analytics.

**Live:** https://flaky-hunter-scorpion21.vercel.app/

## What it does

1. **Evidence Intake** — paste JSON/CSV run history or upload a `.json`/`.csv`
   file (test, status, date, duration, run id, branch, commit). A labelled
   sample case is generated locally if you just want to look around.
2. **Suspect Board** — every test ranked by flakiness score, stamped
   FLAKY / WATCH / STABLE / FAILING / INSUFFICIENT. Search, filter, sort.
   Click a pin to open the case file.
3. **Case File** — pass/fail timeline with the red string through every flip,
   flip rate, pass rate, duration average/p95, last failure, recent runs.
4. **Flakiness Method** — flip rate weighted by pass/fail balance and shrunk
   by sample size (see [docs/METHOD.md](docs/METHOD.md)). Under 5 runs is
   never labelled flaky. Includes an interactive arithmetic playground.
5. **Quarantine List** — threshold slider; export as plain list, JSON or
   Markdown; copy or download for your CI config.
6. **Rerun Cost Calculator** — wasted CI minutes and developer hours from
   explicit assumptions you control (reruns per failure, wait multiplier,
   optional hourly cost).
7. **Trend Report & Archive** — daily failure-rate chart, worst offenders,
   Markdown/JSON report export, and searchable localStorage snapshots.

## Quick start

Open `index.html` in a browser, or serve the folder:

```bash
npx serve .
npm test        # node --test, parser + stats + cost
```

Then click **Load sample evidence**, or paste history like:

```csv
test,status,date,duration,run_id,branch,commit
checkout/pay.spec,pass,2026-12-01,42,ci-4101,main,a1b2c3d
checkout/pay.spec,fail,2026-12-02,47,ci-4102,main,a1b2c3d
```

JSON works too: an array of row objects, or `{ "runs": [...] }`. Field aliases
(`test_name`, `result`, `duration_sec`, …) and status synonyms
(`passed`/`success`/`failed`/`timeout`) are accepted; skipped rows are dropped.

## Tech

Honest stack, no build step anywhere:

- **Web app** — vanilla HTML/CSS/ES-module JavaScript (`assets/js/`:
  parser, stats, charts, store, app), JSDoc-typed, hand-drawn SVG charts,
  localStorage for snapshots. Fonts: Space Grotesk, Instrument Serif,
  JetBrains Mono. Hero photo via Unsplash.
- **CLI** — `cli/flakyhunter.py`, Python 3.10+ standard library only.
  Same aliases, synonyms and scoring formula as the web app.
- **SQL** — `sql/schema.sql`, optional Postgres/SQLite schema with a
  `test_flakiness` view that computes the same score with window functions.
- **Docker** — `Dockerfile` serves the static app with nginx.
- **CI** — GitHub Actions runs the Node tests, the Python unit tests,
  a CLI smoke test, and a Docker build on every push.

## CLI

For terminals and CI gates — same evidence, same verdicts:

```bash
./install.sh                                   # installs ~/.local/bin/flakyhunter
flakyhunter history.csv                        # ranked report
flakyhunter history.json --format json         # or: --format md
flakyhunter history.csv --quarantine 25        # names only, for CI config
flakyhunter history.csv --fail-on-flaky        # exit 1 if anything is FLAKY
cat history.csv | flakyhunter -                # stdin works too
python3 -m unittest discover cli               # CLI tests
```

## Docker

```bash
docker build -t flakyhunter .
docker run --rm -p 8080:80 flakyhunter         # http://localhost:8080
```

## Architecture

```mermaid
flowchart LR
  A[Paste / upload / sample] --> B[parser.js<br/>normalise rows]
  B --> C[stats.js<br/>score · quarantine · cost · trend]
  C --> D[charts.js<br/>SVG timeline · trend · bars]
  C --> E[app.js<br/>board · case file · exports]
  E --> F[store.js<br/>localStorage runs + snapshots]
```

Vanilla HTML/CSS/JS ES modules. No build step. The only runtime dependency
is Anime.js (CDN with vendored fallback, presentation layer only);
your CI data is never sent anywhere. User input is escaped before rendering.

## Privacy

No analytics, no tracking — your data stays in your browser (localStorage,
clearable from the Intake section).

## Design

Cinematic detective noir: black + amber lamp-light, cream evidence cards,
red string. Spotlight hero, split-word headline, rotating verdict, bento
grid and border beam are original vanilla code inspired by Aceternity UI,
Magic UI and React Bits; motion is Anime.js with reduced-motion and
CDN-failure fallbacks. Detective illustration: Open Peeps by Pablo
Stanley (CC0 1.0, via DiceBear, recoloured amber). Full system in
[DESIGN.md](DESIGN.md).

## Docs

- [docs/METHOD.md](docs/METHOD.md) — the flakiness statistic, worked examples, limitations
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — module map and data flow
- [docs/RESEARCH.md](docs/RESEARCH.md) — how flakiness is usually measured, and why this differs
- [ROADMAP.md](ROADMAP.md) · [CHANGELOG.md](CHANGELOG.md) · [CONTRIBUTING.md](CONTRIBUTING.md)

## Maintainer

**Mohan Rathod** ([@mohanrathodmr](https://github.com/mohanrathodmr)) — final-year
B.E. CSE (AI & ML) student building maintainer tools in the open.

## Licence

MIT — see [LICENSE](LICENSE).
