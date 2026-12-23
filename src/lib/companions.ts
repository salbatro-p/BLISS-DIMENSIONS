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
}
export const COMPANION_ABILITIES: Record<CreatureJob, CompanionAbility> = {
  scout: {
    job: 'scout', icon: '🔭',
    nameTr: 'İzci', nameAr: 'الكشاف',
    descTr: 'Önde koşar, gizli yerleri ve olayları gösterir.',
    descAr: 'يركض في الأمام ويدلك على الأماكن الخفية والأحداث.',
    skillTr: 'En yakın olayı işaretler',
    skillAr: 'يعلم أقرب حدث',
  },
  guard: {
    job: 'guard', icon: '🛡️',
    nameTr: 'Koruyucu', nameAr: 'الحارس',
    descTr: 'Pusuda araya girer, seni uyarır ve korur.',
    descAr: 'يقف بينك وبين الكمين ويحذرك ويحميك.',
    skillTr: 'Sonraki pusu bahissiz olur',
    skillAr: 'الكمين التالي بلا رهان',
  },
  sing: {
    job: 'sing', icon: '🎵',
    nameTr: 'Şarkıcı', nameAr: 'المغني',
    descTr: 'Parlayan parçaları ritimle tekrar eder.',
    descAr: 'يكرر الأجزاء اللامعة على الإيقاع.',
    skillTr: 'Sonraki olayda bir ekstra parlama turu',
    skillAr: 'جولة لمعان إضافية في الحدث التالي',
  },
  gather: {
    job: 'gather', icon: '🧺',
    nameTr: 'Toplayıcı', nameAr: 'الجامع',
    descTr: 'Parıltıları ve balık noktalarını bulur.',
    descAr: 'يجد البريق ونقاط الصيد.',
    skillTr: 'En yakın parıltıyı işaretler',
    skillAr: 'يعلم أقرب بريق',
  },
  craft: {
    job: 'craft', icon: '🔨',
    nameTr: 'Usta', nameAr: 'الصانع',
    descTr: 'İnşaatta yardım eder, üste çalışır.',
    descAr: 'يساعد في البناء ويعمل في القاعدة.',
    skillTr: 'İnşa menüsünü açar, hayalet hızla oturur',
    skillAr: 'يفتح قائمة البناء ويثبت الشبح بسرعة',
  },
  cook: {
    job: 'cook', icon: '🍲',
    nameTr: 'Aşçı', nameAr: 'الطباخ',
    descTr: 'Kamp ateşini bekler, dinlenince yarını gösterir.',
    descAr: 'يعتني بنار المخيم ويريك الغد عند الراحة.',
    skillTr: 'Kamp ateşinde dinlen: tekrarları gör',
    skillAr: 'استرح عند النار: انظر إلى المراجعات',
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
}
export const PARTNER_SKILL_COST = 3;
export const PARTNER_CHARGE_MAX = 9;
export const freshPartner = (): PartnerState => ({
  activeId: null, charge: 0, shieldNext: false, extraFlashNext: false,
});

/** Correct production charges the partner (never recognition). */
export function chargePartner(
  partner: PartnerState, correctProduction: boolean, bonus = 0,
): PartnerState {
  if (!correctProduction) return partner;
  return {
    ...partner,
    charge: Math.min(PARTNER_CHARGE_MAX, partner.charge + 1 + bonus),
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
