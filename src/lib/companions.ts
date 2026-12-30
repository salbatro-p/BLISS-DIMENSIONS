/**
 * Companion abilities + partner skill (v2.3 Phase B, RESEARCH §4.3).
 * Companions help visibly — scout, guard, sing, gather, craft,
 * cook — and the active partner's skill is charged ONLY by correct
 * production. A companion never produces the answer: memory stays
 * the player's, the mastery gate stays honest.
 */
import type { CreatureJob } from './world';

export interface CompanionAbility {
  job: CreatureJob;
  icon: string;
  nameTr: string; nameAr: string;
  /** What it does in the world, child-simple. */
  descTr: string; descAr: string;
  /** Partner-skill effect when the charge is spent. */
  skillTr: string; skillAr: string;
  /** Plain-language benefit: why this pet follows you (v2.5). */
  benefitTr: string; benefitAr: string;
}
export const COMPANION_ABILITIES: Record<CreatureJob, CompanionAbility> = {
  scout: {
    job: 'scout', icon: '🔭',
    nameTr: 'İzci', nameAr: 'الكشاف',
    descTr: 'Önde koşar, gizli yerleri ve olayları gösterir.',
    descAr: 'يركض في الأمام ويدلك على الأماكن الخفية والأحداث.',
    skillTr: 'En yakın olayı işaretler',
    skillAr: 'يضع علامة على أقرب حدث',
    benefitTr: 'Sana faydası: en yakın olayı işaretler; nereye gideceğini bilirsin, zaman kaybetmezsin.',
    benefitAr: 'فائدته لك: يضع علامة على أقرب حدث، فتعرف إلى أين تذهب ولا تضيع الوقت.',
  },
  guard: {
    job: 'guard', icon: '🛡️',
    nameTr: 'Koruyucu', nameAr: 'الحارس',
    descTr: 'Pusuda araya girer, seni uyarır ve korur.',
    descAr: 'يقف بينك وبين الكمين ويحذرك ويحميك.',
    skillTr: 'Sonraki pusu bahissiz olur',
    skillAr: 'الكمين التالي بلا رهان',
    benefitTr: 'Sana faydası: sonraki pusu bahissiz olur; kaybetsen bile bir şeyin gitmez.',
    benefitAr: 'فائدته لك: الكمين التالي بلا رهان، فإن خسرت لم يذهب منك شيء.',
  },
  sing: {
    job: 'sing', icon: '🎵',
    nameTr: 'Şarkıcı', nameAr: 'المغني',
    descTr: 'Parlayan parçaları ritimle tekrar eder.',
    descAr: 'يكرر الأجزاء اللامعة على الإيقاع.',
    skillTr: 'Sonraki olayda bir ekstra parlama turu',
    skillAr: 'جولة لمعان إضافية في الحدث التالي',
    benefitTr: 'Sana faydası: karşılaşmada parçalar bir kez daha parlar; görmen kolaylaşır, cevabı yine sen yazarsın.',
    benefitAr: 'فائدته لك: في المواجهة تلمع الأجزاء مرة إضافية، فيسهل أن تراها، وأنت تكتب الجواب بنفسك.',
  },
  gather: {
    job: 'gather', icon: '🧺',
    nameTr: 'Toplayıcı', nameAr: 'الجامع',
    descTr: 'Parıltıları ve balık noktalarını bulur.',
    descAr: 'يجد البريق ونقاط الصيد.',
    skillTr: 'En yakın parıltıyı işaretler',
    skillAr: 'يضع علامة على أقرب بريق',
    benefitTr: 'Sana faydası: en yakın parıltıyı işaretler; gidip toplarsın ve ödülü alırsın.',
    benefitAr: 'فائدته لك: يضع علامة على أقرب بريق، فتذهب وتجمعه وتأخذ المكافأة.',
  },
  craft: {
    job: 'craft', icon: '🔨',
    nameTr: 'Usta', nameAr: 'الصانع',
    descTr: 'İnşaatta yardım eder, üste çalışır.',
    descAr: 'يساعد في البناء ويعمل في القاعدة.',
    skillTr: 'İnşa menüsünü açar, hayalet hızla oturur',
    skillAr: 'يفتح قائمة البناء ويثبت الشبح بسرعة',
    benefitTr: 'Sana faydası: inşa menüsünü açar ve yapını hızla oturtur.',
    benefitAr: 'فائدته لك: يفتح قائمة البناء ويثبت بناءك بسرعة.',
  },
  cook: {
    job: 'cook', icon: '🍲',
    nameTr: 'Aşçı', nameAr: 'الطباخ',
    descTr: 'Kamp ateşini bekler, dinlenince yarını gösterir.',
    descAr: 'يعتني بنار المخيم ويريك الغد عند الراحة.',
    skillTr: 'Kamp ateşinde dinlen: tekrarları gör',
    skillAr: 'استرح عند النار: انظر إلى المراجعات',
    benefitTr: 'Sana faydası: kamp ateşinde dinlenince yarın tekrar edeceğin kuralları gösterir.',
    benefitAr: 'فائدته لك: عند الراحة عند النار يريك قواعد مراجعة الغد.',
  },
};

