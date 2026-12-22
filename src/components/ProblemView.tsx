import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, XCircle } from 'lucide-react';
import type { Lang, Problem } from '../lib/types';
import { t, reasonText } from '../lib/i18n';
import { shuffled } from '../lib/bank';
import { checkAntiderivative, checkExpression, checkNumeric } from '../lib/verifier';
import { Tex, MixedText } from './Tex';
import { Keypad } from './Keypad';
import { sfx } from '../lib/sound';

export interface AnswerResult {
  correct: boolean;
  reason: string;
}

/**
 * Renders one problem (MCQ or typed) and reports the verdict once.
 * If `hideFeedback`, the verdict is reported immediately without showing
 * correctness (Ironman exam mode).
 */
export function ProblemView({
  problem,
  lang,
  onAnswer,
  hideFeedback = false,
}: {
  problem: Problem;
  lang: Lang;
  onAnswer: (r: AnswerResult) => void;
  hideFeedback?: boolean;
}) {
  const [typed, setTyped] = useState('');
  const [verdict, setVerdict] = useState<AnswerResult | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const choices = useMemo(
    () => (problem.choices ? shuffled(problem.choices) : []),
    [problem.id], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const submit = (r: AnswerResult) => {
    if (verdict) return;
    if (r.correct) sfx.correct(); else sfx.wrong();
    if (hideFeedback) {
      onAnswer(r);
      return;
    }
    setVerdict(r);
  };

  const pickChoice = (i: number) => {
    if (verdict || picked !== null) return;
    setPicked(i);
    submit({ correct: choices[i].correct, reason: choices[i].correct ? 'ok' : 'wrong-choice' });
  };

  const submitTyped = () => {
    const a = problem.answer;
    if (!a) return;
    let verdict: { ok: boolean; reason: string };
    if (problem.type === 'numeric' && a.value !== undefined) {
      verdict = checkNumeric(typed, a.value, a.tolerance ?? 1e-6);
    } else if (problem.type === 'antiderivative' && a.expression) {
      verdict = checkAntiderivative(typed, a.expression, a.requiresAbsLog ?? false);
    } else if (a.expression) {
      verdict = checkExpression(typed, a.expression);
    } else {
      verdict = { ok: false, reason: 'bank-error' };
    }
    submit({ correct: verdict.ok, reason: verdict.reason });
  };

  const steps = lang === 'tr' ? problem.solutionStepsTr : problem.solutionStepsAr;

  return (
    <motion.div
      className="problem-card"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
    >
      <p className="prompt-text">{lang === 'tr' ? problem.promptTr : problem.promptAr}</p>
      <div className="prompt-tex">
        <Tex tex={problem.promptTex} block />
      </div>

      {problem.type === 'mcq' ? (
        <div className="choices">
          {choices.map((c, i) => {
            const state =
              verdict && picked === i
                ? c.correct ? 'choice-correct' : 'choice-wrong'
                : verdict && c.correct
                  ? 'choice-correct'
                  : '';
            return (
              <button
                key={i}
                type="button"
                className={`choice ${state}`}
                onClick={() => pickChoice(i)}
                disabled={!!verdict}
              >
                <span className="choice-letter">{'ABCD'[i]}</span>
                <Tex tex={c.tex} />
              </button>
            );
          })}
        </div>
      ) : (
        <div className="typed-answer">
          <input
            className="answer-input"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            inputMode="none"
            dir="ltr"
            placeholder={t(lang, 'yourAnswer')}
            aria-label={t(lang, 'yourAnswer')}
            disabled={!!verdict}
          />
          {!verdict && <Keypad value={typed} onChange={setTyped} />}
          {!verdict && (
            <button type="button" className="btn-primary" onClick={submitTyped}>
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
        >
          <div className="feedback-head">
            {verdict.correct ? <CheckCircle2 /> : <XCircle />}
            <strong>{verdict.correct ? t(lang, 'correct') : t(lang, 'wrong')}</strong>
          </div>
          {!verdict.correct && verdict.reason !== 'wrong-choice' && (
            <p>{reasonText(lang, verdict.reason)}</p>
          )}
          <div className="solution">
            <strong>{t(lang, 'solution')}</strong>
            <ol>
              {steps.map((s, i) => (
                <li key={i}><MixedText text={s} /></li>
              ))}
            </ol>
          </div>
          <button type="button" className="btn-primary" onClick={() => onAnswer(verdict)}>
            {t(lang, 'next')}
          </button>
        </motion.div>
      )}
    </motion.div>
  );
}
