import { describe, expect, it } from 'vitest';
import {
  TOAST_PRIORITY, enqueueToast, type ToastItem,
} from '../toastQueue';

const msgs = (q: ToastItem[]) => q.map((item) => item.msg);

describe('toast priority queue', () => {
  it('sea-gate denial jumps ahead of a queued story toast', () => {
    // Exact CI failure: story chapter toast was queued first and
    // hid the denial, so the required 28 never showed.
    let q = enqueueToast([], '📖 Yeni bölüm', TOAST_PRIORITY.story);
    q = enqueueToast(
      q, '🌊 Gemi geri döndü! en az 28/31', TOAST_PRIORITY.urgent);
    expect(q[0]!.msg).toContain('28');
    // Story is not discarded; it surfaces after the denial.
    expect(msgs(q)).toEqual([
      '🌊 Gemi geri döndü! en az 28/31',
      '📖 Yeni bölüm',
    ]);
  });

  it('urgent also passes ordinary toasts, FIFO within priority', () => {
    let q = enqueueToast([], 'normal-1');
    q = enqueueToast(q, 'story', TOAST_PRIORITY.story);
    q = enqueueToast(q, 'urgent-1', TOAST_PRIORITY.urgent);
    q = enqueueToast(q, 'urgent-2', TOAST_PRIORITY.urgent);
    q = enqueueToast(q, 'normal-2');
    expect(msgs(q)).toEqual([
      'urgent-1', 'urgent-2', 'normal-1', 'normal-2', 'story',
    ]);
  });

  it('duplicates never stack; a more urgent repeat promotes', () => {
    let q = enqueueToast([], 'story', TOAST_PRIORITY.story);
    q = enqueueToast(q, 'same');
    q = enqueueToast(q, 'same');
    expect(msgs(q)).toEqual(['same', 'story']);
    q = enqueueToast(q, 'same', TOAST_PRIORITY.urgent);
    expect(msgs(q)).toEqual(['same', 'story']);
    expect(q[0]!.priority).toBe(TOAST_PRIORITY.urgent);
  });

  it('overflow drops oldest low priority, never the denial', () => {
    let q: ToastItem[] = [];
    q = enqueueToast(q, 'denial 28', TOAST_PRIORITY.urgent, 3);
    q = enqueueToast(q, 'a', TOAST_PRIORITY.normal, 3);
    q = enqueueToast(q, 'b', TOAST_PRIORITY.normal, 3);
    q = enqueueToast(q, 'c', TOAST_PRIORITY.normal, 3);
    expect(msgs(q)).toEqual(['denial 28', 'b', 'c']);
  });
});