/** Wild starters have jobs too, so day one already teaches this. */
export const WILD_GUIDES: Record<string, {
  job: CreatureJob; nameTr: string; nameAr: string; icon: string;
}> = {
  'wild-blob': {
    job: 'gather', icon: '🟢',
    nameTr: 'Yeşil Damla', nameAr: 'القطرة الخضراء',
  },
  'wild-mushnub': {
    job: 'sing', icon: '🍄',
    nameTr: 'Mantar Dost', nameAr: 'صديق الفطر',
  },
};

export interface PartnerState {
  /** Active partner species/guide id, null until bonded/chosen. */
  activeId: string | null;
  /** Partner-skill charge, 0..MAX; +1 per correct production. */
  charge: number;
  /** One-shot protections bought with charge. */
  shieldNext: boolean;
  extraFlashNext: boolean;
  /** Bond 0..100: feeding + correct production (v2.5). */
  bond: number;
  /** Team slots (ids, max 3); active partner is thrown out first. */
  team: string[];
  /** Who is OUT of the capsule now; null = all stored (default). */
  summonedId: string | null;
  /** Starters/species already introduced with a benefit card. */
  introduced: string[];
  /** Fainted to capsule (v2.6 ethical failure); rests, no bond loss. */
  faintedId: string | null;
}
export const PARTNER_SKILL_COST = 3;
export const PARTNER_CHARGE_MAX = 9;
export const freshPartner = (): PartnerState => ({
  activeId: null, charge: 0, shieldNext: false, extraFlashNext: false,
  bond: 0, team: [], summonedId: null, introduced: [], faintedId: null,
});

/** Correct production charges the partner (never recognition). */
export function chargePartner(
  partner: PartnerState, correctProduction: boolean, bonus = 0,
): PartnerState {
  if (!correctProduction) return partner;
  return {
    ...partner,
    charge: Math.min(PARTNER_CHARGE_MAX, partner.charge + 1 + bonus),
    bond: Math.min(BOND_MAX, (partner.bond ?? 0) + 1),
  };
}

export function canUsePartnerSkill(partner: PartnerState): boolean {
  return partner.activeId !== null && partner.charge >= PARTNER_SKILL_COST;
}

/** Spend charge; returns null when not affordable. */
export function spendPartnerSkill(
  partner: PartnerState,
): PartnerState | null {
  if (!canUsePartnerSkill(partner)) return null;
  return { ...partner, charge: partner.charge - PARTNER_SKILL_COST };
}

/**
 * How the active companion visibly helps in an encounter, by job.
 * Pure text + flags; the shell renders the intercept/warn/hint.
 */
