import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Flame, Heart, Timer, Zap } from 'lucide-react';
import confetti from 'canvas-confetti';
import { byModeTag, shuffled } from '../lib/bank';
import { useGame } from '../lib/store';
import { t } from '../lib/i18n';
import { ProblemView, type AnswerResult } from '../components/ProblemView';
import { MethodPhase } from '../components/MethodPhase';
import { startTimer, extendTimer, remainingSeconds, isExpired, settle } from '../lib/timer';
import { sfx } from '../lib/sound';
import { haptics } from '../lib/haptics';

const STORM_SECONDS = 90;

/**
 * Mode 1 — Taktik Fırtınası: method-recognition phase (5s) then solve,
 * 90s deadline sprint, combo multiplier, 3 lives.
 */
export function Storm() {
  const { lang, go, recordAnswer, noteStreak } = useGame();
  const queue = useMemo(() => shuffled(byModeTag('storm')), []);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<'method' | 'solve'>('method');
  const [methodCorrect, setMethodCorrect] = useState(false);
  const [timeLeft, setTimeLeft] = useState(STORM_SECONDS);
  const [lives, setLives] = useState(3);
  const [streak, setStreak] = useState(0);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const timer = useRef(startTimer(STORM_SECONDS * 1000));
  const ended = useRef(false);

  useEffect(() => {
    if (done) return;
    const iv = window.setInterval(() => {
      setTimeLeft(remainingSeconds(timer.current));
      if (isExpired(timer.current)) setDone(true);
    }, 200);
    return () => window.clearInterval(iv);
  }, [done]);

  useEffect(() => {
    if ((done || lives === 0) && !ended.current) {
      ended.current = true;
      timer.current = settle(timer.current, false);
      setDone(true);
      if (score > 0) {
        sfx.victory(); haptics.victory();
        confetti({ particleCount: 90, spread: 70, origin: { y: 0.7 } });
      } else { sfx.defeat(); haptics.timeout(); }
    }
  }, [done, lives, score]);

  const problem = queue[idx % queue.length];

  const onMethod = (correct: boolean) => {
    setMethodCorrect(correct);
    if (correct) setScore((s) => s + 50);
    setPhase('solve');
  };

  const onAnswer = (r: AnswerResult) => {
    if (!problem) return;
    recordAnswer(problem.id, problem.topic, r.correct, 10 + streak * 2);
    if (r.correct) {
      const ns = streak + 1;
      setStreak(ns);
      noteStreak(ns);
      setScore((s) => s + Math.round(
        (100 * Math.min(5, 1 + Math.floor(ns / 3)) + problem.difficulty * 25)
        * r.partialCredit));
      if (ns >= 3) sfx.combo(ns);
      timer.current = extendTimer(timer.current, 2000, STORM_SECONDS * 1000);
    } else {
      setStreak(0);
      setLives((l) => l - 1);
    }
    setIdx((i) => i + 1);
    setPhase('method');
    setMethodCorrect(false);
  };

  if (done) {
    return (
      <div className="end-screen" data-testid="storm-end">
        <Zap size={56} />
        <h2>{t(lang, 'gameOver')}</h2>
        <p className="big-score" data-testid="score">{score}</p>
        <p>{t(lang, 'score')}</p>
        <button className="btn-primary" onClick={() => go('home')}>{t(lang, 'home')}</button>
      </div>
    );
  }

  return (
    <div className="mode">
      <div className="hud" role="status">
        <span className={timeLeft <= 10 ? 'hud-danger' : ''} data-testid="timer">
          <Timer size={18} /> {timeLeft}s
        </span>
        <span><Flame size={18} /> {streak}</span>
        <span>{Array.from({ length: lives }).map((_, i) => (
          <Heart key={i} size={18} fill="currentColor" />))}</span>
        <span className="hud-score" data-testid="score">{score}</span>
      </div>
      <div className="time-bar">
        <motion.div animate={{ width: `${(timeLeft / STORM_SECONDS) * 100}%` }} />
      </div>
      {problem && phase === 'method' && (
        <MethodPhase
          key={`m-${problem.id}-${idx}`} problem={problem} lang={lang}
          onDone={onMethod}
        />
      )}
      {problem && phase === 'solve' && (
        <ProblemView
          key={`${problem.id}-${idx}`} problem={problem} lang={lang}
          onAnswer={onAnswer} methodCorrect={methodCorrect}
        />
      )}
    </div>
  );
}
