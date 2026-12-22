#!/usr/bin/env python3
"""Layered enrichment for bank v2 (ideas re-implemented in our own code).

Adds pedagogy metadata to every problem without changing stable IDs:
method-recognition options, bilingual hint, rubric steps, trap category +
bilingual reason + paired valid lines, per-item Elo, mode tags and
sample components for abs-log domain checks. Deterministic per problem id.
"""
import hashlib
import random

# Method phrase pairs (Turkish, Arabic Fusha) keyed by method id.
METHODS = {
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

# Plausible competing methods per topic (distractors are real techniques).
TOPIC_METHOD_POOL = {
    "preliminaries": ["factor", "solve_eq", "sign", "direct"],
    "functions": ["direct", "sign", "solve_eq", "factor"],
    "limits": ["factor", "trig_id", "squeeze", "lhopital", "direct"],
    "continuity": ["continuity", "factor", "direct", "mvt"],
    "derivative-definition": ["definition", "direct", "power", "chain"],
    "derivative-rules": ["chain", "product", "quotient", "power"],
    "implicit-parametric": ["implicit", "parametric", "chain", "quotient"],
    "lhopital": ["lhopital", "factor", "trig_id", "squeeze"],
    "extrema-optimization": ["optimize", "sign", "direct", "definition"],
    "curve-sketching": ["asymptote", "sign", "optimize", "direct"],
    "indefinite-integrals": ["basic_int", "subst", "parts", "partial"],
    "substitution-parts": ["subst", "parts", "basic_int", "partial"],
    "rational-integrals": ["partial", "subst", "parts", "basic_int"],
    "trig-integrals": ["trig_id", "subst", "parts", "basic_int"],
    "irrational-integrals": ["trig_sub", "subst", "partial", "basic_int"],
    "definite-integrals": ["ftc", "subst", "parts", "basic_int"],
    "integral-derivative-mvt": ["ftc", "mvt", "chain", "direct"],
    "area": ["geometry", "ftc", "subst", "sign"],
    "volume": ["geometry", "ftc", "parts", "subst"],
    "arc-length-surface": ["geometry", "subst", "trig_id", "ftc"],
    "improper-integrals": ["improper", "ftc", "partial", "basic_int"],
}

TRAP_CATEGORIES = ["sign", "missing_chain_factor", "substitution_factor",
                   "extra_term", "domain", "constant"]

# Which misconception a wrong final line most plausibly represents, by method.
_METHOD_TRAP_CATEGORY = {
    "chain": "missing_chain_factor",
    "subst": "substitution_factor",
    "trig_sub": "substitution_factor",
    "basic_int": "constant",
    "partial": "extra_term",
    "parts": "sign",
    "sign": "domain",
    "continuity": "domain",
    "asymptote": "domain",
    "implicit": "sign",
    "quotient": "sign",
    "product": "extra_term",
    "parametric": "missing_chain_factor",
}

CATEGORY_REASON = {
    "sign": ("İşaret hatası: bir terimin işareti yanlış yazılmış.",
             "خطأ في الإشارة: كُتبت إشارة أحد الحدود خطأ."),
    "missing_chain_factor": ("Zincir kuralı çarpanı eksik: iç fonksiyonun türevi unutulmuş.",
                             "ينقص عامل قاعدة السلسلة: نُسيت مشتقة الدالة الداخلية."),
    "substitution_factor": ("Değişken değişimi çarpanı eksik veya yanlış.",
                            "عامل التعويض ناقص أو خاطئ."),
    "extra_term": ("Fazladan veya eksik terim var; açılım kontrol edilmeli.",
                   "يوجد حد زائد أو ناقص؛ يجب التحقق من النشر."),
    "domain": ("Tanım kümesi koşulu göz ardı edilmiş.",
               "أُهمل شرط مجال التعريف."),
    "constant": ("İntegral sabiti veya katsayı hatası yapılmış.",
                 "وقع خطأ في ثابت التكامل أو في المعامل."),
}

HINT_PREFIX = ("İpucu: önce şu adımı düşünün — ", "تلميح: فكّر أولا في هذه الخطوة — ")


def _rng_for(problem_id: str) -> random.Random:
    digest = hashlib.sha256(problem_id.encode()).hexdigest()
    return random.Random(int(digest[:12], 16))


def enrich(problem: dict, meth: str, given: str, inter: str,
           final_tex: str, trap_wrong_tex: str) -> dict:
    """Mutate and return problem with v2 pedagogy metadata."""
    pid = problem["id"]
    rng = _rng_for(pid)
    pool = [m for m in TOPIC_METHOD_POOL[problem["topic"]] if m != meth]
    rng.shuffle(pool)
    options = pool[:3] + [meth]
    rng.shuffle(options)
    problem["methodOptions"] = [
        {"id": m, "tr": METHODS[m][0], "ar": METHODS[m][1]} for m in options
    ]
    problem["correctMethod"] = meth
    m_tr, m_ar = METHODS[meth]
    problem["hintTr"] = HINT_PREFIX[0] + m_tr[0].lower() + m_tr[1:] + "."
    problem["hintAr"] = HINT_PREFIX[1] + m_ar + "."
    problem["rubricStepsTr"] = [
        f"Doğru yöntemi seçmek: {m_tr}.",
        f"Ara adımı doğru kurmak: ${inter}$.",
        f"Sonucu doğru yazmak: ${final_tex}$.",
    ]
    problem["rubricStepsAr"] = [
        f"اختيار الطريقة الصحيحة: {m_ar}.",
        f"بناء الخطوة الوسيطة بصورة صحيحة: ${inter}$.",
        f"كتابة النتيجة بصورة صحيحة: ${final_tex}$.",
    ]
    problem["elo"] = 700 + problem["difficulty"] * 200 + (int(pid[-2:]) % 5) * 20
    tags = ["storm", "boss", "nemesis", "ironman"]
    if "trap" in problem:
        tags.append("grader")
    if problem["type"] != "mcq":
        tags.append("finisher")
    problem["modeTags"] = sorted(tags)
    if problem.get("answer", {}).get("requiresAbsLog"):
        # Two domain components (negative / positive side of the pole at 0
        # after substitution); verifier samples each component.
        problem["sampleComponents"] = [
            {"points": [-2.3, -1.4, -0.6]},
            {"points": [0.3, 0.7, 1.3, 2.1]},
        ]
    if "trap" in problem:
        category = _METHOD_TRAP_CATEGORY.get(meth, "extra_term")
        if problem["type"] == "antiderivative" and meth == "basic_int":
            category = "constant"
        reason_tr, reason_ar = CATEGORY_REASON[category]
        problem["trap"].update({
            "category": category,
            "reasonTr": reason_tr,
            "reasonAr": reason_ar,
            "validLinesTex": [given, inter, rf"\Rightarrow {final_tex}"],
            "wrongTex": trap_wrong_tex,
            "correctTex": final_tex,
        })
    return problem