export function companionEncounterHelp(job: CreatureJob | null): {
  warns: boolean; intercepts: boolean; hintTr: string; hintAr: string;
} {
  switch (job) {
    case 'guard':
      return {
        warns: true, intercepts: true,
        hintTr: 'Koruyucun araya girdi!',
        hintAr: 'وقف حارسك بينكما!',
      };
    case 'scout':
      return {
        warns: true, intercepts: false,
        hintTr: 'İzcin olayı erken gördü!',
        hintAr: 'رأى كشافك الحدث مبكرا!',
      };
    case 'sing':
      return {
        warns: false, intercepts: false,
        hintTr: 'Şarkıcın ritmi tutuyor 🎵',
        hintAr: 'مغنيك يحافظ على الإيقاع 🎵',
      };
    default:
      return {
        warns: false, intercepts: false,
        hintTr: 'Yoldaşın yanında!',
        hintAr: 'رفيقك بجانبك!',
      };
  }
}

// ------------------------------------------------------------------
// Companion brain v1 (v2.5): needs, barks, journal.
// Needs decay on the forgetting field's timescale (hours/days, never
// minutes) and are restored ONLY by review — feeding = producing a
// due rule together. Nothing is lost permanently: a sleepy companion
// wakes the instant its rules are reviewed (existing vitality law).
// ------------------------------------------------------------------

export interface CompanionNeeds {
  /** 0..1, restored by correct production. */
  energy: number;
  /** 0..1, restored by correct production + celebration. */
  joy: number;
  /** 0..1, grows with verified mastery shared together. */
  trust: number;
  /** Dominant need the bark/journal should name. */
  dominant: 'energy' | 'joy' | 'trust' | 'none';
}

/**
 * Derive needs from forgetting intensity + vitality + charge.
 * Pure derivation, never stored: review changes the inputs and the
 * companion visibly recovers in the same instant.
 */
export function companionNeeds(args: {
  forgetting: number; // 0..1 field intensity
  vitality: number; // 0..1 creature vitality
  charge: number; // partner charge 0..9
  masteredFraction: number; // 0..1 verified mastery share
}): CompanionNeeds {
  const energy = clamp01(args.vitality * (1 - args.forgetting * 0.45));
  const joy = clamp01(
    0.35 + Math.min(args.charge, 6) / 12 - args.forgetting * 0.4);
  const trust = clamp01(0.25 + args.masteredFraction * 0.75);
  const entries: [CompanionNeeds['dominant'], number][] = [
    ['energy', energy], ['joy', joy], ['trust', trust],
  ];
  entries.sort((a, b) => a[1] - b[1]);
  const lowest = entries[0] as [CompanionNeeds['dominant'], number];
  return {
    energy, joy, trust,
    dominant: lowest[1] >= 0.72 ? 'none' : lowest[0],
  };
}

const clamp01 = (v: number): number =>
  Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

export type BarkKind =
  | 'demand-review' | 'warn' | 'hide' | 'celebrate' | 'rest'
  | 'hint' | 'follow' | 'fetch' | 'morning' | 'night';

/** TR/AR barks tied to real state. Short, child-simple, never the answer. */
export const COMPANION_BARKS: Record<BarkKind, { tr: string; ar: string }> = {
  'demand-review': {
    tr: 'Sis kalınlaşıyor… bir kuralları ezberden yazelim mi?',
    ar: 'الضباب يزداد… هل ننتج قاعدة معا؟',
  },
  warn: {
    tr: 'Dikkat! Bir şey yaklaşıyor!',
    ar: 'انتبه! شيء يقترب!',
  },
  hide: {
    tr: 'Korkuyorum… sessiz olalım.',
    ar: 'أنا خائف… لنكن هادئين.',
  },
  celebrate: {
    tr: 'İşte bu! Sis geri çekildi!',
    ar: 'أحسنت! تراجع الضباب!',
  },
  rest: {
    tr: 'Uykum geldi… tekrar yapınca uyanırım.',
    ar: 'أشعر بالنعاس… سأستيقظ عندما تراجع.',
  },
  hint: {
    tr: 'İpucu: kuralın ailesini hatırla.',
    ar: 'تلميح: تذكر عائلة القاعدة.',
  },
  follow: {
    tr: 'Yanındayım, devam et!',
    ar: 'أنا بجانبك، واصل!',
  },
  fetch: {
    tr: 'Parıltıyı buldum, buraya bak!',
    ar: 'وجدت البريق، انظر هنا!',
  },
  morning: {
    tr: 'Günaydın! Bugün hangi kuralı yazacağız?',
    ar: 'صباح الخير! أي قاعدة سننتج اليوم؟',
  },
  night: {
    tr: 'Gece oldu… kamp ateşine yakın duralım.',
    ar: 'حل الليل… لنبق قرب نار المخيم.',
  },
};

