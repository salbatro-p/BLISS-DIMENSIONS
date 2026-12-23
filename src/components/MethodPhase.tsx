import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Timer, Wrench } from 'lucide-react';
import type { Lang, Problem } from '../lib/types';
import { t } from '../lib/i18n';
import { shuffled } from '../lib/bank';
import { startTimer, settle, remainingSeconds, isExpired } from '../lib/timer';
import { Tex, MixedText } from './Tex';
import { sfx } from '../lib/sound';
import { haptics } from '../lib/haptics';

export const METHOD_SECONDS = 5;

/**
 * Method-recognition phase: 5 seconds to pick the technique before
 * solving. Trains the skill that decides exam questions. Deadline-based,
 * settles exactly once; timeout = no bonus, play continues.
 */
export function MethodPhase({
  problem, lang, onDone,
}: {
  problem: Problem;
  lang: Lang;
  onDone: (correct: boolean) => void;
}) {
  const [options] = useState(() => shuffled(problem.methodOptions));
  const [picked, setPicked] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(METHOD_SECONDS);
  const timer = useRef(startTimer(METHOD_SECONDS * 1000));
  const done = useRef(false);

  const finish = (correct: boolean) => {
    if (done.current) return;
    done.current = true;
    timer.current = settle(timer.current, true);
    if (correct) { sfx.correct(); haptics.correct(); }
    else { sfx.wrong(); haptics.wrong(); }
    window.setTimeout(() => onDone(correct), 650);
  };

  useEffect(() => {
    const iv = window.setInterval(() => {
      setSeconds(remainingSeconds(timer.current));
      if (isExpired(timer.current) && !done.current) {
        done.current = true;
        timer.current = settle(timer.current, false);
        haptics.timeout();
        onDone(false);
      }
    }, 100);
    return () => window.clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (id: string) => {
    if (picked !== null || done.current) return;
    setPicked(id);
    finish(id === problem.correctMethod);
  };

  return (
    <motion.div
      className="problem-card method-phase"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      data-testid="method-phase"
    >
      <div className="hud">
        <span><Wrench size={18} /> {t(lang, 'chooseMethod')}</span>
        <span className={seconds <= 2 ? 'hud-danger' : ''} data-testid="method-timer">
          <Timer size={18} /> {seconds}s
        </span>
      </div>
      <p className="prompt-text"><MixedText text={lang === 'tr' ? problem.promptTr : problem.promptAr} /></p>
      <div className="prompt-tex" dir="ltr"><Tex tex={problem.promptTex} block /></div>
      <div className="choices">
        {options.map((m) => {
          const state =
            picked === null ? '' :
            m.id === problem.correctMethod ? 'choice-correct' :
            m.id === picked ? 'choice-wrong' : '';
          return (
            <button
              key={m.id}
              type="button"
              className={`choice ${state}`}
              onClick={() => pick(m.id)}
              disabled={picked !== null}
              data-testid="method-option"
              aria-pressed={picked === m.id}
            >
              <span>{lang === 'tr' ? m.tr : m.ar}</span>
            </button>
          );
        })}
      </div>
    </motion.div>
  );
}
