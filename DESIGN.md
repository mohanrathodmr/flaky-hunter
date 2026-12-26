# FlakyHunter — DESIGN.md

Design system for the FlakyHunter landing page and tool UI. Drop this file
into any AI coding session before touching the UI; it is the source of truth.
Style chosen: **cinematic detective noir** — an evidence board under a desk
lamp, not a SaaS dashboard. It fits the audience (CI/platform engineers who
have seen a thousand purple-gradient devtools) and the product metaphor
(suspects, pins, red string, stamps, case files) is the interface itself.

## Tokens

| Token | Value | Use |
|---|---|---|
| `--black` | `#060504` | Page background, near-black warm |
| `--panel` / `--panel-2` | `#0e0c09` / `#14110c` | Cards, inputs |
| `--line` / `--line-soft` | `#2a2115` / `#1d1710` | Borders, hairlines |
| `--amber` / `--amber-hi` | `#e8a33d` / `#f6bc5e` | Lamp light, primary CTA, accents |
| `--red` / `--red-deep` | `#d92b2b` / `#8f1717` | String, pins, FLAKY stamp |
| `--cream` / `--paper` | `#f3ead9` / `#f1e7d0` | Text on black / evidence cards |
| `--ink` | `#241a0e` | Text on paper |
| `--muted` / `--faint` | `#a2937b` / `#6f6350` | Secondary / tertiary text |
| `--green` | `#4c9a5b` | STABLE stamp, passing runs only |

Rules: solid colours only. The single exception is lamp light — radial
amber glows (hero spotlight, card spotlight) and the conic border beam.
No purple/blue gradients, no glassmorphism, no emoji icons.

## Type

- Display/UI: **Space Grotesk** (700 uppercase headlines, tight tracking).
- Accent serif italic: **Instrument Serif** — one italic word per headline
  ("lying.", "Verdict", "board"), handwritten notes on evidence cards.
- Mono: **JetBrains Mono** — eyebrows (`.74rem`, `.34em` tracking), stamps,
  test names, formulas, chips. Mono = evidence; never body copy.
- Scale: hero `clamp(3.4rem, 9vw, 7.6rem)`, section mega
  `clamp(2.6rem, 6.5vw, 5rem)`, body 17px / 1.6.

## Layout (Land-book polish)

- Max width 1240px, side padding `clamp(20px, 5vw, 56px)`.
- Full-viewport hero: copy left, tilted evidence board right, scroll cue,
  rotated amber marquee as the section break.
- Honest-numbers strip (25 / 5 / 0 / 100) instead of fake social proof —
  every number on the page must be a real product fact.
- Numbered case-file sections (01 Intake … 07 Trend), giant outlined
  footer wordmark, CTA repeated in hero and footer.
- Evidence cards are paper-coloured, slightly rotated, pinned; hover
  straightens and lifts them. Stamps are rotated mono outlines.

## Motion

Library: **Anime.js 3.2.2** via jsDelivr CDN, with a vendored MIT copy
(`assets/js/vendor/anime.min.js`) loaded automatically if the CDN is
blocked or offline (`assets/js/motion.js` is the only presentation
script; scoring logic in
`app.js`/`stats.js` never animates).

- Hero: split-word rise (stagger 110ms, easeOutExpo), evidence cards pop
  with spring `spring(1, 80, 11, 0)`, red string draws itself
  (`strokeDashoffset`), rotating verdict word (FLAKY → ON WATCH →
  QUARANTINED → CASE CLOSED, 2.6s).
- Scroll: `.reveal` blocks fade-up 34px, batched siblings stagger 90ms.
- Counters count up (easeOutExpo), score bars spring to width.
- Magnetic CTAs pull toward the cursor and spring back on leave;
  primary CTA has a shine sweep; hero background/board parallax on scroll.
- Pointer spotlight: hero lamp and bento/move cards track `--mx/--my`
  (rAF-throttled).
- Border beam: conic-gradient amber point travelling the featured bento
  cell's frame (`@property --beam-angle`, 5.5s linear).

### Fallbacks & accessibility (non-negotiable)

- `prefers-reduced-motion`: no animation, no loops, everything visible,
  beam frozen, rotating word static.
- CDN failure: IntersectionObserver + CSS transitions still reveal;
  counters/bars jump to final values. A 3s inline timer force-reveals if
  the motion layer never loads; `<noscript>` shows everything.
- Content is never hidden waiting on JS that may not arrive
  (`.motion-pending` only pre-hides hero words, and is always removed).
- Focus-visible amber outline, skip link, aria labels on interactive
  suspects, `aria-live` on result messages.

## Patterns & credits

Original vanilla implementations **inspired by** (no code copied from):

- **Aceternity UI** — spotlight hero, card spotlight glow.
- **Magic UI** — border beam, bento grid, shine button, marquee.
- **React Bits** — animated split text, rotating verdict text.
- **Motion / Anime.js** — spring + stagger vocabulary (Anime.js shipped).
- **Land-book** — landing hierarchy: hero → marquee → moves → bento →
  honest numbers → tool → footer CTA.

Illustration: **Open Peeps** by Pablo Stanley, **CC0 1.0**
(`assets/img/open-peeps-detective.svg`, generated via DiceBear's Open
Peeps style, shirt recoloured `#78e185` → amber `#e8a33d`; licence
metadata is embedded in the SVG). unDraw / 3dicons were considered;
Open Peeps' hand-drawn line fits the evidence-board world best, and CC0
keeps the repo clean. Attribution is shown in the page footer anyway.

Hero backdrop: Unsplash city-night photo (darkened 64% under the lamp).

## Don'ts

- No invented metrics, testimonials, logos or user counts.
- No second accent colour; red is evidence, amber is light, green is pass.
- No cartoon/3D illustration, no stock "team pointing at dashboard".
- Don't animate the suspect board data itself — stamps must stay readable.
- Don't break the 17 JS + 13 Python tests for a visual change.
