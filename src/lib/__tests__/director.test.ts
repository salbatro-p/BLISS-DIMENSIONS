import { describe, expect, it } from 'vitest';
import {
  GLOBAL_GRACE_SEC, SITE_RADIUS_M, directorResolved, directorTick,
  freshDirector, pickEncounterType, siteTrigger,
  type DirectorState,
} from '../director';
import {
  AUTHORED_SITES, encounterSites, freshLedger,
  type EncounterLedger,
} from '../encounters';
import {
  CHALLENGES, CHALLENGE_FOR_ENCOUNTER, challengeDifficulty,
  planChallenge,
} from '../challenges';
import {
  TUTORIAL_STEPS, advanceTutorial, ensureTutorial, freshTutorial,
  skipTutorial,
} from '../tutorial';
import {
  COMPANION_ABILITIES, canUsePartnerSkill, chargePartner,
  companionEncounterHelp, freshPartner, spendPartnerSkill,
  type PartnerState,
} from '../companions';

const SAFE = [{ x: 0, z: 0, radius: 12 }];

/** Simulate walking at 5.1 m/s in 0.25s ticks, resolving encounters. */
function simulateWalk(seconds: number, opts: {
  idle?: boolean; safe?: boolean; night?: boolean;
  ledger?: EncounterLedger;
} = {}) {
  let state: DirectorState = freshDirector(42);
  const ledger = opts.ledger ?? freshLedger();
  const beats: { at: number; kind: string; typeId?: string }[] = [];
  let x = 100; // outside the safe plaza
  let nowMs = 1_000_000;
  for (let t = 0; t < seconds; t += 0.25) {
    nowMs += 250;
    const movedM = opts.idle ? 0 : 5.1 * 0.25;
    x += movedM;
    const result = directorTick(state, {
      dtSec: 0.25, movedM,
      x: opts.safe ? 0 : x, z: opts.safe ? 0 : 40,
      isNight: opts.night ?? false, raining: false,
      safeZones: SAFE, suppressed: false, ledger, nowMs,
    });
    state = result.state;
    if (result.event) {
      beats.push({
        at: t, kind: result.event.kind,
        ...(result.event.kind === 'encounter'
          ? { typeId: result.event.typeId } : {}),
      });
      if (result.event.kind === 'encounter') {
        ledger.lastAt[result.event.typeId] = nowMs;
        state = directorResolved(state, true);
      }
    }
  }
  return { beats, state };
}

