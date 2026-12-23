import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen, CheckCircle2, ChevronLeft, ChevronRight, CircleDashed,
  Eye, EyeOff, ListOrdered, Search, Wand2, X, Zap,
} from 'lucide-react';
import { Tex } from '../components/Tex';
import { WhyCard } from '../components/WhyCard';
import { UnderstandCheck } from '../components/UnderstandCheck';
import { LESSON_WHY_BY_ID, whyCoverageStats } from '../lib/why';
import { nextCheck, understandingState } from '../lib/understanding';
import { masteryFraction } from '../lib/chain';
import { t } from '../lib/i18n';
import {
  LESSONS, LESSON_CHAPTERS, coverageOf, coverageStats, lessonProgress,
  lessonsByChapter, type Lesson, type LessonCoverage,
} from '../lib/lessons';
import { RULE_BY_ID } from '../lib/rules';
import { useGame } from '../lib/store';
import type { Lang } from '../lib/types';

/**
 * v2.4 Training Lessons: the full 77-lesson MAT111 curriculum in
 * memorization order (basic → last, nothing skipped), grouped by
 * chapter. Tapping a lesson opens its teach sheet: why it matters,
 * the formulas to memorize (cover-and-recite), the mapped Chain
 * rules / bank problems, and entry buttons to the training modes.
 * Modes take no focus parameter yet, so those buttons start the
 * general mode — the sheet says so honestly.
 */

function coverageLabel(lang: Lang, coverage: LessonCoverage): string {
  if (coverage === 'full') return t(lang, 'lessonCoverageFull');
  if (coverage === 'partial') return t(lang, 'lessonCoveragePartial');
  return t(lang, 'lessonCoverageTeach');
}

function LessonRow({ lesson, onOpen }: {
  lesson: Lesson;
  onOpen: (lesson: Lesson) => void;
}) {
  const lang = useGame((s) => s.lang);
  const mastery = useGame((s) => s.mastery);
  const chainRules = useGame((s) => s.chain.rules);
  const progress = lessonProgress(lesson, mastery, chainRules);
  const understanding = useGame((s) => s.understanding[lesson.id]);
  const uState = understandingState(understanding);
  const pct = Math.round(progress.fraction * 100);
  const coverage = coverageOf(lesson);
  const title = lang === 'tr' ? lesson.titleTr : lesson.titleAr;
  const otherTitle = lang === 'tr' ? lesson.titleAr : lesson.titleTr;
  return (
    <button
      type="button"
      className="lesson-row"
      data-testid={`lesson-row-${lesson.id}`}
      onClick={() => onOpen(lesson)}
    >
      <span className="lesson-num" dir="ltr">{lesson.id}</span>
      <span className="lesson-row-main">
        <span className="lesson-row-title">{title}</span>
        <span className="lesson-row-other" dir={lang === 'tr' ? 'rtl' : 'ltr'}>
          {otherTitle}
        </span>
        <span className="lesson-row-meta">
          <span className={`lesson-chip lesson-chip-${coverage}`}>
            {coverage === 'teach-only'
              ? <CircleDashed size={13} aria-hidden="true" />
              : <CheckCircle2 size={13} aria-hidden="true" />}
            {coverageLabel(lang, coverage)}
          </span>
          {uState !== 'unseen' && (
            <span className="lesson-chip lesson-chip-why"
              data-testid={`lesson-understanding-${lesson.id}`}>
              {uState === 'understood'
                ? (lang === 'tr' ? 'Anlaşıldı ✓' : 'فهم ✓')
                : (lang === 'tr' ? 'Nedeni görüldü' : 'رئي السبب')}
            </span>
          )}
          <span className="lesson-row-pct">
            {progress.source === 'none'
              ? t(lang, 'lessonNotStarted')
              : `${progress.source === 'rules'
                ? t(lang, 'lessonProgressRules')
                : t(lang, 'lessonProgressTopic')} ${pct}%`}
          </span>
        </span>
        <span className="lesson-bar" aria-hidden="true">
          <span style={{ width: `${pct}%` }} />
        </span>
      </span>
      <ChevronRight size={20} className="lesson-row-chevron" aria-hidden="true" />
    </button>
  );
}

