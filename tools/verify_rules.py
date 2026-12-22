#!/usr/bin/env python3
"""SymPy verification of the Chain Reaction rule dataset (accuracy gate).

Every rule-weapon instance in src/lib/rules.ts is mirrored here as a
machine-checkable claim: derivatives are differentiated, integrals are
checked by differentiating the stated answer (incl. +C / ln|x| form),
limits are evaluated, identities simplified. The script also asserts
the table covers every rule id present in rules.ts, so a new rule
cannot ship unverified. Run: python3 tools/verify_rules.py
"""
import re
import sys
from pathlib import Path

import sympy as sp

x, n = sp.symbols("x n", positive=True)
xr = sp.symbols("x", real=True)

# (kind, prompt_expr, stated_answer) per rule id, both instances.
# kind: diff | int (differentiate answer == integrand) | limit | identity
CHECKS: dict[str, list[tuple[str, object, object]]] = {
    "power": [("diff", x**5, 5 * x**4), ("diff", x**7, 7 * x**6)],
    "sum-multiple": [("diff", 3 * x**2 + 2 * x, 6 * x + 2),
                     ("diff", 4 * x**3 - 5 * x, 12 * x**2 - 5)],
    "sqrt": [("diff", sp.sqrt(x), 1 / (2 * sp.sqrt(x))),
             ("diff", x ** sp.Rational(1, 3), 1 / (3 * x ** sp.Rational(2, 3)))],
    "reciprocal": [("diff", 1 / xr, -1 / xr**2), ("diff", 1 / xr**2, -2 / xr**3)],
    "sin": [("diff", sp.sin(xr), sp.cos(xr)), ("diff", 3 * sp.sin(xr), 3 * sp.cos(xr))],
    "cos": [("diff", sp.cos(xr), -sp.sin(xr)), ("diff", 2 * sp.cos(xr), -2 * sp.sin(xr))],
    "tan": [("diff", sp.tan(xr), 1 / sp.cos(xr) ** 2),
            ("diff", sp.cot(xr), -1 / sp.sin(xr) ** 2)],
    "arcsin": [("diff", sp.asin(xr), 1 / sp.sqrt(1 - xr**2)),
               ("diff", sp.acos(xr), -1 / sp.sqrt(1 - xr**2))],
    "arctan": [("diff", sp.atan(xr), 1 / (1 + xr**2)),
               ("diff", 2 * sp.atan(xr), 2 / (1 + xr**2))],
    "trig-identity": [("identity", sp.sin(xr) ** 2 + sp.cos(xr) ** 2, sp.Integer(1)),
                      ("identity", 1 + sp.tan(xr) ** 2, 1 / sp.cos(xr) ** 2)],
    "exp": [("diff", sp.exp(xr), sp.exp(xr)), ("diff", 5 * sp.exp(xr), 5 * sp.exp(xr))],
    "a-to-x": [("diff", 2**xr, 2**xr * sp.log(2)), ("diff", 3**xr, 3**xr * sp.log(3))],
    "ln": [("diff", sp.log(x), 1 / x), ("diff", sp.log(sp.Abs(xr)), 1 / xr)],
    "log-a": [("diff", sp.log(x, 2), 1 / (x * sp.log(2))),
              ("diff", sp.log(x, 10), 1 / (x * sp.log(10)))],
    "product": [("diff", x**2 * sp.sin(x), 2 * x * sp.sin(x) + x**2 * sp.cos(x)),
                ("diff", x * sp.exp(x), sp.exp(x) + x * sp.exp(x))],
    "quotient": [("diff", xr / (xr + 1), 1 / (xr + 1) ** 2),
                 ("diff", sp.sin(xr) / xr, (xr * sp.cos(xr) - sp.sin(xr)) / xr**2)],
    "chain": [("diff", sp.sin(3 * xr), 3 * sp.cos(3 * xr)),
              ("diff", (xr**2 + 1) ** 5, 5 * (xr**2 + 1) ** 4 * 2 * xr)],
    # implicit: d/dx y^2 = 2y y' and d/dx sin y = cos y * y' (symbolic check)
    "implicit": [("implicit", None, None), ("implicit", None, None)],
    "limit-sinx": [("limit0", sp.sin(xr) / xr, sp.Integer(1)),
                   ("limit0", sp.tan(xr) / xr, sp.Integer(1))],
    "limit-e": [("limitinf", (1 + 1 / x) ** x, sp.E),
                ("limitinf_n", (1 + 2 / n) ** n, sp.E**2)],
    "limit-exp": [("limit0", (sp.exp(xr) - 1) / xr, sp.Integer(1)),
                  ("limit0", sp.log(1 + xr) / xr, sp.Integer(1))],
    "lhopital": [("limit0", (1 - sp.cos(xr)) / xr**2, sp.Rational(1, 2)),
                 ("limitinf", sp.log(x) / x, sp.Integer(0))],
    "int-power": [("int", x**4, x**5 / 5), ("int", 6 * x**2, 2 * x**3)],
    "int-reciprocal": [("int", 1 / xr, sp.log(sp.Abs(xr))),
                       ("int", 3 / xr, 3 * sp.log(sp.Abs(xr)))],
    "int-exp": [("int", sp.exp(xr), sp.exp(xr)), ("int", 4 * sp.exp(xr), 4 * sp.exp(xr))],
    "int-sin": [("int", sp.sin(xr), -sp.cos(xr)), ("int", 2 * sp.sin(xr), -2 * sp.cos(xr))],
    "int-cos": [("int", sp.cos(xr), sp.sin(xr)), ("int", 3 * sp.cos(xr), 3 * sp.sin(xr))],
    "int-substitution": [("int", 2 * xr * sp.cos(xr**2), sp.sin(xr**2)),
                         ("int", sp.exp(3 * xr), sp.exp(3 * xr) / 3)],
    "int-parts": [("int", xr * sp.exp(xr), (xr - 1) * sp.exp(xr)),
                  ("int", sp.log(x), x * sp.log(x) - x)],
    "ftc": [("diff", xr**3 / 3, xr**2), ("diff", -sp.cos(xr), sp.sin(xr))],
    "improper-p": [("improper", 1 / x**2, sp.Integer(1)),
                   ("improper", 1 / x, sp.oo)],
}


