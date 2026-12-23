/**
 * v2.4 Training Lessons — the FULL MAT111 curriculum, basic → last,
 * no exceptions: 77 lessons = 73 numbered sections + 4 chapter intros
 * (2.0, 3.0, 4.0, 7.0) across 7 chapters, in PDF order.
 *
 * Every lesson carries an authored teach card (why + 1–3 key formulas
 * with conditions), so no lesson is ever empty. `ruleIds`/`problemIds`
 * map to real Chain-Reaction rules / bank problems where they exist;
 * coverage is DERIVED from those mappings (never hand-claimed):
 *   full       — rules and problems both mapped
 *   partial    — one of the two mapped
 *   teach-only — teach card only; drills still to be authored
 * Section titles for subsections the audit listed by number only are
 * the standard topic titles for that slot in the sequence.
 */
import { PROBLEMS } from './bank';
import { masteryFraction, type RuleProgress } from './chain';
import { RULE_BY_ID } from './rules';
import { TOPICS } from './types';

export interface LessonFormula {
  tex: string;
  noteTr: string;
  noteAr: string;
}

export type LessonCoverage = 'full' | 'partial' | 'teach-only';

export interface Lesson {
  /** Curriculum number, e.g. '1.1', '2.3.4', '7.1'. */
  id: string;
  chapter: number;
  /** 0-based position in the full 77-lesson sequence. */
  order: number;
  titleTr: string;
  titleAr: string;
  /** One-line teach summary: why this lesson matters. */
  whyTr: string;
  whyAr: string;
  /** TOPICS id this lesson feeds, or null when no topic exists yet. */
  topicId: string | null;
  ruleIds: string[];
  problemIds: string[];
  formulas: LessonFormula[];
}

export interface LessonChapter {
  n: number;
  titleTr: string;
  titleAr: string;
}

export const LESSON_CHAPTERS: LessonChapter[] = [
  { n: 1, titleTr: 'Temel Kavramlar', titleAr: 'المفاهيم الأساسية' },
  { n: 2, titleTr: 'Fonksiyonlar', titleAr: 'الدوال' },
  { n: 3, titleTr: 'Limit', titleAr: 'النهايات' },
  { n: 4, titleTr: 'Süreklilik', titleAr: 'الاتصال' },
  { n: 5, titleTr: 'Türev', titleAr: 'المشتقة' },
  { n: 6, titleTr: 'Türevin Uygulamaları', titleAr: 'تطبيقات المشتقة' },
  { n: 7, titleTr: 'Eğri Çizimleri', titleAr: 'رسم المنحنيات' },
];

type FormulaTuple = [tex: string, noteTr: string, noteAr: string];

function L(
  id: string,
  titleTr: string, titleAr: string,
  whyTr: string, whyAr: string,
  topicId: string | null,
  ruleIds: string[],
  problemIds: string[],
  formulas: FormulaTuple[],
): Lesson {
  return {
    id,
    chapter: Number(id.split('.')[0]),
    order: -1, // assigned below, once the full sequence exists
    titleTr, titleAr, whyTr, whyAr, topicId, ruleIds, problemIds,
    formulas: formulas.map(([tex, noteTr, noteAr]) => ({ tex, noteTr, noteAr })),
  };
}

const PRE = 'preliminaries';
const FUN = 'functions';
const LIM = 'limits';
const CON = 'continuity';
const DDEF = 'derivative-definition';
const DRULE = 'derivative-rules';
const IMP = 'implicit-parametric';
const LHOP = 'lhopital';
const EXT = 'extrema-optimization';
const CURVE = 'curve-sketching';

