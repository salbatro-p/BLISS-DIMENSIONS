import { useMemo, useState } from 'react';
import { Ghost, Repeat2 } from 'lucide-react';
import { PROBLEMS, byId, shuffled } from '../lib/bank';
import type { Problem } from '../lib/types';
import { useGame } from '../lib/store';
import { t } from '../lib/i18n';
import { ProblemView, type AnswerResult } from '../components/ProblemView';
import { Tex } from '../components/Tex';
import { sfx } from '../lib/sound';

/**
 * Mode 4 — Nemesis Engine + Reverse-Check.
 * Missed problems return via SM-2 until graduated (3 good repetitions).
 * Every third round is a Reverse-Check: given the answer, find its problem.
 */
export function Nemesis() {
  const { lang, go, nemesis, reviewNemesis, recordAnswer, misconceptions } = useGame();
  const [round, setRound] = useState(0);
  const [lastCorrect, setLastCorrect] = useState<boolean | null>(null);
  const [reversePicked, setReversePicked] = useState<string | null>(null);

  const dueIds = useMemo(() => {
    const now = Date.now();
    // Prioritize problems whose trap category the player falls for most.
    const categoryWeight = (id: string) => {
      const prob = byId(id);
      return prob?.trap ? (misconceptions[prob.trap.category] ?? 0) : 0;
    };
    return Object.entries(nemesis)
      .sort((a, b) => categoryWeight(b[0]) - categoryWeight(a[0])
        || a[1].dueAt - b[1].dueAt)
      .filter(([, s]) => s.dueAt <= now + 60_000)
      .map(([id]) => id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const current: Problem | undefined = dueIds.length ? byId(dueIds[0] ?? '') : undefined;
  const isReverse = round % 3 === 2 && current?.type === 'mcq';

  const reverseOptions = useMemo(() => {
    if (!current) return [];
    const others = shuffled(PROBLEMS.filter((p) => p.id !== current.id && p.type === 'mcq')).slice(0, 3);
    return shuffled([current, ...others]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, round]);

  if (!current) {
    return (
      <div className="end-screen">
        <Ghost size={56} />
        <p>{t(lang, 'noNemesis')}</p>
        <button className="btn-primary" onClick={() => go('home')}>{t(lang, 'home')}</button>
      </div>
    );
  }

  const grade = (quality: number) => {
    reviewNemesis(current.id, quality);
    setLastCorrect(null);
    setReversePicked(null);
    setRound((r) => r + 1);
  };

  const onAnswer = (r: AnswerResult) => {
    recordAnswer(current.id, current.topic, r.correct, 0);
    setLastCorrect(r.correct);
  };

  const pickReverse = (p: Problem) => {
    if (reversePicked) return;
    setReversePicked(p.id);
    const correct = p.id === current.id;
    if (correct) sfx.correct(); else sfx.wrong();
    recordAnswer(current.id, current.topic, correct, 0);
    setLastCorrect(correct);
  };

  const correctChoice = current.choices?.find((c) => c.correct);

  return (
    <div className="mode">
      <div className="hud">
        <span><Ghost size={18} /> {dueIds.length} {t(lang, 'nemesisDue')}</span>
        {isReverse && <span><Repeat2 size={18} /></span>}
      </div>

      {isReverse && correctChoice ? (
        <div className="problem-card">
          <p className="prompt-text">{t(lang, 'reverseCheck')}</p>
          <div className="prompt-tex" dir="ltr"><Tex tex={correctChoice.tex} block /></div>
          <div className="choices">
            {reverseOptions.map((p) => {
              const state =
                reversePicked === null ? '' :
                p.id === current.id ? 'choice-correct' :
                p.id === reversePicked ? 'choice-wrong' : '';
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`choice ${state}`}
                  onClick={() => pickReverse(p)}
                  disabled={!!reversePicked}
                >
                  <Tex tex={p.promptTex} />
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <ProblemView
          key={`${current.id}-${round}`}
          problem={current}
          lang={lang}
          onAnswer={onAnswer}
        />
      )}

      {lastCorrect !== null && (
        <div className="grade-row">
          {lastCorrect ? (
            <>
              <button className="btn-grade" onClick={() => grade(3)}>😓 {lang === 'tr' ? 'Zor' : 'صعب'}</button>
              <button className="btn-grade" onClick={() => grade(4)}>🙂 {lang === 'tr' ? 'İyi' : 'جيد'}</button>
              <button className="btn-grade" onClick={() => grade(5)}>😎 {lang === 'tr' ? 'Kolay' : 'سهل'}</button>
            </>
          ) : (
            <button className="btn-primary" onClick={() => grade(1)}>
              {lang === 'tr' ? 'Tekrar gelecek — devam' : 'سيعود مجددا — تابع'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
