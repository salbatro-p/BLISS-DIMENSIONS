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
  | 'mimic-chest' | 'night-wolves' | 'wandering-sage';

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
    descAr: 'يلمع قطاع الطرق أجزاء الجواب ثم يخفونها؛ ردده كاملا من الذاكرة لتنقذ رموزك!',
    demandTr: 'Dur! Kuralı ezberden söyle, yoksa jetonların bizim!',
    demandAr: 'قف! ردد القاعدة من الذاكرة وإلا أخذنا رموزك!',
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
    descAr: 'يلمع التاجر قاعدة السعر؛ أنتجها صحيحة لتفوز في المساومة.',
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
    descAr: 'تتردد الأجزاء بالترتيب؛ احفظ الترتيب وأنتجه كما هو.',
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
    descTr: 'Ateş sönmeden iki kural üret; her doğru üretim ateşi besler.',
    descAr: 'أنتج قاعدتين قبل أن تنطفئ النار؛ كل إنتاج صحيح يغذيها.',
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
    descAr: 'القطيع قادم نحوك: أنتج بسرعة لتمر من البوابة!',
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
    descTr: 'Fenerler ritimle parlar; vuruşu yakala, kuralı üret.',
    descAr: 'تلمع الفوانيس على الإيقاع؛ التقط النبضة وأنتج القاعدة.',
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
    demandTr: 'Benimle yarış: önce doğru üreten kazanır!',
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
    descAr: 'يعرض الحكيم مثالا محلولا ثم يسحب الدعم ويطلب منك الإنتاج.',
    demandTr: 'Örneğe bak, sonra aynısını ezberden yap.',
    demandAr: 'انظر إلى المثال ثم افعل مثله من الذاكرة.',
    flashMode: 'faded', flashRounds: 1, flashMs: 1500, ruleCount: 1,
    timerSec: 0, stakeInsight: 0, stakeMaterials: 0, rewardInsight: 16,
    recoversStolen: false, prefilled: 0.34, conditionTile: false,
    nearMissBank: false, figureKeys: ['creature-crystal-owl'],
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
  return {
    ruleId: rule.id, promptTex: inst.promptTex, parts, fullAnswer,
    bank, prefilledIndices, conditionTile,
  };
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
  opts: { training?: boolean; gentle?: boolean } = {},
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
