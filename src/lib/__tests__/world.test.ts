import { describe, expect, it } from 'vitest';
import { freshRuleProgress, isMastered, type RuleProgress } from '../chain';
import { RULES } from '../rules';
import {
  FRESH_CHAIN, PersistedSchema, migratePersisted, useGame,
} from '../store';
import {
  BUILDINGS, CREATURES, DAY_MS, applyProduction, canCraft, claimQuest,
  collectCreatureWork, craftBuilding, creatureAlbum, creatureVitality,
  districtStates, dueQueue, ensureDailyQuests, familyProgress, freshWorld,
  generateDailyQuests, gradeForCast, heroPower, isoWeek, isProductionEvent,
  materialYield, nightCheck, placeBuilding, retrievability, reviewFsrs,
  scheduleCast, seedFsrs, storyState, syncCreatures, syncStory,
  upgradeBuilding, weeklyEvent, worldFromProgress, type WorldState,
} from '../world';

const NOW = Date.parse('2026-12-22T12:00:00Z');
const TODAY = '2026-12-22';

const prog = (over: Partial<RuleProgress> = {}): RuleProgress => ({
  ...freshRuleProgress(NOW), dueAt: NOW + DAY_MS, ...over,
});
const mastered = (): RuleProgress => prog({
  scaffold: 3, correctSessions: ['2026-12-20', '2026-12-21', '2026-12-22'],
  casts: 9, correctCasts: 9, mechanics: ['arena', 'rhythm', 'swipe'],
  nearMiss: true, condition: true, intervalDays: 6,
});
/** masteryFraction 0.2 (near-miss part only). */
const frac02 = (): RuleProgress => prog({ nearMiss: true, casts: 1, correctCasts: 1 });
/** masteryFraction 0.4 (near-miss + condition). */
const frac04 = (): RuleProgress => prog({
  nearMiss: true, condition: true, casts: 2, correctCasts: 2,
});
function familyMap(family: string, make: () => RuleProgress) {
  const out: Record<string, RuleProgress> = {};
  for (const r of RULES.filter((x) => x.family === family)) out[r.id] = make();
  return out;
}

describe('creatures: capture / evolve / hybrid', () => {
  it('one species per family, TR+AR stage names', () => {
    expect(CREATURES).toHaveLength(6);
    for (const c of CREATURES) {
      expect(c.stageNamesTr).toHaveLength(3);
      expect(c.stageNamesAr.every((n) => n.length > 0)).toBe(true);
    }
  });
  it('captures only at the mastery-progress threshold', () => {
    const below = syncCreatures(freshWorld(), { power: frac02() }, NOW);
    expect(below.world.creatures['ember-cub']).toBeUndefined();
    const at = syncCreatures(freshWorld(), familyMap('power', frac02), NOW);
    expect(at.world.creatures['ember-cub']?.stage).toBe(1);
    expect(at.events).toContainEqual({ type: 'captured', speciesId: 'ember-cub' });
    // idempotent: syncing again emits nothing
    const again = syncCreatures(at.world, familyMap('power', frac02), NOW);
    expect(again.events).toEqual([]);
  });
  it('evolves at stage thresholds and never devolves', () => {
    let w = syncCreatures(freshWorld(), familyMap('power', frac04), NOW).world;
    expect(w.creatures['ember-cub']?.stage).toBe(2);
    const ids = RULES.filter((r) => r.family === 'power').map((r) => r.id);
    const strong: Record<string, RuleProgress> = {
      [ids[0] as string]: mastered(), [ids[1] as string]: mastered(),
      [ids[2] as string]: frac04(), [ids[3] as string]: frac04(),
    };
    expect(familyProgress(strong, 'power', NOW).avg).toBeCloseTo(0.7);
    const up = syncCreatures(w, strong, NOW);
    expect(up.world.creatures['ember-cub']?.stage).toBe(3);
    expect(up.events).toContainEqual(
      { type: 'evolved', speciesId: 'ember-cub', stage: 3 });
    w = syncCreatures(up.world, {}, NOW).world; // progress wiped: no devolve
    expect(w.creatures['ember-cub']?.stage).toBe(3);
  });
  it('hybrid needs both rules mastered AND both parents captured', () => {
    const progress = {
      ...familyMap('trig', frac04), ...familyMap('structure', frac04),
      sin: mastered(), chain: mastered(),
    };
    expect(isMastered(progress.sin)).toBe(true);
    const { world, events } = syncCreatures(freshWorld(), progress, NOW);
    expect(world.hybrids).toContain('storm-serpent');
    expect(events).toContainEqual({ type: 'hybrid', hybridId: 'storm-serpent' });
    const noMastery = syncCreatures(freshWorld(), {
      ...familyMap('trig', frac04), ...familyMap('structure', frac04),
    }, NOW);
    expect(noMastery.world.hybrids).toEqual([]);
  });
});

