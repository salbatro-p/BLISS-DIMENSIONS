"""Pytest tests for bank_v1.json (schema, counts, coverage, traps)."""
import json
import re
from collections import Counter
from pathlib import Path

import pytest

BANK = Path(__file__).resolve().parent.parent / "src" / "data" / "bank_v1.json"

TOPICS = {
    "mat1": ["preliminaries", "functions", "limits", "continuity",
             "derivative-definition", "derivative-rules", "implicit-parametric",
             "lhopital", "extrema-optimization", "curve-sketching"],
    "mat2": ["indefinite-integrals", "substitution-parts", "rational-integrals",
             "trig-integrals", "irrational-integrals", "definite-integrals",
             "integral-derivative-mvt", "area", "volume",
             "arc-length-surface", "improper-integrals"],
}
ALL_TOPICS = [t for ts in TOPICS.values() for t in ts]
TOPIC_COURSE = {t: c for c, ts in TOPICS.items() for t in ts}


@pytest.fixture(scope="module")
def bank():
    return json.loads(BANK.read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def problems(bank):
    return bank["problems"]


def test_version_and_total_count(bank, problems):
    assert bank["version"] == 1
    assert len(problems) >= 147


def test_exactly_21_topics_each_at_least_7(problems):
    counts = Counter(p["topic"] for p in problems)
    assert set(counts) == set(ALL_TOPICS)
    assert len(counts) == 21
    for topic in ALL_TOPICS:
        assert counts[topic] >= 7, topic


def test_no_series_or_multivariable_topics(problems):
    topics = {p["topic"] for p in problems}
    assert "sequences-series" not in topics
    assert "taylor-series" not in topics
    assert "multivariable" not in topics


def test_topic_course_mapping(problems):
    for p in problems:
        assert TOPIC_COURSE[p["topic"]] == p["course"]


def test_type_mix(problems):
    counts = Counter(p["type"] for p in problems)
    assert counts["mcq"] >= 60
    assert counts["numeric"] >= 25
    assert counts["expression"] >= 20
    assert counts["antiderivative"] >= 15


def test_unique_ids(problems):
    ids = [p["id"] for p in problems]
    assert len(ids) == len(set(ids))


def test_trap_count(problems):
    assert sum(1 for p in problems if "trap" in p) >= 50


def test_requires_abs_log_several(problems):
    n = sum(1 for p in problems if p.get("answer", {}).get("requiresAbsLog") is True)
    assert n >= 3


def test_antiderivatives_only_in_mat2(problems):
    for p in problems:
        if p["type"] == "antiderivative":
            assert p["course"] == "mat2"


@pytest.fixture(scope="module")
def _ids(problems):
    return [p["id"] for p in problems]


def _load_problems():
    return json.loads(BANK.read_text(encoding="utf-8"))["problems"]


@pytest.mark.parametrize("p", _load_problems(), ids=lambda p: p["id"])
def test_problem_schema(p):
    assert re.fullmatch(rf"{p['course']}-{p['topic']}-\d{{2}}", p["id"])
    assert p["difficulty"] in (1, 2, 3)
    assert p["type"] in ("mcq", "numeric", "expression", "antiderivative")
    assert p["promptTex"].strip()
    assert "$" not in p["promptTex"]
    # Turkish + Arabic instructions non-empty; Arabic really Arabic script
    assert p["promptTr"].strip()
    assert p["promptAr"].strip()
    assert any("\u0600" <= ch <= "\u06ff" for ch in p["promptAr"])
    steps_tr, steps_ar = p["solutionStepsTr"], p["solutionStepsAr"]
    assert 2 <= len(steps_tr) <= 4
    assert len(steps_tr) == len(steps_ar)
    assert all(s.strip() for s in steps_tr + steps_ar)

    if p["type"] == "mcq":
        assert "answer" not in p
        choices = p["choices"]
        assert len(choices) == 4
        assert sum(1 for c in choices if c["correct"] is True) == 1
        assert len({c["tex"] for c in choices}) == 4
        assert all(c["tex"].strip() for c in choices)
    else:
        assert "choices" not in p
        answer = p["answer"]
        if p["type"] == "numeric":
            assert isinstance(answer["value"], (int, float))
            assert isinstance(answer["tolerance"], (int, float))
            assert answer["tolerance"] > 0
        elif p["type"] == "expression":
            assert answer["expression"].strip()
        elif p["type"] == "antiderivative":
            assert answer["expression"].endswith("+C")
            assert isinstance(answer["requiresAbsLog"], bool)
            if answer["requiresAbsLog"]:
                assert "ln(" in answer["expression"]
                assert "abs(" in answer["expression"]

    if "trap" in p:
        trap = p["trap"]
        assert len(trap["linesTex"]) == 4
        assert all(line.strip() for line in trap["linesTex"])
        assert isinstance(trap["bugLine"], int)
        assert 0 <= trap["bugLine"] <= 3
        assert trap["explanationTr"].strip()
        assert trap["explanationAr"].strip()
