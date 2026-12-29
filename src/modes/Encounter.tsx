import { useEffect, useMemo, useRef, useState } from 'react';
import { Tex } from '../components/Tex';
import { t } from '../lib/i18n';
import type { Lang } from '../lib/types';
import {
  CREATURE_STAGING, asymptoteDistance, buildFlashPlan,
  checkModifiedProduction, correctPrefix, creaturePressure,
  flashRoundsFor, modifierFlashRounds, selectModifiersForPlan,
  spiderLegs, type EncounterType, type FlashPlan,
} from '../lib/encounters';
import { sfx } from '../lib/sound';
import type { RuleProgress } from '../lib/chain';
import type { Rule } from '../lib/rules';
import { RULE_WHY_BY_ID } from '../lib/why';
import { WhyCard } from '../components/WhyCard';
import { UnderstandCheck } from '../components/UnderstandCheck';
import { diagnoseWrongTiles, repairCheck } from '../lib/understanding';
import { useGame } from '../lib/store';

/**
 * Memorization encounter overlay (v3.7 lesson flow, owner order):
 * 1) TEACH: the lesson is explained well first, with a worked
 *    answered example, and stays until the player presses Skip.
 * 2) QUICK EXAMPLE: only after Skip, the current question's answered
 *    example flashes quickly.
 * 3) FLASH parts, then 4) PRODUCE tile by tile (no MCQ).
 */
export interface EncounterResult {
  success: boolean;
  ruleIds: string[];
  /** Rules whose authored condition tile was actually produced. */
  conditionRuleIds: string[];
  /** Modifier bonus earned on success (v2.5), paid by the shell. */
  bonusInsight?: number;
  bonusTokens?: number;
  comboTiles?: number;
  understanding?: { ruleId: string; kind: string; correct: boolean };
}

type Phase = 'teach' | 'quick-example' | 'flash' | 'produce' | 'done';

