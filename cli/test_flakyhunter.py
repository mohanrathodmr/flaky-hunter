"""Unit tests for the FlakyHunter CLI. Run: python3 -m unittest discover cli"""

import io
import json
import sys
import unittest
from contextlib import redirect_stdout
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import flakyhunter as fh  # noqa: E402


def history(test, statuses, duration=30):
    return [fh.Run(test=test, status=s, date=f"2026-12-{i + 1:02d}",
                   duration=duration) for i, s in enumerate(statuses)]


class TestParsing(unittest.TestCase):
    def test_csv_with_aliases_and_synonyms(self):
        runs = fh.parse_text(
            "test_name,result,started_at,duration_sec\n"
            "a.spec,passed,2026-12-01,12\n"
            "a.spec,timeout,2026-12-02,40\n"
            "a.spec,skipped,2026-12-03,0\n")
        self.assertEqual([r.status for r in runs], ["pass", "fail"])
        self.assertEqual(runs[0].duration, 12)

    def test_json_runs_object(self):
        runs = fh.parse_text(json.dumps({"runs": [
            {"test": "b.spec", "status": "success", "date": "2026-12-01"},
            {"test": "b.spec", "status": "failed", "date": "2026-12-02"},
        ]}))
        self.assertEqual(len(runs), 2)

    def test_empty_input_raises(self):
        with self.assertRaises(ValueError):
            fh.parse_text("   ")

    def test_no_usable_rows_raises(self):
        with self.assertRaises(ValueError):
            fh.parse_text("test,status\na.spec,skipped\n")


class TestScoring(unittest.TestCase):
    def test_coin_flip_test_is_flaky(self):
        [a] = fh.analyse(history("flip.spec", ["pass", "fail"] * 20))
        self.assertEqual(a.stamp, "FLAKY")
        self.assertGreaterEqual(a.score, fh.FLAKY_THRESHOLD)
        self.assertEqual(a.flips, 39)

    def test_always_passing_is_stable_with_zero_score(self):
        [a] = fh.analyse(history("calm.spec", ["pass"] * 40))
        self.assertEqual((a.stamp, a.score), ("STABLE", 0))

    def test_always_failing_is_failing_not_flaky(self):
        [a] = fh.analyse(history("broken.spec", ["fail"] * 40))
        self.assertEqual(a.stamp, "FAILING")

    def test_under_five_runs_is_insufficient(self):
        [a] = fh.analyse(history("new.spec", ["pass", "fail", "pass"]))
        self.assertEqual((a.stamp, a.score), ("INSUFFICIENT", 0))

    def test_score_matches_web_formula(self):
        # 40 runs, 18 flips, 31 passes: flipRate 18/39, balance 0.45,
        # raw 0.4615*(0.65+0.35*0.45)=0.3727, confidence 40/50=0.8
        # score = round(0.3727*0.8*100) = 30, exactly as the web app.
        runs = history("x.spec", ["pass", "fail"] * 9 + ["pass"] * 22)
        [a] = fh.analyse(runs)
        self.assertEqual((a.runs, a.flips, a.passes), (40, 18, 31))
        self.assertEqual(a.score, 30)

    def test_quarantine_respects_threshold_and_min_runs(self):
        analyses = fh.analyse(
            history("flip.spec", ["pass", "fail"] * 20)
            + history("new.spec", ["pass", "fail", "pass"]))
        names = [a.test for a in fh.quarantine(analyses, 25)]
        self.assertEqual(names, ["flip.spec"])


class TestMain(unittest.TestCase):
    def run_cli(self, argv, stdin_text):
        old_stdin = sys.stdin
        sys.stdin = io.StringIO(stdin_text)
        out = io.StringIO()
        try:
            with redirect_stdout(out):
                code = fh.main(argv)
        finally:
            sys.stdin = old_stdin
        return code, out.getvalue()

    CSV = "test,status,date\n" + "".join(
        f"flip.spec,{'pass' if i % 2 == 0 else 'fail'},2026-12-{i + 1:02d}\n"
        for i in range(20))

    def test_fail_on_flaky_exits_1(self):
        code, out = self.run_cli(["-", "--fail-on-flaky"], self.CSV)
        self.assertEqual(code, 1)
        self.assertIn("FLAKY", out)

    def test_quarantine_mode_prints_names_only(self):
        code, out = self.run_cli(["-", "--quarantine", "25"], self.CSV)
        self.assertEqual((code, out.strip()), (0, "flip.spec"))

    def test_json_format_is_parseable(self):
        code, out = self.run_cli(["-", "--format", "json"], self.CSV)
        self.assertEqual(code, 0)
        self.assertEqual(json.loads(out)["tests"][0]["stamp"], "FLAKY")


if __name__ == "__main__":
    unittest.main()
