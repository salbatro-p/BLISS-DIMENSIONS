import { describe, expect, it } from 'vitest';
import {
  checkAntiderivative,
  checkExpression,
  checkNumeric,
  checkPlusC,
  hasAbsLog,
} from '../verifier';

describe('checkExpression equivalence (sampling, not string match)', () => {
  const good: [string, string][] = [
    ['3*x^2+2', '2+3*x^2'],
    ['(x+1)^2', 'x^2+2*x+1'],
    ['2*(x-3)', '2*x-6'],
    ['sin(x)^2+cos(x)^2', '1'],
    ['e^(2*x)', '(e^x)^2'],
    ['ln(x^2)', '2*ln(abs(x))'],
    ['x/2+x/2', 'x'],
    ['sqrt(x^2)', 'abs(x)'],
    ['1/(1/x)', 'x'],
    ['tan(x)', 'sin(x)/cos(x)'],
    ['2x+1', '2*x+1'],
    ['x^3-x', 'x*(x-1)*(x+1)'],
  ];
  it.each(good)('accepts %s ≡ %s', (user, correct) => {
    expect(checkExpression(user, correct).ok).toBe(true);
  });

  const bad: [string, string][] = [
    ['3*x^2+2', '3*x^2-2'],
    ['(x+1)^2', 'x^2+1'],
    ['sin(x)', 'cos(x)'],
    ['ln(x)', 'ln(abs(x))'],
    ['x^2', 'x^3'],
    ['1/x', 'x'],
    ['e^x', 'e^(2*x)'],
    ['sqrt(x)', 'x'],
    ['2*x', 'x'],
    ['abs(x)', 'x'],
  ];
  it.each(bad)('rejects %s ≢ %s', (user, correct) => {
    expect(checkExpression(user, correct).ok).toBe(false);
  });
});

describe('malformed / fuzz inputs never throw and are rejected', () => {
  const fuzz = ['', '   ', '(((x', 'x^^2', '1/0', 'x+', '()', 'sin(', 'y+1', 'foo(x)', 'x=2', '2**x', 'ln()', 'x^', '////'];
  it.each(fuzz)('rejects %j as expression', (input) => {
    expect(() => checkExpression(input, 'x')).not.toThrow();
    expect(checkExpression(input, 'x').ok).toBe(false);
  });
  it.each(fuzz)('rejects %j as antiderivative', (input) => {
    expect(checkAntiderivative(input, 'x^2/2+C', false).ok).toBe(false);
  });
});

describe('+C anti-cheat (AST level)', () => {
  const good = ['x^2/2+C', 'C+x^2/2', '(x^2)/2 + C', 'ln(abs(x))+C', 'sin(x)+C', '-cos(x)+C'];
  it.each(good)('accepts %s', (input) => {
    expect(checkPlusC(input).ok).toBe(true);
  });
  const bad: [string, string][] = [
    ['x^2/2', 'missing-plus-c'],
    ['ln(abs(x))', 'missing-plus-c'],
    ['x^2+0*C', 'c-not-constant'],
    ['x^2+C*x', 'c-not-constant'],
    ['x^2+2*C', 'c-not-constant'],
    ['x^2-C', 'c-not-constant'],
    ['x^2+C+C', 'c-not-constant'],
    ['sin(C)+x', 'c-not-constant'],
    ['x^2+C^2', 'c-not-constant'],
    ['(x+C)^2', 'c-not-constant'],
    ['x^2+C/2', 'c-not-constant'],
  ];
  it.each(bad)('rejects %s with %s', (input, reason) => {
    const v = checkPlusC(input);
    expect(v.ok).toBe(false);
    expect(v.reason).toBe(reason);
  });
});

describe('ln|x| domain check', () => {
  it('detects ln(abs(x))', () => expect(hasAbsLog('ln(abs(x))+C')).toBe(true));
  it('detects nested abs', () => expect(hasAbsLog('2*ln(abs(x+3))+C')).toBe(true));
  it('bare ln(x) has no abs-log', () => expect(hasAbsLog('ln(x)+C')).toBe(false));
  it('rejects ln(x)+C when ln|x| required', () => {
    const v = checkAntiderivative('ln(x)+C', 'ln(abs(x))+C', true);
    expect(v.ok).toBe(false);
    expect(v.reason).toBe('missing-abs-log');
  });
  it('accepts ln(abs(x))+C for ∫1/x', () => {
    expect(checkAntiderivative('ln(abs(x))+C', 'ln(abs(x))+C', true).ok).toBe(true);
  });
  it('accepts equivalent -ln(abs(1/x))+C', () => {
    expect(checkAntiderivative('-ln(abs(1/x))+C', 'ln(abs(x))+C', true).ok).toBe(true);
  });
});

describe('antiderivative derivative-sampling check', () => {
  const good: [string, string][] = [
    ['x^3/3+C', 'x^3/3+C'],
    ['(x^3)/3 + 5 + C', 'x^3/3+C'], // extra numeric constant is fine
    ['-cos(x)+C', '-cos(x)+C'],
    ['e^(2*x)/2+C', 'e^(2*x)/2+C'],
    ['arctan(x)+C', 'atan(x)+C'],
  ];
  it.each(good)('accepts %s', (user, correct) => {
    expect(checkAntiderivative(user, correct, false).ok).toBe(true);
  });
  const bad: [string, string][] = [
    ['x^2+C', 'x^3/3+C'],
    ['cos(x)+C', '-cos(x)+C'],
    ['e^(2*x)+C', 'e^(2*x)/2+C'],
    ['x^3/3', 'x^3/3+C'],
    ['x^3/3+0*C', 'x^3/3+C'],
  ];
  it.each(bad)('rejects %s vs %s', (user, correct) => {
    expect(checkAntiderivative(user, correct, false).ok).toBe(false);
  });
});

describe('checkNumeric', () => {
  it('accepts exact', () => expect(checkNumeric('2', 2, 1e-6).ok).toBe(true));
  it('accepts fraction form', () => expect(checkNumeric('1/2', 0.5, 1e-6).ok).toBe(true));
  it('accepts sqrt form', () => expect(checkNumeric('sqrt(2)', Math.SQRT2, 1e-6).ok).toBe(true));
  it('accepts pi form', () => expect(checkNumeric('pi/2', Math.PI / 2, 1e-6).ok).toBe(true));
  it('rejects wrong value', () => expect(checkNumeric('3', 2, 1e-6).ok).toBe(false));
  it('rejects expression in x', () => expect(checkNumeric('x+1', 2, 1e-6).ok).toBe(false));
  it('rejects 1/0', () => expect(checkNumeric('1/0', 0, 1e-6).ok).toBe(false));
  it('respects tolerance', () => expect(checkNumeric('0.333', 1 / 3, 0.01).ok).toBe(true));
});
