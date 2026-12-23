import { describe, expect, it } from 'vitest';
import katex from 'katex';
import {
  LESSONS, LESSON_BY_ID, LESSON_CHAPTERS, coverageOf, coverageStats,
  invalidMappings, lessonProgress, lessonsByChapter,
} from '../lessons';
import { PROBLEMS } from '../bank';
import { RULES } from '../rules';
import { TOPICS } from '../types';

/** The exact curriculum sequence from the PDF audit, basic -> last. */
const EXPECTED_IDS = [
  // 1 Temel Kavramlar
  '1.1', '1.1.1', '1.1.2', '1.2', '1.3', '1.4', '1.5', '1.5.1', '1.5.2',
  '1.5.3', '1.6', '1.6.1', '1.6.2',
  // 2 Fonksiyonlar
  '2.0', '2.1', '2.2', '2.3', '2.3.1', '2.3.2', '2.3.3', '2.3.4', '2.3.5',
  '2.3.6', '2.3.7', '2.3.8', '2.3.9', '2.4', '2.4.1', '2.4.2', '2.4.3',
  '2.4.4', '2.5', '2.5.1', '2.5.2', '2.5.3', '2.5.4', '2.6', '2.7', '2.8',
  '2.9', '2.10',
  // 3 Limit
  '3.0', '3.1', '3.2', '3.3', '3.4',
  // 4 Süreklilik
  '4.0', '4.1',
  // 5 Türev
  '5.1', '5.2', '5.3', '5.3.1', '5.3.2', '5.3.3', '5.3.4', '5.3.5',
  '5.3.6', '5.4', '5.5', '5.6',
  // 6 Uygulamalar
  '6.1', '6.2', '6.3', '6.4', '6.4.1', '6.4.2', '6.4.3', '6.4.4',
  '6.4.5', '6.5', '6.6', '6.6.1', '6.6.2', '6.6.3', '6.6.4',
  // 7 Eğri Çizimleri
  '7.0', '7.1',
];

describe('v2.4 training lessons curriculum', () => {
  it('has exactly 77 lessons in exact curriculum order', () => {
    expect(LESSONS).toHaveLength(77);
    expect(EXPECTED_IDS).toHaveLength(77);
    expect(LESSONS.map((l) => l.id)).toEqual(EXPECTED_IDS);
    expect(LESSONS.map((l) => l.order)).toEqual(
      Array.from({ length: 77 }, (_, i) => i));
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(77);
  });

  it('groups into 7 chapters with audit counts 13/28/5/2/12/15/2', () => {
    expect(LESSON_CHAPTERS.map((c) => c.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(LESSON_CHAPTERS.map((c) => lessonsByChapter(c.n).length))
      .toEqual([13, 28, 5, 2, 12, 15, 2]);
    for (const lesson of LESSONS) {
      expect(lesson.chapter).toBe(Number(lesson.id.split('.')[0]));
      expect(LESSON_BY_ID[lesson.id]).toBe(lesson);
    }
  });

  it('every lesson has TR+AR title/why and 1-3 formulas with notes', () => {
    for (const lesson of LESSONS) {
      expect(lesson.titleTr.trim().length, lesson.id).toBeGreaterThan(2);
      expect(lesson.titleAr.trim().length, lesson.id).toBeGreaterThan(2);
      expect(lesson.whyTr.trim().length, lesson.id).toBeGreaterThan(10);
      expect(lesson.whyAr.trim().length, lesson.id).toBeGreaterThan(10);
      expect(lesson.formulas.length, lesson.id).toBeGreaterThanOrEqual(1);
      expect(lesson.formulas.length, lesson.id).toBeLessThanOrEqual(3);
      for (const formula of lesson.formulas) {
        expect(formula.tex.trim().length, lesson.id).toBeGreaterThan(3);
        expect(formula.noteTr.trim().length, lesson.id).toBeGreaterThan(5);
        expect(formula.noteAr.trim().length, lesson.id).toBeGreaterThan(5);
      }
    }
  });

  it('every formula parses in KaTeX (throwOnError)', () => {
    for (const lesson of LESSONS) {
      for (const formula of lesson.formulas) {
        expect(
          () => katex.renderToString(formula.tex, {
            throwOnError: true, trust: false, strict: 'ignore',
          }),
          `${lesson.id}: ${formula.tex}`,
        ).not.toThrow();
      }
    }
  });

  it('all mapped rule/problem/topic ids exist', () => {
    expect(invalidMappings()).toEqual([]);
    const ruleIds = new Set(RULES.map((r) => r.id));
    const problemIds = new Set(PROBLEMS.map((p) => p.id));
    const topicIds = new Set(TOPICS.map((t) => t.id));
    for (const lesson of LESSONS) {
      for (const id of lesson.ruleIds) expect(ruleIds.has(id), id).toBe(true);
      for (const id of lesson.problemIds) {
        expect(problemIds.has(id), id).toBe(true);
      }
      if (lesson.topicId !== null) {
        expect(topicIds.has(lesson.topicId), lesson.topicId).toBe(true);
      }
    }
  });

  it('maps every MAT111 bank problem exactly once, no MAT112 problems', () => {
    const mapped = LESSONS.flatMap((l) => l.problemIds);
    const mat1 = PROBLEMS.filter((p) => p.course === 'mat1').map((p) => p.id);
    expect(mapped).toHaveLength(mat1.length);
    expect(new Set(mapped).size).toBe(mapped.length);
    expect([...mapped].sort()).toEqual([...mat1].sort());
  });

  it('maps each MAT111 chain rule at most once; integral rules stay gated', () => {
    const mapped = LESSONS.flatMap((l) => l.ruleIds);
    expect(new Set(mapped).size).toBe(mapped.length);
    // 22 of 31 rules are MAT111; the 9 integral rules belong behind
    // the Math-2 gate and must not appear in MAT111 lessons.
    expect(mapped).toHaveLength(22);
    expect(mapped.some((id) => id.startsWith('int-'))).toBe(false);
    expect(mapped).not.toContain('ftc');
    expect(mapped).not.toContain('improper-p');
  });

  it('coverage is derived honestly from mappings', () => {
    for (const lesson of LESSONS) {
      const expected = lesson.ruleIds.length > 0 && lesson.problemIds.length > 0
        ? 'full'
        : lesson.ruleIds.length > 0 || lesson.problemIds.length > 0
          ? 'partial'
          : 'teach-only';
      expect(coverageOf(lesson), lesson.id).toBe(expected);
    }
    const stats = coverageStats();
    expect(stats.total).toBe(77);
    expect(stats.full + stats.partial + stats.teachOnly).toBe(77);
    expect(stats.mappedProblems).toBe(90);
    expect(stats.mappedRules).toBe(22);
  });

  it('lessonProgress: rules first, then topic accuracy, else none', () => {
    const withRules = LESSON_BY_ID['5.3.3'];
    const empty = lessonProgress(withRules!, {}, {});
    expect(empty.source).toBe('rules');
    expect(empty.fraction).toBe(0);
    expect(empty.rulesTotal).toBe(1);

    const noRules = LESSON_BY_ID['1.1'];
    expect(lessonProgress(noRules!, {}, {}).source).toBe('none');
    const topic = lessonProgress(
      noRules!, { preliminaries: { seen: 10, correct: 7 } }, {});
    expect(topic.source).toBe('topic');
    expect(topic.fraction).toBeCloseTo(0.7);
    expect(topic.topicSeen).toBe(10);
  });
});
