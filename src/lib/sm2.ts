/**
 * Canonical SM-2 spaced-repetition algorithm (Wozniak, 1990).
 * Implemented from the published pseudocode; ~25 lines.
 */
export interface Sm2State {
  repetitions: number;
  easiness: number; // EF, starts 2.5, floor 1.3
  intervalDays: number;
  dueAt: number; // epoch ms
}

export function newSm2(now = Date.now()): Sm2State {
  return { repetitions: 0, easiness: 2.5, intervalDays: 0, dueAt: now };
}

/** quality: 0 (total blackout) .. 5 (perfect recall) */
export function sm2Review(state: Sm2State, quality: number, now = Date.now()): Sm2State {
  const q = Math.max(0, Math.min(5, Math.round(quality)));
  let { repetitions, easiness, intervalDays } = state;
  if (q < 3) {
    repetitions = 0;
    intervalDays = 0; // relearn today — nemesis stays due
  } else {
    if (repetitions === 0) intervalDays = 1;
    else if (repetitions === 1) intervalDays = 6;
    else intervalDays = Math.round(intervalDays * easiness);
    repetitions += 1;
  }
  easiness = Math.max(1.3, easiness + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  return {
    repetitions,
    easiness,
    intervalDays,
    dueAt: now + intervalDays * 24 * 60 * 60 * 1000,
  };
}