export function companionBark(
  kind: BarkKind, lang: 'tr' | 'ar', ruleName?: string,
): string {
  const base = COMPANION_BARKS[kind][lang];
  if (kind === 'demand-review' && ruleName) {
    return lang === 'tr'
      ? `Sis kalınlaşıyor… önce ${ruleName} kuralını yazalım mi?`
      : `الضباب يزداد… هل ننتج قاعدة ${ruleName} أولا؟`;
  }
  return base;
}

export interface JournalEntry {
  id: string;
  icon: string;
  titleTr: string; titleAr: string;
  bodyTr: string; bodyAr: string;
  done: boolean;
}

/**
 * Companion journal: what you learned together, what the fog wants,
 * what is next. Derived from live state (never stored, never stale):
 * mastered rules are stamped done and never deleted — the mastery
 * record. The next entry always names a production, not a purchase.
 */
export function companionJournal(args: {
  masteredCount: number;
  totalRules: number;
  overdueCount: number;
  weakestRuleNameTr: string | null;
  weakestRuleNameAr: string | null;
  charge: number;
  partnerNameTr: string | null;
  partnerNameAr: string | null;
}): JournalEntry[] {
  const nameTr = args.partnerNameTr ?? 'Yoldaşın';
  const nameAr = args.partnerNameAr ?? 'رفيقك';
  const entries: JournalEntry[] = [
    {
      id: 'mastery-record', icon: '📖',
      titleTr: `${nameTr} ile öğrendikleriniz`,
      titleAr: `ما تعلمتماه مع ${nameAr}`,
      bodyTr: `${args.masteredCount}/${args.totalRules} kural doğrulandı. `
        + 'Doğrulanan kural silinmez, sis onu alamaz.',
      bodyAr: `${args.masteredCount}/${args.totalRules} قاعدة مؤكدة. `
        + 'القاعدة المؤكدة لا تحذف ولا يأخذها الضباب.',
      done: args.masteredCount >= args.totalRules,
    },
  ];
  if (args.overdueCount > 0) {
    entries.push({
      id: 'fog-wants', icon: '🌫️',
      titleTr: 'Sis ne istiyor?',
      titleAr: 'ماذا يريد الضباب؟',
      bodyTr: `${args.overdueCount} kural tekrar bekliyor`
        + (args.weakestRuleNameTr
          ? ` — önce ${args.weakestRuleNameTr}.` : '.')
        + ' Üretince sis dağılır, yoldaşın uyanır.',
      bodyAr: `${args.overdueCount} قاعدة تنتظر المراجعة`
        + (args.weakestRuleNameAr
          ? ` — أولا ${args.weakestRuleNameAr}.` : '.')
        + ' عندما تكتبها من ذاكرتك يتبدد الضباب ويستيقظ رفيقك.',
      done: false,
    });
  } else {
    entries.push({
      id: 'fog-clear', icon: '☀️',
      titleTr: 'Gökyüzü açık',
      titleAr: 'السماء صافية',
      bodyTr: 'Tekrar bekleyen kural yok. Yeni bir şehre yürüyebilirsiniz.',
      bodyAr: 'لا قاعدة تنتظر المراجعة. يمكنكما السير إلى مدينة جديدة.',
      done: true,
    });
  }
  entries.push({
    id: 'partner-charge', icon: '🐾',
    titleTr: 'Yoldaş gücü',
    titleAr: 'قوة الرفيق',
    bodyTr: args.charge >= PARTNER_SKILL_COST
      ? 'Güç doldu! Yoldaş becerisini kullanabilirsin.'
      : `Güç ${args.charge}/${PARTNER_SKILL_COST} — her doğru cevap doldurur.`,
    bodyAr: args.charge >= PARTNER_SKILL_COST
      ? 'اكتملت القوة! يمكنك استعمال مهارة الرفيق.'
      : `القوة ${args.charge}/${PARTNER_SKILL_COST} — كتابة الجواب الصحيح تملؤها.`,
    done: args.charge >= PARTNER_SKILL_COST,
  });
  return entries;
}