describe('creatures: gentle decay + work-at-base', () => {
  const overdue = (days: number) => prog({ dueAt: NOW - days * DAY_MS, casts: 3, correctCasts: 2 });
  it('awake -> drowsy -> sleeping -> weakened as reviews lapse', () => {
    expect(creatureVitality(familyMap('power', () => prog()), 'power', NOW).state)
      .toBe('awake');
    expect(creatureVitality({ power: overdue(1) }, 'power', NOW).state)
      .toBe('drowsy');
    expect(creatureVitality({ power: overdue(3) }, 'power', NOW).state)
      .toBe('sleeping');
    const weak = creatureVitality({ power: overdue(6) }, 'power', NOW);
    expect(weak.state).toBe('weakened');
    expect(weak.workMultiplier).toBe(0);
    // recoverable: feeding the review wakes it instantly
    expect(creatureVitality({ power: prog() }, 'power', NOW).vitality).toBe(1);
  });
  it('work yields insight once/day only while fed, never materials', () => {
    const progress = familyMap('power', frac04);
    const w = syncCreatures(freshWorld(), progress, NOW).world;
    const first = collectCreatureWork(w, progress, TODAY, NOW);
    expect(first.insight).toBe(8); // stage 2 * 4, awake
    expect(first.world.materials).toEqual(w.materials);
    expect(collectCreatureWork(first.world, progress, TODAY, NOW).insight).toBe(0);
    const sleeping = { ...progress, power: overdue(3) };
    expect(collectCreatureWork(w, sleeping, TODAY, NOW).insight).toBe(0);
  });
});

describe('materials: ONLY from correct production events', () => {
  it('wrong, recognition, teach and draft casts earn nothing', () => {
    const w = freshWorld();
    for (const ctx of [
      { ruleId: 'sin', correct: false, scaffoldBefore: 2 },
      { ruleId: 'sin', correct: true, scaffoldBefore: 0 },
      { ruleId: 'sin', correct: true, scaffoldBefore: 2, mechanic: 'campfire' },
      { ruleId: 'sin', correct: true, scaffoldBefore: 2, mechanic: 'draft' },
    ]) {
      const r = applyProduction(w, { ...ctx, today: TODAY, now: NOW });
      expect(r.gained).toEqual({});
      expect(r.world).toBe(w);
    }
    expect(isProductionEvent(true, 1)).toBe(true);
    expect(isProductionEvent(true, 0)).toBe(false);
  });
  it('production yields the family material, deterministically, with variable bonus', () => {
    const a = materialYield('sin', TODAY, 0);
    expect(materialYield('sin', TODAY, 0)).toEqual(a);
    expect(a.pearl).toBeGreaterThanOrEqual(1);
    let stars = 0; let doubles = 0; let total = 0;
    for (let i = 0; i < 400; i++) {
      const y = materialYield('power', TODAY, i);
      total += y.ember ?? 0;
      if (y.star) stars += 1;
      if ((y.ember ?? 0) === 2) doubles += 1;
    }
    expect(stars).toBeGreaterThan(0); // rare drop exists
    expect(doubles).toBeGreaterThan(0); // variable bonus exists
    expect(total).toBeGreaterThanOrEqual(400);
    const r = applyProduction(freshWorld(), {
      ruleId: 'power', correct: true, scaffoldBefore: 2, today: TODAY, now: NOW,
    });
    expect(r.world.materials.ember).toBeGreaterThanOrEqual(1);
    expect(r.world.productionCount).toBe(1);
  });
});

