#!/usr/bin/env python3
"""Diversity layer (bank v2): one NEW mathematical family per topic.

Appended after the original 168 problems so stable IDs never change.
Each family differs in kind from the parametric families already present
(interval answers, DNE limits, logarithmic differentiation, optimization
word problem, arc length with a closed form, ...). All answers are
computed/asserted with SymPy here; verify_bank.py re-derives them.
"""
import sympy as sp

x, t = sp.symbols("x t", real=True)
oo, pi, E = sp.oo, sp.pi, sp.E


def gen_diversity(api):
    add, numeric, expression, antiderivative, mcq = (
        api["add"], api["numeric"], api["expression"],
        api["antiderivative"], api["mcq"])

    # preliminaries — absolute-value inequality, interval answer kind
    s = sp.solveset(sp.Abs(2 * x - 1) <= 5, x, domain=sp.S.Reals)
    assert s == sp.Interval(-2, 3)
    add("mat1", "preliminaries", "interval", r"|2x-1|\le 5", "choose", "sign",
        r"-5\le 2x-1\le 5", r"-4\le 2x\le 6", "[-2,3]", "(-2,3)",
        {"kind": "interval", "expr": "solveset(Abs(2*x-1)<=5,x,domain=S.Reals)",
         "expected": str(s), "expectedTex": "[-2,3]"},
        answer={"interval": {"lo": -2, "hi": 3, "loOpen": False, "hiOpen": False}})

    # functions — domain of sqrt(9-x^2), interval answer kind
    s = sp.solveset(9 - x**2 >= 0, x, domain=sp.S.Reals)
    assert s == sp.Interval(-3, 3)
    add("mat1", "functions", "interval", r"f(x)=\sqrt{9-x^2}", "domain", "sign",
        r"9-x^2\ge 0", r"x^2\le 9", "[-3,3]", "(-3,3)",
        {"kind": "interval", "expr": "solveset(9-x**2>=0,x,domain=S.Reals)",
         "expected": str(s), "expectedTex": "[-3,3]"},
        answer={"interval": {"lo": -3, "hi": 3, "loOpen": False, "hiOpen": False}})

    # limits — two-sided limit does not exist, scalar_or_dne kind
    left = sp.limit(sp.Abs(x) / x, x, 0, dir="-")
    right = sp.limit(sp.Abs(x) / x, x, 0, dir="+")
    assert left == -1 and right == 1
    add("mat1", "limits", "scalar_or_dne", r"\lim_{x\to 0}\frac{|x|}{x}",
        "limit", "direct", r"x<0\Rightarrow |x|=-x", r"\lim_{x\to0^-}=-1,\ \lim_{x\to0^+}=1",
        r"\text{DNE}", "0",
        {"kind": "dne", "expr": "limit(Abs(x)/x,x,0,dir='-')",
         "expected": "-1", "expectedTex": r"\text{DNE}"},
        answer={"dne": True})

    # continuity — jump discontinuity limit DNE
    left = sp.limit(sp.sign(x), x, 0, dir="-")
    right = sp.limit(sp.sign(x), x, 0, dir="+")
    assert left == -1 and right == 1
    add("mat1", "continuity", "scalar_or_dne",
        r"f(x)=\operatorname{sgn}(x),\ \lim_{x\to 0}f(x)", "limit", "continuity",
        r"x<0\Rightarrow f(x)=-1", r"x>0\Rightarrow f(x)=1",
        r"\text{DNE}", "0",
        {"kind": "dne", "expr": "limit(sign(x),x,0,dir='-')",
         "expected": "-1", "expectedTex": r"\text{DNE}"},
        answer={"dne": True})

    # derivative-definition — f'(1) for sqrt(x) from the limit definition
    h = sp.symbols("h", real=True)
    v = sp.limit((sp.sqrt(1 + h) - 1) / h, h, 0)
    numeric("mat1", "derivative-definition", r"f(x)=\sqrt{x},\ f'(1)", "find",
            "definition", r"f'(1)=\lim_{h\to0}\frac{\sqrt{1+h}-1}{h}",
            r"\frac{1}{\sqrt{1+h}+1}", v,
            "limit((sqrt(1+h)-1)/h,h,0)")

    # derivative-rules — logarithmic differentiation of x^x
    e = sp.diff(x**x, x)
    expression("mat1", "derivative-rules", r"f(x)=x^x,\ f'(x)", "deriv", "chain",
               r"\ln f=x\ln x", r"\frac{f'}{f}=\ln x+1", e,
               "diff(x**x,x)", wrongs=[x * x**(x - 1), x**x * sp.log(x)])

    # implicit-parametric — ellipse slope at (3, 8/5)? use x^2/25+y^2/9=1 at (3,12/5)... simpler (0,3) vertical; use (3, 12/5): slope=-(9*3)/(25*12/5)=-27/60=-9/20
    v = sp.Rational(-9, 20)
    numeric("mat1", "implicit-parametric",
            r"\frac{x^2}{25}+\frac{y^2}{9}=1,\ \left(3,\frac{12}{5}\right),\ \frac{dy}{dx}",
            "find", "implicit", r"\frac{2x}{25}+\frac{2y}{9}\frac{dy}{dx}=0",
            r"\frac{dy}{dx}=-\frac{9x}{25y}", v, "-9*3/(25*(12/5))")

    # lhopital — (tan x - x)/x^3 -> 1/3
    expr = (sp.tan(x) - x) / x**3
    v = sp.limit(expr, x, 0)
    numeric("mat1", "lhopital", r"\lim_{x\to0}\frac{\tan x-x}{x^3}", "limit",
            "lhopital", r"\frac{0}{0}", r"\lim_{x\to0}\frac{\sec^2x-1}{3x^2}", v,
            f"limit({expr},x,0)")

    # extrema-optimization — max area rectangle, perimeter 40
    a = sp.symbols("a", real=True)
    area = a * (20 - a)
    crit = sp.solve(sp.diff(area, a), a)[0]
    v = area.subs(a, crit)
    numeric("mat1", "extrema-optimization", r"2a+2b=40,\ A=ab",
            ("Alanı en büyük yapan dikdörtgenin alanını bulunuz.",
             "أوجد أكبر مساحة ممكنة للمستطيل."),
            "optimize", r"b=20-a,\ A=a(20-a)", r"A'=20-2a=0", v,
            "(20-10)*10")

    # curve-sketching — vertical asymptote location
    v = sp.solve(sp.Eq(x - 4, 0), x)[0]
    numeric("mat1", "curve-sketching", r"f(x)=\frac{x+1}{x-4}",
            ("Düşey asimptotun x değerini bulunuz.",
             "أوجد قيمة x للخط المقارب الرأسي."),
            "asymptote", r"x-4=0", r"\lim_{x\to4}|f(x)|=\infty", v,
            "solve(Eq(x-4,0),x)[0]")

    # indefinite-integrals — integral of sec^2
    antiderivative("mat2", "indefinite-integrals",
                   r"\int \sec^2 x\,dx", "basic_int",
                   r"(\tan x)'=\sec^2x", r"\int\sec^2x\,dx=\tan x+C",
                   1 / sp.cos(x)**2, expected=sp.tan(x))

    # substitution-parts — x e^{x^2}
    antiderivative("mat2", "substitution-parts",
                   r"\int x e^{x^2}\,dx", "subst",
                   r"u=x^2,\ du=2x\,dx", r"\frac12\int e^u\,du",
                   x * sp.exp(x**2))

    # rational-integrals — 1/(x^2-1), abs-log
    antiderivative("mat2", "rational-integrals",
                   r"\int \frac{dx}{x^2-1}", "partial",
                   r"\frac{1}{x^2-1}=\frac12\left(\frac{1}{x-1}-\frac{1}{x+1}\right)",
                   r"\frac12\ln\left|\frac{x-1}{x+1}\right|",
                   1 / (x**2 - 1))

    # trig-integrals — sin^3
    antiderivative("mat2", "trig-integrals",
                   r"\int \sin^3 x\,dx", "trig_id",
                   r"\sin^3x=(1-\cos^2x)\sin x", r"u=\cos x",
                   sp.sin(x)**3)

    # irrational-integrals — 1/sqrt(1-x^2)
    antiderivative("mat2", "irrational-integrals",
                   r"\int \frac{dx}{\sqrt{1-x^2}}", "basic_int",
                   r"(\arcsin x)'=\frac{1}{\sqrt{1-x^2}}",
                   r"\int\frac{dx}{\sqrt{1-x^2}}=\arcsin x+C",
                   1 / sp.sqrt(1 - x**2), expected=sp.asin(x))

    # definite-integrals — sin over [0, pi]
    v = sp.integrate(sp.sin(x), (x, 0, pi))
    numeric("mat2", "definite-integrals", r"\int_0^{\pi}\sin x\,dx", "definite",
            "ftc", r"\int\sin x\,dx=-\cos x+C", r"[-\cos x]_0^{\pi}", v,
            "integrate(sin(x),(x,0,pi))")

    # integral-derivative-mvt — derivative of integral with x^2 upper limit
    e = 2 * x * sp.exp(x**2)
    expression("mat2", "integral-derivative-mvt",
               r"\frac{d}{dx}\int_0^{x^2} e^t\,dt", "deriv", "ftc",
               r"F(u)=\int_0^u e^t dt,\ u=x^2", r"F'(u)\cdot 2x=e^{x^2}\cdot 2x",
               e, "2*x*exp(x**2)", wrongs=[sp.exp(x**2), 2 * x * sp.exp(x)])

    # area — between y=x and y=x^2
    v = sp.integrate(x - x**2, (x, 0, 1))
    numeric("mat2", "area", r"y=x,\ y=x^2",
            ("İki eğri arasında kalan alanı bulunuz.",
             "أوجد المساحة المحصورة بين المنحنيين."),
            "geometry", r"x=x^2\Rightarrow x=0,1", r"\int_0^1(x-x^2)dx", v,
            "integrate(x-x**2,(x,0,1))")

    # volume — y=x^2 revolved about x-axis on [0,2]
    v = pi * sp.integrate(x**4, (x, 0, 2))
    numeric("mat2", "volume", r"y=x^2,\ 0\le x\le 2",
            ("x ekseni etrafında dönme hacmini bulunuz.",
             "أوجد حجم الدوران حول محور x."),
            "geometry", r"V=\pi\int_0^2 (x^2)^2dx", r"\pi\int_0^2x^4dx", v,
            "pi*integrate(x**4,(x,0,2))")

    # arc-length-surface — y=(2/3)x^{3/2} on [0,3], closed form 14/3
    v = sp.integrate(sp.sqrt(1 + x), (x, 0, 3))
    assert v == sp.Rational(14, 3)
    numeric("mat2", "arc-length-surface",
            r"y=\frac23 x^{3/2},\ 0\le x\le 3",
            ("Eğri yayının uzunluğunu bulunuz.", "أوجد طول قوس المنحنى."),
            "geometry", r"y'=\sqrt{x},\ L=\int_0^3\sqrt{1+x}\,dx",
            r"\left[\frac23(1+x)^{3/2}\right]_0^3", v,
            "integrate(sqrt(1+x),(x,0,3))")

    # improper-integrals — p-integral value 1/x^2 from 1
    v = sp.integrate(1 / x**2, (x, 1, oo))
    mcq("mat2", "improper-integrals", r"\int_1^{\infty}\frac{dx}{x^2}",
        "choose", "improper", r"\int_1^b\frac{dx}{x^2}=1-\frac1b",
        r"\lim_{b\to\infty}\left(1-\frac1b\right)", v,
        [sp.Integer(2), sp.Rational(1, 2), oo],
        "integrate(1/x**2,(x,1,oo))")
