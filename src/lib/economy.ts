/**
 * Economy: tokens are the ONLY spendable currency, earned ONLY via
 * correct production / mastery / encounters / quests / exam waves.
 * XP is hero POWER (power.ts): derived from verified mastery, never
 * spent, never a payout; shop level gates read the power level.
 * recognition, never real money, nothing paid, no FOMO or loss:
 * prices are tiered for long-term saving (a ship is a big goal),
 * locked items show as silhouettes in the stable/shipyard, gates are
 * level + district knowledge gates.
 */
export interface EconomyState {
  tokens: number;
  owned: string[];
  /** Equipped mount item id, or null (on foot). */
  mountId: string | null;
  hat: boolean;
  capeColor: string | null;
}
export const freshEconomy = (): EconomyState => ({
  tokens: 0, owned: [], mountId: null, hat: false, capeColor: null,
});

export type ShopKind = 'mount' | 'ship' | 'vehicle' | 'cosmetic' | 'gear';
export interface ShopItem {
  id: string;
  kind: ShopKind;
  icon: string;
  nameTr: string; nameAr: string;
  descTr: string; descAr: string;
  price: number;
  /** Hero level gate (XP progression). */
  levelGate: number;
  /** District knowledge gates that must be open. */
  gateGate: number;
  /** Mount/vehicle speed multiplier. */
  speedMul?: number;
  /** GLB manifest key for the visible mount/vehicle, if any. */
  assetKey?: string;
  capeColor?: string;
}

export const SHOP_ITEMS: ShopItem[] = [
  // --- Stable: mounts (visible riding in 3D) ---
  {
    id: 'pony', kind: 'mount', icon: '🐴', price: 60, levelGate: 1, gateGate: 0,
    nameTr: 'Midilli At', nameAr: 'حصان صغير',
    descTr: 'Sadık ilk atın. Yürümekten hızlı, yorulmaz kalbi var.',
    descAr: 'حصانك الأول الوفي. أسرع من المشي وقلبه لا يتعب.',
    speedMul: 1.45, assetKey: 'mount-horse',
  },
  {
    id: 'fox-mount', kind: 'mount', icon: '🦊', price: 180, levelGate: 3, gateGate: 1,
    nameTr: 'Köz Tilkisi Bineği', nameAr: 'ركوب ثعلب الجمر',
    descTr: 'Kuvvet ovalarının hızlı tilkisi seni taşır.',
    descAr: 'ثعلب سهول القوى السريع يحملك.',
    speedMul: 1.7, assetKey: 'creature-ember-cub',
  },
  {
    id: 'dragon-mount', kind: 'mount', icon: '🐉', price: 650, levelGate: 6, gateGate: 3,
    nameTr: 'Dalga Ejderi', nameAr: 'تنين الموج',
    descTr: 'Efsane binek: haritayı uçarak aşarsın.',
    descAr: 'ركوب أسطوري: تعبر الخريطة طائرا.',
    speedMul: 2.1, assetKey: 'creature-wave-serpent',
  },
  // --- Shipyard: boats for water + the boat-only island ---
  {
    id: 'raft', kind: 'ship', icon: '🛶', price: 220, levelGate: 2, gateGate: 1,
    nameTr: 'Sal', nameAr: 'طوف',
    descTr: 'Suda yol alırsın. Gizemli adaya ilk adım.',
    descAr: 'تسير على الماء. الخطوة الأولى نحو الجزيرة الغامضة.',
    speedMul: 1.15, assetKey: 'vehicle-raft',
  },
  {
    id: 'sailboat', kind: 'ship', icon: '⛵', price: 850, levelGate: 5, gateGate: 2,
    nameTr: 'Yelkenli', nameAr: 'قارب شراعي',
    descTr: 'Rüzgarla hızlı seyir; ada hazineleri seni bekler.',
    descAr: 'إبحار سريع مع الريح؛ كنوز الجزيرة تنتظرك.',
    speedMul: 1.6, assetKey: 'vehicle-sailboat',
  },
  {
    id: 'galleon', kind: 'ship', icon: '🚢', price: 2200, levelGate: 9, gateGate: 5,
    nameTr: 'Kalyon', nameAr: 'سفينة كبيرة',
    descTr: 'Denizlerin efendisi. Büyük birikim, büyük gurur.',
    descAr: 'سيد البحار. ادخار كبير وفخر كبير.',
    speedMul: 2.0, assetKey: 'vehicle-ship',
  },
  // --- Vehicles ---
  {
    id: 'cart', kind: 'vehicle', icon: '🛒', price: 130, levelGate: 2, gateGate: 0,
    nameTr: 'Yük Arabası', nameAr: 'عربة نقل',
    descTr: 'Üs malzemelerini taşır, yolda hız kazandırır.',
    descAr: 'تنقل مواد القاعدة وتمنحك سرعة على الطريق.',
    speedMul: 1.3, assetKey: 'decor-cart',
  },
  {
    id: 'glider', kind: 'vehicle', icon: '🪂', price: 380, levelGate: 4, gateGate: 2,
    nameTr: 'Planör', nameAr: 'طائرة شراعية',
    descTr: 'Yüksekten süzülürsün; inişler yumuşak, manzara harika.',
    descAr: 'تنزلق من المرتفعات؛ هبوط ناعم ومنظر رائع.',
    speedMul: 1.85, assetKey: 'vehicle-glider',
  },
  // --- Cosmetics ---
  {
    id: 'hero-hat', kind: 'cosmetic', icon: '🎩', price: 45, levelGate: 1, gateGate: 0,
    nameTr: 'Bilge Şapkası', nameAr: 'قبعة الحكيم',
    descTr: 'Kahramana bilge şapkası takar.',
    descAr: 'تضع قبعة الحكيم على البطل.',
    assetKey: 'cosmetic-wizard-hat',
  },
  {
    id: 'cape-red', kind: 'cosmetic', icon: '🧣', price: 35, levelGate: 1, gateGate: 0,
    nameTr: 'Kızıl Pelerin', nameAr: 'عباءة حمراء',
    descTr: 'Pelerin modeli henüz bulunamadı: görünmez, koleksiyonluk. Gerçek model bulununca görünecek.',
    descAr: 'لم يعثر على نموذج عباءة بعد: غير مرئية الآن، للجمع فقط. ستظهر عند العثور على نموذج حقيقي.',
    capeColor: '#c0392b',
  },
  {
    id: 'cape-gold', kind: 'cosmetic', icon: '✨', price: 90, levelGate: 3, gateGate: 1,
    nameTr: 'Altın Pelerin', nameAr: 'عباءة ذهبية',
    descTr: 'Pelerin modeli henüz bulunamadı: görünmez, koleksiyonluk. Gerçek model bulununca görünecek.',
    descAr: 'لم يعثر على نموذج عباءة بعد: غير مرئية الآن، للجمع فقط. ستظهر عند العثور على نموذج حقيقي.',
    capeColor: '#d4a017',
  },
  // --- Creature gear ---
  {
    id: 'creature-collar', kind: 'gear', icon: '🔔', price: 50, levelGate: 1, gateGate: 0,
    nameTr: 'Yaratık Tasması', nameAr: 'طوق المخلوقات',
    descTr: 'Yoldaşların üste %25 daha çok ışık üretir.',
    descAr: 'رفاقك ينتجون نقاط معرفة أكثر بنسبة 25 بالمئة في القاعدة.',
  },
  {
    id: 'creature-armor', kind: 'gear', icon: '🛡️', price: 110, levelGate: 3, gateGate: 1,
    nameTr: 'Yaratık Zırhı', nameAr: 'درع المخلوقات',
    descTr: 'Yoldaşlar zırh kuşanır; gece kurtları korkar.',
    descAr: 'يرتدي الرفاق الدرع؛ ذئاب الليل تخاف.',
  },
];
export const SHOP_BY_ID: Record<string, ShopItem> =
  Object.fromEntries(SHOP_ITEMS.map((i) => [i.id, i]));