describe('crafting / base tree + placements', () => {
  const rich = (): WorldState => ({
    ...freshWorld(),
    materials: { ember: 99, pearl: 99, crystal: 99, iron: 99, rune: 99, amber: 99, star: 9 },
  });
  it('tree order campfire -> station -> house -> museum -> gate is enforced', () => {
    let w = rich();
    expect(canCraft(w, 'house')).toBe(false);
    for (const b of BUILDINGS) {
      const r = craftBuilding(w, b.id, NOW);
      expect(r.ok).toBe(true);
      w = r.world;
    }
    expect(Object.keys(w.buildings)).toHaveLength(5);
    expect(craftBuilding(w, 'campfire', NOW).ok).toBe(false); // already built
  });
  it('costs are spent; insufficient materials block crafting', () => {
    const poor: WorldState = {
      ...freshWorld(),
      materials: { ...freshWorld().materials, ember: 2 },
    };
    expect(craftBuilding(poor, 'campfire', NOW).ok).toBe(false);
    const exact: WorldState = {
      ...freshWorld(),
      materials: { ...freshWorld().materials, ember: 3 },
    };
    const r = craftBuilding(exact, 'campfire', NOW);
    expect(r.ok).toBe(true);
    expect(r.world.materials.ember).toBe(0);
  });
  it('upgrades scale cost and cap at level 3', () => {
    let w = craftBuilding(rich(), 'campfire', NOW).world;
    const before = w.materials.ember;
    w = upgradeBuilding(w, 'campfire').world;
    expect(w.buildings.campfire?.level).toBe(2);
    expect(before - w.materials.ember).toBe(5); // ceil(3*1*1.5)
    w = upgradeBuilding(w, 'campfire').world;
    expect(w.buildings.campfire?.level).toBe(3);
    expect(upgradeBuilding(w, 'campfire').ok).toBe(false);
  });
  it('placements validate bounds, rotation and overlap', () => {
    let w = craftBuilding(rich(), 'campfire', NOW, { x: 0, z: 0, rot: 0 }).world;
    w = craftBuilding(w, 'station', NOW).world;
    expect(placeBuilding(w, 'station', { x: 0, z: 0, rot: 0 }).ok).toBe(false);
    expect(placeBuilding(w, 'station', { x: 99, z: 0, rot: 0 }).ok).toBe(false);
    const ok = placeBuilding(w, 'station', { x: 2, z: -1, rot: 3 });
    expect(ok.ok).toBe(true);
    expect(ok.world.buildings.station?.placement).toEqual({ x: 2, z: -1, rot: 3 });
    expect(placeBuilding(w, 'house', { x: 1, z: 1, rot: 0 }).ok).toBe(false);
  });
});