describe('director pacing simulation (AUDIT Bug 2)', () => {
  it('a beat lands at least every 60s while moving', () => {
    const { beats } = simulateWalk(900);
    expect(beats.length).toBeGreaterThan(15);
    let prev = 0;
    for (const beat of beats) {
      expect(beat.at - prev).toBeLessThanOrEqual(60);
      prev = beat.at;
    }
  });

  it('full encounters every 120-180s of travel, never pile-ups', () => {
    const { beats } = simulateWalk(1200);
    const encounters = beats.filter((b) => b.kind === 'encounter');
    expect(encounters.length).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < encounters.length; i++) {
      const gap = (encounters[i]?.at ?? 0) - (encounters[i - 1]?.at ?? 0);
      expect(gap).toBeGreaterThanOrEqual(GLOBAL_GRACE_SEC);
      expect(gap).toBeGreaterThanOrEqual(115);
      expect(gap).toBeLessThanOrEqual(185);
    }
    // No-repeat of the previous type.
    for (let i = 1; i < encounters.length; i++) {
      expect(encounters[i]?.typeId).not.toBe(encounters[i - 1]?.typeId);
    }
    // Micro-beats exist between encounters (not overlay-only).
    expect(beats.some((b) => b.kind === 'micro')).toBe(true);
  });

  it('nothing fires while idle, however long', () => {
    const { beats } = simulateWalk(600, { idle: true });
    expect(beats).toEqual([]);
  });

  it('safe zones never ambush (micro-beats only)', () => {
    const { beats } = simulateWalk(600, { safe: true });
    expect(beats.length).toBeGreaterThan(0);
    expect(beats.every((b) => b.kind === 'micro')).toBe(true);
  });

  it('cooldown-blocked types re-roll instead of stalling', () => {
    // Bandits on cooldown: the walk must still produce encounters
    // of other types on schedule (the old director stalled here).
    const ledger = freshLedger();
    ledger.lastAt['bandit-ambush'] = 1_000_000;
    const { beats } = simulateWalk(600, { ledger });
    const encounters = beats.filter((b) => b.kind === 'encounter');
    expect(encounters.length).toBeGreaterThanOrEqual(2);
    expect(encounters[0]?.typeId).not.toBe('bandit-ambush');
  });

  it('walking pool covers all 16 types over many rolls', () => {
    const seen = new Set<string>();
    for (let count = 0; count < 400; count++) {
      const id = pickEncounterType(
        { seed: 7, count, lastType: null, failStreak: 0 },
        { isNight: count % 2 === 0, raining: count % 3 === 0, nearBase: false },
        freshLedger(), 5_000_000);
      if (id) seen.add(id);
    }
    expect(seen.size).toBe(16);
  });

  it('pity: after 2 failures the next encounter is gentle', () => {
    for (let count = 0; count < 60; count++) {
      const id = pickEncounterType(
        { seed: 9, count, lastType: null, failStreak: 2 },
        { isNight: false, raining: false, nearBase: false },
        freshLedger(), 5_000_000);
      expect(['merchant-caravan', 'shrine-echoes', 'festival-lanterns',
        'lost-traveler', 'wandering-sage']).toContain(id);
    }
  });

  it('sites: authored anchor 15-25m from spawn, radius 10-12m', () => {
    const anchor = AUTHORED_SITES[0] as typeof AUTHORED_SITES[number];
    const dist = Math.hypot(anchor.x - 0, anchor.z - 9);
    expect(dist).toBeGreaterThanOrEqual(15);
    expect(dist).toBeLessThanOrEqual(25);
    expect(SITE_RADIUS_M).toBeGreaterThanOrEqual(10);
    expect(SITE_RADIUS_M).toBeLessThanOrEqual(12);
    const sites = encounterSites();
    expect(sites.length).toBe(28);
    expect(new Set(sites.map((s) => s.typeId)).size).toBe(16);
  });

  it('site trigger fires on entry only, re-arms after leaving', () => {
    const sites = encounterSites();
    const anchor = sites[0] as typeof sites[number];
    let state = freshDirector(1);
    const first = siteTrigger(state, sites, anchor.x, anchor.z,
      SAFE, freshLedger(), 10_000_000);
    expect(first.site?.id).toBe(anchor.id);
    state = { ...state, insideSites: first.insideSites };
    const still = siteTrigger(state, sites, anchor.x, anchor.z,
      SAFE, freshLedger(), 10_001_000);
    expect(still.site).toBeNull();
    const left = siteTrigger(state, sites, 300, 300,
      SAFE, freshLedger(), 10_002_000);
    state = { ...state, insideSites: left.insideSites };
    const again = siteTrigger(state, sites, anchor.x, anchor.z,
      SAFE, freshLedger(), 10_003_000);
    expect(again.site?.id).toBe(anchor.id);
  });
});

describe('challenge variety', () => {
  it('all 10 challenge kinds are reachable from encounter types', () => {
    const kinds = new Set(Object.values(CHALLENGE_FOR_ENCOUNTER));
    expect(kinds.size).toBe(10);
    for (const kind of kinds) {
      const def = CHALLENGES[kind];
      expect(def.nameTr.length).toBeGreaterThan(2);
      expect(def.nameAr.length).toBeGreaterThan(2);
      expect(def.telegraphTr.length).toBeGreaterThan(5);
      expect(def.objectiveAr.length).toBeGreaterThan(5);
    }
  });

  it('plans scale checkpoints/timer with difficulty', () => {
    const easy = planChallenge('race-checkpoints', 0, 9, Math.PI, 1, 'a');
    const hard = planChallenge('race-checkpoints', 0, 9, Math.PI, 5, 'a');
    expect(hard.checkpoints.length).toBeGreaterThan(easy.checkpoints.length);
    expect(hard.timerSec).toBeLessThan(easy.timerSec);
    expect(challengeDifficulty(0, 0)).toBe(1);
    expect(challengeDifficulty(28, 40)).toBe(5);
    const gather = planChallenge('gather-fishing', 0, 9, 0, 1, 'b');
    expect(gather.actionAtFinal).toBe(true);
    const shrine = planChallenge('shrine-defense', 0, 9, 0, 1, 'c');
    expect(shrine.holdSec).toBeGreaterThan(0);
  });
});

