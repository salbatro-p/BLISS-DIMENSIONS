#!/usr/bin/env python3
"""Generate src/data/why_v1.json (v2.6 why-layer, plan §3).

Authored content tables below; lesson formula cards are seeded from
src/lib/lessons.ts (existing correct teach content is not rewritten).
Deterministic output. Verify with tools/verify_why.py.
"""
import json, re, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

def L(tr, ar): return {"tr": tr, "ar": ar}
def step(tex, tr, ar): return {"tex": tex, "because": L(tr, ar)}

# id, visual, intuition(tr,ar), derivation[(tex,tr,ar)x3], geometry(tr,ar),
# condTex, condWhy(tr,ar), counterTex, breaks(tr,ar), category,
# wrongTex, tempting(tr,ar), repairTex, repair(tr,ar), rebuild(tr,ar),
# exam(tr,ar), verify[list], numeric(wrongExpr, repairExpr, x) or None
RULES = [
("power","area-rectangles",
 ("x^n büyürken göreli büyüme n katına çıkar; üs bu katı söyler.","حين يكبر x^n يتضاعف النمو النسبي n مرة، والأس يقول هذا العدد."),
 [(r"\frac{(x+h)^n-x^n}{h}","Fark bölümü tanımdır.","خارج الفرق هو التعريف."),
  (r"=nx^{n-1}+h(\cdots)","Binom açılımında h'li terimler kalır.","في مفكوك ذي الحدين تبقى حدود فيها h."),
  (r"\frac{d}{dx}x^n=nx^{n-1}","h sıfıra gidince yalnız ilk terim kalır.","حين يقترب h من الصفر يبقى الحد الأول فقط.")],
 ("Kare alanı: kenar %1 büyürse alan yaklaşık %2 büyür.","مساحة المربع: إن كبر الضلع ١٪ كبرت المساحة نحو ٢٪."),
 r"n\in\mathbb{R}\Rightarrow x>0\ \text{(kesirli üs)}",
 ("Kesirli üs negatif tabanda gerçek sayı vermez.","الأس الكسري لا يعطي عددا حقيقيا لقاعدة سالبة."),
 r"\sqrt{-4}\notin\mathbb{R}",
 ("x<0 iken karekök gerçek değildir; kural uygulanamaz.","عند x<0 الجذر غير حقيقي فلا تطبق القاعدة."),
 "extra_term",r"\frac{d}{dx}x^5=x^4",
 ("Üssü azaltmak yeterli sanılır.","يظن أن إنقاص الأس يكفي."),
 r"\frac{d}{dx}x^5=5x^4",
 ("Üs önce katsayı olur, sonra bir azalır.","الأس يصير معاملا أولا ثم ينقص واحدا."),
 ("üs öne → üs eksi bir","الأس إلى الأمام ثم الأس ناقص واحد"),
 ("Tek kuvvet görürsen üssü öne al.","إذا رأيت قوة وحدها قدم الأس."),
 [{"kind":"diff","lhs":"x**5","rhs":"5*x**4"}],("x**4","5*x**4",2)),
("sum-multiple","slope-field-strip",
 ("Bağımsız katkılar toplanır; sabit çarpan hızı aynı kat ölçekler.","المساهمات المستقلة تجمع، والثابت المضروب يقيس السرعة بنفس العدد."),
 [(r"\frac{d}{dx}(f+g)=f'+g'","Limit toplamı, toplamın limitidir.","نهاية المجموع هي مجموع النهايتين."),
  (r"\frac{d}{dx}(cf)=cf'","Sabit, fark bölümünden dışarı çıkar.","الثابت يخرج من خارج الفرق."),
  (r"\frac{d}{dx}(3x^2+2x)=6x+2","Her terim ayrı türevlenir.","يشتق كل حد وحده.")],
 ("İki eğimin toplamı, toplam grafiğin eğimidir.","مجموع الميلين هو ميل الرسم الكلي."),
 r"f,g\ \text{türevlenebilir}",
 ("Terimlerden biri türevlenemezse toplam da türevlenemez.","إن لم يشتق أحد الحدين لم يشتق المجموع."),
 r"\frac{d}{dx}(|x|+x)\ \text{yok}\ (x=0)",
 ("|x| köşesi toplamda da köşe bırakır.","زاوية |x| تبقى زاوية في المجموع."),
 "extra_term",r"\frac{d}{dx}3x^2=3x",
 ("Sabit çarpan unutulur ya da üs yanlış iner.","ينسى الثابت أو ينزل الأس خطأ."),
 r"\frac{d}{dx}3x^2=6x",
 ("3 dışarıda kalır, x^2 türevi 2x olur: 3·2x.","يبقى 3 خارجا ومشتقة x^2 هي 2x فيكون الناتج 6x."),
 ("terim terim → sabit dışarıda","حدا حدا والثابت خارجا"),
 ("Artı eksiyle ayrılmış terimleri ayrı gör.","انظر الحدود المفصولة بالجمع والطرح منفصلة."),
 [{"kind":"diff","lhs":"3*x**2+2*x","rhs":"6*x+2"}],("3*x","6*x",2)),
("sqrt","tangent-secant",
 ("Karekök, yarım kuvvettir; kuvvet kuralı aynen çalışır.","الجذر التربيعي قوة نصف، وقاعدة القوة تعمل كما هي."),
 [(r"\sqrt{x}=x^{1/2}","Kök üs diline çevrilir.","يترجم الجذر إلى لغة الأسس."),
  (r"\frac{d}{dx}x^{1/2}=\frac12x^{-1/2}","Kuvvet kuralı uygulanır.","تطبق قاعدة القوة."),
  (r"=\frac{1}{2\sqrt{x}}","Negatif üs paydaya iner.","الأس السالب ينزل إلى المقام.")],
 ("x=0'da teğet dikleşir; eğim sonsuza kaçar.","عند x=0 يصير المماس عموديا ويهرب الميل إلى اللانهاية."),
 r"x>0",
 ("Paydada kök var; sıfır ve negatifler dışarıda.","الجذر في المقام، فالصفر والسالب خارجان."),
 r"x=0:\ \frac{1}{2\sqrt{0}}\ \text{tanımsız}",
 ("Sıfırda dik teğet vardır, sonlu türev yoktur.","عند الصفر مماس عمودي ولا مشتقة منتهية."),
 "missing_chain_factor",r"\frac{d}{dx}\sqrt{x}=2\sqrt{x}",
 ("Ters çevrilmiş biçim akılda kalır.","الصورة المعكوسة تبقى في الذاكرة."),
 r"\frac{d}{dx}\sqrt{x}=\frac{1}{2\sqrt{x}}",
 ("Yarım üs, paydada 2 kök bırakır.","نصف الأس يترك 2 جذر في المقام."),
 ("kök = yarım üs → kuvvet kuralı","الجذر نصف أس ثم قاعدة القوة"),
 ("Kök görünce üs 1/2 yaz.","إذا رأيت جذرا اكتب الأس نصفا."),
 [{"kind":"diff","lhs":"sqrt(x)","rhs":"1/(2*sqrt(x))"}],("2*sqrt(x)","1/(2*sqrt(x))",4)),
("reciprocal","approach-arrows",
 ("1/x, x üzeri eksi birdir; eksi işaret üsten gelir.","واحد على x هو x أس سالب واحد، والسالب من الأس."),
 [(r"\frac1x=x^{-1}","Bölme üs diline çevrilir.","تترجم القسمة إلى لغة الأسس."),
  (r"\frac{d}{dx}x^{-1}=-x^{-2}","Üs öne eksi olarak iner.","ينزل الأس سالبا إلى الأمام."),
  (r"= -\frac{1}{x^2}","Negatif üs paydaya iner.","الأس السالب ينزل إلى المقام.")],
 ("Asimptotun iki yanında eğim hep negatiftir.","الميل سالب دائما على جانبي خط التقارب."),
 r"x\ne 0",
 ("Sıfırda fonksiyon tanımsızdır.","الدالة غير معرفة عند الصفر."),
 r"x=0:\ \frac10\ \text{tanımsız}",
 ("Dikey asimptotta türevden söz edilemez.","عند خط التقارب العمودي لا مشتقة."),
 "sign",r"\frac{d}{dx}\frac1x=\frac{1}{x^2}",
 ("Eksi işaret düşer.","تسقط الإشارة السالبة."),
 r"\frac{d}{dx}\frac1x=-\frac{1}{x^2}",
 ("Üs -1 öne iner; işaret zorunludur.","الأس سالب واحد ينزل إلى الأمام فالإشارة لازمة."),
 ("1/x = x^-1 → eksi işaret","واحد على x أس سالب واحد فإشارة سالبة"),
 ("Paydada x görünce üs -1 düşün.","إذا رأيت x في المقام فكر في الأس سالب واحد."),
 [{"kind":"diff","lhs":"1/x","rhs":"-1/x**2"}],("1/x**2","-1/x**2",2)),
("sin","unit-circle",
 ("Birim çemberde yükseklik sinüstür; yüksekliğin hızı yatay bileşendir.","في دائرة الوحدة الارتفاع هو الجيب، وسرعة الارتفاع هي المركبة الأفقية."),
 [(r"\frac{\sin(x+h)-\sin x}{h}","Tanım fark bölümüdür.","التعريف خارج الفرق."),
  (r"\frac{\sin h}{h}\to 1,\ \frac{\cos h-1}{h}\to 0","Özel limitler radyanla doğrudur.","النهايات الخاصة صحيحة بالراديان."),
  (r"\frac{d}{dx}\sin x=\cos x","Kalan terim cos x olur.","الحد الباقي هو جيب التمام.")],
 ("Sinüs tepesinde eğim sıfırdır; cos da sıfırdır.","عند قمة الجيب الميل صفر وجيب التمام صفر أيضا."),
 r"\text{açı radyan}",
 ("Derecede özel limit π/180 çarpanı getirir.","بالدرجات تأتي النهاية الخاصة بعامل π/180."),
 r"\lim_{h\to0}\frac{\sin h^\circ}{h}=\frac{\pi}{180}",
 ("Dereceyle türev cos değil, (π/180)cos olur.","بالدرجات المشتقة ليست جيب التمام بل مضروبة في π/180."),
 "sign",r"\frac{d}{dx}\sin x=-\cos x",
 ("Kosünüsün eksisi buraya da taşınır.","ينقل سالب جيب التمام إلى هنا أيضا."),
 r"\frac{d}{dx}\sin x=\cos x",
 ("Sinüs yükselirken eğim pozitiftir; işaret artı.","حين يرتفع الجيب الميل موجب فالإشارة موجبة."),
 ("yükseklik → yatay bileşen","الارتفاع ثم المركبة الأفقية"),
 ("Sinüs tek başına ise cos yaz, işaret artı.","الجيب وحده يكتب جيب تمام بإشارة موجبة."),
 [{"kind":"diff","lhs":"sin(x)","rhs":"cos(x)"}],("-cos(x)","cos(x)",0)),
("cos","unit-circle",
 ("Yatay bileşen açı büyürken önce azalır; eksi geometriktir.","المركبة الأفقية تنقص أولا حين تكبر الزاوية، فالسالب هندسي."),
 [(r"\frac{\cos(x+h)-\cos x}{h}","Tanım fark bölümüdür.","التعريف خارج الفرق."),
  (r"\frac{\sin h}{h}\to 1","Özel limit radyanda 1'dir.","النهاية الخاصة بالراديان واحد."),
  (r"\frac{d}{dx}\cos x=-\sin x","Kalan terim eksi sinüstür.","الحد الباقي سالب الجيب.")],
 ("x=0'dan sağa cos azalır; eğim negatiftir.","من الصفر إلى اليمين ينقص جيب التمام فالميل سالب."),
 r"\text{açı radyan}",
 ("Derecede π/180 çarpanı belirir.","بالدرجات يظهر عامل π/180."),
 r"\frac{d}{dx}\cos x^\circ=-\frac{\pi}{180}\sin x^\circ",
 ("Derece türevi aynı formül değildir.","مشتقة الدرجات ليست نفس الصيغة."),
 "sign",r"\frac{d}{dx}\cos x=\sin x",
 ("Eksi işaret unutulur.","تنسى الإشارة السالبة."),
 r"\frac{d}{dx}\cos x=-\sin x",
 ("Azalan fonksiyonun türevi negatif olmalıdır.","مشتقة الدالة الناقصة يجب أن تكون سالبة."),
 ("yatay bileşen azalır → eksi sinüs","المركبة الأفقية تنقص فسالب الجيب"),
 ("Kosünüs görünce eksi sinüs yaz.","إذا رأيت جيب التمام اكتب سالب الجيب."),
 [{"kind":"diff","lhs":"cos(x)","rhs":"-sin(x)"}],("sin(x)","-sin(x)",1)),
("tan","unit-circle",
 ("Tanjant eğim oranıdır: sin bölü cos.","الظل نسبة ميل: الجيب على جيب التمام."),
 [(r"\tan x=\frac{\sin x}{\cos x}","Tanım orandır.","التعريف نسبة."),
  (r"\frac{\cos^2x+\sin^2x}{\cos^2x}","Bölüm kuralı ve özdeşlik.","قاعدة القسمة والمتطابقة."),
  (r"\frac{d}{dx}\tan x=\sec^2x=1+\tan^2x","İki yazım da aynıdır.","الصورتان متساويتان.")],
 ("Asimptotlara yaklaştıkça eğim patlar.","كلما اقتربنا من خطوط التقارب انفجر الميل."),
 r"\cos x\ne 0",
 ("Payda sıfırsa tanjant tanımsızdır.","إن كان المقام صفرا فالظل غير معرف."),
 r"x=\frac{\pi}{2}:\ \tan x\ \text{tanımsız}",
 ("Dikey asimptotta türev yoktur.","عند خط التقارب العمودي لا مشتقة."),
 "sign",r"\frac{d}{dx}\tan x=-\sec^2x",
 ("Kotanjantın eksisi karıştırılır.","يخلط مع سالب ظل التمام."),
 r"\frac{d}{dx}\tan x=\sec^2x",
 ("Tanjant artandır; türev pozitif olmalıdır.","الظل متزايد فالمشتقة موجبة."),
 ("sin/cos → bölüm → sec kare","جيب على جيب تمام ثم قسمة ثم قاطع التمام مربعا"),
 ("Tanjant artandır; eksi görürsen dur.","الظل متزايد، إن رأيت سالبا توقف."),
 [{"kind":"diff","lhs":"tan(x)","rhs":"1/cos(x)**2"}],("-1/cos(x)**2","1/cos(x)**2",0)),
("arcsin","mirror-line",
 ("Ters fonksiyonun eğimi, asıl eğimin tersidir.","ميل الدالة العكسية مقلوب ميل الأصلية."),
 [(r"y=\arcsin x\iff x=\sin y","Ters tanımı yazılır.","يكتب تعريف العكسية."),
  (r"1=\cos y\cdot y'","İki yan türevlenir, zincir çarpanı gelir.","يشتق الطرفان ويأتي عامل السلسلة."),
  (r"y'=\frac{1}{\sqrt{1-x^2}}","cos y, özdeşlikten köke çevrilir.","يحول جيب التمام بالمتطابقة إلى جذر.")],
 ("Uçlarda teğet dikleşir; eğim sonsuza gider.","عند الطرفين يصير المماس عموديا ويذهب الميل إلى اللانهاية."),
 r"-1<x<1",
 ("Kök içi pozitif olmalıdır.","ما داخل الجذر يجب أن يكون موجبا."),
 r"x=1:\ \frac{1}{\sqrt{0}}\ \text{tanımsız}",
 ("Uç noktada sonlu türev yoktur.","عند نقطة الطرف لا مشتقة منتهية."),
 "domain",r"\frac{d}{dx}\arcsin x=\frac{1}{1+x^2}",
 ("Arktanjant biçimi buraya taşınır.","تنقل صورة قوس الظل إلى هنا."),
 r"\frac{d}{dx}\arcsin x=\frac{1}{\sqrt{1-x^2}}",
 ("Kök ve eksi işaret arcsin'in imzasıdır.","الجذر والسالب توقيع قوس الجيب."),
 ("ters eğim → köklü payda","ميل مقلوب ثم مقام جذري"),
 ("Arcsin'de kök, arctanda köksüz payda.","في قوس الجيب جذر، وفي قوس الظل مقام بلا جذر."),
 [{"kind":"diff","lhs":"asin(x)","rhs":"1/sqrt(1-x**2)"}],("1/(1+x**2)","1/sqrt(1-x**2)",0.5)),
("arctan","mirror-line",
 ("Tanjantın eğimi sec karedir; tersi köksüz payda verir.","ميل الظل قاطع التمام مربعا، ومقلوبه مقام بلا جذر."),
 [(r"y=\arctan x\iff x=\tan y","Ters tanımı yazılır.","يكتب تعريف العكسية."),
  (r"1=\sec^2y\cdot y'=(1+\tan^2y)y'","Özdeşlik sec kareyi çevirir.","المتطابقة تحول قاطع التمام مربعا."),
  (r"y'=\frac{1}{1+x^2}","tan y yerine x yazılır.","يكتب x مكان ظل y.")],
 ("Yatay asimptotlar değer kümesidir, tanım kümesi değil.","خطوط التقارب الأفقية للمدى لا للمجال."),
 r"x\in\mathbb{R}",
 ("Payda hiç sıfır olmaz.","المقام لا يصفر أبدا."),
 r"x\to\pm\infty:\ \arctan x\to\pm\frac{\pi}{2}",
 ("Sonsuzda değerler π/2'ye yaklaşır ama tanım her yerde.","عند اللانهاية تقترب القيم من π/2 والتعريف في كل مكان."),
 "domain",r"\frac{d}{dx}\arctan x=\frac{1}{\sqrt{1-x^2}}",
 ("Arcsin biçimi karıştırılır.","تخلط صورة قوس الجيب."),
 r"\frac{d}{dx}\arctan x=\frac{1}{1+x^2}",
 ("Artı işaret ve köksüzlük arctanın imzasıdır.","الموجب وغياب الجذر توقيع قوس الظل."),
 ("ters eğim → 1+x kare payda","ميل مقلوب ثم مقام واحد زائد x مربعا"),
 ("Arctan her gerçek sayıda tanımlıdır.","قوس الظل معرف عند كل عدد حقيقي."),
 [{"kind":"diff","lhs":"atan(x)","rhs":"1/(1+x**2)"}],("1/sqrt(1-x**2)","1/(1+x**2)",0.5)),
("trig-identity","unit-circle",
 ("Birim çemberdeki noktanın koordinat kareleri toplamı yarıçap karesidir.","مجموع مربعي إحداثيي نقطة على دائرة الوحدة هو مربع نصف القطر."),
 [(r"(\cos x)^2+(\sin x)^2=1^2","Pisagor çemberde uygulanır.","تطبق فيثاغورس على الدائرة."),
  (r"1+\tan^2x=\sec^2x","Cos kareye bölünür.","يقسم على مربع جيب التمام."),
  (r"\sin^2x+\cos^2x=1","Ana özdeşlik budur.","هذه المتطابقة الأساسية.")],
 ("Nokta çemberde döner; uzaklık hep 1 kalır.","النقطة تدور على الدائرة والبعد يبقى واحدا."),
 r"\cos x\ne 0\ \text{(ikinci biçim)}",
 ("Bölme cos sıfırken yapılamaz.","لا قسمة حين جيب التمام صفر."),
 r"x=\frac{\pi}{2}:\ \tan x,\sec x\ \text{tanımsız}",
 ("İkinci biçim asimptotta anlamsızdır.","الصورة الثانية بلا معنى عند خط التقارب."),
 "extra_term",r"\sin^2x+\cos^2x=\sin 2x",
 ("Kareler toplamı iki kat açıyla karıştırılır.","يخلط مجموع المربعين مع ضعف الزاوية."),
 r"\sin^2x+\cos^2x=1",
 ("Toplam hep 1'dir; x'e bağlı değildir.","المجموع واحد دائما ولا يعتمد على x."),
 ("çember → Pisagor → 1","الدائرة ثم فيثاغورس ثم واحد"),
 ("Kareler toplamı görürsen 1 yaz.","إذا رأيت مجموع المربعين اكتب واحدا."),
 [{"kind":"identity","lhs":"sin(x)**2+cos(x)**2","rhs":"1"}],("sin(2*x)","1",0)),
("exp","compound-steps",
 ("Büyüme hızı büyüklüğün kendisidir; e bu sabiti 1 yapan tabandır.","سرعة النمو هي الحجم نفسه، وe هو الأساس الذي يجعل الثابت واحدا."),
 [(r"\frac{e^{x+h}-e^x}{h}=e^x\frac{e^h-1}{h}","e^x çarpanı dışarı çıkar.","يخرج عامل e^x."),
  (r"\frac{e^h-1}{h}\to 1","e'nin tanımı bu limiti 1 yapar.","تعريف e يجعل هذه النهاية واحدا."),
  (r"\frac{d}{dx}e^x=e^x","Fonksiyon kendine döner.","الدالة تعود إلى نفسها.")],
 ("Her noktada eğim, yüksekliğe eşittir.","الميل عند كل نقطة يساوي الارتفاع."),
 r"x\in\mathbb{R},\ e^x>0",
 ("Üstel hep pozitiftir, ekseni kesmez.","الأسي موجب دائما ولا يقطع المحور."),
 r"e^x=0\ \text{çözümsüz}",
 ("Sıfıra yaklaşır ama hiç ulaşmaz.","يقترب من الصفر ولا يصله أبدا."),
 "extra_term",r"\frac{d}{dx}e^x=xe^{x-1}",
 ("Kuvvet kuralı kostümü giydirilir.","يلبس زي قاعدة القوة."),
 r"\frac{d}{dx}e^x=e^x",
 ("Değişken üsttedir; kuvvet kuralı işlemez.","المتغير في الأس فلا تعمل قاعدة القوة."),
 ("hız = büyüklük → kendisi","السرعة تساوي الحجم فهي نفسها"),
 ("Üste x, tabanda e ise aynen yaz.","إن كان x في الأس وe في الأساس اكتبها كما هي."),
 [{"kind":"diff","lhs":"exp(x)","rhs":"exp(x)"}],("x*exp(x-1)","exp(x)",2)),
("a-to-x","mirror-line",
 ("Her taban e diline çevrilir; ln a çarpanı oradan kalır.","كل أساس يترجم إلى لغة e، وعامل ln a يبقى من هناك."),
 [(r"a^x=e^{x\ln a}","Taban değişimi yazılır.","يكتب تغيير الأساس."),
  (r"\frac{d}{dx}e^{x\ln a}=e^{x\ln a}\cdot\ln a","Zincir çarpanı ln a'dır.","عامل السلسلة هو ln a."),
  (r"\frac{d}{dx}a^x=a^x\ln a","Geri çevrilir.","يترجم عائدا.")],
 ("Yalnız e tabanında çarpan 1 olur.","عند أساس e وحده العامل واحد."),
 r"a>0",
 ("Negatif taban gerçek üstel vermez.","الأساس السالب لا يعطي أسيا حقيقيا."),
 r"(-2)^{1/2}\notin\mathbb{R}",
 ("Karekök örneği gerçek değildir.","مثال الجذر غير حقيقي."),
 "extra_term",r"\frac{d}{dx}2^x=2^x",
 ("e sanılıp ln çarpanı atılır.","يظن e فيسقط عامل اللوغاريتم."),
 r"\frac{d}{dx}2^x=2^x\ln 2",
 ("Taban e değilse ln taban çarpanı zorunludur.","إن لم يكن الأساس e فعامل لوغاريتم الأساس لازم."),
 ("e diline çevir → ln a çarpanı","ترجم إلى لغة e ثم عامل ln a"),
 ("Taban e değilse ln taban yaz.","إن لم يكن الأساس e اكتب لوغاريتم الأساس."),
 [{"kind":"diff","lhs":"2**x","rhs":"2**x*log(2)"}],("2**x","2**x*log(2)",1)),
("ln","mirror-line",
 ("ln, e üstelin tersidir; eğim ters çevrilir.","اللوغاريتم الطبيعي عكس الأسي، والميل يقلب."),
 [(r"y=\ln x\iff x=e^y","Ters tanımı yazılır.","يكتب تعريف العكسية."),
  (r"1=e^y y'=x y'","İki yan türevlenir.","يشتق الطرفان."),
  (r"\frac{d}{dx}\ln x=\frac1x","y' yalnız bırakılır.","يعزل y'.")],
 ("y=x doğrusuna göre yansıma eğimi ters çevirir.","الانعكاس حول y=x يقلب الميل."),
 r"\ln x:\ x>0;\quad \ln|x|:\ x\ne 0",
 ("Mutlak değer negatif yanı da kapsar.","القيمة المطلقة تشمل الجانب السالب أيضا."),
 r"\ln(-2)\ \text{tanımsız},\ \ln|-2|=\ln 2",
 ("Bare ln negatifte yoktur, ln|x| vardır.","اللوغاريتم وحده غير موجود عند السالب ولوغاريتم القيمة المطلقة موجود."),
 "domain",r"\frac{d}{dx}\ln|x|=\frac{1}{|x|}",
 ("Mutlak değer paydaya da taşınır.","تنقل القيمة المطلقة إلى المقام أيضا."),
 r"\frac{d}{dx}\ln|x|=\frac1x",
 ("Negatif yanda da türev 1/x'tir, işaretiyle.","في الجانب السالب أيضا المشتقة واحد على x بإشارتها."),
 ("ters fonksiyon → 1/x","الدالة العكسية ثم واحد على x"),
 ("ln görünce 1/x ve tanım koşulu.","إذا رأيت اللوغاريتم فاكتب واحدا على x وشرط المجال."),
 [{"kind":"diff","lhs":"log(x)","rhs":"1/x"}],("1/abs(x)","1/x",-2)),
("log-a","mirror-line",
 ("Taban değişimi paydaya sabit ln a bırakır.","تغيير الأساس يترك ln a ثابتا في المقام."),
 [(r"\log_a x=\frac{\ln x}{\ln a}","Taban değişimi yazılır.","يكتب تغيير الأساس."),
  (r"\frac{d}{dx}\frac{\ln x}{\ln a}=\frac{1}{\ln a}\cdot\frac1x","Sabit payda dışarıda kalır.","المقام الثابت يبقى خارجا."),
  (r"=\frac{1}{x\ln a}","Çarpım paydaya yazılır.","يكتب الجداء في المقام.")],
 ("Taban büyüdükçe grafik yataylaşır; çarpan küçülür.","كلما كبر الأساس تسطح الرسم وصغر العامل."),
 r"x>0,\ a>0,\ a\ne 1",
 ("Taban 1 olamaz; argüman pozitif olmalıdır.","لا يجوز أن يكون الأساس واحدا والمدخل موجب."),
 r"\log_1 x\ \text{tanımsız}",
 ("1'in kuvveti hep 1'dir; tersi yoktur.","قوة الواحد واحد دائما فلا عكسية."),
 "domain",r"\frac{d}{dx}\log_2x=\frac{\ln 2}{x}",
 ("ln çarpanı ters çevrilir.","يقلب عامل اللوغاريتم."),
 r"\frac{d}{dx}\log_2x=\frac{1}{x\ln 2}",
 ("ln a paydada durur, payda değil.","ln a في المقام لا في البسط."),
 ("taban değişimi → ln a paydada","تغيير الأساس ثم ln a في المقام"),
 ("log_a görünce paydada x ln a ara.","إذا رأيت log_a ابحث عن x ln a في المقام."),
 [{"kind":"diff","lhs":"log(x)/log(2)","rhs":"1/(x*log(2))"}],("log(2)/x","1/(x*log(2))",2)),
("product","area-product",
 ("Dikdörtgenin iki kenarı da büyür; alan iki şeritten artar.","ضلعا المستطيل يكبران معا، والمساحة تزيد من شريطين."),
 [(r"\Delta(uv)=u\Delta v+v\Delta u+\Delta u\Delta v","Alan değişimi üç parçadır.","تغير المساحة ثلاث قطع."),
  (r"\frac{\Delta(uv)}{\Delta x}\to uv'+vu'","Küçük kare terimi limitte kaybolur.","حد المربع الصغير يختفي في النهاية."),
  (r"(uv)'=u'v+uv'","Her çarpan bir kez türevlenir.","يشتق كل عامل مرة واحدة.")],
 ("İki şerit: u dv ve v du.","شريطان: u dv و v du."),
 r"u,v\ \text{türevlenebilir}",
 ("Çarpanlardan biri köşeliyse çarpım da sorunludur.","إن كان أحد العاملين ذا زاوية فالجداء مشكل أيضا."),
 r"\frac{d}{dx}(|x|\cdot x)\ \text{yok}\ (x=0)",
 ("Köşe çarpımda da kalır.","الزاوية تبقى في الجداء أيضا."),
 "extra_term",r"(uv)'=u'v'",
 ("Türevlerin çarpımı sanılır.","يظن جداء المشتقتين."),
 r"(uv)'=u'v+uv'",
 ("İki şerit de yazılır; biri eksik olamaz.","يكتب الشريطان معا ولا ينقص أحدهما."),
 ("iki şerit → u'v + uv'","شريطان ثم u'v زائد uv'"),
 ("İki fonksiyon çarpımı görünce iki terim bekle.","جداء دالتين يعني حدين."),
 [{"kind":"diff","lhs":"x*sin(x)","rhs":"sin(x)+x*cos(x)"}],("1*cos(x)","sin(x)+x*cos(x)",1)),
("quotient","area-product",
 ("Pay yardım eder, payda engeller; eksi ve kare buradan gelir.","البسط يساعد والمقام يعيق، ومن هنا السالب والمربع."),
 [(r"\frac{u}{v}=u\cdot v^{-1}","Bölüm çarpıma çevrilir.","تحول القسمة إلى جداء."),
  (r"u'v^{-1}+u(-v^{-2}v')","Çarpım ve zincir uygulanır.","يطبق الجداء والسلسلة."),
  (r"\left(\frac{u}{v}\right)'=\frac{u'v-uv'}{v^2}","Ortak payda v karedir.","المقام المشترك مربع v.")],
 ("Payda büyürse oran küçülür; terim eksilidir.","إن كبر المقام صغرت النسبة فالحد سالب."),
 r"v\ne 0",
 ("Payda sıfırsa oran tanımsızdır.","إن صفر المقام فالنسبة غير معرفة."),
 r"\frac{x}{x-1}\ \text{tanımsız}\ (x=1)",
 ("Asimptotta türev yoktur.","عند خط التقارب لا مشتقة."),
 "sign",r"\left(\frac{u}{v}\right)'=\frac{uv'-u'v}{v^2}",
 ("Paydaki sıra ters yazılır.","يكتب ترتيب البسط معكوسا."),
 r"\left(\frac{u}{v}\right)'=\frac{u'v-uv'}{v^2}",
 ("Önce payın türevi çarpı payda, eksi pay çarpı paydanın türevi.","أولا مشتقة البسط في المقام ناقص البسط في مشتقة المقام."),
 ("pay yardım → payda engel → eksi","البسط يساعد والمقام يعيق فسالب"),
 ("Bölümde pay sırasını ezberle: üst önce.","في القسمة احفظ ترتيب البسط: الأعلى أولا."),
 [{"kind":"diff","lhs":"x/(x+1)","rhs":"1/(x+1)**2"}],("-1/(x+1)**2","1/(x+1)**2",1)),
("chain","gear-ratio",
 ("İç fonksiyon hızı değiştirir; toplam hız iki hızın çarpımıdır.","الدالة الداخلية تغير السرعة، والسرعة الكلية جداء السرعتين."),
 [(r"y=f(g(x)),\ u=g(x)","Ara değişken adlandırılır.","يسمى المتغير الوسيط."),
  (r"\frac{dy}{dx}=\frac{dy}{du}\cdot\frac{du}{dx}","Değişim oranları çarpılır.","معدلات التغير تتضاعف."),
  (r"=f'(g(x))\cdot g'(x)","İç çarpan zorunludur.","عامل الداخل لازم.")],
 ("İki dişli: iç çark 3 kat hızlıysa dış da 3 kat hızlıdır.","ترسان: إن دار الداخلي أسرع ثلاث مرات دار الخارجي أسرع ثلاث مرات."),
 r"g\ x\text{'te},\ f\ g(x)\text{'te türevlenebilir}",
 ("İç köşe varsa çarpılacak hız yoktur.","إن كانت في الداخل زاوية فلا سرعة تضرب."),
 r"\frac{d}{dx}|x|\ \text{yok}\ (x=0)",
 ("Köşede sol ve sağ hızlar anlaşamaz.","عند الزاوية لا تتفق سرعتا اليسار واليمين."),
 "missing_chain_factor",r"\frac{d}{dx}\sin(3x)=\cos(3x)",
 ("Dış türev tam sanılır.","تظن مشتقة الخارج كاملة."),
 r"\frac{d}{dx}\sin(3x)=3\cos(3x)",
 ("İçeride 3x var; hız 3 kat, çarpan 3 yazılır.","في الداخل 3x فالسرعة ثلاث مرات ويكتب العامل 3."),
 ("dış → iç → çarp","الخارج ثم الداخل ثم الجداء"),
 ("Fonksiyon içinde fonksiyon görürsen iç çarpanı ara.","دالة داخل دالة تعني ابحث عن عامل الداخل."),
 [{"kind":"diff","lhs":"sin(3*x)","rhs":"3*cos(3*x)"}],("cos(3*x)","3*cos(3*x)",0)),
("implicit","tangent-secant",
 ("y gizlice x'in fonksiyonudur; her y terimi y' çarpanı alır.","y دالة خفية في x، وكل حد فيه y يأخذ عامل y'."),
 [(r"F(x,y)=0","Bağıntı iki yanıyla yazılır.","تكتب العلاقة بطرفيها."),
  (r"\frac{d}{dx}y^2=2yy'","y terimlerinde zincir çarpanı belirir.","في حدود y يظهر عامل السلسلة."),
  (r"y'\ \text{yalnız bırakılır}","y'li terimler toplanıp çözülür.","تجمع حدود y' وتحل.")],
 ("Eğri üzerindeki teğet eğimi böyle bulunur.","هكذا يوجد ميل المماس على المنحنى."),
 r"\frac{\partial F}{\partial y}\ne 0",
 ("y' katsayısı sıfırsa y' çözülemez; dik teğet olabilir.","إن صفر معامل y' لم يحل y' وقد يكون المماس عموديا."),
 r"x^2+y^2=1,\ (1,0):\ \text{dik teğet}",
 ("Çemberin en sağında eğim sonsuzdur.","عند أقصى يمين الدائرة الميل لا نهائي."),
 "missing_chain_factor",r"\frac{d}{dx}y^2=2y",
 ("y sabit sanılır.","يظن y ثابتا."),
 r"\frac{d}{dx}y^2=2yy'",
 ("y, x'e bağlıdır; y' çarpanı zorunludur.","y يعتمد على x فعامل y' لازم."),
 ("her y terimine y' çarpanı","لكل حد y عامل y'"),
 ("Denklemde y görünce y' çarpanını unutma.","إذا رأيت y في المعادلة لا تنس عامل y'."),
 [{"kind":"identity","lhs":"2*x","rhs":"2*x"}],("2*2","2*2*3",0)),
("limit-sinx","unit-circle",
 ("Kiriş, yay ve teğet sıkıştırılır; oran 1'e kapanır.","الوتر والقوس والمماس تحصر، والنسبة تنغلق إلى واحد."),
 [(r"\cos x<\frac{\sin x}{x}<1","Alan karşılaştırması sıkıştırır.","مقارنة المساحات تحصر."),
  (r"\cos x\to 1","İki yan da 1'e gider.","الطرفان يذهبان إلى واحد."),
  (r"\lim_{x\to0}\frac{\sin x}{x}=1","Sıkıştırma teoremi sonucu verir.","نظرية الحصر تعطي النتيجة.")],
 ("Küçük açıda sinüs ile yay neredeyse aynıdır.","عند الزاوية الصغيرة الجيب والقوس متماثلان تقريبا."),
 r"x\ \text{radyan},\ x\ne 0",
 ("Radyan yoksa yay uzunluğu formülü değişir.","بلا راديان تتغير صيغة طول القوس."),
 r"\lim_{x\to0}\frac{\sin x^\circ}{x}=\frac{\pi}{180}",
 ("Derecede limit 1 değil π/180'dir.","بالدرجات النهاية π/180 لا واحد."),
 "domain",r"\lim_{x\to0}\frac{\sin x}{x}=0",
 ("Yerine koyma 0/0 yerine 0 sanılır.","يظن التعويض صفرا بدل صفر على صفر."),
 r"\lim_{x\to0}\frac{\sin x}{x}=1",
 ("0/0 belirsizdir; oran 1'e yaklaşır.","صفر على صفر غير محدد والنسبة تقترب من واحد."),
 ("sıkıştır → 1","احصر ثم واحد"),
 ("sin x bölü x ve x sıfıra ise 1.","الجيب على x وx إلى الصفر يعني واحدا."),
 [{"kind":"limit","lhs":"sin(x)/x","rhs":"1","at":"0"}],("0","1",0)),
("limit-e","compound-steps",
 ("Faiz dönemleri inceldikçe büyüme e'ye kapanır.","كلما دقت فترات الفائدة انغلق النمو إلى e."),
 [(r"\left(1+\frac1x\right)^x","Bileşik büyüme yazılır.","يكتب النمو المركب."),
  (r"\left(1+\frac{k}{x}\right)^x\to e^k","k çarpanı üsse taşınır.","عامل k ينتقل إلى الأس."),
  (r"\lim_{x\to\infty}\left(1+\frac1x\right)^x=e","Tanım limiti e'dir.","نهاية التعريف e.")],
 ("Kesikli adımlar sürekli büyümeye dönüşür.","الخطوات المنفصلة تصير نموا متصلا."),
 r"\text{üs ile ters orantılı terim eşleşmeli}",
 ("Biçim bozulursa limit değişir.","إن اختلت الصورة تغيرت النهاية."),
 r"\left(1+\frac1x\right)^{x^2}\to\infty",
 ("Üs fazla büyürse sonuç patlar.","إن كبر الأس زيادة انفجرت النتيجة."),
 "extra_term",r"\lim_{x\to\infty}\left(1+\frac1x\right)^x=1",
 ("1 üzeri sonsuz 1 sanılır.","يظن واحد أس اللانهاية واحدا."),
 r"\lim_{x\to\infty}\left(1+\frac1x\right)^x=e",
 ("Taban 1'den büyük, üs sonsuz; yarış e verir.","الأساس أكبر من واحد والأس لا نهائي والسباق يعطي e."),
 ("bileşik → e","المركب ثم e"),
 ("1+1/x üzeri x görürsen e yaz.","إذا رأيت واحدا زائد واحد على x أس x اكتب e."),
 [{"kind":"limit","lhs":"(1+1/x)**x","rhs":"E","at":"oo"}],("1","E",0)),
("limit-exp","tangent-secant",
 ("Bu limit, e^x'in sıfırdaki türevinin ta kendisidir.","هذه النهاية هي مشتقة e^x عند الصفر نفسها."),
 [(r"\frac{e^x-1}{x}=\frac{e^x-e^0}{x-0}","Fark bölümü tanınır.","يعرف خارج الفرق."),
  (r"\to \left.\frac{d}{dx}e^x\right|_{0}=e^0","Türev tanımı uygulanır.","يطبق تعريف المشتقة."),
  (r"\lim_{x\to0}\frac{e^x-1}{x}=1","Sonuç 1'dir.","النتيجة واحد.")],
 ("e^x grafiği sıfırda eğimi 1 olan teğete sahiptir.","رسم e^x عند الصفر مماسه ميله واحد."),
 r"x\to 0,\ x\ne 0",
 ("İfadede payda sıfır olamaz; limit yaklaşmadır.","المقام لا يصفر في العبارة والنهاية اقتراب."),
 r"x=0:\ \frac{e^0-1}{0}\ \text{tanımsız}",
 ("Değer yok ama limit vardır.","لا قيمة لكن النهاية موجودة."),
 "extra_term",r"\lim_{x\to0}\frac{e^x-1}{x}=e",
 ("e görünce cevap e sanılır.","رؤية e تجعل الجواب e في الظن."),
 r"\lim_{x\to0}\frac{e^x-1}{x}=1",
 ("Türev e^0=1'dir.","المشتقة e^0 تساوي واحدا."),
 ("türev tanımı → 1","تعريف المشتقة ثم واحد"),
 ("e^x-1 bölü x görürsen 1 yaz.","إذا رأيت e^x ناقص واحد على x اكتب واحدا."),
 [{"kind":"limit","lhs":"(exp(x)-1)/x","rhs":"1","at":"0"}],("E","1",0)),
("lhopital","tangent-secant",
 ("İki büyüklük de sıfıra gidiyorsa yarışı hızları belirler.","إن ذهب المقداران إلى الصفر حددت السرعتان السباق."),
 [(r"f(x)\approx f'(a)(x-a)","Doğrusal yaklaşım yazılır (taslak).","يكتب التقريب الخطي مسودة."),
  (r"\frac{f(x)}{g(x)}\approx\frac{f'(a)}{g'(a)}","Ortak çarpan sadeleşir.","يختصر العامل المشترك."),
  (r"\lim\frac{f}{g}=\lim\frac{f'}{g'}","Kesin kanıt Cauchy ortalama değer teoremidir.","البرهان الدقيق نظرية كوشي للقيمة المتوسطة.")],
 ("Aynı noktadan çıkan iki eğrinin yükseklik oranı eğim oranıdır.","نسبة ارتفاعي منحنيين من نقطة واحدة هي نسبة الميلين."),
 r"0/0\ \text{veya}\ \infty/\infty,\ g'\ne 0",
 ("Belirsizlik yoksa kural yoktur.","بلا عدم تحديد لا قاعدة."),
 r"\lim_{x\to0}\frac{x+1}{x+2}=\frac12\ne 1",
 ("Körü körüne türev 1 verir; doğru 1/2'dir.","الاشتقاق الأعمى يعطي واحدا والصحيح نصف."),
 "domain",r"\lim_{x\to0}\frac{x+1}{x+2}=1",
 ("Her kesre uygulanır sanılır.","يظن أنها تطبق على كل كسر."),
 r"\lim_{x\to0}\frac{x+1}{x+2}=\frac12",
 ("Önce belirsizliği kontrol et; yoksa yerine koy.","تحقق من عدم التحديد أولا، وإن غاب عوض."),
 ("belirsizlik kontrol → türev oranı","تحقق من عدم التحديد ثم نسبة المشتقتين"),
 ("Kesir limitinde önce 0/0 mı diye bak.","في نهاية كسر انظر أولا هل هي صفر على صفر."),
 [{"kind":"limit","lhs":"(x+1)/(x+2)","rhs":"1/2","at":"0"}],("1","1/2",0)),
("int-power","area-rectangles",
 ("Ters kuvvet kuralı: üs bir artar, yeni üsse bölünür.","قاعدة القوة العكسية: الأس يزيد واحدا ويقسم على الأس الجديد."),
 [(r"\int x^n\,dx=\frac{x^{n+1}}{n+1}+C","Kural yazılır.","تكتب القاعدة."),
  (r"\frac{d}{dx}\frac{x^{n+1}}{n+1}=x^n","Türev kontrolü kanıtlar.","فحص المشتقة يبرهن."),
  (r"n\ne -1","n=-1 boşluğu ln doldurur.","فراغ n=-1 يملؤه اللوغاريتم.")],
 ("Alan birikimi ters türevdir.","تراكم المساحة مشتقة عكسية."),
 r"n\ne -1,\ +C\ \text{zorunlu}",
 ("Sabit aileyi temsil eder; n=-1'de bölme sıfır olur.","الثابت يمثل العائلة وعند n=-1 القسمة على صفر."),
 r"\int x^{-1}dx\ne\frac{x^0}{0}",
 ("Sıfıra bölme tanımsızdır; cevap ln|x|+C'dir.","القسمة على صفر غير معرفة والجواب لوغاريتم القيمة المطلقة زائد ثابت."),
 "constant",r"\int x^2dx=\frac{x^3}{3}",
 ("+C unutulur.","ينسى الثابت."),
 r"\int x^2dx=\frac{x^3}{3}+C",
 ("Belirsiz integralde +C her zaman yazılır.","في التكامل غير المحدد يكتب الثابت دائما."),
 ("üs artır → böl → +C","زد الأس ثم اقسم ثم الثابت"),
 ("İntegral görünce +C'yi en sona ekle.","إذا رأيت تكاملا أضف الثابت في النهاية."),
 [{"kind":"int","lhs":"x**3/3","rhs":"x**2"}],("x**3/3","x**3/3+5",1)),
("int-reciprocal","area-rectangles",
 ("Kuvvet ailesinin -1 boşluğunu logaritma doldurur.","فراغ سالب واحد في عائلة القوة يملؤه اللوغاريتم."),
 [(r"\frac{d}{dx}\ln|x|=\frac1x","Türev kontrolü iki yanda da çalışır.","فحص المشتقة يعمل في الجانبين."),
  (r"\int\frac1x dx=\ln|x|+C","Ters okunur.","يقرأ عكسيا."),
  (r"x\ne 0","Sıfır dışarıda kalır.","الصفر يبقى خارجا.")],
 ("x eşit katlarla büyüdükçe alan eşit artar; bu logaritmadır.","حين يكبر x بأضعاف متساوية تزيد المساحة بمقادير متساوية، وهذا اللوغاريتم."),
 r"\ln|x|+C,\ x\ne 0",
 ("Mutlak değer negatif yanı kapsar.","القيمة المطلقة تشمل الجانب السالب."),
 r"x=-2:\ \ln(-2)\ \text{tanımsız},\ \ln|-2|=\ln2",
 ("Bare ln negatifte yoktur.","اللوغاريتم وحده غير موجود عند السالب."),
 "domain",r"\int\frac1xdx=\ln x+C",
 ("Mutlak değer atılır.","تسقط القيمة المطلقة."),
 r"\int\frac1xdx=\ln|x|+C",
 ("Mutlak değer ve +C birlikte yazılır.","تكتب القيمة المطلقة والثابت معا."),
 ("boşluk → ln|x| + C","الفراغ ثم لوغاريتم القيمة المطلقة زائد ثابت"),
 ("1/x integrali görünce ln|x|+C yaz.","تكامل واحد على x يعني لوغاريتم القيمة المطلقة زائد ثابت."),
 [{"kind":"int","lhs":"log(x)","rhs":"1/x"}],("log(-2)","log(2)",0)),
("int-exp","compound-steps",
 ("e^x kendi ters türevidir; sabit çarpan ölçekler.","e^x مشتقتها العكسية نفسها، والثابت المضروب يقيس."),
 [(r"\frac{d}{dx}e^x=e^x","Türev kendisidir.","المشتقة هي نفسها."),
  (r"\int e^xdx=e^x+C","Ters okunur.","يقرأ عكسيا."),
  (r"\int e^{kx}dx=\frac1k e^{kx}+C","İç çarpan tersiyle dengelenir.","عامل الداخل يوازن بمقلوبه.")],
 ("Alan, yükseklikle aynı hızla birikir.","المساحة تتراكم بنفس سرعة الارتفاع."),
 r"+C\ \text{zorunlu}",
 ("Sabit aileyi temsil eder.","الثابت يمثل العائلة."),
 r"\int e^{3x}dx\ne e^{3x}+C",
 ("Türevi 3e^{3x} olur; 1/3 gerekir.","مشتقتها 3e^{3x} فيلزم الثلث."),
 "constant",r"\int e^xdx=xe^x+C",
 ("Kuvvet kostümü giydirilir.","يلبس زي القوة."),
 r"\int e^xdx=e^x+C",
 ("e^x aynen kalır, +C eklenir.","تبقى e^x كما هي ويضاف الثابت."),
 ("kendisi → +C","نفسها ثم الثابت"),
 ("e^x integrali kendisidir; iç çarpanı kontrol et.","تكامل e^x هو نفسه، تحقق من عامل الداخل."),
 [{"kind":"int","lhs":"exp(x)","rhs":"exp(x)"}],("x*exp(x)","exp(x)",2)),
("int-sin","unit-circle",
 ("Cos türevinin tersi; eksi işaret oradan gelir.","عكس مشتقة جيب التمام، ومن هناك السالب."),
 [(r"\frac{d}{dx}\cos x=-\sin x","Türev eksi sinüstür.","المشتقة سالب الجيب."),
  (r"\int\sin xdx=-\cos x+C","Ters okunur.","يقرأ عكسيا."),
  (r"\frac{d}{dx}(-\cos x)=\sin x","Kontrol tutar.","الفحص يصح.")],
 ("Alan birikimi cos grafiğinin ters işaretlisidir.","تراكم المساحة سالب رسم جيب التمام."),
 r"+C\ \text{zorunlu}",
 ("Sabit aileyi temsil eder.","الثابت يمثل العائلة."),
 r"\frac{d}{dx}\cos x=-\sin x\ne\sin x",
 ("Artı cos kontrolde tutmaz.","جيب التمام الموجب لا يصح في الفحص."),
 "sign",r"\int\sin xdx=\cos x+C",
 ("Eksi işaret düşer.","تسقط الإشارة السالبة."),
 r"\int\sin xdx=-\cos x+C",
 ("Türevle kontrol et: -cos türevi sinüstür.","افحص بالمشتقة: مشتقة سالب جيب التمام هي الجيب."),
 ("cos türevi eksi → eksi cos","مشتقة جيب التمام سالبة فسالب جيب التمام"),
 ("Sinüs integralinde eksi cos yaz.","في تكامل الجيب اكتب سالب جيب التمام."),
 [{"kind":"int","lhs":"-cos(x)","rhs":"sin(x)"}],("cos(x)","-cos(x)",0)),
("int-cos","unit-circle",
 ("Sinüs türevinin tersi; işaret değişmez.","عكس مشتقة الجيب، والإشارة لا تتغير."),
 [(r"\frac{d}{dx}\sin x=\cos x","Türev kosünüstür.","المشتقة جيب التمام."),
  (r"\int\cos xdx=\sin x+C","Ters okunur.","يقرأ عكسيا."),
  (r"\frac{d}{dx}\sin x=\cos x","Kontrol tutar.","الفحص يصح.")],
 ("Sinüs integralindeki asimetri dersin kendisidir.","عدم التماثل مع تكامل الجيب هو الدرس نفسه."),
 r"+C\ \text{zorunlu}",
 ("Sabit aileyi temsil eder.","الثابت يمثل العائلة."),
 r"\frac{d}{dx}(-\sin x)=-\cos x\ne\cos x",
 ("Eksi sinüs kontrolde tutmaz.","سالب الجيب لا يصح في الفحص."),
 "sign",r"\int\cos xdx=-\sin x+C",
 ("Yanlış simetriyle eksi konur.","يوضع السالب بتماثل خاطئ."),
 r"\int\cos xdx=\sin x+C",
 ("Cos integralinde işaret artıdır.","في تكامل جيب التمام الإشارة موجبة."),
 ("sinüs türevi cos → sinüs","مشتقة الجيب جيب تمام فالجيب"),
 ("Cos integralinde artı sinüs yaz.","في تكامل جيب التمام اكتب الجيب موجبا."),
 [{"kind":"int","lhs":"sin(x)","rhs":"cos(x)"}],("-sin(x)","sin(x)",1)),
("int-substitution","gear-ratio",
 ("Zincir kuralı ters okunur: iç türev içeride hazırsa u içtir.","تقرأ قاعدة السلسلة عكسيا: إن كانت مشتقة الداخل حاضرة فالداخل هو u."),
 [(r"u=g(x),\ du=g'(x)dx","İç ve türevi adlandırılır.","يسمى الداخل ومشتقته."),
  (r"\int f(g(x))g'(x)dx=\int f(u)du","İntegral sadeleşir.","يبسط التكامل."),
  (r"\int e^{3x}dx=\frac13e^{3x}+C","Sabit çarpan tersiyle dengelenir.","الثابت المضروب يوازن بمقلوبه.")],
 ("Dişliler ters yönde de aynı oranı korur.","الترسان يحفظان النسبة نفسها في الاتجاه العكسي."),
 r"\text{iç türev çarpanı hazır olmalı}",
 ("Eksik çarpan uydurulamaz; yalnız sabit düzeltilebilir.","العامل الناقص لا يخترع، ويصحح الثابت فقط."),
 r"\int e^{x^2}dx\ \text{bu yolla olmaz}",
 ("2x çarpanı yoksa yerine koyma kapanmaz.","بلا عامل 2x لا ينغلق التعويض."),
 "substitution_factor",r"\int e^{3x}dx=e^{3x}+C",
 ("1/3 çarpanı unutulur.","ينسى عامل الثلث."),
 r"\int e^{3x}dx=\frac13e^{3x}+C",
 ("İç türev 3, dışarı 1/3 olarak dengelenir.","مشتقة الداخل 3 توازن بالثلث خارجا."),
 ("iç türev hazır → u = iç","مشتقة الداخل حاضرة فالداخل هو u"),
 ("İç fonksiyon ve türevini birlikte ara.","ابحث عن الدالة الداخلية ومشتقتها معا."),
 [{"kind":"int","lhs":"exp(3*x)/3","rhs":"exp(3*x)"}],("exp(3*x)","exp(3*x)/3",0)),
("int-parts","area-product",
 ("Çarpım kuralı ters okunur; u sadeleşecek parça seçilir.","تقرأ قاعدة الجداء عكسيا، ويختار u الجزء الذي يبسط."),
 [(r"(uv)'=u'v+uv'","Çarpım kuralı yazılır.","تكتب قاعدة الجداء."),
  (r"\int u\,dv=uv-\int v\,du","Terim taşınır, eksi belirir.","ينقل الحد فيظهر السالب."),
  (r"\int xe^xdx=(x-1)e^x+C","Polinom u seçilir, sadeleşir.","يختار كثير الحدود u فيبسط.")],
 ("Dikdörtgen alanı eksi şerit: parçalar böyle ayrılır.","مساحة المستطيل ناقص شريط: هكذا تفصل الأجزاء."),
 r"\text{eksi işareti zorunlu}",
 ("Taşıma eksi getirir; işaret düşerse cevap yanlış olur.","النقل يجلب السالب، وإن سقطت الإشارة خطأ الجواب."),
 r"\int xe^xdx=(x+1)e^x+C\ \text{yanlış}",
 ("Türevi (x+2)e^x olur; kontrol tutmaz.","مشتقتها (x+2)e^x فلا يصح الفحص."),
 "sign",r"\int xe^xdx=(x+1)e^x+C",
 ("İkinci terimin işareti artı sanılır.","تظن إشارة الحد الثاني موجبة."),
 r"\int xe^xdx=(x-1)e^x+C",
 ("uv eksi integral: eksi işaret ikinci terime geçer.","uv ناقص التكامل: السالب ينتقل إلى الحد الثاني."),
 ("çarpım ters → uv eksi integral","الجداء عكسيا ثم uv ناقص التكامل"),
 ("Polinom çarpı üstel görünce parçalı düşün.","كثير حدود في أسي يعني فكر في التكامل بالأجزاء."),
 [{"kind":"int","lhs":"(x-1)*exp(x)","rhs":"x*exp(x)"}],("(x+1)*exp(x)","(x-1)*exp(x)",1)),
("ftc","area-rectangles",
 ("Birikim hızı, o anki yüksekliktir; türev integrandı geri verir.","سرعة التراكم هي الارتفاع الحالي، والمشتقة تعيد الدالة المكاملة."),
 [(r"F(x)=\int_a^x f(t)dt","Birikim fonksiyonu tanımlanır.","تعرف دالة التراكم."),
  (r"F'(x)=f(x)","Hız yüksekliktir.","السرعة هي الارتفاع."),
  (r"\frac{d}{dx}\int_a^{x^2}f(t)dt=f(x^2)\cdot 2x","Değişken üst sınır zincir çarpanı alır.","الحد الأعلى المتغير يأخذ عامل السلسلة.")],
 ("Alan büyürken kenar yüksekliği hızı belirler.","حين تكبر المساحة يحدد ارتفاع الحافة السرعة."),
 r"f\ x\text{'te sürekli}",
 ("Sıçramada birikim hızı tanımsız olabilir.","عند القفزة قد لا تعرف سرعة التراكم."),
 r"\frac{d}{dx}\int_0^{x^2}\sin t\,dt=2x\sin(x^2)",
 ("2x çarpanı unutulursa cevap eksik olur.","إن نسي عامل 2x نقص الجواب."),
 "extra_term",r"\frac{d}{dx}\int_0^x\sin t\,dt=-\cos x+1",
 ("İntegral alınır sanılır; türev soruluyor.","يظن أنه يكامل والسؤال مشتقة."),
 r"\frac{d}{dx}\int_0^x\sin t\,dt=\sin x",
 ("Türev integrandı aynen geri verir.","المشتقة تعيد الدالة المكاملة كما هي."),
 ("birikim hızı → integrand","سرعة التراكم ثم الدالة المكاملة"),
 ("Türev ve integral birlikteyse integrand geri gelir.","المشتقة والتكامل معا يعني عودة الدالة المكاملة."),
 [{"kind":"diff","lhs":"1-cos(x)","rhs":"sin(x)"}],("-cos(x)+1","sin(x)",1)),
("improper-p","area-rectangles",
 ("Kuyruk alanı, azalma yeterince hızlıysa sonludur.","مساحة الذيل منتهية إن كان التناقص سريعا بما يكفي."),
 [(r"\int_1^R x^{-p}dx=\frac{1-R^{1-p}}{p-1}","Sonlu aralık hesaplanır.","يحسب المجال المنتهي."),
  (r"R\to\infty:\ R^{1-p}\to 0\iff p>1","Üs işareti kaderi belirler.","إشارة الأس تحدد المصير."),
  (r"\int_1^\infty\frac{dx}{x^2}=1","p=2 kuyruğu 1'dir.","ذيل p=2 واحد.")],
 ("1/x kuyruğu ln gibi büyür; 1/x^2 kuyruğu kapanır.","ذيل واحد على x يكبر كاللوغاريتم وذيل واحد على x مربعا ينغلق."),
 r"p>1\ \text{([1,∞) üzerinde)}",
 ("p=1 sınırdır; altında alan sonsuzdur.","p=1 هو الحد، ودونه المساحة لا نهائية."),
 r"\int_1^\infty\frac{dx}{x}=\infty",
 ("Sıfıra gitmek yetmez; yavaş azalma alanı sonsuz yapar.","الذهاب إلى الصفر لا يكفي، فالتناقص البطيء يجعل المساحة لا نهائية."),
 "domain",r"\int_1^\infty\frac1xdx\ \text{yakınsak}",
 ("Sıfıra gidiyor diye alan sonlu sanılır.","يظن أن المساحة منتهية لأنه يذهب إلى الصفر."),
 r"\int_1^\infty\frac1xdx\ \text{ıraksak}",
 ("p=1 yakınsak değildir; p>1 gerekir.","p=1 غير متقارب ويلزم أكبر من واحد."),
 ("p>1 → yakınsak","p أكبر من واحد فمتقارب"),
 ("Sonsuz aralıkta üssü 1 ile karşılaştır.","في المجال اللانهائي قارن الأس بواحد."),
 [{"kind":"limit","lhs":"1-1/x","rhs":"1","at":"oo"}],("0","1",0)),
]