export function EncounterOverlay({ type, rules, progress, lang, firstEver,
  extraFlashRounds = 0, flashRoundsOverride, difficulty = 1,
  isNight = false, helpBanner, onCorrectTile, onFinish }: {
  type: EncounterType;
  rules: Rule[];
  progress: Record<string, RuleProgress>;
  lang: Lang;
  firstEver: boolean;
  /** Modifier difficulty 1..3 (v2.5 staging; first-ever = gentle). */
  difficulty?: number;
  isNight?: boolean;
  /** Partner-skill (sing) bonus flash rounds; never the answer. */
  extraFlashRounds?: number;
  /** Tutorial guided production: exactly this many flash rounds. */
  flashRoundsOverride?: number;
  /** Visible companion-help label (e.g. mushroom extra flash). */
  helpBanner?: string;
  onCorrectTile?: () => void;
  onFinish: (result: EncounterResult) => void;
}) {
  const tr = lang === 'tr';
  const [ruleIndex, setRuleIndex] = useState(0);
  const rule = rules[ruleIndex] ?? (rules[0] as Rule);
  const plan: FlashPlan = useMemo(() => {
    const seed = `${type.id}|${ruleIndex}|${rule.id}`;
    const base = buildFlashPlan(rule, ruleIndex, type, seed);
    if (firstEver || flashRoundsOverride !== undefined) return base;
    const mods = selectModifiersForPlan(base, type, seed,
      Math.min(3, Math.max(1, difficulty)), { isNight, firstEver });
    return mods.length > 0
      ? buildFlashPlan(rule, ruleIndex, type, seed, mods) : base;
  }, [rule, ruleIndex, type, firstEver, flashRoundsOverride,
    difficulty, isNight]);
  const modifiers = plan.modifiers ?? [];
  const rounds = flashRoundsOverride
    ?? modifierFlashRounds(
      flashRoundsFor(type, progress, rule.id, firstEver)
      + extraFlashRounds, modifiers);
  const timerTotal = plan.modifierTimerSec ?? type.timerSec;
  const [phase, setPhase] = useState<Phase>('teach');
  const [flashStep, setFlashStep] = useState(0);
  const [assembled, setAssembled] = useState<string[]>(() =>
    plan.parts.filter((_, i) => plan.prefilledIndices.includes(i)));
  const [usedBank, setUsedBank] = useState<ReadonlySet<number>>(new Set());
  const [timeLeft, setTimeLeft] = useState(timerTotal);
  const [wrongAttempts, setWrongAttempts] = useState(0);
  const [repairDone, setRepairDone] = useState(false);
  const understanding = useGame((s) => s.understanding);
  const recordWhyView = useGame((s) => s.recordWhyView);
  const recordUnderstandingCheck = useGame(
    (s) => s.recordUnderstandingCheck);
  const [won, setWon] = useState<boolean | null>(null);
  const finished = useRef(false);
  const conditionMet = useRef<string[]>([]);

  // Reset per rule (storm shelter produces two in a row).
  useEffect(() => {
    setPhase('teach');
    setFlashStep(0);
    setWrongAttempts(0);
    setTimeLeft(timerTotal);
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

  // Quick answered example: brief, only reachable via Skip.
  useEffect(() => {
    if (phase !== 'quick-example') return;
    const timer = window.setTimeout(() => {
      setFlashStep(0);
      setPhase('flash');
    }, 1600);
    return () => window.clearTimeout(timer);
  }, [phase]);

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
    if (phase !== 'produce' || timerTotal <= 0) return;
    if (timeLeft <= 0) {
      finish(false);
      return;
    }
    const timer = window.setTimeout(() => setTimeLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, timeLeft, timerTotal]);

  const finish = (success: boolean, skipRepair = false) => {
    if (finished.current) return;
    if (!success && !skipRepair && !repairDone
      && RULE_WHY_BY_ID[rule.id]) {
      setWon(false);
      setPhase('done');
      return;
    }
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
        bonusInsight: success
          ? plan.modifierRewardBonus?.insight ?? 0 : 0,
        bonusTokens: success
          ? plan.modifierRewardBonus?.tokens ?? 0 : 0,
        comboTiles: correctPrefix(plan, assembled),
      });
    }, 1600);
  };

  const current = flashSequence[flashStep];
  const worked = rule.instances[
    (ruleIndex + 1) % rule.instances.length] ?? rule.instances[0];
  const workedAnswer = worked?.tiles.join('') ?? plan.fullAnswer;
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
      {helpBanner && (
        <p className="encounter-help-label"
          data-testid="encounter-help-label" role="status">
          {helpBanner}
        </p>
      )}
      <p className="encounter-rule">
        {tr ? rule.nameTr : rule.nameAr}
        {rules.length > 1 && ` · ${ruleIndex + 1}/${rules.length}`}
        {timerTotal > 0 && phase === 'produce'
          && ` · ⏱️ ${t(lang, 'encTimeLeft')} ${timeLeft}s`}
      </p>
      {modifiers.length > 0 && (
        <div className="encounter-modifiers" data-testid="encounter-modifiers">
          {modifiers.map((m) => (
            <span key={m.id} className="world-pill"
              data-modifier={m.id}>
              {m.icon} {tr ? m.telegraphTr : m.telegraphAr}
            </span>
          ))}
        </div>
      )}
      {CREATURE_STAGING[type.id] && phase !== 'done' && (
        <div className="encounter-creature" data-testid="encounter-creature"
          data-creature={type.id}
          data-pressure={creaturePressure(plan, assembled, wrongAttempts)
            .toFixed(2)}>
          <span className="encounter-creature-icon">{type.icon}</span>
          <div className="encounter-creature-body">
            <p>{tr
              ? CREATURE_STAGING[type.id]?.stageTr
              : CREATURE_STAGING[type.id]?.stageAr}</p>
            <div className="encounter-pressure" aria-hidden="true">
              <span style={{
                width: `${Math.round(creaturePressure(
                  plan, assembled, wrongAttempts) * 100)}%`,
              }} />
            </div>
            <small>
              {type.id === 'denominator-spider'
                ? `${'🦵'.repeat(spiderLegs(plan, assembled))} `
                  + `${spiderLegs(plan, assembled)}/8 `
                  + `${tr ? 'bacak' : 'أرجل'}`
                : type.id === 'asymptote-stalker'
                  ? `${tr ? 'mesafe' : 'المسافة'} `
                    + `1/${1 + correctPrefix(plan, assembled)} = `
                    + asymptoteDistance(plan, assembled).toFixed(2)
                  : type.id === 'derivative-hound'
                    ? `${tr ? 'tazı hızı' : 'سرعة الكلب'}: `
                      + `${Math.max(1, 6 - correctPrefix(plan, assembled))}`
                    : `${tr ? 'doğru karo' : 'قطع صحيحة'}: `
                      + `${correctPrefix(plan, assembled)}/${plan.parts.length}`}
            </small>
          </div>
        </div>
      )}
      {phase !== 'teach' && (
        <div className="encounter-prompt" dir="ltr">
          <Tex tex={plan.promptTex} block />
        </div>
      )}

      {phase === 'teach' && (
        <div className="encounter-teach" data-testid="encounter-teach">
          <h3>{tr ? '📚 Dersi öğren' : '📚 تعلم الدرس'}</h3>
          <p className="encounter-teach-why">
            {tr ? rule.whyTr : rule.whyAr}
          </p>
          {RULE_WHY_BY_ID[rule.id] && (
            <WhyCard card={RULE_WHY_BY_ID[rule.id]!} lang={lang} />
          )}
          <div className="encounter-worked"
            data-testid="encounter-worked-example">
            <strong>{tr ? 'Çözümlü örnek' : 'مثال محلول'}</strong>
            <ol>
              <li>{tr
                ? 'Soruyu oku: neyin istendiğini bul.'
                : 'اقرأ السؤال: حدد ما هو المطلوب.'}
                <span dir="ltr"><Tex tex={worked?.promptTex ?? plan.promptTex} block /></span>
              </li>
              <li>{tr
                ? `Kuralı uygula: ${rule.whyTr}`
                : `طبق القاعدة: ${rule.whyAr}`}
              </li>
              <li>{tr ? 'Cevabı yaz:' : 'اكتب الجواب:'}
                <span dir="ltr">
                  <Tex tex={`${worked?.promptTex ?? plan.promptTex} = ${workedAnswer}`} block />
                </span>
              </li>
            </ol>
          </div>
          <button type="button" className="world-action encounter-skip"
            data-testid="encounter-teach-skip"
            onClick={() => {
              recordWhyView(rule.id);
              setPhase('quick-example');
            }}>
            Skip · {tr ? 'Geç' : 'تخطي'}
          </button>
        </div>
      )}

      {phase === 'quick-example' && (
        <div className="encounter-quick" data-testid="encounter-quick-example">
          <p>{tr ? '⚡ Hızlı çözümlü örnek' : '⚡ مثال سريع محلول'}</p>
          <div dir="ltr">
            <Tex tex={`${plan.promptTex} = ${plan.fullAnswer}`} block />
          </div>
        </div>
      )}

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
                  const before = correctPrefix(plan, assembled);
                  const next = [...assembled, tile];
                  const after = correctPrefix(plan, next);
                  if (after > before) {
                    sfx.correct();
                    onCorrectTile?.();
                    const refund = modifiers.reduce(
                      (sum, m) => sum + m.secondsPerCorrectTile, 0);
                    if (refund > 0 && timerTotal > 0) {
                      setTimeLeft((tLeft) => tLeft + refund);
                    }
                  } else if (next.length > plan.prefilledIndices.length) {
                    setWrongAttempts((w) => w + 1);
                    sfx.wrong();
                  }
                  setAssembled(next);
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
              onClick={() => finish(checkModifiedProduction(plan, assembled))}>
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
          {!won && RULE_WHY_BY_ID[rule.id] && !repairDone && (
            <div className="encounter-repair"
              data-testid="encounter-repair">
              {diagnoseWrongTiles(
                RULE_WHY_BY_ID[rule.id]!, assembled, plan.parts) && (
                <p data-testid="encounter-diagnosis"
                  data-category={
                    RULE_WHY_BY_ID[rule.id]!.misconception.category}>
                  {tr ? 'Tuzağa düştün; onarım kartı aşağıda.'
                    : 'وقعت في الفخ، وبطاقة الإصلاح في الأسفل.'}
                </p>
              )}
              <WhyCard card={RULE_WHY_BY_ID[rule.id]!}
                lang={lang} compact />
              <UnderstandCheck
                check={repairCheck(RULE_WHY_BY_ID[rule.id]!)}
                lang={lang}
                seen={understanding[rule.id]?.seen ?? 0}
                onResult={(correct) => {
                  const chk = repairCheck(RULE_WHY_BY_ID[rule.id]!);
                  recordUnderstandingCheck(rule.id, chk.kind, correct);
                  setRepairDone(true);
                  finish(false, true);
                }} />
              <button type="button" className="world-tool"
                data-testid="encounter-repair-skip"
                onClick={() => {
                  setRepairDone(true); finish(false, true);
                }}>
                {tr ? 'Şimdilik geç (geri çekil)' : 'تخط الآن وانسحب'}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
