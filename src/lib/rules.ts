/**
 * Chain Reaction rule-weapons: ~30 primitive calculus rules.
 * Research basis (genius-memorization-play, 2026-12-22): compress ~100
 * rules to 20-30 primitives + derivations; memorize primitives to
 * automaticity, derive the rest. Every rule belongs to a palace-map
 * district (loci-lite: stable place + colour + character per family)
 * and carries TR+AR names and a one-line "why" for teach moments.
 * SUBÜ MAT111/MAT112 only — no series/Taylor/polar, no integrals in Mat1
 * rules (integral rules are tagged mat2 topics).
 */
import type { TrapCategory } from './types';

export type Family =
  | 'power' | 'trig' | 'explog' | 'structure' | 'limit' | 'integral';

export interface RuleInstance {
  /** Enemy function shown in the arena (KaTeX). */
  promptTex: string;
  /** Correct cast, assembled tile by tile in order (KaTeX tiles). */
  tiles: string[];
  /** Plausible wrong tiles mixed into the pool (lookalikes/sign traps). */
  distractors: string[];
  /** Full wrong answers for the recognition scaffold level. */
  wrongAnswers: string[];
}

export interface Rule {
  id: string;
  family: Family;
  /** SUBÜ topic id (must exist in TOPICS). */
  topic: string;
  district: string;
  nameTr: string;
  nameAr: string;
  /** One-line why, used by the teach-the-apprentice campfire. */
  whyTr: string;
  whyAr: string;
  /** Base damage chips (Balatro axis 1); combo is axis 2. */
  chips: number;
  /** Exact misconception an error-spotting elite names (trap taxonomy). */
  misconception: TrapCategory;
  instances: RuleInstance[];
}

export interface District {
  id: string;
  nameTr: string;
  nameAr: string;
  color: string;
  icon: string;
}

/**
 * Lesson Cities (v2.1, owner design): each part of the first map is a
 * city named after its part of the lesson (SUBÜ MAT111/MAT112).
 * District ids are STABLE (saves/quests/terrain key on them); only
 * display names changed from the v2.0 district names.
 */
export const DISTRICTS: District[] = [
  { id: 'power-plains', nameTr: 'Türev Şehri', nameAr: 'مدينة الاشتقاق', color: '#ffd166', icon: '⚡' },
  { id: 'trig-district', nameTr: 'Trigonometri Şehri', nameAr: 'مدينة المثلثات', color: '#ff8fab', icon: '🌊' },
  { id: 'explog-tower', nameTr: 'Üstel-Logaritma Şehri', nameAr: 'مدينة الأس واللوغاريتم', color: '#8ec5ff', icon: '🗼' },
  { id: 'structure-forge', nameTr: 'Türev Yapıları Şehri', nameAr: 'مدينة بنى الاشتقاق', color: '#f4845f', icon: '🔥' },
  { id: 'limit-gate', nameTr: 'Limit Şehri', nameAr: 'مدينة النهايات', color: '#c3a6ff', icon: '🚪' },
  { id: 'integral-vault', nameTr: 'Final Savaşı Şehri', nameAr: 'مدينة حرب النهائي', color: '#2ee6a8', icon: '⚔️' },
];