# id, visual, intuition(tr,ar), condTex, counterTex, wrongTex, repairTex,
# rebuild(tr,ar), exam(tr,ar), numeric(wrong,repair,x)|None, category
LESSONS = [
("1.1","domain-bar",("Kesişim iki kez sayılır; bir kez çıkarılır, Venn bölgeleri kanıttır.","التقاطع يحسب مرتين فيطرح مرة، ومناطق فن هي البرهان."),r"A,B\ \text{sonlu}",r"|A\cup B|\ne|A|+|B|\ \text{(kesişim varsa)}",r"|A\cup B|=|A|+|B|",r"|A\cup B|=|A|+|B|-|A\cap B|",("iki kez sayılanı çıkar","اطرح ما حسب مرتين"),("Birleşim sayısı görünce kesişimi sor.","عدد الاتحاد يعني اسأل عن التقاطع."),("5+4","5+4-2",0),"extra_term"),
("1.1.1","graph-transform",("Sıralı ikililer ızgara noktalarıdır; seçimler bağımsızsa sayı çarpılır.","الأزواج المرتبة نقاط شبكة، وإن استقلت الاختيارات ضرب العدد."),r"A,B\ne\varnothing",r"A\times\varnothing=\varnothing",r"|A\times B|=|A|+|B|",r"|A\times B|=|A|\cdot|B|",("bağımsız seçim → çarp","اختيارات مستقلة فاضرب"),("İkili sayısı görünce çarp.","عدد الأزواج يعني اضرب."),("2+3","2*3",0),"extra_term"),
("1.1.2","domain-bar",("Her eleman girer ya da girmez: bağımsız iki seçim 2^n verir.","كل عنصر يدخل أو لا يدخل: خياران مستقلان يعطيان 2^n."),r"|A|=n",r"\varnothing,A\in\mathcal{P}(A)",r"|\mathcal{P}(A)|=2n",r"|\mathcal{P}(A)|=2^n",("her eleman iki seçim","لكل عنصر خياران"),("Alt küme sayısı 2 üzeri n'dir.","عدد المجموعات الجزئية 2 أس n."),("2*3","2**3",0),"extra_term"),
("1.2","domain-bar",("Kümeler iç içedir; kök 2 rasyonel olmadığı için gerçekler gerekir.","المجموعات متداخلة، ولأن جذر 2 غير نسبي تلزم الحقيقية."),r"q\ne 0",r"\sqrt{2}\notin\mathbb{Q}",r"\sqrt{2}\in\mathbb{Q}",r"\sqrt{2}\in\mathbb{R}\setminus\mathbb{Q}",("iç içe kümeler","مجموعات متداخلة"),("Sayı hangi kümede diye sor.","اسأل في أي مجموعة العدد."),("0","sqrt(2)",0),"domain"),
("1.3","domain-bar",("Aralık uzaklık cümlesidir; açık kapalı uç üyeliğidir, süs değildir.","المجال جملة بعد، والمفتوح والمغلق عضوية الطرف لا زخرفة."),r"r>0",r"a\notin(a,b),\ a\in[a,b]",r"(a,b]=[a,b]",r"(a,b]\ne[a,b]",("uç dahil mi bak","انظر هل الطرف مشمول"),("Parantez türü cevabı değiştirir.","نوع القوس يغير الجواب."),("0","1",0),"domain"),
("1.4","area-product",("Özdeşlikler alan düzenlemeleridir; sadeleştirme koşulludur.","المتطابقات ترتيبات مساحة، والتبسيط مشروط."),r"x\ne 1",r"\frac{x^2-1}{x-1}\ \text{tanımsız}\ (x=1)",r"\frac{x^2-1}{x-1}=x+1\ \forall x",r"\frac{x^2-1}{x-1}=x+1,\ x\ne1",("sadeleştir → koşulu yaz","بسط ثم اكتب الشرط"),("Sadeleştirmede payda sıfırını not et.","في التبسيط سجل صفر المقام."),("2","1",0),"domain"),
("1.5","sign-table",("Çözmek tersinir adımlardır; kare alma sahte kök yaratır.","الحل خطوات قابلة للعكس، والتربيع يخلق جذورا زائفة."),r"\text{adımlar tersinir}",r"x=-1:\ \sqrt{x}=x\ \text{yanlış}",r"x^2=x\Rightarrow x=1",r"x^2=x\Rightarrow x\in\{0,1\}",("tersinir adım → kontrol","خطوة قابلة للعكس ثم فحص"),("Kare aldıysan kökleri yerine koy.","إن ربعت عوض الجذور."),("1","0",0),"domain"),
("1.5.1","tangent-secant",("a sıfır değilse tek çözüm; a=0 ise hiç ya da sonsuz çözüm.","إن لم يصفر a فحل واحد، وإن صفر فلا حل أو حلول لا نهائية."),r"a\ne 0",r"0x+1=0\ \text{çözümsüz}",r"ax+b=0\Rightarrow x=b/a",r"ax+b=0\Rightarrow x=-b/a",("a sıfır mı bak","انظر هل a صفر"),("Birinci derecede a'yı kontrol et.","في الدرجة الأولى تحقق من a."),("3/2","-3/2",0),"sign"),
("1.5.2","area-product",("Tam kareye tamamlama formülü doğurur; diskriminant kök sayısını söyler.","إكمال المربع يولد الصيغة، والمميز يقول عدد الجذور."),r"a\ne 0",r"\Delta<0:\ \text{gerçek kök yok}",r"x=\frac{-b\pm\sqrt{\Delta}}{a}",r"x=\frac{-b\pm\sqrt{\Delta}}{2a}",("tam kare → diskriminant","المربع الكامل ثم المميز"),("Önce diskriminant işaretine bak.","انظر أولا إشارة المميز."),("1","1/2",0),"extra_term"),
("1.5.3","domain-bar",("Mutlak değer uzaklıktır, iki yanı vardır; kökte işaret kontrolü şarttır.","القيمة المطلقة بعد وله جانبان، وفي الجذر فحص الإشارة لازم."),r"\text{kök içi}\ge 0",r"\sqrt{x}=-1\ \text{çözümsüz}",r"|x|=3\Rightarrow x=3",r"|x|=3\Rightarrow x=\pm3",("uzaklık → iki yan","البعد فجانبان"),("Mutlak değerde artı eksi yaz.","في القيمة المطلقة اكتب موجبا وسالبا."),("3","-3",0),"sign"),
("1.6","domain-bar",("Toplama sırayı korur; negatifle çarpma sayı doğrusunu yansıtır.","الجمع يحفظ الترتيب، والضرب بسالب يعكس خط الأعداد."),r"c<0\Rightarrow\text{yön değişir}",r"-2<1\Rightarrow 2>-1",r"-2x<4\Rightarrow x<-2",r"-2x<4\Rightarrow x>-2",("negatif çarp → yön çevir","اضرب بسالب فاعكس الاتجاه"),("Negatife bölünce eşitsizlik döner.","القسمة على سالب تعكس المتباينة."),("-2","2",0),"sign"),
("1.6.1","sign-table",("İşaret yalnız köklerde değişir; her aralıkta bir nokta test edilir.","الإشارة تتغير عند الجذور فقط، وتختبر نقطة في كل مجال."),r"\text{kökler ayrılır}",r"(x-1)(x-2)>0\ \text{arada değil}",r"(x-1)(x-2)>0\Rightarrow x>1",r"(x-1)(x-2)>0\Rightarrow x<1\ \text{veya}\ x>2",("kökler → işaret tablosu","الجذور ثم جدول الإشارة"),("İşaret tablosunda her aralığı test et.","اختبر كل مجال في جدول الإشارة."),("1.5","3",0),"domain"),
("1.6.2","domain-bar",("Uzaklık r'den küçükse aralık, büyükse iki ışındır; resim önce gelir.","إن كان البعد أصغر من r فمجال، وإن أكبر فشعاعان، والصورة أولا."),r"r>0",r"|x|>2\Rightarrow x\in(-\infty,-2)\cup(2,\infty)",r"|x|<2\Rightarrow x<2",r"|x|<2\Rightarrow -2<x<2",("uzaklık resmi çiz","ارسم صورة البعد"),("Mutlak eşitsizlikte resmi çiz.","في متباينة القيمة المطلقة ارسم الصورة."),("2","-2",0),"domain"),
("2.0","graph-transform",("Fonksiyon her girdiye tek çıktı veren makinedir; tanım budur.","الدالة آلة تعطي لكل مدخل مخرجا واحدا، وهذا هو التعريف."),r"\text{her }x\text{'e tek }y",r"x^2=y^2\ \text{fonksiyon değil}",r"y=\pm\sqrt{x}\ \text{fonksiyon}",r"y=\sqrt{x}\ \text{fonksiyon},\ y=\pm\sqrt{x}\ \text{değil}",("tek çıktı kontrolü","فحص المخرج الواحد"),("Bir x iki y veriyorsa fonksiyon değildir.","إن أعطى x قيمتين فليست دالة."),("2","1",0),"domain"),
("2.1","domain-bar",("Tanım kısıtları payda, kök ve logaritmadan gelir; her birinin kırılma noktası var.","قيود المجال من المقام والجذر واللوغاريتم، ولكل منها نقطة كسر."),r"\text{payda}\ne0,\ \text{kök}\ge0,\ \log>0",r"\ln 0\ \text{tanımsız}",r"D(\ln x)=\mathbb{R}",r"D(\ln x)=(0,\infty)",("üç yasak ara","ابحث عن ثلاثة محظورات"),("Önce tanım kümesini yaz.","اكتب مجال التعريف أولا."),("0","1",0),"domain"),
("2.2","graph-transform",("Dikey doğru testi tek çıktının resmidir; iki kesişim iki çıktı demektir.","اختبار الخط العمودي صورة المخرج الواحد، والتقاطعان مخرجان."),r"\text{dikey doğru tek kesişim}",r"x=y^2\ \text{iki kesişim}",r"\text{çember fonksiyondur}",r"\text{çember fonksiyon değildir}",("dikey doğru çiz","ارسم خطا عموديا"),("Grafikte dikey doğruyu gezdir.","حرك الخط العمودي على الرسم."),("2","1",0),"domain"),
("2.3","graph-transform",("Özel fonksiyonlar sözlüktür; her biri bir özelliğiyle adını hak eder.","الدوال الخاصة قاموس، وكل واحدة تستحق اسمها بخاصية."),r"\text{özellik kontrolü}",r"|x|\ \text{sabit değildir}",r"f(x)=c\Rightarrow f'(x)=c",r"f(x)=c\Rightarrow f'(x)=0",("adı özelliğiyle eşleştir","طابق الاسم مع الخاصية"),("Özel adı görünce özelliğini söyle.","إذا رأيت اسما خاصا قل خاصيته."),("5","0",0),"extra_term"),
("2.3.1","slope-field-strip",("Sabit fonksiyon sıfır hız, birim fonksiyon birim hızdır; türev çıpaları.","الدالة الثابتة سرعة صفر ودالة الوحدة سرعة واحد، وهما مرساتا المشتقة."),r"c\in\mathbb{R}",r"\frac{d}{dx}5=0\ne5",r"\frac{d}{dx}x=0",r"\frac{d}{dx}x=1",("sıfır hız ve birim hız","سرعة صفر وسرعة واحد"),("Sabitte 0, x'te 1 yaz.","في الثابت صفر وفي x واحد."),("0","1",0),"extra_term"),
("2.3.2","tangent-secant",("Doğrusal sabit eğim, kuadratik sabit eğriliktir; tepe tam karedir.","الخطية ميل ثابت والتربيعية انحناء ثابت، والقمة مربع كامل."),r"a\ne0\ \text{(kuadratik)}",r"y=x^2\ \text{tepe}\ (0,0)",r"y=(x-1)^2\ \text{tepe}\ (-1,0)",r"y=(x-1)^2\ \text{tepe}\ (1,0)",("tam kare → tepe","المربع الكامل ثم القمة"),("Tepe x'ini eksi işaretle oku.","اقرأ x القمة بعكس الإشارة."),("-1","1",0),"sign"),
("2.3.3","zoom-corner",("Mutlak değer uzaklık grafiğidir; sıfırda köşe süreklilikle türevi ayırır.","القيمة المطلقة رسم بعد، والزاوية عند الصفر تفصل الاتصال عن الاشتقاق."),r"x\ne0\ \text{(türev)}",r"|x|\ \text{sürekli},\ \text{türevsiz}\ (x=0)",r"\frac{d}{dx}|x|=1\ \forall x",r"\frac{d}{dx}|x|=\operatorname{sgn}x,\ x\ne0",("köşeyi işaretle","علم الزاوية"),("Köşe görünce türevi sorgula.","إذا رأيت زاوية اسأل عن المشتقة."),("1","-1",0),"domain"),
("2.3.4","approach-arrows",("Basamak fonksiyonlarında limit ile değer ayrılabilir; işaret sıfırda öğretir.","في دوال الدرج قد تنفصل النهاية عن القيمة، والإشارة عند الصفر تعلم."),r"\text{tek taraflı bak}",r"\lim_{x\to0^-}\operatorname{sgn}x=-1\ne1",r"\lim_{x\to0}\operatorname{sgn}x=0",r"\lim_{x\to0}\operatorname{sgn}x\ \text{yok}",("soldan ve sağdan bak","انظر من اليسار واليمين"),("Sıçramada iki yanı ayrı hesapla.","عند القفزة احسب الجانبين منفصلين."),("0","1",0),"domain"),
("2.3.5","zoom-corner",("Parçalar dikişte anlaşmalıdır; parçaları değil dikişi kontrol et.","يجب أن تتفق القطع عند الخياطة، افحص الخياطة لا القطع."),r"\text{dikişte limit = değer}",r"f(0^-)\ne f(0^+)\Rightarrow\text{süreksiz}",r"\text{parçalar sürekli}\Rightarrow f\ \text{sürekli}",r"\text{dikiş kontrolü şart}",("dikişi kontrol et","افحص الخياطة"),("Parçalıda birleşim noktasına git.","في القطعية اذهب إلى نقطة الوصل."),("0","1",0),"domain"),
("2.3.6","mirror-line",("Simetri işi yarıya indirir; çiftin türevi tek, tekin türevi çifttir.","التماثل ينصف العمل، ومشتقة الزوجية فردية ومشتقة الفردية زوجية."),r"D\ \text{simetrik}",r"x^3\ \text{tek},\ x^2\ \text{çift}",r"x^2\ \text{tek fonksiyondur}",r"x^2\ \text{çift fonksiyondur}",("f(-x) ile karşılaştır","قارن مع f(-x)"),("f(-x) yaz, işaretine bak.","اكتب f(-x) وانظر إشارته."),("-1","1",0),"sign"),
("2.3.7","unit-circle",("Periyot öteleme simetrisidir; sin cos periyodu tam çemberdir.","الدور تماثل إزاحة، ودور الجيب وجيب التمام دائرة كاملة."),r"T>0",r"\sin(x+\pi)=-\sin x\ne\sin x",r"\sin x\ \text{periyodu}\ \pi",r"\sin x\ \text{periyodu}\ 2\pi",("tam çember → 2π","دائرة كاملة ف2π"),("Periyotta tam turu ara.","في الدور ابحث عن الدورة الكاملة."),("pi","2*pi",0),"extra_term"),
("2.3.8","approach-arrows",("Uç davranış baş terimden, rasyonel kırılma payda sıfırındandır.","سلوك الطرف من الحد القائد، وكسر النسبية عند صفر المقام."),r"\text{payda}\ne0",r"\frac{x-1}{x-1}=1,\ x\ne1\ \text{(delik)}",r"\frac1{x-1}\ \text{tanımlı}\ (x=1)",r"\frac1{x-1}\ \text{tanımsız}\ (x=1)",("baş terim ve payda","الحد القائد والمقام"),("Delik ile asimptotu ayır.","فرق بين الثقب وخط التقارب."),("1","0",0),"domain"),
("2.3.9","domain-bar",("Kök kuvveti kısıtlı tanımda geri alır; ders tanım kümesidir.","الجذر يعكس القوة على مجال مقيد، والدرس هو المجال."),r"x\ge0\ \text{(çift kök)}",r"\sqrt{-1}\notin\mathbb{R}",r"D(\sqrt{x})=\mathbb{R}",r"D(\sqrt{x})=[0,\infty)",("kök içi işaretine bak","انظر إشارة ما داخل الجذر"),("Çift kökte iç negatif olamaz.","في الجذر الزوجي لا سالب في الداخل."),("0","1",0),"domain"),
("2.4","domain-bar",("İşlemler tanım kesişimini miras alır; bölme payda koşulu ekler.","العمليات ترث تقاطع المجالات، والقسمة تضيف شرط المقام."),r"x\in D_f\cap D_g",r"\frac{f}{g}:\ g(x)\ne0",r"D(f/g)=D_f\cup D_g",r"D(f/g)=\{x\in D_f\cap D_g:g(x)\ne0\}",("kesişim al","خذ التقاطع"),("İşlemde tanım kesişimini yaz.","في العملية اكتب تقاطع المجالات."),("0","1",0),"domain"),
("2.4.1","graph-transform",("Yükseklikler nokta nokta toplanır; grafik toplama dikey istiflemedir.","الارتفاعات تجمع نقطة نقطة، وجمع الرسوم تكديس عمودي."),r"x\in D_f\cap D_g",r"(f+g)(x)=f(x)+g(x)",r"(f+g)(2)=f(2)g(2)",r"(f+g)(2)=f(2)+g(2)",("yükseklikleri topla","اجمع الارتفاعات"),("Aynı x'te değerleri topla.","اجمع القيم عند x نفسه."),("6","5",0),"extra_term"),
("2.4.2","graph-transform",("Yükseklikler çarpılır; bölümün sıfır ve kutupları çarpanlardan okunur.","الارتفاعات تتضاعف، وأصفار القسمة وأقطابها تقرأ من العوامل."),r"g(x)\ne0",r"\frac{x}{x}=1,\ x\ne0",r"(fg)(2)=f(2)+g(2)",r"(fg)(2)=f(2)g(2)",("yükseklikleri çarp","اضرب الارتفاعات"),("Çarpımda değerleri çarp, bölmede paydaya bak.","في الجداء اضرب القيم وفي القسمة انظر المقام."),("5","6",0),"extra_term"),
("2.4.3","graph-transform",("İçerideki değişim yatay ve ters etki yapar; en çok kaçan işaret budur.","التغيير في الداخل أفقي ومعكوس، وهذه أكثر إشارة تفوت."),r"\text{iç = yatay ters}",r"f(x-2)\ \text{sağa 2}",r"f(x-2)\ \text{sola 2}",r"f(x-2)\ \text{sağa 2}",("iç eksi → sağa","ناقص في الداخل فإلى اليمين"),("İçeride eksi görünce sağa kaydır.","ناقص في الداخل يعني إزاحة يمينا."),("-2","2",0),"sign"),
("2.4.4","gear-ratio",("Bileşke makineyi makineye bağlar; tanım iç çıktının yasal olduğu yerdir.","التركيب يوصل آلة بآلة، والمجال حيث مخرج الداخل قانوني."),r"g(x)\in D_f",r"(f\circ g)\ne(g\circ f)\ \text{genelde}",r"(f\circ g)(x)=f(x)g(x)",r"(f\circ g)(x)=f(g(x))",("önce iç, sonra dış","الداخل أولا ثم الخارج"),("Bileşkede içten başla.","في التركيب ابدأ من الداخل."),("6","9",0),"extra_term"),
("2.5","mirror-line",("Ters, çıktı paylaşılmıyor ve kaçırılmıyorsa vardır; kümeler önemlidir.","العكسية موجودة إن لم يشارك مخرج ولم يفت، والمجموعات مهمة."),r"\text{birebir + örten}",r"x^2:\mathbb{R}\to\mathbb{R}\ \text{terssiz}",r"x^2\ \text{tersi}\ \sqrt{x}\ \mathbb{R}\text{'de}",r"x^2:[0,\infty)\to[0,\infty)\ \text{tersi}\ \sqrt{x}",("birebir ve örten bak","انظر التقابل والشمول"),("Ters sorusunda kümeleri oku.","في سؤال العكسية اقرأ المجموعات."),("0","1",0),"domain"),
("2.5.1","graph-transform",("Yatay doğru testi birebirliği çizer; kesin monotonluk yeterlidir, gerekli değildir.","اختبار الخط الأفقي يرسم التقابل، والرتابة الصارمة كافية لا لازمة."),r"\text{yatay doğru tek kesişim}",r"x^2\ \text{birebir değil}",r"x^3\ \text{birebir değil}",r"x^3\ \text{birebirdir}",("yatay doğru çiz","ارسم خطا أفقيا"),("Aynı y iki x'ten geliyorsa birebir değildir.","إن جاء y نفسه من xين فليست متقابلة."),("0","1",0),"domain"),
("2.5.2","domain-bar",("Örtenlik ilan edilen değer kümesine bağlıdır; aynı formül farklı hüküm alır.","الشمول يعتمد على المدى المعلن، والصيغة نفسها حكمها مختلف."),r"\text{değer kümesi ilan edilir}",r"x^2:\mathbb{R}\to\mathbb{R}\ \text{örten değil}",r"x^2:\mathbb{R}\to\mathbb{R}\ \text{örtendir}",r"x^2:\mathbb{R}\to[0,\infty)\ \text{örtendir}",("değer kümesini oku","اقرأ المدى المعلن"),("Örtenlikte varış kümesine bak.","في الشمول انظر مجموعة الوصول."),("-1","1",0),"domain"),
("2.5.3","mirror-line",("Değiştir çöz yansıma cebiridir; f üzeri eksi bir, bir bölü f değildir.","التبديل والحل جبر انعكاس، وf أس سالب واحد ليست واحدا على f."),r"f\ \text{birebir}",r"f^{-1}(x)\ne\frac1{f(x)}",r"f(x)=2x\Rightarrow f^{-1}(x)=2x",r"f(x)=2x\Rightarrow f^{-1}(x)=x/2",("değiştir → çöz","بدل ثم حل"),("Ters üstü görünce bölme sanma.","أس العكسية ليس قسمة."),("4","1",0),"extra_term"),
("2.5.4","mirror-line",("y=x yansıması eğimi ters çevirir; f türevi sıfırsa ters türev patlar.","الانعكاس حول y=x يقلب الميل، وإن صفرت مشتقة f انفجرت مشتقة العكسية."),r"f'(a)\ne0",r"f(x)=x^3,\ (f^{-1})'(0)\ \text{yok}",r"(f^{-1})'(b)=f'(a)",r"(f^{-1})'(b)=\frac1{f'(a)}",("eğimi ters çevir","اقلب الميل"),("Ters türevde paydaya f türevi yaz.","في مشتقة العكسية اكتب مشتقة f في المقام."),("2","1/2",0),"extra_term"),
("2.6","compound-steps",("Üstel sabit göreli büyümedir; taban pozitif ve birden farklı olmalıdır.","الأسي نمو نسبي ثابت، والأساس موجب ومختلف عن واحد."),r"a>0,\ a\ne1",r"2^x>0\ \forall x",r"D(2^x)=(0,\infty)",r"D(2^x)=\mathbb{R},\ \text{görüntü}\ (0,\infty)",("taban koşulu → yatay asimptot","شرط الأساس ثم خط تقارب أفقي"),("Üstelde tanım tüm gerçekler, görüntü pozitiftir.","في الأسي المجال كل الحقيقية والمدى موجب."),("0","1",0),"domain"),
("2.7","mirror-line",("Logaritma hangi üs diye sorar; çarpım toplama döner çünkü üsler toplanır.","اللوغاريتم يسأل أي أس، والجداء يصير جمعا لأن الأسس تجمع."),r"x>0,\ a>0,\ a\ne1",r"\ln(-1)\ \text{tanımsız}",r"\ln(ab)=\ln a\cdot\ln b",r"\ln(ab)=\ln a+\ln b",("hangi üs → üsler toplanır","أي أس فالأسس تجمع"),("Logaritmada argüman pozitif olmalı.","مدخل اللوغاريتم موجب."),("6","5",0),"extra_term"),
("2.8","unit-circle",("Birim çember hepsini üretir: özdeşlik, asimptot, periyot, bölge işaretleri.","دائرة الوحدة تنتج الكل: المتطابقة وخطوط التقارب والدور وإشارات الأرباع."),r"\cos x\ne0\ (\tan)",r"\tan\frac{\pi}{2}\ \text{tanımsız}",r"\sin^2x+\cos^2x=0",r"\sin^2x+\cos^2x=1",("çemberden oku","اقرأ من الدائرة"),("Trig sorusunda çemberi çiz.","في سؤال المثلثات ارسم الدائرة."),("0","1",0),"extra_term"),
("2.9","unit-circle",("Ters trig için aralık kısıtlanır; arcsin ve arctan aralıkları farklıdır.","للمثلثات العكسية يقيد المجال، ومجالا قوس الجيب وقوس الظل مختلفان."),r"\arcsin:[-1,1]\to[-\pi/2,\pi/2]",r"\arcsin 2\ \text{tanımsız}",r"\arcsin x\in[0,\pi]",r"\arcsin x\in[-\pi/2,\pi/2]",("aralık kısıtı → ters","تقييد المجال فالعكسية"),("Ters trigde değer aralığını yaz.","في المثلثات العكسية اكتب مجال القيم."),("0","1",0),"domain"),
("2.10","mirror-line",("Hiperbolikler üstelden doğar; özdeşlik işareti trigden farklıdır.","الزائدية تولد من الأسي، وإشارة متطابقتها تختلف عن المثلثات."),r"x\in\mathbb{R}",r"\cosh^2x-\sinh^2x=1",r"\cosh^2x+\sinh^2x=1",r"\cosh^2x-\sinh^2x=1",("üstel tanım → eksi özdeşlik","تعريف أسي فمتطابقة بسالب"),("Hiperbolikte eksi işaretini ara.","في الزائدية ابحث عن السالب."),("cosh(1)**2+sinh(1)**2","1",0),"sign"),
("3.0","approach-arrows",("Limit noktayı değil yaklaşmayı izler; delik bunun simgesidir.","النهاية تراقب الاقتراب لا النقطة، والثقب رمزها."),r"x\to a,\ x\ne a",r"\lim_{x\to1}\frac{x^2-1}{x-1}=2",r"\lim_{x\to1}\frac{x^2-1}{x-1}\ \text{yok}",r"\lim_{x\to1}\frac{x^2-1}{x-1}=2",("noktayı değil yaklaşmayı izle","راقب الاقتراب لا النقطة"),("Delikte sadeleştirip yaklaş.","عند الثقب بسط واقترب."),("0","2",0),"domain"),
("3.1","approach-arrows",("İki taraflı limit, iki tek taraflının anlaşmasıdır; epsilon delta meydan okumadır.","النهاية من الجانبين اتفاق الجانبين، وإبسيلون دلتا تحد ورد."),r"\lim_{x\to a^-}=\lim_{x\to a^+}",r"|x|/x:\ \text{sol}\ -1,\ \text{sağ}\ 1",r"\lim_{x\to0}\frac{|x|}{x}=0",r"\lim_{x\to0}\frac{|x|}{x}\ \text{yok}",("sol ve sağ anlaşmalı","يجب أن يتفق اليسار واليمين"),("Mutlak değerde iki yanı hesapla.","في القيمة المطلقة احسب الجانبين."),("0","1",0),"domain"),
("3.2","approach-arrows",("Limit cebri sonlu limit ister; payda limiti sıfırsa bölüm kuralı ölür.","جبر النهايات يطلب نهايات منتهية، وإن صفرت نهاية المقام ماتت قاعدة القسمة."),r"\lim g\ne0\ \text{(bölüm)}",r"\lim_{x\to0}\frac1x\ \text{yok}",r"\lim_{x\to0}\frac1x=\infty",r"\lim_{x\to0}\frac1x\ \text{yok (iki taraflı)}",("önce sonluluk kontrolü","تحقق من الانتهاء أولا"),("Bölüm limitinde paydaya bak.","في نهاية القسمة انظر المقام."),("0","1",0),"domain"),
("3.3","unit-circle",("sin x bölü x ve e limitleri türev formüllerini doğurur; radyan şarttır.","نهايتا الجيب على x وe تولدان صيغ المشتقات، والراديان شرط."),r"\text{radyan}",r"\lim_{x\to0}\frac{\sin x^\circ}{x}=\pi/180",r"\lim_{x\to0}\frac{\sin x}{x}=0",r"\lim_{x\to0}\frac{\sin x}{x}=1",("sıkıştırma ve bileşik","الحصر والمركب"),("Özel limit kalıbını tanı.","تعرف قالب النهاية الخاصة."),("0","1",0),"domain"),
("3.4","approach-arrows",("Sonsuz sayı değil büyüme yönüdür; oranlarda baş terim kazanır.","اللانهاية اتجاه نمو لا عدد، وفي النسب يفوز الحد القائد."),r"\text{baş terim karşılaştır}",r"\lim_{x\to\infty}\frac{x^2}{x}=\infty",r"\lim_{x\to\infty}\frac{2x}{x}= \infty",r"\lim_{x\to\infty}\frac{2x}{x}=2",("baş terimleri karşılaştır","قارن الحدود القائدة"),("Sonsuzda derece karşılaştır.","عند اللانهاية قارن الدرجات."),("0","2",0),"extra_term"),
("4.0","zoom-corner",("Kalem kaldırmadan çizme sezgidir; sınırları vardır, tanım değildir.","الرسم دون رفع القلم حدس وله حدود وليس تعريفا."),r"\text{tanım kontrolü}",r"|x|\ \text{sürekli ama köşeli}",r"\text{sürekli}\Rightarrow\text{türevlenebilir}",r"\text{sürekli}\nRightarrow\text{türevlenebilir}",("sezgi → tanım","الحدس ثم التعريف"),("Süreklilik türevi garanti etmez.","الاتصال لا يضمن الاشتقاق."),("0","1",0),"domain"),
("4.1","zoom-corner",("Limit değere eşitse süreklidir; işaret değişimi artı süreklilik kök verir.","إن ساوت النهاية القيمة فمتصلة، وتغير الإشارة مع الاتصال يعطي جذرا."),r"\lim_{x\to a}f(x)=f(a)",r"\text{sıçrama süreksizliği}",r"f(a)f(b)<0\Rightarrow\text{kök (her zaman)}",r"f(a)f(b)<0+\text{süreklilik}\Rightarrow\text{kök}",("üç koşul: tanımlı limit eşit","ثلاثة شروط: معرفة ونهاية وتساو"),("Ara değerde sürekliliği kontrol et.","في القيمة الوسيطة تحقق من الاتصال."),("0","1",0),"domain"),
("5.1","tangent-secant",("Fark bölümü limiti kesen eğimlerini teğet eğimine çevirir.","نهاية خارج الفرق تحول ميول القاطع إلى ميل المماس."),r"\text{sol türev = sağ türev}",r"|x|:\ -1\ne1\ (x=0)",r"f'(0)\ \text{var}\ (|x|)",r"f'(0)\ \text{yok}\ (|x|)",("kesen → teğet","القاطع ثم المماس"),("Köşede sol sağ eğimleri karşılaştır.","عند الزاوية قارن ميلي اليسار واليمين."),("-1","1",0),"domain"),
("5.2","tangent-secant",("Eğim, hız ve değişim oranı aynı sayının üç kostümüdür.","الميل والسرعة ومعدل التغير أزياء ثلاثة لعدد واحد."),r"m\ne0\ \text{(normal)}",r"m_{\text{normal}}=-1/m",r"m_{\text{normal}}=1/m",r"m_{\text{normal}}=-1/m",("eğim = hız","الميل يساوي السرعة"),("Normal eğiminde eksi ters al.","في ميل العمودي خذ سالب المقلوب."),("1/2","-1/2",0),"sign"),
("5.3","slope-field-strip",("Kurallar önbelleğe alınmış limit hesaplarıdır; doğrusallık terim terim çalıştırır.","القواعد حسابات نهايات مخزنة، والخطية تشغل حدا حدا."),r"\text{her terim türevlenebilir}",r"\frac{d}{dx}(x^2+|x|)\ \text{yok}\ (x=0)",r"(f+g)'=f'g'",r"(f+g)'=f'+g'",("terim terim türev","اشتق حدا حدا"),("Toplamda her terimi ayrı türevle.","في المجموع اشتق كل حد وحده."),("6","5",0),"extra_term"),
("5.3.1","area-rectangles",("Binom bir kez türetilir, kuvvet kuralı sonsuza dek kullanılır.","يشتق ذو الحدين مرة وتستعمل قاعدة القوة دائما."),r"x>0\ \text{(kesirli üs)}",r"\sqrt{-4}\notin\mathbb{R}",r"\frac{d}{dx}x^5=x^4",r"\frac{d}{dx}x^5=5x^4",("üs öne → eksi bir","الأس إلى الأمام ثم ناقص واحد"),("Kuvvette üssü öne al.","في القوة قدم الأس."),("16","80",0),"extra_term"),
("5.3.2","area-product",("Çarpım iki şerittir; bölüm çarpım artı tersden eksi ve kareyi açıklar.","الجداء شريطان، والقسمة من الجداء والمقلوب تفسر السالب والمربع."),r"v\ne0",r"\frac{x}{x-1}\ \text{tanımsız}\ (x=1)",r"(uv)'=u'v'",r"(uv)'=u'v+uv'",("iki şerit → bölüm eksi","شريطان ثم قسمة بسالب"),("Çarpımda iki terim, bölümde sıra.","في الجداء حدان وفي القسمة الترتيب."),("1","2",0),"extra_term"),
("5.3.3","gear-ratio",("Hızlar çarpılır; iç çarpan bir hızdır, süs değildir.","السرعات تتضاعف، وعامل الداخل سرعة لا زخرفة."),r"g,f\ \text{türevlenebilir}",r"\frac{d}{dx}|x|\ \text{yok}\ (x=0)",r"\frac{d}{dx}\sin(3x)=\cos(3x)",r"\frac{d}{dx}\sin(3x)=3\cos(3x)",("dış iç çarp","الخارج والداخل والجداء"),("İç fonksiyon görünce iç türevi çarp.","إذا رأيت دالة داخلية اضرب مشتقتها."),("1","3",0),"missing_chain_factor"),
("5.3.4","unit-circle",("Birim çember ve ters eğim; radyan koşulu ve arcsin sınırı birlikte.","دائرة الوحدة والميل المقلوب، وشرط الراديان وحد قوس الجيب معا."),r"\text{radyan},\ -1<x<1\ (\arcsin)",r"\arcsin'\ \text{yok}\ (x=1)",r"\frac{d}{dx}\cos x=\sin x",r"\frac{d}{dx}\cos x=-\sin x",("çember → işaret","الدائرة ثم الإشارة"),("Cos türevinde eksi yaz.","في مشتقة جيب التمام اكتب السالب."),("sin(1)","-sin(1)",0),"sign"),
("5.3.5","mirror-line",("e sabiti bir yapar; başka tabanda ln çarpanı kalır, ayna çifti budur.","e يجعل الثابت واحدا، وفي أساس آخر يبقى عامل اللوغاريتم، وهذا زوج المرآة."),r"x>0\ (\ln)",r"\ln(-2)\ \text{tanımsız}",r"\frac{d}{dx}2^x=2^x",r"\frac{d}{dx}2^x=2^x\ln2",("e aynası → ln çarpanı","مرآة e ثم عامل اللوغاريتم"),("Taban e değilse ln taban yaz.","إن لم يكن الأساس e اكتب لوغاريتمه."),("2","2*log(2)",0),"extra_term"),
("5.3.6","mirror-line",("Üstel tanımdan türevlenir; işaret deseni trigden farklıdır ve nedeni tanımdır.","يشتق من التعريف الأسي، ونمط الإشارة يختلف عن المثلثات وسببه التعريف."),r"x\in\mathbb{R}",r"\cosh^2x-\sinh^2x=1",r"\frac{d}{dx}\cosh x=-\sinh x",r"\frac{d}{dx}\cosh x=\sinh x",("üstel tanım → artı","تعريف أسي فموجب"),("Cosh türevinde eksi koyma.","لا تضع سالبا في مشتقة جيب التمام الزائدي."),("-sinh(1)","sinh(1)",0),"sign"),
("5.4","tangent-secant",("y x'e bağlıdır; her y terimi y üssü çarpanı alır, sonra çözülür.","y يعتمد على x، وكل حد y يأخذ عامل y' ثم يحل."),r"F_y\ne0",r"x^2+y^2=1:\ \text{dik teğet}\ (1,0)",r"\frac{d}{dx}y^2=2y",r"\frac{d}{dx}y^2=2yy'",("her y'ye y üssü","لكل y عامل y'"),("Kapalı türevde y üssünü unutma.","في الاشتقاق الضمني لا تنس y'."),("4","12",0),"missing_chain_factor"),
("5.5","tangent-secant",("dy bölü dx, t'ye göre hızların oranıdır; payda sıfırsa dik teğet uyarısıdır.","dy على dx نسبة السرعتين بالنسبة إلى t، وإن صفر المقام فتنبيه مماس عمودي."),r"\frac{dx}{dt}\ne0",r"\frac{dx}{dt}=0:\ \text{dik teğet olabilir}",r"\frac{dy}{dx}=\frac{dy/dt}{dx/dt}\ \text{ters}",r"\frac{dy}{dx}=\frac{dy/dt}{dx/dt}",("hızların oranı","نسبة السرعتين"),("Parametrikte üstte dy altta dx.","في الوسيطي dy فوق وdx تحت."),("1/2","2",0),"extra_term"),
("5.6","slope-field-strip",("Türevin türevi eğrilik ve ivmedir; desen tekrarlanır.","مشتقة المشتقة انحناء وتسارع، والنمط يتكرر."),r"f''\ \text{var}",r"x^4:\ f''(0)=0\ \text{büküm değil}",r"f''(0)=0\Rightarrow\text{büküm}",r"f''\ \text{işaret değişimi}\Rightarrow\text{büküm}",("türevin türevi","مشتقة المشتقة"),("İkinci türevde işaret değişimine bak.","في المشتقة الثانية انظر تغير الإشارة."),("0","1",0),"domain"),
("6.1","slope-field-strip",("Eğim işareti yol yönüdür; pozitif türev artan demektir, altında ortalama değer var.","إشارة الميل اتجاه الطريق، والمشتقة الموجبة تعني تزايدا، وتحت ذلك القيمة المتوسطة."),r"f'>0\ \text{aralıkta}",r"f'(0)>0\ \text{tek nokta yetmez}",r"f'(0)>0\Rightarrow f\ \text{artan her yerde}",r"f'>0\ \text{aralıkta}\Rightarrow f\ \text{artan}",("eğim işareti → yön","إشارة الميل فالاتجاه"),("Artanlık aralıkta söylenir.","التزايد يقال على مجال."),("0","1",0),"domain"),
("6.2","slope-field-strip",("İç ekstremumda yatay teğet ya da köşe vardır; tersi doğru değildir.","عند القيمة القصوى الداخلية مماس أفقي أو زاوية، والعكس غير صحيح."),r"\text{iç nokta}",r"x^3:\ f'(0)=0,\ \text{ekstremum yok}",r"f'(0)=0\Rightarrow\text{ekstremum}",r"f'\ \text{işaret değişimi}\Rightarrow\text{ekstremum}",("işaret değişimi ara","ابحث عن تغير الإشارة"),("Kritik noktada işaret değişimine bak.","عند النقطة الحرجة انظر تغير الإشارة."),("0","1",0),"domain"),
("6.3","slope-field-strip",("İkinci türev eğrilik işaretidir; büküm için eğrilik değişmelidir.","المشتقة الثانية إشارة الانحناء، وللانعطاف يجب أن يتغير الانحناء."),r"f''\ \text{işaret değişimi}",r"x^4:\ f''(0)=0,\ \text{büküm yok}",r"f''(0)=0\Rightarrow\text{büküm}",r"f''\ \text{değişirse büküm}",("eğrilik değişimi","تغير الانحناء"),("Bükümde f iki üssü işaretine bak.","في الانعطاف انظر إشارة المشتقة الثانية."),("0","1",0),"domain"),
("6.4","tangent-secant",("Belirsizlik hız yarışıdır; önce koşul, sonra türev oranı.","عدم التحديد سباق سرعات، الشرط أولا ثم نسبة المشتقتين."),r"0/0\ \text{veya}\ \infty/\infty",r"\lim_{x\to0}\frac{x+1}{x+2}=1/2\ne1",r"\lim_{x\to0}\frac{x+1}{x+2}=1",r"\lim_{x\to0}\frac{x+1}{x+2}=1/2",("belirsizlik → hız oranı","عدم التحديد فنسبة السرعات"),("L'Hôpital öncesi belirsizliği doğrula.","قبل لوبيتال تحقق من عدم التحديد."),("1","1/2",0),"domain"),
("6.4.1","approach-arrows",("Çarpanlara ayır ya da L'Hôpital; delik değeri limitdir, fonksiyon değeri değil.","حلل إلى عوامل أو لوبيتال، وقيمة الثقب نهاية لا قيمة دالة."),r"0/0",r"\frac{x^2-1}{x-1}:\ \text{delik}\ x=1",r"\lim_{x\to1}\frac{x^2-1}{x-1}\ \text{yok}",r"\lim_{x\to1}\frac{x^2-1}{x-1}=2",("çarpanlara ayır → sadeleştir","حلل ثم بسط"),("0/0 görünce çarpanlara ayır.","إذا رأيت صفرا على صفر حلل إلى عوامل."),("0","2",0),"domain"),
("6.4.2","approach-arrows",("Baskın büyüme kazanır; ln x, x'e; x, e üsteline yenilir.","النمو المهيمن يفوز، اللوغاريتم يخسر أمام x وx يخسر أمام الأسي."),r"\infty/\infty",r"\lim_{x\to\infty}\frac{\ln x}{x}=0",r"\lim_{x\to\infty}\frac{\ln x}{x}=\infty",r"\lim_{x\to\infty}\frac{\ln x}{x}=0",("büyüme hiyerarşisi","تسلسل النمو"),("Sonsuzda en hızlı büyüyeni bul.","عند اللانهاية جد الأسرع نموا."),("1","0",0),"extra_term"),
("6.4.3","approach-arrows",("Önce bölüme çevir; farklarda eşlenik hilesi kullanılır.","حول إلى قسمة أولا، وفي الفروق تستعمل حيلة المرافق."),r"\text{bölüme çevir}",r"0\cdot\infty\ \text{belirsiz}",r"0\cdot\infty=0",r"0\cdot\infty\ \text{belirsizdir}",("bölüme çevir → kural","حول إلى قسمة ثم القاعدة"),("0 çarpı sonsuzu bölüme çevir.","حول صفرا في اللانهاية إلى قسمة."),("0","1",0),"domain"),
("6.4.4","compound-steps",("Ln al, üs limitini çöz, geri üstelle; 1 üzeri sonsuz e ile buluşur.","خذ اللوغاريتم وحل نهاية الأس ثم عد بالأسي، وواحد أس اللانهاية يلتقي e."),r"\text{taban}>0",r"1^\infty\ \text{belirsiz}",r"1^\infty=1",r"(1+1/x)^x\to e",("ln al → çöz → üstelle","خذ اللوغاريتم ثم حل ثم الأس"),("Üslü belirsizlikte ln al.","في عدم التحديد الأسي خذ اللوغاريتم."),("1","E",0),"extra_term"),
("6.4.5","tangent-secant",("Tuzaklar: belirsiz olmayan kullanım, döngü, payda türevi sıfır noktaları.","الفخاخ: استعمال بلا عدم تحديد، والدورة، ونقاط صفر مشتقة المقام."),r"0/0,\ g'\ne0",r"\frac{x+1}{x+2}\to1/2\ne1",r"\text{her kesre L'Hôpital}",r"\text{yalnız belirsiz kesre}",("koşul listesi kontrolü","فحص قائمة الشروط"),("Kural öncesi koşul listesini oku.","قبل القاعدة اقرأ قائمة الشروط."),("1","1/2",0),"domain"),
("6.5","tangent-secant",("Bir yerde eğim ortalama eğime eşittir; Rolle eşit uçlu özel durumdur.","في مكان ما الميل يساوي الميل المتوسط، ورول حالة خاصة بطرفين متساويين."),r"\text{sürekli + türevlenebilir}",r"|x|:\ \text{MVT bozulur}\ [-1,1]",r"\text{koşulsuz MVT}",r"\text{koşullarla MVT}",("ortalama eğim bir yerde","الميل المتوسط في مكان ما"),("MVT'de koşulları yaz.","في القيمة المتوسطة اكتب الشروط."),("0","1",0),"domain"),
("6.6","sign-table",("Model, tanım, kritik ve uçlar, yorum: puan uçlarda saklanır.","النموذج والمجال والحرجة والأطراف والتفسير: النقاط تختبئ عند الأطراف."),r"\text{uçlar dahil}",r"\text{uçta ekstremum olabilir}",r"\text{yalnız kritik noktalar}",r"\text{kritik + uç noktalar}",("model → adaylar → yorum","النموذج ثم المرشحون ثم التفسير"),("Optimizasyonda uçları listele.","في الأمثلية عدد الأطراف."),("0","1",0),"domain"),
("6.6.1","sign-table",("Kapalı aralıkta sürekli fonksiyon uç değerlere ulaşır; aday listesi sonludur.","على مجال مغلق تصل المتصلة إلى القيم القصوى، وقائمة المرشحين منتهية."),r"[a,b]\ \text{kapalı + sürekli}",r"(0,1)\text{'de}\ 1/x\ \text{maksimumsuz}",r"\text{açık aralıkta EVT}",r"\text{kapalı aralıkta EVT}",("kapalı aralık → adaylar","مجال مغلق فمرشحون"),("Uç değerde kapalılığı kontrol et.","في القيم القصوى تحقق من الانغلاق."),("0","1",0),"domain"),
("6.6.2","area-product",("Kısıt tek değişkene indirir; simetri çoğu kez optimaldir ve türevle kanıtlanır.","القيد يختزل إلى متغير واحد، والتماثل غالبا أمثل ويبرهن بالمشتقة."),r"\text{kısıt kullanılır}",r"\text{kare, dikdörtgenler içinde alan optimali}",r"\text{kısıtsız optimize et}",r"\text{kısıtla tek değişken}",("kısıt → tek değişken","القيد فمتغير واحد"),("Geometride kısıtı önce yaz.","في الهندسة اكتب القيد أولا."),("0","1",0),"extra_term"),
("6.6.3","gear-ratio",("Zamanda zincir kuralı: kısıt t'ye göre türevlenir, hızlar bağlanır.","قاعدة السلسلة في الزمن: يشتق القيد بالنسبة إلى t فترتبط السرعات."),r"\text{t'ye göre türev}",r"A=\pi r^2\Rightarrow A'=2\pi r r'",r"A'=\pi r'",r"A'=2\pi r r'",("kısıtı t ile türevle","اشتق القيد بالنسبة إلى t"),("İlişkili oranda zincir çarpanını yaz.","في المعدلات المرتبطة اكتب عامل السلسلة."),("pi","2*pi",0),"missing_chain_factor"),
("6.6.4","tangent-secant",("Teğet doğrusu yakın değeri yaklaşıklar; hata eğrilik ve uzaklıkla büyür.","خط المماس يقرب القيمة القريبة، والخطأ يكبر مع الانحناء والبعد."),r"x\ a\text{'ya yakın}",r"\sqrt{4.1}\approx2.025",r"\sqrt{4.1}=2.025\ \text{tam}",r"\sqrt{4.1}\approx2.025",("teğet → yaklaşık","المماس فتقريب"),("Yaklaşımda yaklaşık işaretini koy.","في التقريب ضع علامة التقريب."),("2.025","sqrt(4.1)",0),"extra_term"),
("7.0","approach-arrows",("Asimptot limit cümlesidir, hiç değmez demek değildir; yatay asimptot kesilebilir.","خط التقارب جملة نهاية لا يعني لا يمس أبدا، والأفقي قد يقطع."),r"\text{limit tanımı}",r"y=\frac{\sin x}{x}\ \text{yatay asimptotu keser}",r"\text{asimptot hiç kesilmez}",r"\text{yatay asimptot kesilebilir}",("limit cümlesi yaz","اكتب جملة النهاية"),("Asimptotta limiti hesapla.","عند خط التقارب احسب النهاية."),("0","1",0),"domain"),
("7.1","sign-table",("Çizim listesi bağımlılık sırasıdır: tanım, kesişim, asimptot, işaretler, taslak.","قائمة الرسم ترتيب اعتماد: المجال والتقاطع وخطوط التقارب والإشارات والمسودة."),r"\text{sırayla kontrol}",r"\text{tanımsız bölgede grafik yok}",r"\text{önce taslak çiz}",r"\text{önce tanım ve asimptot}",("tanım → asimptot → işaret","المجال ثم خطوط التقارب ثم الإشارة"),("Çizimde listeyi sırayla uygula.","في الرسم طبق القائمة بالترتيب."),("0","1",0),"domain"),
]

