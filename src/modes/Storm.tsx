import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Flame, Heart, Timer, Zap } from 'lucide-react';
import confetti from 'canvas-confetti';
import { PROBLEMS, shuffled } from '../lib/bank';
import { useGame } from '../lib/store';
import { t } from '../lib/i18n';
import { ProblemView, type AnswerResult } from '../components/ProblemView';
import { sfx } from '../lib/sound';

/** Mode 1 — Taktik Fırtınası: 90s MCQ sprint, combo multiplier, 3 lives. */
export function Storm() {
  const { lang, go, recordAnswer, noteStreak } = useGame();
  const queue = useMemo(() => shuffled(PROBLEMS.filter((p) => p.type === 'mcq')), []);
  const [idx, setIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(90);
  const [lives, setLives] = useState(3);
  const [streak, setStreak] = useState(0);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const ended = useRef(false);

  useEffect(() => {
    if (done) return;
    const iv = setInterval(() => setTimeLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(iv);
  }, [done]);

  useEffect(() => {
    if ((timeLeft === 0 || lives === 0) && !ended.current) {
      ended.current = true;
      setDone(true);
      if (score > 0) {
        sfx.victory();
        confetti({ particleCount: 90, spread: 70, origin: { y: 0.7 } });
      } else sfx.defeat();
    }
  }, [timeLeft, lives, score]);

  const problem = queue[idx % queue.length];

  const onAnswer = (r: AnswerResult) => {
    recordAnswer(problem.id, problem.topic, r.correct, 10 + streak * 2);
    if (r.correct) {
      const ns = streak + 1;
      setStreak(ns);
      noteStreak(ns);
      setScore((s) => s + 100 * Math.min(5, 1 + Math.floor(ns / 3)) + problem.difficulty * 25);
      if (ns >= 3) sfx.combo(ns);
      setTimeLeft((s) => Math.min(90, s + 2)); // +2s per correct: flow reward
    } else {
      setStreak(0);
      setLives((l) => l - 1);
    }
    setIdx((i) => i + 1);
  };

  if (done) {
    return (
      <div className="end-screen">
        <Zap size={56} />
        <h2>{t(lang, 'gameOver')}</h2>
        <p className="big-score">{score}</p>
        <p>{t(lang, 'score')}</p>
        <button className="btn-primary" onClick={() => go('home')}>{t(lang, 'home')}</button>
      </div>
    );
  }

  return (
    <div className="mode">
      <div className="hud">
        <span className={timeLeft <= 10 ? 'hud-danger' : ''}><Timer size={18} /> {timeLeft}s</span>
        <span><Flame size={18} /> {streak}</span>
        <span>{Array.from({ length: lives }).map((_, i) => <Heart key={i} size={18} fill="currentColor" />)}</span>
        <span className="hud-score">{score}</span>
      </div>
      <div className="time-bar"><motion.div animate={{ width: `${(timeLeft / 90) * 100}%` }} /></div>
      {problem && <ProblemView key={`${problem.id}-${idx}`} problem={problem} lang={lang} onAnswer={onAnswer} />}
    </div>
  );
}
