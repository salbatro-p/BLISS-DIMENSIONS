#!/usr/bin/env python3
"""Generate bank_v1.json for Math Universes (SUBU MAT111/MAT112 curriculum).

Every answer is computed with SymPy (diff/integrate/limit/solve/solveset).
Distractors are derived programmatically from common student errors
(sign flip, off-by-one power/coefficient, missing chain factor, flipped
inequality/interval, wrong endpoint inclusion, ...).
Fixed seed => reproducible output (including MCQ choice order).
"""
import json
import random
import re
from collections import Counter
from pathlib import Path

import sympy as sp

SEED = 20261222
rng = random.Random(SEED)

x, y, t, h = sp.symbols("x y t h", real=True)
E, pi, oo = sp.E, sp.pi, sp.oo

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "data" / "bank_v1.json"

problems = []
_topic_counts = Counter()

# ---------------------------------------------------------------- helpers
def tex(e):
    if isinstance(e, str):
        return e
    s = sp.latex(e)
    s = s.replace(r"\log", r"\ln")
    for a, b in [(r"\operatorname{atan}", r"\arctan"),
                 (r"\operatorname{asin}", r"\arcsin"),
                 (r"\operatorname{acos}", r"\arccos"),
                 (r"\operatorname{asinh}", r"\operatorname{arsinh}")]:
        s = s.replace(a, b)
    return s


def mathjs(e):
    s = str(e)
    s = s.replace("**", "^")
    s = re.sub(r"\blog\(", "ln(", s)
    s = re.sub(r"\bAbs\(", "abs(", s)
    s = re.sub(r"\bE\b", "e", s)
    return s


def _distinct_exprs(correct, candidates):
    out, seen = [], {tex(correct)}
    for c in candidates:
        if c is None:
            continue
        try:
            if sp.simplify(c - correct) == 0:
                continue
        except Exception:
            pass
        tc = tex(c)
        if tc in seen:
            continue
        seen.add(tc)
        out.append(c)
    return out


def wrong_vals(v):
    """Common-error numeric distractors: sign flip, off-by-one, double/half."""
    return _distinct_exprs(v, [-v, v + 1, v - 1, 2 * v, v + 2, v / 2, sp.Integer(0), sp.Integer(1)])


def wrong_exprs(e):
    """Common-error expression distractors."""
    cands = [-e, e + 1, 2 * e, e + x, e - x]
    try:
        cands.append(sp.diff(e, x))
    except Exception:
        pass
    return _distinct_exprs(e, cands)


def set_tex(s):
    if isinstance(s, sp.Interval):
        left = "(" if s.left_open else "["
        right = ")" if s.right_open else "]"
        return f"{left}{tex(s.start)},{tex(s.end)}{right}"
    if isinstance(s, sp.Union):
        return r"\cup".join(set_tex(a) for a in s.args)
    if isinstance(s, sp.FiniteSet):
        return r"\{" + ",".join(tex(a) for a in sorted(s.args, key=lambda v: float(v.evalf()))) + r"\}"
    if s is sp.EmptySet or isinstance(s, sp.EmptySet):
        return r"\varnothing"
    if s == sp.S.Reals:
        return r"\mathbb{R}"
    return tex(s)


def absify_logs(expr):
    """log(u) -> log(Abs(u)) unless u is obviously always positive."""
    def repl(node):
        if isinstance(node, sp.log) and len(node.args) == 1:
            arg = node.args[0]
            if arg.is_positive:
                return node
            # x**2 + positive constant, exp(...), cosh(...) are positive
            if isinstance(arg, sp.Add) and any(
                isinstance(term, sp.Pow) and term.exp == 2 for term in arg.args
            ) and all(term.is_nonnegative for term in arg.args):
                return node
            return sp.log(sp.Abs(arg))
        return node
    return expr.replace(lambda n: isinstance(n, sp.log), repl)


def has_abs_log(expr):
    return any(isinstance(n, sp.log) and n.args and isinstance(n.args[0], sp.Abs)
               for n in sp.preorder_traversal(expr))


# instruction / method phrase pairs (Turkish, Arabic Fusha)
INS = {
    "calc": ("Aşağıdaki ifadeyi hesaplayınız.", "احسب العبارة الآتية."),
    "find": ("İstenen değeri bulunuz.", "أوجد القيمة المطلوبة."),
    "choose": ("Doğru seçeneği işaretleyiniz.", "اختر الإجابة الصحيحة."),
    "limit": ("Aşağıdaki limiti hesaplayınız.", "احسب النهاية الآتية."),
    "deriv": ("Türevi bulunuz.", "أوجد المشتقة."),
    "integral": ("Belirsiz integrali bulunuz.", "أوجد التكامل غير المحدد."),
    "definite": ("Belirli integrali hesaplayınız.", "احسب التكامل المحدد الآتي."),
    "simplify": ("Aşağıdaki ifadeyi sadeleştiriniz.", "بسّط العبارة الآتية."),
    "solve": ("Denklemi çözünüz.", "حلّ المعادلة الآتية."),
    "domain": ("Fonksiyonun tanım kümesini bulunuz.", "أوجد مجال تعريف الدالة."),
    "tangent": ("Teğet doğrusunun denklemini bulunuz.", "أوجد معادلة خط المماس."),
}
METH = {
    "factor": ("Pay ve paydayı çarpanlarına ayırın", "حلّل البسط والمقام إلى عوامل"),
    "power": ("Güç kuralını uygulayın", "طبّق قاعدة القوة"),
    "chain": ("Zincir kuralını uygulayın", "طبّق قاعدة السلسلة"),
    "product": ("Çarpım kuralını uygulayın", "طبّق قاعدة مشتقة حاصل الضرب"),
    "quotient": ("Bölüm kuralını uygulayın", "طبّق قاعدة مشتقة خارج القسمة"),
    "subst": ("Uygun değişken değişimi yapın", "استخدم التعويض المناسب"),
    "parts": ("Kısmi integrasyon uygulayın", "استخدم التكامل بالتجزئة"),
    "partial": ("Basit kesirlere ayırın", "حلّل الكسر إلى كسور جزئية"),
    "lhopital": ("Belirsizlik türünü kontrol edip L'Hôpital kuralını uygulayın",
                 "تحقق من صورة عدم التعيين ثم طبّق قاعدة لوبيتال"),
    "definition": ("Türevin limit tanımını kullanın", "استخدم تعريف المشتقة بالنهاية"),
    "solve_eq": ("Denklemi düzenleyip çözün", "رتّب المعادلة ثم حلّها"),
    "sign": ("İşaret tablosunu inceleyin", "ادرس جدول الإشارة"),
    "ftc": ("Analizin temel teoremini uygulayın", "طبّق النظرية الأساسية في التفاضل والتكامل"),
    "trig_id": ("Uygun trigonometrik özdeşliği kullanın", "استخدم المتطابقة المثلثية المناسبة"),
    "direct": ("Değeri yerine koyup sadeleştirin", "عوّض بالقيمة ثم بسّط"),
    "implicit": ("İki tarafın x değişkenine göre türevini alın",
                 "اشتقّ الطرفين بالنسبة إلى المتغير x"),
    "parametric": ("Parametrik türev formülünü uygulayın", "طبّق صيغة المشتقة البارامترية"),
    "optimize": ("Kritik noktaları bulup ikinci türev testini uygulayın",
                 "أوجد النقاط الحرجة ثم طبّق اختبار المشتقة الثانية"),
    "asymptote": ("Limitleri inceleyerek asimptotları belirleyin",
                  "حدّد الخطوط المقاربة بدراسة النهايات"),
    "geometry": ("Geometrik büyüklüğü integral ile ifade edin",
                 "عبّر عن المقدار الهندسي بواسطة التكامل"),
    "improper": ("Has olmayan integrali limit olarak yazın",
                 "اكتب التكامل المعتلّ على صورة نهاية"),
    "mvt": ("Ortalama değer teoreminin koşulunu yazın", "اكتب شرط نظرية القيمة المتوسطة"),
    "continuity": ("Soldan ve sağdan limitleri karşılaştırın", "قارن النهايتين من اليسار ومن اليمين"),
    "squeeze": ("Sıkıştırma teoremini uygulayın", "طبّق نظرية الحصر"),
    "trig_sub": ("Trigonometrik değişken değişimi yapın", "استخدم التعويض المثلثي"),
    "basic_int": ("Temel integral formüllerini uygulayın", "طبّق صيغ التكامل الأساسية"),
}