FLAGSHIP = {"2.4.4","2.5.3","2.6","2.7","2.8","3.1","3.3","4.1","5.1","5.2",
 "5.3.2","5.3.3","5.3.4","5.3.5","5.4","6.1","6.2","6.3","6.4","6.4.5",
 "6.5","6.6","7.0","7.1"}

CAT_TEXT = {
 "sign": ("İşaret, fonksiyonun artıp azaldığını söyler; yanlış işaret yönü ters çevirir.",
          "الإشارة تقول هل الدالة تتزايد أو تتناقص، والخطأ يعكس الاتجاه."),
 "missing_chain_factor": ("İç hız çarpanı yoksa toplam hız eksik hesaplanır.",
          "بلا عامل سرعة الداخل تحسب السرعة الكلية ناقصة."),
 "substitution_factor": ("Yerine koyma çarpanı dengelenmezse ölçek yanlış olur.",
          "إن لم يوازن عامل التعويض كان القياس خاطئا."),
 "extra_term": ("Fazla ya da eksik terim sonucu değiştirir; her terim bir katkı taşır.",
          "الحد الزائد أو الناقص يغير النتيجة، وكل حد يحمل مساهمة."),
 "domain": ("Koşul, formülün geçerli olduğu yeri sınırlar; dışarıda anlam kaybolur.",
          "الشرط يحدد أين تصح الصيغة، وخارجه يضيع المعنى."),
 "constant": ("Sabit, çözüm ailesini temsil eder; atılırsa aile eksik kalır.",
          "الثابت يمثل عائلة الحلول، وإن أسقط نقصت العائلة."),
}