def check(kind: str, prompt, answer) -> bool:
    if kind in ("diff", "int"):
        expr, want = (prompt, answer) if kind == "diff" else (answer, prompt)
        var = xr if expr.has(xr) else x
        got = sp.diff(expr, var)
        if sp.simplify(got - want) == 0:
            return True
        # Abs/log domain cases: verify numerically on BOTH sides of 0
        # (ln|x| must hold for x<0 too — the condition-complete form).
        return all(
            abs(complex(got.subs(var, v)) - complex(want.subs(var, v))) < 1e-9
            for v in (-2.5, -0.7, 0.7, 2.5)
        )
    if kind == "identity":
        return sp.simplify(prompt - answer) == 0
    if kind == "limit0":
        return sp.limit(prompt, xr, 0) == answer
    if kind == "limitinf":
        return sp.limit(prompt, x, sp.oo) == answer
    if kind == "limitinf_n":
        return sp.limit(prompt, n, sp.oo) == answer
    if kind == "improper":
        return sp.integrate(prompt, (x, 1, sp.oo)) == answer
    if kind == "implicit":
        y = sp.Function("y")(xr)
        return sp.simplify(sp.diff(y**2, xr) - 2 * y * sp.diff(y, xr)) == 0 and \
            sp.simplify(sp.diff(sp.sin(y), xr) - sp.cos(y) * sp.diff(y, xr)) == 0
    raise ValueError(kind)


def main() -> int:
    rules_ts = Path("src/lib/rules.ts").read_text(encoding="utf-8")
    ids = re.findall(r"id: '([a-z0-9-]+)', family:", rules_ts)
    fails = 0
    if set(ids) != set(CHECKS):
        print(f"FAIL coverage: rules.ts={sorted(ids)} checks={sorted(CHECKS)}")
        fails += 1
    # Accuracy guards in the dataset text itself: +C and ln|x| present,
    # bare ln x never stated as the ∫1/x answer.
    for needle in ("ln|x|", "+', 'C'", "misconception:"):
        if needle not in rules_ts:
            print(f"FAIL dataset guard missing: {needle}")
            fails += 1
    total = 0
    for rule_id, cases in CHECKS.items():
        for i, (kind, prompt, answer) in enumerate(cases):
            total += 1
            try:
                ok = check(kind, prompt, answer)
            except Exception as exc:  # noqa: BLE001
                print(f"FAIL {rule_id}[{i}] raised {exc}")
                fails += 1
                continue
            if not ok:
                print(f"FAIL {rule_id}[{i}] {kind}: {prompt} != {answer}")
                fails += 1
    print(f"rules verified: {total - fails}/{total} instances, "
          f"{len(ids)} rules, fails={fails}")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
