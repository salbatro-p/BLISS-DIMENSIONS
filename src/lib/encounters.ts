/**
 * Encounter director + memorization-encounter logic (pure TS).
 *
 * Owner design (2026-12-22): a very large first map built for
 * memorization encounters. His exact example — bandits ambush the
 * hero on the road, demand memorization: part of the answer FLASHES
 * visible then disappears, another part flashes then disappears,
 * repeatedly, until he must recite/produce the FULL answer so they
 * don't steal his XP/tokens. Stakes are forgiving and recoverable
 * (stolen tokens wait in a pool a later revenge encounter returns),
 * NO MCQ anywhere (production = assembling the answer tile by tile),
 * accuracy conditions intact, zero-knowledge safe (flashing teaches
 * before demanding; the first ambush is gentle).
 *
 * Eleven more encounter types route through the same flash->produce
 * core with distinct stakes and reveal mechanics (catalogue below).
 * Materials still come only from correct production via
 * recordChainCast; encounter rewards are insight + stolen recovery.
 */
import { rng, type RuleProgress } from './chain';
import { RULES, type Rule } from './rules';
import { dueQueue, hashSeed, weaknessScore, type MaterialId } from './world';

export type EncounterTypeId =
  | 'bandit-ambush' | 'merchant-caravan' | 'shrine-echoes'
  | 'storm-shelter' | 'herd-stampede' | 'ruins-guardian'
  | 'festival-lanterns' | 'rival-duel' | 'lost-traveler'
  | 'mimic-chest' | 'night-wolves' | 'wandering-sage'
  | 'echo-mimic' | 'asymptote-stalker' | 'denominator-spider'
  | 'derivative-hound';

export type FlashMode =
  | 'parts'      // each part flashes alone, repeatedly (bandits)
  | 'sequence'   // parts flash in order once per round (shrine)
  | 'rhythm'     // parts flash on a beat (festival)
  | 'full-then-parts' // whole answer, then parts (merchant/sage)
  | 'faded';     // worked example, then half pre-filled (traveler/sage)

export interface EncounterType {
  id: EncounterTypeId;
  icon: string;
  nameTr: string; nameAr: string;
  descTr: string; descAr: string;
  /** Speech-bubble demand shown by the figure(s). */
  demandTr: string; demandAr: string;
  flashMode: FlashMode;
  /** Flash rounds before production (zero-knowledge adds one). */
  flashRounds: number;
  /** Milliseconds each part stays visible. */
  flashMs: number;
  /** Rules to produce in a row. */
  ruleCount: number;
  /** Production timer seconds; 0 = untimed. */
  timerSec: number;
  /** Insight wagered: lost to the stolen pool on failure. */
  stakeInsight: number;
  /** Material tokens wagered (family material of the rule). */
  stakeMaterials: number;
  /** Insight reward on success (plus stolen recovery where noted). */
  rewardInsight: number;
  /** Success returns the stolen pool (revenge encounters). */
  recoversStolen: boolean;
  /** Fraction of answer tiles pre-filled (faded production). */
  prefilled: number;
  /** Answer must include its condition tile (+C / |x| / domain). */
  conditionTile: boolean;
  /** Bank is seeded with near-miss lookalike tiles. */
  nearMissBank: boolean;
  /** GLB manifest keys for the figures surrounding the hero. */
  figureKeys: string[];
}

