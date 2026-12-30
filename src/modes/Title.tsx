import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BookOpen, Dumbbell, Info, Languages, Play, Settings as SettingsIcon,
  Sparkles, X,
} from 'lucide-react';
import { hasProgress, useGame, type Settings } from '../lib/store';
import { heroXp } from '../lib/power';
import { t } from '../lib/i18n';
import { setMusicMode, sfx } from '../lib/sound';

type Panel = 'settings' | 'howto' | 'credits' | 'newgame' | null;

/**
 * Title / main menu — BLISS DIMENSIONS (v3.3.0): poster backdrop of
 * the hooded masked graduate at the campus portal, icon emblem, clean
 * navy/gold menu panel, Continue (only with a save, with progress
 * summary), New Game (confirms over an existing save), Settings, How
 * to Play, Credits. Hero assets preload in the background so entering
 * the world never flashes the primitive fallback (AUDIT Bug 1).
 */
export function Title() {
  const lang = useGame((s) => s.lang);
  const chain = useGame((s) => s.chain);
  const world = useGame((s) => s.world);
  const go = useGame((s) => s.go);
  const newGame = useGame((s) => s.newGame);
  const continueGame = useGame((s) => s.continueGame);
  const saveNotice = useGame((s) => s.saveNotice);
  const clearSaveNotice = useGame((s) => s.clearSaveNotice);
  const [panel, setPanel] = useState<Panel>(null);

  const saveExists = hasProgress(useGame.getState());
  const power = heroXp(chain.rules, world);
  const regions = world.continent?.visitedRegions.length ?? 0;
  const stones = world.continent?.blackStones ?? 0;

  // Preload manifest + hero GLB behind the title (code-split chunk).
  useEffect(() => {
    let alive = true;
    void import('../world/assets')
      .then((m) => (alive ? m.preloadHeroAssets() : false))
      .catch(() => false);
    return () => { alive = false; };
  }, []);

  const tap = () => { sfx.tap(); setMusicMode('title'); };
  const openPanel = (p: Panel) => { tap(); setPanel(p); };

  return (
    <div className="title-screen" data-testid="title-screen">
      <div className="title-vista" aria-hidden="true">
        <img
          src={`${import.meta.env.BASE_URL}brand/poster.jpg`}
          alt=""
          className="title-vista-img"
          data-testid="title-poster"
        />
        <div className="title-vista-shade" />
      </div>

      <div className="title-content">
        <motion.header
          className="title-logo"
          initial={{ opacity: 0, y: -18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <img
            src={`${import.meta.env.BASE_URL}brand/icon.jpg`}
            alt=""
            className="brand-emblem title-emblem"
            data-testid="title-emblem"
          />
          <h1 dir="ltr">{t(lang, 'appName')}</h1>
          <p>{t(lang, 'tagline')}</p>
        </motion.header>

        {saveNotice && (
          <button
            type="button"
            className="title-save-notice"
            role="alert"
            data-testid="save-notice"
            onClick={clearSaveNotice}
          >
            {t(lang, saveNotice === 'recovered-backup'
              ? 'saveRecovered' : 'saveQuarantined')}
          </button>
        )}

        <motion.nav
          className="title-menu"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.15 }}
          aria-label={t(lang, 'appName')}
        >
          {saveExists && (
            <button
              type="button"
              className="title-btn title-btn-primary"
              data-testid="title-continue"
              onClick={() => { tap(); continueGame(); }}
            >
              <Play size={24} />
              <span className="title-btn-text">
                <strong>{t(lang, 'titleContinue')}</strong>
                <small data-testid="title-continue-summary">
                  <bdi dir="ltr">
                    ⚡ {power.xp}/{power.maxXp} XP · 🎯 {power.masteredCount}/31
                    {' '}{t(lang, 'titleMastered')}
                  </bdi>
                  <bdi dir="ltr">
                    🗺️ {regions}/15 {t(lang, 'titleRegions')}
                    {' · '}⚫ {stones}/8 {t(lang, 'titleStones')}
                  </bdi>
                </small>
              </span>
            </button>
          )}
          <button
            type="button"
            className={`title-btn ${saveExists ? '' : 'title-btn-primary'}`}
            data-testid="title-new-game"
            onClick={() => {
              tap();
              if (saveExists) setPanel('newgame');
              else newGame();
            }}
          >
            <Sparkles size={24} />
            <span className="title-btn-text">
              <strong>{t(lang, 'titleNewGame')}</strong>
            </span>
          </button>
          <button
            type="button"
            className="title-btn"
            data-testid="title-settings"
            onClick={() => openPanel('settings')}
          >
            <SettingsIcon size={22} />
            <span className="title-btn-text">
              <strong>{t(lang, 'titleSettings')}</strong>
            </span>
          </button>
          <button
            type="button"
            className="title-btn"
            data-testid="title-howto"
            onClick={() => openPanel('howto')}
          >
            <BookOpen size={22} />
            <span className="title-btn-text">
              <strong>{t(lang, 'titleHowTo')}</strong>
            </span>
          </button>
          <button
            type="button"
            className="title-btn"
            data-testid="title-modes"
            onClick={() => { tap(); go('home'); }}
          >
            <Dumbbell size={22} />
            <span className="title-btn-text">
              <strong>{t(lang, 'titleModes')}</strong>
            </span>
          </button>
          <button
            type="button"
            className="title-btn"
            data-testid="title-credits"
            onClick={() => openPanel('credits')}
          >
            <Info size={22} />
            <span className="title-btn-text">
              <strong>{t(lang, 'titleCredits')}</strong>
            </span>
          </button>
        </motion.nav>

        <footer className="title-version" dir="ltr">v3.3.0</footer>
      </div>

      {panel && (
        <div
          className="title-panel-backdrop"
          role="presentation"
          onClick={() => setPanel(null)}
        >
          <motion.section
            className="title-panel"
            data-testid={`title-panel-${panel}`}
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            onClick={(e) => e.stopPropagation()}
          >
            <header className="title-panel-head">
              <strong>
                {panel === 'settings' && t(lang, 'titleSettings')}
                {panel === 'howto' && t(lang, 'titleHowTo')}
                {panel === 'credits' && t(lang, 'titleCredits')}
                {panel === 'newgame' && t(lang, 'titleNewGameConfirm')}
              </strong>
              <button
                type="button"
                className="icon-btn"
                aria-label={t(lang, 'worldClose')}
                data-testid="title-panel-close"
                onClick={() => setPanel(null)}
              >
                <X size={20} />
              </button>
            </header>
            {panel === 'settings' && <SettingsPanel />}
            {panel === 'howto' && <HowToPanel />}
            {panel === 'credits' && (
              <div className="title-panel-body">
                <img
                  src={`${import.meta.env.BASE_URL}brand/turnaround.jpg`}
                  alt=""
                  className="brand-panel-art"
                  data-testid="credits-turnaround"
                />
                <p>{t(lang, 'worldCreditsNote')}</p>
                <p dir="ltr">BLISS DIMENSIONS v3.3.0</p>
              </div>
            )}
            {panel === 'newgame' && (
              <div className="title-panel-body">
                <p>{t(lang, 'titleNewGameBody')}</p>
                <div className="title-confirm-row">
                  <button
                    type="button"
                    className="btn-ghost"
                    data-testid="title-new-game-cancel"
                    onClick={() => setPanel(null)}
                  >
                    {t(lang, 'titleCancel')}
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    data-testid="title-new-game-confirm"
                    onClick={() => { setPanel(null); newGame(); }}
                  >
                    {t(lang, 'titleConfirm')}
                  </button>
                </div>
              </div>
            )}
          </motion.section>
        </div>
      )}
    </div>
  );
}

