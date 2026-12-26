# Changelog

## 1.2.0 — 2026-12-26
- Motion layer (`assets/js/motion.js`): Anime.js 3.2.2 CDN reveals with
  batch stagger, spring card pops, split-word hero, red-string draw,
  rotating verdict text, animated counters and score bars — all with
  reduced-motion and CDN-failure fallbacks.
- Original spotlight hero/card glow, bento grid, border beam and shine CTA
  inspired by Aceternity UI / Magic UI / React Bits (no code copied).
- Open Peeps detective illustration (CC0 1.0, recoloured amber) with
  footer attribution; `DESIGN.md` design system added.

## 1.1.0 — 2026-12-26
- Cinematic noir redesign: full-screen hero, evidence-board visual, marquee,
  scroll reveal, magnetic CTAs, premium suspect board; mobile-first polish.
- Python stdlib CLI (`cli/flakyhunter.py`) with text/JSON/Markdown reports,
  quarantine mode and a `--fail-on-flaky` CI gate; 13 unittest tests.
- `install.sh`, optional SQL schema + scoring view (`sql/schema.sql`),
  Dockerfile (nginx), GitHub Actions for Node + Python + Docker, JSDoc types.

## 1.0.0 — 2026-12-26
- Evidence intake: paste/upload JSON & CSV, deterministic labelled sample data.
- Suspect board with stamps, search/filter/sort, pin-to-case-file interaction.
- Original flakiness statistic (flip rate × balance × shrinkage), 5-run floor.
- Quarantine export (text/JSON/Markdown), rerun cost calculator, trend report.
- Snapshot archive in localStorage with search; Markdown/JSON report export.
- 17 node --test tests for parser, stats and cost.
