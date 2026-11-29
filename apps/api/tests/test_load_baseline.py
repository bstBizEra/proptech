"""The load-baseline harness's arithmetic and verdicts (WP-0045): a wrong percentile or a lenient verdict would
report a pass that was never measured. The harness itself needs a running stack; these checks do not."""

import importlib.util
import sys
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[3] / "perf" / "load_baseline.py"


@pytest.fixture(scope="module")
def lb():
    spec = importlib.util.spec_from_file_location("load_baseline", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod                     # dataclasses look their module up here
    spec.loader.exec_module(mod)
    yield mod
    sys.modules.pop(spec.name, None)


def S(lb, kind, status, ms, counted=True):
    return lb.Sample(kind, status, ms, 0.0, counted)


def test_nearest_rank_percentile(lb):
    values = list(range(1, 101))                      # 1..100
    assert lb.percentile(values, 50) == 50
    assert lb.percentile(values, 95) == 95
    assert lb.percentile(values, 99) == 99
    assert lb.percentile(values, 100) == 100
    assert lb.percentile([7], 95) == 7
    assert lb.percentile([], 95) is None
    assert lb.percentile([300, 100, 200], 50) == 200   # order of arrival does not matter


def test_warm_up_samples_are_not_counted(lb):
    samples = [S(lb, "GET /me", 200, 10) for _ in range(30)] + [S(lb, "GET /me", 200, 9999, counted=False)]
    v = lb.verdicts(samples)
    assert v["NFR-PRF-01"]["samples"] == 30 and v["NFR-PRF-01"]["p95_ms"] == 10
    assert lb.summarize(samples)["GET /me"]["max_ms"] == 10


def test_a_p95_at_or_over_the_limit_fails(lb):
    ok = [S(lb, "GET /me", 200, 100) for _ in range(95)]
    slow = [S(lb, "GET /me", 200, 500) for _ in range(5)]
    assert lb.verdicts(ok + slow)["NFR-PRF-01"]["verdict"] == "PASS"            # p95 = 100
    slower = [S(lb, "GET /me", 200, 500) for _ in range(6)]
    assert lb.verdicts(ok[:94] + slower)["NFR-PRF-01"]["verdict"] == "FAIL"    # p95 = 500, not < 500


def test_too_few_samples_is_insufficient_not_pass(lb):
    v = lb.verdicts([S(lb, lb.VALUATION, 201, 10) for _ in range(lb.MIN_SAMPLES_P95 - 1)])
    assert v["NFR-PRF-02"]["verdict"] == "INSUFFICIENT"
    assert lb.verdicts([])["NFR-REL-01"]["verdict"] == "INSUFFICIENT"


def test_no_answer_counts_as_failure_and_4xx_does_not(lb):
    base = [S(lb, "GET /me", 200, 10) for _ in range(97)]
    v = lb.verdicts(base + [S(lb, "GET /reference/locate", 404, 5)] * 2 + [S(lb, "GET /me", 0, 30000)])
    assert v["NFR-REL-01"]["failed"] == 1 and v["NFR-REL-01"]["rate_pct"] == 1.0
    assert v["NFR-REL-01"]["verdict"] == "FAIL"                                 # 1.0% is not < 1%
    assert lb.verdicts(base + [S(lb, "GET /me", 503, 10)])["NFR-REL-01"]["verdict"] == "FAIL"   # 1/98 > 1%


def test_only_successful_reads_and_issued_valuations_enter_latency(lb):
    samples = [S(lb, "GET /me", 200, 10)] * 20 + [S(lb, "GET /me", 0, 30000)] * 3 \
        + [S(lb, lb.VALUATION, 201, 50)] * 20 + [S(lb, lb.VALUATION, 429, 1)] * 5
    v = lb.verdicts(samples)
    assert v["NFR-PRF-01"]["p95_ms"] == 10 and v["NFR-PRF-02"]["samples"] == 20


def test_login_form_action_is_unescaped(lb):
    page = '<form id="kc-form-login" onsubmit="x" action="http://kc/realms/p/login-actions/authenticate?a=1&amp;b=2" method="post">'
    assert lb.login_form_action(page) == "http://kc/realms/p/login-actions/authenticate?a=1&b=2"
    with pytest.raises(RuntimeError):
        lb.login_form_action("<html>no form</html>")


def test_report_states_the_machine_and_every_verdict(lb):
    samples = [S(lb, "GET /me", 200, 10)] * 30 + [S(lb, lb.VALUATION, 201, 40)] * 25
    report = {"run": {"name": "t", "started_utc": "now", "vus": 100, "accounts": 20, "warmup_s": 1, "duration_s": 10,
                      "think_s": [1, 3]},
              "environment": {"git_revision": "abc", "cpus": 4, "memory_gib": 16, "api_process_model": "1 process"},
              "totals": {"counted": 55, "rps": 5.5}, "verdicts": lb.verdicts(samples), "per_request": lb.summarize(samples)}
    md = lb.render_markdown(report)
    assert "4 CPUs" in md and "1 process" in md
    for nfr in ("NFR-PRF-01", "NFR-PRF-02", "NFR-REL-01", "NFR-PRF-03"):
        assert nfr in md
    report["run"]["vus"] = 50
    assert "NOT TESTED" in lb.render_markdown(report)
