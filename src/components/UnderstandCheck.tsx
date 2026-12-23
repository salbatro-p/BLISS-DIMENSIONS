import { useMemo, useState } from 'react';
import { Tex } from './Tex';
import {
  buildCheckPlan, checkProduction, correctPrefix,
} from '../lib/understanding';
import type { UnderstandingCheck } from '../lib/why';
import type { Lang } from '../lib/types';
import { sfx } from '../lib/sound';

/**
 * Production understanding check runner (plan §4): assemble tiles in
 * exact order. No MCQ — distractors are near-misses from the trap.
 */
export function UnderstandCheck({ check, lang, seen, onResult }: {
  check: UnderstandingCheck;
  lang: Lang;
  seen: number;
  onResult: (correct: boolean) => void;
}) {
  const plan = useMemo(
    () => buildCheckPlan(check, lang, seen), [check, lang, seen]);
  const [assembled, setAssembled] = useState<string[]>(
    () => plan.parts.slice(0, plan.prefilled));
  const [used, setUsed] = useState<ReadonlySet<number>>(new Set());
  const [done, setDone] = useState<boolean | null>(null);
  const teachBack = check.kind === 'teach-back';
  const renderTile = (tile: string) =>
    teachBack ? <span>{tile}</span> : <Tex tex={tile} />;
  return (
    <div className="understand-check" data-testid="understand-check"
      data-kind={check.kind}>
      <p className="understand-prompt">
        {lang === 'tr' ? check.prompt.tr : check.prompt.ar}
      </p>
      {check.promptTex && (
        <div dir="ltr"><Tex tex={check.promptTex} block /></div>
      )}
      <div className="encounter-assembled" dir={teachBack ? undefined : 'ltr'}
        data-testid="understand-assembled">
        {assembled.length === 0 && <span className="encounter-empty">…</span>}
        {assembled.map((tile, i) => (
          <span key={i} className="encounter-tile placed">
            {renderTile(tile)}
          </span>
        ))}
      </div>
      <div className="encounter-bank" dir={teachBack ? undefined : 'ltr'}>
        {plan.bank.map((tile, i) => (
          <button key={i} type="button" className="encounter-tile"
            disabled={used.has(i) || done !== null}
            data-testid="understand-bank-tile" data-tile-value={tile}
            onClick={() => {
              const next = [...assembled, tile];
              if (correctPrefix(plan, next)
                > correctPrefix(plan, assembled)) sfx.correct();
              else sfx.wrong();
              setAssembled(next);
              setUsed((u) => new Set(u).add(i));
            }}>
            {renderTile(tile)}
          </button>
        ))}
      </div>
      <div className="encounter-actions">
        <button type="button" className="world-tool"
          data-testid="understand-clear" disabled={done !== null}
          onClick={() => {
            setAssembled(plan.parts.slice(0, plan.prefilled));
            setUsed(new Set());
          }}>
          {lang === 'tr' ? 'Temizle' : 'امسح'}
        </button>
        <button type="button" className="world-action"
          data-testid="understand-submit" disabled={done !== null}
          onClick={() => {
            const ok = checkProduction(plan, assembled);
            setDone(ok);
            if (ok) sfx.correct(); else sfx.wrong();
            window.setTimeout(() => onResult(ok), 700);
          }}>
          {lang === 'tr' ? 'Üret' : 'أنتج'}
        </button>
      </div>
      {done !== null && (
        <p data-testid="understand-result" role="status">
          {done
            ? (lang === 'tr' ? 'Anladın! ✓' : 'فهمت! ✓')
            : (lang === 'tr'
              ? 'Olmadı; onarım kartına bak, tekrar dene.'
              : 'لم يصح، انظر بطاقة الإصلاح وحاول مجددا.')}
        </p>
      )}
    </div>
  );
}