def parse_ts_strings(s):
    out, i = [], 0
    while i < len(s):
        if s[i] == "'":
            j, buf = i + 1, []
            while j < len(s):
                if s[j] == "\\" and j + 1 < len(s):
                    buf.append(s[j+1]); j += 2; continue
                if s[j] == "'": break
                buf.append(s[j]); j += 1
            out.append("".join(buf)); i = j + 1
        else:
            i += 1
    return out

def split_top(s):
    parts, depth, cur, i = [], 0, [], 0
    while i < len(s):
        c = s[i]
        if c == "'":
            j = i + 1
            while j < len(s):
                if s[j] == "\\": j += 2; continue
                if s[j] == "'": break
                j += 1
            cur.append(s[i:j+1]); i = j + 1; continue
        if c in "([{" : depth += 1
        if c in ")]}" : depth -= 1
        if c == "," and depth == 0:
            parts.append("".join(cur)); cur = []
        else:
            cur.append(c)
        i += 1
    if cur: parts.append("".join(cur))
    return parts

def lesson_seeds():
    src = (ROOT / "src/lib/lessons.ts").read_text()
    seeds = {}
    for m in re.finditer(r"\n  L\('([\d.]+)'", src):
        start = m.start() + 3  # at L
        depth, i = 0, start + 1
        while i < len(src):
            c = src[i]
            if c == "'":
                i += 1
                while i < len(src):
                    if src[i] == "\\": i += 2; continue
                    if src[i] == "'": break
                    i += 1
            elif c == "(": depth += 1
            elif c == ")":
                depth -= 1
                if depth == 0: break
            i += 1
        args = split_top(src[start+2:i])
        assert len(args) == 9, (m.group(1), len(args))
        head = [parse_ts_strings(a)[0] for a in args[:5]]
        fstrings = parse_ts_strings(args[8])
        formulas = [fstrings[k:k+3] for k in range(0, len(fstrings), 3)]
        assert all(len(f) == 3 for f in formulas), (head[0], fstrings)
        seeds[head[0]] = {"titleTr": head[1], "titleAr": head[2],
                          "whyTr": head[3], "whyAr": head[4],
                          "formulas": formulas}
    return seeds

