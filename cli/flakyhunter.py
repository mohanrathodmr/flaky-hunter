#!/usr/bin/env python3
"""FlakyHunter CLI — the evidence board, in your terminal.

Reads CI run history (CSV or JSON, same field aliases and status synonyms
as the web app) and scores every test with the exact statistic documented
in docs/METHOD.md:

    flipRate   = status changes / (runs - 1)
    balance    = 1 - |passRate - 0.5| * 2
    raw        = flipRate * (0.65 + 0.35 * balance)
    confidence = runs / (runs + 10)
    score      = round(raw * confidence * 100)

Under 5 runs is INSUFFICIENT, never flaky. Always-failing is FAILING.
Python 3 standard library only — no dependencies, nothing uploaded.

Examples:
    python3 cli/flakyhunter.py history.csv
    python3 cli/flakyhunter.py history.json --format json
    cat history.csv | python3 cli/flakyhunter.py - --quarantine 25
    python3 cli/flakyhunter.py history.csv --fail-on-flaky   # CI gate
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import sys
from dataclasses import asdict, dataclass
from pathlib import Path

MIN_RUNS = 5
FLAKY_THRESHOLD = 25
WATCH_THRESHOLD = 10

PASS_WORDS = {"pass", "passed", "success", "succeeded", "ok", "green", "p", "true"}
FAIL_WORDS = {"fail", "failed", "failure", "error", "broken", "red", "f",
              "timeout", "timed_out", "false"}

ALIASES = {
    "test": ("test", "test_name", "testname", "name", "spec", "case", "title"),
    "status": ("status", "result", "outcome", "state", "passed"),
    "date": ("date", "timestamp", "time", "started_at", "run_date", "created_at"),
    "duration": ("duration", "duration_sec", "duration_seconds", "seconds",
                 "time_sec", "elapsed"),
    "run_id": ("run_id", "runid", "run", "build", "build_id", "id"),
    "branch": ("branch", "ref"),
    "commit": ("commit", "sha", "commit_sha"),
}


@dataclass
class Run:
    test: str
    status: str            # "pass" | "fail"
    date: str = ""
    duration: float = 0.0  # seconds
    run_id: str = ""
    branch: str = ""
    commit: str = ""


@dataclass
class Analysis:
    test: str
    runs: int
    passes: int
    fails: int
    flips: int
    flip_rate: float
    pass_rate: float
    score: int
    stamp: str             # FLAKY | WATCH | STABLE | FAILING | INSUFFICIENT
    avg_duration: float
    last_status: str


def normalise_status(raw: object) -> str | None:
    """Map a status synonym to 'pass'/'fail'; None means drop the row."""
    word = str(raw or "").strip().lower()
    if word in PASS_WORDS:
        return "pass"
    if word in FAIL_WORDS:
        return "fail"
    return None  # skipped / unknown rows are dropped, never guessed


def _pick(row: dict, field: str) -> object:
    lowered = {str(k).strip().lower(): v for k, v in row.items()}
    for alias in ALIASES[field]:
        value = lowered.get(alias)
        if value not in (None, ""):
            return value
    return None


def normalise_row(row: dict) -> Run | None:
    test = _pick(row, "test")
    status = normalise_status(_pick(row, "status"))
    if not test or not status:
        return None
    try:
        duration = float(_pick(row, "duration") or 0)
    except (TypeError, ValueError):
        duration = 0.0
    return Run(
        test=str(test).strip(),
        status=status,
        date=str(_pick(row, "date") or ""),
        duration=duration if duration > 0 else 0.0,
        run_id=str(_pick(row, "run_id") or ""),
        branch=str(_pick(row, "branch") or ""),
        commit=str(_pick(row, "commit") or "")[:12],
    )


def parse_text(text: str) -> list[Run]:
    """Parse CSV or JSON run history (auto-detected), sorted by date."""
    trimmed = text.strip()
    if not trimmed:
        raise ValueError("Nothing to analyse — the input is empty.")
    if trimmed[0] in "[{":
        data = json.loads(trimmed)
        rows = data if isinstance(data, list) else next(
            (data[k] for k in ("runs", "results", "tests")
             if isinstance(data.get(k), list)), None)
        if rows is None:
            raise ValueError('JSON must be an array, or an object with a '
                             '"runs", "results" or "tests" array.')
    else:
        rows = list(csv.DictReader(io.StringIO(trimmed)))
        if not rows:
            raise ValueError("CSV needs a header row plus at least one data row.")
    runs = [r for r in (normalise_row(row) for row in rows
                        if isinstance(row, dict)) if r]
    if not runs:
        raise ValueError("No usable rows found. Each row needs a test name "
                         "and a pass/fail status.")
    # Stable sort keeps input order for undated rows, like the web app.
    return sorted(runs, key=lambda r: r.date)


def analyse(runs: list[Run]) -> list[Analysis]:
    """Score every test; result sorted worst-first, as on the board."""
    by_test: dict[str, list[Run]] = {}
    for run in runs:
        by_test.setdefault(run.test, []).append(run)

    analyses = []
    for test, test_runs in by_test.items():
        n = len(test_runs)
        passes = sum(1 for r in test_runs if r.status == "pass")
        fails = n - passes
        flips = sum(1 for a, b in zip(test_runs, test_runs[1:])
                    if a.status != b.status)
        flip_rate = flips / (n - 1) if n > 1 else 0.0
        pass_rate = passes / n if n else 0.0
        balance = 1 - abs(pass_rate - 0.5) * 2
        confidence = n / (n + 10)
        raw = flip_rate * (0.65 + 0.35 * balance)
        score = 0 if n < MIN_RUNS else round(raw * confidence * 100)

        if n < MIN_RUNS:
            stamp = "INSUFFICIENT"
        elif fails == n:
            stamp = "FAILING"
        elif score >= FLAKY_THRESHOLD:
            stamp = "FLAKY"
        elif score >= WATCH_THRESHOLD:
            stamp = "WATCH"
        else:
            stamp = "STABLE"

        durations = [r.duration for r in test_runs if r.duration > 0]
        analyses.append(Analysis(
            test=test, runs=n, passes=passes, fails=fails, flips=flips,
            flip_rate=round(flip_rate, 4), pass_rate=round(pass_rate, 4),
            score=score, stamp=stamp,
            avg_duration=round(sum(durations) / len(durations), 2)
            if durations else 0.0,
            last_status=test_runs[-1].status,
        ))
    return sorted(analyses, key=lambda a: (-a.score, -a.flip_rate, a.test))


def quarantine(analyses: list[Analysis], threshold: int) -> list[Analysis]:
    return [a for a in analyses if a.runs >= MIN_RUNS and a.score >= threshold]


def render_text(analyses: list[Analysis], total_runs: int) -> str:
    lines = [
        "FLAKYHUNTER — CASE FILE",
        f"{total_runs} runs · {len(analyses)} tests · "
        f"{sum(1 for a in analyses if a.stamp == 'FLAKY')} flaky · "
        f"{sum(1 for a in analyses if a.stamp == 'WATCH')} on watch · "
        f"{sum(1 for a in analyses if a.stamp == 'FAILING')} always failing",
        "",
        f"{'SCORE':>5}  {'STAMP':<13}{'FLIP%':>6}  {'PASS/FAIL':<11}TEST",
    ]
    for a in analyses:
        score = "—" if a.runs < MIN_RUNS else str(a.score)
        lines.append(
            f"{score:>5}  {a.stamp:<13}{a.flip_rate * 100:>5.0f}%  "
            f"{a.passes}/{a.fails:<9}{a.test}")
    return "\n".join(lines)


def render_markdown(analyses: list[Analysis], total_runs: int) -> str:
    lines = [
        "# FlakyHunter report",
        "",
        f"{total_runs} runs across {len(analyses)} tests.",
        "",
        "| Test | Stamp | Score | Flip rate | Pass rate | Fails/Runs |",
        "|---|---|---:|---:|---:|---:|",
    ]
    for a in analyses:
        score = "—" if a.runs < MIN_RUNS else str(a.score)
        lines.append(f"| {a.test} | {a.stamp} | {score} | "
                     f"{a.flip_rate * 100:.0f}% | {a.pass_rate * 100:.0f}% | "
                     f"{a.fails}/{a.runs} |")
    lines += ["", "Method: flip-rate × balance weight × sample-size "
              "shrinkage; under 5 runs is never labelled flaky. "
              "See docs/METHOD.md."]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="flakyhunter",
        description="Score CI tests for flakiness from CSV/JSON run history.")
    parser.add_argument("input", help="history file (.csv/.json), or - for stdin")
    parser.add_argument("--format", choices=("text", "json", "md"),
                        default="text", help="report format (default: text)")
    parser.add_argument("--quarantine", type=int, metavar="SCORE",
                        help="print only tests scoring at/above SCORE, "
                             "one per line (for CI config)")
    parser.add_argument("--fail-on-flaky", action="store_true",
                        help="exit 1 if any test is stamped FLAKY (CI gate)")
    args = parser.parse_args(argv)

    try:
        text = sys.stdin.read() if args.input == "-" \
            else Path(args.input).read_text(encoding="utf-8")
        runs = parse_text(text)
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f"flakyhunter: {exc}", file=sys.stderr)
        return 2

    analyses = analyse(runs)

    if args.quarantine is not None:
        for a in quarantine(analyses, args.quarantine):
            print(a.test)
    elif args.format == "json":
        print(json.dumps({
            "generatedBy": "FlakyHunter CLI",
            "totalRuns": len(runs),
            "tests": [asdict(a) for a in analyses],
        }, indent=2))
    elif args.format == "md":
        print(render_markdown(analyses, len(runs)))
    else:
        print(render_text(analyses, len(runs)))

    if args.fail_on_flaky and any(a.stamp == "FLAKY" for a in analyses):
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
