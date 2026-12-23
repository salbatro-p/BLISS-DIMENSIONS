import { describe, expect, it } from 'vitest';
import { isolateRuns } from '../bidi';

describe('bidi isolation of plain-text math (AUDIT Bug 3B)', () => {
  it('isolates Latin math runs inside Arabic sentences', () => {
    const runs = isolateRuns('احسب f(3) عندما x=3 ثم [a,b]');
    const ltr = runs.filter((r) => r.ltr).map((r) => r.text);
    expect(ltr).toContain('f(3)');
    expect(ltr).toContain('x=3');
    expect(ltr).toContain('[a,b]');
    expect(runs.map((r) => r.text).join(''))
      .toBe('احسب f(3) عندما x=3 ثم [a,b]');
  });

  it('keeps trailing sentence punctuation outside the run', () => {
    const runs = isolateRuns('النتيجة 28/31.');
    expect(runs.filter((r) => r.ltr).map((r) => r.text))
      .toEqual(['28/31']);
    expect(runs.map((r) => r.text).join('')).toBe('النتيجة 28/31.');
  });

  it('pure Arabic stays one non-LTR run', () => {
    expect(isolateRuns('احسب النهاية')).toEqual([
      { text: 'احسب النهاية', ltr: false },
    ]);
  });
});