describe('quests / events / story / districts / night', () => {
  it('daily quests are deterministic and production-only', () => {
    const progress = { sin: prog({ dueAt: NOW - DAY_MS, lapses: 2 }) };
    const a = generateDailyQuests(TODAY, progress, NOW);
    const b = generateDailyQuests(TODAY, progress, NOW);
    expect(a).toEqual(b);
    expect(a).toHaveLength(3);
    expect(a.map((q) => q.kind)).toContain('review-due');
    for (const q of a) {
      expect(['produce', 'expedition', 'review-due', 'near-miss', 'condition'])
        .toContain(q.kind);
      expect(q.titleTr.length).toBeGreaterThan(0);
      expect(q.titleAr.length).toBeGreaterThan(0);
      expect(q.descTr).not.toContain('#'); // grammar fully expanded
      expect(q.descAr).not.toContain('#');
      expect(q.rewardInsight).toBeGreaterThan(0);
    }
    const other = generateDailyQuests('2026-12-23', progress, NOW);
    expect(other.map((q) => q.id)).not.toEqual(a.map((q) => q.id));
  });
  it('quest progress comes from production; claim pays insight once', () => {
    let w = ensureDailyQuests(freshWorld(), TODAY, {}, NOW);
    const produce = w.quests.list.find((q) => q.kind === 'produce');
    expect(produce).toBeDefined();
    const famRule = RULES.find((r) => r.family === produce?.family);
    for (let i = 0; i < (produce?.target ?? 0); i++) {
      w = applyProduction(w, {
        ruleId: famRule?.id ?? 'power', correct: true, scaffoldBefore: 2,
        today: TODAY, now: NOW,
      }).world;
    }
    // regeneration same day keeps progress
    w = ensureDailyQuests(w, TODAY, {}, NOW);
    const done = w.quests.list.find((q) => q.id === produce?.id);
    expect(done?.progress).toBe(done?.target);
    const claim = claimQuest(w, produce?.id ?? '');
    expect(claim.ok).toBe(true);
    expect(claim.insight).toBe(produce?.rewardInsight);
    expect(claimQuest(claim.world, produce?.id ?? '').ok).toBe(false);
  });
  it('weekly event rotation is deterministic by ISO week', () => {
    expect(isoWeek('2026-12-22')).toBe(52);
    expect(isoWeek('2027-01-01')).toBe(53);
    expect(weeklyEvent(TODAY)).toEqual(weeklyEvent(TODAY));
    const ids = new Set(
      ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']
        .map((d) => weeklyEvent(d).id),
    );
    expect(ids.size).toBe(4); // full rotation over 4 weeks
  });
  it('story unlocks sequentially with a cliffhanger teaser', () => {
    const fresh = storyState(freshWorld(), {});
    expect(fresh.unlocked.map((c) => c.id)).toEqual(['awakening']);
    expect(fresh.cliffhanger?.id).toBe('first-companion');
    expect(fresh.cliffhanger?.teaserTr.length).toBeGreaterThan(0);
    const w = syncCreatures(freshWorld(), familyMap('power', frac04), NOW).world;
    const synced = syncStory(w, familyMap('power', frac04));
    expect(synced.world.story.unlockedChapters)
      .toEqual(expect.arrayContaining(['awakening', 'first-companion']));
    expect(storyState(synced.world, {}).cliffhanger?.id).toBe('first-home');
  });
  it('district mystery: unknown -> silhouette -> revealed, gates sequential', () => {
    const fresh = districtStates({}, NOW);
    expect(fresh[0]?.mystery).toBe('silhouette');
    expect(fresh[0]?.unlocked).toBe(true);
    expect(fresh[1]?.mystery).toBe('unknown');
    expect(fresh[1]?.unlocked).toBe(false);
    const powerDone: Record<string, RuleProgress> = {};
    for (const r of RULES.filter((x) => x.district === 'power-plains')) {
      powerDone[r.id] = prog({ correctCasts: 1, casts: 1 });
    }
    const after = districtStates(powerDone, NOW);
    expect(after[0]?.mystery).toBe('revealed');
    expect(after[0]?.gateOpen).toBe(true);
    expect(after[1]?.mystery).toBe('silhouette');
    expect(after[1]?.unlocked).toBe(true);
    expect(after[2]?.unlocked).toBe(false);
  });
  it('night check: reviewed due rules = safe, else uneasy/danger', () => {
    const w = freshWorld();
    expect(nightCheck({}, w, TODAY, NOW).safe).toBe(true);
    const oneDue = { sin: prog({ dueAt: NOW - 1000, lapses: 1 }) };
    expect(nightCheck(oneDue, w, TODAY, NOW).threat).toBe('uneasy');
    const reviewed = {
      sin: prog({ dueAt: NOW - 1000, correctSessions: [TODAY] }),
    };
    expect(nightCheck(reviewed, w, TODAY, NOW).safe).toBe(true);
    const manyDue: Record<string, RuleProgress> = {};
    for (const id of ['sin', 'cos', 'tan']) {
      manyDue[id] = prog({ dueAt: NOW - 3 * DAY_MS, lapses: 2 });
    }
    const danger = nightCheck(manyDue, w, TODAY, NOW);
    expect(danger.threat).toBe('danger');
    expect(danger.unreviewedDue).toHaveLength(3);
  });
});