export interface LessonCity {
  /** Curriculum part taught in this city (SUBÜ MAT111/MAT112). */
  lessonTr: string; lessonAr: string;
  /** Mayor / quest-giver NPC. */
  mayorIcon: string; mayorTr: string; mayorAr: string;
  /** Downloaded GLB dressing asset ids themed to the city. */
  dressing: string[];
}
export const LESSON_CITIES: Record<string, LessonCity> = {
  'power-plains': {
    lessonTr: 'MAT111 · Türev Kuralları (kuvvet, kök, ters)',
    lessonAr: 'الرياضيات 1 · قواعد الاشتقاق: القوة والجذر والمقلوب',
    mayorIcon: '⚡', mayorTr: 'Belediye Başkanı Usta Kuvvet',
    mayorAr: 'العمدة الأستاذ قوة',
    dressing: ['env-windmill', 'env-hut', 'env-banner'],
  },
  'trig-district': {
    lessonTr: 'MAT111 · Trigonometrik Türevler ve Özdeşlik',
    lessonAr: 'الرياضيات 1 · مشتقات المثلثات والهوية الأساسية',
    mayorIcon: '🌊', mayorTr: 'Belediye Başkanı Kaptan Sinüs',
    mayorAr: 'العمدة القبطان جيب',
    dressing: ['env-dock', 'env-bridge', 'env-tree-palm'],
  },
  'explog-tower': {
    lessonTr: 'MAT111 · Üstel ve Logaritmik Türevler',
    lessonAr: 'الرياضيات 1 · مشتقات الأس واللوغاريتم',
    mayorIcon: '🗼', mayorTr: 'Belediye Başkanı Bilge Logaritma',
    mayorAr: 'العمدة الحكيم لوغاريتم',
    dressing: ['env-tower-guard', 'env-banner', 'env-torch'],
  },
  'structure-forge': {
    lessonTr: 'MAT111 · Çarpım, Bölüm, Zincir ve Kapalı Türev',
    lessonAr: 'الرياضيات 1 · حاصل الضرب والقسمة والسلسلة والاشتقاق الضمني',
    mayorIcon: '🔥', mayorTr: 'Belediye Başkanı Demirci Zincir',
    mayorAr: 'العمدة الحداد سلسلة',
    dressing: ['env-bonfire', 'env-workbench-anvil', 'env-crate'],
  },
  'limit-gate': {
    lessonTr: 'MAT111 · Limit ve L’Hôpital Kuralı',
    lessonAr: 'الرياضيات 1 · النهايات وقاعدة لوبيتال',
    mayorIcon: '🚪', mayorTr: 'Belediye Başkanı Bekçi Limit',
    mayorAr: 'العمدة الحارس نهاية',
    dressing: ['env-castle-gate', 'env-ruin-arch', 'env-lantern'],
  },
  // Gate law: Math 2 (integral) lives beyond the Gate; this city's
  // site hosts region 15, the Final War. Integral rules are sealed
  // Gate spells memorized in Chain Reaction to power the journey.
  'integral-vault': {
    lessonTr: 'MAT111 Finali · 15. Bölge Final Savaşı (8 siyah taş)',
    lessonAr: 'نهائي الرياضيات 1 · حرب المنطقة 15: ثمانية أحجار سوداء',
    mayorIcon: '⚔️', mayorTr: 'Belediye Başkanı Muhafız Final',
    mayorAr: 'العمدة الحارس النهائي',
    dressing: ['env-temple', 'env-shrine', 'env-crystal'],
  },
};

export const FAMILY_COLOR: Record<Family, string> = {
  power: '#ffd166', trig: '#ff8fab', explog: '#8ec5ff',
  structure: '#f4845f', limit: '#c3a6ff', integral: '#2ee6a8',
};
export const FAMILY_ICON: Record<Family, string> = {
  power: '⚡', trig: '🌊', explog: '🗼', structure: '🔥', limit: '🚪', integral: '∫',
};

function inst(
  promptTex: string, tiles: string[], distractors: string[], wrongAnswers: string[],
): RuleInstance {
  return { promptTex, tiles, distractors, wrongAnswers };
}

