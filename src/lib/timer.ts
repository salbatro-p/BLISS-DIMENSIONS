/**
 * Deadline-based timer (pure logic, framework-free).
 * No tick-counting drift; settle() is idempotent so a timeout can never
 * double-score, and a late correct answer loses to the deadline.
 */
export interface DeadlineTimer {
  deadline: number;
  settled: boolean;
  result: 'timeout' | 'answered' | null;
}

export function startTimer(durationMs: number, now = Date.now()): DeadlineTimer {
  return { deadline: now + durationMs, settled: false, result: null };
}

export function remainingMs(timer: DeadlineTimer, now = Date.now()): number {
  return Math.max(0, timer.deadline - now);
}

export function remainingSeconds(timer: DeadlineTimer, now = Date.now()): number {
  return Math.ceil(remainingMs(timer, now) / 1000);
}

/** Extend (flow reward) but never beyond capMs from now. */
export function extendTimer(
  timer: DeadlineTimer, addMs: number, capMs: number, now = Date.now(),
): DeadlineTimer {
  if (timer.settled) return timer;
  return { ...timer, deadline: Math.min(now + capMs, timer.deadline + addMs) };
}

/**
 * Settle exactly once. If now >= deadline the result is 'timeout' even if
 * the caller claims an answer arrived; boundary: at deadline-1ms an answer
 * still counts, at deadline it does not.
 */
export function settle(
  timer: DeadlineTimer, answered: boolean, now = Date.now(),
): DeadlineTimer {
  if (timer.settled) return timer;
  const result = now >= timer.deadline ? 'timeout' : answered ? 'answered' : 'timeout';
  return { ...timer, settled: true, result };
}

export function isExpired(timer: DeadlineTimer, now = Date.now()): boolean {
  return now >= timer.deadline;
}
