import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Gavel, Timer } from 'lucide-react';
import confetti from 'canvas-confetti';
import { PROBLEMS, shuffled } from '../lib/bank';
import { useGame } from '../lib/store';
import { t } from '../lib/i18n';
import { Tex, MixedText } from '../components/Tex';
import { sfx } from '../lib/sound';

const ROUNDS = 10;
const ROUND_SECONDS = 45;

/** Mode 3 — The Ruthless Grader: find the single wrong line. */
export function Grader() {
  const { lang, go, recordAnswer } = useGame();
  const queue = useMemo(() => shuffled(PROBLEMS.filter((p) => p.trap)).slice(0, ROUNDS), []);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const problem = queue[idx];
  const done = idx >= queue.length;

  useEffect(() => {
    if (done || picked !== null) return;
    setTimeLeft(ROUND_SECONDS);
    const iv = setInterval(() => setTimeLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(iv);
  }, [idx, done, picked]);

  useEffect(() => {
    if (timeLeft === 0 && picked === null && problem) pick(-1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft]);

  if (done) {
    return (
      <div className="end-screen">
        <Gavel size={56} />
        <h2>{t(lang, 'gameOver')}</h2>
        <p className="big-score">{score} / {queue.length}</p>
        <button className="btn-primary" onClick={() => go('home')}>{t(lang, 'home')}</button>
      </div>
    );
  }
  if (!problem?.trap) return null;
  const trap = problem.trap;

  function pick(line: number) {
    if (picked !== null || !problem?.trap) return;
    setPicked(line);
    const correct = line === problem.trap.bugLine;
    recordAnswer(problem.id, problem.topic, correct, 20);
    if (correct) {
      setScore((s) => s + 1);
      sfx.correct();
      confetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
    } else sfx.wrong();
  }

  const next = () => { setPicked(null); setIdx((i) => i + 1); };

  return (
    <div className="mode">
      <div className="hud">
        <span><Gavel size={18} /> {idx + 1}/{queue.length}</span>
        <span className={timeLeft <= 10 ? 'hud-danger' : ''}><Timer size={18} /> {timeLeft}s</span>
        <span className="hud-score">{score}</span>
      </div>
      <div className="problem-card">
        <p className="prompt-text">{lang === 'tr' ? problem.promptTr : problem.promptAr}</p>
        <div className="prompt-tex"><Tex tex={problem.promptTex} block /></div>
        <p className="grader-instruction">{t(lang, 'findBugLine')}</p>
        <div className="trap-lines">
          {trap.linesTex.map((line, i) => {
            const state =
              picked === null ? '' :
              i === trap.bugLine ? 'trap-bug' :
              i === picked ? 'trap-wrong-pick' : 'trap-dim';
            return (
              <motion.button
                key={i}
                type="button"
                className={`trap-line ${state}`}
                onClick={() => pick(i)}
                disabled={picked !== null}
                whileTap={{ scale: 0.98 }}
              >
                <span className="trap-num">{i + 1}</span>
                <Tex tex={line} />
              </motion.button>
            );
          })}
        </div>
        {picked !== null && (
          <motion.div
            className={`feedback ${picked === trap.bugLine ? 'feedback-ok' : 'feedback-bad'}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <strong>{picked === trap.bugLine ? t(lang, 'bugFound') : t(lang, 'bugMissed')}</strong>
            <p><MixedText text={lang === 'tr' ? trap.explanationTr : trap.explanationAr} /></p>
            <button type="button" className="btn-primary" onClick={next}>{t(lang, 'next')}</button>
          </motion.div>
        )}
      </div>
    </div>
  );
}