export const RULES: Rule[] = [
  // ---- Power Plains (Mat1 derivative primitives) ----
  {
    id: 'power', family: 'power', topic: 'derivative-rules', district: 'power-plains',
    nameTr: 'Kuvvet Kuralı', nameAr: 'قاعدة القوة', chips: 10,
    misconception: 'extra_term',
    whyTr: 'Üs öne iner, üs bir azalır.', whyAr: 'ينزل الأس إلى الأمام وينقص واحدا.',
    instances: [
      inst('\\frac{d}{dx}x^5', ['5x^4'], ['x^4', '5x^5', '-5x^4'], ['x^4', '5x^5']),
      inst('\\frac{d}{dx}x^7', ['7x^6'], ['7x^7', 'x^6', '6x^7'], ['7x^7', 'x^6']),
    ],
  },
  {
    id: 'sum-multiple', family: 'power', topic: 'derivative-rules', district: 'power-plains',
    nameTr: 'Toplam ve Sabit Çarpan', nameAr: 'الجمع والثابت المضروب', chips: 12,
    misconception: 'extra_term',
    whyTr: 'Her terim ayrı türevlenir, sabit çarpan dışarıda kalır.',
    whyAr: 'يشتق كل حد وحده ويبقى الثابت المضروب خارجا.',
    instances: [
      inst('\\frac{d}{dx}(3x^2+2x)', ['6x', '+', '2'], ['3x', '-2', '6x^2'], ['3x+2', '6x^2+2']),
      inst('\\frac{d}{dx}(4x^3-5x)', ['12x^2', '-', '5'], ['12x^2+5', '4x^2', '-5x'], ['12x^2+5', '4x^2-5']),
    ],
  },
  {
    id: 'sqrt', family: 'power', topic: 'derivative-rules', district: 'power-plains',
    nameTr: 'Karekök Türevi', nameAr: 'مشتقة الجذر التربيعي', chips: 14,
    misconception: 'missing_chain_factor',
    whyTr: 'Kök, 1/2 kuvvetidir; kuvvet kuralı uygulanır.',
    whyAr: 'الجذر هو القوة نصف، فتطبق قاعدة القوة.',
    instances: [
      inst('\\frac{d}{dx}\\sqrt{x}', ['\\frac{1}{2\\sqrt{x}}'], ['2\\sqrt{x}', '\\frac{1}{\\sqrt{x}}', '-\\frac{1}{2\\sqrt{x}}'], ['2\\sqrt{x}', '\\frac{1}{\\sqrt{x}}']),
      inst('\\frac{d}{dx}\\sqrt[3]{x}', ['\\frac{1}{3\\sqrt[3]{x^2}}'], ['3\\sqrt[3]{x^2}', '\\frac{1}{3\\sqrt[3]{x}}'], ['3\\sqrt[3]{x^2}', '\\frac{1}{3\\sqrt[3]{x}}']),
    ],
  },
  {
    id: 'reciprocal', family: 'power', topic: 'derivative-rules', district: 'power-plains',
    nameTr: 'Ters Fonksiyon', nameAr: 'الدالة المقلوبة', chips: 14,
    misconception: 'sign',
    whyTr: '1/x = x⁻¹; eksi işaret kuvvetten gelir.',
    whyAr: 'واحد على س هو س أس سالب واحد، والإشارة السالبة من الأس.',
    instances: [
      inst('\\frac{d}{dx}\\frac{1}{x}', ['-\\frac{1}{x^2}'], ['\\frac{1}{x^2}', '-\\frac{1}{x}', '\\ln|x|'], ['\\frac{1}{x^2}', '-\\frac{1}{x}']),
      inst('\\frac{d}{dx}\\frac{1}{x^2}', ['-\\frac{2}{x^3}'], ['\\frac{2}{x^3}', '-\\frac{2}{x}', '-\\frac{1}{x^3}'], ['\\frac{2}{x^3}', '-\\frac{1}{x^3}']),
    ],
  },
  // ---- Trig District ----
  {
    id: 'sin', family: 'trig', topic: 'derivative-rules', district: 'trig-district',
    nameTr: 'Sinüs Türevi', nameAr: 'مشتقة الجيب', chips: 10,
    misconception: 'sign',
    whyTr: 'Sinüs dalgası kosinüse döner, işaret artı.',
    whyAr: 'موجة الجيب تتحول إلى جيب تمام بإشارة موجبة.',
    instances: [
      inst('\\frac{d}{dx}\\sin x', ['\\cos x'], ['-\\cos x', '-\\sin x', '\\tan x'], ['-\\cos x', '-\\sin x']),
      inst('\\frac{d}{dx}3\\sin x', ['3\\cos x'], ['-3\\cos x', '3\\sin x'], ['-3\\cos x', '3\\sin x']),
    ],
  },
  {
    id: 'cos', family: 'trig', topic: 'derivative-rules', district: 'trig-district',
    nameTr: 'Kosinüs Türevi', nameAr: 'مشتقة جيب التمام', chips: 12,
    misconception: 'sign',
    whyTr: 'Ko-fonksiyonlar eksi işaretlidir: cos → −sin.',
    whyAr: 'الدوال المرافقة سالبة الإشارة: جيب التمام يصير سالب الجيب.',
    instances: [
      inst('\\frac{d}{dx}\\cos x', ['-\\sin x'], ['\\sin x', '-\\cos x', '\\cos x'], ['\\sin x', '-\\cos x']),
      inst('\\frac{d}{dx}2\\cos x', ['-2\\sin x'], ['2\\sin x', '-2\\cos x'], ['2\\sin x', '-2\\cos x']),
    ],
  },
  {
    id: 'tan', family: 'trig', topic: 'derivative-rules', district: 'trig-district',
    nameTr: 'Tanjant Türevi', nameAr: 'مشتقة الظل', chips: 16,
    misconception: 'sign',
    whyTr: 'tan = sin/cos; bölüm kuralı sec² verir.',
    whyAr: 'الظل جيب على جيب تمام، وقاعدة القسمة تعطي قاطع التمام مربعا.',
    instances: [
      inst('\\frac{d}{dx}\\tan x', ['\\sec^2 x'], ['-\\sec^2 x', '\\csc^2 x', '1+\\tan x'], ['-\\sec^2 x', '\\csc^2 x']),
      inst('\\frac{d}{dx}\\cot x', ['-\\csc^2 x'], ['\\csc^2 x', '-\\sec^2 x'], ['\\csc^2 x', '-\\sec^2 x']),
    ],
  },
  {
    id: 'arcsin', family: 'trig', topic: 'derivative-rules', district: 'trig-district',
    nameTr: 'Arksinüs Türevi', nameAr: 'مشتقة قوس الجيب', chips: 18,
    misconception: 'domain',
    whyTr: 'Ters trigonometrikte kök paydada: 1/√(1−x²), tanım kümesi −1<x<1.',
    whyAr: 'في قوس الجيب الجذر في المقام: واحد على جذر واحد ناقص س مربع، والمجال بين سالب واحد وواحد.',
    instances: [
      inst('\\frac{d}{dx}\\arcsin x', ['\\frac{1}{\\sqrt{1-x^2}}'], ['\\frac{1}{1+x^2}', '-\\frac{1}{\\sqrt{1-x^2}}'], ['\\frac{1}{1+x^2}', '-\\frac{1}{\\sqrt{1-x^2}}']),
      inst('\\frac{d}{dx}\\arccos x', ['-\\frac{1}{\\sqrt{1-x^2}}'], ['\\frac{1}{\\sqrt{1-x^2}}', '\\frac{1}{1+x^2}'], ['\\frac{1}{\\sqrt{1-x^2}}', '\\frac{1}{1+x^2}']),
    ],
  },
  {
    id: 'arctan', family: 'trig', topic: 'derivative-rules', district: 'trig-district',
    nameTr: 'Arktanjant Türevi', nameAr: 'مشتقة قوس الظل', chips: 18,
    misconception: 'domain',
    whyTr: 'arctan türevi köksüzdür: 1/(1+x²).',
    whyAr: 'مشتقة قوس الظل بلا جذر: واحد على واحد زائد س مربع.',
    instances: [
      inst('\\frac{d}{dx}\\arctan x', ['\\frac{1}{1+x^2}'], ['\\frac{1}{\\sqrt{1-x^2}}', '\\frac{1}{1-x^2}'], ['\\frac{1}{\\sqrt{1-x^2}}', '\\frac{1}{1-x^2}']),
      inst('\\frac{d}{dx}2\\arctan x', ['\\frac{2}{1+x^2}'], ['\\frac{2}{\\sqrt{1-x^2}}', '\\frac{1}{1+x^2}'], ['\\frac{2}{\\sqrt{1-x^2}}', '\\frac{1}{1+x^2}']),
    ],
  },
  {
    id: 'trig-identity', family: 'trig', topic: 'functions', district: 'trig-district',
    nameTr: 'Temel Özdeşlik', nameAr: 'الهوية الأساسية', chips: 10,
    misconception: 'extra_term',
    whyTr: 'Birim çemberde sin²+cos² her zaman 1.',
    whyAr: 'على دائرة الوحدة مجموع مربعي الجيب وجيب التمام واحد دائما.',
    instances: [
      inst('\\sin^2 x+\\cos^2 x', ['1'], ['0', '2', '\\sin 2x'], ['0', '2']),
      inst('1+\\tan^2 x', ['\\sec^2 x'], ['\\csc^2 x', '1', '\\tan^2 x'], ['\\csc^2 x', '1']),
    ],
  },
  // ---- Exp-Log Tower ----
  {
    id: 'exp', family: 'explog', topic: 'derivative-rules', district: 'explog-tower',
    nameTr: 'eˣ Türevi', nameAr: 'مشتقة الأس الطبيعي', chips: 10,
    misconception: 'extra_term',
    whyTr: 'eˣ kendisinin aynısıdır; narsist fonksiyon.',
    whyAr: 'الأس الطبيعي يبقى نفسه، الدالة النرجسية.',
    instances: [
      inst('\\frac{d}{dx}e^x', ['e^x'], ['xe^{x-1}', 'e^{x-1}', '\\ln x'], ['xe^{x-1}', 'e^{x-1}']),
      inst('\\frac{d}{dx}5e^x', ['5e^x'], ['5xe^{x-1}', 'e^x'], ['5xe^{x-1}', 'e^x']),
    ],
  },
  {
    id: 'a-to-x', family: 'explog', topic: 'derivative-rules', district: 'explog-tower',
    nameTr: 'aˣ Türevi', nameAr: 'مشتقة الأس العام', chips: 16,
    misconception: 'extra_term',
    whyTr: 'Taban e değilse ln(taban) çarpanı gelir.',
    whyAr: 'إن لم يكن الأساس هو العدد الطبيعي جاء عامل لوغاريتم الأساس.',
    instances: [
      inst('\\frac{d}{dx}2^x', ['2^x\\ln 2'], ['x2^{x-1}', '2^x', '2^x\\ln x'], ['x2^{x-1}', '2^x']),
      inst('\\frac{d}{dx}3^x', ['3^x\\ln 3'], ['3^x', 'x3^{x-1}'], ['3^x', 'x3^{x-1}']),
    ],
  },
  {
    id: 'ln', family: 'explog', topic: 'derivative-rules', district: 'explog-tower',
    nameTr: 'ln x Türevi', nameAr: 'مشتقة اللوغاريتم الطبيعي', chips: 12,
    misconception: 'domain',
    whyTr: 'ln, eˣ in aynadaki tersidir: türevi 1/x (x≠0; ln|x| her iki tarafta da geçerli).',
    whyAr: 'اللوغاريتم مرآة الأس الطبيعي، ومشتقته واحد على س.',
    instances: [
      inst('\\frac{d}{dx}\\ln x', ['\\frac{1}{x}'], ['\\frac{1}{\\ln x}', 'x\\ln x', '-\\frac{1}{x}'], ['\\frac{1}{\\ln x}', '-\\frac{1}{x}']),
      inst('\\frac{d}{dx}\\ln|x|', ['\\frac{1}{x}'], ['\\frac{1}{|x|}', '-\\frac{1}{x}'], ['\\frac{1}{|x|}', '-\\frac{1}{x}']),
    ],
  },
  {
    id: 'log-a', family: 'explog', topic: 'derivative-rules', district: 'explog-tower',
    nameTr: 'logₐx Türevi', nameAr: 'مشتقة اللوغاريتم العام', chips: 18,
    misconception: 'domain',
    whyTr: 'Taban değişimi: 1/(x ln a).',
    whyAr: 'بتغيير الأساس: واحد على س في لوغاريتم الأساس.',
    instances: [
      inst('\\frac{d}{dx}\\log_2 x', ['\\frac{1}{x\\ln 2}'], ['\\frac{1}{x}', '\\frac{\\ln 2}{x}'], ['\\frac{1}{x}', '\\frac{\\ln 2}{x}']),
      inst('\\frac{d}{dx}\\log_{10} x', ['\\frac{1}{x\\ln 10}'], ['\\frac{1}{x}', '\\frac{1}{10x}'], ['\\frac{1}{x}', '\\frac{1}{10x}']),
    ],
  },
  // ---- Structure Forge ----
  {
    id: 'product', family: 'structure', topic: 'derivative-rules', district: 'structure-forge',
    nameTr: 'Çarpım Kuralı', nameAr: 'قاعدة حاصل الضرب', chips: 20,
    misconception: 'extra_term',
    whyTr: 'Birincinin türevi çarpı ikinci, artı birinci çarpı ikincinin türevi.',
    whyAr: 'مشتقة الأول في الثاني زائد الأول في مشتقة الثاني.',
    instances: [
      inst('\\frac{d}{dx}\\big(x^2\\sin x\\big)', ['2x\\sin x', '+', 'x^2\\cos x'],
        ['2x\\cos x', 'x^2\\sin x', '-'], ['2x\\cos x', '2x\\sin x-x^2\\cos x']),
      inst('\\frac{d}{dx}\\big(xe^x\\big)', ['e^x', '+', 'xe^x'],
        ['xe^x', 'e^x-xe^x', '2e^x'], ['xe^x', 'e^x-xe^x']),
    ],
  },
  {
    id: 'quotient', family: 'structure', topic: 'derivative-rules', district: 'structure-forge',
    nameTr: 'Bölüm Kuralı', nameAr: 'قاعدة القسمة', chips: 22,
    misconception: 'sign',
    whyTr: 'Alt çarpı üstün türevi eksi üst çarpı altın türevi, bölü alt kare.',
    whyAr: 'المقام في مشتقة البسط ناقص البسط في مشتقة المقام، على المقام مربعا.',
    instances: [
      inst('\\frac{d}{dx}\\frac{x}{x+1}', ['\\frac{1}{(x+1)^2}'],
        ['\\frac{-1}{(x+1)^2}', '\\frac{1}{x+1}', '1'], ['\\frac{-1}{(x+1)^2}', '1']),
      inst('\\frac{d}{dx}\\frac{\\sin x}{x}', ['\\frac{x\\cos x-\\sin x}{x^2}'],
        ['\\frac{\\cos x}{x}', '\\frac{\\sin x-x\\cos x}{x^2}'],
        ['\\frac{\\cos x}{x}', '\\frac{\\sin x-x\\cos x}{x^2}']),
    ],
  },
  {
    id: 'chain', family: 'structure', topic: 'derivative-rules', district: 'structure-forge',
    nameTr: 'Zincir Kuralı', nameAr: 'قاعدة السلسلة', chips: 22,
    misconception: 'missing_chain_factor',
    whyTr: 'Dışın türevi çarpı için türevi; iç çarpan unutulmaz.',
    whyAr: 'مشتقة الخارج في مشتقة الداخل، وعامل الداخل لا ينسى.',
    instances: [
      inst('\\frac{d}{dx}\\sin(3x)', ['3', '\\cos(3x)'],
        ['\\cos(3x)', '-3\\cos(3x)', '3\\sin(3x)'], ['\\cos(3x)', '-3\\cos(3x)']),
      inst('\\frac{d}{dx}(x^2+1)^5', ['5(x^2+1)^4', '\\cdot', '2x'],
        ['5(x^2+1)^4', '10x(x^2+1)^5', '2x'], ['5(x^2+1)^4', '10x(x^2+1)^5']),
    ],
  },
  {
    id: 'implicit', family: 'structure', topic: 'implicit-parametric', district: 'structure-forge',
    nameTr: 'Kapalı Türev', nameAr: 'الاشتقاق الضمني', chips: 20,
    misconception: 'missing_chain_factor',
    whyTr: 'y de x e bağlıdır: y² türevi 2y·y′ olur.',
    whyAr: 'ص دالة في س أيضا، فمشتقة ص مربع هي اثنان ص في مشتقة ص.',
    instances: [
      inst('\\frac{d}{dx}(y^2)', ['2y', "y'"], ['2y', "y'^2", '2yy'], ['2y', "y'^2"]),
      inst('\\frac{d}{dx}(\\sin y)', ['\\cos y', "y'"], ['\\cos y', '-\\sin y', "y'"], ['\\cos y', '-\\sin y']),
    ],
  },
  // ---- Limit Gate ----
  {
    id: 'limit-sinx', family: 'limit', topic: 'limits', district: 'limit-gate',
    nameTr: 'sin x / x Limiti', nameAr: 'نهاية جيب س على س', chips: 14,
    misconception: 'domain',
    whyTr: 'Sıkıştırma teoremi: sin x/x → 1, yalnızca radyan ölçüsünde.',
    whyAr: 'بنظرية الحصر: جيب س على س يقترب من واحد بالراديان.',
    instances: [
      inst('\\lim_{x\\to0}\\frac{\\sin x}{x}', ['1'], ['0', '\\infty', '\\frac{1}{2}'], ['0', '\\infty']),
      inst('\\lim_{x\\to0}\\frac{\\tan x}{x}', ['1'], ['0', '\\infty'], ['0', '\\infty']),
    ],
  },
  {
    id: 'limit-e', family: 'limit', topic: 'limits', district: 'limit-gate',
    nameTr: 'e Limiti', nameAr: 'نهاية العدد الطبيعي', chips: 16,
    misconception: 'extra_term',
    whyTr: '(1+1/x)ˣ bileşik faizin sınırı e dir.',
    whyAr: 'حد الفائدة المركبة هو العدد الطبيعي.',
    instances: [
      inst('\\lim_{x\\to\\infty}\\left(1+\\frac{1}{x}\\right)^x', ['e'], ['1', '\\infty', 'e^2'], ['1', '\\infty']),
      inst('\\lim_{n\\to\\infty}\\left(1+\\frac{2}{n}\\right)^n', ['e^2'], ['e', '2e', '\\infty'], ['e', '2e']),
    ],
  },
  {
    id: 'limit-exp', family: 'limit', topic: 'limits', district: 'limit-gate',
    nameTr: '(eˣ−1)/x Limiti', nameAr: 'نهاية الأس ناقص واحد على س', chips: 16,
    misconception: 'extra_term',
    whyTr: 'Bu, eˣ in 0 daki türev tanımıdır: sonuç 1.',
    whyAr: 'هذه تعريف مشتقة الأس عند الصفر، والنتيجة واحد.',
    instances: [
      inst('\\lim_{x\\to0}\\frac{e^x-1}{x}', ['1'], ['0', 'e', '\\infty'], ['0', 'e']),
      inst('\\lim_{x\\to0}\\frac{\\ln(1+x)}{x}', ['1'], ['0', '\\infty'], ['0', '\\infty']),
    ],
  },
  {
    id: 'lhopital', family: 'limit', topic: 'lhopital', district: 'limit-gate',
    nameTr: "L'Hôpital", nameAr: 'قاعدة لوبيتال', chips: 18,
    misconception: 'domain',
    whyTr: 'Yalnızca 0/0 veya ∞/∞ belirsizliğinde pay ve payda ayrı türevlenir; koşul yoksa kural uygulanmaz.',
    whyAr: 'فقط عند عدم تعيين صفر على صفر أو ما لا نهاية على ما لا نهاية يشتق البسط والمقام منفصلين، ودون الشرط لا تطبق القاعدة.',
    instances: [
      inst('\\lim_{x\\to0}\\frac{1-\\cos x}{x^2}', ['\\frac{1}{2}'], ['0', '1', '\\infty'], ['0', '1']),
      inst('\\lim_{x\\to\\infty}\\frac{\\ln x}{x}', ['0'], ['1', '\\infty'], ['1', '\\infty']),
    ],
  },
  // ---- Integral Vault (Mat2) ----
  {
    id: 'int-power', family: 'integral', topic: 'indefinite-integrals', district: 'integral-vault',
    nameTr: 'Kuvvet İntegrali', nameAr: 'تكامل القوة', chips: 14,
    misconception: 'constant',
    whyTr: 'Üs bir artar, yeni üsse bölünür, +C unutulmaz.',
    whyAr: 'يزيد الأس واحدا ويقسم على الأس الجديد ولا ينسى الثابت.',
    instances: [
      inst('\\int x^4\\,dx', ['\\frac{x^5}{5}', '+', 'C'],
        ['\\frac{x^5}{4}', '4x^3', '-C'], ['\\frac{x^5}{5}', '4x^3+C']),
      inst('\\int 6x^2\\,dx', ['2x^3', '+', 'C'],
        ['6x^3', '12x', '2x^3-C'], ['2x^3', '6x^3+C']),
    ],
  },
  {
    id: 'int-reciprocal', family: 'integral', topic: 'indefinite-integrals', district: 'integral-vault',
    nameTr: '∫1/x İntegrali', nameAr: 'تكامل واحد على س', chips: 16,
    misconception: 'domain',
    whyTr: 'Kuvvet kuralının istisnası: ln|x|+C, mutlak değer şart.',
    whyAr: 'استثناء قاعدة القوة: لوغاريتم القيمة المطلقة زائد الثابت.',
    instances: [
      inst('\\int\\frac{1}{x}\\,dx', ['\\ln|x|', '+', 'C'],
        ['\\ln x', '\\frac{1}{x^2}', '-\\ln|x|'], ['\\ln x+C', '\\ln|x|']),
      inst('\\int\\frac{3}{x}\\,dx', ['3\\ln|x|', '+', 'C'],
        ['3\\ln x', '\\ln|x|', '3x'], ['3\\ln x+C', '\\ln|x|+C']),
    ],
  },
  {
    id: 'int-exp', family: 'integral', topic: 'indefinite-integrals', district: 'integral-vault',
    nameTr: '∫eˣ İntegrali', nameAr: 'تكامل الأس الطبيعي', chips: 12,
    misconception: 'constant',
    whyTr: 'eˣ ters yönde de kendisidir, artı C.',
    whyAr: 'الأس الطبيعي يبقى نفسه في الاتجاه المعكوس زائد الثابت.',
    instances: [
      inst('\\int e^x\\,dx', ['e^x', '+', 'C'], ['xe^x', 'e^x-C', '\\ln x'], ['e^x', 'xe^x+C']),
      inst('\\int 4e^x\\,dx', ['4e^x', '+', 'C'], ['e^x', '4xe^x'], ['4e^x', 'e^x+C']),
    ],
  },
  {
    id: 'int-sin', family: 'integral', topic: 'indefinite-integrals', district: 'integral-vault',
    nameTr: '∫sin x İntegrali', nameAr: 'تكامل الجيب', chips: 14,
    misconception: 'sign',
    whyTr: 'Türevin tersi: sin → −cos (işaret döner).',
    whyAr: 'عكس الاشتقاق: الجيب يصير سالب جيب التمام.',
    instances: [
      inst('\\int\\sin x\\,dx', ['-\\cos x', '+', 'C'],
        ['\\cos x', '-\\sin x', '\\cos x+C'], ['\\cos x+C', '-\\cos x']),
      inst('\\int 2\\sin x\\,dx', ['-2\\cos x', '+', 'C'],
        ['2\\cos x', '-\\cos x'], ['2\\cos x+C', '-2\\cos x']),
    ],
  },
  {
    id: 'int-cos', family: 'integral', topic: 'indefinite-integrals', district: 'integral-vault',
    nameTr: '∫cos x İntegrali', nameAr: 'تكامل جيب التمام', chips: 12,
    misconception: 'sign',
    whyTr: 'cos integrali sin olur, işaret artı.',
    whyAr: 'تكامل جيب التمام هو الجيب بإشارة موجبة.',
    instances: [
      inst('\\int\\cos x\\,dx', ['\\sin x', '+', 'C'],
        ['-\\sin x', '\\cos x', '\\sin x-C'], ['-\\sin x+C', '\\sin x']),
      inst('\\int 3\\cos x\\,dx', ['3\\sin x', '+', 'C'],
        ['-3\\sin x', '\\sin x'], ['-3\\sin x+C', '3\\sin x']),
    ],
  },
  {
    id: 'int-substitution', family: 'integral', topic: 'substitution-parts', district: 'integral-vault',
    nameTr: 'Değişken Değiştirme', nameAr: 'التعويض', chips: 22,
    misconception: 'substitution_factor',
    whyTr: 'İç fonksiyonun türevi yanında hazırsa u = iç fonksiyon.',
    whyAr: 'إذا حضرت مشتقة الداخل بجانبه فالتعويض هو الداخل نفسه.',
    instances: [
      inst('\\int 2x\\cos(x^2)\\,dx', ['\\sin(x^2)', '+', 'C'],
        ['-\\sin(x^2)', '2x\\sin(x^2)', '\\cos(x^2)'], ['-\\sin(x^2)+C', '\\sin(x^2)']),
      inst('\\int e^{3x}\\,dx', ['\\frac{1}{3}e^{3x}', '+', 'C'],
        ['3e^{3x}', 'e^{3x}', '\\frac{1}{3}e^x'], ['3e^{3x}+C', 'e^{3x}+C']),
    ],
  },
  {
    id: 'int-parts', family: 'integral', topic: 'substitution-parts', district: 'integral-vault',
    nameTr: 'Kısmi İntegrasyon', nameAr: 'التكامل بالأجزاء', chips: 24,
    misconception: 'sign',
    whyTr: '∫u dv = uv − ∫v du; polinom u seçilir.',
    whyAr: 'تكامل حاصل الضرب: الأول في تكامل الثاني ناقص تكامل الباقي.',
    instances: [
      inst('\\int xe^x\\,dx', ['(x-1)e^x', '+', 'C'],
        ['(x+1)e^x', 'xe^x', '\\frac{x^2}{2}e^x'], ['(x+1)e^x+C', 'xe^x+C']),
      inst('\\int\\ln x\\,dx', ['x\\ln x-x', '+', 'C'],
        ['x\\ln x', '\\frac{1}{x}', 'x\\ln x+x'], ['x\\ln x+C', 'x\\ln x+x+C']),
    ],
  },
  {
    id: 'ftc', family: 'integral', topic: 'integral-derivative-mvt', district: 'integral-vault',
    nameTr: 'Temel Teorem (FTC)', nameAr: 'النظرية الأساسية للتفاضل والتكامل', chips: 20,
    misconception: 'extra_term',
    whyTr: 'İntegralin türevi, üst sınırda integrandı geri verir.',
    whyAr: 'مشتقة التكامل تعيد الدالة عند الحد الأعلى.',
    instances: [
      inst('\\frac{d}{dx}\\int_0^x t^2\\,dt', ['x^2'],
        ['2x', '\\frac{x^3}{3}', 't^2'], ['2x', '\\frac{x^3}{3}']),
      inst('\\frac{d}{dx}\\int_1^x \\sin t\\,dt', ['\\sin x'],
        ['\\cos x', '-\\cos x+\\cos 1'], ['\\cos x', '-\\cos x']),
    ],
  },
  {
    id: 'improper-p', family: 'integral', topic: 'improper-integrals', district: 'integral-vault',
    nameTr: 'Genelleştirilmiş İntegral', nameAr: 'التكامل المعمم', chips: 20,
    misconception: 'domain',
    whyTr: '∫₁^∞ 1/xᵖ, p>1 ise yakınsak; p=2 değeri 1.',
    whyAr: 'تكامل واحد على س أس ب يتقارب إذا كان الأس أكبر من واحد.',
    instances: [
      inst('\\int_1^\\infty\\frac{1}{x^2}\\,dx', ['1'], ['0', '\\infty', '2'], ['0', '\\infty']),
      inst('\\int_1^\\infty\\frac{1}{x}\\,dx', ['\\infty'], ['1', '0', 'e'], ['1', '0']),
    ],
  },
];