/** Benefit card shown when meeting a starter (v2.5: obvious help). */
export interface StarterBenefitCard {
  id: string; icon: string; job: CreatureJob;
  nameTr: string; nameAr: string;
  jobTr: string; jobAr: string;
  benefitTr: string; benefitAr: string;
}
export function starterBenefitCard(id: string): StarterBenefitCard | null {
  const guide = WILD_GUIDES[id];
  if (!guide) return null;
  const ability = COMPANION_ABILITIES[guide.job];
  return {
    id, icon: guide.icon, job: guide.job,
    nameTr: guide.nameTr, nameAr: guide.nameAr,
    jobTr: ability.nameTr, jobAr: ability.nameAr,
    benefitTr: ability.benefitTr, benefitAr: ability.benefitAr,
  };
}
export const STARTER_BENEFIT_CARDS: StarterBenefitCard[] =
  Object.keys(WILD_GUIDES)
    .map((id) => starterBenefitCard(id))
    .filter((c): c is StarterBenefitCard => c !== null);

/**
 * Partner-skill charge in plain language: correct production fills
 * it, full = tap the paw button and the companion helps visibly.
 */
export function partnerChargeText(
  lang: 'tr' | 'ar', charge: number,
): string {
  const shown = Math.min(charge, PARTNER_SKILL_COST);
  return lang === 'tr'
    ? `Yoldaş gücü ${shown}/${PARTNER_SKILL_COST}: doğru yazdıkça dolar. Dolunca pati düğmesine bas, yoldaşın sana yardım etsin.`
    : `قوة الرفيق ${shown}/${PARTNER_SKILL_COST}: تمتلئ كلما كتبت الجواب الصحيح. عند الامتلاء اضغط زر المخلب ليساعدك رفيقك.`;
}

export type CompanionHelpKind =
  | 'gather-marked' | 'gather-collected' | 'sing-flash'
  | 'guard-shield' | 'scout-marked' | 'craft-open' | 'cook-rest';
/** On-screen label at the exact moment a companion helps. */
export function companionHelpLabel(
  kind: CompanionHelpKind, lang: 'tr' | 'ar',
): string {
  const tr = lang === 'tr';
  switch (kind) {
    case 'gather-marked': return tr
      ? '🟢 Yeşil Damla yardım etti: en yakın parıltıyı işaretledi! İşarete git ve topla.'
      : '🟢 ساعدتك القطرة الخضراء: علمت أقرب بريق! اذهب إلى العلامة واجمعه.';
    case 'gather-collected': return tr
      ? '🟢 Topladın! Yeşil Damla böyle yardım eder: parıltıları bulur, sen toplarsın.'
      : '🟢 جمعته! هكذا تساعد القطرة الخضراء: تجد البريق وأنت تجمعه.';
    case 'sing-flash': return tr
      ? '🍄 Mantar Dost yardım etti: şarkı söyledi, parçalar bir kez daha parlayacak! Cevabı yine sen yazacaksın.'
      : '🍄 ساعدك صديق الفطر: غنى، فستلمع الأجزاء مرة إضافية! وأنت تكتب الجواب بنفسك.';
    case 'guard-shield': return tr
      ? '🛡️ Koruyucun yardım etti: sonraki pusu bahissiz, kaybetsen de bir şey gitmez.'
      : '🛡️ ساعدك حارسك: الكمين التالي بلا رهان، فإن خسرت لم يذهب شيء.';
    case 'scout-marked': return tr
      ? '🔭 İzcin yardım etti: en yakın olayı işaretledi.'
      : '🔭 ساعدك كشافك: علم أقرب حدث.';
    case 'craft-open': return tr
      ? '🔨 Ustan yardım etti: inşa menüsü açıldı.'
      : '🔨 ساعدك صانعك: فتحت قائمة البناء.';
    case 'cook-rest': return tr
      ? '🍲 Aşçın yardım etti: dinlenince yarının tekrarlarını görürsün.'
      : '🍲 ساعدك طباخك: عند الراحة ترى مراجعات الغد.';
  }
}