export const ENCOUNTER_TYPES: EncounterType[] = [
  {
    id: 'bandit-ambush', icon: '🏴‍☠️',
    nameTr: 'Haydut Pusu', nameAr: 'كمين قطاع الطرق',
    descTr: 'Haydutlar cevabın parçalarını parlatıp saklar; tamamını ezberden söyle, jetonlarını kurtar!',
    descAr: 'يلمع قطاع الطرق أجزاء الجواب ثم يخفونها؛ ردده كاملا من الذاكرة لتنقذ عملاتك!',
    demandTr: 'Dur! Kuralı ezberden söyle, yoksa jetonların bizim!',
    demandAr: 'قف! ردد القاعدة من الذاكرة وإلا أخذنا عملاتك!',
    flashMode: 'parts', flashRounds: 2, flashMs: 950, ruleCount: 1,
    timerSec: 0, stakeInsight: 15, stakeMaterials: 1, rewardInsight: 10,
    recoversStolen: true, prefilled: 0, conditionTile: false,
    nearMissBank: false,
    figureKeys: ['enemy-skeleton-minion', 'enemy-skeleton-mage', 'enemy-skeleton-minion'],
  },
  {
    id: 'merchant-caravan', icon: '🐪',
    nameTr: 'Tüccar Kervanı', nameAr: 'قافلة التاجر',
    descTr: 'Tüccar fiyat kuralını parlatır; doğru üret, pazarlıkta kazan.',
    descAr: 'يلمع التاجر قاعدة السعر؛ اكتبها من ذاكرتك صحيحة لتفوز في المساومة.',
    demandTr: 'Kuralı bilirsen yarı fiyat, bilmezsen tam fiyat!',
    demandAr: 'إن عرفت القاعدة فنصف السعر، وإلا فالسعر كامل!',
    flashMode: 'full-then-parts', flashRounds: 1, flashMs: 1100, ruleCount: 1,
    timerSec: 0, stakeInsight: 0, stakeMaterials: 0, rewardInsight: 18,
    recoversStolen: false, prefilled: 0, conditionTile: false,
    nearMissBank: false, figureKeys: ['creature-amber-turtle'],
  },
  {
    id: 'shrine-echoes', icon: '⛩️',
    nameTr: 'Yankılar Tapınağı', nameAr: 'معبد الأصداء',
    descTr: 'Parçalar sırayla yankılanır; sırayı ezberleyip aynen üret.',
    descAr: 'تتردد الأجزاء بالترتيب؛ احفظ الترتيب واكتب من ذاكرتكه كما هو.',
    demandTr: 'Yankıyı dinle… sırayı bozma.',
    demandAr: 'استمع إلى الصدى… لا تكسر الترتيب.',
    flashMode: 'sequence', flashRounds: 2, flashMs: 800, ruleCount: 1,
    timerSec: 0, stakeInsight: 0, stakeMaterials: 0, rewardInsight: 14,
    recoversStolen: false, prefilled: 0, conditionTile: false,
    nearMissBank: false, figureKeys: ['creature-crystal-owl'],
  },
  {
    id: 'storm-shelter', icon: '⛈️',
    nameTr: 'Fırtına Sığınağı', nameAr: 'ملجأ العاصفة',
    descTr: 'Ateş sönmeden iki kuralları ezberden yaz; her doğru üretim ateşi besler.',
    descAr: 'اكتب قاعدتين من ذاكرتك قبل أن تنطفئ النار؛ كل كتابة الجواب من الذاكرة صحيح يغذيها.',
    demandTr: 'Fırtına geliyor! Ateşi kurallarla canlı tut!',
    demandAr: 'العاصفة قادمة! أبق النار حية بالقواعد!',
    flashMode: 'parts', flashRounds: 1, flashMs: 900, ruleCount: 2,
    timerSec: 75, stakeInsight: 8, stakeMaterials: 0, rewardInsight: 16,
    recoversStolen: false, prefilled: 0, conditionTile: false,
    nearMissBank: false, figureKeys: ['creature-storm-serpent'],
  },
  {
    id: 'herd-stampede', icon: '🦬',
    nameTr: 'Sürü Kaçışı', nameAr: 'اندفاع القطيع',
    descTr: 'Sürü üstüne geliyor: kapıdan geçmek için hızla üret!',
    descAr: 'القطيع قادم نحوك: اكتب الجواب بسرعة من ذاكرتك لتمر من البوابة!',
    demandTr: 'Kaç! Kapı yalnızca doğru kuralla açılır!',
    demandAr: 'اهرب! لا تفتح البوابة إلا بالقاعدة الصحيحة!',
    flashMode: 'parts', flashRounds: 1, flashMs: 750, ruleCount: 1,
    timerSec: 35, stakeInsight: 10, stakeMaterials: 0, rewardInsight: 12,
    recoversStolen: false, prefilled: 0, conditionTile: false,
    nearMissBank: false,
    figureKeys: ['creature-forge-boar', 'creature-vault-leviathan'],
  },
  {
    id: 'ruins-guardian', icon: '🗿',
    nameTr: 'Harabe Bekçisi', nameAr: 'حارس الأطلال',
    descTr: 'Bekçi koşulu da ister: +C, mutlak değer, tanım kümesi unutulmaz.',
    descAr: 'الحارس يطلب الشرط أيضا: الثابت والقيمة المطلقة والمجال لا تنسى.',
    demandTr: 'Kuralı koşuluyla söyle, yoksa geçemezsin.',
    demandAr: 'قل القاعدة مع شرطها وإلا لن تمر.',
    flashMode: 'parts', flashRounds: 2, flashMs: 950, ruleCount: 1,
    timerSec: 0, stakeInsight: 12, stakeMaterials: 1, rewardInsight: 20,
    recoversStolen: true, prefilled: 0, conditionTile: true,
    nearMissBank: false, figureKeys: ['enemy-skeleton-warrior'],
  },
  {
    id: 'festival-lanterns', icon: '🏮',
    nameTr: 'Festival Fenerleri', nameAr: 'فوانيس المهرجان',
    descTr: 'Fenerler ritimle parlar; vuruşu yakala, kuralı ezberden yaz.',
    descAr: 'تلمع الفوانيس على الإيقاع؛ التقط النبضة واكتب القاعدة من ذاكرتك.',
    demandTr: 'Ritmi tut: sin, cos, eksi sin, eksi cos!',
    demandAr: 'حافظ على الإيقاع: جيب، جيب تمام، سالب الجيب، سالب جيب التمام!',
    flashMode: 'rhythm', flashRounds: 2, flashMs: 620, ruleCount: 1,
    timerSec: 0, stakeInsight: 0, stakeMaterials: 0, rewardInsight: 14,
    recoversStolen: false, prefilled: 0, conditionTile: false,
    nearMissBank: false, figureKeys: ['creature-wild-mushnub'],
  },
  {
    id: 'rival-duel', icon: '⚔️',
    nameTr: 'Rakip Düellosu', nameAr: 'مبارزة المنافس',
    descTr: 'Rakip eğitmen senden hızlı üretmeye çalışır; bahsi kazan!',
    descAr: 'المدرب المنافس يحاول أن ينتج أسرع منك؛ اربح الرهان!',
    demandTr: 'Benimle yarış: önce doğru ezberden yazan kazanır!',
    demandAr: 'تسابق معي: من ينتج صحيحة أولا يفوز!',
    flashMode: 'parts', flashRounds: 1, flashMs: 850, ruleCount: 1,
    timerSec: 30, stakeInsight: 20, stakeMaterials: 0, rewardInsight: 30,
    recoversStolen: true, prefilled: 0, conditionTile: false,
    nearMissBank: true, figureKeys: ['enemy-skeleton-warrior'],
  },
  {
    id: 'lost-traveler', icon: '🧭',
    nameTr: 'Kayıp Yolcu', nameAr: 'المسافر التائه',
    descTr: 'Yolcuya kuralı öğret: örnek parlar, eksikleri sen tamamlarsın.',
    descAr: 'علم المسافر القاعدة: يلمع المثال وتكمل أنت الناقص.',
    demandTr: 'Yolumu kaybettim… bu kuralı bana öğretir misin?',
    demandAr: 'ضللت طريقي… هل تعلمني هذه القاعدة؟',
    flashMode: 'faded', flashRounds: 1, flashMs: 1300, ruleCount: 1,
    timerSec: 0, stakeInsight: 0, stakeMaterials: 0, rewardInsight: 12,
    recoversStolen: false, prefilled: 0.5, conditionTile: false,
    nearMissBank: false, figureKeys: ['creature-wild-blob'],
  },
  {
    id: 'mimic-chest', icon: '🧰',
    nameTr: 'Taklitçi Sandık', nameAr: 'الصندوق المقلد',
    descTr: 'Sandık canlandı! Benzer ikizleri ayırt et, hazineyi kap.',
    descAr: 'الصندوق حي! ميز بين التوائم المتشابهة واخطف الكنز.',
    demandTr: 'Hangisi gerçek kural? Yanlış ikiz jetonunu yer!',
    demandAr: 'أيها القاعدة الحقيقية؟ التوأم الخاطئ يأكل رمزك!',
    flashMode: 'parts', flashRounds: 2, flashMs: 900, ruleCount: 1,
    timerSec: 0, stakeInsight: 15, stakeMaterials: 1, rewardInsight: 22,
    recoversStolen: true, prefilled: 0, conditionTile: false,
    nearMissBank: true, figureKeys: ['enemy-spider'],
  },
  {
    id: 'night-wolves', icon: '🐺',
    nameTr: 'Gece Kurtları', nameAr: 'ذئاب الليل',
    descTr: 'Tekrarlarını yaptıysan kurtlar zayıf; yapmadıysan bahis büyük.',
    descAr: 'إن راجعت دروسك فالذئاب ضعيفة، وإلا فالرهان كبير.',
    demandTr: 'Gece bizim! Kuralı söyle de kampına dön!',
    demandAr: 'الليل لنا! قل القاعدة وعد إلى مخيمك!',
    flashMode: 'parts', flashRounds: 1, flashMs: 850, ruleCount: 1,
    timerSec: 40, stakeInsight: 18, stakeMaterials: 1, rewardInsight: 18,
    recoversStolen: true, prefilled: 0, conditionTile: false,
    nearMissBank: false,
    figureKeys: ['enemy-spider', 'enemy-snake'],
  },
  {
    id: 'wandering-sage', icon: '🧙',
    nameTr: 'Gezgin Bilge', nameAr: 'الحكيم الجوال',
    descTr: 'Bilge çözümlü örneği gösterir, sonra desteği çekip üretmeni ister.',
    descAr: 'يعرض الحكيم مثالا محلولا ثم يسحب الدعم ويطلب منك كتابة الجواب من الذاكرة.',
    demandTr: 'Örneğe bak, sonra aynısını ezberden yap.',
    demandAr: 'انظر إلى المثال ثم افعل مثله من الذاكرة.',
    flashMode: 'faded', flashRounds: 1, flashMs: 1500, ruleCount: 1,
    timerSec: 0, stakeInsight: 0, stakeMaterials: 0, rewardInsight: 16,
    recoversStolen: false, prefilled: 0.34, conditionTile: false,
    nearMissBank: false, figureKeys: ['creature-crystal-owl'],
  },
  {
    id: 'echo-mimic', icon: '🪞',
    nameTr: 'Yankı Taklitçisi', nameAr: 'مقلد الصدى',
    descTr: 'Taklitçi kuralını bir işareti değişmiş hâliyle tekrarlar; sessizken yaklaşır, doğru işareti ezberden yazince donar.',
    descAr: 'يكرر المقلد قاعدتك مع تغيير إشارة واحدة؛ يقترب في الصمت ويتجمد عندما تكتب من ذاكرتك الإشارة الصحيحة من الذاكرة.',
    demandTr: 'Ben senim… işaretim doğru, değil mi?',
    demandAr: 'أنا أنت… إشارتي صحيحة، أليس كذلك؟',
    flashMode: 'parts', flashRounds: 2, flashMs: 900, ruleCount: 1,
    timerSec: 50, stakeInsight: 14, stakeMaterials: 1, rewardInsight: 24,
    recoversStolen: true, prefilled: 0, conditionTile: false,
    nearMissBank: true, figureKeys: ['enemy-elf'],
  },
  {
    id: 'asymptote-stalker', icon: '📈',
    nameTr: 'Asimptot Avcısı', nameAr: 'مطارد خط التقارب',
    descTr: 'Avcı 1/x gibi yaklaşır: limit adımlarını ürettikçe asla varamaz, üretmeyi bırakırsan varır.',
    descAr: 'يقترب المطارد مثل واحد على س: ما دمت تكتب من ذاكرتك خطوات النهاية لا يصل أبدا، وإن توقفت وصل.',
    demandTr: 'Yaklaşıyorum… ama asla varamıyorum. Üretmeye devam et!',
    demandAr: 'أقترب… لكن لا أصل أبدا. واصل كتابة الجواب من الذاكرة!',
    flashMode: 'sequence', flashRounds: 2, flashMs: 850, ruleCount: 1,
    timerSec: 55, stakeInsight: 16, stakeMaterials: 1, rewardInsight: 26,
    recoversStolen: true, prefilled: 0, conditionTile: true,
    nearMissBank: false, figureKeys: ['enemy-snake'],
  },
  {
    id: 'denominator-spider', icon: '🕷️',
    nameTr: 'Payda Örümceği', nameAr: 'عنكبوت المقام',
    descTr: 'Örümceğin bacakları paydadır: her doğru karo bir bacağı katlar, yanlış karo bacağı geri büyütür.',
    descAr: 'أرجل العنكبوت هي المقام: كل قطعة صحيحة تطوي رجلا، والقطعة الخاطئة تعيد نموها.',
    demandTr: 'Paydayı sadeleştir, bacaklarım katlansın!',
    demandAr: 'بسط المقام لتنطوي أرجلي!',
    flashMode: 'parts', flashRounds: 2, flashMs: 900, ruleCount: 1,
    timerSec: 60, stakeInsight: 14, stakeMaterials: 1, rewardInsight: 24,
    recoversStolen: true, prefilled: 0, conditionTile: true,
    nearMissBank: true, figureKeys: ['enemy-spider'],
  },
  {
    id: 'derivative-hound', icon: '🐺',
    nameTr: 'Türev Tazısı', nameAr: 'كلب المشتقة',
    descTr: 'Tazı hızını okur, nereye gideceğini tahmin eder; türevi üretince kapılar açılır, tazı yavaşlar.',
    descAr: 'يقرأ الكلب سرعتك ويتنبأ بوجهتك؛ عندما تكتب من ذاكرتك المشتقة تفتح الأبواب ويبطأ الكلب.',
    demandTr: 'Nereye koşacağını biliyorum! Türevi söyle de yavaşlayayım.',
    demandAr: 'أعرف إلى أين ستركض! قل المشتقة لأبطئ.',
    flashMode: 'parts', flashRounds: 1, flashMs: 800, ruleCount: 1,
    timerSec: 40, stakeInsight: 16, stakeMaterials: 1, rewardInsight: 26,
    recoversStolen: true, prefilled: 0, conditionTile: false,
    nearMissBank: true, figureKeys: ['enemy-predator'],
  },
];
export const ENCOUNTER_BY_ID: Record<EncounterTypeId, EncounterType> =
  Object.fromEntries(ENCOUNTER_TYPES.map((e) => [e.id, e])) as
  Record<EncounterTypeId, EncounterType>;

