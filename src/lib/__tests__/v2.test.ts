import { describe, expect, it } from 'vitest';
import {
  checkExpression, checkInterval, checkScalarOrDne, parseInterval,
} from '../verifier';
import { startTimer, settle, extendTimer, remainingMs } from '../timer';
import { BankSchema, ProblemSchema } from '../types';
import { PersistedSchema, topMisconception } from '../store';
import { PROBLEMS } from '../bank';

describe('deadline timer boundaries', () => {
  it('answer at deadline-1ms counts, at deadline it is timeout', () => {
    const t0 = startTimer(20000, 1000);
    expect(settle(t0, true, 1000 + 19999).result).toBe('answered');
    expect(settle(t0, true, 1000 + 20000).result).toBe('timeout');
  });
  it('settle is idempotent (no double scoring)', () => {
    const t0 = startTimer(5000, 0);
    const once = settle(t0, true, 100);
    expect(settle(once, false, 99999)).toBe(once);
  });
  it('extend respects cap and settled state', () => {
    const t0 = startTimer(90000, 0);
    expect(remainingMs(extendTimer(t0, 2000, 90000, 1000), 1000)).toBe(90000);
    const settled = settle(t0, true, 10);
    expect(extendTimer(settled, 2000, 90000, 20)).toBe(settled);
  });
});

describe('safe-math complexity caps', () => {
  it('rejects overlong input', () => {
    expect(checkExpression('x+'.repeat(300) + 'x', 'x').reason).toBe('too-long');
  });
  it('rejects node-count bombs', () => {
    const bomb = Array.from({ length: 80 }, () => 'x').join('+');
    expect(checkExpression(bomb, 'x').ok).toBe(false);
  });
  it('rejects deep nesting', () => {
    const deep = 'sin('.repeat(30) + 'x' + ')'.repeat(30);
    expect(checkExpression(deep, 'x').ok).toBe(false);
  });
  it('rejects wrong arity and unknown functions', () => {
    expect(checkExpression('sin(x,x)', 'x').ok).toBe(false);
    expect(checkExpression('gamma(x)', 'x').ok).toBe(false);
  });
});

describe('interval answers', () => {
  const closed = { lo: -2, hi: 3, loOpen: false, hiOpen: false };
  it.each(['[-2,3]', '[-2, 3]', '[-4/2,6/2]'])('accepts %s', (s) => {
    expect(checkInterval(s, closed).ok).toBe(true);
  });
  it.each(['(-2,3)', '[-2,3)', '[-2,4]', '[3,-2]', 'x', ''])('rejects %s', (s) => {
    expect(checkInterval(s, closed).ok).toBe(false);
  });
  it('handles infinite endpoints as open', () => {
    const inf = { lo: 2, hi: null, loOpen: true, hiOpen: true };
    expect(checkInterval('(2,inf)', inf).ok).toBe(true);
    expect(checkInterval('(2,∞]', inf).ok).toBe(true);
    expect(checkInterval('[2,inf)', inf).ok).toBe(false);
  });
  it('parseInterval round-trips', () => {
    expect(parseInterval('(1,2]')).toEqual(
      { lo: 1, hi: 2, loOpen: true, hiOpen: false });
    expect(parseInterval('nope')).toBeNull();
  });
});

describe('scalar-or-DNE answers', () => {
  it('accepts DNE spellings only when limit does not exist', () => {
    expect(checkScalarOrDne('dne', { dne: true }).ok).toBe(true);
    expect(checkScalarOrDne('yok', { dne: true }).ok).toBe(true);
    expect(checkScalarOrDne('0', { dne: true }).ok).toBe(false);
    expect(checkScalarOrDne('dne', { dne: false, value: 2 }).ok).toBe(false);
    expect(checkScalarOrDne('2', { dne: false, value: 2 }).ok).toBe(true);
  });
});

describe('dual contract (Zod side)', () => {
  it('bank parses strict with >=168 problems and v2 fields', () => {
    expect(PROBLEMS.length).toBeGreaterThanOrEqual(168);
    for (const p of PROBLEMS) {
      expect(p.methodOptions).toHaveLength(4);
      expect(p.hintTr.length).toBeGreaterThan(0);
      expect(p.rubricStepsAr).toHaveLength(3);
    }
  });
  it('rejects empty bank and extra fields', () => {
    expect(BankSchema.safeParse({ version: 2, problems: [] }).success).toBe(false);
    const p = PROBLEMS[0] as unknown as Record<string, unknown>;
    expect(ProblemSchema.safeParse({ ...p, surprise: 1 }).success).toBe(false);
    expect(ProblemSchema.safeParse({ ...p, correctMethod: 'nope' }).success).toBe(false);
  });
});

describe('persistence hardening', () => {
  it('rejects corrupt / unknown-version / negative state', () => {
    expect(PersistedSchema.safeParse({ version: 1 }).success).toBe(false);
    expect(PersistedSchema.safeParse({
      version: 2, lang: 'tr', xp: -5, elo: 1000, bestStreak: 0,
      answered: 0, correctCount: 0, nemesis: {}, mastery: {},
      bossesDefeated: [], misconceptions: {}, dailyBest: 0,
      dailyLastDate: '', dailyLastScore: 0,
    }).success).toBe(false);
  });
  it('topMisconception picks the most frequent category', () => {
    expect(topMisconception({})).toBeNull();
    expect(topMisconception({ sign: 2, domain: 5 }))
      .toEqual({ category: 'domain', count: 5 });
  });
});