function SettingsPanel() {
  const lang = useGame((s) => s.lang);
  const setLang = useGame((s) => s.setLang);
  const settings = useGame((s) => s.settings);
  const setSettings = useGame((s) => s.setSettings);
  const resetSave = useGame((s) => s.resetSave);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  const qualityOptions: { id: Settings['quality']; label: string }[] = [
    { id: 'auto', label: t(lang, 'qualityAuto') },
    { id: 'performance', label: t(lang, 'qualityPerformance') },
    { id: 'quality', label: t(lang, 'qualityQuality') },
  ];

  return (
    <div className="title-panel-body" data-testid="settings-panel">
      <div className="setting-row">
        <span><Languages size={18} /> {t(lang, 'settingsLanguage')}</span>
        <div className="segmented" role="group" aria-label={t(lang, 'settingsLanguage')}>
          <button
            type="button"
            className={lang === 'tr' ? 'seg-active' : ''}
            data-testid="settings-lang-tr"
            aria-pressed={lang === 'tr'}
            onClick={() => setLang('tr')}
          >
            Türkçe
          </button>
          <button
            type="button"
            className={lang === 'ar' ? 'seg-active' : ''}
            data-testid="settings-lang-ar"
            aria-pressed={lang === 'ar'}
            onClick={() => setLang('ar')}
          >
            العربية
          </button>
        </div>
      </div>

      <div className="setting-row">
        <span>{t(lang, 'settingsQuality')}</span>
        <div className="segmented" role="group" aria-label={t(lang, 'settingsQuality')}>
          {qualityOptions.map((q) => (
            <button
              key={q.id}
              type="button"
              className={settings.quality === q.id ? 'seg-active' : ''}
              data-testid={`settings-quality-${q.id}`}
              aria-pressed={settings.quality === q.id}
              onClick={() => setSettings({ quality: q.id })}
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>

      <div className="setting-row">
        <span>{t(lang, 'settingsSound')}</span>
        <button
          type="button"
          className={`toggle ${settings.soundOn ? 'toggle-on' : ''}`}
          data-testid="settings-sound"
          aria-pressed={settings.soundOn}
          aria-label={t(lang, 'settingsSound')}
          onClick={() => setSettings({ soundOn: !settings.soundOn })}
        >
          <span className="toggle-knob" />
        </button>
      </div>

      <label className="setting-row setting-slider">
        <span>
          {t(lang, 'settingsVolume')}
          {' '}<bdi dir="ltr">{Math.round(settings.volume * 100)}%</bdi>
        </span>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(settings.volume * 100)}
          data-testid="settings-volume"
          disabled={!settings.soundOn}
          onChange={(e) => setSettings({
            volume: Number(e.target.value) / 100,
          })}
          onPointerUp={() => sfx.tap()}
        />
      </label>

      <label className="setting-row setting-slider">
        <span>
          {t(lang, 'settingsSensitivity')}
          {' '}<bdi dir="ltr">×{settings.sensitivity.toFixed(1)}</bdi>
        </span>
        <input
          type="range"
          min={40}
          max={250}
          value={Math.round(settings.sensitivity * 100)}
          data-testid="settings-sensitivity"
          onChange={(e) => setSettings({
            sensitivity: Number(e.target.value) / 100,
          })}
        />
      </label>

      <div className="setting-row">
        <span>{lang === 'tr'
          ? 'Mini harita: gittiğin yön yukarıda' : 'الخريطة المصغرة: اتجاهك إلى الأعلى'}</span>
        <button
          type="button"
          className={`toggle ${settings.minimapHeadingUp ? 'toggle-on' : ''}`}
          data-testid="settings-minimap-heading"
          aria-pressed={settings.minimapHeadingUp}
          aria-label={lang === 'tr'
            ? 'Mini harita yön yukarı' : 'الخريطة المصغرة الاتجاه إلى الأعلى'}
          onClick={() => setSettings({
            minimapHeadingUp: !settings.minimapHeadingUp,
          })}
        >
          <span className="toggle-knob" />
        </button>
      </div>

      <div className="setting-danger">
        {resetDone ? (
          <p data-testid="settings-reset-done">{t(lang, 'settingsResetDone')}</p>
        ) : confirmReset ? (
          <>
            <p>{t(lang, 'settingsResetBody')}</p>
            <div className="title-confirm-row">
              <button
                type="button"
                className="btn-ghost"
                data-testid="settings-reset-cancel"
                onClick={() => setConfirmReset(false)}
              >
                {t(lang, 'titleCancel')}
              </button>
              <button
                type="button"
                className="btn-danger"
                data-testid="settings-reset-confirm"
                onClick={() => {
                  resetSave();
                  setConfirmReset(false);
                  setResetDone(true);
                }}
              >
                {t(lang, 'settingsResetConfirm')}
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            className="btn-danger-ghost"
            data-testid="settings-reset"
            onClick={() => setConfirmReset(true)}
          >
            {t(lang, 'settingsReset')}
          </button>
        )}
      </div>
    </div>
  );
}

function HowToPanel() {
  const lang = useGame((s) => s.lang);
  const sections = [
    ['🕹️', 'howToMoveTitle', 'howToMove'],
    ['🏴‍☠️', 'howToEncounterTitle', 'howToEncounter'],
    ['🪙', 'howToTokensTitle', 'howToTokens'],
    ['🗺️', 'howToCitiesTitle', 'howToCities'],
    ['⛩️', 'howToGoalTitle', 'howToGoal'],
  ] as const;
  return (
    <div className="title-panel-body" data-testid="howto-panel">
      <img
        src={`${import.meta.env.BASE_URL}brand/stickers.jpg`}
        alt=""
        className="brand-panel-art"
        data-testid="howto-stickers"
      />
      {sections.map(([icon, title, body]) => (
        <article key={title} className="howto-section">
          <strong>{icon} {t(lang, title)}</strong>
          <p>{t(lang, body)}</p>
        </article>
      ))}
    </div>
  );
}
