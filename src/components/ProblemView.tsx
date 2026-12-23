import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Lightbulb, XCircle } from 'lucide-react';
import type { Lang, Problem } from '../lib/types';
import { t, reasonText } from '../lib/i18n';
import { shuffled } from '../lib/bank';
import {
  checkAntiderivative, checkExpression, checkInterval,
  checkNumeric, checkScalarOrDne,
} from '../lib/verifier';
import { Tex, MixedText } from './Tex';
import { Keypad } from './Keypad';
import { sfx } from '../lib/sound';
import { haptics } from '../lib/haptics';

export interface AnswerResult {
  correct: boolean;
  reason: string;
  /** 0..1 rubric partial credit (method/hint aware). */
  partialCredit: number;
  attempts: number;
}

/**
 * Renders one problem (MCQ, typed, interval, scalar-or-DNE).
 * First miss shows the bilingual hint and allows one retry
 * (except hideFeedback exam mode: no hint, no retry, immediate report).
 */
export function ProblemView({
  problem, lang, onAnswer, hideFeedback = false, methodCorrect = false,
}: {
  problem: Problem;
  lang: Lang;
  onAnswer: (r: AnswerResult) => void;
  hideFeedback?: boolean;
  methodCorrect?: boolean;
}) {
  const [typed, setTyped] = useState('');
  const [verdict, setVerdict] = useState<AnswerResult | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [hintShown, setHintShown] = useState(false);
  const [deadChoices, setDeadChoices] = useState<Set<number>>(new Set());
  const choices = useMemo(
    () => (problem.choices ? shuffled(problem.choices) : []),
    [problem.id], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const partialFor = (correct: boolean, attemptCount: number): number => {
    if (correct) return attemptCount <= 1 ? 1 : 0.7;
    return methodCorrect ? 0.4 : 0;
  };

  const submit = (r: { correct: boolean; reason: string }) => {
    if (verdict) return;
    const attemptCount = attempts + 1;
    setAttempts(attemptCount);
    if (!r.correct && !hideFeedback && attemptCount === 1) {
      // First miss: coach with the hint, allow exactly one retry.
      sfx.wrong(); haptics.wrong();
      setHintShown(true);
      return;
    }
    const result: AnswerResult = {
      ...r, partialCredit: partialFor(r.correct, attemptCount),
      attempts: attemptCount,
    };
    if (r.correct) { sfx.correct(); haptics.correct(); }
    else { sfx.wrong(); haptics.wrong(); }
    if (hideFeedback) { onAnswer(result); return; }
    setVerdict(result);
  };

  const pickChoice = (i: number) => {
    if (verdict || deadChoices.has(i)) return;
    const choice = choices[i];
    if (!choice) return;
    if (!choice.correct && !hideFeedback && attempts === 0) {
      setDeadChoices(new Set(deadChoices).add(i));
    } else {
      setPicked(i);
    }
    submit({ correct: choice.correct, reason: choice.correct ? 'ok' : 'wrong-choice' });
  };

  const submitTyped = () => {
    const a = problem.answer;
    if (!a) return;
    let v: { ok: boolean; reason: string };
    if (problem.type === 'interval' && a.interval) {
      v = checkInterval(typed, a.interval);
    } else if (problem.type === 'scalar_or_dne') {
      v = checkScalarOrDne(typed, {
        dne: a.dne ?? false, value: a.value, tolerance: a.tolerance,
      });
    } else if (problem.type === 'numeric' && a.value !== undefined) {
      v = checkNumeric(typed, a.value, a.tolerance ?? 1e-6);
    } else if (problem.type === 'antiderivative' && a.expression) {
      v = checkAntiderivative(
        typed, a.expression, a.requiresAbsLog ?? false, problem.sampleComponents);
    } else if (a.expression) {
      v = checkExpression(typed, a.expression);
    } else {
      v = { ok: false, reason: 'bank-error' };
    }
    if (!v.ok && !hideFeedback && attempts === 0) setTyped('');
    submit({ correct: v.ok, reason: v.reason });
  };

  const steps = lang === 'tr' ? problem.solutionStepsTr : problem.solutionStepsAr;
  const rubric = lang === 'tr' ? problem.rubricStepsTr : problem.rubricStepsAr;

  return (
    <motion.div
      className="problem-card"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      data-testid="problem-card"
    >
      <p className="prompt-text"><MixedText text={lang === 'tr' ? problem.promptTr : problem.promptAr} /></p>
      <div className="prompt-tex" dir="ltr"><Tex tex={problem.promptTex} block /></div>

      {hintShown && !verdict && (
        <motion.div
          className="hint-box" role="status" data-testid="hint"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }}
        >
          <Lightbulb size={18} />
          <span>
            <strong>{t(lang, 'hint')}:</strong>{' '}
            {lang === 'tr' ? problem.hintTr : problem.hintAr}
            {' · '}{t(lang, 'tryAgain')}
          </span>
        </motion.div>
      )}

      {problem.type === 'mcq' ? (
        <div className="choices">
          {choices.map((c, i) => {
            const state =
              deadChoices.has(i) ? 'choice-wrong choice-dead' :
              verdict && picked === i
                ? c.correct ? 'choice-correct' : 'choice-wrong'
                : verdict && c.correct ? 'choice-correct' : '';
            return (
              <button
                key={i} type="button"
                className={`choice ${state}`}
                onClick={() => pickChoice(i)}
                disabled={!!verdict || deadChoices.has(i)}
                data-testid="choice"
                aria-pressed={picked === i}
              >
                <span className="choice-letter">{'ABCD'[i]}</span>
                <Tex tex={c.tex} />
              </button>
            );
          })}
        </div>
      ) : (
        <div className="typed-answer">
          {problem.type === 'interval' && (
            <p className="input-hint"><MixedText text={t(lang, 'intervalHint')} /></p>
          )}
          <input
            className="answer-input" value={typed}
            onChange={(e) => setTyped(e.target.value)}
            inputMode="none" dir="ltr"
            placeholder={t(lang, 'yourAnswer')}
            aria-label={t(lang, 'yourAnswer')}
            disabled={!!verdict}
            data-testid="answer-input"
          />
          {!verdict && problem.type === 'scalar_or_dne' && (
            <button
              type="button" className="btn-ghost" data-testid="dne-button"
              onClick={() => { setTyped('dne'); }}
            >
              {t(lang, 'dneAnswer')}
            </button>
          )}
          {!verdict && <Keypad value={typed} onChange={setTyped} />}
          {!verdict && (
            <button type="button" className="btn-primary" onClick={submitTyped}
              data-testid="check-button">
              {t(lang, 'check')}
            </button>
          )}
        </div>
      )}

      {verdict && (
        <motion.div
          className={`feedback ${verdict.correct ? 'feedback-ok' : 'feedback-bad'}`}
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          role="status" data-testid="feedback"
        >
          <div className="feedback-head">
            {verdict.correct ? <CheckCircle2 /> : <XCircle />}
            <strong>{verdict.correct ? t(lang, 'correct') : t(lang, 'wrong')}</strong>
            {verdict.partialCredit > 0 && verdict.partialCredit < 1 && (
              <span className="partial-badge">
                {t(lang, 'partialCredit')} %{Math.round(verdict.partialCredit * 100)}
              </span>
            )}
          </div>
          {!verdict.correct && verdict.reason !== 'wrong-choice' && (
            <p><MixedText text={reasonText(lang, verdict.reason)} /></p>
          )}
          <div className="solution">
            <strong>{t(lang, 'solution')}</strong>
            <ol>{steps.map((s, i) => <li key={i}><MixedText text={s} /></li>)}</ol>
            <strong>{t(lang, 'rubric')}</strong>
            <ol>{rubric.map((s, i) => <li key={i}><MixedText text={s} /></li>)}</ol>
          </div>
          <button type="button" className="btn-primary"
            onClick={() => onAnswer(verdict)} data-testid="next-button">
            {t(lang, 'next')}
          </button>
        </motion.div>
      )}
    </motion.div>
  );
}
