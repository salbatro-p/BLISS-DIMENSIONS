"""Pytest tests for bank_v1.json (schema, counts, coverage, traps)."""
import hashlib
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
    assert bank["version"] == 2
    assert len(problems) >= 168


def test_exactly_21_topics_each_at_least_8(problems):
    counts = Counter(p["topic"] for p in problems)
    assert set(counts) == set(ALL_TOPICS)
    assert len(counts) == 21
    for topic in ALL_TOPICS:
        assert counts[topic] >= 8, topic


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
    assert p["type"] in ("mcq", "numeric", "expression", "antiderivative", "interval", "scalar_or_dne")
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
    elif p["type"] in ("interval", "scalar_or_dne"):
        assert "choices" not in p
        answer = p["answer"]
        if p["type"] == "interval":
            assert set(answer["interval"]) == {"lo", "hi", "loOpen", "hiOpen"}
        else:
            assert answer["dne"] is True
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


# ---- v2 contract tests (dual schema, deterministic bank, pedagogy fields)
SCHEMA = BANK.parent / "bank.schema.json"


def test_json_schema_is_valid_and_bank_conforms(bank):
    from jsonschema import Draft202012Validator
    schema = json.loads(SCHEMA.read_text(encoding="utf-8"))
    Draft202012Validator.check_schema(schema)
    errors = list(Draft202012Validator(schema).iter_errors(bank))
    assert errors == [], [e.message for e in errors[:5]]


def test_json_schema_rejects_empty_and_extra_fields():
    from jsonschema import Draft202012Validator
    schema = json.loads(SCHEMA.read_text(encoding="utf-8"))
    v = Draft202012Validator(schema)
    assert list(v.iter_errors({"version": 2, "problems": []}))
    assert list(v.iter_errors({"version": 2, "problems": [], "surprise": 1}))


def test_bank_deterministic_and_hash_matches(bank):
    raw = BANK.read_bytes()
    again = (json.dumps(bank, ensure_ascii=False, indent=2, sort_keys=True,
                        allow_nan=False) + "\n").encode("utf-8")
    assert raw == again
    digest = hashlib.sha256(raw).hexdigest()
    assert (BANK.parent / "bank_v1.sha256").read_text().strip() == digest


def test_v2_pedagogy_fields(problems):
    for p in problems:
        mo = p["methodOptions"]
        assert len(mo) == 4 and len({m["id"] for m in mo}) == 4
        assert p["correctMethod"] in {m["id"] for m in mo}
        assert all(m["tr"].strip() and m["ar"].strip() for m in mo)
        assert p["hintTr"].strip() and p["hintAr"].strip()
        assert len(p["rubricStepsTr"]) == len(p["rubricStepsAr"]) == 3
        assert 800 <= p["elo"] <= 1600
        assert len(p["modeTags"]) >= 4
        if "trap" in p:
            tr = p["trap"]
            assert tr["category"] in ("sign", "missing_chain_factor",
                                      "substitution_factor", "extra_term",
                                      "domain", "constant")
            assert tr["reasonTr"].strip() and tr["reasonAr"].strip()
            assert len(tr["validLinesTex"]) == 3
            assert tr["wrongTex"] != tr["correctTex"]


def test_interval_and_dne_kinds_present(problems):
    types = Counter(p["type"] for p in problems)
    assert types["interval"] >= 2
    assert types["scalar_or_dne"] >= 2
