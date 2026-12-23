import { useEffect, useMemo, useRef, useState } from 'react';
import { ProblemView, type AnswerResult } from '../components/ProblemView';
import { byId } from '../lib/bank';
import {
  ENEMY_KINDS, gradeExamWave, type ExamWave,
} from '../lib/continent';
import { t } from '../lib/i18n';
import { sfx } from '../lib/sound';
import type { Lang } from '../lib/types';

/**
 * Far-continent exam wave overlay (v2.1). Every enemy IS one bank
 * production problem answered by typing (ProblemView hideFeedback:
 * no hint, no retry, no MCQ — exam conditions). Per-enemy timer;
 * timeout counts as a wrong answer and the horde moves on. Grading
 * is gradeExamWave (AA-FF); tokens are claimed once per wave id by
 * the caller (store.claimExamWave), replays are practice.
 */

/** GLB asset id per enemy kind (shown in-world via showFigures). */
export const ENEMY_ASSET: Record<string, string> = {
  zombie: 'enemy-zombie',
  predator: 'enemy-predator',
  monster: 'enemy-monster',
  giant: 'enemy-giant',
  elf: 'enemy-elf',
};

export interface ExamWaveResult {
  waveId: string;
  grade: string;
  passed: boolean;
  fraction: number;
  tokensEarned: number;
  correctIds: string[];
  wrongTopics: string[];
  elapsedSec: number;
}

type Phase = 'intro' | 'fight' | 'done';

export function ExamWaveOverlay({ wave, lang, alreadyClaimed, onFinish }: {
  wave: ExamWave;
  lang: Lang;
  alreadyClaimed: boolean;
  onFinish: (result: ExamWaveResult) => void;
}) {
  const tr = lang === 'tr';
  const [phase, setPhase] = useState<Phase>('intro');
  const [index, setIndex] = useState(0);
  const [timeLeft, setTimeLeft] = useState(wave.enemies[0]?.timeSec ?? 60);
  const [correctIds, setCorrectIds] = useState<string[]>([]);
  const [wrongTopics, setWrongTopics] = useState<string[]>([]);
  const startedAt = useRef(0);
  const finished = useRef(false);
  const enemy = wave.enemies[index];
  const problem = useMemo(
    () => (enemy ? byId(enemy.problemId) : undefined), [enemy]);
  const result = useMemo(
    () => (phase === 'done'
      ? gradeExamWave(wave, correctIds,
        Math.max(1, Math.round((Date.now() - startedAt.current) / 1000)))
      : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [phase]);

  const advance = (correct: boolean) => {
    if (!enemy) return;
    if (correct) {
      setCorrectIds((ids) => [...ids, enemy.id]);
      sfx.receipt();
    } else {
      setWrongTopics((topics) => [...topics, enemy.topic]);
      sfx.denied();
    }
    if (index + 1 >= wave.enemies.length) {
      setPhase('done');
    } else {
      setIndex(index + 1);
      setTimeLeft(wave.enemies[index + 1]?.timeSec ?? 60);
    }
  };
  const advanceRef = useRef(advance);
  useEffect(() => { advanceRef.current = advance; });

  // Per-enemy exam timer: timeout = wrong, next enemy.
  useEffect(() => {
    if (phase !== 'fight') return;
    if (timeLeft <= 0) {
      advanceRef.current(false);
      return;
    }
    const timer = window.setTimeout(() => setTimeLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [phase, timeLeft, index]);

  const close = () => {
    if (finished.current || !result) return;
    finished.current = true;
    onFinish({
      waveId: wave.id,
      grade: result.grade,
      passed: result.passed,
      fraction: result.fraction,
      tokensEarned: result.tokensEarned,
      correctIds,
      wrongTopics,
      elapsedSec: Math.max(
        1, Math.round((Date.now() - startedAt.current) / 1000)),
    });
  };

  return (
    <section className="encounter exam-wave" data-testid="exam-wave"
      data-wave-id={wave.id} data-phase={phase}>
      <header className="encounter-head">
        <span className="encounter-icon">⚔️</span>
        <div>
          <strong>{tr ? wave.titleTr : wave.titleAr}</strong>
          <p className="encounter-bubble">{t(lang, 'examIntro')}</p>
        </div>
        <span className="world-pill">
          {wave.enemies.length} 👾 · ⏱️ {wave.totalTimeSec}s
        </span>
      </header>

      {phase === 'intro' && (
        <div data-testid="exam-intro">
          <div className="exam-enemy-row">
            {wave.enemies.map((e) => (
              <span key={e.id} className="exam-enemy-chip"
                data-testid="exam-enemy-chip" data-kind={e.kind}
                data-asset={ENEMY_ASSET[e.kind]}
                title={tr ? ENEMY_KINDS[e.kind].nameTr
                  : ENEMY_KINDS[e.kind].nameAr}>
                {e.icon}
              </span>
            ))}
          </div>
          <p className="world-note">
            {Object.values(ENEMY_KINDS)
              .map((k) => `${k.icon} ${tr ? k.nameTr : k.nameAr}`)
              .join(' · ')}
          </p>
          {alreadyClaimed && (
            <p className="world-note">{t(lang, 'examPractice')}</p>
          )}
          <button type="button" className="world-action world-action-big"
            data-testid="exam-start"
            onClick={() => {
              startedAt.current = Date.now();
              setPhase('fight');
            }}>
            ⚔️ {t(lang, 'examStart')}
          </button>
        </div>
      )}

      {phase === 'fight' && enemy && problem && (
        <div data-testid="exam-fight" data-enemy-kind={enemy.kind}
          data-enemy-asset={ENEMY_ASSET[enemy.kind]}>
          <p className="encounter-rule">
            {enemy.icon} {tr ? ENEMY_KINDS[enemy.kind].nameTr
              : ENEMY_KINDS[enemy.kind].nameAr}
            {' · '}{t(lang, 'examEnemy')}{' '}
            <bdi dir="ltr">{index + 1}/{wave.enemies.length}</bdi>
            {' · '}<bdi dir="ltr">⭐×{enemy.difficulty}</bdi>
            {' · '}⏱️ {t(lang, 'examTimeLeft')}{' '}
            <bdi dir="ltr">{timeLeft}s</bdi>
          </p>
          <div className="world-progress">
            <div style={{
              width: `${Math.max(0, (timeLeft / enemy.timeSec) * 100)}%`,
            }} />
          </div>
          <ProblemView
            key={enemy.id}
            problem={problem}
            lang={lang}
            hideFeedback
            onAnswer={(r: AnswerResult) => advance(r.correct)}
          />
        </div>
      )}

      {phase === 'done' && result && (
        <div className="encounter-done" data-testid="exam-done">
          <span className="encounter-icon">{result.passed ? '🏆' : '💨'}</span>
          <strong>
            {t(lang, 'examGrade')}: {result.grade} · %
            {Math.round(result.fraction * 100)}
          </strong>
          <p>{result.passed ? t(lang, 'examPassed') : t(lang, 'examFailed')}</p>
          <p data-testid="exam-tokens">
            🪙 +{alreadyClaimed ? 0 : result.tokensEarned}
            {' '}{alreadyClaimed
              ? t(lang, 'examPractice') : t(lang, 'examTokensOnce')}
          </p>
          <button type="button" className="world-action world-action-big"
            data-testid="exam-close" onClick={close}>
            {t(lang, 'examClose')}
          </button>
        </div>
      )}
    </section>
  );
}
