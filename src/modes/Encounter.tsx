import { useEffect, useMemo, useRef, useState } from 'react';
import { Tex } from '../components/Tex';
import { t } from '../lib/i18n';
import type { Lang } from '../lib/types';
import {
  buildFlashPlan, checkProduction, flashRoundsFor,
  type EncounterType, type FlashPlan,
} from '../lib/encounters';
import type { RuleProgress } from '../lib/chain';
import type { Rule } from '../lib/rules';

/**
 * Memorization encounter overlay: flash -> recite/produce.
 * Bandit design faithfully: part of the answer flashes visible, then
 * disappears; another part flashes, disappears; repeated rounds —
 * then the full answer must be produced tile by tile (no MCQ).
 */
export interface EncounterResult {
  success: boolean;
  ruleIds: string[];
  /** Rules whose authored condition tile was actually produced. */
  conditionRuleIds: string[];
}

type Phase = 'flash' | 'produce' | 'done';

export function EncounterOverlay({ type, rules, progress, lang, firstEver,
  extraFlashRounds = 0, flashRoundsOverride, onFinish }: {
  type: EncounterType;
  rules: Rule[];
  progress: Record<string, RuleProgress>;
  lang: Lang;
  firstEver: boolean;
  /** Partner-skill (sing) bonus flash rounds; never the answer. */
  extraFlashRounds?: number;
  /** Tutorial guided production: exactly this many flash rounds. */
  flashRoundsOverride?: number;
  onFinish: (result: EncounterResult) => void;
}) {
  const tr = lang === 'tr';
  const [ruleIndex, setRuleIndex] = useState(0);
  const rule = rules[ruleIndex] ?? (rules[0] as Rule);
  const plan: FlashPlan = useMemo(
    () => buildFlashPlan(rule, ruleIndex, type, `${type.id}|${ruleIndex}`),
    [rule, ruleIndex, type]);
  const rounds = flashRoundsOverride
    ?? flashRoundsFor(type, progress, rule.id, firstEver)
    + extraFlashRounds;
  const [phase, setPhase] = useState<Phase>('flash');
  const [flashStep, setFlashStep] = useState(0);
  const [assembled, setAssembled] = useState<string[]>(() =>
    plan.parts.filter((_, i) => plan.prefilledIndices.includes(i)));
  const [usedBank, setUsedBank] = useState<ReadonlySet<number>>(new Set());
  const [timeLeft, setTimeLeft] = useState(type.timerSec);
  const [won, setWon] = useState<boolean | null>(null);
  const finished = useRef(false);
  const conditionMet = useRef<string[]>([]);

  // Reset per rule (storm shelter produces two in a row).
  useEffect(() => {
    setPhase('flash');
    setFlashStep(0);
    setAssembled(plan.parts.filter(
      (_, i) => plan.prefilledIndices.includes(i)));
    setUsedBank(new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ruleIndex]);

  // Flash sequence: full answer first for full-then-parts/faded,
  // then each part alone, flashing and disappearing, for `rounds`.
  const flashSequence = useMemo(() => {
    const seq: { kind: 'full' | 'part'; value: string; partIndex: number }[] = [];
    if (type.flashMode === 'full-then-parts' || type.flashMode === 'faded') {
      seq.push({ kind: 'full', value: plan.fullAnswer, partIndex: -1 });
    }
    for (let r = 0; r < rounds; r++) {
      plan.parts.forEach((part, i) => {
        seq.push({ kind: 'part', value: part, partIndex: i });
      });
    }
    return seq;
  }, [plan, rounds, type.flashMode]);

  useEffect(() => {
    if (phase !== 'flash') return;
    if (flashStep >= flashSequence.length) {
      setPhase('produce');
      return;
    }
    const current = flashSequence[flashStep];
    const ms = current?.kind === 'full'
      ? Math.max(1400, type.flashMs * 1.6) : type.flashMs;
    const timer = window.setTimeout(() => setFlashStep((s) => s + 1), ms);
    return () => window.clearTimeout(timer);
  }, [phase, flashStep, flashSequence, type.flashMs]);

  // Production timer (storm/herd/rival/wolves): timeout = failure.
  useEffect(() => {
    if (phase !== 'produce' || type.timerSec <= 0) return;
    if (timeLeft <= 0) {
      finish(false);
      return;
    }
    const timer = window.setTimeout(() => setTimeLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, timeLeft, type.timerSec]);

  const finish = (success: boolean) => {
    if (finished.current) return;
    if (success && plan.conditionTile
      && !conditionMet.current.includes(rule.id)) {
      conditionMet.current.push(rule.id);
    }
    if (success && ruleIndex + 1 < rules.length) {
      setRuleIndex(ruleIndex + 1);
      setTimeLeft((s) => s + 25); // correct production feeds the fire
      return;
    }
    finished.current = true;
    setWon(success);
    setPhase('done');
    window.setTimeout(() => {
      onFinish({
        success, ruleIds: rules.map((r) => r.id),
        conditionRuleIds: conditionMet.current,
      });
    }, 1600);
  };

  const current = flashSequence[flashStep];
  const stakeText = type.stakeInsight > 0
    ? `${t(lang, 'encStakes')}: ✨${type.stakeInsight}`
      + (type.stakeMaterials > 0 ? ` + 🪙` : '')
    : `${t(lang, 'encReward')}: ✨${type.rewardInsight}`;

  return (
    <section className="encounter" data-testid="encounter"
      data-encounter-type={type.id}>
      <header className="encounter-head">
        <span className="encounter-icon">{type.icon}</span>
        <div>
          <strong>{tr ? type.nameTr : type.nameAr}</strong>
          <p className="encounter-bubble">
            💬 {tr ? type.demandTr : type.demandAr}
          </p>
        </div>
        <span className="world-pill"><bdi>{stakeText}</bdi></span>
      </header>
      <p className="encounter-rule">
        {tr ? rule.nameTr : rule.nameAr}
        {rules.length > 1 && ` · ${ruleIndex + 1}/${rules.length}`}
        {type.timerSec > 0 && phase === 'produce'
          && ` · ⏱️ ${t(lang, 'encTimeLeft')} ${timeLeft}s`}
      </p>
      <div className="encounter-prompt" dir="ltr">
        <Tex tex={plan.promptTex} block />
      </div>

      {phase === 'flash' && (
        <div className="encounter-flash" data-testid="encounter-flash">
          <p>{t(lang, 'encWatch')}</p>
          <div dir="ltr">
            {current && (
              <div key={flashStep} className="encounter-flash-part"
                data-testid="encounter-flash-part"
                data-part-value={current.value}
                data-part-index={current.partIndex}>
                <Tex tex={current.value} block />
                {current.kind === 'part' && (
                  <small>{current.partIndex + 1}/{plan.parts.length}</small>
                )}
              </div>
            )}
            <div className="encounter-dots">
              {plan.parts.map((_, i) => (
                <span key={i} className={
                  current?.partIndex === i ? 'dot active' : 'dot'} />
              ))}
            </div>
          </div>
        </div>
      )}

      {phase === 'produce' && (
        <div data-testid="encounter-produce">
          <p>{t(lang, 'encRecite')}</p>
          <div className="encounter-assembled" dir="ltr"
            data-testid="encounter-assembled">
            {assembled.length === 0 && <span className="encounter-empty">…</span>}
            {assembled.map((tile, i) => (
              <span key={i} className="encounter-tile placed">
                <Tex tex={tile} />
              </span>
            ))}
          </div>
          <div className="encounter-bank" dir="ltr">
            {plan.bank.map((tile, i) => (
              <button key={i} type="button" className="encounter-tile"
                disabled={usedBank.has(i)}
                data-testid="encounter-bank-tile"
                data-tile-value={tile}
                onClick={() => {
                  setAssembled((a) => [...a, tile]);
                  setUsedBank((u) => new Set(u).add(i));
                }}>
                <Tex tex={tile} />
              </button>
            ))}
          </div>
          <div className="encounter-actions">
            <button type="button" className="world-tool"
              data-testid="encounter-clear"
              onClick={() => {
                setAssembled(plan.parts.filter(
                  (_, i) => plan.prefilledIndices.includes(i)));
                setUsedBank(new Set());
              }}>
              {t(lang, 'encClear')}
            </button>
            <button type="button" className="world-action"
              data-testid="encounter-submit"
              onClick={() => finish(checkProduction(plan, assembled))}>
              {t(lang, 'encSubmit')}
            </button>
          </div>
        </div>
      )}

      {phase === 'done' && (
        <div className="encounter-done" data-testid="encounter-done">
          <span className="encounter-icon">{won ? '🏆' : '💨'}</span>
          <strong>{won ? t(lang, 'encWin') : t(lang, 'encLose')}</strong>
          {!won && firstEver && type.stakeInsight > 0 && (
            <p>{t(lang, 'encGentle')}</p>
          )}
          {!won && !firstEver && type.stakeInsight > 0 && (
            <p>{t(lang, 'encStolen')}</p>
          )}
          <div dir="ltr"><Tex tex={plan.fullAnswer} block /></div>
        </div>
      )}
    </section>
  );
}
