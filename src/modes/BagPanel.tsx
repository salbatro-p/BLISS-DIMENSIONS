/**
 * Bag tab (v2.6 UI grammar): inventory grid | hero + equipped slots |
 * stat list, Palworld three-column grammar in portrait stacking.
 * Everything owned in one glance; silhouettes show the saving goal.
 * Tokens = spendable, XP = unspent hero power — never blurred.
 */
import { useMemo, useState } from 'react';
import {
  BUILDINGS, MATERIALS, type WorldState,
} from '../lib/world';
import { SHOP_ITEMS, ownsShip, type EconomyState } from '../lib/economy';
import {
  BAG_MATERIAL_ORDER, bagCategoryForShop,
  type BagCategory, type BagEntry,
} from '../lib/uiGrammar';

export interface BagPanelProps {
  lang: 'tr' | 'ar';
  world: WorldState;
  level: number;
  xp: number;
  maxXp: number;
  masteredCount: number;
  totalRules: number;
  hpFrac: number;
  staminaFrac: number;
  blackStones: number;
  blackStonesRequired: number;
  onEquip: (itemId: string) => void;
  onOpenShop: () => void;
}

const SHELF_TEXT: Record<BagCategory | 'all', {
  icon: string; tr: string; ar: string;
}> = {
  all: { icon: '🎒', tr: 'Hepsi', ar: 'الكل' },
  material: { icon: '🧰', tr: 'Malzeme', ar: 'المواد' },
  mount: { icon: '🐴', tr: 'Binek', ar: 'المركوب' },
  ship: { icon: '⛵', tr: 'Gemi', ar: 'السفن' },
  gear: { icon: '🛡️', tr: 'Ekipman', ar: 'العتاد' },
  cosmetic: { icon: '🎩', tr: 'Görünüm', ar: 'المظهر' },
  building: { icon: '🏠', tr: 'Yapı', ar: 'المباني' },
};

function entries(world: WorldState): BagEntry[] {
  const eco: EconomyState = world.economy;
  const out: BagEntry[] = [];
  for (const m of BAG_MATERIAL_ORDER) {
    const def = MATERIALS[m];
    out.push({
      key: `mat-${m}`, category: 'material', icon: def.icon,
      nameTr: def.nameTr, nameAr: def.nameAr,
      descTr: 'Doğru cevap yazınca kazanılır, inşaatta harcanır.',
      descAr: 'تكسبه بكتابة الجواب الصحيح وتنفقه في البناء.',
      count: world.materials[m], owned: world.materials[m] > 0,
      equipped: false, equipId: null,
    });
  }
  for (const item of SHOP_ITEMS) {
    const owned = eco.owned.includes(item.id);
    out.push({
      key: `shop-${item.id}`, category: bagCategoryForShop(item.kind),
      icon: item.icon, nameTr: item.nameTr, nameAr: item.nameAr,
      descTr: item.descTr, descAr: item.descAr,
      count: null, owned,
      equipped: eco.mountId === item.id
        || (item.id === 'hero-hat' && eco.hat)
        || (!!item.capeColor && eco.capeColor === item.capeColor),
      equipId: owned ? item.id : null,
    });
  }
  for (const def of BUILDINGS) {
    const built = world.buildings[def.id];
    out.push({
      key: `bld-${def.id}`, category: 'building', icon: def.icon,
      nameTr: def.nameTr, nameAr: def.nameAr,
      descTr: def.descTr, descAr: def.descAr,
      count: built ? built.level : null, owned: !!built,
      equipped: !!built?.placement, equipId: null,
    });
  }
  return out;
}

