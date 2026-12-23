#!/usr/bin/env python3
"""Verify src/data/why_v1.json (v2.6 why-layer, plan §3.5).

Gates: completeness (31 rules + 77 lessons, ids cross-checked against
rules.ts/lessons.ts), tier requirements, bilingual presence + length
caps, no-MCQ shape, check solvability (parts/distractors disjoint),
SymPy verify specs (diff/int/identity/limit/numeric-diff), wrong form
actually differs from repair where a numeric spec exists.
KaTeX parse gate lives in src/lib/__tests__/why.test.ts (node katex).
Prints exact counts; exits nonzero on any failure.
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FAIL = []

def check(cond, msg):
    if not cond:
        FAIL.append(msg)

def main():
    data = json.loads((ROOT / "src/data/why_v1.json").read_text())
    cards = data["cards"]
    rules_src = (ROOT / "src/lib/rules.ts").read_text()
    rule_ids = re.findall(r"\n    id: '([a-z-]+)', family:", rules_src)
    lessons_src = (ROOT / "src/lib/lessons.ts").read_text()
    lesson_ids = re.findall(r"\n  L\('([\d.]+)'", lessons_src)
    check(len(rule_ids) == 31, f"rules.ts ids {len(rule_ids)}")
    check(len(lesson_ids) == 77, f"lessons.ts ids {len(lesson_ids)}")
    by_id = {}
    for c in cards:
        check(c["id"] not in by_id, f"duplicate {c['id']}")
        by_id[c["id"]] = c
    for rid in rule_ids:
        check(rid in by_id and by_id[rid]["kind"] == "rule",
              f"missing rule card {rid}")
        if rid in by_id:
            check(by_id[rid]["tier"] == "deep", f"rule {rid} not deep")
    for lid in lesson_ids:
        check(lid in by_id and by_id[lid]["kind"] == "lesson",
              f"missing lesson card {lid}")
    flagship = {"2.4.4","2.5.3","2.6","2.7","2.8","3.1","3.3","4.1",
                "5.1","5.2","5.3.2","5.3.3","5.3.4","5.3.5","5.4","6.1",
                "6.2","6.3","6.4","6.4.5","6.5","6.6","7.0","7.1"}
    for lid in flagship:
        if lid in by_id:
            check(by_id[lid]["tier"] == "deep", f"flagship {lid} not deep")

    import sympy as sp
    x = sp.symbols("x")
    ns = {"x": x, "sin": sp.sin, "cos": sp.cos, "tan": sp.tan,
          "asin": sp.asin, "atan": sp.atan, "exp": sp.exp,
          "log": sp.log, "sqrt": sp.sqrt, "abs": sp.Abs,
          "sinh": sp.sinh, "cosh": sp.cosh, "pi": sp.pi, "E": sp.E}
    def parse(expr):
        return sp.sympify(expr, locals=ns)

    counts = {"sympy": 0, "numeric": 0, "definition": 0, "checks": 0,
              "tex": 0}
    kinds = {}
    for c in cards:
        cid = c["id"]
        # bilingual + caps
        for field in ("intuition", "geometry", "rebuild", "examCue"):
            for lang in ("tr", "ar"):
                v = c[field][lang]
                check(3 <= len(v) <= 300, f"{cid}.{field}.{lang} len {len(v)}")
                check("TODO" not in v and "lorem" not in v.lower(),
                      f"{cid}.{field} placeholder")
        ar = c["intuition"]["ar"]
        check(re.search(r"[\u0600-\u06FF]", ar) is not None,
              f"{cid} intuition.ar has no Arabic")
        # tier shape
        if c["tier"] == "deep":
            check(len(c["derivation"]) >= 3, f"{cid} deep derivation <3")
            check("visual" in c, f"{cid} deep visual missing")
            check(len({ch["kind"] for ch in c["checks"]}) >= 2,
                  f"{cid} deep check kinds <2")
        else:
            check(len(c["derivation"]) >= 2, f"{cid} lite derivation <2")
            check(len(c["checks"]) >= 1, f"{cid} lite checks <1")
        for s in c["derivation"]:
            counts["tex"] += 1
            check(len(s["because"]["tr"]) <= 300
                  and len(s["because"]["ar"]) <= 300,
                  f"{cid} because too long")
        cond, misc = c["condition"], c["misconception"]
        check(misc["wrongTex"] != misc["repairTex"],
              f"{cid} wrong == repair tex")
        check(cond["counterexample"]["tex"] != cond["tex"],
              f"{cid} counterexample == condition tex")
        counts["tex"] += 4
        # no MCQ shape anywhere
        blob = json.dumps(c)
        check('"choices"' not in blob and '"options"' not in blob,
              f"{cid} MCQ shape present")
        # checks solvable / unambiguous
        for ch in c["checks"]:
            counts["checks"] += 1
            kinds[ch["kind"]] = kinds.get(ch["kind"], 0) + 1
            parts = ch["tiles"]["parts"]
            distract = ch["tiles"]["distractors"]
            check(len(parts) >= 1, f"{ch['id']} empty parts")
            check(not set(parts) & set(distract),
                  f"{ch['id']} distractor equals a part")
            check(len(set(distract)) == len(distract),
                  f"{ch['id']} duplicate distractors")
            counts["tex"] += len(parts) + len(distract)
        # SymPy verify specs
        for v in c["verify"]:
            kind = v["kind"]
            try:
                if kind == "definition":
                    counts["definition"] += 1
                    check(bool(v.get("note")), f"{cid} definition w/o note")
                elif kind == "diff":
                    counts["sympy"] += 1
                    d = sp.simplify(sp.diff(parse(v["lhs"]), x)
                                    - parse(v["rhs"]))
                    check(d == 0, f"{cid} diff {v['lhs']} != {v['rhs']}: {d}")
                elif kind == "int":
                    counts["sympy"] += 1
                    d = sp.simplify(sp.diff(parse(v["lhs"]), x)
                                    - parse(v["rhs"]))
                    check(d == 0, f"{cid} int-check {v['lhs']}: {d}")
                elif kind == "identity":
                    counts["sympy"] += 1
                    d = sp.simplify(parse(v["lhs"]) - parse(v["rhs"]))
                    check(d == 0, f"{cid} identity {v['lhs']}: {d}")
                elif kind == "limit":
                    counts["sympy"] += 1
                    at = sp.oo if v["at"] == "oo" else parse(v["at"])
                    got = sp.limit(parse(v["lhs"]), x, at)
                    check(sp.simplify(got - parse(v["rhs"])) == 0,
                          f"{cid} limit {v['lhs']} -> {got} != {v['rhs']}")
                elif kind == "numeric-diff":
                    counts["numeric"] += 1
                    a = complex(parse(v["lhs"]).subs(x, v["at"]).evalf())
                    b = complex(parse(v["rhs"]).subs(x, v["at"]).evalf())
                    check(abs(a - b) > 1e-6,
                          f"{cid} wrong==repair numerically {a} vs {b}")
                else:
                    check(False, f"{cid} unknown verify kind {kind}")
            except Exception as e:  # noqa: BLE001
                check(False, f"{cid} verify {kind} raised {e!r}")
    deep = sum(1 for c in cards if c["tier"] == "deep")
    print(f"why cards: {len(cards)} "
          f"({sum(1 for c in cards if c['kind']=='rule')} rules + "
          f"{sum(1 for c in cards if c['kind']=='lesson')} lessons), "
          f"deep {deep}, lite {len(cards)-deep}")
    print(f"checks: {counts['checks']} {dict(sorted(kinds.items()))}")
    print(f"verify: sympy {counts['sympy']}, numeric-diff "
          f"{counts['numeric']}, definition {counts['definition']}, "
          f"tex strings {counts['tex']}")
    if FAIL:
        print(f"FAIL ({len(FAIL)}):")
        for f in FAIL[:40]:
            print(" -", f)
        return 1
    print("verify_why: ALL GREEN")
    return 0

if __name__ == "__main__":
    sys.exit(main())