// ---------------------------------------------------------------------------
// Flash sequence: partition the full answer into flashing parts.
// ---------------------------------------------------------------------------
export interface FlashPlan {
  ruleId: string;
  promptTex: string;
  /** Answer tiles/fragments in order; join('') === fullAnswer exactly. */
  parts: string[];
  fullAnswer: string;
  /** Production bank: parts + distractors, seeded shuffle. */
  bank: string[];
  /** Indices pre-filled for faded production. */
  prefilledIndices: number[];
  conditionTile: string | null;
  /**
   * v2.4 creative modifiers attached to this plan (optional and
   * backwards-compatible: absent = plain v2.3 encounter). See the
   * modifier pool at the end of this file; modifiers never change
   * `parts`/`fullAnswer`, only how production is staged.
   */
  modifiers?: EncounterModifier[];
  /**
   * Casting order as part indices when a modifier reorders
   * production (shielded: condition tile first). The final written
   * statement always stays in canonical `parts` order.
   */
  productionOrder?: number[];
  /** Tile-thief: index into `parts` held hostage until the rest is recited. */
  stolenTileIndex?: number | null;
  /** Splitter: production rounds as part-index groups, in order. */
  splitRounds?: number[][];
  /** Timer after modifiers (timer curse); absent = type timer rules. */
  modifierTimerSec?: number;
  /** Extra reward for beating modifiers (bonus only, never extra stake). */
  modifierRewardBonus?: { insight: number; tokens: number };
}

/**
 * Split a single-tile answer into SEMANTIC fragments (v2.3, AUDIT
 * Bug 3): cuts only at brace-depth-0 boundaries where both sides are
 * complete TeX on their own — after a leading sign/coefficient,
 * before a top-level command, after a function atom (`\cos` | ` x`,
 * `\sec^2` | ` x`), before a top-level operator, or after a closed
 * group. Never mid-command, never inside braces/brackets, never
 * before `^`/`_`. When no safe cut exists the tile stays whole
 * (e.g. `\frac{1}{2\sqrt{x}}`, `\infty`) — flashing the whole answer
 * is correct; flashing `\in` + `fty` (renders "∈ fty") is not.
 * Concatenation is always exactly the input.
 */
const FUNCTION_COMMANDS = new Set([
  'sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'ln', 'log',
  'arcsin', 'arccos', 'arctan', 'exp',
]);

export function fragmentTile(tex: string): string[] {
  if (tex.length <= 2) return [tex];
  const candidates = new Set<number>();
  // Leading sign / signed coefficient: `-` | `\sin x`, `-2` | `\sin x`,
  // `5` | `x^4`. Never when the rest starts with ^/_ (would orphan it).
  const lead = /^[+-]?\d+/.exec(tex) ?? /^[+-]/.exec(tex);
  if (lead && lead[0].length < tex.length
    && /[A-Za-z\\(]/.test(tex[lead[0].length] as string)) {
    candidates.add(lead[0].length);
  }
  let depth = 0; // {} groups
  let bracket = 0; // [] optional args, e.g. \sqrt[3]{x}
  for (let i = 0; i < tex.length; i++) {
    const ch = tex[i] as string;
    if (ch === '\\') {
      const cmd = /^[A-Za-z]+/.exec(tex.slice(i + 1))?.[0] ?? '';
      const cmdEnd = i + 1 + cmd.length;
      if (depth === 0 && bracket === 0 && i > 0
        && /[0-9A-Za-z})]/.test(tex[i - 1] as string)) {
        candidates.add(i); // `2^x` | `\ln 2`
      }
      if (depth === 0 && bracket === 0 && FUNCTION_COMMANDS.has(cmd)) {
        // Function atom: command + optional ^/_ atom, then its argument.
        let j = cmdEnd;
        if (tex[j] === '^' || tex[j] === '_') {
          j++;
          if (tex[j] === '{') {
            let d = 0;
            while (j < tex.length) {
              if (tex[j] === '{') d++;
              else if (tex[j] === '}' && --d === 0) { j++; break; }
              j++;
            }
          } else if (tex[j] === '\\') {
            j += 1 + (/^[A-Za-z]+/.exec(tex.slice(j + 1))?.[0].length ?? 0);
          } else j++;
        }
        const rest = tex.slice(j);
        // Keep `\ln 2` together (numeric argument); split `\cos` | ` x`.
        if (/^\s*[A-Za-z(|]/.test(rest)) candidates.add(j);
      }
      i = cmdEnd - 1;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0 && bracket === 0 && i + 1 < tex.length
        && /[A-Za-z0-9\\(]/.test(tex[i + 1] as string)) {
        candidates.add(i + 1); // `\frac{1}{3}` | `e^{3x}`
      }
    } else if (ch === '[') bracket++;
    else if (ch === ']') bracket--;
    else if (depth === 0 && bracket === 0 && i > 0) {
      if ('+-='.includes(ch)
        && !'^_({=+-*/'.includes(tex[i - 1] as string)) {
        candidates.add(i); // `x\ln x` | `-x`
      } else if (ch === ')' && i + 1 < tex.length
        && /[A-Za-z0-9\\]/.test(tex[i + 1] as string)) {
        candidates.add(i + 1); // `(x-1)` | `e^x`
      }
    }
  }
  const cuts = [...candidates]
    .filter((c) => c > 0 && c < tex.length)
    .sort((a, b) => a - b)
    .filter((c, idx, arr) => idx === 0 || c - (arr[idx - 1] as number) >= 1);
  if (cuts.length === 0) return [tex];
  // At most 3 parts: keep the first and last semantic boundaries.
  const chosen = cuts.length <= 2 ? cuts : [cuts[0] as number, cuts[cuts.length - 1] as number];
  const parts: string[] = [];
  let prev = 0;
  for (const cut of chosen) {
    parts.push(tex.slice(prev, cut));
    prev = cut;
  }
  parts.push(tex.slice(prev));
  const clean = parts.filter((part) => part.trim().length > 0);
  return clean.join('') === tex ? clean : [tex];
}

/**
 * Per-rule condition tiles (v2.3): mathematically true for the exact
 * rule instance, or null when the rule needs no condition. Replaces
 * the old per-family table, which demanded `\cos x \ne 0` for sin/cos
 * derivatives and `x \in \mathbb{R}` for sqrt/reciprocal (both false
 * teaching). Indefinite-integral rules already carry `+C` as a tile;
 * FTC / improper integrals must NOT get one.
 */
const CONDITION_BY_RULE: Record<string, (string | null)[]> = {
  sqrt: ['x>0', 'x\\ne 0'],
  reciprocal: ['x\\ne 0', 'x\\ne 0'],
  tan: ['\\cos x\\ne 0', '\\sin x\\ne 0'],
  arcsin: ['-1<x<1', '-1<x<1'],
  'trig-identity': [null, '\\cos x\\ne 0'],
  ln: ['x>0', 'x\\ne 0'],
  'log-a': ['x>0', 'x>0'],
  quotient: ['x\\ne -1', 'x\\ne 0'],
  'limit-sinx': ['x\\ne 0', 'x\\ne 0'],
};
const PLUS_C_RULES = new Set([
  'int-power', 'int-reciprocal', 'int-exp', 'int-sin', 'int-cos',
  'int-substitution', 'int-parts',
]);

export function conditionTileFor(
  rule: Rule, instanceIndex: number,
): string | null {
  if (PLUS_C_RULES.has(rule.id)) return '+C';
  const list = CONDITION_BY_RULE[rule.id];
  if (!list) return null;
  return list[instanceIndex % list.length] ?? null;
}

