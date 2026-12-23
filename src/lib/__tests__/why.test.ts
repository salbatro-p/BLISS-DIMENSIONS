import { describe, expect, it } from 'vitest';
import katex from 'katex';
import {
  LESSON_WHY_BY_ID, RULE_WHY_BY_ID, WHY_CARDS, cardTexStrings,
  whyCoverageStats,
} from '../why';
import { RULES } from '../rules';
import { LESSONS } from '../lessons';

describe('why-layer coverage (v2.6)', () => {
  it('all 31 rules deep + all 77 lessons, 24 flagship deep', () => {
    const stats = whyCoverageStats();
    expect(stats.total).toBe(108);
    expect(stats.rules).toBe(31);
    expect(stats.lessons).toBe(77);
    expect(stats.deep).toBe(55);
    expect(stats.lite).toBe(53);
    for (const r of RULES) {
      expect(RULE_WHY_BY_ID[r.id]?.tier, r.id).toBe('deep');
    }
    for (const l of LESSONS) {
      expect(LESSON_WHY_BY_ID[l.id], l.id).toBeDefined();
    }
  });

  it('every card: bilingual, condition+counterexample, trap+repair', () => {
    for (const c of WHY_CARDS) {
      expect(c.intuition.tr.length, c.id).toBeGreaterThan(10);
      expect(c.intuition.ar, c.id).toMatch(/[\u0600-\u06FF]/);
      expect(c.condition.counterexample.tex, c.id)
        .not.toBe(c.condition.tex);
      expect(c.misconception.wrongTex, c.id)
        .not.toBe(c.misconception.repairTex);
      expect(c.rebuild.tr.length, c.id).toBeGreaterThan(3);
      expect(c.examCue.ar, c.id).toMatch(/[\u0600-\u06FF]/);
      expect(c.verify.length, c.id).toBeGreaterThan(0);
    }
  });

  it('core-4 check kinds present; no MCQ shape', () => {
    const kinds = new Set(
      WHY_CARDS.flatMap((c) => c.checks.map((ch) => ch.kind)));
    for (const k of ['rebuild-derivation', 'boundary-produce',
      'error-repair', 'counterexample-build']) {
      expect(kinds.has(k as never), k).toBe(true);
    }
    const blob = JSON.stringify(WHY_CARDS);
    expect(blob).not.toContain('"choices"');
    expect(blob).not.toContain('"options"');
    for (const c of WHY_CARDS) {
      for (const ch of c.checks) {
        expect(ch.tiles.parts.length).toBeGreaterThan(0);
        for (const d of ch.tiles.distractors) {
          expect(ch.tiles.parts).not.toContain(d);
        }
      }
    }
  });

  it('KaTeX parse gate: every tex string parses', () => {
    let n = 0;
    for (const c of WHY_CARDS) {
      for (const tex of cardTexStrings(c)) {
        expect(() => katex.renderToString(tex, {
          throwOnError: true, strict: 'ignore',
        }), `${c.id}: ${tex}`).not.toThrow();
        n++;
      }
    }
    expect(n).toBeGreaterThan(1000);
  });
});
