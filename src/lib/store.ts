import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Lang } from './types';
import { newSm2, sm2Review, type Sm2State } from './sm2';

export type Screen = 'home' | 'storm' | 'boss' | 'grader' | 'nemesis' | 'ironman';

interface GameState {
  lang: Lang;
  screen: Screen;
  xp: number;
  elo: number;
  bestStreak: number;
  answered: number;
  correctCount: number;
  /** problemId -> SM-2 state for every missed problem (nemesis queue) */
  nemesis: Record<string, Sm2State>;
  /** topicId -> {seen, correct} */
  mastery: Record<string, { seen: number; correct: number }>;
  bossesDefeated: string[];
  setLang: (l: Lang) => void;
  go: (s: Screen) => void;
  recordAnswer: (problemId: string, topic: string, correct: boolean, xpGain: number) => void;
  reviewNemesis: (problemId: string, quality: number) => void;
  adjustElo: (delta: number) => void;
  defeatBoss: (topic: string) => void;
  noteStreak: (streak: number) => void;
}

export const useGame = create<GameState>()(
  persist(
    (set) => ({
      lang: 'tr',
      screen: 'home',
      xp: 0,
      elo: 1000,
      bestStreak: 0,
      answered: 0,
      correctCount: 0,
      nemesis: {},
      mastery: {},
      bossesDefeated: [],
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
      reviewNemesis: (problemId, quality) =>
        set((s) => {
          const cur = s.nemesis[problemId];
          if (!cur) return s;
          const next = sm2Review(cur, quality);
          const nemesis = { ...s.nemesis };
          // Graduated: 3+ successful repetitions leaves the nemesis queue.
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
    }),
    { name: 'math-universes-save', partialize: (s) => ({ ...s, screen: 'home' as Screen }) },
  ),
);

export function levelFromXp(xp: number): number {
  return Math.floor(Math.sqrt(xp / 100)) + 1;
}