/**
 * Build the flash plan for one rule instance. Parts partition the
 * full answer exactly (tiles, or fragments of a single tile, plus the
 * condition tile when the encounter demands it). The bank adds the
 * instance distractors (near-miss lookalikes) — assembling the exact
 * sequence is production, never a pick-one MCQ.
 */
export function buildFlashPlan(
  rule: Rule, instanceIndex: number, type: EncounterType, seedKey: string,
  modifiers?: readonly EncounterModifier[],
): FlashPlan {
  const inst = rule.instances[instanceIndex % rule.instances.length]
    ?? (rule.instances[0] as Rule['instances'][number]);
  let parts = inst.tiles.length >= 2
    ? [...inst.tiles]
    : fragmentTile(inst.tiles[0] ?? '');
  const conditionTile = type.conditionTile
    ? conditionTileFor(rule, instanceIndex) : null;
  if (conditionTile && !parts.join('').includes(conditionTile)) {
    // Separated from the answer so the full statement reads correctly.
    parts = [...parts, `,\\quad ${conditionTile}`];
  }
  const fullAnswer = parts.join('');
  const rand = rng(hashSeed(`${seedKey}|bank|${rule.id}`));
  const distractors = type.nearMissBank
    ? [...inst.distractors, ...inst.wrongAnswers]
    : [...inst.distractors];
  const bank = [...parts, ...distractors.filter((d) => !parts.includes(d))];
  for (let i = bank.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = bank[i] as string;
    bank[i] = bank[j] as string;
    bank[j] = tmp;
  }
  const prefilledCount = Math.floor(parts.length * type.prefilled);
  const prefilledIndices = Array.from(
    { length: prefilledCount }, (_, i) => i);
  const plan: FlashPlan = {
    ruleId: rule.id, promptTex: inst.promptTex, parts, fullAnswer,
    bank, prefilledIndices, conditionTile,
  };
  // v2.4: optional modifier layer. Omitted/empty = exact v2.3 plan.
  return modifiers && modifiers.length > 0
    ? applyModifiersToPlan(plan, modifiers, {
      seedKey, baseTimerSec: type.timerSec,
    })
    : plan;
}

/** Exact-sequence production check (order matters, no partial credit). */
export function checkProduction(plan: FlashPlan, assembled: string[]): boolean {
  return assembled.length === plan.parts.length
    && assembled.every((tile, i) => tile === plan.parts[i]);
}

// ---------------------------------------------------------------------------
// Rule selection: due + weakest first (director), zero-knowledge safe.
// ---------------------------------------------------------------------------
export function pickEncounterRules(
  progress: Record<string, RuleProgress>, count: number,
  seedKey: string, now = Date.now(),
): Rule[] {
  const due = dueQueue(progress, now)
    .map((id) => RULES.find((r) => r.id === id))
    .filter((r): r is Rule => r !== undefined);
  const rest = [...RULES]
    .filter((r) => !due.includes(r))
    .sort((a, b) => weaknessScore(progress[b.id]) - weaknessScore(progress[a.id])
      || (hashSeed(`${seedKey}|${a.id}`) % 997)
        - (hashSeed(`${seedKey}|${b.id}`) % 997));
  const ordered = [...due, ...rest];
  return ordered.slice(0, Math.max(1, count));
}

/** Extra flash round when the rule was never seen (teach before demand). */
export function flashRoundsFor(
  type: EncounterType, progress: Record<string, RuleProgress>,
  ruleId: string, firstEver: boolean,
): number {
  const unseen = !progress[ruleId] || progress[ruleId]?.casts === 0;
  return type.flashRounds + (unseen ? 1 : 0) + (firstEver ? 1 : 0);
}

// ---------------------------------------------------------------------------
// Stakes: forgiving loss into a recoverable stolen pool.
// ---------------------------------------------------------------------------
export interface EncounterLedger {
  stolenInsight: number;
  /** Tokens bandits/mimics/wolves stole — recoverable by revenge. */
  stolenTokens: number;
  stolenMaterials: Partial<Record<MaterialId, number>>;
  completed: Partial<Record<EncounterTypeId, number>>;
  /** epoch ms of last trigger per type (director cooldowns). */
  lastAt: Partial<Record<EncounterTypeId, number>>;
}
export const freshLedger = (): EncounterLedger => ({
  stolenInsight: 0, stolenTokens: 0, stolenMaterials: {},
  completed: {}, lastAt: {},
});

export interface EncounterOutcome {
  success: boolean;
  insightDelta: number;
  tokensDelta: number;
  materialsDelta: Partial<Record<MaterialId, number>>;
  recoveredInsight: number;
  ledger: EncounterLedger;
}

/**
 * Resolve stakes. Failure moves the wager into the stolen pool
 * (capped by what the player actually has — never negative, never
 * debt); the first-ever encounter of a staking type is gentle (no
 * loss). Success pays the reward and, for revenge types, returns the
 * whole stolen pool. Materials lost are the rule-family tokens.
 */
export function resolveEncounter(
  ledger: EncounterLedger, type: EncounterType, success: boolean,
  wallet: {
    insight: number; tokens?: number;
    materials: Partial<Record<MaterialId, number>>;
  },
  familyMaterial: MaterialId, now = Date.now(),
  opts: { training?: boolean; gentle?: boolean;
    bonus?: { insight: number; tokens: number } } = {},
): EncounterOutcome {
  const next: EncounterLedger = {
    stolenInsight: ledger.stolenInsight,
    stolenTokens: ledger.stolenTokens ?? 0,
    stolenMaterials: { ...ledger.stolenMaterials },
    completed: { ...ledger.completed },
    lastAt: { ...ledger.lastAt, [type.id]: now },
  };
  const firstEver = (ledger.completed[type.id] ?? 0) === 0
    || opts.gentle === true; // guard partner shield: stake-free
  if (opts.training) {
    // Manual catalogue = training (v2.3 farm closure): cooldown and
    // completion still stamp, but no tokens/insight/materials move in
    // either direction and the stolen pool is untouched — stake-0
    // types can no longer be farmed from a menu.
    next.completed[type.id] = (next.completed[type.id] ?? 0) + 1;
    return {
      success, insightDelta: 0, tokensDelta: 0, materialsDelta: {},
      recoveredInsight: 0, ledger: next,
    };
  }
  let insightDelta = 0;
  let tokensDelta = 0;
  let recoveredInsight = 0;
  const materialsDelta: Partial<Record<MaterialId, number>> = {};
  if (success) {
    insightDelta += type.rewardInsight;
    tokensDelta += 10; // encounter win pays tokens (production-earned)
    // Modifier bonus (v2.5): harder staging pays more, success only.
    insightDelta += Math.max(0, opts.bonus?.insight ?? 0);
    tokensDelta += Math.max(0, opts.bonus?.tokens ?? 0);
    if (type.recoversStolen && next.stolenTokens > 0) {
      tokensDelta += next.stolenTokens;
      next.stolenTokens = 0;
    }
    if (type.recoversStolen && next.stolenInsight > 0) {
      recoveredInsight = next.stolenInsight;
      insightDelta += recoveredInsight;
      next.stolenInsight = 0;
    }
    if (type.recoversStolen) {
      for (const [m, n] of Object.entries(next.stolenMaterials)) {
        if ((n ?? 0) > 0) materialsDelta[m as MaterialId] = n;
      }
      next.stolenMaterials = {};
    }
    next.completed[type.id] = (next.completed[type.id] ?? 0) + 1;
  } else if (!firstEver) {
    const lostInsight = Math.min(type.stakeInsight, Math.max(0, wallet.insight));
    insightDelta -= lostInsight;
    next.stolenInsight += lostInsight;
    // Bandits steal tokens too — into the same recoverable pool.
    if (type.stakeInsight > 0) {
      const lostTokens = Math.min(12, Math.max(0, wallet.tokens ?? 0));
      tokensDelta -= lostTokens;
      next.stolenTokens += lostTokens;
    }
    const have = wallet.materials[familyMaterial] ?? 0;
    const lostMat = Math.min(type.stakeMaterials, Math.max(0, have));
    if (lostMat > 0) {
      materialsDelta[familyMaterial] = -lostMat;
      next.stolenMaterials[familyMaterial] =
        (next.stolenMaterials[familyMaterial] ?? 0) + lostMat;
    }
    next.completed[type.id] = (next.completed[type.id] ?? 0) + 1;
  } else {
    // Gentle first encounter: no loss, but it counts as met.
    next.completed[type.id] = (next.completed[type.id] ?? 0) + 1;
  }
  return { success, insightDelta, tokensDelta, materialsDelta, recoveredInsight, ledger: next };
}

