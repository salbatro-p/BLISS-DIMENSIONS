import { describe, expect, it } from 'vitest';
import { newSm2, sm2Review } from '../sm2';

describe('SM-2 canonical algorithm', () => {
  it('first good review: interval 1 day', () => {
    const s = sm2Review(newSm2(0), 5, 0);
    expect(s.intervalDays).toBe(1);
    expect(s.repetitions).toBe(1);
  });
  it('second good review: interval 6 days', () => {
    const s1 = sm2Review(newSm2(0), 5, 0);
    const s2 = sm2Review(s1, 5, 0);
    expect(s2.intervalDays).toBe(6);
  });
  it('third good review: interval = 6 * EF', () => {
    let s = newSm2(0);
    s = sm2Review(s, 5, 0);
    s = sm2Review(s, 5, 0);
    const ef = s.easiness;
    s = sm2Review(s, 5, 0);
    expect(s.intervalDays).toBe(Math.round(6 * ef));
  });
  it('failure resets repetitions and keeps it due today', () => {
    let s = sm2Review(newSm2(0), 5, 0);
    s = sm2Review(s, 1, 1000);
    expect(s.repetitions).toBe(0);
    expect(s.intervalDays).toBe(0);
    expect(s.dueAt).toBe(1000);
  });
  it('easiness never drops below 1.3', () => {
    let s = newSm2(0);
    for (let i = 0; i < 20; i++) s = sm2Review(s, 0, 0);
    expect(s.easiness).toBeGreaterThanOrEqual(1.3);
  });
  it('perfect recall raises easiness', () => {
    const s = sm2Review(newSm2(0), 5, 0);
    expect(s.easiness).toBeGreaterThan(2.5);
  });
});
