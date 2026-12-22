import { useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardList, Timer } from 'lucide-react';
import { PROBLEMS, shuffled } from '../lib/bank';
import { TOPICS } from '../lib/types';
import { useGame } from '../lib/store';
import { t } from '../lib/i18n';
import { ProblemView, type AnswerResult } from '../components/ProblemView';
import { sfx } from '../lib/sound';
import { startTimer, remainingSeconds, isExpired } from '../lib/timer';

const QUESTIONS = 20;
const EXAM_SECONDS = 25 * 60;

/** Mode 5 — Ironman Final: mixed exam simulation, no hints, no going back. */
export function Ironman() {
  const { lang, go, recordAnswer } = useGame();
  const queue = useMemo(() => {
    const mat1 = shuffled(PROBLEMS.filter((p) => p.course === 'mat1')).slice(0, QUESTIONS / 2);
    const mat2 = shuffled(PROBLEMS.filter((p) => p.course === 'mat2')).slice(0, QUESTIONS / 2);
    return shuffled([...mat1, ...mat2]);
  }, []);
  const [idx, setIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(EXAM_SECONDS);
  const [results, setResults] = useState<{ topic: string; correct: boolean }[]>([]);
  const finished = useRef(false);
  const done = idx >= queue.length || timeLeft === 0;

  const timer = useRef(startTimer(EXAM_SECONDS * 1000));
  useEffect(() => {
    if (done) return;
    const iv = setInterval(() => {
      setTimeLeft(remainingSeconds(timer.current));
      if (isExpired(timer.current)) setTimeLeft(0);
    }, 500);
    return () => clearInterval(iv);
  }, [done]);

  useEffect(() => {
    if (done && !finished.current) {
      finished.current = true;
      const pct = results.length ? results.filter((r) => r.correct).length / queue.length : 0;
      if (pct >= 0.5) sfx.victory(); else sfx.defeat();
    }
  }, [done, results, queue.length]);

  const problem = queue[idx];

  const onAnswer = (r: AnswerResult) => {
    if (!problem) return;
    recordAnswer(problem.id, problem.topic, r.correct, 30);
    setResults((prev) => [...prev, { topic: problem.topic, correct: r.correct }]);
    setIdx((i) => i + 1);
  };

  if (done) {
    const correct = results.filter((r) => r.correct).length;
    const pct = Math.round((correct / queue.length) * 100);
    const grade =
      pct >= 90 ? 'AA' : pct >= 85 ? 'BA' : pct >= 80 ? 'BB' : pct >= 75 ? 'CB' :
      pct >= 70 ? 'CC' : pct >= 65 ? 'DC' : pct >= 60 ? 'DD' : pct >= 50 ? 'FD' : 'FF';
    const perTopic = new Map<string, { seen: number; correct: number }>();
    for (const r of results) {
      const e = perTopic.get(r.topic) ?? { seen: 0, correct: 0 };
      e.seen++; if (r.correct) e.correct++;
      perTopic.set(r.topic, e);
    }
    return (
      <div className="mode">
        <div className="end-screen">
          <ClipboardList size={56} />
          <h2>{t(lang, 'examReport')}</h2>
          <p className="big-score">{grade}</p>
          <p>{correct} / {queue.length} · %{pct}</p>
        </div>
        <div className="report-list">
          {[...perTopic.entries()].map(([topicId, e]) => {
            const topic = TOPICS.find((x) => x.id === topicId);
            return (
              <div key={topicId} className="report-row">
                <span>{topic ? (lang === 'tr' ? topic.tr : topic.ar) : topicId}</span>
                <span className={e.correct === e.seen ? 'report-ok' : 'report-bad'}>
                  {e.correct}/{e.seen}
                </span>
              </div>
            );
          })}
        </div>
        <button className="btn-primary" onClick={() => go('home')}>{t(lang, 'home')}</button>
      </div>
    );
  }

  const mm = Math.floor(timeLeft / 60);
  const ss = String(timeLeft % 60).padStart(2, '0');
  return (
    <div className="mode">
      <div className="hud">
        <span>{t(lang, 'question')} {idx + 1}/{queue.length}</span>
        <span className={timeLeft <= 120 ? 'hud-danger' : ''}><Timer size={18} /> {mm}:{ss}</span>
      </div>
      <div className="time-bar">
        <div style={{ width: `${(idx / queue.length) * 100}%` }} />
      </div>
      {problem && (
        <ProblemView
          key={problem.id}
          problem={problem}
          lang={lang}
          onAnswer={onAnswer}
          hideFeedback
        />
      )}
    </div>
  );
}