function LessonSheet({ lesson, onClose, onNavigate }: {
  lesson: Lesson;
  onClose: () => void;
  onNavigate: (lesson: Lesson) => void;
}) {
  const lang = useGame((s) => s.lang);
  const go = useGame((s) => s.go);
  const chainRules = useGame((s) => s.chain.rules);
  const understanding = useGame((s) => s.understanding[lesson.id]);
  const recordWhyView = useGame((s) => s.recordWhyView);
  const recordUnderstandingCheck = useGame(
    (s) => s.recordUnderstandingCheck);
  const [covered, setCovered] = useState(false);
  const [proveKey, setProveKey] = useState(0);
  const whyCard = LESSON_WHY_BY_ID[lesson.id];
  const proveCheck = whyCard ? nextCheck(whyCard, understanding) : null;
  const sheetRef = useRef<HTMLDivElement>(null);

  // Parent keys this sheet by lesson.id, so `covered` resets per
  // lesson; here we only scroll the fresh sheet to the top.
  useEffect(() => {
    sheetRef.current?.scrollTo({ top: 0 });
    recordWhyView(lesson.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const coverage = coverageOf(lesson);
  const prev = LESSONS[lesson.order - 1];
  const next = LESSONS[lesson.order + 1];
  const title = lang === 'tr' ? lesson.titleTr : lesson.titleAr;
  const otherTitle = lang === 'tr' ? lesson.titleAr : lesson.titleTr;

  return (
    <motion.div
      className="lesson-sheet-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        ref={sheetRef}
        className="lesson-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={`${lesson.id} ${title}`}
        data-testid="lesson-sheet"
        initial={{ y: 48, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 48, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="lesson-sheet-head">
          <span className="lesson-num lesson-num-lg" dir="ltr">{lesson.id}</span>
          <div className="lesson-sheet-titles">
            <h2>{title}</h2>
            <p dir={lang === 'tr' ? 'rtl' : 'ltr'}>{otherTitle}</p>
          </div>
          <button
            type="button"
            className="icon-btn lesson-sheet-close"
            onClick={onClose}
            aria-label={t(lang, 'lessonClose')}
          >
            <X size={20} />
          </button>
        </div>

        <span className={`lesson-chip lesson-chip-${coverage}`}>
          {coverage === 'teach-only'
            ? <CircleDashed size={13} aria-hidden="true" />
            : <CheckCircle2 size={13} aria-hidden="true" />}
          {coverageLabel(lang, coverage)}
        </span>
        {coverage === 'teach-only' && (
          <p className="lesson-coming">{t(lang, 'lessonComing')}</p>
        )}

        <h3 className="lesson-sheet-h">{t(lang, 'lessonWhy')}</h3>
        <p className="lesson-why">{lang === 'tr' ? lesson.whyTr : lesson.whyAr}</p>

        {whyCard && (
          <>
            <h3 className="lesson-sheet-h">
              {'🧠 '}
              {understandingState(understanding) === 'understood'
                ? (lang === 'tr' ? 'Anlaşıldı ✓' : 'فهم ✓')
                : (lang === 'tr' ? 'Anlama kaydı ayrı tutulur'
                  : 'يسجل الفهم منفصلا')}
            </h3>
            <WhyCard card={whyCard} lang={lang} hideGeometry />
            {proveCheck && (
              <>
                <h3 className="lesson-sheet-h">
                  {lang === 'tr' ? 'Kanıtla (üret)' : 'أثبت بالإنتاج'}
                </h3>
                <UnderstandCheck
                  key={`${proveCheck.id}-${proveKey}`}
                  check={proveCheck} lang={lang}
                  seen={understanding?.seen ?? 0}
                  onResult={(correct) => {
                    recordUnderstandingCheck(
                      lesson.id, proveCheck.kind, correct);
                    setProveKey((k) => k + 1);
                  }} />
              </>
            )}
          </>
        )}

        <div className="lesson-formulas-head">
          <h3 className="lesson-sheet-h">{t(lang, 'lessonFormulas')}</h3>
          <button
            type="button"
            className="lesson-cover-btn"
            data-testid="lesson-cover-toggle"
            aria-pressed={covered}
            onClick={() => setCovered((c) => !c)}
          >
            {covered ? <Eye size={16} /> : <EyeOff size={16} />}
            {covered ? t(lang, 'lessonReveal') : t(lang, 'lessonCover')}
          </button>
        </div>
        <p className="lesson-recite-hint">{t(lang, 'lessonReciteHint')}</p>
        <div className="lesson-formulas">
          {lesson.formulas.map((formula, i) => (
            <div key={i} className="lesson-formula-card">
              <div
                className={`lesson-formula-tex${covered ? ' is-covered' : ''}`}
                aria-hidden={covered}
              >
                <Tex tex={formula.tex} block />
              </div>
              <p className={covered ? 'is-covered' : ''} aria-hidden={covered}>
                {lang === 'tr' ? formula.noteTr : formula.noteAr}
              </p>
            </div>
          ))}
        </div>

        {lesson.ruleIds.length > 0 && (
          <>
            <h3 className="lesson-sheet-h">{t(lang, 'lessonRules')}</h3>
            <ul className="lesson-rule-list">
              {lesson.ruleIds.map((ruleId) => {
                const rule = RULE_BY_ID[ruleId];
                if (!rule) return null;
                const pct = Math.round(masteryFraction(chainRules[ruleId]) * 100);
                return (
                  <li key={ruleId}>
                    <span>{lang === 'tr' ? rule.nameTr : rule.nameAr}</span>
                    <span className="lesson-rule-pct">{pct}%</span>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <h3 className="lesson-sheet-h">{t(lang, 'lessonProblems')}</h3>
        <p className="lesson-problem-count">
          {lesson.problemIds.length > 0
            ? `${lesson.problemIds.length} · ${lesson.problemIds.join(', ')}`
            : t(lang, 'lessonComing')}
        </p>

        <div className="lesson-sheet-actions">
          <button
            type="button"
            className="btn-primary lesson-action-chain"
            onClick={() => go('chain')}
          >
            <Wand2 size={18} /> {t(lang, 'lessonStartChain')}
          </button>
          <button
            type="button"
            className="btn-primary lesson-action-storm"
            onClick={() => go('storm')}
          >
            <Zap size={18} /> {t(lang, 'lessonStartStorm')}
          </button>
        </div>
        <p className="lesson-general-note">{t(lang, 'lessonGeneralNote')}</p>

        <div className="lesson-sheet-nav">
          <button
            type="button"
            className="lesson-nav-btn"
            disabled={!prev}
            onClick={() => prev && onNavigate(prev)}
          >
            <ChevronLeft size={18} className="lesson-nav-prev-icon" />
            {t(lang, 'lessonPrev')}
            {prev && <span dir="ltr">{prev.id}</span>}
          </button>
          <button
            type="button"
            className="lesson-nav-btn"
            disabled={!next}
            onClick={() => next && onNavigate(next)}
          >
            {t(lang, 'lessonNext')}
            {next && <span dir="ltr">{next.id}</span>}
            <ChevronRight size={18} className="lesson-nav-next-icon" />
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function Lessons() {
  const lang = useGame((s) => s.lang);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Lesson | null>(null);
  const stats = useMemo(() => coverageStats(), []);

  const normalized = query.trim().toLocaleLowerCase(lang === 'tr' ? 'tr' : 'ar');
  const matches = (lesson: Lesson) => {
    if (!normalized) return true;
    return lesson.id.startsWith(normalized)
      || lesson.titleTr.toLocaleLowerCase('tr').includes(normalized)
      || lesson.titleAr.includes(query.trim());
  };
  const visibleCount = LESSONS.filter(matches).length;

  const jumpToChapter = (n: number) => {
    document.getElementById(`lesson-chapter-${n}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="lessons" data-testid="lessons-screen">
      <header className="lessons-hero">
        <span className="lessons-hero-icon" aria-hidden="true">
          <BookOpen size={30} />
        </span>
        <div>
          <h1>{t(lang, 'lessonsTitle')}</h1>
          <p>{t(lang, 'lessonsSubtitle')}</p>
          <p className="lessons-stats">
            <ListOrdered size={15} aria-hidden="true" />
            <span>{stats.total} {t(lang, 'lessonsStats')}
            {' · '}
            {stats.full} {t(lang, 'lessonCoverageFull')}
            {' · '}
            {stats.partial} {t(lang, 'lessonCoveragePartial')}
            {' · '}
            {stats.teachOnly} {t(lang, 'lessonCoverageTeach')}
            {' · '}
            {whyCoverageStats().total}{' '}
            {lang === 'tr' ? 'neden kartı' : 'بطاقة سبب'}</span>
          </p>
        </div>
      </header>

      <label className="lessons-search">
        <Search size={18} aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(lang, 'lessonsSearch')}
          aria-label={t(lang, 'lessonsSearch')}
          data-testid="lessons-search"
        />
      </label>

      <nav className="lessons-chapter-nav" aria-label={t(lang, 'lessonsChapter')}>
        {LESSON_CHAPTERS.map((chapter) => (
          <button
            key={chapter.n}
            type="button"
            className="lessons-chapter-chip"
            onClick={() => jumpToChapter(chapter.n)}
          >
            <span dir="ltr">{chapter.n}</span>
            {lang === 'tr' ? chapter.titleTr : chapter.titleAr}
          </button>
        ))}
      </nav>

      {visibleCount === 0 && (
        <p className="lessons-empty">{t(lang, 'lessonsNoResults')}</p>
      )}

      {LESSON_CHAPTERS.map((chapter) => {
        const chapterLessons = lessonsByChapter(chapter.n).filter(matches);
        if (chapterLessons.length === 0) return null;
        return (
          <section
            key={chapter.n}
            id={`lesson-chapter-${chapter.n}`}
            className="lessons-chapter"
          >
            <h2 className="lessons-chapter-title">
              <span className="lessons-chapter-num" dir="ltr">{chapter.n}</span>
              {lang === 'tr' ? chapter.titleTr : chapter.titleAr}
              <small dir={lang === 'tr' ? 'rtl' : 'ltr'}>
                {lang === 'tr' ? chapter.titleAr : chapter.titleTr}
              </small>
              <span className="lessons-chapter-count">
                {chapterLessons.length} {t(lang, 'lessonsStats')}
              </span>
            </h2>
            <div className="lessons-list">
              {chapterLessons.map((lesson) => (
                <LessonRow key={lesson.id} lesson={lesson} onOpen={setOpen} />
              ))}
            </div>
          </section>
        );
      })}

      <AnimatePresence>
        {open && (
          <LessonSheet
            key={open.id}
            lesson={open}
            onClose={() => setOpen(null)}
            onNavigate={setOpen}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