describe('FSRS scheduling (ts-fsrs, mastery gate untouched)', () => {
  it('grade mapping from cast evidence', () => {
    expect(gradeForCast(false, 3)).toBe(1);
    expect(gradeForCast(true, 0)).toBe(2);
    expect(gradeForCast(true, 1)).toBe(2);
    expect(gradeForCast(true, 2)).toBe(3);
    expect(gradeForCast(true, 3, 9000)).toBe(3);
    expect(gradeForCast(true, 3, 2000)).toBe(4);
    expect(gradeForCast(true, 3, 2000, 'campfire')).toBe(2);
  });
  it('Good reviews at due dates give 3/6/15/30d intervals (95% retention)', () => {
    let s = reviewFsrs(undefined, 3, NOW);
    const seq = [s.scheduledDays];
    let t = NOW;
    for (let i = 0; i < 3; i++) {
      t += s.scheduledDays * DAY_MS;
      s = reviewFsrs(s, 3, t);
      seq.push(s.scheduledDays);
    }
    expect(seq).toEqual([3, 6, 15, 30]);
    expect(s.stability).toBeGreaterThan(10);
  });
  it('lapse drops stability; scheduleCast keeps same-day revenge + mastery fields', () => {
    let s = reviewFsrs(undefined, 3, NOW);
    s = reviewFsrs(s, 3, NOW + 3 * DAY_MS);
    const before = s.stability;
    const lapsed = reviewFsrs(s, 1, NOW + 9 * DAY_MS);
    expect(lapsed.stability).toBeLessThan(before);
    expect(lapsed.lapses).toBe(1);

    const p = mastered();
    const w: WorldState = { ...freshWorld(), fsrs: { sin: s } };
    const r = scheduleCast(p, w, {
      ruleId: 'sin', correct: false, scaffoldBefore: 3, now: NOW,
    });
    expect(r.progress.dueAt).toBe(NOW); // due again today
    expect(r.progress.intervalDays).toBe(0);
    expect(r.progress.correctSessions).toEqual(p.correctSessions);
    expect(r.progress.mechanics).toEqual(p.mechanics);
    expect(r.progress.nearMiss).toBe(true);
    expect(isMastered(r.progress)).toBe(true); // gate unchanged
    const ok = scheduleCast(p, w, {
      ruleId: 'sin', correct: true, scaffoldBefore: 2, now: NOW,
    });
    expect(ok.progress.intervalDays).toBeGreaterThanOrEqual(1);
    expect(ok.progress.intervalDays).toBeLessThanOrEqual(30);
    expect(ok.progress.dueAt).toBe(NOW + ok.progress.intervalDays * DAY_MS);
  });
  it('retrievability is 0.9 at t = stability and decays after', () => {
    const s = { ...seedFsrs(mastered()), stability: 10, lastReviewAt: NOW };
    expect(retrievability(s, NOW)).toBeCloseTo(1);
    expect(retrievability(s, NOW + 10 * DAY_MS)).toBeCloseTo(0.9, 5);
    expect(retrievability(s, NOW + 40 * DAY_MS)).toBeLessThan(0.85);
    expect(retrievability(undefined, NOW)).toBe(1);
  });
  it('due queue stays weakest-first', () => {
    const progress = {
      sin: prog({ dueAt: NOW - 1000, casts: 10, correctCasts: 9 }),
      cos: prog({ dueAt: NOW - 1000, casts: 10, correctCasts: 2, lapses: 5 }),
      tan: prog({ dueAt: NOW + DAY_MS }),
    };
    expect(dueQueue(progress, NOW)).toEqual(['cos', 'sin']);
  });
});