// ---------------------------------------------------------------------------
// Director: seeded sites on the roads + travel ambushes + cooldowns.
// ---------------------------------------------------------------------------
export interface EncounterSite {
  id: string;
  typeId: EncounterTypeId;
  x: number; z: number;
}

export const ENCOUNTER_COOLDOWN_MS = 90_000;
/** Legacy distance floor; pacing is time-based in lib/director.ts. */
export const AMBUSH_TRAVEL_M = 90;

/**
 * Authored near-spawn anchors (v2.3): a visible training challenge
 * 15–25m from spawn (0,9) plus gentle variety on the first walk, so
 * minute one already shows a marked site — not a blind overlay.
 */
export const AUTHORED_SITES: EncounterSite[] = [
  { id: 'anchor-training', typeId: 'bandit-ambush', x: 13, z: -7 },
  { id: 'anchor-merchant', typeId: 'merchant-caravan', x: -19, z: -13 },
  { id: 'anchor-shrine', typeId: 'shrine-echoes', x: 25, z: 19 },
  { id: 'anchor-sage', typeId: 'wandering-sage', x: -27, z: 21 },
];

/**
 * 28 visible sites: 4 authored near spawn + 24 seeded rings
 * (34–70m and 90–150m out), types rotating through the whole
 * catalogue. Every site is drawn in-world (ring + pillar) and on
 * the radar/map; trigger radius is director.SITE_RADIUS_M (11m).
 */
export function encounterSites(seed = 20261222): EncounterSite[] {
  const rand = rng(hashSeed(`encounter-sites|${seed}`));
  const sites: EncounterSite[] = [...AUTHORED_SITES];
  for (let i = 0; i < 24; i++) {
    const ring = i < 12 ? 0 : 1;
    const angle = (i % 12) / 12 * Math.PI * 2 + rand() * 0.35;
    const dist = ring === 0 ? 34 + rand() * 36 : 90 + rand() * 60;
    const type = ENCOUNTER_TYPES[i % ENCOUNTER_TYPES.length] as EncounterType;
    sites.push({
      id: `site-${i}`, typeId: type.id,
      x: Math.cos(angle) * dist, z: Math.sin(angle) * dist,
    });
  }
  return sites;
}

export function nearestSite(
  sites: EncounterSite[], x: number, z: number, radius = 11,
): EncounterSite | null {
  let best: EncounterSite | null = null;
  let bestD = radius;
  for (const site of sites) {
    const d = Math.hypot(x - site.x, z - site.z);
    if (d < bestD) { bestD = d; best = site; }
  }
  return best;
}

/** Milliseconds until a type may trigger again (0 = ready). */
export function cooldownRemainingMs(
  ledger: EncounterLedger, typeId: EncounterTypeId, now = Date.now(),
  cooldownMs = ENCOUNTER_COOLDOWN_MS,
): number {
  const last = ledger.lastAt[typeId];
  if (last === undefined) return 0;
  return Math.max(0, cooldownMs - (now - last));
}

/** Cooldown gate: a type cannot retrigger inside its cooldown. */
export function directorAllows(
  ledger: EncounterLedger, typeId: EncounterTypeId, now = Date.now(),
  cooldownMs = ENCOUNTER_COOLDOWN_MS,
): boolean {
  const last = ledger.lastAt[typeId];
  return last === undefined || now - last >= cooldownMs;
}

/**
 * Legacy travel roll, widened to ALL 12 types (v2.3, AUDIT Bug 2:
 * walking could only ever produce 4 types). The live pacing
 * director is lib/director.ts; this stays deterministic per
 * (seed, count) for compatibility/tests.
 */
export function travelAmbush(
  travelledM: number, encounterCount: number, isNight: boolean,
  seed = 20261222,
): EncounterTypeId | null {
  if (travelledM < AMBUSH_TRAVEL_M) return null;
  const weights: [EncounterTypeId, number][] = ENCOUNTER_TYPES.map((t) => [
    t.id,
    t.id === 'night-wolves' ? (isNight ? 26 : 2)
      : t.id === 'bandit-ambush' ? 16 : 10,
  ]);
  const total = weights.reduce((a, [, w]) => a + w, 0);
  let roll = hashSeed(`ambush|${seed}|${encounterCount}`) % total;
  for (const [id, w] of weights) {
    if (roll < w) return id;
    roll -= w;
  }
  return 'bandit-ambush';
}

// ---------------------------------------------------------------------------
// v2.4 creative encounter modifiers (additive layer, production only).
//
// A modifier is a surprising twist staged AROUND the same flash ->
// produce core: it never changes the correct answer, never turns
// production into a pick-one MCQ, and never raises the stake. It
// only changes how production is performed (a tile held hostage, a
// condition demanded first, a clock fed by correct tiles...) and
// pays a bonus on success. First-ever and training encounters get
// none: teach first, surprise later. Selection is seeded and
// deterministic per (seedKey, difficulty, context), so a given road
// ambush always rolls the same twist and tests can pin it.
//
// Difficulty contract:
//   1 = gentle: 0 or 1 playful modifier (splitter / combo chain)
//   2 = exactly 1 modifier from the wider pool
//   3 = exactly 2 compatible modifiers (night unlocks the stalker)
// Friendly figures (merchant, shrine, festival, traveler, sage)
// only ever receive playful modifiers — the sage does not curse you.
// ---------------------------------------------------------------------------

export type EncounterModifierId =
  | 'tile-thief' | 'mirror-sign' | 'splitter' | 'shielded-condition'
  | 'timer-curse' | 'terrain-hazard' | 'horror-stalker' | 'combo-chain';

export type ModifierDifficulty = 1 | 2 | 3;

/** How the modifier hooks into production (UI/engine staging cue). */
export type ModifierProductionHook =
  | 'steal-one-tile-until-rest-recited'
  | 'add-sign-flipped-decoys'
  | 'split-production-into-two-rounds'
  | 'condition-tile-first'
  | 'shorter-timer-refunded-by-correct-tiles'
  | 'hazard-advances-on-wrong-retreats-on-correct'
  | 'stalker-approaches-when-idle-retreats-on-correct'
  | 'three-linked-productions-multiply-reward';

export interface EncounterModifier {
  id: EncounterModifierId;
  icon: string;
  nameTr: string; nameAr: string;
  descTr: string; descAr: string;
  /** Telegraph line shown before production starts (no surprise rules). */
  telegraphTr: string; telegraphAr: string;
  /** Lowest difficulty tier that may roll this modifier. */
  minDifficulty: ModifierDifficulty;
  /** Base selection weight (affinity types double it). */
  weight: number;
  /** Hostile twists never attach to friendly figures. */
  tone: 'hostile' | 'any';
  nightOnly: boolean;
  /** Encounter types this twist fits thematically (weight x2). */
  affinityTypeIds: EncounterTypeId[];
  /** Modifiers that must never stack with this one (symmetric). */
  conflictsWith: EncounterModifierId[];
  productionHook: ModifierProductionHook;
  /** Extra flash rounds the staging needs (splitter teaches halves). */
  extraFlashRounds: number;
  /** Timer multiplier when the encounter is timed (1 = unchanged). */
  timerScale: number;
  /** Timer imposed when the encounter is untimed (0 = stays untimed). */
  imposedTimerSec: number;
  /** Seconds refunded per correctly placed tile (timer curse). */
  secondsPerCorrectTile: number;
  /** Linked productions in a row (combo chain; 0 = not applicable). */
  chainLength: number;
  /** Flash-duration multiplier per chain step (1 = unchanged). */
  flashMsScalePerStep: number;
  /** Success bonus. Modifiers pay more; they never stake more. */
  rewardBonusInsight: number;
  rewardBonusTokens: number;
}