/* ------------------------------------------------------------------ */
/* Palworld-grade slice (v2.5): rarity/shiny, personality, bond,     */
/* team slots, base-work stations. All derived or defaulted state;   */
/* nothing here can produce an answer or bypass the mastery gate.    */
/* ------------------------------------------------------------------ */

export type CompanionRarity = 'common' | 'rare' | 'epic' | 'shiny';
export const RARITY_TEXT: Record<CompanionRarity, {
  icon: string; color: string; tr: string; ar: string;
}> = {
  common: { icon: '⚪', color: '#9fb4c8', tr: 'Sıradan', ar: 'عادي' },
  rare: { icon: '🔵', color: '#4da3ff', tr: 'Nadir', ar: 'نادر' },
  epic: { icon: '🟣', color: '#c77dff', tr: 'Destansı', ar: 'ملحمي' },
  shiny: { icon: '✨', color: '#ffd166', tr: 'Parlak (shiny)', ar: 'لامع' },
};
function seedHash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i); h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
/**
 * Deterministic rarity from species + capture moment: shiny 1/64,
 * epic ~8%, rare ~25%. Same save = same creature, forever.
 */
export function companionRarity(
  speciesId: string, capturedAt: number,
): CompanionRarity {
  const roll = seedHash(`${speciesId}|${capturedAt}`) % 6400;
  if (roll < 100) return 'shiny';
  if (roll < 612) return 'epic';
  if (roll < 2212) return 'rare';
  return 'common';
}

export type Personality = 'brave' | 'curious' | 'loyal' | 'playful' | 'calm';
export const PERSONALITY_TEXT: Record<Personality, {
  icon: string; tr: string; ar: string; idleTr: string; idleAr: string;
}> = {
  brave: { icon: '🦁', tr: 'Cesur', ar: 'شجاع',
    idleTr: 'Önde durur, tehlikeye ilk o bakar.',
    idleAr: 'يقف في الأمام وينظر إلى الخطر أولا.' },
  curious: { icon: '🔍', tr: 'Meraklı', ar: 'فضولي',
    idleTr: 'Her parıltıya koşar, etrafı koklar.',
    idleAr: 'يركض إلى كل بريق ويشم حوله.' },
  loyal: { icon: '💛', tr: 'Sadık', ar: 'وفي',
    idleTr: 'Yanından ayrılmaz, sana bakar.',
    idleAr: 'لا يفارقك وينظر إليك.' },
  playful: { icon: '🎈', tr: 'Oyuncu', ar: 'مرح',
    idleTr: 'Zıplar, döner, oyun ister.',
    idleAr: 'يقفز ويدور ويطلب اللعب.' },
  calm: { icon: '🌿', tr: 'Sakin', ar: 'هادئ',
    idleTr: 'Yavaş nefes alır, huzur verir.',
    idleAr: 'يتنفس ببطء ويمنح الهدوء.' },
};
export function companionPersonality(
  speciesId: string, capturedAt: number,
): Personality {
  const all: Personality[] = ['brave', 'curious', 'loyal', 'playful', 'calm'];
  return all[seedHash('pers|' + speciesId + '|' + capturedAt)
    % all.length] as Personality;
}

