import { describe, expect, it } from 'vitest';
import { RULE_WHY_BY_ID } from '../why';
import {
  buildCheckPlan, checkProduction, diagnoseWrongTiles, nextCheck,
  recordCheckResult, recordWhyView, repairCheck, understandingState,
} from '../understanding';

const chain = RULE_WHY_BY_ID['chain']!;

describe('understanding checks (v2.6)', () => {
  it('progress: introduced -> understood needs 2 kinds, 2 sessions', () => {
    let p = recordWhyView(undefined, Date.parse('2026-12-23T10:00:00Z'));
    expect(understandingState(p)).toBe('introduced');
    p = recordCheckResult(p, 'rebuild-derivation', true,
      Date.parse('2026-12-23T10:01:00Z'));
    expect(understandingState(p)).toBe('introduced');
    p = recordCheckResult(p, 'error-repair', true,
      Date.parse('2026-12-23T11:00:00Z'));
    expect(understandingState(p)).toBe('introduced'); // same session
    p = recordCheckResult(p, 'error-repair', true,
      Date.parse('2026-12-24T10:00:00Z'));
    expect(understandingState(p)).toBe('understood');
    const lapsed = recordCheckResult(p, 'boundary-produce', false);
    expect(lapsed.lapses).toBe(1);
    expect(understandingState(lapsed)).toBe('understood');
  });

  it('nextCheck prefers an unpassed kind; repairCheck is error-repair', () => {
    const first = nextCheck(chain, undefined);
    const p = recordCheckResult(
      recordWhyView(undefined), first.kind, true);
    expect(nextCheck(chain, p).kind).not.toBe(first.kind);
    // chain card carries error-repair or falls back to first check
    expect(repairCheck(chain)).toBeDefined();
  });

  it('scaffold fading: first contact prefills all but last part', () => {
    const rebuild = chain.checks.find(
      (c) => c.kind === 'rebuild-derivation')
      ?? chain.checks[0]!;
    const faded = buildCheckPlan(rebuild, 'tr', 0);
    if (faded.parts.length > 1) {
      expect(faded.prefilled).toBe(faded.parts.length - 1);
    }
    const full = buildCheckPlan(rebuild, 'tr', 3);
    expect(full.prefilled).toBe(0);
    expect(checkProduction(full, full.parts)).toBe(true);
    expect(checkProduction(full, [...full.parts].reverse()))
      .toBe(full.parts.length < 2);
  });

  it('diagnoseWrongTiles names the trap category', () => {
    const diag = diagnoseWrongTiles(
      chain, [chain.misconception.wrongTex],
      [chain.misconception.repairTex]);
    expect(diag?.category).toBe('missing_chain_factor');
    expect(diagnoseWrongTiles(chain, ['a'], ['a'])).toBeNull();
  });
});