export const ENCOUNTER_MODIFIERS: EncounterModifier[] = [
  {
    id: 'tile-thief', icon: '🦊',
    nameTr: 'Karo Hırsızı', nameAr: 'سارق القطعة',
    descTr: 'Hırsız gerekli bir karoyu kapıp saklar; kalanları ezberden yaz, karo geri gelince onu da yerine koyarak kuralı tamamla.',
    descAr: 'يخطف السارق قطعة لازمة ويخفيها؛ اكتب الباقي من ذاكرتك من الذاكرة، وعندما تعود القطعة ضعها في مكانها لتكمل القاعدة.',
    telegraphTr: 'Bir karo eksik! Önce kalanları ezberden yaz.',
    telegraphAr: 'قطعة ناقصة! اكتب الباقي من ذاكرتك من الذاكرة أولا.',
    minDifficulty: 2, weight: 12, tone: 'hostile', nightOnly: false,
    affinityTypeIds: ['bandit-ambush', 'mimic-chest'],
    conflictsWith: ['shielded-condition'],
    productionHook: 'steal-one-tile-until-rest-recited',
    extraFlashRounds: 0, timerScale: 1, imposedTimerSec: 0,
    secondsPerCorrectTile: 0, chainLength: 0, flashMsScalePerStep: 1,
    rewardBonusInsight: 8, rewardBonusTokens: 4,
  },
  {
    id: 'mirror-sign', icon: '🪞',
    nameTr: 'Ayna Düşmanı', nameAr: 'عدو المرآة',
    descTr: 'Ayna, işaretlerin ikizlerini karoların arasına karıştırır; gerçek işareti ezberden yaz, aynanın yalanına kanma.',
    descAr: 'تخلط المرآة توائم الإشارات بين القطع؛ اكتب الإشارة من ذاكرتك الحقيقية من الذاكرة ولا تنخدع بكذب المرآة.',
    telegraphTr: 'İşaretler aynalandı! Hangisi gerçek?',
    telegraphAr: 'انعكست الإشارات! أيها الحقيقي؟',
    minDifficulty: 2, weight: 10, tone: 'hostile', nightOnly: false,
    affinityTypeIds: ['rival-duel', 'mimic-chest'],
    conflictsWith: [],
    productionHook: 'add-sign-flipped-decoys',
    extraFlashRounds: 0, timerScale: 1, imposedTimerSec: 0,
    secondsPerCorrectTile: 0, chainLength: 0, flashMsScalePerStep: 1,
    rewardBonusInsight: 8, rewardBonusTokens: 4,
  },
  {
    id: 'splitter', icon: '🧩',
    nameTr: 'Bölünen Düşman', nameAr: 'العدو المنقسم',
    descTr: 'Düşman ikiye bölünür: kuralı iki yarı hâlinde, sırayla ve ezberden yaz.',
    descAr: 'ينقسم العدو إلى اثنين: اكتب القاعدة من ذاكرتك في نصفين، واحدا بعد الآخر، من الذاكرة.',
    telegraphTr: 'İkiye bölündü! Önce ilk yarı.',
    telegraphAr: 'انقسم إلى اثنين! النصف الأول أولا.',
    minDifficulty: 1, weight: 12, tone: 'any', nightOnly: false,
    affinityTypeIds: ['festival-lanterns', 'shrine-echoes'],
    conflictsWith: [],
    productionHook: 'split-production-into-two-rounds',
    extraFlashRounds: 1, timerScale: 1, imposedTimerSec: 0,
    secondsPerCorrectTile: 0, chainLength: 0, flashMsScalePerStep: 1,
    rewardBonusInsight: 6, rewardBonusTokens: 3,
  },
  {
    id: 'shielded-condition', icon: '🛡️',
    nameTr: 'Kalkanlı Bekçi', nameAr: 'الحارس ذو الدرع',
    descTr: 'Kalkan ancak koşul karosu önce üretilirse kırılır; sonra kuralın kendisini ezberden yaz. Son cümle yine doğru sırayla yazılır.',
    descAr: 'لا ينكسر الدرع إلا إذا كتبت من ذاكرتك قطعة الشرط أولا؛ ثم اكتب القاعدة من ذاكرتك نفسها من الذاكرة. وتكتب الجملة الأخيرة بترتيبها الصحيح.',
    telegraphTr: 'Önce koşulu söyle, kalkan kırılsın!',
    telegraphAr: 'قل الشرط أولا لينكسر الدرع!',
    minDifficulty: 2, weight: 10, tone: 'hostile', nightOnly: false,
    affinityTypeIds: ['ruins-guardian'],
    conflictsWith: ['tile-thief'],
    productionHook: 'condition-tile-first',
    extraFlashRounds: 0, timerScale: 1, imposedTimerSec: 0,
    secondsPerCorrectTile: 0, chainLength: 0, flashMsScalePerStep: 1,
    rewardBonusInsight: 10, rewardBonusTokens: 5,
  },
  {
    id: 'timer-curse', icon: '⏳',
    nameTr: 'Zaman Laneti', nameAr: 'لعنة الزمن',
    descTr: 'Lanet saati kısaltır ama her doğru karo saniye geri kazandırır; üretim saati besler.',
    descAr: 'تقصر اللعنة الوقت، لكن كل قطعة صحيحة تعيد إليك ثواني؛ فكتابة الجواب من الذاكرة يغذي الساعة.',
    telegraphTr: 'Saat lanetli! Doğru karolar zaman kazandırır.',
    telegraphAr: 'الساعة ملعونة! القطع الصحيحة تكسبك وقتا.',
    minDifficulty: 3, weight: 8, tone: 'hostile', nightOnly: false,
    affinityTypeIds: ['herd-stampede', 'storm-shelter', 'rival-duel'],
    conflictsWith: ['horror-stalker'],
    productionHook: 'shorter-timer-refunded-by-correct-tiles',
    extraFlashRounds: 0, timerScale: 0.75, imposedTimerSec: 60,
    secondsPerCorrectTile: 3, chainLength: 0, flashMsScalePerStep: 1,
    rewardBonusInsight: 12, rewardBonusTokens: 6,
  },
  {
    id: 'terrain-hazard', icon: '🌋',
    nameTr: 'Tehlikeli Zemin', nameAr: 'الأرض الخطرة',
    descTr: 'Zemin çatlıyor: her doğru karo tehlikeyi geri iter, her yanlış deneme onu bir adım yaklaştırır; tek hatada asla düşmezsin.',
    descAr: 'الأرض تتشقق: كل قطعة صحيحة تدفع الخطر إلى الخلف، وكل محاولة خاطئة تقربه خطوة؛ ولن تسقط من خطأ واحد أبدا.',
    telegraphTr: 'Zemin çatlıyor! Doğru karolarla onu geri it.',
    telegraphAr: 'الأرض تتشقق! ادفع الخطر إلى الخلف بالقطع الصحيحة.',
    minDifficulty: 2, weight: 10, tone: 'hostile', nightOnly: false,
    affinityTypeIds: ['storm-shelter', 'herd-stampede'],
    conflictsWith: ['horror-stalker'],
    productionHook: 'hazard-advances-on-wrong-retreats-on-correct',
    extraFlashRounds: 0, timerScale: 1, imposedTimerSec: 0,
    secondsPerCorrectTile: 0, chainLength: 0, flashMsScalePerStep: 1,
    rewardBonusInsight: 8, rewardBonusTokens: 4,
  },
  {
    id: 'horror-stalker', icon: '👁️',
    nameTr: 'Gece Avcısı', nameAr: 'مطارد الليل',
    descTr: 'Karanlıkta bir şey yaklaşıyor: sessizlikte yaklaşır, her doğru karoda geri çekilir. Kuralı üret, onu uzak tut.',
    descAr: 'شيء يقترب في الظلام: يتقدم في الصمت ويتراجع مع كل قطعة صحيحة. اكتب القاعدة من ذاكرتك وأبقه بعيدا عنك.',
    telegraphTr: 'Arkada bir şey var… ezberden yazmaya devam et!',
    telegraphAr: 'يوجد شيء خلفك… واصل كتابة الجواب من الذاكرة!',
    minDifficulty: 3, weight: 16, tone: 'hostile', nightOnly: true,
    affinityTypeIds: ['night-wolves'],
    conflictsWith: ['timer-curse', 'terrain-hazard'],
    productionHook: 'stalker-approaches-when-idle-retreats-on-correct',
    extraFlashRounds: 0, timerScale: 1, imposedTimerSec: 0,
    secondsPerCorrectTile: 0, chainLength: 0, flashMsScalePerStep: 1,
    rewardBonusInsight: 14, rewardBonusTokens: 7,
  },
  {
    id: 'combo-chain', icon: '🔗',
    nameTr: 'Zincir Kombo', nameAr: 'سلسلة كتابة الجواب من الذاكرة المتتابع',
    descTr: 'Üç kuralı üst üste üret: her halkada parıltı kısalır, ödül büyür; zincir koparsa yalnızca çarpan sıfırlanır.',
    descAr: 'اكتب ثلاث من ذاكرتك قواعد متتالية: تقصر اللمعة في كل حلقة وتكبر الجائزة؛ وإن انقطعت السلسلة عاد المضاعف وحده إلى البداية.',
    telegraphTr: 'Zinciri koparma: üç üretim üst üste!',
    telegraphAr: 'لا تقطع السلسلة: ثلاثة أجوبة متتالية!',
    minDifficulty: 1, weight: 14, tone: 'any', nightOnly: false,
    affinityTypeIds: ['festival-lanterns', 'rival-duel'],
    conflictsWith: [],
    productionHook: 'three-linked-productions-multiply-reward',
    extraFlashRounds: 0, timerScale: 1, imposedTimerSec: 0,
    secondsPerCorrectTile: 0, chainLength: 3, flashMsScalePerStep: 0.85,
    rewardBonusInsight: 10, rewardBonusTokens: 5,
  },
];

