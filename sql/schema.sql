-- FlakyHunter — optional SQL storage for CI run history.
--
-- The web app and CLI need no database; this schema is for teams who want
-- run history in Postgres or SQLite and the flakiness score in a view.
-- The score mirrors docs/METHOD.md exactly:
--   flipRate * (0.65 + 0.35 * balance) * runs/(runs+10) * 100
-- Window functions (LAG) work in both Postgres and SQLite 3.25+.

CREATE TABLE IF NOT EXISTS test_runs (
    id            INTEGER PRIMARY KEY,          -- use BIGSERIAL on Postgres
    test_name     TEXT    NOT NULL,
    status        TEXT    NOT NULL CHECK (status IN ('pass', 'fail')),
    run_id        TEXT,
    branch        TEXT,
    commit_sha    TEXT,
    duration_sec  REAL    CHECK (duration_sec IS NULL OR duration_sec >= 0),
    started_at    TIMESTAMP NOT NULL,
    UNIQUE (test_name, run_id)
);

CREATE INDEX IF NOT EXISTS idx_test_runs_test_time
    ON test_runs (test_name, started_at);
CREATE INDEX IF NOT EXISTS idx_test_runs_started_at
    ON test_runs (started_at);

-- One row per test, with verdict flips counted between consecutive runs.
CREATE VIEW IF NOT EXISTS test_flakiness AS
WITH ordered AS (
    SELECT
        test_name,
        status,
        duration_sec,
        LAG(status) OVER (
            PARTITION BY test_name ORDER BY started_at, id
        ) AS prev_status
    FROM test_runs
),
agg AS (
    SELECT
        test_name,
        COUNT(*)                                        AS runs,
        SUM(CASE WHEN status = 'pass' THEN 1 ELSE 0 END) AS passes,
        SUM(CASE WHEN status = 'fail' THEN 1 ELSE 0 END) AS fails,
        SUM(CASE WHEN prev_status IS NOT NULL
                  AND prev_status <> status THEN 1 ELSE 0 END) AS flips,
        AVG(duration_sec)                               AS avg_duration_sec
    FROM ordered
    GROUP BY test_name
),
scored AS (
    SELECT
        *,
        CASE WHEN runs > 1 THEN flips * 1.0 / (runs - 1) ELSE 0 END AS flip_rate,
        passes * 1.0 / runs                                          AS pass_rate
    FROM agg
)
SELECT
    test_name,
    runs,
    passes,
    fails,
    flips,
    flip_rate,
    pass_rate,
    avg_duration_sec,
    CASE WHEN runs < 5 THEN 0
         ELSE CAST(ROUND(
             flip_rate
             * (0.65 + 0.35 * (1 - ABS(pass_rate - 0.5) * 2))
             * (runs * 1.0 / (runs + 10)) * 100
         ) AS INTEGER)
    END AS score,
    CASE
        WHEN runs < 5 THEN 'INSUFFICIENT'
        WHEN fails = runs THEN 'FAILING'
        WHEN flip_rate * (0.65 + 0.35 * (1 - ABS(pass_rate - 0.5) * 2))
             * (runs * 1.0 / (runs + 10)) * 100 >= 25 THEN 'FLAKY'
        WHEN flip_rate * (0.65 + 0.35 * (1 - ABS(pass_rate - 0.5) * 2))
             * (runs * 1.0 / (runs + 10)) * 100 >= 10 THEN 'WATCH'
        ELSE 'STABLE'
    END AS stamp
FROM scored;

-- Example: the quarantine list (score >= 25), worst first.
--   SELECT test_name, score, flip_rate, runs, fails
--   FROM test_flakiness
--   WHERE runs >= 5 AND score >= 25
--   ORDER BY score DESC;
--
-- Example: daily failure rate for the trend report.
--   SELECT DATE(started_at) AS day, COUNT(*) AS total,
--          SUM(CASE WHEN status = 'fail' THEN 1 ELSE 0 END) * 1.0
--              / COUNT(*) AS fail_rate
--   FROM test_runs
--   GROUP BY DATE(started_at)
--   ORDER BY day;