def rule_instances():
    src = (ROOT / "src/lib/rules.ts").read_text()
    out = {}
    for m in re.finditer(r"id: '([a-z-]+)', family:", src):
        seg = src[m.start():m.start()+2600]
        insts = []
        for im in re.finditer(r"inst\('((?:\\.|[^'])*)', \[", seg):
            depth, j = 1, im.end()
            while j < len(seg) and depth:
                if seg[j] == "'":
                    j += 1
                    while j < len(seg):
                        if seg[j] == "\\": j += 2; continue
                        if seg[j] == "'": break
                        j += 1
                elif seg[j] == "[": depth += 1
                elif seg[j] == "]": depth -= 1
                j += 1
            insts.append((im.group(1), seg[im.end():j-1]))
        parsed = []
        for prompt, tiles in insts[:2]:
            parsed.append((prompt.replace("\\\\", "\\"),
                           [t.replace("\\\\", "\\")
                            for t in parse_ts_strings(tiles)]))
        out[m.group(1)] = parsed
    return out

PROMPTS = {
 "rebuild-derivation": ("Adımları doğru sırayla diz.", "رتب الخطوات بالترتيب الصحيح."),
 "boundary-produce": ("Bu biçimin geçerlilik koşulunu üret.", "أنتج شرط صحة هذه الصورة."),
 "error-repair": ("Yanlış biçimi onar: doğru biçimi üret.", "أصلح الصورة الخاطئة: أنتج الصورة الصحيحة."),
 "counterexample-build": ("Koşulun bozulduğu karşı örneği üret.", "أنتج المثال المضاد الذي ينكسر فيه الشرط."),
 "teach-back": ("Nedeni kendi sözlerinle sırayla kur.", "ابن السبب بكلماتك بالترتيب."),
 "transfer-instance": ("Aynı kuralı yeni durumda üret.", "أنتج القاعدة نفسها في وضع جديد."),
 "inverse-produce": ("Sonuçtan geriye gidip koşulu üret.", "ارجع من النتيجة وأنتج الشرط."),
 "predict-produce": ("Önce biçimi tahmin et, sonra doğru biçimi üret.", "توقع الصورة أولا ثم أنتج الصورة الصحيحة."),
}
CORE4 = ["rebuild-derivation", "boundary-produce", "error-repair",
         "counterexample-build"]

