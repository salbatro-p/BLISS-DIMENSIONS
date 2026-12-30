/**
 * Creature box (v2.6 UI grammar): the storage-box middle pane —
 * paged portrait grid with empty slots visible, job filter chips,
 * captured vs silhouette. Team column and detail pane live beside
 * it in World3D (three panes, portrait-stacked). One tap selects;
 * the detail pane owns every action, so nothing is buried.
 */
import { useState } from 'react';
import {
  HYBRIDS, type AlbumEntry, type CreatureJob,
} from '../lib/world';
import { COMPANION_ABILITIES, WILD_GUIDES } from '../lib/companions';
import { SUMMON_COMBAT_ROLES } from '../lib/summonCombat';
import { slotState } from '../lib/uiGrammar';

export interface CreatureBoxProps {
  lang: 'tr' | 'ar';
  album: AlbumEntry[];
  hybridsOwned: string[];
  team: (string | null)[];
  summonedId: string | null;
  faintedId: string | null;
  activeId: string | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const JOBS: CreatureJob[] = [
  'gather', 'craft', 'cook', 'guard', 'scout', 'sing',
];

const STATE_TEXT: Record<string, { icon: string; tr: string; ar: string }> = {
  out: { icon: '🟢', tr: 'Dışarıda', ar: 'خارج' },
  capsule: { icon: '🔮', tr: 'Kapsülde', ar: 'في الكبسولة' },
  work: { icon: '🧺', tr: 'Kampta çalışıyor', ar: 'يعمل في القاعدة' },
  sleep: { icon: '💤', tr: 'Uyuyor', ar: 'نائم' },
  fainted: { icon: '🩹', tr: 'Dinleniyor', ar: 'يستريح' },
  empty: { icon: '⬜', tr: 'Boş', ar: 'فارغ' },
};

export function CreatureBox(props: CreatureBoxProps): React.JSX.Element {
  const tr = props.lang === 'tr';
  const [jobFilter, setJobFilter] = useState<CreatureJob | 'all'>('all');
  const cells: {
    id: string; icon: string; name: string; job: CreatureJob;
    captured: boolean; mystery: string; vitality?: AlbumEntry['vitality']['state'];
  }[] = [];
  for (const [id, guide] of Object.entries(WILD_GUIDES)) {
    cells.push({
      id, icon: guide.icon, job: guide.job, captured: true,
      mystery: 'revealed',
      name: tr ? guide.nameTr : guide.nameAr,
    });
  }
  for (const entry of props.album) {
    cells.push({
      id: entry.species.id, icon: entry.species.icon,
      job: entry.species.job, captured: entry.captured,
      mystery: entry.mystery, vitality: entry.vitality.state,
      name: entry.captured
        ? (tr ? entry.species.stageNamesTr[entry.stage - 1]
          : entry.species.stageNamesAr[entry.stage - 1]) as string
        : '???',
    });
  }
  for (const hy of HYBRIDS) {
    const owned = props.hybridsOwned.includes(hy.id);
    cells.push({
      id: hy.id, icon: hy.icon,
      job: SUMMON_COMBAT_ROLES[hy.id]?.job ?? 'guard', captured: owned,
      mystery: owned ? 'revealed' : 'unknown',
      name: owned ? (tr ? hy.nameTr : hy.nameAr) : '🥚 ???',
    });
  }
  const shown = jobFilter === 'all'
    ? cells : cells.filter((c) => c.job === jobFilter);
  // Empty slots stay visible (box grammar): pad to a full page of 12.
  const empties = Math.max(0, 12 - shown.length);

  return (
    <div className="creature-box" data-testid="creature-box">
      <div className="chip-row" role="tablist"
        aria-label={tr ? 'Görev filtresi' : 'تصفية حسب المهمة'}>
        <button type="button" role="tab" aria-selected={jobFilter === 'all'}
          className={`filter-chip${jobFilter === 'all' ? ' on' : ''}`}
          data-testid="box-filter-all"
          onClick={() => setJobFilter('all')}>
          🐾 {tr ? 'Hepsi' : 'الكل'}
        </button>
        {JOBS.map((job) => (
          <button key={job} type="button" role="tab"
            aria-selected={jobFilter === job}
            className={`filter-chip${jobFilter === job ? ' on' : ''}`}
            data-testid={`box-filter-${job}`}
            onClick={() => setJobFilter(job)}>
            {COMPANION_ABILITIES[job].icon}{' '}
            {tr ? COMPANION_ABILITIES[job].nameTr
              : COMPANION_ABILITIES[job].nameAr}
          </button>
        ))}
      </div>
      <div className="box-grid" data-testid="box-grid">
        {shown.map((c) => {
          const state = slotState({
            id: c.id, summonedId: props.summonedId,
            faintedId: props.faintedId, vitality: c.vitality,
          });
          const inTeam = props.team.includes(c.id);
          return (
            <button key={c.id} type="button"
              className={`box-cell${c.captured ? '' : ' silhouette'}${
                props.selectedId === c.id ? ' selected' : ''}${
                inTeam ? ' in-team' : ''}`}
              data-testid={`box-cell-${c.id}`}
              data-state={state}
              aria-label={c.name}
              onClick={() => props.onSelect(c.id)}>
              <span className="box-cell-icon">
                {c.mystery === 'unknown' ? '❓' : c.icon}
              </span>
              <small>{c.name}</small>
              <em>
                {c.captured
                  ? `${STATE_TEXT[state]?.icon} ${tr
                    ? STATE_TEXT[state]?.tr : STATE_TEXT[state]?.ar}`
                  : (tr ? 'Yakalanmadı' : 'لم يُمسك به بعد')}
                {props.activeId === c.id ? ' ⭐' : ''}
                {inTeam ? ' 🎒' : ''}
              </em>
            </button>
          );
        })}
        {Array.from({ length: empties }, (_, i) => (
          <span key={`empty-${i}`} className="box-cell empty"
            aria-hidden="true">
            <span className="box-cell-icon">⬜</span>
            <small>{tr ? 'Boş yer' : 'مكان فارغ'}</small>
          </span>
        ))}
      </div>
    </div>
  );
}