describe('persist v4 migration', () => {
  const v3Base = () => ({
    version: 3, lang: 'ar', xp: 500, elo: 1100, bestStreak: 4,
    answered: 40, correctCount: 30, nemesis: {}, mastery: {},
    bossesDefeated: [], misconceptions: {}, dailyBest: 9,
    dailyLastDate: '2026-12-21', dailyLastScore: 9,
    chain: {
      ...FRESH_CHAIN, insight: 70,
      rules: Object.fromEntries(
        RULES.filter((r) => r.family === 'power')
          .map((r) => [r.id, frac04()]),
      ),
    },
  });
  it('v3 -> v4 preserves progress, seeds FSRS, retro-captures, no free materials', () => {
    const m = migratePersisted(v3Base(), NOW);
    expect(m?.version).toBe(4);
    expect(m?.xp).toBe(500);
    expect(m?.lang).toBe('ar');
    expect(m?.chain.insight).toBe(70);
    expect(m?.world.fsrs['power']?.reps).toBe(2);
    expect(m?.world.creatures['ember-cub']?.stage).toBe(2);
    expect(m?.world.materials.ember).toBe(0);
    expect(PersistedSchema.safeParse(m).success).toBe(true);
  });
  it('v2 -> v4 and corrupt -> null (fresh fallback in storage)', () => {
    const { chain: _c, ...v2 } = v3Base();
    const m = migratePersisted({ ...v2, version: 2 }, NOW);
    expect(m?.version).toBe(4);
    expect(m?.world).toEqual(freshWorld());
    expect(migratePersisted({ version: 99 }, NOW)).toBeNull();
    expect(migratePersisted('garbage', NOW)).toBeNull();
    expect(migratePersisted(null, NOW)).toBeNull();
    const corruptWorld = { ...m, world: { materials: { ember: -1 } } };
    expect(migratePersisted(corruptWorld, NOW)).toBeNull();
  });
  it('worldFromProgress ignores unknown rule ids', () => {
    const w = worldFromProgress({ nope: mastered(), sin: mastered() }, NOW);
    expect(w.fsrs['nope']).toBeUndefined();
    expect(w.fsrs['sin']).toBeDefined();
  });
});

describe('store integration + aggregates', () => {
  it('recordChainCast: production earns materials+FSRS, recognition earns none', () => {
    useGame.setState({
      chain: {
        ...FRESH_CHAIN,
        rules: { sin: prog({ scaffold: 2 }), cos: prog({ scaffold: 0 }) },
      },
      world: freshWorld(), xp: 0,
    });
    useGame.getState().recordChainCast('cos', true, { mechanic: 'arena' });
    expect(useGame.getState().world.materials.pearl).toBe(0);
    useGame.getState().recordChainCast('sin', true, { mechanic: 'arena' });
    const s = useGame.getState();
    expect(s.world.materials.pearl).toBeGreaterThanOrEqual(1);
    expect(s.world.fsrs['sin']?.reps).toBe(1);
    expect(s.chain.rules['sin']?.intervalDays).toBeGreaterThanOrEqual(1);
    expect(s.lastWorldEvents.some((e) => e.type === 'materials')).toBe(true);
    expect(s.world.quests.list).toHaveLength(3);
  });
  it('heroPower and album reflect mastery + companions', () => {
    const progress = familyMap('power', frac04);
    const w = syncCreatures(freshWorld(), progress, NOW).world;
    expect(heroPower(progress, w, NOW)).toBeGreaterThan(0);
    const album = creatureAlbum(w, progress, NOW);
    expect(album).toHaveLength(6);
    expect(album.find((a) => a.species.id === 'ember-cub')?.mystery)
      .toBe('revealed');
    expect(album.find((a) => a.species.id === 'amber-turtle')?.mystery)
      .toBe('unknown');
  });
});