export type BuyReason = 'ok' | 'owned' | 'tokens' | 'level' | 'gates' | 'unknown';
export function buyCheck(
  economy: EconomyState, itemId: string, level: number, gatesOpen: number,
): BuyReason {
  const item = SHOP_BY_ID[itemId];
  if (!item) return 'unknown';
  if (economy.owned.includes(itemId)) return 'owned';
  if (level < item.levelGate) return 'level';
  if (gatesOpen < item.gateGate) return 'gates';
  if (economy.tokens < item.price) return 'tokens';
  return 'ok';
}

export function buyItem(
  economy: EconomyState, itemId: string, level: number, gatesOpen: number,
): { economy: EconomyState; ok: boolean; reason: BuyReason } {
  const reason = buyCheck(economy, itemId, level, gatesOpen);
  if (reason !== 'ok') return { economy, ok: false, reason };
  const item = SHOP_BY_ID[itemId] as ShopItem;
  const next: EconomyState = {
    ...economy,
    tokens: economy.tokens - item.price,
    owned: [...economy.owned, itemId],
  };
  // Buying equips immediately (child-simple: see it right away).
  if (item.kind === 'mount' || item.kind === 'vehicle') next.mountId = itemId;
  if (item.id === 'hero-hat') next.hat = true;
  if (item.capeColor) next.capeColor = item.capeColor;
  return { economy: next, ok: true, reason };
}

export function equipItem(
  economy: EconomyState, itemId: string | null,
): EconomyState {
  if (itemId === null) return { ...economy, mountId: null };
  const item = SHOP_BY_ID[itemId];
  if (!item || !economy.owned.includes(itemId)) return economy;
  if (item.kind === 'mount' || item.kind === 'vehicle') {
    return { ...economy, mountId: itemId };
  }
  if (item.id === 'hero-hat') return { ...economy, hat: !economy.hat };
  if (item.capeColor) {
    return {
      ...economy,
      capeColor: economy.capeColor === item.capeColor ? null : item.capeColor,
    };
  }
  return economy;
}

/** Best owned ship speed (0 = no boat, deep water blocks). */
export function shipSpeed(economy: EconomyState): number {
  let best = 0;
  for (const id of economy.owned) {
    const item = SHOP_BY_ID[id];
    if (item?.kind === 'ship') best = Math.max(best, item.speedMul ?? 1);
  }
  return best;
}
export function ownsShip(economy: EconomyState): boolean {
  return shipSpeed(economy) > 0;
}

/** Token earnings: production/mastery/encounters/quests only. */
export const TOKEN_REWARDS = {
  production: 3,
  productionSpeed: 5,
  capture: 15,
  evolve: 20,
  questClaim: 10,
  encounterWin: 10,
} as const;