export const LESSONS: Lesson[] = [
  // ============ 1. Temel Kavramlar (13) ============
  L('1.1', 'Kümeler', 'المجموعات',
    'Her şey küme diliyle yazılır: tanım kümesi, çözüm kümesi, aralık.',
    'كل شيء يكتب بلغة المجموعات: مجال التعريف ومجموعة الحل والمجال العددي.',
    PRE, [], [],
    [
      ['A\\subseteq B \\iff \\forall x\\,(x\\in A \\Rightarrow x\\in B)',
        'Alt küme: A nın her elemanı B dedir.', 'المجموعة الجزئية: كل عنصر في A موجود في B.'],
      ['|A\\cup B| = |A| + |B| - |A\\cap B|',
        'Birleşimde kesişim iki kez sayılır, bir kez çıkarılır.',
        'في الاتحاد يحسب التقاطع مرتين فيطرح مرة واحدة.'],
      ['A\\setminus B = \\{x : x\\in A,\\ x\\notin B\\}',
        'Fark: A da olup B de olmayanlar.', 'الفرق: ما في A وليس في B.'],
    ]),
  L('1.1.1', 'Kartezyen Çarpım', 'الجداء الديكارتي',
    'Sıralı ikililer fonksiyon grafiğinin ve koordinat düzleminin temelidir.',
    'الأزواج المرتبة هي أساس رسم الدالة والمستوى الإحداثي.',
    PRE, [], [],
    [
      ['A\\times B = \\{(a,b) : a\\in A,\\ b\\in B\\}',
        'İlk bileşen A dan, ikinci B den; sıra önemlidir.',
        'المركبة الأولى من A والثانية من B، والترتيب مهم.'],
      ['|A\\times B| = |A|\\cdot|B|',
        'Sonlu kümelerde eleman sayısı çarpılır (biri boşsa sonuç boştur).',
        'في المجموعات المنتهية يضرب عدد العناصر، وإذا كانت إحداهما خالية فالناتج خال.'],
      ['(a,b) = (c,d) \\iff a = c \\ \\text{ve}\\ b = d',
        'Sıralı ikili eşitliği bileşen bileşen olur.',
        'تساوي الزوجين المرتبين يكون مركبة بمركبة.'],
    ]),
  L('1.1.2', 'Kuvvet Kümesi', 'مجموعة القوى',
    'Bir kümenin bütün alt kümeleri; sayma ve alt küme sorularının anahtarı.',
    'جميع المجموعات الجزئية لمجموعة ما، وهي مفتاح مسائل العد.',
    PRE, [], [],
    [
      ['\\mathcal{P}(A) = \\{B : B\\subseteq A\\}',
        'Boş küme ve A nın kendisi her zaman içindedir.',
        'المجموعة الخالية وA نفسها موجودتان دائما.'],
      ['|\\mathcal{P}(A)| = 2^{|A|}',
        'Her eleman için iki seçim: alt kümede var ya da yok.',
        'لكل عنصر خياران: موجود في المجموعة الجزئية أو غير موجود.'],
    ]),
  L('1.2', 'Sayı Kümeleri', 'مجموعات الأعداد',
    'Hangi sayılarla çalıştığını bilmek tanım kümesi hatalarını önler.',
    'معرفة الأعداد التي تعمل بها تمنع أخطاء مجال التعريف.',
    PRE, [], [],
    [
      ['\\mathbb{N}\\subset\\mathbb{Z}\\subset\\mathbb{Q}\\subset\\mathbb{R}',
        'Doğal ⊂ tam ⊂ rasyonel ⊂ gerçek sayılar.',
        'الطبيعية داخل الصحيحة داخل النسبية داخل الحقيقية.'],
      ['\\mathbb{Q} = \\left\\{\\frac{p}{q} : p,q\\in\\mathbb{Z},\\ q\\ne 0\\right\\}',
        'Payda sıfır olamaz; irrasyoneller Q da değildir.',
        'لا يجوز أن يكون المقام صفرا، والأعداد غير النسبية ليست في Q.'],
    ]),
  L('1.3', 'Aralıklar', 'المجالات العددية',
    'Eşitsizlik çözümleri ve tanım kümeleri aralık diliyle yazılır.',
    'حلول المتباينات ومجالات التعريف تكتب بلغة المجالات.',
    PRE, [], [],
    [
      ['[a,b] = \\{x : a\\le x\\le b\\},\\quad (a,b) = \\{x : a< x< b\\}',
        'Köşeli parantez ucu dahil eder, yuvarlak parantez etmez.',
        'القوس المربع يشمل الطرف، والقوس المستدير لا يشمله.'],
      ['|x-a| < r \\iff x\\in(a-r,\\ a+r),\\quad r>0',
        'Mutlak değer aralığı: a ya uzaklığı r den küçük noktalar.',
        'مجال القيمة المطلقة: النقاط التي بعدها عن a أصغر من r.'],
    ]),
  L('1.4', 'Özdeşlikler', 'المتطابقات',
    'Çarpanlara ayırma ve sadeleştirme her limit/türev sorusunda gerekir.',
    'التحليل إلى عوامل والتبسيط لازمان في كل مسألة نهاية أو مشتقة.',
    PRE, [], ['mat1-preliminaries-04', 'mat1-preliminaries-06'],
    [
      ['a^2-b^2 = (a-b)(a+b),\\quad (a\\pm b)^2 = a^2\\pm 2ab + b^2',
        'İki kare farkı ve tam kare: en çok kullanılan iki özdeşlik.',
        'فرق المربعين والمربع الكامل: أكثر متطابقتين استعمالا.'],
      ['a^3\\pm b^3 = (a\\pm b)(a^2\\mp ab + b^2)',
        'Küp toplamı/farkı; işaretler zıt gider.',
        'مجموع المكعبين وفرقهما، والإشارات تتعاكس.'],
      ['\\frac{x^2-1}{x-1} = x+1,\\quad x\\ne 1',
        'Sadeleştirme koşulludur: x=1 de sol taraf tanımsızdır.',
        'التبسيط مشروط: الطرف الأيسر غير معرف عند x=1.'],
    ]),
  L('1.5', 'Denklemler', 'المعادلات',
    'Kök bulma; kritik nokta ve kesişim sorularının çekirdeği.',
    'إيجاد الجذور هو قلب مسائل النقاط الحرجة والتقاطع.',
    PRE, [], ['mat1-preliminaries-05', 'mat1-preliminaries-08'],
    [
      ['2^{x+1} = 32 \\Rightarrow x+1 = 5 \\Rightarrow x = 4',
        'Üstel denklemde tabanları eşitle, üsleri eşitle.',
        'في المعادلة الأسية وحد الأساس ثم ساو الأسس.'],
      ['\\log_2(x-1) = 3 \\Rightarrow x-1 = 2^3,\\quad x>1',
        'Logaritmada önce tanım koşulu: argüman pozitif olmalı.',
        'في اللوغاريتم شرط التعريف أولا: يجب أن يكون المدخل موجبا.'],
    ]),
  L('1.5.1', 'Birinci Dereceden Denklemler', 'معادلات الدرجة الأولى',
    'Doğru denklemi ve teğet soruları buradan geçer.',
    'معادلة المستقيم ومسائل المماس تمر من هنا.',
    PRE, [], [],
    [
      ['ax + b = 0 \\Rightarrow x = -\\frac{b}{a},\\quad a\\ne 0',
        'a=0 ise ya çözüm yok (b≠0) ya sonsuz çözüm (b=0).',
        'إذا كان a=0 فإما لا حل إذا كان b≠0 أو حلول لا نهائية إذا كان b=0.'],
      ['y - y_0 = m(x - x_0)',
        'Noktası ve eğimi bilinen doğru; teğet denkleminin iskeleti.',
        'المستقيم المعلومة نقطته وميله، وهو هيكل معادلة المماس.'],
    ]),
  L('1.5.2', 'İkinci Dereceden Denklemler', 'معادلات الدرجة الثانية',
    'Diskriminant kök sayısını söyler; parabol ve ekstremumda şart.',
    'المميز يحدد عدد الجذور، وهو ضروري في القطع المكافئ والقيم القصوى.',
    PRE, [], ['mat1-preliminaries-01'],
    [
      ['ax^2+bx+c=0 \\Rightarrow x = \\frac{-b\\pm\\sqrt{\\Delta}}{2a},\\quad \\Delta = b^2-4ac,\\ a\\ne 0',
        'Δ>0 iki kök, Δ=0 çift kök, Δ<0 gerçek kök yok.',
        'إذا كان Δ>0 جذران، وإذا كان Δ=0 جذر مضاعف، وإذا كان Δ<0 لا جذر حقيقي.'],
      ['x_1 + x_2 = -\\frac{b}{a},\\quad x_1 x_2 = \\frac{c}{a}',
        'Vieta: kökler toplamı ve çarpımı katsayılardan okunur.',
        'علاقتا فييتا: مجموع الجذرين وجداؤهما يقرآن من المعاملات.'],
    ]),
  L('1.5.3', 'Mutlak Değerli ve Köklü Denklemler', 'معادلات القيمة المطلقة والجذور',
    'Kritik nokta bulurken ve uzaklık sorularında karşına çıkar.',
    'تظهر عند إيجاد النقاط الحرجة وفي مسائل المسافة.',
    PRE, [], ['mat1-preliminaries-03'],
    [
      ['|x-a| = r \\Rightarrow x = a\\pm r,\\quad r\\ge 0',
        'r<0 ise çözüm yok; mutlak değer negatif olamaz.',
        'إذا كان r<0 فلا حل، لأن القيمة المطلقة لا تكون سالبة.'],
      ['\\sqrt{x} = a \\Rightarrow x = a^2,\\quad a\\ge 0,\\ x\\ge 0',
        'Kare almadan önce iki tarafın da işaretini kontrol et.',
        'قبل التربيع تحقق من إشارة الطرفين.'],
      ['|x| = \\begin{cases} x, & x\\ge 0 \\\\ -x, & x<0 \\end{cases}',
        'Mutlak değerin tanımı: işaret durumlarına ayır.',
        'تعريف القيمة المطلقة: قسم بحسب حالات الإشارة.'],
    ]),
  L('1.6', 'Eşitsizlikler', 'المتباينات',
    'Artan-azalan aralıkları ve tanım kümeleri eşitsizlik çözümüdür.',
    'مجالات التزايد والتناقص ومجالات التعريف هي حلول متباينات.',
    PRE, [], [],
    [
      ['a < b,\\ c<0 \\Rightarrow ac > bc',
        'Negatif sayıyla çarpınca eşitsizlik yön değiştirir.',
        'عند الضرب في عدد سالب تنعكس جهة المتباينة.'],
      ['0 < a < b \\Rightarrow \\frac{1}{a} > \\frac{1}{b}',
        'Ters alma yalnızca aynı işaretli sayılarda yön değiştirir.',
        'أخذ المقلوب يعكس الجهة فقط عند اتفاق الإشارة.'],
    ]),
  L('1.6.1', 'Birinci ve İkinci Dereceden Eşitsizlikler', 'متباينات الدرجتين الأولى والثانية',
    'İşaret tablosu: türev işaret incelemesinin aynısı.',
    'جدول الإشارة: وهو نفسه فحص إشارة المشتقة.',
    PRE, [], ['mat1-preliminaries-02', 'mat1-preliminaries-07'],
    [
      ['x^2-5x+6 > 0 \\iff x\\in(-\\infty,2)\\cup(3,\\infty)',
        'Kökler dışında parabol pozitif (baş katsayı pozitifse).',
        'خارج الجذرين يكون القطع المكافئ موجبا إذا كان المعامل القائد موجبا.'],
      ['\\frac{x-1}{x+2} \\le 0 \\iff x\\in(-2,1]',
        'Payda kökü (-2) asla dahil edilmez, pay kökü (1) edilir.',
        'جذر المقام لا يشمل أبدا، وجذر البسط يشمل.'],
    ]),
  L('1.6.2', 'Mutlak Değerli Eşitsizlikler', 'متباينات القيمة المطلقة',
    'Limit tanımındaki |x-a|<δ dili buradan gelir.',
    'لغة القيمة المطلقة في تعريف النهاية تأتي من هنا.',
    PRE, [], ['mat1-preliminaries-09'],
    [
      ['|x-a| \\le r \\iff a-r \\le x \\le a+r,\\quad r\\ge 0',
        'Küçük eşit: kapalı aralık. r<0 ise çözüm boş küme.',
        'أصغر أو يساوي يعني مجالا مغلقا، وإذا كان r<0 فالحل خال.'],
      ['|x-a| > r \\iff x < a-r \\ \\text{veya}\\ x > a+r,\\quad r\\ge 0',
        'Büyük: aralığın dışı, iki ışın birleşimi.',
        'أكبر يعني خارج المجال: اتحاد شعاعين.'],
      ['|a+b| \\le |a| + |b|',
        'Üçgen eşitsizliği; limit ispatlarının temel aracı.',
        'متباينة المثلث، وهي أداة براهين النهايات الأساسية.'],
    ]),

  // ============ 2. Fonksiyonlar (28) ============
  L('2.0', 'Fonksiyon Kavramına Giriş', 'مدخل إلى مفهوم الدالة',
    'Fonksiyon, her girdiye tek çıktı veren kuraldır; bütün ders bunun üstüne kurulu.',
    'الدالة قاعدة تعطي لكل مدخل مخرجا واحدا، والدرس كله مبني عليها.',
    FUN, [], [],
    [
      ['f: A\\to B,\\quad x\\mapsto f(x)',
        'A tanım kümesi, B değer kümesi; her x in tek görüntüsü var.',
        'A مجال التعريف وB مجموعة الوصول، ولكل x صورة واحدة.'],
      ['f(a) \\ \\text{bir sayıdır;}\\ f \\ \\text{ise kuralın kendisidir}',
        'f ile f(a) yı karıştırma: biri kural, biri değer.',
        'لا تخلط بين f وf(a): الأولى القاعدة والثانية قيمة.'],
    ]),
  L('2.1', 'Tanım ve Görüntü Kümesi', 'مجال التعريف ومجموعة الصور',
    'Tanım kümesi hatası sınavın en ucuz puan kaybıdır.',
    'خطأ مجال التعريف هو أرخص خسارة للنقاط في الامتحان.',
    FUN, [], ['mat1-functions-01', 'mat1-functions-09'],
    [
      ['f(x)=\\sqrt{x-2} \\Rightarrow \\text{Tanım} = [2,\\infty)',
        'Kök içi negatif olamaz: x-2≥0.',
        'ما تحت الجذر لا يكون سالبا: x-2≥0.'],
      ['f(x)=\\ln(2x-4) \\Rightarrow x>2',
        'Logaritma argümanı kesin pozitif olmalı.',
        'يجب أن يكون مدخل اللوغاريتم موجبا تماما.'],
      ['\\text{Görüntü} = \\{f(x) : x\\in\\text{Tanım}\\}',
        'Görüntü kümesi, gerçekten alınan değerlerdir.',
        'مجموعة الصور هي القيم المأخوذة فعلا.'],
    ]),
  L('2.2', 'Fonksiyon Grafiği ve Dikey Doğru Testi', 'رسم الدالة واختبار المستقيم العمودي',
    'Grafik okumak limit ve sürekliliği gözle görmektir.',
    'قراءة الرسم هي رؤية النهاية والاتصال بالعين.',
    FUN, [], [],
    [
      ['\\text{Grafik} = \\{(x,f(x)) : x\\in\\text{Tanım}\\}',
        'Her x tek nokta verir; dikey doğru grafiği en çok bir kez keser.',
        'كل x يعطي نقطة واحدة، والمستقيم العمودي يقطع الرسم مرة على الأكثر.'],
      ['f(x)=0 \\iff x \\ \\text{x-ekseni kesişimi (kök)}',
        'Kökler grafiğin x eksenini kestiği yerlerdir.',
        'الجذور هي نقاط تقاطع الرسم مع محور x.'],
    ]),
  L('2.3', 'Özel Fonksiyonlar', 'الدوال الخاصة',
    'Tanıdık şekiller: grafiği görür görmez tanımak hız kazandırır.',
    'أشكال مألوفة: التعرف على الرسم فورا يكسبك السرعة.',
    FUN, [], [],
    [
      ['f(x)=c,\\quad f(x)=x,\\quad f(x)=|x|,\\quad f(x)=x^2',
        'Sabit, birim, mutlak değer, parabol: dört temel şekil.',
        'الثابتة والمطابقة والقيمة المطلقة والقطع المكافئ: أربعة أشكال أساسية.'],
    ]),
  L('2.3.1', 'Sabit ve Birim Fonksiyon', 'الدالة الثابتة ودالة المطابقة',
    'Türevi sıfır ve bir olan iki uç örnek; bileşkede etkisiz eleman birimdir.',
    'مثالان حديان مشتقتهما صفر وواحد، والمطابقة هي العنصر المحايد في التركيب.',
    FUN, [], [],
    [
      ['f(x)=c \\Rightarrow f\'(x)=0',
        'Sabit fonksiyon değişmez, türevi sıfırdır.',
        'الدالة الثابتة لا تتغير فمشتقتها صفر.'],
      ['I(x)=x,\\quad (f\\circ I)(x) = (I\\circ f)(x) = f(x)',
        'Birim fonksiyon bileşkede etkisizdir.',
        'دالة المطابقة محايدة في التركيب.'],
    ]),
  L('2.3.2', 'Doğrusal ve Kuadratik Fonksiyon', 'الدالة الخطية والدالة التربيعية',
    'Doğru ve parabol: teğet ve ekstremumun ilk modelleri.',
    'المستقيم والقطع المكافئ: أول نموذجين للمماس والقيم القصوى.',
    FUN, [], [],
    [
      ['f(x)=mx+n,\\quad m = \\frac{f(x_2)-f(x_1)}{x_2-x_1}',
        'Eğim, değişim oranının kendisidir.',
        'الميل هو معدل التغير نفسه.'],
      ['f(x)=ax^2+bx+c,\\quad x_{\\text{tepe}} = -\\frac{b}{2a},\\ a\\ne 0',
        'Tepe noktası: a>0 minimum, a<0 maksimum.',
        'نقطة الرأس: قيمة صغرى إذا كان a>0 وكبرى إذا كان a<0.'],
    ]),
  L('2.3.3', 'Mutlak Değer Fonksiyonu', 'دالة القيمة المطلقة',
    'Köşeli grafik: türevin olmadığı noktanın klasik örneği.',
    'رسم ذو زاوية: المثال الكلاسيكي لنقطة لا مشتقة عندها.',
    FUN, [], [],
    [
      ['f(x)=|x|,\\quad f\'(x) = \\begin{cases} 1, & x>0 \\\\ -1, & x<0 \\end{cases}',
        'x=0 da sol ve sağ türev farklı: türev yok, ama sürekli.',
        'عند x=0 تختلف المشتقة اليسرى عن اليمنى فلا مشتقة، لكن الدالة متصلة.'],
      ['|x-a| \\ \\text{grafiği: köşe noktası } (a,0)',
        'Öteleme köşeyi a ya taşır.',
        'الإزاحة تنقل الزاوية إلى a.'],
    ]),
  L('2.3.4', 'Tam Değer ve İşaret Fonksiyonları', 'دالتا الجزء الصحيح والإشارة',
    'Basamak grafikleri süreksizlik türlerini öğretir.',
    'الرسوم الدرجية تعلم أنواع عدم الاتصال.',
    FUN, [], ['mat1-functions-06'],
    [
      ['\\lfloor x\\rfloor = \\text{x den büyük olmayan en büyük tam sayı}',
        'Örnek: ⌊2.7⌋=2, ⌊-1.2⌋=-2 (aşağı yuvarlar).',
        'مثال: الجزء الصحيح ل2.7 هو 2 ول-1.2 هو -2، أي التقريب نحو الأسفل.'],
      ['\\operatorname{sgn}(x) = \\begin{cases} 1, & x>0 \\\\ 0, & x=0 \\\\ -1, & x<0 \\end{cases}',
        'İşaret fonksiyonu; x=0 da sıçrama süreksizliği var.',
        'دالة الإشارة، وعند x=0 عدم اتصال قفزي.'],
    ]),
  L('2.3.5', 'Parçalı Fonksiyon', 'الدالة المعرفة على فترات',
    'Süreklilik ve türev sorularının vazgeçilmez kurgusu.',
    'البناء الذي لا غنى عنه في مسائل الاتصال والمشتقة.',
    FUN, [], ['mat1-functions-05'],
    [
      ['f(x) = \\begin{cases} x^2, & x<1 \\\\ 2x+1, & x\\ge 1 \\end{cases} \\Rightarrow f(2)=5',
        'Önce x in hangi parçada olduğuna bak, sonra o formülü kullan.',
        'انظر أولا في أي فترة يقع x ثم استعمل صيغتها.'],
      ['\\lim_{x\\to a^-} f(x) \\ \\text{ve}\\ \\lim_{x\\to a^+} f(x) \\ \\text{ayrı parçalardan hesaplanır}',
        'Birleşim noktasında sol ve sağ limit farklı formüllerden gelir.',
        'عند نقطة الالتحام تحسب النهايتان اليسرى واليمنى من صيغتين مختلفتين.'],
    ]),
  L('2.3.6', 'Çift ve Tek Fonksiyonlar', 'الدوال الزوجية والفردية',
    'Simetri, grafik çiziminde işin yarısını bitirir.',
    'التناظر ينهي نصف عمل رسم المنحنى.',
    FUN, [], ['mat1-functions-03'],
    [
      ['f(-x) = f(x) \\Rightarrow \\text{çift (y-ekseni simetrisi)}',
        'Tanım kümesi simetrik olmalı; örn. x⁴-2x² çifttir.',
        'يجب أن يكون المجال متناظرا، ومثال ذلك x⁴-2x² دالة زوجية.'],
      ['f(-x) = -f(x) \\Rightarrow \\text{tek (orijin simetrisi)}',
        'Örn. x³, sin x, tan x tektir.',
        'أمثلة الدوال الفردية: x³ وsin x وtan x.'],
    ]),
  L('2.3.7', 'Periyodik Fonksiyonlar', 'الدوال الدورية',
    'Trig fonksiyonların tekrarı; periyot grafikte ve limitte işe yarar.',
    'تكرار الدوال المثلثية، والدور يفيد في الرسم والنهاية.',
    FUN, [], [],
    [
      ['f(x+T) = f(x)\\ \\forall x,\\quad T>0 \\ \\text{en küçük periyot}',
        'sin ve cos periyodu 2π, tan periyodu π dir.',
        'دور sin وcos هو 2π، ودور tan هو π.'],
      ['\\sin(x+2\\pi) = \\sin x,\\quad \\tan(x+\\pi) = \\tan x',
        'Periyot kadar kaydırma değeri değiştirmez.',
        'الإزاحة بمقدار الدور لا تغير القيمة.'],
    ]),
  L('2.3.8', 'Polinom ve Rasyonel Fonksiyonlar', 'دوال كثيرات الحدود والدوال النسبية',
    'Asimptot ve eğri çiziminin ana malzemesi.',
    'المادة الأساسية في الخطوط المقاربة ورسم المنحنيات.',
    FUN, [], [],
    [
      ['P(x) = a_nx^n + \\cdots + a_0,\\quad a_n\\ne 0 \\Rightarrow \\text{derece } n',
        'Polinom her yerde tanımlı ve süreklidir.',
        'كثيرة الحدود معرفة ومتصلة في كل مكان.'],
      ['R(x) = \\frac{P(x)}{Q(x)},\\quad Q(x)\\ne 0',
        'Paydanın kökleri tanım dışıdır; çoğu düşey asimptottur.',
        'جذور المقام خارج المجال، وأكثرها خطوط مقاربة عمودية.'],
    ]),
  L('2.3.9', 'Köklü Fonksiyonlar', 'الدوال الجذرية',
    'Tanım kümesi ve türevde zincir kuralı pratiği.',
    'مجال التعريف وتدريب على قاعدة السلسلة في الاشتقاق.',
    FUN, [], [],
    [
      ['f(x) = \\sqrt{g(x)} \\Rightarrow g(x)\\ge 0',
        'Çift dereceli kök içi negatif olamaz; tek dereceli kök her yerde tanımlı.',
        'ما تحت الجذر الزوجي لا يكون سالبا، والجذر الفردي معرف في كل مكان.'],
      ['\\frac{d}{dx}\\sqrt{x} = \\frac{1}{2\\sqrt{x}},\\quad x>0',
        'x=0 da türev yok (düşey teğet).',
        'لا مشتقة عند x=0 لأن المماس عمودي.'],
    ]),

  L('2.4', 'Fonksiyonlarda İşlemler', 'العمليات على الدوال',
    'Toplam, çarpım, bileşke: karmaşık fonksiyonlar bunlarla kurulur.',
    'الجمع والجداء والتركيب: بها تبنى الدوال المعقدة.',
    FUN, [], [],
    [
      ['(f+g)(x) = f(x)+g(x),\\quad (fg)(x) = f(x)g(x)',
        'Tanım kümesi, iki tanım kümesinin kesişimidir.',
        'مجال التعريف هو تقاطع مجالي الدالتين.'],
    ]),
  L('2.4.1', 'Toplama ve Çıkarma', 'جمع الدوال وطرحها',
    'Türevde toplam kuralının zemini.',
    'أساس قاعدة اشتقاق المجموع.',
    FUN, [], [],
    [
      ['(f\\pm g)(x) = f(x)\\pm g(x),\\quad \\text{Tanım} = D_f\\cap D_g',
        'İki fonksiyon da tanımlı olmalı.',
        'يجب أن تكون الدالتان معرفتين معا.'],
      ['(f\\pm g)\' = f\'\\pm g\'',
        'İkisi de türevlenebilirse toplamın türevi türevler toplamıdır.',
        'إذا كانتا قابلتين للاشتقاق فمشتقة المجموع مجموع المشتقتين.'],
    ]),
  L('2.4.2', 'Çarpma ve Bölme', 'ضرب الدوال وقسمتها',
    'Çarpım ve bölüm türev kurallarının hazırlığı.',
    'تمهيد لقاعدتي اشتقاق الجداء والقسمة.',
    FUN, [], [],
    [
      ['\\left(\\frac{f}{g}\\right)(x) = \\frac{f(x)}{g(x)},\\quad g(x)\\ne 0',
        'Bölümde paydanın sıfırları tanım dışıdır.',
        'في القسمة أصفار المقام خارج المجال.'],
      ['(fg)\' = f\'g + fg\',\\quad \\left(\\frac{f}{g}\\right)\' = \\frac{f\'g - fg\'}{g^2}',
        'Çarpım/bölüm türevi, fonksiyon türevinden ayrı kurallardır.',
        'اشتقاق الجداء والقسمة قاعدتان مستقلتان عن تعريف الدالة.'],
    ]),
  L('2.4.3', 'Öteleme ve Ölçekleme (Grafik Dönüşümleri)', 'الإزاحة والتحجيم: تحويلات الرسم',
    'Grafikte kaydırma ve esnetme; asimptot yerini okumayı sağlar.',
    'إزاحة الرسم وتمديده، وتمكن من قراءة موضع الخط المقارب.',
    FUN, [], [],
    [
      ['y = f(x-a) \\Rightarrow \\text{grafik } a \\text{ kadar sağa}',
        'İçeride eksi, grafikte sağa kaydırır (a>0 ise).',
        'الناقص في الداخل يزيح الرسم إلى اليمين إذا كان a>0.'],
      ['y = f(x) + b \\Rightarrow \\text{grafik } b \\text{ kadar yukarı}',
        'Dışarıda artı, grafikte yukarı kaydırır.',
        'الزائد في الخارج يزيح الرسم إلى الأعلى.'],
      ['y = -f(x) \\ \\text{x-ekseni},\\quad y = f(-x) \\ \\text{y-ekseni yansıması}',
        'Eksi içeride mi dışarıda mı: yansıma eksenini o belirler.',
        'موضع الناقص في الداخل أو الخارج يحدد محور الانعكاس.'],
    ]),
  L('2.4.4', 'Bileşke Fonksiyon', 'تركيب الدوال',
    'Zincir kuralı bileşkenin türevidir; iç-dış ayrımı şarttır.',
    'قاعدة السلسلة هي مشتقة التركيب، وتمييز الداخل من الخارج ضروري.',
    FUN, [], ['mat1-functions-02', 'mat1-functions-08'],
    [
      ['(f\\circ g)(x) = f(g(x)),\\quad g(x)\\in D_f',
        'Önce iç fonksiyon g, sonra dış fonksiyon f uygulanır.',
        'تطبق الدالة الداخلية g أولا ثم الخارجية f.'],
      ['f\\circ g \\ne g\\circ f \\ \\text{(genelde)}',
        'Bileşke değişmeli değildir; sıra sonucu değiştirir.',
        'التركيب ليس تبديليا، فالترتيب يغير النتيجة.'],
    ]),
  L('2.5', 'Birebir, Örten ve Ters Fonksiyon', 'الدالة المتباينة والشاملة والعكسية',
    'Ters fonksiyonun varlığı birebirliğe bağlıdır.',
    'وجود الدالة العكسية يتوقف على التباين.',
    FUN, [], [],
    [
      ['f \\ \\text{birebir} \\iff f(x_1)=f(x_2) \\Rightarrow x_1=x_2',
        'Farklı girdiler farklı çıktılar verir; yatay doğru testi.',
        'المدخلات المختلفة تعطي مخرجات مختلفة، وهو اختبار المستقيم الأفقي.'],
      ['f \\ \\text{örten} \\iff \\text{Görüntü} = \\text{değer kümesi}',
        'Değer kümesinin her elemanı gerçekten alınır.',
        'كل عنصر في مجموعة الوصول يؤخذ فعلا.'],
    ]),
  L('2.5.1', 'Birebir Fonksiyon', 'الدالة المتباينة',
    'Kesin artan/azalan fonksiyonlar birebirdir; tersleri vardır.',
    'الدوال المتزايدة أو المتناقصة تماما متباينة ولها عكسية.',
    FUN, [], [],
    [
      ['x_1\\ne x_2 \\Rightarrow f(x_1)\\ne f(x_2)',
        'Aynı çıktıyı veren iki farklı girdi yoksa birebirdir.',
        'إذا لم يوجد مدخلان مختلفان يعطيان المخرج نفسه فالدالة متباينة.'],
      ['f\'(x)>0 \\ \\text{her yerde} \\Rightarrow f \\ \\text{kesin artan ve birebir}',
        'Türev işareti birebirliği kanıtlamanın hızlı yoludur.',
        'إشارة المشتقة طريق سريع لإثبات التباين.'],
    ]),
  L('2.5.2', 'Örten Fonksiyon', 'الدالة الشاملة',
    'Değer kümesini daraltmak örtenliği sağlar; ters tanımı için gerekir.',
    'تضييق مجموعة الوصول يحقق الشمول، وهو لازم لتعريف العكسية.',
    FUN, [], [],
    [
      ['\\forall y\\in B,\\ \\exists x\\in A: f(x)=y',
        'B nin her elemanının en az bir ön görüntüsü var.',
        'لكل عنصر في B صورة عكسية واحدة على الأقل.'],
      ['f(x)=x^2: \\mathbb{R}\\to\\mathbb{R} \\ \\text{örten değil;}\\ \\mathbb{R}\\to[0,\\infty) \\ \\text{örten}',
        'Aynı formül, farklı değer kümesi: örtenlik değişir.',
        'الصيغة نفسها مع مجموعة وصول مختلفة يتغير معها الشمول.'],
    ]),
  L('2.5.3', 'Ters Fonksiyonu Bulma', 'إيجاد الدالة العكسية',
    'x ile y yi değiştirip çözmek; arcsin ve logaritma böyle doğar.',
    'تبديل x وy ثم الحل، وهكذا تولد الدوال العكسية المثلثية واللوغاريتم.',
    FUN, [], ['mat1-functions-04'],
    [
      ['y = f(x) \\Rightarrow x = f^{-1}(y),\\quad f^{-1}(f(x)) = x',
        'Ters, fonksiyonun yaptığını geri alır (tanım kümelerinde).',
        'العكسية تلغي ما فعلته الدالة ضمن مجالي التعريف.'],
      ['f(x)=3x-6 \\Rightarrow f^{-1}(x) = \\frac{x+6}{3}',
        'f⁻¹ bir kuvvet değildir; 1/f ile karıştırma.',
        'الرمز f⁻¹ ليس قوة، فلا تخلطه مع 1/f.'],
    ]),
  L('2.5.4', 'Ters Fonksiyonun Grafiği ve Türevi', 'رسم الدالة العكسية ومشتقتها',
    'y=x doğrusuna yansıma; türevde karşılıklı eğim ilişkisi.',
    'انعكاس حول المستقيم y=x، وعلاقة الميلين المتقابلين في المشتقة.',
    FUN, [], [],
    [
      ['(a,b)\\in\\text{grafik}(f) \\iff (b,a)\\in\\text{grafik}(f^{-1})',
        'Grafikler y=x doğrusuna göre simetriktir.',
        'الرسمان متناظران حول المستقيم y=x.'],
      ['(f^{-1})\'(b) = \\frac{1}{f\'(a)},\\quad b=f(a),\\ f\'(a)\\ne 0',
        'Ters türev, türevin çarpmaya göre tersidir.',
        'مشتقة العكسية هي مقلوب المشتقة.'],
    ]),
  L('2.6', 'Üstel Fonksiyonlar', 'الدوال الأسية',
    'Büyüme modeli; türevi kendisiyle orantılı tek aile.',
    'نموذج النمو، والعائلة الوحيدة التي مشتقتها متناسبة معها.',
    FUN, [], [],
    [
      ['f(x) = a^x,\\quad a>0,\\ a\\ne 1,\\quad \\text{Tanım} = \\mathbb{R},\\ \\text{Görüntü} = (0,\\infty)',
        'Üstel her zaman pozitiftir; yatay asimptot y=0.',
        'الدالة الأسية موجبة دائما، وخطها المقارب الأفقي y=0.'],
      ['a^{x+y} = a^x a^y,\\quad (a^x)^y = a^{xy},\\quad a^{-x} = \\frac{1}{a^x}',
        'Üs kuralları; a>0 koşuluyla geçerli.',
        'قواعد الأسس، وهي صحيحة بشرط a>0.'],
      ['\\frac{d}{dx}e^x = e^x,\\quad \\frac{d}{dx}a^x = a^x\\ln a',
        'e tabanı türevde katsayısızdır.',
        'الأساس e بلا معامل في المشتقة.'],
    ]),
  L('2.7', 'Logaritmik Fonksiyonlar', 'الدوال اللوغاريتمية',
    'Üstelinin tersi; tanım koşulu ve türevi sınav klasiği.',
    'عكسية الأسية، وشرط تعريفها ومشتقتها من كلاسيكيات الامتحان.',
    FUN, [], ['mat1-functions-07'],
    [
      ['y = \\log_a x \\iff a^y = x,\\quad a>0,\\ a\\ne 1,\\ x>0',
        'Logaritma, üssü sorar: a nın hangi kuvveti x olur?',
        'اللوغاريتم يسأل عن الأس: أي قوة للأساس a تعطي x؟'],
      ['\\ln(xy) = \\ln x + \\ln y,\\quad \\ln\\frac{x}{y} = \\ln x - \\ln y,\\quad x,y>0',
        'Çarpım toplama, bölüm çıkarmaya döner.',
        'الجداء يصير جمعا والقسمة طرحا.'],
      ['\\frac{d}{dx}\\ln x = \\frac{1}{x},\\quad x>0;\\qquad \\frac{d}{dx}\\ln|x| = \\frac{1}{x},\\quad x\\ne 0',
        'Mutlak değerli ln, negatif tarafta da türev verir.',
        'لوغاريتم القيمة المطلقة يعطي المشتقة في الجهة السالبة أيضا.'],
    ]),
  L('2.8', 'Trigonometrik Fonksiyonlar', 'الدوال المثلثية',
    'Birim çember, özdeşlik ve özel limitlerin kaynağı.',
    'دائرة الوحدة والمتطابقة والنهايات الخاصة مصدرها هنا.',
    FUN, ['trig-identity'], [],
    [
      ['\\sin^2x + \\cos^2x = 1',
        'Temel özdeşlik; her x için geçerli.',
        'المتطابقة الأساسية، وهي صحيحة لكل x.'],
      ['\\tan x = \\frac{\\sin x}{\\cos x},\\quad \\cos x\\ne 0',
        'tan, cos un sıfırlarında tanımsızdır (düşey asimptot).',
        'tan غير معرفة عند أصفار cos، وهي خطوط مقاربة عمودية.'],
      ['\\sin 2x = 2\\sin x\\cos x,\\quad \\cos 2x = \\cos^2x - \\sin^2x',
        'İki kat açı formülleri limit ve türevde çok kullanılır.',
        'صيغتا ضعف الزاوية تستعملان كثيرا في النهاية والمشتقة.'],
    ]),
  L('2.9', 'Ters Trigonometrik Fonksiyonlar', 'الدوال المثلثية العكسية',
    'Tanım aralıkları kısıtlıdır; türevleri köklü/rasyonel çıkar.',
    'مجالاتها مقيدة، ومشتقاتها تخرج جذرية أو نسبية.',
    FUN, [], [],
    [
      ['y = \\arcsin x \\iff \\sin y = x,\\quad -1\\le x\\le 1,\\ -\\frac{\\pi}{2}\\le y\\le\\frac{\\pi}{2}',
        'arcsin çıktısı her zaman [-π/2, π/2] aralığındadır.',
        'مخرج arcsin دائما في المجال [-π/2, π/2].'],
      ['y = \\arctan x \\iff \\tan y = x,\\quad x\\in\\mathbb{R},\\ -\\frac{\\pi}{2}<y<\\frac{\\pi}{2}',
        'arctan her gerçek girdiyi alır, çıktısı sınırlıdır.',
        'arctan تأخذ كل مدخل حقيقي ومخرجها محدود.'],
      ['\\frac{d}{dx}\\arcsin x = \\frac{1}{\\sqrt{1-x^2}},\\quad |x|<1;\\qquad \\frac{d}{dx}\\arctan x = \\frac{1}{1+x^2}',
        'Ters trig türevleri; arcsin de |x|<1 koşulu şart.',
        'مشتقتا الدالتين العكسيتين، وشرط |x|<1 لازم في arcsin.'],
    ]),
  L('2.10', 'Hiperbolik Fonksiyonlar', 'الدوال الزائدية',
    'Üstelden tanımlanır; türevleri trigden daha sade işaretlidir.',
    'تعرف من الدالة الأسية، وإشارات مشتقاتها أبسط من المثلثية.',
    FUN, [], [],
    [
      ['\\sinh x = \\frac{e^x - e^{-x}}{2},\\quad \\cosh x = \\frac{e^x + e^{-x}}{2}',
        'sinh tek, cosh çift fonksiyondur; cosh x ≥ 1.',
        'sinh دالة فردية وcosh زوجية، وcosh x ≥ 1.'],
      ['\\cosh^2x - \\sinh^2x = 1',
        'Hiperbolik özdeşlik: trigdekinden işaret farkı var.',
        'المتطابقة الزائدية تختلف عن المثلثية في الإشارة.'],
      ['\\frac{d}{dx}\\sinh x = \\cosh x,\\quad \\frac{d}{dx}\\cosh x = \\sinh x',
        'cosh türevinde eksi yok: trig ile karıştırma.',
        'لا ناقص في مشتقة cosh، فلا تخلطها بالمثلثية.'],
    ]),

  // ============ 3. Limit (5) ============
  L('3.0', 'Limite Giriş: Yaklaşma Fikri', 'مدخل إلى النهاية: فكرة الاقتراب',
    'Limit, noktadaki değer değil, noktaya yaklaşırken gidilen değerdir.',
    'النهاية ليست القيمة عند النقطة بل القيمة التي نقترب منها.',
    LIM, [], [],
    [
      ['\\lim_{x\\to a} f(x) = L',
        'x, a ya (a dan farklı) yaklaşırken f(x), L ye yaklaşır.',
        'عندما يقترب x من a دون أن يساويه يقترب f(x) من L.'],
      ['\\lim_{x\\to 2}\\frac{x^2-4}{x-2} = 4,\\quad f(2) \\ \\text{tanımsız olsa bile}',
        'Limit için fonksiyonun a da tanımlı olması gerekmez.',
        'لا يلزم أن تكون الدالة معرفة عند a لوجود النهاية.'],
    ]),
  L('3.1', 'Limit Tanımı ve Tek Taraflı Limitler', 'تعريف النهاية والنهايتان من جهة واحدة',
    'Sol ve sağ limit eşit değilse limit yoktur.',
    'إذا لم تتساو النهايتان اليسرى واليمنى فلا نهاية.',
    LIM, [], ['mat1-limits-05', 'mat1-limits-09'],
    [
      ['\\lim_{x\\to a} f(x) = L \\iff \\lim_{x\\to a^-} f(x) = \\lim_{x\\to a^+} f(x) = L',
        'İki taraflı limit, iki tek taraflı limitin eşitliğidir.',
        'النهاية من جهتين هي تساوي النهايتين من جهة واحدة.'],
      ['\\lim_{x\\to 0^+} \\frac{|x|}{x} = 1,\\quad \\lim_{x\\to 0^-} \\frac{|x|}{x} = -1',
        'Taraflar farklı: limit yok (DNE).',
        'الجهتان مختلفتان فلا نهاية موجودة.'],
      ['\\forall\\varepsilon>0,\\ \\exists\\delta>0: 0<|x-a|<\\delta \\Rightarrow |f(x)-L|<\\varepsilon',
        'Kesin tanım: ε verildiğinde uygun δ bulunur.',
        'التعريف الدقيق: لكل ε يوجد δ مناسب.'],
    ]),
  L('3.2', 'Limit Kuralları', 'قواعد النهايات',
    'Toplam, çarpım, bölüm ve sıkıştırma: hesap makinesi gibi kullan.',
    'الجمع والجداء والقسمة والحصر: استعملها كآلة حساب.',
    LIM, [], ['mat1-limits-01', 'mat1-limits-06', 'mat1-limits-08'],
    [
      ['\\lim (f\\pm g) = \\lim f \\pm \\lim g,\\quad \\lim (fg) = (\\lim f)(\\lim g)',
        'Limitler sonluysa işlemler limitin dışına çıkar.',
        'إذا كانت النهايات منتهية خرجت العمليات خارج النهاية.'],
      ['\\lim_{x\\to a} \\frac{f(x)}{g(x)} = \\frac{\\lim f}{\\lim g},\\quad \\lim g \\ne 0',
        'Payda limiti sıfırsa kural işlemez: belirsizlik olabilir.',
        'إذا كانت نهاية المقام صفرا لا تعمل القاعدة وقد يحدث عدم تعيين.'],
      ['g(x)\\le f(x)\\le h(x),\\ \\lim g = \\lim h = L \\Rightarrow \\lim f = L',
        'Sıkıştırma (sandviç) teoremi; örn. x²sin(1/x) → 0.',
        'نظرية الحصر، ومثالها x²sin(1/x) يؤول إلى صفر.'],
    ]),
  L('3.3', 'Özel Limitler', 'النهايات الخاصة',
    'sin x/x ve e limiti: türev formüllerinin doğduğu yer.',
    'نهاية sin x/x ونهاية e: منهما تولد صيغ المشتقات.',
    LIM, ['limit-sinx', 'limit-e', 'limit-exp'], ['mat1-limits-02', 'mat1-limits-04', 'mat1-limits-07'],
    [
      ['\\lim_{x\\to 0} \\frac{\\sin x}{x} = 1,\\quad \\lim_{x\\to 0} \\frac{\\sin kx}{x} = k',
        'x radyan olmalı; derece ile bu limit 1 değildir.',
        'يجب أن يكون x بالراديان، وبالدرجات لا تساوي هذه النهاية واحدا.'],
      ['\\lim_{x\\to\\infty}\\left(1+\\frac{1}{x}\\right)^x = e,\\quad \\lim_{x\\to 0}(1+x)^{1/x} = e',
        'e sayısının limit tanımı; 1^∞ belirsizliği buradan çözülür.',
        'تعريف العدد e بالنهاية، ومنه يحل عدم التعيين 1^∞.'],
      ['\\lim_{x\\to 0} \\frac{1-\\cos x}{x^2} = \\frac{1}{2},\\quad \\lim_{x\\to 0}\\frac{e^x-1}{x} = 1',
        'İki klasik özel limit; L Hôpital ile de doğrulanır.',
        'نهايتان خاصتان كلاسيكيتان، وتتحققان بقاعدة لوبيتال أيضا.'],
    ]),
  L('3.4', 'Sonsuzda Limit ve Sonsuz Limitler', 'النهاية عند اللانهاية والنهايات اللانهائية',
    'Yatay ve düşey asimptotlar bu dersin grafik dilidir.',
    'الخطان المقاربان الأفقي والعمودي هما لغة هذا الدرس في الرسم.',
    LIM, [], ['mat1-limits-03'],
    [
      ['\\lim_{x\\to\\infty} \\frac{3x^2+x}{x^2-5} = 3',
        'Rasyonelde en yüksek dereceli terimler oranı belirler.',
        'في الدالة النسبية تحدد الحدود الأعلى درجة النسبة.'],
      ['\\lim_{x\\to\\infty} \\frac{1}{x} = 0,\\quad \\lim_{x\\to 0^+} \\frac{1}{x} = +\\infty',
        'Sonsuz bir sayı değildir; büyümenin yönünü söyler.',
        'اللانهاية ليست عددا، بل تدل على جهة النمو.'],
      ['\\lim_{x\\to a^+} f(x) = \\pm\\infty \\Rightarrow x=a \\ \\text{düşey asimptot}',
        'Payda sıfırlanırken pay sıfır değilse düşey asimptot vardır.',
        'إذا صفر المقام ولم يصفر البسط وجد خط مقارب عمودي.'],
    ]),

  // ============ 4. Süreklilik (2) ============
  L('4.0', 'Sürekliliğe Giriş', 'مدخل إلى الاتصال',
    'Kalemi kaldırmadan çizilebilen grafik fikri; kesin tanım bir sonraki derste.',
    'فكرة الرسم دون رفع القلم، والتعريف الدقيق في الدرس التالي.',
    CON, [], ['mat1-continuity-09'],
    [
      ['\\lim_{x\\to 0} \\operatorname{sgn}(x) \\ \\text{yok} \\Rightarrow \\operatorname{sgn} \\ x=0\\text{ da süreksiz}',
        'Sıçrama varsa süreklilik yoktur.',
        'إذا وجدت قفزة فلا اتصال.'],
      ['\\text{Polinom, } \\sin, \\cos, e^x: \\ \\text{her yerde sürekli}',
        'Temel fonksiyonlar tanım kümelerinde süreklidir.',
        'الدوال الأساسية متصلة على مجالات تعريفها.'],
    ]),
  L('4.1', 'Süreklilik Tanımı ve Süreksizlik Türleri', 'تعريف الاتصال وأنواع عدم الاتصال',
    'Üç koşul: tanımlı, limit var, ikisi eşit. Ara değer teoremi kök garantisi verir.',
    'ثلاثة شروط: التعريف ووجود النهاية وتساويهما. ونظرية القيمة الوسيطة تضمن الجذر.',
    CON, [], ['mat1-continuity-01', 'mat1-continuity-02', 'mat1-continuity-03', 'mat1-continuity-04', 'mat1-continuity-05', 'mat1-continuity-06', 'mat1-continuity-07', 'mat1-continuity-08'],
    [
      ['f \\ x=a\\text{ da sürekli} \\iff \\lim_{x\\to a} f(x) = f(a)',
        'Bu tek eşitlik üç koşulu birden söyler.',
        'هذه المساواة الواحدة تقول الشروط الثلاثة معا.'],
      ['f \\ [a,b]\\text{ de sürekli},\\ f(a)f(b)<0 \\Rightarrow \\exists c\\in(a,b): f(c)=0',
        'Ara değer teoremi: işaret değişimi kökün varlığını garantiler.',
        'نظرية القيمة الوسيطة: تغير الإشارة يضمن وجود جذر.'],
      ['\\text{Kaldırılabilir: limit var, değer yanlış/eksik; sıçrama: sol}\\ne\\text{sağ; sonsuz: asimptot}',
        'Üç süreksizlik türü; kaldırılabilir olan tek noktada düzeltilebilir.',
        'ثلاثة أنواع لعدم الاتصال، والقابل للإزالة يصلح عند نقطة واحدة.'],
    ]),
  // ============ 5. Türev (12) ============
  L('5.1', 'Türev Tanımı', 'تعريف المشتقة',
    'Türev, fark oranının limitidir; her kural buradan türetilir.',
    'المشتقة هي نهاية نسبة الفرق، وكل قاعدة تشتق منها.',
    DDEF, [], ['mat1-derivative-definition-01', 'mat1-derivative-definition-03', 'mat1-derivative-definition-04', 'mat1-derivative-definition-06', 'mat1-derivative-definition-09'],
    [
      ['f\'(a) = \\lim_{h\\to 0} \\frac{f(a+h)-f(a)}{h}',
        'Limit varsa türev vardır; yoksa fonksiyon o noktada türevsizdir.',
        'إذا وجدت النهاية وجدت المشتقة، وإلا فالدالة غير قابلة للاشتقاق عند النقطة.'],
      ['f\'(a) = \\lim_{x\\to a} \\frac{f(x)-f(a)}{x-a}',
        'Aynı tanımın ikinci yazılışı.',
        'الصيغة الثانية للتعريف نفسه.'],
      ['\\text{Türevlenebilir} \\Rightarrow \\text{sürekli; tersi doğru değil}',
        '|x| örneği: sürekli ama x=0 da türevsiz.',
        'مثال |x|: متصلة لكنها غير قابلة للاشتقاق عند x=0.'],
    ]),
  L('5.2', 'Türevin Geometrik ve Fiziksel Yorumu', 'التفسير الهندسي والفيزيائي للمشتقة',
    'Teğet eğimi ve anlık hız aynı sayıdır.',
    'ميل المماس والسرعة اللحظية عدد واحد.',
    DDEF, [], ['mat1-derivative-definition-02', 'mat1-derivative-definition-05', 'mat1-derivative-definition-07', 'mat1-derivative-definition-08', 'mat1-curve-sketching-05', 'mat1-curve-sketching-06'],
    [
      ['y - f(a) = f\'(a)(x-a)',
        'Teğet doğrusu denklemi; f\'(a) eğimdir.',
        'معادلة مستقيم المماس، وf\'(a) هو الميل.'],
      ['m_{\\text{normal}} = -\\frac{1}{f\'(a)},\\quad f\'(a)\\ne 0',
        'Normal, teğete diktir; eğimler çarpımı -1.',
        'العمودي على المماس، وجداء الميلين يساوي -1.'],
      ['v(t) = s\'(t),\\quad a(t) = v\'(t) = s\'\'(t)',
        'Konumun türevi hız, hızın türevi ivmedir.',
        'مشتقة الموضع هي السرعة، ومشتقة السرعة هي التسارع.'],
    ]),
  L('5.3', 'Türev Alma Kuralları', 'قواعد الاشتقاق',
    'Kurallar, tanım limitini her seferinde hesaplamaktan kurtarır.',
    'القواعد تنقذك من حساب نهاية التعريف في كل مرة.',
    DRULE, [], [],
    [
      ['(cf)\' = cf\',\\quad (f\\pm g)\' = f\'\\pm g\'',
        'Sabit çarpan dışarı çıkar; toplam terim terim türevlenir.',
        'العامل الثابت يخرج، والمجموع يشتق حدا حدا.'],
    ]),
  L('5.3.1', 'Sabit, Kuvvet, Toplam ve Fark Kuralları', 'قواعد الثابت والقوة والمجموع والفرق',
    'En temel dört kural; polinom türevi bunlarla biter.',
    'أربع قواعد أساسية، وبها تنتهي مشتقة كثيرة الحدود.',
    DRULE, ['power', 'sum-multiple', 'sqrt', 'reciprocal'], [],
    [
      ['\\frac{d}{dx}x^n = nx^{n-1},\\quad \\frac{d}{dx}c = 0',
        'Üs öne iner, bir azalır; sabit yok olur.',
        'ينزل الأس إلى الأمام وينقص واحدا، والثابت يختفي.'],
      ['\\frac{d}{dx}\\sqrt{x} = \\frac{1}{2\\sqrt{x}}\\ (x>0),\\quad \\frac{d}{dx}\\frac{1}{x} = -\\frac{1}{x^2}\\ (x\\ne 0)',
        'Kök ve ters, kuvvet kuralının özel hâlleridir.',
        'الجذر والمقلوب حالتان خاصتان من قاعدة القوة.'],
    ]),
  L('5.3.2', 'Çarpım ve Bölüm Kuralları', 'قاعدتا الجداء والقسمة',
    'Çarpımın türevi türevlerin çarpımı değildir.',
    'مشتقة الجداء ليست جداء المشتقتين.',
    DRULE, ['product', 'quotient'], ['mat1-derivative-rules-01', 'mat1-derivative-rules-02'],
    [
      ['(fg)\' = f\'g + fg\'',
        'Birinci türev çarpı ikinci, artı birinci çarpı ikinci türev.',
        'مشتقة الأول في الثاني زائد الأول في مشتقة الثاني.'],
      ['\\left(\\frac{f}{g}\\right)\' = \\frac{f\'g - fg\'}{g^2},\\quad g\\ne 0',
        'Payda karesi; payda işaret sırası kritik (önce payın türevi).',
        'المقام مربع، وترتيب الإشارة في البسط حاسم: مشتقة البسط أولا.'],
    ]),
  L('5.3.3', 'Zincir Kuralı', 'قاعدة السلسلة',
    'Bileşke türevi: dışın türevi çarpı için türevi. En çok puan buradan.',
    'مشتقة التركيب: مشتقة الخارج في مشتقة الداخل، وأكثر النقاط من هنا.',
    DRULE, ['chain'], ['mat1-derivative-rules-03'],
    [
      ['\\frac{d}{dx}f(g(x)) = f\'(g(x))\\cdot g\'(x)',
        'İç türev çarpanını unutmak en sık yapılan hatadır.',
        'نسيان عامل مشتقة الداخل هو الخطأ الأكثر شيوعا.'],
      ['\\frac{d}{dx}e^{3x^2} = e^{3x^2}\\cdot 6x',
        'Dış e^u aynen kalır, iç 3x² nin türevi 6x çarpan olur.',
        'يبقى الخارج كما هو، ومشتقة الداخل 6x تصير عاملا.'],
    ]),
  L('5.3.4', 'Trigonometrik ve Ters Trigonometrik Türevler', 'مشتقات الدوال المثلثية وعكسياتها',
    'sin→cos→-sin döngüsü ve işaretler ezberin çekirdeği.',
    'دورة sin ثم cos ثم -sin والإشارات قلب الحفظ.',
    DRULE, ['sin', 'cos', 'tan', 'arcsin', 'arctan'], ['mat1-derivative-rules-04'],
    [
      ['(\\sin x)\' = \\cos x,\\quad (\\cos x)\' = -\\sin x,\\quad (\\tan x)\' = \\sec^2x = 1+\\tan^2x',
        'cos türevindeki eksi işareti klasik tuzaktır.',
        'إشارة الناقص في مشتقة cos فخ كلاسيكي.'],
      ['(\\arcsin x)\' = \\frac{1}{\\sqrt{1-x^2}}\\ (|x|<1),\\quad (\\arctan x)\' = \\frac{1}{1+x^2}',
        'Ters trig türevleri cebirseldir; koşulları unutma.',
        'مشتقات العكسيات جبرية، ولا تنس الشروط.'],
      ['\\frac{d}{dx}\\sin(g(x)) = \\cos(g(x))\\cdot g\'(x)',
        'Zincir kuralı her trig türevine iç çarpanı ekler.',
        'قاعدة السلسلة تضيف عامل الداخل إلى كل مشتقة مثلثية.'],
    ]),
  L('5.3.5', 'Üstel ve Logaritmik Türevler', 'مشتقات الدوال الأسية واللوغاريتمية',
    'e^x kendine eşittir; x^x gibi tipler logaritmik türev ister.',
    'مشتقة e^x هي نفسها، وأنواع مثل x^x تحتاج الاشتقاق اللوغاريتمي.',
    DRULE, ['exp', 'a-to-x', 'ln', 'log-a'], ['mat1-derivative-rules-05', 'mat1-derivative-rules-09'],
    [
      ['(e^x)\' = e^x,\\quad (a^x)\' = a^x\\ln a\\ (a>0),\\quad (\\ln x)\' = \\frac{1}{x}\\ (x>0)',
        'a^x türevindeki ln a çarpanını unutma.',
        'لا تنس عامل ln a في مشتقة a^x.'],
      ['y = x^x \\Rightarrow \\ln y = x\\ln x \\Rightarrow y\' = x^x(\\ln x + 1),\\quad x>0',
        'Taban ve üs ikisi de değişkense önce ln al.',
        'إذا تغير الأساس والأس معا فخذ اللوغاريتم أولا.'],
      ['\\frac{d}{dx}\\ln(g(x)) = \\frac{g\'(x)}{g(x)},\\quad g(x)>0',
        'Logaritmik türevin kalıbı: için türevi bölü iç.',
        'قالب مشتقة اللوغاريتم: مشتقة الداخل على الداخل.'],
    ]),
  L('5.3.6', 'Hiperbolik Türevler', 'مشتقات الدوال الزائدية',
    'Trigden tek fark: cosh türevinde eksi yok.',
    'الفرق الوحيد عن المثلثية: لا ناقص في مشتقة cosh.',
    DRULE, [], ['mat1-derivative-rules-06'],
    [
      ['(\\sinh x)\' = \\cosh x,\\quad (\\cosh x)\' = \\sinh x,\\quad (\\tanh x)\' = \\operatorname{sech}^2x',
        'Üç temel hiperbolik türev.',
        'المشتقات الزائدية الثلاث الأساسية.'],
      ['\\frac{d}{dx}\\sinh(3x) = 3\\cosh(3x)',
        'Zincir çarpanı 3 unutulmaz.',
        'لا ينسى عامل السلسلة 3.'],
    ]),
  L('5.4', 'Kapalı Fonksiyon Türevi', 'الاشتقاق الضمني',
    'y yi yalnız bırakmadan türev almak; çember ve elips soruları.',
    'الاشتقاق دون عزل y، وهو لمسائل الدائرة والقطع الناقص.',
    IMP, ['implicit'], ['mat1-implicit-parametric-01', 'mat1-implicit-parametric-02', 'mat1-implicit-parametric-05', 'mat1-implicit-parametric-08', 'mat1-implicit-parametric-09'],
    [
      ['x^2 + y^2 = 25 \\Rightarrow 2x + 2y\\,y\' = 0 \\Rightarrow y\' = -\\frac{x}{y},\\quad y\\ne 0',
        'y li her terimde zincir çarpanı y\' gelir.',
        'كل حد فيه y يأتي معه عامل السلسلة y\'.'],
      ['\\frac{d}{dx}(y^n) = ny^{n-1}y\',\\quad \\frac{d}{dx}(xy) = y + xy\'',
        'Kapalı türevin iki kalıbı.',
        'قالبا الاشتقاق الضمني.'],
    ]),
  L('5.5', 'Parametrik Türev', 'الاشتقاق الوسيطي',
    'x ve y ikisi de t ye bağlıyken eğim dy/dx oranıdır.',
    'عندما يرتبط x وy كلاهما بالوسيط t يكون الميل نسبة dy إلى dx.',
    IMP, [], ['mat1-implicit-parametric-03', 'mat1-implicit-parametric-04', 'mat1-implicit-parametric-06', 'mat1-implicit-parametric-07'],
    [
      ['\\frac{dy}{dx} = \\frac{dy/dt}{dx/dt},\\quad \\frac{dx}{dt}\\ne 0',
        'Eğim, hız bileşenlerinin oranıdır.',
        'الميل نسبة مركبتي السرعة.'],
      ['\\frac{d^2y}{dx^2} = \\frac{\\frac{d}{dt}\\left(\\frac{dy}{dx}\\right)}{dx/dt}',
        'İkinci türevde tekrar dx/dt ye bölmeyi unutma.',
        'في المشتقة الثانية لا تنس القسمة على dx/dt مرة أخرى.'],
    ]),
  L('5.6', 'Yüksek Mertebeden Türevler', 'المشتقات من مراتب عليا',
    'İkinci türev bükeyliği ve ivmeyi verir; Leibniz gösterimi şart.',
    'المشتقة الثانية تعطي التقعر والتسارع، ورمز لايبنتز ضروري.',
    DRULE, [], ['mat1-derivative-rules-07', 'mat1-derivative-rules-08'],
    [
      ['f\'\'(x) = \\frac{d^2f}{dx^2} = (f\'(x))\'',
        'İkinci türev, türevin türevidir.',
        'المشتقة الثانية هي مشتقة المشتقة.'],
      ['(\\sin x)^{(4)} = \\sin x,\\quad (e^x)^{(n)} = e^x',
        'sin/cos dört adımda başa döner; e^x hiç değişmez.',
        'sin وcos تعودان بعد أربع خطوات، وe^x لا تتغير أبدا.'],
    ]),

  // ============ 6. Türevin Uygulamaları (15) ============
  L('6.1', 'Artan ve Azalan Aralıklar', 'فترات التزايد والتناقص',
    'Türevin işareti fonksiyonun yönünü söyler.',
    'إشارة المشتقة تدل على اتجاه الدالة.',
    EXT, [], ['mat1-extrema-optimization-03'],
    [
      ['f\'(x)>0 \\Rightarrow f \\ \\text{artan},\\quad f\'(x)<0 \\Rightarrow f \\ \\text{azalan}',
        'Aralıkta her noktada işaret aynı olmalı.',
        'يجب أن تكون الإشارة واحدة في كل نقاط الفترة.'],
      ['f(x)=x^3-3x,\\ f\'(x)=3x^2-3>0 \\iff |x|>1',
        'Önce kritik noktalar, sonra işaret tablosu.',
        'النقاط الحرجة أولا ثم جدول الإشارة.'],
    ]),
  L('6.2', 'Kritik Noktalar ve Yerel Ekstremum', 'النقاط الحرجة والقيم القصوى المحلية',
    'Birinci türev testi maksimum/minimum ayrımını yapar.',
    'اختبار المشتقة الأولى يميز القيمة الكبرى من الصغرى.',
    EXT, [], ['mat1-extrema-optimization-01', 'mat1-extrema-optimization-02'],
    [
      ['\\text{Kritik nokta: } f\'(c)=0 \\ \\text{veya}\\ f\'(c) \\ \\text{yok},\\ c\\in D_f',
        'Kritik nokta tanım kümesinde olmalı; her kritik nokta ekstremum değildir.',
        'يجب أن تكون النقطة الحرجة في المجال، وليست كل نقطة حرجة قيمة قصوى.'],
      ['f\': +\\to- \\Rightarrow \\text{yerel maks.},\\quad f\': -\\to+ \\Rightarrow \\text{yerel min.}',
        'İşaret değişimi yoksa ekstremum da yok.',
        'إذا لم تتغير الإشارة فلا قيمة قصوى.'],
    ]),
  L('6.3', 'İkinci Türev Testi, Bükeylik ve Dönüm Noktası', 'اختبار المشتقة الثانية والتقعر ونقطة الانعطاف',
    'f\'\' işareti eğrinin hangi yöne kıvrıldığını söyler.',
    'إشارة المشتقة الثانية تدل على جهة انحناء المنحنى.',
    EXT, [], ['mat1-extrema-optimization-08'],
    [
      ['f\'(c)=0,\\ f\'\'(c)>0 \\Rightarrow \\text{yerel min.};\\quad f\'\'(c)<0 \\Rightarrow \\text{yerel maks.}',
        'f\'\'(c)=0 ise test sonuçsuzdur: birinci türev testine dön.',
        'إذا كانت المشتقة الثانية صفرا فالاختبار غير حاسم، عد إلى اختبار المشتقة الأولى.'],
      ['f\'\'(x)>0 \\Rightarrow \\text{yukarı konkav},\\quad f\'\'(x)<0 \\Rightarrow \\text{aşağı konkav}',
        'Bükeylik değişen nokta dönüm (büküm) noktasıdır.',
        'النقطة التي يتغير عندها التقعر هي نقطة الانعطاف.'],
    ]),
  L('6.4', 'Belirsiz Şekiller ve L Hôpital Kuralı', 'الأشكال غير المعينة وقاعدة لوبيتال',
    '0/0 ve ∞/∞ limitlerinde pay ve payda ayrı ayrı türevlenir.',
    'في نهايتي 0/0 و∞/∞ يشتق البسط والمقام كل على حدة.',
    LHOP, ['lhopital'], [],
    [
      ['\\lim\\frac{f}{g} = \\lim\\frac{f\'}{g\'},\\quad \\frac{0}{0} \\ \\text{veya}\\ \\frac{\\infty}{\\infty}',
        'Bölüm kuralı değil: pay ve paydanın ayrı türevleri.',
        'ليست قاعدة القسمة: مشتقتا البسط والمقام منفصلتين.'],
      ['\\text{Koşul: } g\'\\ne 0 \\ \\text{ve sağdaki limit var (veya }\\pm\\infty\\text{)}',
        'Koşullar sağlanmadan kural uygulanmaz.',
        'لا تطبق القاعدة دون تحقق الشروط.'],
    ]),
  L('6.4.1', '0/0 Belirsizliği', 'عدم التعيين 0/0',
    'En temel belirsizlik; gerekirse kural tekrarlanır.',
    'عدم التعيين الأساسي، وتكرر القاعدة عند الحاجة.',
    LHOP, [], ['mat1-lhopital-01', 'mat1-lhopital-07', 'mat1-lhopital-09'],
    [
      ['\\lim_{x\\to 0}\\frac{e^x-1}{x} = \\lim_{x\\to 0}\\frac{e^x}{1} = 1',
        'Bir uygulama yetti; belirsizlik kalktı mı diye kontrol et.',
        'تطبيق واحد كفى، تحقق من زوال عدم التعيين.'],
      ['\\lim_{x\\to 0}\\frac{e^x-1-x}{x^2} = \\frac{1}{2}',
        'İki kez L Hôpital gerekir; her adımda 0/0 kontrolü yap.',
        'يلزم تطبيق القاعدة مرتين، مع فحص 0/0 في كل خطوة.'],
    ]),
  L('6.4.2', '∞/∞ Belirsizliği', 'عدم التعيين ∞/∞',
    'Büyüme hızları yarışı: üstel, polinomu; polinom, logaritmayı yener.',
    'سباق سرعات النمو: الأسية تغلب كثيرة الحدود، وكثيرة الحدود تغلب اللوغاريتم.',
    LHOP, [], ['mat1-lhopital-02', 'mat1-lhopital-08'],
    [
      ['\\lim_{x\\to\\infty}\\frac{\\ln x}{x} = 0,\\quad \\lim_{x\\to\\infty}\\frac{x^2}{e^x} = 0',
        'e^x her polinomdan hızlı büyür; ln x her kuvvetten yavaş.',
        'e^x تنمو أسرع من أي كثيرة حدود، وln x أبطأ من أي قوة.'],
      ['\\lim_{x\\to\\infty}\\frac{f}{g} = \\lim_{x\\to\\infty}\\frac{f\'}{g\'},\\quad \\frac{\\infty}{\\infty}',
        'Sonsuzda da aynı kural, aynı koşullar.',
        'القاعدة نفسها عند اللانهاية وبالشروط نفسها.'],
    ]),
  L('6.4.3', '0·∞ ve ∞−∞ Belirsizlikleri', 'عدما التعيين 0·∞ و∞−∞',
    'Önce bölüme çevir, sonra L Hôpital uygula.',
    'حول أولا إلى قسمة ثم طبق قاعدة لوبيتال.',
    LHOP, [], ['mat1-lhopital-03', 'mat1-lhopital-04'],
    [
      ['\\lim_{x\\to 0^+} x\\ln x = \\lim_{x\\to 0^+}\\frac{\\ln x}{1/x} = 0',
        '0·∞ çarpımı, ters çevirip ∞/∞ yapılır.',
        'جداء 0·∞ يقلب إلى قسمة ∞/∞.'],
      ['\\frac{1}{x} - \\frac{1}{\\sin x} = \\frac{\\sin x - x}{x\\sin x} \\xrightarrow{x\\to 0} 0',
        '∞−∞ farkı ortak payda ile 0/0 a çevrilir.',
        'فرق ∞−∞ يحول بتوحيد المقام إلى 0/0.'],
    ]),
  L('6.4.4', 'Üslü Belirsizlikler: 0⁰, 1^∞, ∞⁰', 'عدم التعيين الأسي: 0⁰ و1^∞ و∞⁰',
    'Önce logaritma al, limiti bul, sonra üstelini al.',
    'خذ اللوغاريتم أولا وجد النهاية ثم خذ الأسية.',
    LHOP, [], ['mat1-lhopital-05', 'mat1-lhopital-06'],
    [
      ['y = f(x)^{g(x)} \\Rightarrow \\ln y = g(x)\\ln f(x),\\quad f(x)>0',
        'Üslü belirsizlik logaritmayla 0·∞ tipine döner.',
        'عدم التعيين الأسي يصير باللوغاريتم من نوع 0·∞.'],
      ['\\lim_{x\\to 0^+} x^x = 1,\\quad \\lim_{x\\to 0}(1+x)^{1/x} = e',
        'İki klasik sonuç; ikisi de ln alıp L Hôpital ile bulunur.',
        'نتيجتان كلاسيكيتان، وكلتاهما باللوغاريتم وقاعدة لوبيتال.'],
    ]),
  L('6.4.5', 'L Hôpital Koşulları ve Tuzaklar', 'شروط قاعدة لوبيتال وفخاخها',
    'Belirsizlik yoksa kural uygulanmaz; döngüye girerse yöntem değiştir.',
    'إذا لم يوجد عدم تعيين لا تطبق القاعدة، وإذا دارت فغير الطريقة.',
    LHOP, [], [],
    [
      ['\\lim_{x\\to 0}\\frac{\\sin x}{x+1} = 0 \\quad (\\text{L Hôpital gerekmez: } \\tfrac{0}{1})',
        'Önce yerine koy: belirsizlik yoksa kural yasak.',
        'عوض أولا: إذا لم يوجد عدم تعيين فالقاعدة ممنوعة.'],
      ['\\lim_{x\\to\\infty}\\frac{x+\\sin x}{x} = 1,\\quad \\text{ama } \\lim\\frac{1+\\cos x}{1} \\ \\text{yok}',
        'Türev oranı limitsizse kural sonuç vermez; asıl limit var olabilir.',
        'إذا لم توجد نهاية نسبة المشتقتين لا تعطي القاعدة نتيجة، وقد توجد النهاية الأصلية.'],
    ]),
  L('6.5', 'Rolle ve Ortalama Değer Teoremi', 'نظريتا رول والقيمة المتوسطة',
    'Kesen eğimi bir noktada teğet eğimine eşittir.',
    'ميل القاطع يساوي ميل المماس عند نقطة ما.',
    EXT, [], [],
    [
      ['f \\ [a,b]\\text{ sürekli},\\ (a,b)\\text{ türevli} \\Rightarrow \\exists c\\in(a,b): f\'(c) = \\frac{f(b)-f(a)}{b-a}',
        'Ortalama değer teoremi; koşullardan biri eksikse garanti yok.',
        'نظرية القيمة المتوسطة، وإذا نقص شرط فلا ضمان.'],
      ['f(a)=f(b) \\Rightarrow \\exists c\\in(a,b): f\'(c)=0 \\quad (\\text{Rolle})',
        'Rolle, ortalama değer teoreminin özel hâlidir.',
        'نظرية رول حالة خاصة من نظرية القيمة المتوسطة.'],
    ]),
  L('6.6', 'Maksimum–Minimum (Optimizasyon) Problemleri', 'مسائل القيم الكبرى والصغرى: الأمثلية',
    'Önce tek değişkenli fonksiyon kur, sonra türevi sıfırla.',
    'ابن أولا دالة بمتغير واحد ثم صفر المشتقة.',
    EXT, [], ['mat1-extrema-optimization-06'],
    [
      ['\\text{Adım: değişken seç} \\to \\text{bağıntıyla tek değişkene indir} \\to f\'(x)=0 \\to \\text{test et}',
        'Kısıt bağıntısı ikinci değişkeni yok eder.',
        'معادلة القيد تلغي المتغير الثاني.'],
      ['f(x) = x + \\frac{4}{x},\\ x>0 \\Rightarrow f\'(x)=0 \\Rightarrow x=2,\\ f(2)=4 \\ \\text{minimum}',
        'Tanım aralığı (x>0) kritik nokta seçimini etkiler.',
        'مجال التعريف يؤثر في اختيار النقطة الحرجة.'],
    ]),
  L('6.6.1', 'Kapalı Aralıkta Mutlak Ekstremum', 'القيم القصوى المطلقة على مجال مغلق',
    'Kritik noktalar ve uç noktalar: hepsi adaydır.',
    'النقاط الحرجة ونقطتا الطرفين: كلها مرشحة.',
    EXT, [], ['mat1-extrema-optimization-04'],
    [
      ['\\text{Adaylar: kritik noktalar} + \\text{uç noktalar } a,b',
        'Sürekli fonksiyonda kapalı aralıkta mutlak maks/min kesin vardır.',
        'للدالة المتصلة على مجال مغلق توجد حتما قيمتان قصويان مطلقتان.'],
      ['f(x)=-x^2+4x,\\ [0,2]: f(0)=0,\\ f(2)=4 \\Rightarrow \\text{maks. } 4',
        'Tepe x=2 uç noktayla çakışıyor; yine de aday listesinde.',
        'الرأس عند x=2 يطابق نقطة الطرف، وهو في قائمة المرشحين على أي حال.'],
    ]),
  L('6.6.2', 'Geometri Optimizasyonu', 'الأمثلية في الهندسة',
    'Çevre sabitken alan, karede en büyüktür.',
    'عند ثبات المحيط تكون المساحة أكبر ما يمكن في المربع.',
    EXT, [], ['mat1-extrema-optimization-05', 'mat1-extrema-optimization-09'],
    [
      ['2(x+y)=20,\\ A=xy \\Rightarrow A(x)=x(10-x),\\ A\'(x)=0 \\Rightarrow x=5,\\ A_{\\text{maks}}=25',
        'Bağıntı y yi yok eder; parabol tepesi cevaptır.',
        'القيد يلغي y، ورأس القطع المكافئ هو الجواب.'],
      ['\\text{Sabit çevrede en büyük alan: kare; sabit alanda en küçük çevre: kare}',
        'Klasik sonuç; türevle bir dakikada kanıtlanır.',
        'نتيجة كلاسيكية تثبت بالمشتقة في دقيقة.'],
    ]),
  L('6.6.3', 'İlişkili Değişim Oranları', 'معدلات التغير المرتبطة',
    'Zaman türevi zincir kuralıyla bağlanır; birimleri kontrol et.',
    'مشتقة الزمن ترتبط بقاعدة السلسلة، وتحقق من الوحدات.',
    EXT, [], [],
    [
      ['A = \\pi r^2 \\Rightarrow \\frac{dA}{dt} = 2\\pi r\\frac{dr}{dt}',
        'İki tarafın da t ye göre türevini al.',
        'اشتق الطرفين بالنسبة إلى t.'],
      ['x^2 + y^2 = L^2 \\Rightarrow x\\frac{dx}{dt} + y\\frac{dy}{dt} = 0',
        'Merdiven problemi kalıbı; L sabit olduğundan türevi sıfır.',
        'قالب مسألة السلم، ومشتقة L صفر لأنه ثابت.'],
    ]),
  L('6.6.4', 'Diferansiyel ve Doğrusal Yaklaşım', 'التفاضل والتقريب الخطي',
    'Teğet doğrusu, fonksiyonun yakın değerlerini yaklaşık verir.',
    'مستقيم المماس يعطي قيما تقريبية قريبة للدالة.',
    EXT, [], ['mat1-extrema-optimization-07'],
    [
      ['f(a+h) \\approx f(a) + f\'(a)h,\\quad h \\ \\text{küçük}',
        'Doğrusal yaklaşım; h büyüdükçe hata büyür.',
        'التقريب الخطي، ويكبر الخطأ كلما كبر h.'],
      ['dy = f\'(x)\\,dx,\\quad \\sqrt{4.1} \\approx 2 + \\frac{0.1}{2\\cdot 2} = 2.025',
        'Diferansiyel dy, gerçek değişim Δy nin yaklaşık değeridir.',
        'التفاضل dy قيمة تقريبية للتغير الحقيقي.'],
    ]),

  // ============ 7. Eğri Çizimleri (2) ============
  L('7.0', 'Eğri Çizimine Giriş: Asimptotlar', 'مدخل إلى رسم المنحنيات: الخطوط المقاربة',
    'Düşey, yatay ve eğik asimptot grafiğin iskeletidir.',
    'الخطوط المقاربة العمودية والأفقية والمائلة هي هيكل الرسم.',
    CURVE, [], ['mat1-curve-sketching-01', 'mat1-curve-sketching-02', 'mat1-curve-sketching-07', 'mat1-curve-sketching-09'],
    [
      ['\\lim_{x\\to a^\\pm} f(x) = \\pm\\infty \\Rightarrow x=a \\ \\text{düşey asimptot}',
        'Payda kökü, pay da sıfır değilse düşey asimptottur.',
        'جذر المقام خط مقارب عمودي إذا لم يصفر البسط عنده.'],
      ['\\lim_{x\\to\\pm\\infty} f(x) = L \\Rightarrow y=L \\ \\text{yatay asimptot}',
        'Rasyonelde dereceler eşitse katsayılar oranıdır.',
        'في الدالة النسبية إذا تساوت الدرجتان فهو نسبة المعاملين.'],
      ['f(x)=\\frac{x^2+1}{x} = x + \\frac{1}{x} \\Rightarrow y=x \\ \\text{eğik asimptot}',
        'Pay derecesi paydadan bir büyükse polinom bölmesi eğik asimptotu verir.',
        'إذا زادت درجة البسط بواحد أعطت القسمة الخط المقارب المائل.'],
    ]),
  L('7.1', 'Eğri Çizimi Adımları', 'خطوات رسم المنحنى',
    'Tanım, kesişim, asimptot, f\' ve f\'\' tabloları: sırayla uygula.',
    'المجال والتقاطع والخطوط المقاربة وجدولا المشتقتين: طبق بالترتيب.',
    CURVE, [], ['mat1-curve-sketching-03', 'mat1-curve-sketching-04', 'mat1-curve-sketching-08'],
    [
      ['\\text{Sıra: tanım} \\to \\text{kesişimler} \\to \\text{asimptotlar} \\to f\' \\to f\'\' \\to \\text{tablo} \\to \\text{çizim}',
        'Hiçbir adımı atlama; tablo bütün bilgiyi birleştirir.',
        'لا تتخط أي خطوة، فالجدول يجمع المعلومات كلها.'],
      ['f\' \\ \\text{yönü},\\quad f\'\' \\ \\text{bükeyliği verir; ikisi de işaret tablosuyla okunur}',
        'Kritik noktalar f\' den, dönüm noktaları f\'\' den gelir.',
        'النقاط الحرجة من المشتقة الأولى ونقاط الانعطاف من الثانية.'],
    ]),
];