export const MODIFIER_BY_ID: Record<EncounterModifierId, EncounterModifier> =
  Object.fromEntries(ENCOUNTER_MODIFIERS.map((m) => [m.id, m])) as
  Record<EncounterModifierId, EncounterModifier>;

/** Friendly figures only ever receive playful ('any' tone) twists. */
export const FRIENDLY_ENCOUNTER_TYPES: ReadonlySet<EncounterTypeId> = new Set([
  'merchant-caravan', 'shrine-echoes', 'festival-lanterns',
  'lost-traveler', 'wandering-sage',
]);

export interface ModifierContext {
  typeId?: EncounterTypeId;
  isNight?: boolean;
  /** First-ever encounter of its type: teach, never surprise. */
  firstEver?: boolean;
  /** Catalogue training: no modifiers, no bonuses (farm closure). */
  training?: boolean;
  /** Shielded needs a real condition tile; default false (safe). */
  hasConditionTile?: boolean;
  /** Answer part count; splitter/thief need at least 2. */
  partCount?: number;
  /** Mirror needs a sign-bearing tile; pass false to exclude it. */
  hasSignTile?: boolean;
  /** Encounter timer seconds (0 = untimed); informational for curse. */
  timerSec?: number;
  /** Explicit modifier count override (clamped 0-3). */
  count?: number;
  excludeIds?: readonly EncounterModifierId[];
}

export function clampModifierDifficulty(
  difficulty: number,
): ModifierDifficulty {
  if (!Number.isFinite(difficulty)) return 1;
  return Math.min(3, Math.max(1, Math.round(difficulty))) as ModifierDifficulty;
}

/** Modifiers allowed to roll under this difficulty + context. */
export function eligibleModifiers(
  difficulty: number, context: ModifierContext = {},
): EncounterModifier[] {
  if (context.firstEver || context.training) return [];
  const tier = clampModifierDifficulty(difficulty);
  const excluded = new Set(context.excludeIds ?? []);
  const friendly = context.typeId !== undefined
    && FRIENDLY_ENCOUNTER_TYPES.has(context.typeId);
  return ENCOUNTER_MODIFIERS.filter((m) => {
    if (excluded.has(m.id)) return false;
    if (m.minDifficulty > tier) return false;
    if (m.nightOnly && !context.isNight) return false;
    if (friendly && m.tone === 'hostile') return false;
    if (m.id === 'shielded-condition' && !context.hasConditionTile) {
      return false;
    }
    if ((m.id === 'splitter' || m.id === 'tile-thief')
      && context.partCount !== undefined && context.partCount < 2) {
      return false;
    }
    if (m.id === 'mirror-sign' && context.hasSignTile === false) return false;
    return true;
  });
}

/**
 * Seeded modifier selection: same (seedKey, difficulty, context)
 * always rolls the same twist(s), weighted by affinity, without
 * replacement and never stacking conflicting pressure mechanics.
 */
export function selectEncounterModifiers(
  seedKey: string | number, difficulty: number,
  context: ModifierContext = {},
): EncounterModifier[] {
  const pool = eligibleModifiers(difficulty, context);
  if (pool.length === 0) return [];
  const tier = clampModifierDifficulty(difficulty);
  const rand = rng(hashSeed(
    `modifiers|${seedKey}|${tier}|${context.typeId ?? ''}|${context.isNight ? 1 : 0}`));
  let wanted: number;
  if (context.count !== undefined) {
    wanted = Math.min(3, Math.max(0, Math.floor(context.count)));
  } else if (tier === 1) {
    wanted = rand() < 0.45 ? 1 : 0; // gentle: surprise is occasional
  } else if (tier === 2) {
    wanted = 1;
  } else {
    wanted = 2;
  }
  const picked: EncounterModifier[] = [];
  const remaining = [...pool];
  while (picked.length < wanted && remaining.length > 0) {
    const weights = remaining.map((m) => m.weight
      * (context.typeId && m.affinityTypeIds.includes(context.typeId) ? 2 : 1));
    const total = weights.reduce((a, w) => a + w, 0);
    let roll = rand() * total;
    let index = remaining.length - 1;
    for (let i = 0; i < remaining.length; i++) {
      roll -= weights[i] as number;
      if (roll < 0) { index = i; break; }
    }
    const chosen = remaining[index] as EncounterModifier;
    picked.push(chosen);
    // Remove the pick and anything that conflicts with it.
    for (let i = remaining.length - 1; i >= 0; i--) {
      const m = remaining[i] as EncounterModifier;
      if (m.id === chosen.id || chosen.conflictsWith.includes(m.id)
        || m.conflictsWith.includes(chosen.id)) {
        remaining.splice(i, 1);
      }
    }
  }
  return picked;
}

/** Selection derived from a concrete plan + encounter type. */
export function selectModifiersForPlan(
  plan: FlashPlan, type: EncounterType, seedKey: string | number,
  difficulty: number,
  opts: {
    isNight?: boolean; firstEver?: boolean; training?: boolean;
    count?: number;
  } = {},
): EncounterModifier[] {
  return selectEncounterModifiers(seedKey, difficulty, {
    typeId: type.id,
    isNight: opts.isNight ?? false,
    firstEver: opts.firstEver ?? false,
    training: opts.training ?? false,
    count: opts.count,
    hasConditionTile: plan.conditionTile !== null,
    partCount: plan.parts.length,
    hasSignTile: mirrorDecoys(plan).length > 0,
    timerSec: type.timerSec,
  });
}

/** Summed success bonus (bonus only; stakes are never raised). */
export function modifierRewardBonus(
  modifiers: readonly EncounterModifier[],
): { insight: number; tokens: number } {
  return {
    insight: modifiers.reduce((a, m) => a + m.rewardBonusInsight, 0),
    tokens: modifiers.reduce((a, m) => a + m.rewardBonusTokens, 0),
  };
}

export function modifierFlashRounds(
  baseRounds: number, modifiers: readonly EncounterModifier[],
): number {
  return baseRounds
    + modifiers.reduce((a, m) => a + m.extraFlashRounds, 0);
}

/**
 * Flash duration under modifiers: combo steps shorten the flash,
 * but never below a 450ms accessibility floor.
 */
export function modifierFlashMs(
  baseMs: number, modifiers: readonly EncounterModifier[],
  chainStep = 0,
): number {
  let ms = baseMs;
  for (const m of modifiers) {
    if (m.flashMsScalePerStep !== 1 && chainStep > 0) {
      ms *= m.flashMsScalePerStep ** chainStep;
    }
  }
  return Math.max(450, Math.round(ms + 1e-6)); // epsilon: 722.5 rounds up
}

/**
 * Production timer under modifiers: the curse scales a timed
 * encounter (floor 15s, refunds feed it back) or imposes a generous
 * 60s on an untimed one. No curse = base timer unchanged.
 */
export function modifierTimerSec(
  baseTimerSec: number, modifiers: readonly EncounterModifier[],
): number {
  let timer = baseTimerSec;
  for (const m of modifiers) {
    if (m.timerScale !== 1 && timer > 0) {
      timer = Math.max(15, Math.ceil(timer * m.timerScale));
    } else if (timer <= 0 && m.imposedTimerSec > 0) {
      timer = m.imposedTimerSec;
    }
  }
  return timer;
}

/** Pressure track for terrain hazard / horror stalker (0 = safe). */
export const MODIFIER_PRESSURE_MAX = 5;

/**
 * One production beat on the pressure track: a correct tile pushes
 * the hazard/stalker one step back, a wrong attempt (or idle beat
 * for the stalker) lets it one step closer. Capped, forgiving:
 * reaching the cap never instant-fails the encounter by itself.
 */
export function pressureAfterTile(
  pressure: number, correct: boolean,
): number {
  const next = pressure + (correct ? -1 : 1);
  return Math.min(MODIFIER_PRESSURE_MAX, Math.max(0, next));
}

/**
 * Sign-flipped twin of a tile for the mirror enemy, or null when
 * flipping would produce invalid/meaningless TeX (leading-space
 * fragments, condition tiles, separators). The correct tile is
 * never altered; the twin is only a bank decoy, so the player must
 * produce the true sign from memory.
 */