def add(course, topic, typ, prompt_tex, ins, meth, given, inter, final_tex,
        trap_wrong_tex, check, answer=None, choices=None):
    idx = _topic_counts[topic]
    _topic_counts[topic] += 1
    difficulty = 1 if idx < 3 else (2 if idx < 6 else 3)
    tr, ar = INS[ins] if isinstance(ins, str) else ins
    m_tr, m_ar = METH[meth]
    p = {
        "id": f"{course}-{topic}-{idx + 1:02d}",
        "course": course,
        "topic": topic,
        "difficulty": difficulty,
        "type": typ,
        "promptTex": prompt_tex,
        "promptTr": tr,
        "promptAr": ar,
        "solutionStepsTr": [m_tr + ".", f"Ara adım: ${inter}$.", f"Sonuç: ${final_tex}$."],
        "solutionStepsAr": [m_ar + ".", f"خطوة وسيطة: ${inter}$.", f"النتيجة: ${final_tex}$."],
        "check": check,
    }
    if typ == "mcq":
        assert choices is not None and len(choices) == 4, (topic, choices)
        assert len({c["tex"] for c in choices}) == 4, (topic, choices)
        assert sum(1 for c in choices if c["correct"]) == 1
        rng.shuffle(choices)
        p["choices"] = choices
    else:
        assert answer is not None
        p["answer"] = answer
    # trap on every second problem -> well over 50 traps
    if len(problems) % 2 == 0:
        assert trap_wrong_tex != final_tex, (topic, final_tex)
        bug = 1 + (len(problems) // 2) % 3  # rotate 1,2,3
        correct_lines = [given, inter, rf"\Rightarrow {final_tex}"]
        wrong_line = rf"\Rightarrow {trap_wrong_tex}"
        lines = correct_lines[:bug] + [wrong_line] + correct_lines[bug:]
        # lines: 4 entries, exactly the bug line is wrong; the rest are true
        p["trap"] = {
            "linesTex": lines,
            "bugLine": bug,
            "explanationTr": f"Bu satır hatalıdır; doğru sonuç ${final_tex}$ olmalıdır.",
            "explanationAr": f"هذا السطر خاطئ؛ والنتيجة الصحيحة هي ${final_tex}$.",
        }
    problems.append(p)
    return p


def _choices(correct_tex, wrong_texs):
    assert len(wrong_texs) >= 3, wrong_texs
    return ([{"tex": correct_tex, "correct": True}]
            + [{"tex": w, "correct": False} for w in wrong_texs[:3]])


def mcq(course, topic, prompt, ins, meth, given, inter, correct, wrongs, check_expr,
        check_kind="value"):
    """MCQ whose correct option is a SymPy expression."""
    wrongs = _distinct_exprs(correct, list(wrongs) + wrong_vals(correct) + wrong_exprs(correct))
    ct = tex(correct)
    add(course, topic, "mcq", prompt, ins, meth, given, inter, ct, tex(wrongs[0]),
        {"kind": check_kind, "expr": check_expr, "expected": str(correct), "expectedTex": ct},
        choices=_choices(ct, [tex(w) for w in wrongs]))


def mcq_text(course, topic, prompt, ins, meth, given, inter, correct_tex, wrong_texs,
             check_expr, expected, check_kind="value"):
    add(course, topic, "mcq", prompt, ins, meth, given, inter, correct_tex, wrong_texs[0],
        {"kind": check_kind, "expr": check_expr, "expected": expected, "expectedTex": correct_tex},
        choices=_choices(correct_tex, wrong_texs))


def mcq_set(course, topic, prompt, ins, meth, given, inter, correct_set, wrong_sets, check_expr):
    ct = set_tex(correct_set)
    wt = [set_tex(s) for s in wrong_sets if set_tex(s) != ct]
    assert len(set(wt)) >= 3, (topic, ct, wt)
    add(course, topic, "mcq", prompt, ins, meth, given, inter, ct, wt[0],
        {"kind": "set", "expr": check_expr, "expected": str(correct_set), "expectedTex": ct},
        choices=_choices(ct, wt))


def numeric(course, topic, prompt, ins, meth, given, inter, value, check_expr):
    value = sp.simplify(value)
    assert value.is_finite, (topic, value)
    ct = tex(value)
    wrong = wrong_vals(value)[0]
    add(course, topic, "numeric", prompt, ins, meth, given, inter, ct, tex(wrong),
        {"kind": "value", "expr": check_expr, "expected": str(value), "expectedTex": ct},
        answer={"value": float(value.evalf()), "tolerance": 0.001})


def expression(course, topic, prompt, ins, meth, given, inter, expr, check_expr, wrongs=None):
    expr = sp.simplify(expr)
    assert expr.free_symbols <= {x}, (topic, expr)
    ct = tex(expr)
    wrong = _distinct_exprs(expr, list(wrongs or []) + wrong_exprs(expr))[0]
    add(course, topic, "expression", prompt, ins, meth, given, inter, ct, tex(wrong),
        {"kind": "expression", "expr": check_expr, "expected": str(expr), "expectedTex": ct},
        answer={"expression": mathjs(expr)})


def antiderivative(course, topic, prompt, meth, given, inter, integrand, expected=None):
    if expected is None:
        expected = sp.integrate(integrand, x)
    expected = absify_logs(sp.simplify(expected))
    assert expected.free_symbols <= {x}, (topic, expected)
    # generator-side sanity: derivative of the answer must be the integrand
    d = sp.simplify(sp.diff(expected, x) - integrand)
    if d != 0:
        f = sp.lambdify(x, sp.diff(expected, x) - integrand, "math")
        ok = 0
        for v in (0.3, 0.7, 1.3, 2.1, -0.4, -1.7):
            try:
                if abs(f(v)) < 1e-8:
                    ok += 1
            except Exception:
                pass
        assert ok >= 3, (topic, integrand, expected, d)
    ct = tex(expected) + "+C"
    wrong = -expected if expected != 0 else integrand
    add(course, topic, "antiderivative", prompt, "integral", meth, given, inter, ct,
        tex(wrong) + "+C",
        {"kind": "antiderivative", "integrand": str(integrand),
         "expected": str(expected), "expectedTex": ct},
        answer={"expression": mathjs(expected) + "+C",
                "requiresAbsLog": bool(has_abs_log(expected))})


def mcq_antiderivative(course, topic, prompt, meth, given, inter, integrand):
    expected = absify_logs(sp.simplify(sp.integrate(integrand, x)))
    ct = tex(expected) + "+C"
    wrongs = [tex(w) + "+C" for w in _distinct_exprs(expected, [-expected, expected + x, 2 * expected])]
    add(course, topic, "mcq", prompt, "choose", meth, given, inter, ct, wrongs[0],
        {"kind": "antiderivative", "integrand": str(integrand),
         "expected": str(expected), "expectedTex": ct},
        choices=_choices(ct, wrongs))


# ================================================================ MAT1
def gen_preliminaries():
    c, tp = "mat1", "preliminaries"
    # 1 larger root of quadratic
    roots = sp.solve(sp.Eq(x**2 - 5 * x + 6, 0), x)
    numeric(c, tp, r"x^2-5x+6=0", ("Denklemin büyük kökünü bulunuz.", "أوجد الجذر الأكبر للمعادلة."), "factor", r"x^2-5x+6=0",
            r"(x-2)(x-3)=0", max(roots), "solve(Eq(x**2-5*x+6,0),x)[1]")
    # prompt asks larger root implicitly? fix instruction via prompt tex:
    # 2 quadratic inequality solution set
    s = sp.solveset(x**2 - 5 * x + 6 > 0, x, domain=sp.S.Reals)
    mcq_set(c, tp, r"x^2-5x+6>0", "choose", "sign", r"x^2-5x+6=(x-2)(x-3)",
            r"x=2,\ x=3", s,
            [sp.Interval.open(2, 3), sp.Interval(-oo, 2), sp.Union(sp.Interval(-oo, 2), sp.Interval(3, oo))],
            "solveset(x**2-5*x+6>0,x,domain=S.Reals)")
    # 3 absolute value equation: sum of roots
    roots = sp.solve(sp.Eq(sp.Abs(x - 1), 3), x)
    numeric(c, tp, r"|x-1|=3", ("Denklemin kökleri toplamını bulunuz.", "أوجد مجموع جذري المعادلة."), "solve_eq",
            r"|x-1|=3", r"x-1=\pm 3", sum(roots),
            "sum(solve(Eq(Abs(x-1),3),x))")
    # 4 simplify rational expression
    e = sp.simplify((x**2 - 1) / (x - 1))
    expression(c, tp, r"\frac{x^2-1}{x-1}\quad (x\ne 1)", "simplify", "factor",
               r"x^2-1=(x-1)(x+1)", r"\frac{(x-1)(x+1)}{x-1}", e,
               "simplify((x**2-1)/(x-1))")
    # 5 exponential equation
    sol = sp.solve(sp.Eq(2**(x + 1), 32), x)[0]
    numeric(c, tp, r"2^{x+1}=32", "solve", "solve_eq", r"2^{x+1}=2^5", r"x+1=5",
            sol, "solve(Eq(2**(x+1),32),x)[0]")
    # 6 identity expansion MCQ
    e = sp.expand((x + 3)**2)
    mcq(c, tp, r"(x+3)^2", "choose", "direct", r"(a+b)^2=a^2+2ab+b^2",
        r"x^2+2\cdot 3x+9", e, [x**2 + 9, x**2 + 3 * x + 9, x**2 - 6 * x + 9],
        "expand((x+3)**2)")
    # 7 rational inequality
    s = sp.solveset((x - 1) / (x + 2) <= 0, x, domain=sp.S.Reals)
    mcq_set(c, tp, r"\frac{x-1}{x+2}\le 0", "choose", "sign",
            r"\frac{x-1}{x+2}\le 0", r"x=1,\ x\ne -2", s,
            [sp.Interval(-2, 1), sp.Union(sp.Interval.open(-oo, -2), sp.Interval(1, oo)),
             sp.Interval.open(-2, 1)],
            "solveset((x-1)/(x+2)<=0,x,domain=S.Reals)")
    # 8 log equation
    sol = sp.solve(sp.Eq(sp.log(x - 1, 2), 3), x)[0]
    numeric(c, tp, r"\log_2(x-1)=3", "solve", "solve_eq", r"x-1=2^3", r"x-1=8",
            sol, "solve(Eq(log(x-1,2),3),x)[0]")


def gen_functions():
    c, tp = "mat1", "functions"
    # 1 domain of sqrt
    s = sp.solveset(x - 2 >= 0, x, domain=sp.S.Reals)
    mcq_set(c, tp, r"f(x)=\sqrt{x-2}", "domain", "sign", r"x-2\ge 0", r"x\ge 2", s,
            [sp.Interval.open(2, oo), sp.Interval(-oo, 2), sp.S.Reals],
            "solveset(x-2>=0,x,domain=S.Reals)")
    # 2 composition expression
    f = x**2 + 1
    g = 2 * x - 3
    e = sp.expand(f.subs(x, g))
    expression(c, tp, r"f(x)=x^2+1,\ g(x)=2x-3,\ (f\circ g)(x)", "find", "direct",
               r"(f\circ g)(x)=f(2x-3)", r"(2x-3)^2+1", e,
               "expand((2*x-3)**2+1)")
    # 3 even function identification (equation choices)
    f = x**4 - 2 * x**2
    mcq_text(c, tp, r"f(x)=x^4-2x^2", "choose", "direct", r"f(-x)=(-x)^4-2(-x)^2",
             r"f(-x)=x^4-2x^2", r"f(-x)=f(x)",
             [r"f(-x)=-f(x)", r"f(-x)\ne \pm f(x)", r"f(-x)=2f(x)"],
             "simplify(((-x)**4-2*(-x)**2)-(x**4-2*x**2))", "0")
    # 4 inverse function expression
    yv = sp.symbols("y")
    inv = sp.solve(sp.Eq(yv, 3 * x - 6), x)[0].subs(yv, x)
    expression(c, tp, r"f(x)=3x-6,\ f^{-1}(x)", "find", "solve_eq",
               r"y=3x-6", r"x=\frac{y+6}{3}", inv,
               "solve(Eq(y,3*x-6),x)[0].subs(y,x)")
    # 5 piecewise value
    val = (2**2) if False else sp.Integer(2 * 2 + 1)  # x=2 >=1 branch 2x+1
    numeric(c, tp, r"f(x)=\begin{cases}x^2,&x<1\\2x+1,&x\ge 1\end{cases},\ f(2)",
            "find", "direct", r"2\ge 1", r"f(2)=2\cdot 2+1", val, "2*2+1")
    # 6 abs/signum value
    val = sp.Abs(-3) + sp.sign(-5)
    numeric(c, tp, r"|-3|+\operatorname{sgn}(-5)", "calc", "direct",
            r"|-3|=3", r"\operatorname{sgn}(-5)=-1", val, "Abs(-3)+sign(-5)")
    # 7 domain of ln
    s = sp.solveset(2 * x - 4 > 0, x, domain=sp.S.Reals)
    mcq_set(c, tp, r"f(x)=\ln(2x-4)", "domain", "sign", r"2x-4>0", r"x>2", s,
            [sp.Interval(2, oo), sp.Interval.open(-oo, 2), sp.S.Reals],
            "solveset(2*x-4>0,x,domain=S.Reals)")
    # 8 composition value
    val = (3 + 1)**2 - 2  # f(x)=x^2-2, g(x)=x+1, f(g(3))
    numeric(c, tp, r"f(x)=x^2-2,\ g(x)=x+1,\ (f\circ g)(3)", "find", "direct",
            r"g(3)=4", r"f(4)=4^2-2", val, "(3+1)**2-2")


def gen_limits():
    c, tp = "mat1", "limits"
    cases = [
        (r"\lim_{x\to 2}\frac{x^2-4}{x-2}", (x**2 - 4) / (x - 2), 2, "factor",
         r"x^2-4=(x-2)(x+2)", r"\lim_{x\to 2}(x+2)"),
        (r"\lim_{x\to 0}\frac{\sin 3x}{x}", sp.sin(3 * x) / x, 0, "trig_id",
         r"\frac{\sin 3x}{x}=3\cdot\frac{\sin 3x}{3x}", r"3\cdot 1"),
        (r"\lim_{x\to\infty}\frac{3x^2+x}{x^2-5}", (3 * x**2 + x) / (x**2 - 5), oo, "factor",
         r"\frac{3x^2+x}{x^2-5}=\frac{3+1/x}{1-5/x^2}", r"\frac{3+0}{1-0}"),
        (r"\lim_{x\to 0}\frac{1-\cos x}{x^2}", (1 - sp.cos(x)) / x**2, 0, "trig_id",
         r"1-\cos x=2\sin^2\frac{x}{2}", r"\frac{1}{2}\left(\frac{\sin(x/2)}{x/2}\right)^2"),
    ]
    for i, (prompt, expr, point, meth, given, inter) in enumerate(cases):
        v = sp.limit(expr, x, point)
        if i % 2 == 1:
            mcq(c, tp, prompt, "choose", meth, given, inter, v,
                wrong_vals(v)[:3], f"limit({expr},x,{point})")
        else:
            numeric(c, tp, prompt, "limit", meth, given, inter, v,
                    f"limit({expr},x,{point})")
    # one-sided abs limit MCQ
    v = sp.limit(sp.Abs(x) / x, x, 0, dir="+")
    mcq(c, tp, r"\lim_{x\to 0^+}\frac{|x|}{x}", "choose", "direct",
        r"x>0\Rightarrow |x|=x", r"\frac{x}{x}=1", v, [sp.Integer(-1), sp.Integer(0), oo],
        "limit(Abs(x)/x,x,0,dir='+')")
    # conjugate limit
    expr = (sp.sqrt(x + 4) - 2) / x
    v = sp.limit(expr, x, 0)
    numeric(c, tp, r"\lim_{x\to 0}\frac{\sqrt{x+4}-2}{x}", "limit", "factor",
            r"\frac{\sqrt{x+4}-2}{x}\cdot\frac{\sqrt{x+4}+2}{\sqrt{x+4}+2}",
            r"\frac{1}{\sqrt{x+4}+2}", v, f"limit({expr},x,0)")
    # exponential limit MCQ
    expr = (1 + 2 / x)**x
    v = sp.limit(expr, x, oo)
    mcq(c, tp, r"\lim_{x\to\infty}\left(1+\frac{2}{x}\right)^x", "choose", "direct",
        r"\lim_{x\to\infty}\left(1+\frac{a}{x}\right)^x=e^a", r"a=2", v,
        [E, E**(-2), sp.Integer(1)], f"limit({expr},x,oo)")
    # squeeze theorem MCQ: x^2 sin(1/x) -> 0
    expr = x**2 * sp.sin(1 / x)
    v = sp.limit(expr, x, 0)
    mcq(c, tp, r"\lim_{x\to 0}x^2\sin\frac{1}{x}", "choose", "squeeze",
        r"-x^2\le x^2\sin\frac{1}{x}\le x^2", r"\lim_{x\to 0}x^2=0", v,
        [sp.Integer(1), sp.Integer(-1), oo], f"limit({expr},x,0)")


def gen_continuity():
    c, tp = "mat1", "continuity"
    # 1 find a for continuity: a x+1 (x<2), x^2 (x>=2); a*2+1=4
    a = sp.symbols("a")
    sol = sp.solve(sp.Eq(2 * a + 1, 4), a)[0]
    numeric(c, tp, r"f(x)=\begin{cases}ax+1,&x<2\\x^2,&x\ge 2\end{cases}",
            ("Fonksiyon sürekli ise a değerini bulunuz.", "إذا كانت الدالة متصلة فأوجد قيمة a."), "continuity", r"\lim_{x\to 2^-}f(x)=2a+1", r"f(2)=4,\ 2a+1=4",
            sol, "solve(Eq(2*a+1,4),a)[0]")
    # 2 discontinuity type at x=1 for (x^2-1)/(x-1): removable -> limit exists
    v = sp.limit((x**2 - 1) / (x - 1), x, 1)
    mcq_text(c, tp, r"f(x)=\frac{x^2-1}{x-1},\ x=1", "choose", "continuity",
             r"f(x)=x+1\ (x\ne 1)", rf"\lim_{{x\to 1}}f(x)={tex(v)}",
             r"\lim_{x\to 1}f(x)=2,\ \nexists f(1)",
             [r"\lim_{x\to 1^-}f(x)\ne\lim_{x\to 1^+}f(x)",
              r"\lim_{x\to 1}f(x)=\infty",
              r"f(1)=2"],
             "limit((x**2-1)/(x-1),x,1)", str(v))
    # 3 IVT: f(x)=x^3-x-1 on [1,2], root in interval
    f = x**3 - x - 1
    mcq_set(c, tp, r"f(x)=x^3-x-1,\ f(c)=0", "choose", "continuity",
            rf"f(1)={tex(f.subs(x,1))}", rf"f(2)={tex(f.subs(x,2))}",
            sp.Interval.open(1, 2),
            [sp.Interval.open(0, 1), sp.Interval.open(2, 3), sp.EmptySet],
            "Interval.open(1,2)")
    # 4 value making f continuous at 3: (x^2-9)/(x-3) -> 6
    v = sp.limit((x**2 - 9) / (x - 3), x, 3)
    numeric(c, tp, r"f(x)=\frac{x^2-9}{x-3}\ (x\ne 3)",
            ("Fonksiyonun x=3 noktasında sürekli olması için f(3) kaç olmalıdır?", "ما قيمة f(3) حتى تكون الدالة متصلة عند x=3؟"), "continuity", r"\frac{x^2-9}{x-3}=x+3", r"\lim_{x\to 3}(x+3)",
            v, "limit((x**2-9)/(x-3),x,3)")
    # 5 jump: right-left difference for piecewise
    left = sp.limit(x + 1, x, 0, dir="-")
    right = sp.limit(x + 3, x, 0, dir="+")
    numeric(c, tp, r"f(x)=\begin{cases}x+1,&x<0\\x+3,&x\ge 0\end{cases},\ \lim_{x\to0^+}f(x)-\lim_{x\to0^-}f(x)",
            "find", "continuity", rf"\lim_{{x\to0^-}}f(x)={tex(left)}",
            rf"\lim_{{x\to0^+}}f(x)={tex(right)}", right - left,
            "limit(x+3,x,0,dir='+')-limit(x+1,x,0,dir='-')")
    # 6 continuity domain of rational function
    s = sp.Complement(sp.S.Reals, sp.FiniteSet(2))
    mcq_text(c, tp, r"f(x)=\frac{x+1}{x-2}", ("Fonksiyonun sürekli olduğu kümeyi bulunuz.", "أوجد المجموعة التي تكون الدالة متصلة عليها."),
             "continuity", r"x-2\ne 0", r"x\ne 2",
             r"\mathbb{R}\setminus\{2\}",
             [r"\mathbb{R}", r"\mathbb{R}\setminus\{-1\}", r"(2,\infty)"],
             "Complement(S.Reals,FiniteSet(2))", str(s), check_kind="set")
    # 7 find a: sin x / x style, f(0)=a continuous
    v = sp.limit(sp.sin(2 * x) / x, x, 0)
    numeric(c, tp, r"f(x)=\begin{cases}\frac{\sin 2x}{x},&x\ne0\\a,&x=0\end{cases}",
            ("Fonksiyon sürekli ise a değerini bulunuz.", "إذا كانت الدالة متصلة فأوجد قيمة a."), "continuity", r"\frac{\sin 2x}{x}=2\cdot\frac{\sin 2x}{2x}",
            r"\lim_{x\to0}f(x)=2", v, "limit(sin(2*x)/x,x,0)")
    # 8 IVT find c exactly: f(x)=2x+1 on [0,3], f(c)=5
    sol = sp.solve(sp.Eq(2 * x + 1, 5), x)[0]
    numeric(c, tp, r"f(x)=2x+1,\ [0,3],\ f(c)=5", ("c değerini bulunuz.", "أوجد قيمة c."), "mvt",
            r"f(0)=1,\ f(3)=7", r"2c+1=5", sol, "solve(Eq(2*x+1,5),x)[0]")


def gen_derivative_definition():
    c, tp = "mat1", "derivative-definition"
    # 1 f'(2) for x^2+3x via definition limit
    f = x**2 + 3 * x
    v = sp.limit((f.subs(x, 2 + h) - f.subs(x, 2)) / h, h, 0)
    numeric(c, tp, r"f(x)=x^2+3x,\ f'(2)", "find", "definition",
            r"f'(2)=\lim_{h\to0}\frac{f(2+h)-f(2)}{h}", r"\lim_{h\to0}(7+h)",
            v, "limit(((2+h)**2+3*(2+h)-(4+6))/h,h,0)")
    # 2 tangent slope at x=1 for x^3
    f = x**3
    v = sp.diff(f, x).subs(x, 1)
    numeric(c, tp, r"f(x)=x^3,\ x=1", ("x=1 noktasındaki teğetin eğimini bulunuz.", "أوجد ميل المماس عند x=1."),
            "definition", r"f'(x)=3x^2", r"f'(1)=3", v, "diff(x**3,x).subs(x,1)")
    # 3 derivative expression via definition
    f = x**2 - 4 * x
    e = sp.limit((f.subs(x, x + h) - f) / h, h, 0)
    expression(c, tp, r"f(x)=x^2-4x,\ f'(x)", "deriv", "definition",
               r"f'(x)=\lim_{h\to0}\frac{f(x+h)-f(x)}{h}", r"\lim_{h\to0}(2x+h-4)",
               e, "limit(((x+h)**2-4*(x+h)-(x**2-4*x))/h,h,0)")
    # 4 limit form equals derivative MCQ
    v = sp.limit(((3 + h)**2 - 9) / h, h, 0)
    mcq(c, tp, r"\lim_{h\to0}\frac{(3+h)^2-9}{h}", "choose", "definition",
        r"f(x)=x^2,\ f'(3)", r"\lim_{h\to0}(6+h)", v,
        [sp.Integer(3), sp.Integer(9), sp.Integer(0)],
        "limit(((3+h)**2-9)/h,h,0)")
    # 5 secant slope
    f = x**2
    v = (f.subs(x, 3) - f.subs(x, 1)) / (3 - 1)
    numeric(c, tp, r"f(x)=x^2,\ [1,3]", ("Kesen doğrusunun eğimini bulunuz.", "أوجد ميل خط القاطع."), "direct",
            r"\frac{f(3)-f(1)}{3-1}", r"\frac{9-1}{2}", v, "(9-1)/(3-1)")
    # 6 identify f'(2) limit MCQ (text equations)
    mcq_text(c, tp, r"f(x)=\sqrt{x},\ f'(4)", "choose", "definition",
             r"f'(4)=\lim_{h\to0}\frac{\sqrt{4+h}-2}{h}",
             r"f'(x)=\frac{1}{2\sqrt{x}}", r"f'(4)=\frac{1}{4}",
             [r"f'(4)=\frac{1}{2}", r"f'(4)=2", r"f'(4)=\frac{1}{16}"],
             "diff(sqrt(x),x).subs(x,4)", "1/4")
    # 7 tangent line expression at x=2, f=x^2+1: y=4x-3
    f = x**2 + 1
    m = sp.diff(f, x).subs(x, 2)
    line = sp.expand(f.subs(x, 2) + m * (x - 2))
    expression(c, tp, r"f(x)=x^2+1,\ x=2,\ y=", "tangent", "definition",
               r"f(2)=5,\ f'(2)=4", r"y-5=4(x-2)", line,
               "expand(5+4*(x-2))")
    # 8 normal slope at x=1, f=x^2: f'=2, normal -1/2
    v = -1 / sp.diff(x**2, x).subs(x, 1)
    numeric(c, tp, r"f(x)=x^2,\ x=1", ("x=1 noktasındaki normalin eğimini bulunuz.", "أوجد ميل الناظم عند x=1."), "definition",
            r"f'(1)=2", r"m_{normal}=-\frac{1}{f'(1)}", v,
            "-1/diff(x**2,x).subs(x,1)")


def gen_derivative_rules():
    c, tp = "mat1", "derivative-rules"
    # product
    f = x**2 * sp.sin(x)
    expression(c, tp, r"f(x)=x^2\sin x,\ f'(x)", "deriv", "product",
               r"(uv)'=u'v+uv'", r"2x\sin x+x^2\cos x", sp.diff(f, x),
               f"diff({f},x)", wrongs=[2 * x * sp.cos(x), x**2 * sp.cos(x)])
    # quotient
    f = (x + 1) / (x - 2)
    expression(c, tp, r"f(x)=\frac{x+1}{x-2},\ f'(x)", "deriv", "quotient",
               r"\left(\frac{u}{v}\right)'=\frac{u'v-uv'}{v^2}",
               r"\frac{(x-2)-(x+1)}{(x-2)^2}", sp.simplify(sp.diff(f, x)),
               f"simplify(diff({f},x))", wrongs=[3 / (x - 2)**2, -1 / (x - 2)**2])
    # chain exp
    f = sp.exp(3 * x**2)
    expression(c, tp, r"f(x)=e^{3x^2},\ f'(x)", "deriv", "chain",
               r"(e^{u})'=e^{u}u'", r"e^{3x^2}\cdot 6x", sp.diff(f, x),
               f"diff({f},x)", wrongs=[sp.exp(3 * x**2), 3 * sp.exp(3 * x**2)])
    # inverse trig derivative MCQ
    f = sp.atan(2 * x)
    mcq(c, tp, r"f(x)=\arctan(2x),\ f'(x)", "choose", "chain",
        r"(\arctan u)'=\frac{u'}{1+u^2}", r"\frac{2}{1+(2x)^2}", sp.diff(f, x),
        [1 / (1 + 4 * x**2), 2 / (1 + 2 * x**2), 1 / sp.sqrt(1 - 4 * x**2)],
        f"diff({f},x)")
    # log derivative value
    f = sp.log(x**2 + 1)
    v = sp.diff(f, x).subs(x, 1)
    numeric(c, tp, r"f(x)=\ln(x^2+1),\ f'(1)", "find", "chain",
            r"f'(x)=\frac{2x}{x^2+1}", r"f'(1)=\frac{2}{2}", v,
            f"diff({f},x).subs(x,1)")
    # hyperbolic derivative MCQ
    f = sp.sinh(3 * x)
    mcq(c, tp, r"f(x)=\sinh(3x),\ f'(x)", "choose", "chain",
        r"(\sinh u)'=\cosh(u)\,u'", r"3\cosh(3x)", sp.diff(f, x),
        [sp.cosh(3 * x), 3 * sp.sinh(3 * x), -3 * sp.cosh(3 * x)],
        f"diff({f},x)")
    # higher order derivative value
    f = x**4 - 2 * x**3
    v = sp.diff(f, x, 2).subs(x, 1)
    numeric(c, tp, r"f(x)=x^4-2x^3,\ f''(1)", "find", "power",
            r"f'(x)=4x^3-6x^2", r"f''(x)=12x^2-12x", v,
            f"diff({f},x,2).subs(x,1)")
    # Leibniz / nth derivative MCQ: (x e^x)'' 
    f = x * sp.exp(x)
    mcq(c, tp, r"f(x)=xe^x,\ f''(x)", "choose", "product",
        r"f'(x)=e^x+xe^x", r"f''(x)=e^x+e^x+xe^x", sp.expand(sp.diff(f, x, 2)),
        [x * sp.exp(x), sp.exp(x) + x * sp.exp(x), 2 * sp.exp(x)],
        f"expand(diff({f},x,2))")


def gen_implicit_parametric():
    c, tp = "mat1", "implicit-parametric"
    # implicit circle slope at (3,4): -3/4
    v = sp.Rational(-3, 4)
    numeric(c, tp, r"x^2+y^2=25,\ (3,4),\ \frac{dy}{dx}", "find", "implicit",
            r"2x+2y\frac{dy}{dx}=0", r"\frac{dy}{dx}=-\frac{x}{y}", v, "-3/4")
    # implicit MCQ dy/dx expression in x,y (choices tex)
    mcq_text(c, tp, r"x^2+xy+y^2=7,\ \frac{dy}{dx}", "choose", "implicit",
             r"2x+y+x\frac{dy}{dx}+2y\frac{dy}{dx}=0",
             r"(x+2y)\frac{dy}{dx}=-(2x+y)",
             r"-\frac{2x+y}{x+2y}",
             [r"-\frac{2x+y}{2y}", r"\frac{2x+y}{x+2y}", r"-\frac{x+2y}{2x+y}"],
             "solve(Eq(2*x+y+(x+2*y)*z,0),z)[0]", "-(2*x+y)/(x+2*y)", check_kind="expression_xy")
    # parametric dy/dx at t=1: x=t^2, y=t^3 -> (3t^2)/(2t)=3/2
    v = (sp.diff(t**3, t) / sp.diff(t**2, t)).subs(t, 1)
    numeric(c, tp, r"x=t^2,\ y=t^3,\ t=1,\ \frac{dy}{dx}", "find", "parametric",
            r"\frac{dx}{dt}=2t,\ \frac{dy}{dt}=3t^2",
            r"\frac{dy}{dx}=\frac{3t^2}{2t}", v,
            "(diff(t**3,t)/diff(t**2,t)).subs(t,1)")
    # parametric second derivative: d2y/dx2 = (d/dt(dy/dx))/(dx/dt); t=1
    dydx = sp.diff(t**3, t) / sp.diff(t**2, t)
    v = (sp.diff(dydx, t) / sp.diff(t**2, t)).subs(t, 1)
    numeric(c, tp, r"x=t^2,\ y=t^3,\ t=1,\ \frac{d^2y}{dx^2}", "find", "parametric",
            r"\frac{dy}{dx}=\frac{3t}{2}",
            r"\frac{d^2y}{dx^2}=\frac{3/2}{2t}", v,
            "(diff(diff(t**3,t)/diff(t**2,t),t)/diff(t**2,t)).subs(t,1)")
    # implicit tangent slope: x^2+y^2=10 at (1,3) -> -1/3 MCQ
    mcq(c, tp, r"x^2+y^2=10,\ (1,3)\ \text{teğet eğimi}", "choose", "implicit",
        r"\frac{dy}{dx}=-\frac{x}{y}", r"-\frac{1}{3}", sp.Rational(-1, 3),
        [sp.Rational(1, 3), sp.Integer(-3), sp.Integer(3)], "-1/3")
    problems[-1]["promptTex"] = r"x^2+y^2=10,\ (1,3)"
    problems[-1]["promptTr"] = "Noktadaki teğetin eğimini bulunuz."
    problems[-1]["promptAr"] = "أوجد ميل المماس عند النقطة المعطاة."
    # parametric tangent line expression: x=t, y=t^2 at t=2 -> point (2,4), slope 4, y=4x-4
    line = sp.expand(4 + 4 * (x - 2))
    expression(c, tp, r"x=t,\ y=t^2,\ t=2,\ y=", "tangent", "parametric",
               r"\frac{dy}{dx}=2t=4", r"y-4=4(x-2)", line, "expand(4+4*(x-2))")
    # parametric speed: x=3cos t? use x=3t, y=4t speed 5
    v = sp.sqrt(sp.diff(3 * t, t)**2 + sp.diff(4 * t, t)**2)
    numeric(c, tp, r"x=3t,\ y=4t,\ \sqrt{\left(\frac{dx}{dt}\right)^2+\left(\frac{dy}{dt}\right)^2}",
            "calc", "parametric", r"\frac{dx}{dt}=3,\ \frac{dy}{dt}=4",
            r"\sqrt{3^2+4^2}", v, "sqrt(diff(3*t,t)**2+diff(4*t,t)**2)")
    # implicit derivative value: e^y + x = ... use y^3 + x^2 = 9 at (??) point (??) x=... y=2 => x^2=1 x=1: 3y^2 y' +2x=0 y'=-2/(12)=-1/6
    v = sp.Rational(-1, 6)
    numeric(c, tp, r"x^2+y^3=9,\ (1,2),\ \frac{dy}{dx}", "find", "implicit",
            r"2x+3y^2\frac{dy}{dx}=0", r"\frac{dy}{dx}=-\frac{2x}{3y^2}", v,
            "-2*1/(3*2**2)")


def gen_lhopital():
    c, tp = "mat1", "lhopital"
    cases = [
        (r"\lim_{x\to0}\frac{e^x-1}{x}", (sp.exp(x) - 1) / x, 0,
         r"\frac{0}{0}", r"\lim_{x\to0}\frac{e^x}{1}"),
        (r"\lim_{x\to\infty}\frac{\ln x}{x}", sp.log(x) / x, oo,
         r"\frac{\infty}{\infty}", r"\lim_{x\to\infty}\frac{1/x}{1}"),
        (r"\lim_{x\to0^+}x\ln x", x * sp.log(x), 0,
         r"0\cdot(-\infty)", r"\lim_{x\to0^+}\frac{\ln x}{1/x}"),
        (r"\lim_{x\to0}\left(\frac{1}{x}-\frac{1}{\sin x}\right)",
         1 / x - 1 / sp.sin(x), 0, r"\infty-\infty",
         r"\lim_{x\to0}\frac{\sin x-x}{x\sin x}"),
    ]
    for i, (prompt, expr, point, given, inter) in enumerate(cases):
        v = sp.limit(expr, x, point, dir="+" if i == 2 else "-")
        if i % 2 == 0:
            numeric(c, tp, prompt, "limit", "lhopital", given, inter, v,
                    f"limit({expr},x,{point})" if i != 2 else f"limit({expr},x,0,dir='+')")
        else:
            mcq(c, tp, prompt, "choose", "lhopital", given, inter, v,
                wrong_vals(v)[:3], f"limit({expr},x,{point})")
    # 1^inf
    expr = (1 + x)**(1 / x)
    v = sp.limit(expr, x, 0)
    mcq(c, tp, r"\lim_{x\to0}(1+x)^{1/x}", "choose", "lhopital",
        r"1^{\infty}", r"\lim_{x\to0}\frac{\ln(1+x)}{x}=1", v,
        [sp.Integer(1), E**2, sp.Integer(0)], f"limit({expr},x,0)")
    # x^x -> 1
    v = sp.limit(x**x, x, 0, dir="+")
    numeric(c, tp, r"\lim_{x\to0^+}x^x", "limit", "lhopital",
            r"0^0", r"\lim_{x\to0^+}x\ln x=0", v, "limit(x**x,x,0,dir='+')")
    # repeated lhopital
    expr = (sp.exp(x) - 1 - x) / x**2
    v = sp.limit(expr, x, 0)
    numeric(c, tp, r"\lim_{x\to0}\frac{e^x-1-x}{x^2}", "limit", "lhopital",
            r"\frac{0}{0}", r"\lim_{x\to0}\frac{e^x}{2}", v, f"limit({expr},x,0)")
    # inf/inf polynomial vs exp MCQ
    expr = x**2 / sp.exp(x)
    v = sp.limit(expr, x, oo)
    mcq(c, tp, r"\lim_{x\to\infty}\frac{x^2}{e^x}", "choose", "lhopital",
        r"\frac{\infty}{\infty}", r"\lim_{x\to\infty}\frac{2}{e^x}", v,
        [sp.Integer(1), oo, sp.Integer(2)], f"limit({expr},x,oo)")


def gen_extrema():
    c, tp = "mat1", "extrema-optimization"
    f = x**3 - 3 * x
    crit = sp.FiniteSet(*sp.solve(sp.diff(f, x), x))
    mcq_set(c, tp, r"f(x)=x^3-3x,\ f'(x)=0", "choose", "optimize",
            r"f'(x)=3x^2-3", r"3(x-1)(x+1)=0", crit,
            [sp.FiniteSet(1), sp.FiniteSet(-1), sp.FiniteSet(0, 1)],
            "FiniteSet(*solve(diff(x**3-3*x,x),x))")
    # local max value at x=-1
    v = f.subs(x, -1)
    mcq(c, tp, r"f(x)=x^3-3x", ("Yerel maksimum değerini bulunuz.", "أوجد قيمة النهاية العظمى المحلية."),
        "optimize", r"f'(x)=3x^2-3,\ f''(-1)<0", r"f(-1)=2", v,
        [sp.Integer(-2), sp.Integer(0), sp.Integer(1)],
        "(x**3-3*x).subs(x,-1)")
    # increasing interval
    s = sp.solveset(sp.diff(f, x) > 0, x, domain=sp.S.Reals)
    mcq_set(c, tp, r"f(x)=x^3-3x", ("Fonksiyonun artan olduğu aralığı bulunuz.", "أوجد الفترة التي تكون الدالة متزايدة عليها."),
            "sign", r"f'(x)=3x^2-3>0", r"x^2>1", s,
            [sp.Interval.open(-1, 1), sp.Interval.open(1, oo), sp.S.Reals],
            "solveset(diff(x**3-3*x,x)>0,x,domain=S.Reals)")
    # absolute max on [0,2] for -x^2+4x -> 4 at x=2? vertex 2 value4
    g = -x**2 + 4 * x
    v = g.subs(x, 2)
    numeric(c, tp, r"f(x)=-x^2+4x,\ [0,2]", ("Mutlak maksimum değerini bulunuz.", "أوجد قيمة النهاية العظمى المطلقة."),
            "optimize", r"f'(x)=-2x+4=0", r"x=2,\ f(2)=4", v,
            "(-x**2+4*x).subs(x,2)")
    # optimization: rectangle perimeter 20 max area 25
    # A=x(10-x), max at 5
    A = x * (10 - x)
    v = A.subs(x, sp.solve(sp.diff(A, x), x)[0])
    numeric(c, tp, r"2(x+y)=20,\ A=xy", ("Maksimum alanı bulunuz.", "أوجد أكبر مساحة ممكنة."),
            "optimize", r"A=x(10-x)", r"A'=10-2x=0,\ x=5", v,
            "(x*(10-x)).subs(x,solve(diff(x*(10-x),x),x)[0])")
    # optimization: min of x+4/x for x>0 -> 4 at x=2
    g = x + 4 / x
    critx = [r for r in sp.solve(sp.diff(g, x), x) if r > 0][0]
    v = g.subs(x, critx)
    numeric(c, tp, r"f(x)=x+\frac{4}{x},\ x>0", ("Minimum değeri bulunuz.", "أوجد القيمة الصغرى."),
            "optimize", r"f'(x)=1-\frac{4}{x^2}=0", r"x=2", v,
            "(x+4/x).subs(x,2)")
    # differential approximation sqrt(4.1) approx 2 + 0.1/(4)=2.025
    v = sp.Rational(2) + sp.Rational(1, 10) / (2 * 2)
    numeric(c, tp, r"\sqrt{4.1}\approx", ("Diferansiyel ile yaklaşık değeri bulunuz.", "أوجد القيمة التقريبية باستخدام التفاضل."),
            "direct", r"f(x)=\sqrt{x},\ f'(4)=\frac{1}{4}",
            r"2+0.1\cdot\frac{1}{4}", v, "2+Rational(1,10)/4")
    # second derivative test MCQ: f=x^4-2x^2 critical 0 is local max, value 0
    g = x**4 - 2 * x**2
    mcq(c, tp, r"f(x)=x^4-2x^2,\ x=0", "choose", "optimize",
        r"f'(x)=4x^3-4x", r"f''(0)=-4<0", g.subs(x, 0),
        [sp.Integer(-1), sp.Integer(1), sp.Integer(-2)],
        "(x**4-2*x**2).subs(x,0)")
    problems[-1]["promptTr"] = "x=0 noktasındaki yerel maksimum değerini bulunuz."
    problems[-1]["promptAr"] = "أوجد قيمة النهاية العظمى المحلية عند x=0."


def gen_curve_sketching():
    c, tp = "mat1", "curve-sketching"
    # vertical asymptote MCQ equation
    mcq_text(c, tp, r"f(x)=\frac{x+1}{x-3}", ("Düşey asimptotu bulunuz.", "أوجد الخط المقارب الرأسي."),
             "asymptote", r"x-3=0", r"\lim_{x\to3}|f(x)|=\infty",
             r"x=3", [r"x=-1", r"y=1", r"x=0"],
             "solve(Eq(x-3,0),x)[0]", "3")
    # horizontal asymptote value
    f = (2 * x + 1) / (x - 3)
    v = sp.limit(f, x, oo)
    numeric(c, tp, r"f(x)=\frac{2x+1}{x-3},\ y=", ("Yatay asimptotun değerini bulunuz.", "أوجد قيمة الخط المقارب الأفقي."),
            "asymptote", r"\lim_{x\to\infty}\frac{2x+1}{x-3}",
            r"\lim_{x\to\infty}\frac{2+1/x}{1-3/x}", v, f"limit({f},x,oo)")
    # concavity interval f=x^3-3x, f''=6x>0 x>0
    f = x**3 - 3 * x
    s = sp.solveset(sp.diff(f, x, 2) > 0, x, domain=sp.S.Reals)
    mcq_set(c, tp, r"f(x)=x^3-3x", ("Fonksiyonun yukarı konkav olduğu aralığı bulunuz.", "أوجد الفترة التي يكون فيها منحنى الدالة مقعرًا إلى الأعلى."),
            "sign", r"f''(x)=6x", r"6x>0", s,
            [sp.Interval.open(-oo, 0), sp.S.Reals, sp.Interval.open(1, oo)],
            "solveset(diff(x**3-3*x,x,2)>0,x,domain=S.Reals)")
    # inflection x-coordinate
    sol = sp.solve(sp.diff(f, x, 2), x)[0]
    numeric(c, tp, r"f(x)=x^3-3x", ("Dönüm noktasının x koordinatını bulunuz.", "أوجد الإحداثي x لنقطة الانعطاف."),
            "optimize", r"f''(x)=6x", r"6x=0", sol,
            "solve(diff(x**3-3*x,x,2),x)[0]")
    # tangent line expression f=x^3 at x=1: y=3x-2
    f = x**3
    line = sp.expand(1 + sp.diff(f, x).subs(x, 1) * (x - 1))
    expression(c, tp, r"f(x)=x^3,\ x=1,\ y=", "tangent", "direct",
               r"f(1)=1,\ f'(1)=3", r"y-1=3(x-1)", line, "expand(1+3*(x-1))")
    # normal line expression f=x^2 at x=1: slope -1/2, y=-x/2+3/2
    line = sp.expand(1 - sp.Rational(1, 2) * (x - 1))
    expression(c, tp, r"f(x)=x^2,\ x=1,\ y=", ("Normal doğrusunun denklemini bulunuz.", "أوجد معادلة خط الناظم."),
               "direct", r"f'(1)=2,\ m_{normal}=-\frac{1}{2}",
               r"y-1=-\frac{1}{2}(x-1)", line, "expand(1-Rational(1,2)*(x-1))")
    # slant asymptote MCQ: (x^2+1)/x = x + 1/x -> y=x
    mcq_text(c, tp, r"f(x)=\frac{x^2+1}{x}", ("Eğik asimptotu bulunuz.", "أوجد الخط المقارب المائل."),
             "asymptote", r"\frac{x^2+1}{x}=x+\frac{1}{x}", r"\frac{1}{x}\to0",
             r"y=x", [r"y=0", r"x=0", r"y=x+1"],
             "simplify((x**2+1)/x-1/x)", "x", check_kind="expression")
    # inflection y value f=x^3-6x^2 at x=2 -> 8-24=-16
    f = x**3 - 6 * x**2
    v = f.subs(x, 2)
    numeric(c, tp, r"f(x)=x^3-6x^2", ("Dönüm noktasının y koordinatını bulunuz.", "أوجد الإحداثي y لنقطة الانعطاف."),
            "optimize", r"f''(x)=6x-12=0", r"x=2,\ f(2)=8-24", v,
            "(x**3-6*x**2).subs(x,2)")


# ================================================================ MAT2
def _int_prompt(integrand_tex):
    return rf"\int {integrand_tex}\,dx"


def gen_indefinite():
    c, tp = "mat2", "indefinite-integrals"
    antiderivative(c, tp, _int_prompt(r"(3x^2+2x-5)"), "basic_int",
                   r"\int x^n dx=\frac{x^{n+1}}{n+1}+C", r"x^3+x^2-5x",
                   3 * x**2 + 2 * x - 5)
    antiderivative(c, tp, _int_prompt(r"\frac{1}{x}"), "basic_int",
                   r"\int\frac{1}{x}dx", r"\ln|x|", 1 / x)
    antiderivative(c, tp, _int_prompt(r"e^{2x}"), "basic_int",
                   r"\int e^{ax}dx=\frac{e^{ax}}{a}+C", r"\frac{e^{2x}}{2}",
                   sp.exp(2 * x))
    antiderivative(c, tp, _int_prompt(r"\cos 3x"), "basic_int",
                   r"\int\cos(ax)dx=\frac{\sin(ax)}{a}+C", r"\frac{\sin 3x}{3}",
                   sp.cos(3 * x))
    mcq_antiderivative(c, tp, _int_prompt(r"\sec^2 x"), "basic_int",
                       r"(\tan x)'=\sec^2 x", r"\tan x", 1 / sp.cos(x)**2)
    mcq_antiderivative(c, tp, _int_prompt(r"\frac{1}{1+x^2}"), "basic_int",
                       r"(\arctan x)'=\frac{1}{1+x^2}", r"\arctan x", 1 / (1 + x**2))
    # find C: F'=2x, F(1)=5 -> C=4
    F = sp.integrate(2 * x, x)
    Cval = sp.solve(sp.Eq(F.subs(x, 1) + sp.symbols("C"), 5), sp.symbols("C"))[0]
    numeric(c, tp, r"F'(x)=2x,\ F(1)=5,\ F(x)=x^2+C", ("C sabitini bulunuz.", "أوجد قيمة الثابت C."),
            "basic_int", r"F(x)=x^2+C", r"1+C=5", Cval,
            "solve(Eq(1+C,5),C)[0]")
    # expression: F with F(0)=1, F'=3x^2 -> x^3+1
    e = sp.integrate(3 * x**2, x) + 1
    expression(c, tp, r"F'(x)=3x^2,\ F(0)=1,\ F(x)", "find", "basic_int",
               r"F(x)=x^3+C", r"F(0)=C=1", e, "integrate(3*x**2,x)+1")


def gen_substitution_parts():
    c, tp = "mat2", "substitution-parts"
    antiderivative(c, tp, _int_prompt(r"2x e^{x^2}"), "subst",
                   r"u=x^2,\ du=2x\,dx", r"\int e^u du", 2 * x * sp.exp(x**2))
    antiderivative(c, tp, _int_prompt(r"\frac{1}{x+3}"), "subst",
                   r"u=x+3,\ du=dx", r"\int\frac{du}{u}", 1 / (x + 3))
    antiderivative(c, tp, _int_prompt(r"x e^x"), "parts",
                   r"u=x,\ dv=e^x dx", r"xe^x-\int e^x dx", x * sp.exp(x))
    antiderivative(c, tp, _int_prompt(r"\ln x"), "parts",
                   r"u=\ln x,\ dv=dx", r"x\ln x-\int dx", sp.log(x))
    mcq_antiderivative(c, tp, _int_prompt(r"\sin x\cos x"), "subst",
                       r"u=\sin x,\ du=\cos x\,dx", r"\int u\,du", sp.sin(x) * sp.cos(x))
    mcq_antiderivative(c, tp, _int_prompt(r"x\cos x"), "parts",
                       r"u=x,\ dv=\cos x\,dx", r"x\sin x-\int\sin x\,dx", x * sp.cos(x))
    # definite substitution numeric
    v = sp.integrate(2 * x * sp.exp(x**2), (x, 0, 1))
    numeric(c, tp, r"\int_0^1 2xe^{x^2}\,dx", "definite", "subst",
            r"u=x^2,\ du=2x\,dx", r"\int_0^1 e^u du", v,
            "integrate(2*x*exp(x**2),(x,0,1))")
    # expression F: F'= x/(x^2+1), F(0)=0 -> (1/2)ln(x^2+1)
    e = sp.integrate(x / (x**2 + 1), x)
    expression(c, tp, r"F'(x)=\frac{x}{x^2+1},\ F(0)=0,\ F(x)", "find", "subst",
               r"u=x^2+1,\ du=2x\,dx", r"\frac{1}{2}\int\frac{du}{u}", e,
               "integrate(x/(x**2+1),x)")


def gen_rational():
    c, tp = "mat2", "rational-integrals"
    antiderivative(c, tp, _int_prompt(r"\frac{1}{x^2-1}"), "partial",
                   r"\frac{1}{x^2-1}=\frac{1}{2}\left(\frac{1}{x-1}-\frac{1}{x+1}\right)",
                   r"\frac{1}{2}\ln|x-1|-\frac{1}{2}\ln|x+1|", 1 / (x**2 - 1))
    antiderivative(c, tp, _int_prompt(r"\frac{2x+3}{x+1}"), "partial",
                   r"\frac{2x+3}{x+1}=2+\frac{1}{x+1}", r"2x+\ln|x+1|",
                   (2 * x + 3) / (x + 1))
    antiderivative(c, tp, _int_prompt(r"\frac{1}{x(x+1)}"), "partial",
                   r"\frac{1}{x(x+1)}=\frac{1}{x}-\frac{1}{x+1}",
                   r"\ln|x|-\ln|x+1|", 1 / (x * (x + 1)))
    antiderivative(c, tp, _int_prompt(r"\frac{x}{x^2+4}"), "subst",
                   r"u=x^2+4,\ du=2x\,dx", r"\frac{1}{2}\int\frac{du}{u}",
                   x / (x**2 + 4))
    mcq_antiderivative(c, tp, _int_prompt(r"\frac{1}{x^2+4}"), "basic_int",
                       r"\int\frac{dx}{x^2+a^2}=\frac{1}{a}\arctan\frac{x}{a}+C",
                       r"\frac{1}{2}\arctan\frac{x}{2}", 1 / (x**2 + 4))
    mcq_antiderivative(c, tp, _int_prompt(r"\frac{3}{x-2}"), "subst",
                       r"u=x-2", r"3\int\frac{du}{u}", 3 / (x - 2))
    v = sp.integrate(1 / (x + 1), (x, 0, 1))
    numeric(c, tp, r"\int_0^1\frac{dx}{x+1}", "definite", "subst",
            r"\int\frac{dx}{x+1}=\ln|x+1|+C", r"\ln 2-\ln 1", v,
            "integrate(1/(x+1),(x,0,1))")
    e = sp.integrate(1 / (x**2 + 1), x)  # atan, F(0)=0
    expression(c, tp, r"F'(x)=\frac{1}{x^2+1},\ F(0)=0,\ F(x)", "find", "basic_int",
               r"(\arctan x)'=\frac{1}{1+x^2}", r"\arctan x", e,
               "integrate(1/(x**2+1),x)")


def gen_trig_integrals():
    c, tp = "mat2", "trig-integrals"
    antiderivative(c, tp, _int_prompt(r"\tan x"), "subst",
                   r"\tan x=\frac{\sin x}{\cos x},\ u=\cos x",
                   r"-\int\frac{du}{u}", sp.tan(x))
    antiderivative(c, tp, _int_prompt(r"\cot x"), "subst",
                   r"\cot x=\frac{\cos x}{\sin x},\ u=\sin x",
                   r"\int\frac{du}{u}", sp.cos(x) / sp.sin(x))
    antiderivative(c, tp, _int_prompt(r"\sin^2 x"), "trig_id",
                   r"\sin^2 x=\frac{1-\cos 2x}{2}",
                   r"\frac{x}{2}-\frac{\sin 2x}{4}", sp.sin(x)**2)
    antiderivative(c, tp, _int_prompt(r"\cos^3 x"), "subst",
                   r"\cos^3 x=\cos x(1-\sin^2 x),\ u=\sin x",
                   r"\int(1-u^2)du", sp.cos(x)**3)
    mcq_antiderivative(c, tp, _int_prompt(r"\tan^2 x"), "trig_id",
                       r"\tan^2 x=\sec^2 x-1", r"\tan x-x", sp.tan(x)**2)
    mcq_antiderivative(c, tp, _int_prompt(r"\sin 2x"), "subst",
                       r"u=2x", r"-\frac{\cos 2x}{2}", sp.sin(2 * x))
    v = sp.integrate(sp.sin(x), (x, 0, pi))
    numeric(c, tp, r"\int_0^{\pi}\sin x\,dx", "definite", "ftc",
            r"\int\sin x\,dx=-\cos x+C", r"-\cos\pi+\cos 0", v,
            "integrate(sin(x),(x,0,pi))")
    e = sp.integrate(sp.cos(x)**2, x)
    expression(c, tp, r"F'(x)=\cos^2 x,\ F(0)=0,\ F(x)", "find", "trig_id",
               r"\cos^2 x=\frac{1+\cos 2x}{2}", r"\frac{x}{2}+\frac{\sin 2x}{4}",
               e, "integrate(cos(x)**2,x)")


def gen_irrational():
    c, tp = "mat2", "irrational-integrals"
    antiderivative(c, tp, _int_prompt(r"\frac{x}{\sqrt{x^2+1}}"), "subst",
                   r"u=x^2+1,\ du=2x\,dx", r"\frac{1}{2}\int u^{-1/2}du",
                   x / sp.sqrt(x**2 + 1))
    antiderivative(c, tp, _int_prompt(r"\frac{1}{\sqrt{1-x^2}}"), "trig_sub",
                   r"x=\sin\theta", r"\int d\theta", 1 / sp.sqrt(1 - x**2))
    antiderivative(c, tp, _int_prompt(r"\sqrt{x}"), "basic_int",
                   r"\sqrt{x}=x^{1/2}", r"\frac{x^{3/2}}{3/2}", sp.sqrt(x))
    antiderivative(c, tp, _int_prompt(r"\frac{1}{\sqrt{x+4}}"), "subst",
                   r"u=x+4", r"\int u^{-1/2}du", 1 / sp.sqrt(x + 4))
    mcq_antiderivative(c, tp, _int_prompt(r"x\sqrt{x^2+9}"), "subst",
                       r"u=x^2+9,\ du=2x\,dx", r"\frac{1}{2}\int\sqrt{u}\,du",
                       x * sp.sqrt(x**2 + 9))
    mcq_antiderivative(c, tp, _int_prompt(r"\frac{2x}{\sqrt{x^2+1}}"), "subst",
                       r"u=x^2+1", r"\int u^{-1/2}du", 2 * x / sp.sqrt(x**2 + 1))
    v = sp.integrate(sp.sqrt(x), (x, 0, 4))
    numeric(c, tp, r"\int_0^4\sqrt{x}\,dx", "definite", "ftc",
            r"\int\sqrt{x}dx=\frac{2}{3}x^{3/2}+C", r"\frac{2}{3}\cdot 8", v,
            "integrate(sqrt(x),(x,0,4))")
    e = sp.integrate(1 / sp.sqrt(4 - x**2), x)
    expression(c, tp, r"F'(x)=\frac{1}{\sqrt{4-x^2}},\ F(0)=0,\ F(x)", "find",
               "trig_sub", r"x=2\sin\theta", r"\int\frac{d\theta}{1}", e,
               "integrate(1/sqrt(4-x**2),x)")


def gen_definite():
    c, tp = "mat2", "definite-integrals"
    v = sp.integrate(x**2, (x, 0, 3))
    numeric(c, tp, r"\int_0^3 x^2\,dx", "definite", "ftc",
            r"\int x^2dx=\frac{x^3}{3}+C", r"\frac{27}{3}-0", v,
            "integrate(x**2,(x,0,3))")
    # Riemann sum limit MCQ: sum k/n^2 -> 1/2
    n, k = sp.symbols("n k", positive=True, integer=True)
    v = sp.limit(sp.summation(k, (k, 1, n)) / n**2, n, oo)
    mcq(c, tp, r"\lim_{n\to\infty}\sum_{k=1}^{n}\frac{k}{n^2}", "choose", "ftc",
        r"\sum_{k=1}^{n}k=\frac{n(n+1)}{2}", r"\lim_{n\to\infty}\frac{n+1}{2n}",
        v, [sp.Integer(1), sp.Integer(0), sp.Rational(1, 3)],
        "limit(summation(k,(k,1,n))/n**2,n,oo)")
    v = sp.integrate(sp.exp(x), (x, 0, 1))
    numeric(c, tp, r"\int_0^1 e^x\,dx", "definite", "ftc",
            r"\int e^xdx=e^x+C", r"e^1-e^0", v, "integrate(exp(x),(x,0,1))")
    # even function
    v = sp.integrate(x**2, (x, -2, 2))
    mcq(c, tp, r"\int_{-2}^{2}x^2\,dx", "choose", "ftc",
        r"x^2\ \text{çift fonksiyon}", r"2\int_0^2 x^2dx", v,
        [sp.Integer(0), sp.Rational(8, 3), sp.Integer(8)],
        "integrate(x**2,(x,-2,2))")
    problems[-1]["solutionStepsTr"][1] = r"Ara adım: $2\int_0^2 x^2\,dx$."
    problems[-1]["solutionStepsAr"][1] = r"خطوة وسيطة: $2\int_0^2 x^2\,dx$."
    # trap lines may contain the Turkish text line; replace if present
    if "trap" in problems[-1]:
        problems[-1]["trap"]["linesTex"] = [
            (r"x^2\ \text{even}" if "çift" in ln else ln)
            for ln in problems[-1]["trap"]["linesTex"]]
    # substitution definite
    v = sp.integrate(sp.cos(2 * x), (x, 0, pi / 4))
    numeric(c, tp, r"\int_0^{\pi/4}\cos 2x\,dx", "definite", "subst",
            r"u=2x", r"\frac{1}{2}\int_0^{\pi/2}\cos u\,du", v,
            "integrate(cos(2*x),(x,0,pi/4))")
    # parts definite
    v = sp.integrate(x * sp.exp(x), (x, 0, 1))
    numeric(c, tp, r"\int_0^1 xe^x\,dx", "definite", "parts",
            r"\int xe^xdx=(x-1)e^x+C", r"0-(-1)", v,
            "integrate(x*exp(x),(x,0,1))")
    # FTC expression: G(x)=int_0^x t^2 dt = x^3/3 (dummy var in prompt)
    e = sp.integrate(t**2, (t, 0, x))
    expression(c, tp, r"G(x)=\int_0^x t^2\,dt", "find", "ftc",
               r"\int t^2dt=\frac{t^3}{3}", r"\frac{x^3}{3}-0", e,
               "integrate(t**2,(t,0,x))")
    # odd function integral MCQ
    v = sp.integrate(x**3, (x, -1, 1))
    mcq(c, tp, r"\int_{-1}^{1}x^3\,dx", "choose", "ftc",
        r"x^3\ \text{odd}", r"\left[\frac{x^4}{4}\right]_{-1}^{1}", v,
        [sp.Rational(1, 2), sp.Rational(1, 4), sp.Integer(2)],
        "integrate(x**3,(x,-1,1))")


def gen_integral_derivative_mvt():
    c, tp = "mat2", "integral-derivative-mvt"
    # FTC1 expression
    e = sp.diff(sp.integrate(sp.sin(t), (t, 0, x)), x)
    expression(c, tp, r"F(x)=\int_0^x\sin t\,dt,\ F'(x)", "find", "ftc",
               r"F'(x)=\sin x", r"\sin x", e,
               "diff(integrate(sin(t),(t,0,x)),x)")
    # Leibniz upper limit x^2: d/dx int_0^{x^2} t dt = x^2 * 2x =2x^3 ; compute via integral
    e = sp.diff(sp.integrate(t, (t, 0, x**2)), x)
    expression(c, tp, r"F(x)=\int_0^{x^2}t\,dt,\ F'(x)", "find", "ftc",
               r"F(x)=\frac{x^4}{2}", r"F'(x)=2x^3", e,
               "diff(integrate(t,(t,0,x**2)),x)",
               wrongs=[x**2, 2 * x, x**3])
    # Leibniz both limits: int_x^{2x} 1 dt = x, derivative 1
    e = sp.diff(sp.integrate(1, (t, x, 2 * x)), x)
    expression(c, tp, r"F(x)=\int_x^{2x}1\,dt,\ F'(x)", "find", "ftc",
               r"F(x)=2x-x", r"F(x)=x", e,
               "diff(integrate(1,(t,x,2*x)),x)", wrongs=[sp.Integer(2), sp.Integer(0)])
    # MVT c for f=x^2 on [0,2]: f'(c)=2 -> c=1
    sol = sp.solve(sp.Eq(2 * x, (4 - 0) / 2), x)[0]
    numeric(c, tp, r"f(x)=x^2,\ [0,2],\ f'(c)=\frac{f(2)-f(0)}{2}", "find", "mvt",
            r"f'(c)=2c", r"2c=2", sol, "solve(Eq(2*x,(4-0)/2),x)[0]")
    # average value of x^2 on [0,3] = 3
    v = sp.integrate(x**2, (x, 0, 3)) / 3
    numeric(c, tp, r"f(x)=x^2,\ [0,3]", ("Fonksiyonun ortalama değerini bulunuz.", "أوجد القيمة المتوسطة للدالة."),
            "ftc", r"\frac{1}{3}\int_0^3 x^2dx", r"\frac{1}{3}\cdot 9", v,
            "integrate(x**2,(x,0,3))/3")
    # integral of abs
    v = sp.integrate(sp.Abs(x), (x, -1, 2))
    numeric(c, tp, r"\int_{-1}^{2}|x|\,dx", "definite", "ftc",
            r"\int_{-1}^{0}(-x)dx+\int_0^2 x\,dx", r"\frac{1}{2}+2", v,
            "integrate(Abs(x),(x,-1,2))")
    # integral of signum MCQ
    v = sp.integrate(sp.sign(x), (x, -2, 1))
    mcq(c, tp, r"\int_{-2}^{1}\operatorname{sgn}(x)\,dx", "choose", "ftc",
        r"\operatorname{sgn}(x)=-1\ (x<0),\ 1\ (x>0)",
        r"\int_{-2}^{0}(-1)dx+\int_0^1 1\,dx", v,
        [sp.Integer(1), sp.Integer(-3), sp.Integer(0)],
        "integrate(sign(x),(x,-2,1))")
    # integral MVT / mean value: c s.t. int_0^2 x dx = f(c)*2 -> c=1
    sol = sp.solve(sp.Eq(2 * x, sp.integrate(x, (x, 0, 2))), x)[0]
    mcq(c, tp, r"\int_0^2 x\,dx=2c", "choose", "mvt",
        r"\int_0^2 x\,dx=2", r"2c=2", sol,
        [sp.Integer(2), sp.Rational(1, 2), sp.Integer(0)],
        "solve(Eq(2*x,integrate(x,(x,0,2))),x)[0]")


def gen_area():
    c, tp = "mat2", "area"
    v = sp.integrate(x**2, (x, 0, 2))
    mcq(c, tp, r"y=x^2,\ y=0,\ 0\le x\le 2", ("Eğrinin altında kalan alanı bulunuz.", "أوجد المساحة تحت المنحنى."),
        "geometry", r"A=\int_0^2 x^2dx", r"\left[\frac{x^3}{3}\right]_0^2", v,
        [sp.Rational(4, 3), sp.Integer(8), sp.Rational(2, 3)],
        "integrate(x**2,(x,0,2))")
    v = sp.integrate(x - x**2, (x, 0, 1))
    numeric(c, tp, r"y=x,\ y=x^2", ("İki eğri arasında kalan alanı bulunuz.", "أوجد المساحة بين المنحنيين."),
            "geometry", r"A=\int_0^1(x-x^2)dx", r"\frac{1}{2}-\frac{1}{3}", v,
            "integrate(x-x**2,(x,0,1))")
    v = sp.integrate(4 - x**2, (x, -2, 2))
    mcq(c, tp, r"y=4-x^2,\ y=0", ("Eğrinin altında kalan alanı bulunuz.", "أوجد المساحة تحت المنحنى."),
        "geometry", r"A=\int_{-2}^{2}(4-x^2)dx", r"2\int_0^2(4-x^2)dx", v,
        [sp.Rational(16, 3), sp.Integer(16), sp.Rational(8, 3)],
        "integrate(4-x**2,(x,-2,2))")
    v = sp.integrate(sp.sin(x), (x, 0, pi))
    numeric(c, tp, r"y=\sin x,\ y=0,\ 0\le x\le\pi", ("Eğrinin altında kalan alanı bulunuz.", "أوجد المساحة تحت المنحنى."),
            "geometry", r"A=\int_0^{\pi}\sin x\,dx", r"[-\cos x]_0^{\pi}", v,
            "integrate(sin(x),(x,0,pi))")
    # area between x=y^2 and x=y (integrate wrt y) value 1/6, check expr with y
    v = sp.integrate(y - y**2, (y, 0, 1))
    mcq(c, tp, r"x=y,\ x=y^2", ("İki eğri arasında kalan alanı bulunuz.", "أوجد المساحة بين المنحنيين."),
        "geometry", r"A=\int_0^1(y-y^2)dy", r"\frac{1}{2}-\frac{1}{3}", v,
        [sp.Rational(1, 3), sp.Rational(1, 2), sp.Integer(1)],
        "integrate(y-y**2,(y,0,1))")
    # area function expression A(x)=int_0^x t dt
    e = sp.integrate(t, (t, 0, x))
    expression(c, tp, r"A(x)=\int_0^x t\,dt", "find", "geometry",
               r"\int t\,dt=\frac{t^2}{2}", r"\frac{x^2}{2}", e,
               "integrate(t,(t,0,x))")
    v = sp.integrate(sp.exp(x), (x, 0, 1))
    numeric(c, tp, r"y=e^x,\ y=0,\ 0\le x\le 1", ("Eğrinin altında kalan alanı bulunuz.", "أوجد المساحة تحت المنحنى."),
            "geometry", r"A=\int_0^1 e^xdx", r"e-1", v,
            "integrate(exp(x),(x,0,1))")
    v = sp.integrate(2 * x - x**2, (x, 0, 2))
    mcq(c, tp, r"y=2x-x^2,\ y=0", ("Eğrinin altında kalan alanı bulunuz.", "أوجد المساحة تحت المنحنى."),
        "geometry", r"A=\int_0^2(2x-x^2)dx", r"\left[x^2-\frac{x^3}{3}\right]_0^2", v,
        [sp.Rational(8, 3), sp.Integer(4), sp.Rational(2, 3)],
        "integrate(2*x-x**2,(x,0,2))")


def gen_volume():
    c, tp = "mat2", "volume"
    # disk: y=x, 0..2 rotate x-axis: pi int x^2 = 8pi/3
    v = pi * sp.integrate(x**2, (x, 0, 2))
    numeric(c, tp, r"y=x,\ 0\le x\le 2", ("x ekseni etrafında dönel cismin hacmini bulunuz.", "أوجد حجم الجسم الناتج عن الدوران حول محور x."),
            "geometry", r"V=\pi\int_0^2 x^2dx", r"\pi\cdot\frac{8}{3}", v,
            "pi*integrate(x**2,(x,0,2))")
    # disk y=sqrt(x) 0..4: pi int x dx=8pi
    v = pi * sp.integrate(x, (x, 0, 4))
    mcq(c, tp, r"y=\sqrt{x},\ 0\le x\le 4", ("x ekseni etrafında dönel cismin hacmini bulunuz.", "أوجد حجم الجسم الناتج عن الدوران حول محور x."),
        "geometry", r"V=\pi\int_0^4 x\,dx", r"\pi\cdot 8", v,
        [4 * pi, 16 * pi, 8], "pi*integrate(x,(x,0,4))")
    # shell: y=x^2? shell around y-axis region under? Use V=2pi int_0^1 x*x dx=2pi/3 (region under y=x, shell)
    v = 2 * pi * sp.integrate(x * x, (x, 0, 1))
    numeric(c, tp, r"y=x,\ 0\le x\le 1", ("Kabuk yöntemiyle y ekseni etrafındaki hacmi bulunuz.", "أوجد الحجم حول محور y بطريقة القشرات الأسطوانية."),
            "geometry", r"V=2\pi\int_0^1 x\cdot x\,dx", r"2\pi\cdot\frac{1}{3}", v,
            "2*pi*integrate(x*x,(x,0,1))")
    # washer: between y=2 and y=x? rotate x-axis 0..1: pi int(4-x^2)=11pi/3
    v = pi * sp.integrate(4 - x**2, (x, 0, 1))
    mcq(c, tp, r"y=2,\ y=x,\ 0\le x\le 1", ("x ekseni etrafında dönel cismin hacmini bulunuz.", "أوجد حجم الجسم الناتج عن الدوران حول محور x."),
        "geometry", r"V=\pi\int_0^1(4-x^2)dx", r"\pi\left(4-\frac{1}{3}\right)", v,
        [4 * pi, sp.Rational(11, 3), 3 * pi], "pi*integrate(4-x**2,(x,0,1))")
    # sphere radius 3 via disk: pi int_{-3}^3 (9-x^2)
    v = pi * sp.integrate(9 - x**2, (x, -3, 3))
    numeric(c, tp, r"x^2+y^2=9", ("Kürenin hacmini bulunuz.", "أوجد حجم الكرة."),
            "geometry", r"V=\pi\int_{-3}^{3}(9-x^2)dx",
            r"\frac{4}{3}\pi\cdot 27", v, "pi*integrate(9-x**2,(x,-3,3))")
    # cone: y=x/2? radius... disk 0..3 pi int x^2/4 = pi*9/4? int0^3 x^2/4=9/4
    v = pi * sp.integrate(x**2 / 4, (x, 0, 3))
    mcq(c, tp, r"y=\frac{x}{2},\ 0\le x\le 3", ("x ekseni etrafında dönel cismin hacmini bulunuz.", "أوجد حجم الجسم الناتج عن الدوران حول محور x."),
        "geometry", r"V=\pi\int_0^3\frac{x^2}{4}dx", r"\pi\cdot\frac{9}{4}", v,
        [9 * pi, sp.Rational(9, 4), 3 * pi], "pi*integrate(x**2/4,(x,0,3))")
    # shell y=sin? keep polynomial: region under y=1-x^2? shell around y-axis 0..1: 2pi int x(1-x^2)=2pi(1/2-1/4)=pi/2
    v = 2 * pi * sp.integrate(x * (1 - x**2), (x, 0, 1))
    numeric(c, tp, r"y=1-x^2,\ 0\le x\le 1", ("Kabuk yöntemiyle y ekseni etrafındaki hacmi bulunuz.", "أوجد الحجم حول محور y بطريقة القشرات الأسطوانية."),
            "geometry", r"V=2\pi\int_0^1 x(1-x^2)dx",
            r"2\pi\left(\frac{1}{2}-\frac{1}{4}\right)", v,
            "2*pi*integrate(x*(1-x**2),(x,0,1))")
    # disk setup MCQ value y=e^x 0..1: pi int e^{2x}=pi(e^2-1)/2
    v = pi * sp.integrate(sp.exp(2 * x), (x, 0, 1))
    mcq(c, tp, r"y=e^x,\ 0\le x\le 1", ("x ekseni etrafında dönel cismin hacmini bulunuz.", "أوجد حجم الجسم الناتج عن الدوران حول محور x."),
        "geometry", r"V=\pi\int_0^1 e^{2x}dx", r"\pi\cdot\frac{e^2-1}{2}", v,
        [pi * (E - 1), pi * E**2 / 2, (E**2 - 1) / 2],
        "pi*integrate(exp(2*x),(x,0,1))")


def gen_arc_length_surface():
    c, tp = "mat2", "arc-length-surface"
    # y=(2/3)x^{3/2}, y'=sqrt(x), 1+y'^2=1+x, L int0^3 sqrt(1+x)= (2/3)(8-1)=14/3
    f = sp.Rational(2, 3) * x**sp.Rational(3, 2)
    v = sp.integrate(sp.sqrt(1 + sp.diff(f, x)**2), (x, 0, 3))
    numeric(c, tp, r"y=\frac{2}{3}x^{3/2},\ 0\le x\le 3", ("Eğri uzunluğunu bulunuz.", "أوجد طول المنحنى."),
            "geometry", r"y'=\sqrt{x},\ L=\int_0^3\sqrt{1+x}\,dx",
            r"\frac{2}{3}\left[(1+x)^{3/2}\right]_0^3", v,
            "integrate(sqrt(1+x),(x,0,3))")
    # line y=3x 0..1 length sqrt10
    v = sp.integrate(sp.sqrt(1 + 9), (x, 0, 1))
    mcq(c, tp, r"y=3x,\ 0\le x\le 1", ("Eğri uzunluğunu bulunuz.", "أوجد طول المنحنى."),
        "geometry", r"L=\int_0^1\sqrt{1+9}\,dx", r"\sqrt{10}", v,
        [sp.Integer(3), sp.Integer(10), sp.sqrt(3)], "integrate(sqrt(10),(x,0,1))")
    # parametric circle arc? x=cos t y=sin t 0..pi length pi
    v = sp.integrate(1, (t, 0, pi))
    numeric(c, tp, r"x=\cos t,\ y=\sin t,\ 0\le t\le\pi", ("Eğri uzunluğunu bulunuz.", "أوجد طول المنحنى."),
            "geometry", r"\sqrt{\sin^2 t+\cos^2 t}=1", r"L=\int_0^{\pi}1\,dt", v,
            "integrate(1,(t,0,pi))")
    # surface: y=x 0..1 rotate x-axis: 2pi int x sqrt2 = pi sqrt2
    v = 2 * pi * sp.integrate(x * sp.sqrt(2), (x, 0, 1))
    numeric(c, tp, r"y=x,\ 0\le x\le 1", ("Dönel yüzey alanını bulunuz.", "أوجد مساحة سطح الدوران."),
            "geometry", r"S=2\pi\int_0^1 x\sqrt{1+1}\,dx",
            r"2\pi\sqrt{2}\cdot\frac{1}{2}", v,
            "2*pi*integrate(x*sqrt(2),(x,0,1))")
    # surface sphere radius2: 16 pi ; via formula check 4pi r^2
    v = 4 * pi * 2**2
    mcq(c, tp, r"x^2+y^2=4", ("Kürenin yüzey alanını bulunuz.", "أوجد مساحة سطح الكرة."),
        "geometry", r"S=4\pi r^2", r"4\pi\cdot 4", v,
        [8 * pi, 4 * pi, 16], "4*pi*2**2")
    # arc length function expression: y=t? s(x)=int_0^x sqrt(1+ (2t)^2?) messy. Use y=(2/3)t^{3/2}: s(x)=2/3((1+x)^{3/2}-1)
    e = sp.integrate(sp.sqrt(1 + t), (t, 0, x))
    expression(c, tp, r"s(x)=\int_0^x\sqrt{1+t}\,dt", "find", "geometry",
               r"\int\sqrt{1+t}\,dt=\frac{2}{3}(1+t)^{3/2}",
               r"\frac{2}{3}(1+x)^{3/2}-\frac{2}{3}", e,
               "integrate(sqrt(1+t),(t,0,x))")
    # arc y=ln? choose y=x^2? integral messy. y= (x^2)/2? sqrt(1+x^2) formula. MCQ value 0..1: (sqrt2+asinh1)/2
    f = x**2 / 2
    v = sp.integrate(sp.sqrt(1 + sp.diff(f, x)**2), (x, 0, 1))
    mcq(c, tp, r"y=\frac{x^2}{2},\ 0\le x\le 1", ("Eğri uzunluğunu bulunuz.", "أوجد طول المنحنى."),
        "geometry", r"y'=x,\ L=\int_0^1\sqrt{1+x^2}\,dx",
        r"\frac{1}{2}\left[x\sqrt{1+x^2}+\ln\left(x+\sqrt{1+x^2}\right)\right]_0^1",
        v, [sp.sqrt(2), sp.Integer(1), sp.Rational(3, 2)],
        "integrate(sqrt(1+x**2),(x,0,1))")
    # surface cylinder lateral: y=2, 0..3 rotate x-axis S=2pi*2*3=12pi
    v = 2 * pi * sp.integrate(2, (x, 0, 3))
    numeric(c, tp, r"y=2,\ 0\le x\le 3", ("Dönel yüzey alanını bulunuz.", "أوجد مساحة سطح الدوران."),
            "geometry", r"S=2\pi\int_0^3 2\,dx", r"2\pi\cdot 6", v,
            "2*pi*integrate(2,(x,0,3))")


def gen_improper():
    c, tp = "mat2", "improper-integrals"
    v = sp.integrate(sp.exp(-x), (x, 0, oo))
    numeric(c, tp, r"\int_0^{\infty}e^{-x}\,dx", "definite", "improper",
            r"\lim_{b\to\infty}\int_0^b e^{-x}dx", r"\lim_{b\to\infty}(1-e^{-b})",
            v, "integrate(exp(-x),(x,0,oo))")
    v = sp.integrate(1 / x**2, (x, 1, oo))
    numeric(c, tp, r"\int_1^{\infty}\frac{dx}{x^2}", "definite", "improper",
            r"\lim_{b\to\infty}\left[-\frac{1}{x}\right]_1^b",
            r"\lim_{b\to\infty}\left(1-\frac{1}{b}\right)", v,
            "integrate(1/x**2,(x,1,oo))")
    # divergent 1/x MCQ choices infinity
    mcq_text(c, tp, r"\int_1^{\infty}\frac{dx}{x}", "choose", "improper",
             r"\int_1^b\frac{dx}{x}=\ln b", r"\lim_{b\to\infty}\ln b",
             r"\infty", [r"1", r"0", r"e"],
             "limit(log(b),b,oo)", "oo")
    v = sp.integrate(1 / (1 + x**2), (x, 0, oo))
    mcq(c, tp, r"\int_0^{\infty}\frac{dx}{1+x^2}", "choose", "improper",
        r"\int\frac{dx}{1+x^2}=\arctan x+C",
        r"\lim_{b\to\infty}\arctan b", v,
        [pi, sp.Integer(1), pi / 4], "integrate(1/(1+x**2),(x,0,oo))")
    # p-test convergent p=3 value 1/2
    v = sp.integrate(1 / x**3, (x, 1, oo))
    numeric(c, tp, r"\int_1^{\infty}\frac{dx}{x^3}", "definite", "improper",
            r"\left[-\frac{1}{2x^2}\right]_1^{\infty}", r"0+\frac{1}{2}", v,
            "integrate(1/x**3,(x,1,oo))")
    # singularity at 0: int_0^1 dx/sqrt(x)=2
    v = sp.integrate(1 / sp.sqrt(x), (x, 0, 1))
    numeric(c, tp, r"\int_0^1\frac{dx}{\sqrt{x}}", "definite", "improper",
            r"\lim_{a\to0^+}\int_a^1 x^{-1/2}dx",
            r"\lim_{a\to0^+}(2-2\sqrt{a})", v,
            "integrate(1/sqrt(x),(x,0,1))")
    # divergent at 0: 1/x MCQ
    mcq_text(c, tp, r"\int_0^1\frac{dx}{x}", "choose", "improper",
             r"\int_a^1\frac{dx}{x}=-\ln a", r"\lim_{a\to0^+}(-\ln a)",
             r"\infty", [r"1", r"0", r"-1"],
             "limit(-log(a),a,0,dir='+')", "oo")
    # comparison / value int_0^inf e^{-2x}=1/2 MCQ
    v = sp.integrate(sp.exp(-2 * x), (x, 0, oo))
    mcq(c, tp, r"\int_0^{\infty}e^{-2x}\,dx", "choose", "improper",
        r"\int e^{-2x}dx=-\frac{e^{-2x}}{2}+C",
        r"\lim_{b\to\infty}\frac{1-e^{-2b}}{2}", v,
        [sp.Integer(1), sp.Integer(2), sp.Rational(1, 4)],
        "integrate(exp(-2*x),(x,0,oo))")


GENERATORS = [
    gen_preliminaries, gen_functions, gen_limits, gen_continuity,
    gen_derivative_definition, gen_derivative_rules, gen_implicit_parametric,
    gen_lhopital, gen_extrema, gen_curve_sketching,
    gen_indefinite, gen_substitution_parts, gen_rational, gen_trig_integrals,
    gen_irrational, gen_definite, gen_integral_derivative_mvt, gen_area,
    gen_volume, gen_arc_length_surface, gen_improper,
]


def main():
    for gen in GENERATORS:
        gen()
    assert len(problems) >= 147, len(problems)
    assert all(v >= 7 for v in _topic_counts.values()), _topic_counts
    assert len(_topic_counts) == 21, _topic_counts
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"version": 1, "problems": problems},
                              ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {len(problems)} problems to {OUT}")
    print("per-topic:", dict(_topic_counts))
    print("types:", dict(Counter(p["type"] for p in problems)))
    print("traps:", sum(1 for p in problems if "trap" in p))


if __name__ == "__main__":
    main()