LESSONS.forEach((lesson, i) => { lesson.order = i; });

export const LESSON_BY_ID: Record<string, Lesson> = Object.fromEntries(
  LESSONS.map((l) => [l.id, l]),
);

export function lessonsByChapter(n: number): Lesson[] {
  return LESSONS.filter((l) => l.chapter === n);
}

/** Coverage is derived from real mappings, never hand-claimed. */
export function coverageOf(lesson: Lesson): LessonCoverage {
  const hasRules = lesson.ruleIds.length > 0;
  const hasProblems = lesson.problemIds.length > 0;
  if (hasRules && hasProblems) return 'full';
  if (hasRules || hasProblems) return 'partial';
  return 'teach-only';
}

export interface CoverageStats {
  total: number; full: number; partial: number; teachOnly: number;
  mappedRules: number; mappedProblems: number;
}

export function coverageStats(): CoverageStats {
  const stats: CoverageStats = {
    total: LESSONS.length, full: 0, partial: 0, teachOnly: 0,
    mappedRules: 0, mappedProblems: 0,
  };
  for (const lesson of LESSONS) {
    const c = coverageOf(lesson);
    if (c === 'full') stats.full += 1;
    else if (c === 'partial') stats.partial += 1;
    else stats.teachOnly += 1;
    stats.mappedRules += lesson.ruleIds.length;
    stats.mappedProblems += lesson.problemIds.length;
  }
  return stats;
}

