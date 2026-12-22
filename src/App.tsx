import { Suspense, lazy, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft, CalendarCheck, Crown, Flame, Gavel, Ghost, Globe2, Languages, Shield, Star, Wand2, Zap,
} from 'lucide-react';
import { App as CapacitorApp } from '@capacitor/app';
import { TOPICS } from './lib/types';
import { topMisconception, useGame, type Screen } from './lib/store';
import { heroXp } from './lib/power';
import { t, type StringKey } from './lib/i18n';
import { Storm } from './modes/Storm';
import { Boss } from './modes/Boss';
import { Grader } from './modes/Grader';
import { Nemesis } from './modes/Nemesis';
import { Ironman } from './modes/Ironman';
import { Daily } from './modes/Daily';
import { ChainReaction } from './modes/ChainReaction';

// Three.js world is code-split: it loads only when the mode opens.
const World3D = lazy(() =>
  import('./modes/World3D').then((m) => ({ default: m.World3D })));

const MODES: { screen: Screen; icon: typeof Zap; title: StringKey; desc: StringKey; cls: string }[] = [
  { screen: 'world', icon: Globe2, title: 'modeWorld', desc: 'modeWorldDesc', cls: 'mode-world' },
  { screen: 'chain', icon: Wand2, title: 'modeChain', desc: 'modeChainDesc', cls: 'mode-chain' },
];
const OTHER_MODES: { screen: Screen; icon: typeof Zap; title: StringKey; desc: StringKey; cls: string }[] = [
  { screen: 'storm', icon: Zap, title: 'modeStorm', desc: 'modeStormDesc', cls: 'mode-storm' },
  { screen: 'boss', icon: Crown, title: 'modeBoss', desc: 'modeBossDesc', cls: 'mode-boss' },
  { screen: 'grader', icon: Gavel, title: 'modeGrader', desc: 'modeGraderDesc', cls: 'mode-grader' },
  { screen: 'nemesis', icon: Ghost, title: 'modeNemesis', desc: 'modeNemesisDesc', cls: 'mode-nemesis' },
  { screen: 'ironman', icon: Shield, title: 'modeIronman', desc: 'modeIronmanDesc', cls: 'mode-ironman' },
  { screen: 'daily', icon: CalendarCheck, title: 'modeDaily', desc: 'modeDailyDesc', cls: 'mode-daily' },
];

function Home() {
  const { lang, go, elo, bestStreak, mastery, nemesis, bossesDefeated, misconceptions, dailyBest, chain, world } = useGame();
  // XP = POWER: derived from verified mastery, never spent.
  const power = heroXp(chain.rules, world);
  const topMis = topMisconception(misconceptions);
  const dueCount = Object.keys(nemesis).length;
  return (
    <div className="home">
      <header className="hero">
        <h1>{t(lang, 'appName')}</h1>
        <p>{t(lang, 'tagline')}</p>
        <div className="hero-stats">
          <span><Star size={16} /> {t(lang, 'powerXp')} {t(lang, 'level')} {power.level} · {power.xp}/{power.maxXp} XP</span>
          <span><Crown size={16} /> {t(lang, 'elo')} {elo}</span>
          <span><Flame size={16} /> {bestStreak}</span>
          {dueCount > 0 && <span className="nemesis-badge"><Ghost size={16} /> {dueCount}</span>}
          {dailyBest > 0 && <span><CalendarCheck size={16} /> {dailyBest}</span>}
          {topMis && topMis.count >= 3 && (
            <span className="misconception-badge" data-testid="top-misconception">
              {t(lang, 'topMisconception')}: {topMis.category} ×{topMis.count}
            </span>
          )}
        </div>
      </header>

      <div className="mode-list">
        {[...MODES, ...OTHER_MODES].map((m, i) => (
          <motion.button
            key={m.screen}
            type="button"
            className={`mode-card ${m.cls}`}
            onClick={() => go(m.screen)}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06 }}
            whileTap={{ scale: 0.98 }}
          >
            <m.icon size={30} />
            <span className="mode-card-text">
              <strong>{t(lang, m.title)}</strong>
              <small>{t(lang, m.desc)}</small>
            </span>
          </motion.button>
        ))}
      </div>

      <h2 className="section-title">{t(lang, 'universes')}</h2>
      {(['mat1', 'mat2'] as const).map((course) => (
        <section key={course}>
          <h3 className="course-title">{t(lang, course)}</h3>
          <div className="topic-grid">
            {TOPICS.filter((x) => x.course === course).map((topic) => {
              const m = mastery[topic.id];
              const pct = m && m.seen > 0 ? Math.round((m.correct / m.seen) * 100) : 0;
              return (
                <div key={topic.id} className="topic-chip">
                  <span>
                    {bossesDefeated.includes(topic.id) ? '👑 ' : ''}
                    {lang === 'tr' ? topic.tr : topic.ar}
                  </span>
                  <div className="mastery-bar"><div style={{ width: `${pct}%` }} /></div>
                  <small>{pct}%</small>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

export default function App() {
  const { lang, screen, go, setLang, saveFailed, clearSaveFailed } = useGame();

  // Hardware back button: return home instead of exiting mid-game.
  useEffect(() => {
    const sub = CapacitorApp.addListener('backButton', () => {
      if (useGame.getState().screen !== 'home') go('home');
      else void CapacitorApp.exitApp();
    });
    return () => { void sub.then((s) => s.remove()); };
  }, [go]);

  // World screen is a fullscreen game canvas: no app frame/topbar
  // (back + language live in the world HUD/menu instead).
  if (screen === 'world') {
    return (
      <div className="app app-world" dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>
        <main className="world-main">
          <Suspense fallback={<p className="world-loading">🌍 …</p>}>
            <World3D />
          </Suspense>
        </main>
        {saveFailed && (
          <button type="button" className="save-toast" role="alert"
            data-testid="save-failed" onClick={clearSaveFailed}>
            {t(lang, 'saveFailed')}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="app" dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>
      <nav className="topbar">
        {screen !== 'home' ? (
          <button type="button" className="icon-btn" onClick={() => go('home')} aria-label={t(lang, 'back')}>
            <ArrowLeft size={22} />
          </button>
        ) : (
          <span className="logo">∑</span>
        )}
        <strong>{t(lang, 'appName')}</strong>
        <button
          type="button"
          className="icon-btn lang-btn"
          onClick={() => setLang(lang === 'tr' ? 'ar' : 'tr')}
          aria-label="language"
          aria-pressed={lang === 'ar'}
          data-testid="lang-toggle"
        >
          <Languages size={20} /> {lang === 'tr' ? 'عربي' : 'TR'}
        </button>
      </nav>
      <main>
        {screen === 'home' && <Home />}
        {screen === 'storm' && <Storm />}
        {screen === 'boss' && <Boss />}
        {screen === 'grader' && <Grader />}
        {screen === 'nemesis' && <Nemesis />}
        {screen === 'ironman' && <Ironman />}
        {screen === 'daily' && <Daily />}
        {screen === 'chain' && <ChainReaction />}
      </main>
      {saveFailed && (
        <button type="button" className="save-toast" role="alert"
          data-testid="save-failed" onClick={clearSaveFailed}>
          {t(lang, 'saveFailed')}
        </button>
      )}
    </div>
  );
}
