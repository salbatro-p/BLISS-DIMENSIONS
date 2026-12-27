/**
 * Priority queue for world notices.
 *
 * The side drawer shows one toast at a time and only advances while
 * it is open, so plain FIFO let a low-urgency story chapter toast
 * sit at the head and hide a sea-gate denial (the player never saw
 * the required 28/31). Urgent notices therefore jump ahead of
 * ordinary/story notices already queued, without discarding them:
 * they stay behind and surface next. Equal priority keeps FIFO.
 */
export interface ToastItem {
  msg: string;
  /** Higher wins. Story/background < normal < denial/urgent. */
  priority: number;
}

export const TOAST_PRIORITY = {
  story: -10,
  normal: 0,
  urgent: 100,
} as const;

export const TOAST_QUEUE_MAX = 6;

export function enqueueToast(
  queue: readonly ToastItem[],
  msg: string,
  priority: number = TOAST_PRIORITY.normal,
  max: number = TOAST_QUEUE_MAX,
): ToastItem[] {
  const existing = queue.findIndex((item) => item.msg === msg);
  if (existing >= 0) {
    // Same notice again: never duplicate it. If the repeat is more
    // urgent, promote the queued copy instead of adding a second.
    if (priority <= queue[existing]!.priority) return [...queue];
    const rest = queue.filter((_, i) => i !== existing);
    return insertByPriority(rest, { msg, priority });
  }
  const next = insertByPriority(queue, { msg, priority });
  // Bound the queue by dropping the oldest lowest-priority notice,
  // never an urgent one while anything less urgent remains.
  while (next.length > max) {
    // Oldest notice among the lowest non-urgent priority.
    let drop = -1;
    for (let i = 0; i < next.length; i++) {
      if (next[i]!.priority >= TOAST_PRIORITY.urgent) continue;
      if (drop === -1
        || next[i]!.priority < next[drop]!.priority) drop = i;
    }
    next.splice(drop === -1 ? 0 : drop, 1);
  }
  return next;
}

function insertByPriority(
  queue: readonly ToastItem[],
  item: ToastItem,
): ToastItem[] {
  const next = [...queue];
  // Behind every notice of equal-or-higher priority (FIFO within a
  // priority), ahead of everything less urgent.
  const at = next.findIndex((queued) => queued.priority < item.priority);
  if (at === -1) next.push(item);
  else next.splice(at, 0, item);
  return next;
}