export interface LessonProgress {
  /** 0..1 progress shown on the lesson row. */
  fraction: number;
  /** Where the number comes from, so the UI can label it honestly. */
  source: 'rules' | 'topic' | 'none';
  rulesMastered: number;
  rulesTotal: number;
  topicSeen: number;
  topicCorrect: number;
}

/**
 * Row progress: verified rule mastery when rules are mapped, else the
 * shared topic accuracy from the store, else 0 (not started).
 */
export function lessonProgress(
  lesson: Lesson,
  mastery: Record<string, { seen: number; correct: number }>,
  chainRules: Record<string, RuleProgress>,
): LessonProgress {
  const topic = lesson.topicId ? mastery[lesson.topicId] : undefined;
  const base: LessonProgress = {
    fraction: 0, source: 'none',
    rulesMastered: 0, rulesTotal: lesson.ruleIds.length,
    topicSeen: topic?.seen ?? 0, topicCorrect: topic?.correct ?? 0,
  };
  if (lesson.ruleIds.length > 0) {
    const sum = lesson.ruleIds.reduce(
      (acc, id) => acc + masteryFraction(chainRules[id]), 0);
    base.fraction = sum / lesson.ruleIds.length;
    base.source = 'rules';
    base.rulesMastered = lesson.ruleIds.filter(
      (id) => masteryFraction(chainRules[id]) >= 1).length;
    return base;
  }
  if (topic && topic.seen > 0) {
    base.fraction = topic.correct / topic.seen;
    base.source = 'topic';
  }
  return base;
}

/** Ids referenced by lessons that do not exist (must always be empty). */
export function invalidMappings(): string[] {
  const bad: string[] = [];
  const problemIds = new Set(PROBLEMS.map((p) => p.id));
  const topicIds = new Set(TOPICS.map((t) => t.id));
  for (const lesson of LESSONS) {
    for (const id of lesson.ruleIds) {
      if (!RULE_BY_ID[id]) bad.push(`${lesson.id}:rule:${id}`);
    }
    for (const id of lesson.problemIds) {
      if (!problemIds.has(id)) bad.push(`${lesson.id}:problem:${id}`);
    }
    if (lesson.topicId !== null && !topicIds.has(lesson.topicId)) {
      bad.push(`${lesson.id}:topic:${lesson.topicId}`);
    }
  }
  return bad;
}