def make_checks(card, idx, transfer=None):
    kinds = [CORE4[idx % 4], CORE4[(idx + 1) % 4]]
    if card["tier"] == "deep":
        kinds.append("transfer-instance" if transfer else "teach-back")
    checks = []
    for kind in kinds:
        if kind == "rebuild-derivation":
            parts = [s["tex"] for s in card["derivation"]]
            distract = [card["misconception"]["wrongTex"],
                        card["condition"]["tex"]]
            prompt_tex = None
        elif kind == "boundary-produce":
            parts = [card["condition"]["tex"]]
            distract = [card["misconception"]["wrongTex"],
                        card["misconception"]["repairTex"]]
            prompt_tex = card["misconception"]["repairTex"]
        elif kind == "error-repair":
            parts = [card["misconception"]["repairTex"]]
            distract = [card["misconception"]["wrongTex"],
                        card["condition"]["tex"]]
            prompt_tex = card["misconception"]["wrongTex"]
        elif kind == "counterexample-build":
            parts = [card["condition"]["counterexample"]["tex"]]
            distract = [card["misconception"]["wrongTex"],
                        card["misconception"]["repairTex"]]
            prompt_tex = card["condition"]["tex"]
        elif kind == "teach-back":
            parts = [p.strip() for p in
                     re.split(r"→|->", card["rebuild"]["tr"]) if p.strip()]
            parts_ar = [p.strip() for p in
                        re.split(r"→|->", card["rebuild"]["ar"]) if p.strip()]
            if len(parts) < 2: parts = [card["rebuild"]["tr"]]
            if len(parts_ar) != len(parts): parts_ar = parts
            distract = [card["misconception"]["wrongTex"]]
            prompt_tex = card["misconception"]["repairTex"]
            checks.append({
                "id": f"{card['id']}-{kind}", "kind": kind,
                "prompt": L(*PROMPTS[kind]),
                **({"promptTex": prompt_tex} if prompt_tex else {}),
                "tiles": {"parts": parts, "partsAr": parts_ar,
                          "distractors": distract},
                "scaffold": 0})
            continue
        else:  # transfer-instance
            prompt_tex, parts = transfer
            distract = [card["misconception"]["wrongTex"],
                        card["condition"]["tex"]]
        distract = [d for d in dict.fromkeys(distract) if d not in parts]
        checks.append({
            "id": f"{card['id']}-{kind}", "kind": kind,
            "prompt": L(*PROMPTS[kind]),
            **({"promptTex": prompt_tex} if prompt_tex else {}),
            "tiles": {"parts": parts, "distractors": distract},
            "scaffold": 0 if kind != "rebuild-derivation" else 1})
    return checks