export const RULE_BY_ID: Record<string, Rule> = Object.fromEntries(
  RULES.map((r) => [r.id, r]),
);

/** Confusable lookalike pairs — interleaved on purpose (discrimination). */
export const LOOKALIKES: Record<string, string[]> = {
  sin: ['cos'], cos: ['sin'], arcsin: ['arctan'], arctan: ['arcsin'],
  exp: ['a-to-x'], 'a-to-x': ['exp'], ln: ['log-a'], 'log-a': ['ln'],
  product: ['chain'], chain: ['product'], quotient: ['product'],
  'int-sin': ['int-cos'], 'int-cos': ['int-sin'],
  power: ['int-power'], 'int-power': ['power'],
  reciprocal: ['int-reciprocal'], 'int-reciprocal': ['reciprocal'],
  'limit-sinx': ['limit-exp'], 'limit-exp': ['limit-sinx'],
};

/** Evolutions: unlocked after manual mastery of all components. */
export interface Evolution {
  id: string;
  nameTr: string;
  nameAr: string;
  requires: string[];
  descTr: string;
  descAr: string;
}
export const EVOLUTIONS: Evolution[] = [
  {
    id: 'chain-lightning', requires: ['chain', 'sin', 'power'],
    nameTr: 'Zincir Şimşeği', nameAr: 'برق السلسلة',
    descTr: 'Kompozit düşmanlara zincir hasarı sıçrar.',
    descAr: 'ضرر متسلسل يقفز إلى الأعداء المركبين.',
  },
  {
    id: 'product-storm', requires: ['product', 'exp', 'sin'],
    nameTr: 'Çarpım Fırtınası', nameAr: 'عاصفة حاصل الضرب',
    descTr: 'Her doğru büyü komboyu ikiye katlar.',
    descAr: 'كل تعويذة صحيحة تضاعف المضاعف.',
  },
  {
    id: 'integral-nova', requires: ['int-substitution', 'int-parts', 'int-reciprocal'],
    nameTr: 'İntegral Novası', nameAr: 'مستعر التكامل',
    descTr: 'Boss aşamalarında patlama hasarı.',
    descAr: 'ضرر انفجاري في مراحل الزعيم.',
  },
];