export function BagPanel(props: BagPanelProps): React.JSX.Element {
  const tr = props.lang === 'tr';
  const [shelf, setShelf] = useState<BagCategory | 'all'>('all');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const all = useMemo(() => entries(props.world), [props.world]);
  const shown = shelf === 'all'
    ? all : all.filter((e) => e.category === shelf);
  const selected = all.find((e) => e.key === selectedKey) ?? shown[0];
  const eco = props.world.economy;
  const mount = SHOP_ITEMS.find((i) => i.id === eco.mountId);
  const materialTotal = BAG_MATERIAL_ORDER
    .reduce((s, m) => s + props.world.materials[m], 0);

  return (
    <div data-testid="world-bag">
      <p className="world-note">
        🎒 {tr
          ? 'Her şey tek bakışta. Soluk olanlar biriktirme hedeflerin. Jetonlar harcanır; XP güçtür, asla harcanmaz.'
          : 'كل شيء في نظرة واحدة. الصور الباهتة هي الأشياء التي تدّخر لها. العملات تُنفق، والقوة لا تُنفق أبدًا.'}
      </p>
      {/* Hero card + equipped slots + stats (centre/right columns) */}
      <div className="bag-hero" data-testid="bag-hero">
        <span className="bag-hero-icon" aria-hidden="true">🧙</span>
        <div className="bag-hero-main">
          <strong>
            {tr ? 'Kahraman' : 'البطل'} · {tr ? 'Seviye' : 'المستوى'}{' '}
            {props.level}
          </strong>
          <span>⚡ {props.xp}/{props.maxXp} XP · 📚{' '}
            {props.masteredCount}/{props.totalRules}{' '}
            {tr ? 'ustalaştığın kural' : 'قاعدة أتقنتها'}</span>
          <span>❤️ {Math.round(props.hpFrac * 100)}% · 🏃{' '}
            {Math.round(props.staminaFrac * 100)}%</span>
          <span>🪙 {eco.tokens} {tr ? 'jeton (harcanır)' : 'عملات (تُنفق)'}
            {' · '}⚫ {props.blackStones}/{props.blackStonesRequired}
            {' · '}🧰 {materialTotal}</span>
        </div>
        <div className="bag-equipped" data-testid="bag-equipped">
          <span>{mount ? mount.icon : '🚶'}<small>
            {mount ? (tr ? mount.nameTr : mount.nameAr)
              : (tr ? 'Yaya' : 'على القدمين')}</small></span>
          <span>{eco.hat ? '🎩' : '⬜'}<small>
            {tr ? 'Şapka' : 'القبعة'}</small></span>
          <span>{eco.capeColor ? '🧣' : '⬜'}<small>
            {tr ? 'Pelerin' : 'العباءة'}</small></span>
          <span>{ownsShip(eco) ? '⛵' : '⬜'}<small>
            {tr ? 'Gemi' : 'السفينة'}</small></span>
        </div>
      </div>
      {/* Shelf filter chips */}
      <div className="chip-row" role="tablist" aria-label={tr ? 'Çanta rafları' : 'رفوف الحقيبة'}>
        {(Object.keys(SHELF_TEXT) as (BagCategory | 'all')[]).map((id) => (
          <button key={id} type="button" role="tab"
            aria-selected={shelf === id}
            className={`filter-chip${shelf === id ? ' on' : ''}`}
            data-testid={`bag-shelf-${id}`}
            onClick={() => setShelf(id)}>
            {SHELF_TEXT[id].icon} {tr ? SHELF_TEXT[id].tr : SHELF_TEXT[id].ar}
          </button>
        ))}
      </div>
      {/* Item grid: icon + count, owned vs silhouette */}
      <div className="bag-grid" data-testid="bag-grid">
        {shown.map((e) => (
          <button key={e.key} type="button"
            className={`bag-cell${e.owned ? '' : ' silhouette'}${
              selected?.key === e.key ? ' selected' : ''}${
              e.equipped ? ' equipped' : ''}`}
            data-testid={`bag-cell-${e.key}`}
            aria-label={tr ? e.nameTr : e.nameAr}
            onClick={() => setSelectedKey(e.key)}>
            <span className="bag-cell-icon">{e.owned ? e.icon : '❓'}</span>
            <small>{e.owned ? (tr ? e.nameTr : e.nameAr)
              : (tr ? '???' : '؟؟؟')}</small>
            {e.count !== null && <em>×{e.count}</em>}
            {e.equipped && <em className="bag-eq">⭐</em>}
          </button>
        ))}
      </div>
      {/* Detail pane for the selected cell */}
      {selected && (
        <article className="bag-detail" data-testid="bag-detail">
          <span className="world-card-icon">
            {selected.owned ? selected.icon : '❓'}
          </span>
          <div>
            <strong>{selected.owned
              ? (tr ? selected.nameTr : selected.nameAr)
              : (tr ? 'Henüz sende yok' : 'ليس لديك بعد')}</strong>
            <p>{tr ? selected.descTr : selected.descAr}</p>
            {selected.count !== null && (
              <p>×{selected.count}</p>
            )}
            <div className="bag-detail-actions">
              {selected.equipId && (
                <button type="button" className="world-action"
                  data-testid="bag-equip"
                  onClick={() => props.onEquip(selected.equipId as string)}>
                  {selected.equipped
                    ? (tr ? 'Çıkar / değiştir' : 'أزل / بدّل')
                    : (tr ? 'Kuşan' : 'جهّز')}
                </button>
              )}
              {!selected.owned && selected.category !== 'material'
                && selected.category !== 'building' && (
                <button type="button" className="world-tool"
                  data-testid="bag-to-shop" onClick={props.onOpenShop}>
                  🛒 {tr ? 'Dükkânda gör' : 'انظر في المتجر'}
                </button>
              )}
            </div>
          </div>
        </article>
      )}
    </div>
  );
}