/** Bond 0..100, fed with embers + grown by correct production. */
export const BOND_MAX = 100;
export const FEED_BOND = 12;
export function bondLevel(bond: number): 0 | 1 | 2 | 3 | 4 {
  if (bond >= 80) return 4;
  if (bond >= 55) return 3;
  if (bond >= 30) return 2;
  if (bond >= 10) return 1;
  return 0;
}
export const BOND_TEXT: Record<number, { tr: string; ar: string }> = {
  0: { tr: 'Yeni tanıştınız', ar: 'تعرفتما حديثا' },
  1: { tr: 'Arkadaş', ar: 'صديق' },
  2: { tr: 'Yakın dost', ar: 'صديق مقرب' },
  3: { tr: 'Can yoldaşı', ar: 'رفيق الروح' },
  4: { tr: 'Efsane bağ', ar: 'رابطة أسطورية' },
};
/** High bond: partner skill refunds 1 charge (help comes easier). */
export function bondSkillRefund(bond: number): number {
  return bondLevel(bond) >= 3 ? 1 : 0;
}

/** Team: 3 slots, first = active partner thrown into the world. */
export const TEAM_SLOTS = 3;
export function normalizeTeam(
  team: string[], activeId: string | null,
): (string | null)[] {
  const unique = [...new Set(team)].slice(0, TEAM_SLOTS);
  if (activeId && !unique.includes(activeId)) {
    unique.unshift(activeId);
    unique.length = Math.min(unique.length, TEAM_SLOTS);
  }
  while (unique.length < TEAM_SLOTS) unique.push(null as never);
  return unique as (string | null)[];
}

/** Base-work station per job: where the companion visibly works. */
export const WORK_STATION: Record<CreatureJob, {
  icon: string; tr: string; ar: string; outputTr: string; outputAr: string;
}> = {
  gather: { icon: '🧺', tr: 'Bahçe ve parıltı toplama',
    ar: 'الحديقة وجمع البريق',
    outputTr: 'Her gün ışık toplar', outputAr: 'يجمع نقاط المعرفة كل يوم' },
  craft: { icon: '🔨', tr: 'Demirci tezgahı', ar: 'طاولة الحداد',
    outputTr: 'İnşaatı hızlandırır', outputAr: 'يسرع البناء' },
  cook: { icon: '🍲', tr: 'Kamp ateşi mutfağı', ar: 'مطبخ نار المخيم',
    outputTr: 'Yarının tekrarlarını hazırlar',
    outputAr: 'يحضر مراجعات الغد' },
  guard: { icon: '🛡️', tr: 'Gözcü kulesi', ar: 'برج الحراسة',
    outputTr: 'Üssü korur, pusuyu haber verir',
    outputAr: 'يحرس القاعدة ويحذر من الكمين' },
  scout: { icon: '🔭', tr: 'Keşif yolu', ar: 'طريق الاستكشاف',
    outputTr: 'Olayları erken bulur', outputAr: 'يجد الأحداث مبكرا' },
  sing: { icon: '🎵', tr: 'Şarkı köşesi', ar: 'ركن الغناء',
    outputTr: 'Parçaları ritimle tekrar eder',
    outputAr: 'يكرر الأجزاء على الإيقاع' },
};

/**
 * Summon law: companions are stored in capsules, brought out when
 * needed. Summoning costs charge earned ONLY by correct production
 * (passing the memorization test); recall is always free.
 */
export const SUMMON_COST = 1;
export function canSummon(partner: PartnerState): boolean {
  return partner.activeId !== null && partner.charge >= SUMMON_COST;
}
export function summonText(lang: 'tr' | 'ar', charge: number): string {
  return lang === 'tr'
    ? 'Yoldaş kapsülde bekler, peşine yapışmaz. Çağırmak 1 güç ister; güç yalnız ezberden doğru yazarak (ezber testi) dolar. Gücün: ' + charge
    : 'الرفيق ينتظر في الكبسولة ولا يلتصق بك. الاستدعاء يحتاج قوة واحدة؛ والقوة تمتلئ بكتابة الجواب الصحيح فقط (اختبار الحفظ). قوتك: ' + charge;
}
