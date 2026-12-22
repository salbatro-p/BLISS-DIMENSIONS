import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { z } from 'zod';
import type { Lang, TrapCategory } from './types';
import { newSm2, sm2Review, type Sm2State } from './sm2';

export type Screen = 'home' | 'storm' | 'boss' | 'grader' | 'nemesis' | 'ironman' | 'daily';

const Sm2Schema = z.strictObject({
  repetitions: z.number().int().nonnegative(),
  easiness: z.number().min(1.3),
  intervalDays: z.number().nonnegative(),
  dueAt: z.number(),
});

/** Persisted shape, versioned + validated. Corrupt/unknown data resets. */
export const PersistedSchema = z.strictObject({
  version: z.literal(2),
  lang: z.enum(['tr', 'ar']),
  xp: z.number().nonnegative(),
  elo: z.number().min(100),
  bestStreak: z.number().int().nonnegative(),
  answered: z.number().int().nonnegative(),
  correctCount: z.number().int().nonnegative(),
  nemesis: z.record(z.string(), Sm2Schema),
  mastery: z.record(z.string(), z.strictObject({
    seen: z.number().int().nonnegative(),
    correct: z.number().int().nonnegative(),
  })),
  bossesDefeated: z.array(z.string()),
  misconceptions: z.record(z.string(), z.number().int().nonnegative()),
  dailyBest: z.number().int().nonnegative(),
  dailyLastDate: z.string(),
  dailyLastScore: z.number().int().nonnegative(),
});
export type Persisted = z.infer<typeof PersistedSchema>;

const FRESH: Persisted = {
  version: 2, lang: 'tr', xp: 0, elo: 1000, bestStreak: 0,
  answered: 0, correctCount: 0, nemesis: {}, mastery: {},
  bossesDefeated: [], misconceptions: {},
  dailyBest: 0, dailyLastDate: '', dailyLastScore: 0,
};

interface GameState extends Omit<Persisted, 'version'> {
  version: 2;
  screen: Screen;
  saveFailed: boolean;
  setLang: (l: Lang) => void;
  go: (s: Screen) => void;
  recordAnswer: (problemId: string, topic: string, correct: boolean, xpGain: number) => void;
  recordMisconception: (category: TrapCategory) => void;
  reviewNemesis: (problemId: string, quality: number) => void;
  adjustElo: (delta: number) => void;
  defeatBoss: (topic: string) => void;
  noteStreak: (streak: number) => void;
  recordDaily: (score: number) => void;
  clearSaveFailed: () => void;
}

/**
 * Storage adapter: validates on read (corrupt => fresh state), and
 * surfaces write failures via saveFailed instead of crashing.
 */
function validatedStorage() {
  return {
    getItem: (name: string): string | null => {
      try {
        const raw = localStorage.getItem(name);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        const state = (parsed as { state?: unknown })?.state;
        const check = PersistedSchema.safeParse(state);
        if (!check.success) {
          return JSON.stringify({ state: FRESH, version: 2 });
        }
        return raw;
      } catch {
        return JSON.stringify({ state: FRESH, version: 2 });
      }
    },
    setItem: (name: string, value: string): void => {
      try {
        localStorage.setItem(name, value);
      } catch {
        queueMicrotask(() => useGame.setState({ saveFailed: true }));
      }
    },
    removeItem: (name: string): void => {
      try { localStorage.removeItem(name); } catch { /* ignore */ }
    },
  };
}

export const useGame = create<GameState>()(
  persist(
    (set) => ({
      ...FRESH,
      screen: 'home',
      saveFailed: false,
      setLang: (lang) => set({ lang }),
      go: (screen) => set({ screen }),
      recordAnswer: (problemId, topic, correct, xpGain) =>
        set((s) => {
          const m = s.mastery[topic] ?? { seen: 0, correct: 0 };
          const nemesis = { ...s.nemesis };
          if (!correct && !nemesis[problemId]) nemesis[problemId] = newSm2();
          return {
            xp: s.xp + (correct ? xpGain : 0),
            answered: s.answered + 1,
            correctCount: s.correctCount + (correct ? 1 : 0),
            mastery: {
              ...s.mastery,
              [topic]: { seen: m.seen + 1, correct: m.correct + (correct ? 1 : 0) },
            },
            nemesis,
          };
        }),
      recordMisconception: (category) =>
        set((s) => ({
          misconceptions: {
            ...s.misconceptions,
            [category]: (s.misconceptions[category] ?? 0) + 1,
          },
        })),
      reviewNemesis: (problemId, quality) =>
        set((s) => {
          const cur: Sm2State | undefined = s.nemesis[problemId];
          if (!cur) return s;
          const next = sm2Review(cur, quality);
          const nemesis = { ...s.nemesis };
          if (next.repetitions >= 3) delete nemesis[problemId];
          else nemesis[problemId] = next;
          return { nemesis, xp: s.xp + (quality >= 3 ? 15 : 0) };
        }),
      adjustElo: (delta) => set((s) => ({ elo: Math.max(100, s.elo + delta) })),
      defeatBoss: (topic) =>
        set((s) => ({
          bossesDefeated: s.bossesDefeated.includes(topic)
            ? s.bossesDefeated
            : [...s.bossesDefeated, topic],
        })),
      noteStreak: (streak) => set((s) => ({ bestStreak: Math.max(s.bestStreak, streak) })),
      recordDaily: (score) =>
        set((s) => ({
          dailyBest: Math.max(s.dailyBest, score),
          dailyLastScore: score,
          dailyLastDate: new Date().toISOString().slice(0, 10),
        })),
      clearSaveFailed: () => set({ saveFailed: false }),
    }),
    {
      name: 'math-universes-save',
      version: 2,
      storage: createJSONStorage(validatedStorage),
      partialize: (s): Persisted => ({
        version: 2, lang: s.lang, xp: s.xp, elo: s.elo,
        bestStreak: s.bestStreak, answered: s.answered,
        correctCount: s.correctCount, nemesis: s.nemesis,
        mastery: s.mastery, bossesDefeated: s.bossesDefeated,
        misconceptions: s.misconceptions, dailyBest: s.dailyBest,
        dailyLastDate: s.dailyLastDate, dailyLastScore: s.dailyLastScore,
      }),
    },
  ),
);

export function levelFromXp(xp: number): number {
  return Math.floor(Math.sqrt(xp / 100)) + 1;
}

/** Most frequent misconception category, if any. */
export function topMisconception(
  misconceptions: Record<string, number>,
): { category: string; count: number } | null {
  const entries = Object.entries(misconceptions);
  if (!entries.length) return null;
  const sorted = [...entries].sort((a, b) => b[1] - a[1]);
  const first = sorted[0];
  return first ? { category: first[0], count: first[1] } : null;
}
