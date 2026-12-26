# Architecture

Static site, ES modules, no build step, no dependencies.

| File | Role |
|---|---|
| `index.html` | Seven case sections + adoption footer; OG/Twitter meta; skip link |
| `assets/css/styles.css` | Kraft-paper corkboard: pinned sheets, tape, stamps, red string. No gradients/glass |
| `assets/js/parser.js` | JSON/CSV parsing, field aliases, status normalisation, deterministic sample data |
| `assets/js/stats.js` | Scoring method, quarantine, rerun cost, daily trend, summary |
| `assets/js/charts.js` | SVG timeline / trend / bar charts as strings (escaped) |
| `assets/js/store.js` | localStorage: last board + up to 50 snapshots |
| `assets/js/utils.js` | Escaping, formatting, download/copy, seeded PRNG |
| `assets/js/app.js` | State, rendering, event wiring, exports, share bar |
| `tests/*.test.js` | `node --test` — parser, stats, cost (17 tests) |

Data flow: input → `parseInput` → normalised runs → `analyseAll` →
board/case/quarantine/cost/trend renderers. All rendering escapes user input
(`escapeHtml`) — test names are attacker-controlled strings in shared CI exports.

Design notes: the signature interaction is the suspect board — rotated pinned
notes under a red string; clicking a pin opens the case file with its timeline
string. Stamps are rotated bordered mono labels, not badges.
