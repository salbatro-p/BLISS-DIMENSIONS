import { useMemo, useState } from 'react';
import { CalendarCheck, Flame } from 'lucide-react';
import confetti from 'canvas-confetti';
import { PROBLEMS, shuffled } from '../lib/bank';
import { useGame } from '../lib/store';
import { t } from '../lib/i18n';
import { ProblemView, type AnswerResult } from '../components/ProblemView';
import { MethodPhase } from '../components/MethodPhase';
import { sfx } from '../lib/sound';
import { haptics } from '../lib/haptics';

const QUESTIONS = 10;

/** Deterministic daily seed: same 10 problems for everyone that day. */
function dailyQueue(): typeof PROBLEMS {
  const today = new Date().toISOString().slice(0, 10);
  let seed = 0;
  for (const ch of today) seed = (seed * 31 + ch.charCodeAt(0)) % 100000;
  const pool = [...PROBLEMS];
  // Seeded Fisher-Yates (mulberry32).
  let a = seed + 0x6d2b79f5;
  const rand = () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = pool[i] as typeof pool[number]; pool[i] = pool[j] as typeof pool[number]; pool[j] = tmp;
  }
  void shuffled;
  return pool.slice(0, QUESTIONS);
}

/**
 * Daily Session: fixed 10-question loop with method phase, summary,
 * replay and persistent best score — a complete daily habit loop.
 */
export function Daily() {
  const { lang, go, recordAnswer, recordDaily, dailyBest } = useGame();
  const [run, setRun] = useState(0);
  const queue = useMemo(() => dailyQueue(), [run]); // eslint-disable-line react-hooks/exhaustive-deps
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<'method' | 'solve'>('method');
  const [methodCorrect, setMethodCorrect] = useState(false);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const done = idx >= queue.length;
  const problem = queue[idx];

  const onMethod = (correct: boolean) => {
    setMethodCorrect(correct);
    if (correct) setScore((s) => s + 50);
    setPhase('solve');
  };

  const onAnswer = (r: AnswerResult) => {
    if (!problem) return;
    recordAnswer(problem.id, problem.topic, r.correct, 15);
    const gained = r.correct ? Math.round(100 * r.partialCredit) : 0;
    const nextScore = score + gained;
    setScore(nextScore);
    if (r.correct) setCorrectCount((c) => c + 1);
    if (idx + 1 >= queue.length) {
      recordDaily(nextScore);
      sfx.victory(); haptics.victory();
      confetti({ particleCount: 110, spread: 80, origin: { y: 0.65 } });
    }
    setIdx((i) => i + 1);
    setPhase('method');
    setMethodCorrect(false);
  };

  const replay = () => {
    setIdx(0); setScore(0); setCorrectCount(0);
    setPhase('method'); setMethodCorrect(false);
    setRun((r) => r + 1);
  };

  if (done) {
    return (
      <div className="end-screen" data-testid="daily-end">
        <CalendarCheck size={56} />
        <h2>{t(lang, 'modeDaily')}</h2>
        <p className="big-score" data-testid="score">{score}</p>
        <p>{correctCount} / {queue.length} · {t(lang, 'dailyBest')}: {Math.max(dailyBest, score)}</p>
        <button className="btn-primary" onClick={replay}>{t(lang, 'playAgain')}</button>
        <button className="btn-ghost" onClick={() => go('home')}>{t(lang, 'home')}</button>
      </div>
    );
  }

  return (
    <div className="mode">
      <div className="hud" role="status">
        <span><CalendarCheck size={18} /> {idx + 1}/{queue.length}</span>
        <span><Flame size={18} /> {correctCount}</span>
        <span className="hud-score" data-testid="score">{score}</span>
      </div>
      <div className="time-bar">
        <div style={{ width: `${(idx / queue.length) * 100}%` }} />
      </div>
      {problem && phase === 'method' && (
        <MethodPhase key={`m-${run}-${problem.id}`} problem={problem}
          lang={lang} onDone={onMethod} />
      )}
      {problem && phase === 'solve' && (
        <ProblemView key={`${run}-${problem.id}`} problem={problem}
          lang={lang} onAnswer={onAnswer} methodCorrect={methodCorrect} />
      )}
    </div>
  );
}