describe('tutorial chain', () => {
  it('walks the full first-10-minutes sequence then completes', () => {
    let state = ensureTutorial(freshTutorial(), false);
    expect(state.status).toBe('active');
    const seen: string[] = [];
    while (state.status === 'active') {
      seen.push(state.step);
      state = advanceTutorial(state);
    }
    expect(seen).toEqual(TUTORIAL_STEPS);
    expect(state.status).toBe('done');
  });

  it('returning players are not forced; skip persists', () => {
    expect(ensureTutorial(freshTutorial(), true).status).toBe('skipped');
    const active = ensureTutorial(freshTutorial(), false);
    expect(skipTutorial(active).status).toBe('skipped');
    // Resuming an active chain keeps the step.
    const mid = advanceTutorial(advanceTutorial(active));
    expect(ensureTutorial(mid, true)).toEqual(mid);
  });
});

describe('companions', () => {
  it('every job has a visible ability + partner skill, TR+AR', () => {
    for (const ability of Object.values(COMPANION_ABILITIES)) {
      expect(ability.descTr.length).toBeGreaterThan(5);
      expect(ability.descAr.length).toBeGreaterThan(5);
      expect(ability.skillTr.length).toBeGreaterThan(5);
      expect(ability.skillAr.length).toBeGreaterThan(5);
    }
    expect(Object.keys(COMPANION_ABILITIES)).toHaveLength(6);
  });

  it('partner skill charges only on correct production', () => {
    let partner: PartnerState = { ...freshPartner(), activeId: 'ember-cub' };
    partner = chargePartner(partner, false);
    expect(partner.charge).toBe(0);
    partner = chargePartner(partner, true);
    partner = chargePartner(partner, true);
    expect(canUsePartnerSkill(partner)).toBe(false);
    partner = chargePartner(partner, true);
    expect(canUsePartnerSkill(partner)).toBe(true);
    const spent = spendPartnerSkill(partner);
    expect(spent?.charge).toBe(0);
    expect(spendPartnerSkill(spent as typeof partner)).toBeNull();
  });

  it('guard intercepts, scout warns, nobody answers', () => {
    expect(companionEncounterHelp('guard').intercepts).toBe(true);
    expect(companionEncounterHelp('scout').warns).toBe(true);
    expect(companionEncounterHelp(null).intercepts).toBe(false);
  });
});

describe('territory legality v2.6 (sites + checkpoints)', () => {
  const ctx0 = {
    passed: 0, hasShip: false, seaGateOpen: false, gateEarned: false,
  };
  it('locked sites never trigger from inside the ring', async () => {
    const { canTravelTo } = await import('../rings');
    const sites = encounterSites();
    const locked = sites.filter(
      (s) => !canTravelTo(s.x, s.z, ctx0));
    expect(locked.length).toBeGreaterThan(0);
    for (const site of locked.slice(0, 6)) {
      // Stand 8m from centre (inside 11m trigger radius).
      const r = siteTrigger(freshDirector(1), sites,
        site.x - 8, site.z, [], freshLedger(), 10_000_000,
        (s) => canTravelTo(s.x, s.z, ctx0));
      expect(r.site?.id).not.toBe(site.id);
    }
  });
  it('challenge checkpoints all legal heading out of the ring', async () => {
    const { canTravelTo } = await import('../rings');
    for (const kind of ['race-checkpoints', 'bandit-chase',
      'predator-escape', 'gather-fishing'] as const) {
      const plan = planChallenge(kind, -28, -28,
        Math.atan2(-1, -1), 3, 'wall', ctx0);
      for (const cp of plan.checkpoints) {
        expect(canTravelTo(cp.x, cp.z, ctx0)).toBe(true);
      }
    }
  });
});