def clean_tex(tex, fallback=r"\checkmark"):
    """Language-neutral TeX: Turkish \text{} -> symbols (AR-safe)."""
    exact = {
        r"g\ x\text{'te},\ f\ g(x)\text{'te türevlenebilir}":
            r"g'(x),\ f'(g(x))\ \exists",
        r"\text{açı radyan}": r"x\ \mathrm{rad}",
        r"x\ \text{radyan},\ x\ne 0": r"x\ \mathrm{rad},\ x\ne 0",
        r"\text{üs ile ters orantılı terim eşleşmeli}":
            r"\left(1+\frac{k}{x}\right)^x",
        r"\text{iç türev çarpanı hazır olmalı}": r"f(g(x))g'(x)",
        r"\text{eksi işareti zorunlu}": r"uv-\int v\,du",
        r"f,g\ \text{türevlenebilir}": r"f',g'\ \exists",
        r"u,v\ \text{türevlenebilir}": r"u',v'\ \exists",
        r"f\ x\text{'te sürekli}": r"f\in C^0",
        r"\text{radyan},\ -1<x<1\ (\arcsin)":
            r"\mathrm{rad},\ -1<x<1",
    }
    if tex in exact:
        return exact[tex]
    repl = [
        ("tanımsız", r"\nexists"), ("çözümsüz", r"\nexists"),
        ("türevlenebilir", r"\exists'"), ("türevsiz", r"\nexists'"),
        ("sürekli", r"\in C^0"), ("radyan", r"\mathrm{rad}"),
        ("zorunlu", ""), ("veya", r"\lor"), ("yok", r"\nexists"),
        ("var", r"\exists"), ("yanlış", r"\times"),
        ("işaret değişimi", r"\Delta\mathrm{sgn}"),
        ("belirsizdir", "?"), ("belirsiz", "?"),
        ("yakınsak", r"\checkmark"), ("ıraksak", r"\times"),
        ("ve", r"\land"),
    ]
    def sub(m):
        inner = m.group(1)
        for tr, sym in repl:
            if tr in inner:
                return sym
        return ""
    out = re.sub(r"\\text\{([^}]*)\}", sub, tex)
    out = re.sub(r"\\operatorname\{([^}]*)\}", r"\\mathrm{\1}", out)
    out = out.replace("∞", r"\infty").strip(" ,:")
    out = re.sub(r"\s+", " ", out).strip()
    # A removed \text{} can leave a dangling separator (x>0\\):
    # KaTeX rejects a trailing backslash, so strip it (v2.6 fix).
    out = re.sub(r"(\\\s*)+$", "", out).strip(" ,:")
    if len(out) < 2:
        return fallback
    return out