export function mirrorSignTile(tex: string): string | null {
  if (!tex || tex !== tex.trim()) return null; // ' x' fragment
  if (tex.includes('\\quad') || tex.includes(',')) return null; // condition
  if (tex === '-') return '+';
  if (tex === '+') return '-';
  if (tex.startsWith('-')) return `+${tex.slice(1)}`;
  if (tex.startsWith('+')) return `-${tex.slice(1)}`;
  if (/^[0-9A-Za-z\\(]/.test(tex)) return `-${tex}`;
  return null;
}

/** Mirror decoys for a plan: flipped twins not already correct/banked. */
export function mirrorDecoys(plan: FlashPlan): string[] {
  const decoys: string[] = [];
  for (const part of plan.parts) {
    const twin = mirrorSignTile(part);
    if (twin && !plan.parts.includes(twin) && !plan.bank.includes(twin)
      && !decoys.includes(twin)) {
      decoys.push(twin);
    }
  }
  return decoys;
}

/** Index of the condition part inside `parts`, or -1 when absent. */
function conditionPartIndex(plan: FlashPlan): number {
  if (!plan.conditionTile) return -1;
  return plan.parts.findIndex((p) => p.includes(plan.conditionTile as string));
}

/**
 * Tile-thief target: a seeded needed tile, never the condition tile
 * and never a pre-filled (faded-support) tile. Null when the plan
 * has nothing stealable.
 */
export function stolenTileIndexFor(
  plan: FlashPlan, seedKey: string | number,
): number | null {
  const conditionIndex = conditionPartIndex(plan);
  const candidates = plan.parts
    .map((_, i) => i)
    .filter((i) => i !== conditionIndex
      && !plan.prefilledIndices.includes(i));
  if (plan.parts.length < 2 || candidates.length === 0) return null;
  const roll = hashSeed(`tile-thief|${seedKey}|${plan.fullAnswer}`)
    % candidates.length;
  return candidates[roll] as number;
}

/** Splitter rounds: balanced halves covering every part exactly once. */
export function splitProductionRounds(plan: FlashPlan): number[][] {
  const indices = plan.parts.map((_, i) => i);
  if (indices.length < 2) return [indices];
  const half = Math.ceil(indices.length / 2);
  return [indices.slice(0, half), indices.slice(half)];
}

/**
 * Shielded casting order: condition tile first, then the answer in
 * canonical order. This is a ritual order only — the written final
 * statement remains `parts` order (condition last, as authored).
 */
export function shieldedProductionOrder(plan: FlashPlan): number[] {
  const indices = plan.parts.map((_, i) => i);
  const conditionIndex = conditionPartIndex(plan);
  if (conditionIndex < 0) return indices;
  return [conditionIndex, ...indices.filter((i) => i !== conditionIndex)];
}

/**
 * Attach modifiers to a plan (pure: returns a new plan, the input
 * is untouched). `parts`/`fullAnswer` are never changed. Modifiers
 * that cannot stage on this plan (shielded without a condition
 * tile, splitter/thief on a one-part answer, mirror with no
 * sign-bearing tile) are dropped rather than faked.
 */
export function applyModifiersToPlan(
  plan: FlashPlan, modifiers: readonly EncounterModifier[],
  opts: { seedKey?: string | number; baseTimerSec?: number } = {},
): FlashPlan {
  const seedKey = opts.seedKey ?? plan.fullAnswer;
  const seen = new Set<EncounterModifierId>();
  const staged = modifiers.filter((m) => {
    if (seen.has(m.id)) return false;
    seen.add(m.id);
    if (m.id === 'shielded-condition' && !plan.conditionTile) return false;
    if ((m.id === 'splitter' || m.id === 'tile-thief')
      && plan.parts.length < 2) return false;
    if (m.id === 'mirror-sign' && mirrorDecoys(plan).length === 0) {
      return false;
    }
    return true;
  });
  if (staged.length === 0) return { ...plan };
  const ids = new Set(staged.map((m) => m.id));
  let bank = [...plan.bank];
  if (ids.has('mirror-sign')) {
    bank = [...bank, ...mirrorDecoys(plan)];
    const rand = rng(hashSeed(
      `mirror-bank|${seedKey}|${staged.map((m) => m.id).join(',')}`));
    for (let i = bank.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = bank[i] as string;
      bank[i] = bank[j] as string;
      bank[j] = tmp;
    }
  }
  const next: FlashPlan = {
    ...plan,
    bank,
    modifiers: staged,
    productionOrder: ids.has('shielded-condition')
      ? shieldedProductionOrder(plan)
      : plan.parts.map((_, i) => i),
    modifierRewardBonus: modifierRewardBonus(staged),
  };
  if (ids.has('tile-thief')) {
    next.stolenTileIndex = stolenTileIndexFor(plan, seedKey);
  }
  if (ids.has('splitter')) {
    next.splitRounds = splitProductionRounds(plan);
  }
  if (opts.baseTimerSec !== undefined || ids.has('timer-curse')) {
    next.modifierTimerSec = modifierTimerSec(
      opts.baseTimerSec ?? 0, staged);
  }
  return next;
}

/**
 * Production check honouring modifier casting order (shielded).
 * Without modifiers this is exactly `checkProduction`.
 */
export function checkModifiedProduction(
  plan: FlashPlan, assembled: string[],
): boolean {
  if (!plan.productionOrder) return checkProduction(plan, assembled);
  const expected = plan.productionOrder.map((i) => plan.parts[i] as string);
  return assembled.length === expected.length
    && assembled.every((tile, i) => tile === expected[i]);
}


// ---------------------------------------------------------------------------
// v2.5 creature staging: how the four new kinds read in world + overlay.
// Pressure is staging only: correct tiles push the creature back / fold
// legs / slow the hound; wrong or idle beats let it closer. Reaching
// max pressure never instant-fails (forgiving law); the timer/stakes
// of the encounter type remain the only failure path.
// ---------------------------------------------------------------------------
export interface CreatureStaging {
  typeId: EncounterTypeId;
  /** Agent kind spawned in the world for this encounter family. */
  agentKind: string;
  stageTr: string; stageAr: string;
  /** Unit label for the pressure track (legs, distance, speed...). */
  unitTr: string; unitAr: string;
}
export const CREATURE_STAGING: Partial<Record<EncounterTypeId, CreatureStaging>> = {
  'echo-mimic': {
    typeId: 'echo-mimic', agentKind: 'echo-mimic',
    stageTr: 'Sessizken yaklaşır, doğru karoda donar. İşareti ezberden yaz!',
    stageAr: 'يقترب في الصمت ويتجمد عند القطعة الصحيحة. اكتب الإشارة من ذاكرتك من الذاكرة!',
    unitTr: 'mesafe', unitAr: 'المسافة',
  },
  'asymptote-stalker': {
    typeId: 'asymptote-stalker', agentKind: 'asymptote-stalker',
    stageTr: 'Mesafesi 1/(1+doğru karo): ürettikçe varamaz.',
    stageAr: 'مسافته واحد على واحد زائد القطع الصحيحة: ما دمت تكتب من ذاكرتك لا يصل.',
    unitTr: 'mesafe', unitAr: 'المسافة',
  },
  'denominator-spider': {
    typeId: 'denominator-spider', agentKind: 'denominator-spider',
    stageTr: 'Her doğru karo bir bacağı katlar.',
    stageAr: 'كل قطعة صحيحة تطوي رجلا.',
    unitTr: 'bacak', unitAr: 'الأرجل',
  },
  'derivative-hound': {
    typeId: 'derivative-hound', agentKind: 'derivative-hound',
    stageTr: 'Hızını tahmin eder; doğru karo onu yavaşlatır.',
    stageAr: 'يتنبأ بسرعتك؛ القطعة الصحيحة تبطئه.',
    unitTr: 'hız', unitAr: 'السرعة',
  },
};

/** Correct-prefix length of an assembly (production progress). */
export function correctPrefix(plan: FlashPlan, assembled: string[]): number {
  const order = plan.productionOrder
    ?? plan.parts.map((_, i) => i);
  let n = 0;
  for (let i = 0; i < assembled.length && i < order.length; i++) {
    if (assembled[i] !== plan.parts[order[i] as number]) break;
    n += 1;
  }
  return n;
}

/**
 * Creature pressure 0..1 for overlay staging: starts mid, correct
 * production pushes it down, a wrong tile lets it surge. Purely
 * presentational — never changes stakes, timer, or correctness.
 */
export function creaturePressure(
  plan: FlashPlan, assembled: string[], wrongAttempts = 0,
): number {
  const total = Math.max(plan.parts.length, 1);
  const done = correctPrefix(plan, assembled) / total;
  const wrong = Math.min(wrongAttempts, 4) * 0.09;
  return Math.min(1, Math.max(0, 0.72 - done * 0.72 + wrong));
}

/** Spider legs remaining (8 -> 0 as production completes). */
export function spiderLegs(plan: FlashPlan, assembled: string[]): number {
  const total = Math.max(plan.parts.length, 1);
  const done = correctPrefix(plan, assembled);
  return Math.max(0, Math.ceil(8 * (1 - done / total)));
}

/** Asymptote distance: 1/(1+correct tiles), never reaches zero early. */
export function asymptoteDistance(
  plan: FlashPlan, assembled: string[],
): number {
  return 1 / (1 + correctPrefix(plan, assembled));
}
