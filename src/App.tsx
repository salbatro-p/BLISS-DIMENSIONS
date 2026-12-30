import { Suspense, lazy, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft, BookOpen, CalendarCheck, Crown, Flame, Gavel, Ghost, Languages, Shield, Star, Wand2, Zap,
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
import { Lessons } from './modes/Lessons';
import { Title } from './modes/Title';
import { setSoundSettings } from './lib/sound';
import {
  hideTransitionCover, lockGameplayLandscape, lockMenuPortrait,
} from './lib/orientation';
import { consumeBack } from './lib/backStack';

// Three.js world is code-split: it loads only when the mode opens.
const World3D = lazy(() =>
  import('./modes/World3D').then((m) => ({ default: m.World3D })));

/**
 * v3.6 owner report: pressing Play flashed half blue / half white
 * while the phone rotated and the 3D chunk loaded. This navy cover
 * is painted BEFORE rotation, stays until the landscape viewport is
 * stable for two frames, then fades — the white WebView background
 * and the half-width portrait canvas are never seen. A short
 * fallback keeps portrait/web entry unblocked.
 */
function WorldEntryCover() {
  const [gone, setGone] = useState(false);
  const [fading, setFading] = useState(false);
  useEffect(() => {
    let raf1 = 0; let raf2 = 0; let done = false;
    const finish = () => {
      if (done) return; done = true;
      void hideTransitionCover();
      setFading(true);
      window.setTimeout(() => setGone(true), 380);
    };
    // Landscape must hold the SAME width across several frames:
    // a single wide frame mid-rotation is exactly the split-screen
    // flash the owner photographed.
    let stableWidth = 0; let stableFrames = 0;
    const check = () => {
      if (window.innerWidth <= window.innerHeight) {
        stableWidth = 0; stableFrames = 0; return;
      }
      if (window.innerWidth === stableWidth) stableFrames += 1;
      else { stableWidth = window.innerWidth; stableFrames = 1; }
      if (stableFrames >= 4) {
        raf1 = requestAnimationFrame(() => {
          raf2 = requestAnimationFrame(finish);
        });
      }
    };
    check();
    const poll = window.setInterval(check, 90);
    window.addEventListener('resize', check);
    const fallback = window.setTimeout(finish, 2600);
    return () => {
      window.removeEventListener('resize', check);
      window.clearInterval(poll);
      window.clearTimeout(fallback);
      cancelAnimationFrame(raf1); cancelAnimationFrame(raf2);
    };
  }, []);
  if (gone) return null;
  return (
    <div className={`world-entry-cover${fading ? ' fading' : ''}`}
      data-testid="world-entry-cover" aria-hidden="true">
      <img src={`${import.meta.env.BASE_URL}brand/icon.jpg`} alt=""
        className="brand-emblem loading-emblem" />
      <strong dir="ltr">BLISS DIMENSIONS</strong>
    </div>
  );
}

// Training modes (v2.4): the 3D World is NOT a training mode — it is
// entered only from the Title screen (Continue / New Game). The first
// card is ALL 77 lessons in memorization order, basic -> last.
const MODES: { screen: Screen; icon: typeof Zap; title: StringKey; desc: StringKey; cls: string }[] = [
  { screen: 'lessons', icon: BookOpen, title: 'modeLessons', desc: 'modeLessonsDesc', cls: 'mode-lessons' },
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
        <div className="hero-banner">
          <img
            src={`${import.meta.env.BASE_URL}brand/gameplay.jpg`}
            alt=""
            className="hero-banner-img"
            data-testid="home-banner"
          />
          <img
            src={`${import.meta.env.BASE_URL}brand/icon.jpg`}
            alt=""
            className="brand-emblem hero-emblem"
            data-testid="home-emblem"
          />
        </div>
        <h1 dir="ltr">{t(lang, 'appName')}</h1>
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
                    {bossesDefeated.includes(topic.id) && <Crown size={14} aria-hidden="true" />}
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
  const settings = useGame((s) => s.settings);

  // v3.6: preload the 3D world chunk during idle time on the title
  // screen, so pressing Play does not stall on download/compile.
  useEffect(() => {
    const idle = (window as unknown as {
      requestIdleCallback?: (cb: () => void) => number;
    }).requestIdleCallback;
    const load = () => { void import('./modes/World3D'); };
    if (idle) { const id = idle(load); return () => {
      (window as unknown as {
        cancelIdleCallback?: (id: number) => void;
      }).cancelIdleCallback?.(id);
    }; }
    const t = window.setTimeout(load, 1200);
    return () => window.clearTimeout(t);
  }, []);

  // v3.5 owner correction: Play -> locked landscape gameplay like
  // the reference; title/menus stay portrait.
  useEffect(() => {
    if (screen === 'world') void lockGameplayLandscape();
    else void lockMenuPortrait();
  }, [screen]);

  // Persisted sound settings drive the procedural SFX module.
  useEffect(() => {
    setSoundSettings(settings.soundOn, settings.volume);
  }, [settings.soundOn, settings.volume]);

  // Hardware back (v3.8): an open world layer (map, panel, menu,
  // quest drawer, summon tray...) closes FIRST, one per press.
  // Only with nothing open does back navigate; title is the root.
  useEffect(() => {
    const sub = CapacitorApp.addListener('backButton', () => {
      if (consumeBack()) return;
      const current = useGame.getState().screen;
      if (current === 'title') void CapacitorApp.exitApp();
      else if (current === 'world' || current === 'home') go('title');
      else go('home');
    });
    return () => { void sub.then((s) => s.remove()); };
  }, [go]);

  // App lands on the title/main menu (v2.3).
  if (screen === 'title') {
    return (
      <div className="app app-title" dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>
        <Title />
        {saveFailed && (
          <button type="button" className="save-toast" role="alert"
            data-testid="save-failed" onClick={clearSaveFailed}>
            {t(lang, 'saveFailed')}
          </button>
        )}
      </div>
    );
  }

  // World screen is a fullscreen game canvas: no app frame/topbar
  // (back + language live in the world HUD/menu instead).
  if (screen === 'world') {
    return (
      <div className="app app-world" dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>
        <main className="world-main">
          <Suspense fallback={(
            <div className="world-loading-screen" data-testid="world-loading">
              <img
                src={`${import.meta.env.BASE_URL}brand/icon.jpg`}
                alt=""
                className="brand-emblem loading-emblem"
                data-testid="loading-emblem"
              />
              <h2 dir="ltr">{t(lang, 'appName')}</h2>
              <p>{t(lang, 'loadingWorld')}</p>
            </div>
          )}>
            <World3D />
          </Suspense>
          <WorldEntryCover />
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
        <button
          type="button"
          className="icon-btn"
          onClick={() => go(screen === 'home' ? 'title' : 'home')}
          aria-label={t(lang, 'back')}
        >
          <ArrowLeft size={22} />
        </button>
        <span className="topbar-brand">
          <img
            src={`${import.meta.env.BASE_URL}brand/icon.jpg`}
            alt=""
            className="brand-emblem topbar-emblem"
            aria-hidden="true"
          />
          <strong dir="ltr">{t(lang, 'appName')}</strong>
        </span>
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
        {screen === 'lessons' && <Lessons />}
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