def clean_card_tex(card):
    card["condition"]["tex"] = clean_tex(card["condition"]["tex"])
    ce = card["condition"]["counterexample"]
    ce["tex"] = clean_tex(ce["tex"], r"\times")
    misc = card["misconception"]
    misc["wrongTex"] = clean_tex(misc["wrongTex"], r"\times")
    misc["repairTex"] = clean_tex(misc["repairTex"], r"\checkmark")
    if misc["wrongTex"] == misc["repairTex"]:
        misc["wrongTex"] += r"\ \times"
        misc["repairTex"] += r"\ \checkmark"
    if ce["tex"] == card["condition"]["tex"]:
        ce["tex"] += r"\ \times"
    for step_ in card["derivation"]:
        step_["tex"] = clean_tex(step_["tex"], misc["repairTex"])
    return card

def main():
    seeds, instances = lesson_seeds(), rule_instances()
    cards = []
    for idx, r in enumerate(RULES):
        (rid, visual, intuition, deriv, geometry, cond_tex, cond_why,
         counter_tex, breaks, category, wrong, tempting, repair_tex,
         repair, rebuild, exam, verify, numeric) = r
        card = {
            "id": rid, "kind": "rule", "tier": "deep",
            "intuition": L(*intuition),
            "derivation": [step(t, a, b) for t, a, b in deriv],
            "geometry": L(*geometry),
            "visual": {"kind": visual},
            "condition": {"tex": cond_tex, "rationale": L(*cond_why),
                "counterexample": {"tex": counter_tex,
                                   "breaks": L(*breaks)}},
            "misconception": {"category": category, "wrongTex": wrong,
                "tempting": L(*tempting), "repairTex": repair_tex,
                "repair": L(*repair)},
            "rebuild": L(*rebuild), "examCue": L(*exam),
            "verify": verify + ([{"kind": "numeric-diff",
                "lhs": numeric[0], "rhs": numeric[1],
                "at": numeric[2]}] if numeric else []),
        }
        clean_card_tex(card)
        transfer = None
        if len(instances.get(rid, [])) > 1:
            transfer = instances[rid][1]
        card["checks"] = make_checks(card, idx, transfer)
        cards.append(card)
    for idx, les in enumerate(LESSONS):
        (lid, visual, intuition, cond_tex, counter_tex, wrong,
         repair_tex, rebuild, exam, numeric, category) = les
        seed = seeds[lid]
        tier = "deep" if lid in FLAGSHIP else "lite"
        nsteps = 3 if tier == "deep" else 2
        deriv = [step(f[0], f[1], f[2])
                 for f in seed["formulas"][:nsteps]]
        while len(deriv) < (3 if tier == "deep" else 2):
            deriv.append(step(cond_tex,
                "Koşul, formülün sınırını çizer.",
                "الشرط يرسم حد الصيغة."))
        cat_tr, cat_ar = CAT_TEXT[category]
        card = {
            "id": lid, "kind": "lesson", "tier": tier,
            "intuition": L(*intuition),
            "derivation": deriv,
            "geometry": L(seed["whyTr"], seed["whyAr"]),
            "visual": {"kind": visual},
            "condition": {"tex": cond_tex,
                "rationale": L(cat_tr, cat_ar),
                "counterexample": {"tex": counter_tex, "breaks": L(
                    "Karşı örnekte koşul bozulur; formülü körü körüne uygulama.",
                    "في المثال المضاد ينكسر الشرط، فلا تطبق الصيغة عمياء.")}},
            "misconception": {"category": category, "wrongTex": wrong,
                "tempting": L("Koşulu ya da işareti atlamak daha hızlı görünür.",
                              "إسقاط الشرط أو الإشارة يبدو أسرع."),
                "repairTex": repair_tex,
                "repair": L("Önce koşulu kontrol et, sonra doğru biçimi yaz.",
                            "تحقق من الشرط أولا ثم اكتب الصورة الصحيحة.")},
            "rebuild": L(*rebuild), "examCue": L(*exam),
            "verify": ([{"kind": "numeric-diff", "lhs": numeric[0],
                         "rhs": numeric[1], "at": numeric[2]}]
                       if numeric else
                       [{"kind": "definition",
                         "note": "definition-or-named-theorem"}]),
        }
        clean_card_tex(card)
        card["checks"] = make_checks(card, idx + 1)
        cards.append(card)
    assert len(cards) == 108, len(cards)
    assert len({c["id"] for c in cards}) == 108
    data = {"version": 1, "cards": cards}
    text = json.dumps(data, ensure_ascii=False, indent=1,
                      sort_keys=False) + "\n"
    out = ROOT / "src/data/why_v1.json"
    out.write_text(text)
    digest = hashlib.sha256(text.encode()).hexdigest()
    (ROOT / "src/data/why_v1.sha256").write_text(digest + "  why_v1.json\n")
    from collections import Counter
    print("cards", len(cards), Counter(c["tier"] for c in cards),
          Counter(c["kind"] for c in cards))
    print("checks", sum(len(c["checks"]) for c in cards),
          Counter(ch["kind"] for c in cards for ch in c["checks"]))
    print("bytes", len(text.encode()), "sha256", digest[:16])

if __name__ == "__main__":
    main()
