import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Crown, Heart, Swords, Trophy } from 'lucide-react';
import confetti from 'canvas-confetti';
import { PROBLEMS, byTopic, shuffled } from '../lib/bank';
import { TOPICS } from '../lib/types';
import { useGame } from '../lib/store';
import { t } from '../lib/i18n';
import { ProblemView, type AnswerResult } from '../components/ProblemView';
import { MethodPhase } from '../components/MethodPhase';
import { sfx } from '../lib/sound';
import { bossPhaseFor, bossShielded } from '../lib/summonCombat';

/**
 * Mode 2 — Calc-Chess Elo & Boss Arena.
 * Chessboard of topic bosses; Elo moves per battle; the boss at low HP
 * demands a non-MCQ Finisher verified by the math verifier.
 */
export function Boss() {
  const { lang, go, elo, adjustElo, recordAnswer, bossesDefeated, defeatBoss } = useGame();
  const partner = useGame((s) => s.world.partner);
  const spendPartnerCharge = useGame((s) => s.spendPartnerCharge);
  const [shieldBroken, setShieldBroken] = useState(false);
  const [topicId, setTopicId] = useState<string | null>(null);
  const [bossHp, setBossHp] = useState(100);
  const [playerHp, setPlayerHp] = useState(100);
  const [idx, setIdx] = useState(0);
  const [finisher, setFinisher] = useState(false);
  const [result, setResult] = useState<'win' | 'lose' | null>(null);
  const [eloDelta, setEloDelta] = useState(0);
  const [warmup, setWarmup] = useState(true);
  const [methodCorrect, setMethodCorrect] = useState(false);
  const [finisherRetryUsed, setFinisherRetryUsed] = useState(false);

  const topicIndex = TOPICS.findIndex((x) => x.id === topicId);
  const bossRating = 800 + Math.max(0, topicIndex) * 40;

  const battleQueue = useMemo(() => {
    if (!topicId) return [];
    const inTopic = byTopic(topicId);
    // Item-Elo matchmaking: closest to player rating first, MCQ before typed.
    const byElo = (a: typeof inTopic[number], b: typeof inTopic[number]) =>
      Math.abs(a.elo - elo) - Math.abs(b.elo - elo);
    const mcqFirst = inTopic.filter((p) => p.type === 'mcq').sort(byElo);
    const rest = inTopic.filter((p) => p.type !== 'mcq').sort(byElo);
    return [...mcqFirst, ...rest];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topicId]);

  const finisherProblem = useMemo(() => {
    if (!topicId) return undefined;
    const typed = byTopic(topicId).filter((p) => p.type !== 'mcq');
    const pool = typed.length ? typed : PROBLEMS.filter((p) => p.type !== 'mcq');
    return shuffled(pool)[0];
  }, [topicId]);

  const start = (id: string) => {
    setTopicId(id); setBossHp(100); setPlayerHp(100); setIdx(0);
    setFinisher(false); setResult(null); setEloDelta(0);
    setWarmup(true); setMethodCorrect(false); setFinisherRetryUsed(false);
    setShieldBroken(false);
  };

  const endBattle = (win: boolean) => {
    const expected = 1 / (1 + Math.pow(10, (bossRating - elo) / 400));
    const delta = Math.round(32 * ((win ? 1 : 0) - expected));
    setEloDelta(delta);
    adjustElo(delta);
    setResult(win ? 'win' : 'lose');
    if (win && topicId) {
      defeatBoss(topicId);
      sfx.victory();
      confetti({ particleCount: 140, spread: 90, origin: { y: 0.6 } });
    } else sfx.defeat();
  };

  const problem = finisher ? finisherProblem : battleQueue[idx % Math.max(1, battleQueue.length)];

  const onAnswer = (r: AnswerResult) => {
    if (!problem) return;
    recordAnswer(problem.id, problem.topic, r.correct, 25);
    if (finisher) {
      // Rubric partial credit: right method + wrong final earns one retry.
      if (!r.correct && r.partialCredit > 0 && !finisherRetryUsed) {
        setFinisherRetryUsed(true);
        setIdx((i) => i + 1);
        return;
      }
      endBattle(r.correct);
      return;
    }
    if (r.correct) {
      const dmg = 18 + problem.difficulty * 8;
      const hp = bossHp - dmg;
      setBossHp(Math.max(0, hp));
      if (hp <= 30) setFinisher(true);
    } else {
      const hp = playerHp - 25;
      setPlayerHp(Math.max(0, hp));
      if (hp <= 0) { endBattle(false); return; }
    }
    setIdx((i) => i + 1);
  };

  if (!topicId) {
    return (
      <div className="mode">
        <div className="hud">
          <span><Swords size={18} /> {t(lang, 'modeBoss')}</span>
          <span className="hud-score">{t(lang, 'elo')}: {elo}</span>
        </div>
        <div className="boss-board">
          {TOPICS.map((topic, i) => {
            const defeated = bossesDefeated.includes(topic.id);
            return (
              <button
                key={topic.id}
                type="button"
                className={`boss-square ${(i + Math.floor(i / 4)) % 2 ? 'dark' : 'light'} ${defeated ? 'defeated' : ''}`}
                onClick={() => start(topic.id)}
              >
                {defeated ? <Trophy size={20} /> : <Crown size={20} />}
                <span>{lang === 'tr' ? topic.tr : topic.ar}</span>
                <small>{800 + i * 40}</small>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (result) {
    return (
      <div className="end-screen">
        {result === 'win' ? <Trophy size={56} /> : <Swords size={56} />}
        <h2>{result === 'win' ? t(lang, 'victory') : t(lang, 'gameOver')}</h2>
        <p className="big-score">{eloDelta >= 0 ? '+' : ''}{eloDelta} {t(lang, 'elo')}</p>
        <button className="btn-primary" onClick={() => setTopicId(null)}>{t(lang, 'playAgain')}</button>
        <button className="btn-ghost" onClick={() => go('home')}>{t(lang, 'home')}</button>
      </div>
    );
  }

  return (
    <div className="mode">
      <div className="battle-hud">
        <div className="hp-block">
          <span><Crown size={16} /> {t(lang, 'bossHp')}</span>
          <div className="hp-bar boss"><motion.div animate={{ width: `${bossHp}%` }} /></div>
        </div>
        <div className="hp-block">
          <span><Heart size={16} /> {t(lang, 'yourHp')}</span>
          <div className="hp-bar player"><motion.div animate={{ width: `${playerHp}%` }} /></div>
        </div>
      </div>
      {finisher && <div className="finisher-banner">{t(lang, 'finisher')}</div>}
      {bossShielded(bossHp, 100) && !shieldBroken && (
        <div className="boss-shield" data-testid="boss-shield" role="status">
          <p>{lang === 'tr'
            ? `🛡️ Boss kalkanı: ${bossPhaseFor(bossHp / 100).shield} ailesi. Kılıcın bitiremez; yoldaş becerisi (3⚡) kalkanı kırar, sonra yazılı üretim bitirir.`
            : `🛡️ درع الزعيم: عائلة ${bossPhaseFor(bossHp / 100).shield}. سيفك لا ينهيه، مهارة الرفيق (3⚡) تكسر الدرع ثم الإنتاج المكتوب ينهي.`}</p>
          <button type="button" className="btn-primary"
            data-testid="boss-partner-finisher"
            disabled={!partner.summonedId || partner.charge < 3}
            onClick={() => {
              if (spendPartnerCharge()) {
                setShieldBroken(true);
                setBossHp((hp) => Math.max(1, hp - 20));
                sfx.victory();
              }
            }}>
            {partner.summonedId
              ? (lang === 'tr' ? '🐾 Yoldaş becerisi: kalkanı kır (3⚡)'
                : '🐾 مهارة الرفيق: اكسر الدرع (3⚡)')
              : (lang === 'tr' ? 'Önce dünyada yoldaş çağır'
                : 'استدع رفيقا في العالم أولا')}
          </button>
        </div>
      )}
      {problem && warmup && (
        <MethodPhase
          key={`warm-${problem.id}`} problem={problem} lang={lang}
          onDone={(correct) => { setMethodCorrect(correct); setWarmup(false); }}
        />
      )}
      {problem && !warmup && (
        <ProblemView
          key={`${finisher ? 'fin' : 'bat'}-${problem.id}-${idx}`}
          problem={problem}
          lang={lang}
          onAnswer={onAnswer}
          methodCorrect={methodCorrect}
        />
      )}
    </div>
  );
}
