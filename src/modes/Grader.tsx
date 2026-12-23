import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Gavel, Timer } from 'lucide-react';
import confetti from 'canvas-confetti';
import { byModeTag, shuffled } from '../lib/bank';
import { useGame } from '../lib/store';
import { t } from '../lib/i18n';
import { Tex, MixedText } from '../components/Tex';
import { startTimer, remainingSeconds, isExpired, settle } from '../lib/timer';
import { sfx } from '../lib/sound';
import { haptics } from '../lib/haptics';

const ROUNDS = 10;
const ROUND_SECONDS = 45;
const ALL_VALID = -2;

/** Deterministic pseudo-random: ~1 in 3 rounds shows a fully valid solution. */
function showsValid(problemId: string, round: number): boolean {
  let hash = round * 31;
  for (const ch of problemId) hash = (hash * 33 + ch.charCodeAt(0)) % 997;
  return hash % 3 === 0;
}

/**
 * Mode 3 — The Ruthless Grader: paired valid/flawed solutions.
 * Sometimes every step is correct; "all steps valid" kills guessing.
 * Feedback names the trap category; misses feed misconception stats.
 */
export function Grader() {
  const { lang, go, recordAnswer, recordMisconception } = useGame();
  const queue = useMemo(
    () => shuffled(byModeTag('grader').filter((p) => p.trap)).slice(0, ROUNDS), []);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const timer = useRef(startTimer(ROUND_SECONDS * 1000));
  const problem = queue[idx];
  const done = idx >= queue.length;
  const valid = problem ? showsValid(problem.id, idx) : false;

  useEffect(() => {
    if (done || picked !== null) return;
    timer.current = startTimer(ROUND_SECONDS * 1000);
    setTimeLeft(ROUND_SECONDS);
    const iv = window.setInterval(() => {
      setTimeLeft(remainingSeconds(timer.current));
      if (isExpired(timer.current)) pick(-1);
    }, 200);
    return () => window.clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, done, picked]);

  if (done) {
    return (
      <div className="end-screen" data-testid="grader-end">
        <Gavel size={56} />
        <h2>{t(lang, 'gameOver')}</h2>
        <p className="big-score" data-testid="score">{score} / {queue.length}</p>
        <button className="btn-primary" onClick={() => go('home')}>{t(lang, 'home')}</button>
      </div>
    );
  }
  if (!problem?.trap) return null;
  const trap = problem.trap;
  const lines = valid ? trap.validLinesTex : trap.linesTex;
  const correctPick = valid ? ALL_VALID : trap.bugLine;

  function pick(line: number) {
    if (picked !== null || !problem?.trap) return;
    timer.current = settle(timer.current, line >= 0 || line === ALL_VALID);
    setPicked(line);
    const correct = line === correctPick;
    recordAnswer(problem.id, problem.topic, correct, 20);
    if (!correct) recordMisconception(problem.trap.category);
    if (correct) {
      setScore((s) => s + 1);
      sfx.correct(); haptics.correct();
      confetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
    } else { sfx.wrong(); haptics.wrong(); }
  }

  const next = () => { setPicked(null); setIdx((i) => i + 1); };

  return (
    <div className="mode">
      <div className="hud" role="status">
        <span><Gavel size={18} /> {idx + 1}/{queue.length}</span>
        <span className={timeLeft <= 10 ? 'hud-danger' : ''} data-testid="timer">
          <Timer size={18} /> {timeLeft}s
        </span>
        <span className="hud-score" data-testid="score">{score}</span>
      </div>
      <div className="problem-card" data-testid="problem-card">
        <p className="prompt-text"><MixedText text={lang === 'tr' ? problem.promptTr : problem.promptAr} /></p>
        <div className="prompt-tex" dir="ltr"><Tex tex={problem.promptTex} block /></div>
        <p className="grader-instruction">{t(lang, 'findBugLine')}</p>
        <div className="trap-lines">
          {lines.map((line, i) => {
            const state =
              picked === null ? '' :
              !valid && i === trap.bugLine ? 'trap-bug' :
              i === picked ? 'trap-wrong-pick' : 'trap-dim';
            return (
              <motion.button
                key={i} type="button"
                className={`trap-line ${state}`}
                onClick={() => pick(i)}
                disabled={picked !== null}
                whileTap={{ scale: 0.98 }}
                data-testid="trap-line"
                aria-pressed={picked === i}
              >
                <span className="trap-num">{i + 1}</span>
                <Tex tex={line} />
              </motion.button>
            );
          })}
          <motion.button
            type="button"
            className={`trap-line all-valid ${
              picked === ALL_VALID ? (valid ? 'trap-valid-pick' : 'trap-wrong-pick') : ''
            }`}
            onClick={() => pick(ALL_VALID)}
            disabled={picked !== null}
            whileTap={{ scale: 0.98 }}
            data-testid="all-valid"
            aria-pressed={picked === ALL_VALID}
          >
            <CheckCircle2 size={20} />
            <span>{t(lang, 'allStepsValid')}</span>
          </motion.button>
        </div>
        {picked !== null && (
          <motion.div
            className={`feedback ${picked === correctPick ? 'feedback-ok' : 'feedback-bad'}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            role="status" data-testid="feedback"
          >
            <strong>
              {picked === -1 ? t(lang, 'timeUp')
                : valid && picked === ALL_VALID ? t(lang, 'validSolution')
                : picked === correctPick ? t(lang, 'bugFound')
                : t(lang, 'bugMissed')}
            </strong>
            {!valid && (
              <>
                <p>
                  <strong>{t(lang, 'errorKind')}:</strong>{' '}
                  {lang === 'tr' ? trap.reasonTr : trap.reasonAr}
                </p>
                <p><MixedText text={lang === 'tr' ? trap.explanationTr : trap.explanationAr} /></p>
              </>
            )}
            <button type="button" className="btn-primary" onClick={next}
              data-testid="next-button">
              {t(lang, 'next')}
            </button>
          </motion.div>
        )}
      </div>
    </div>
  );
}
