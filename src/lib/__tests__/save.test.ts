import { describe, expect, it } from 'vitest';
import {
  clearSaveSlots, hasProgress, migratePersisted, migrateSaveSlots, readSave,
  saveChecksum, useGame, writeSave, type StorageLike,
} from '../store';
import { freshWorld } from '../world';
import { FRESH_CHAIN } from '../store';

const NAME = 'bliss-dimensions-save';
const LEGACY_NAME = 'math-universes-save';

function fakeStorage(seed: Record<string, string> = {}): StorageLike & {
  data: Map<string, string>;
} {
  const data = new Map(Object.entries(seed));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => { data.set(k, v); },
    removeItem: (k) => { data.delete(k); },
  };
}

function saveJson(patch: Record<string, unknown> = {}): string {
  const state = migratePersisted({
    version: 4, lang: 'ar', xp: 10, elo: 1000, bestStreak: 0,
    answered: 5, correctCount: 4, nemesis: {}, mastery: {},
    bossesDefeated: [], misconceptions: {}, dailyBest: 0,
    dailyLastDate: '', dailyLastScore: 0,
    chain: FRESH_CHAIN, world: freshWorld(), ...patch,
  });
  return JSON.stringify({ state, version: 4 });
}

describe('save safety: backup + quarantine (REVIEW §16)', () => {
  it('writeSave keeps the previous valid save as backup', () => {
    const storage = fakeStorage({ [NAME]: saveJson({ answered: 5 }) });
    expect(writeSave(storage, NAME, saveJson({ answered: 9 }))).toBe(true);
    const backup = readSave(
      fakeStorage({ [NAME]: storage.data.get(`${NAME}-backup`)! }), NAME);
    expect(backup.state.answered).toBe(5);
    expect(readSave(storage, NAME).state.answered).toBe(9);
  });

  it('corrupt main recovers from backup and quarantines the corrupt copy', () => {
    const corrupt = '{"state":{"version":4,"answered":"lots"}}';
    const storage = fakeStorage({
      [NAME]: corrupt,
      [`${NAME}-backup`]: saveJson({ answered: 42 }),
    });
    const { state, notice } = readSave(storage, NAME);
    expect(notice).toBe('recovered-backup');
    expect(state.answered).toBe(42);
    expect(storage.data.get(`${NAME}-quarantine`)).toBe(corrupt);
    // Main slot restored from backup, so the next read is clean.
    expect(readSave(storage, NAME).notice).toBeNull();
  });

  it('corrupt main with no backup is quarantined, never silently wiped', () => {
    const storage = fakeStorage({ [NAME]: 'not json at all' });
    const { state, notice } = readSave(storage, NAME);
    expect(notice).toBe('corrupt-quarantined');
    expect(state.answered).toBe(0);
    expect(storage.data.get(`${NAME}-quarantine`)).toBe('not json at all');
  });

  it('missing main falls back to backup; empty storage is fresh+quiet', () => {
    const withBackup = fakeStorage({
      [`${NAME}-backup`]: saveJson({ answered: 7 }),
    });
    expect(readSave(withBackup, NAME).state.answered).toBe(7);
    const empty = readSave(fakeStorage(), NAME);
    expect(empty.notice).toBeNull();
    expect(empty.state.answered).toBe(0);
  });

  it('unknown fields from another build are stripped, not fatal', () => {
    const raw = JSON.parse(saveJson({ answered: 3 })) as {
      state: Record<string, unknown>;
    };
    raw.state.futureField = { anything: true };
    (raw.state.chain as Record<string, unknown>).futureChainField = 1;
    const migrated = migratePersisted(raw.state);
    expect(migrated?.answered).toBe(3);
  });

  it('pre-v2.3 v4 saves gain settings/player defaults', () => {
    const migrated = migratePersisted(JSON.parse(saveJson()).state);
    expect(migrated?.settings).toEqual({
      quality: 'auto', soundOn: true, volume: 0.8, sensitivity: 1,
      minimapHeadingUp: true, hudMode: 'auto',
    });
    expect(migrated?.player.started).toBe(false);
    expect(migrated?.player.x).toBe(0);
  });

  it('clearSaveSlots removes main+backup+quarantine', () => {
    const storage = fakeStorage({
      [NAME]: 'a', [`${NAME}-backup`]: 'b', [`${NAME}-quarantine`]: 'c',
    });
    clearSaveSlots(storage, NAME);
    expect(storage.data.size).toBe(0);
  });
});

describe('settings / player / new game in store', () => {
  it('hasProgress gates Continue', () => {
    const fresh = migratePersisted(JSON.parse(saveJson({ answered: 0 })).state)!;
    expect(hasProgress(fresh)).toBe(false);
    expect(hasProgress({ ...fresh, answered: 1 })).toBe(true);
    expect(hasProgress({
      ...fresh, player: { ...fresh.player, started: true },
    })).toBe(true);
  });

  it('newGame/resetSave keep language+settings, clear progress', () => {
    useGame.setState({
      lang: 'ar', answered: 99,
      settings: { quality: 'performance', soundOn: false, volume: 0.3, sensitivity: 1.6, minimapHeadingUp: false, hudMode: 'always' },
    });
    useGame.getState().newGame();
    let s = useGame.getState();
    expect(s.answered).toBe(0);
    expect(s.lang).toBe('ar');
    expect(s.settings.quality).toBe('performance');
    expect(s.player.started).toBe(true);
    expect(s.screen).toBe('world');
    useGame.getState().setPlayerPosition(12, -30, 1.2);
    s = useGame.getState();
    expect(s.player).toMatchObject({ x: 12, z: -30, heading: 1.2 });
    useGame.getState().resetSave();
    s = useGame.getState();
    expect(s.player.started).toBe(false);
    expect(s.player.x).toBe(0);
    expect(s.settings.soundOn).toBe(false);
    expect(s.screen).toBe('title');
  });

  it('dev stages bypass marks steps done as if completed', () => {
    useGame.getState().newGame();
    useGame.getState().devCompleteToRing(3);
    let s = useGame.getState();
    expect(s.world.ringsPassed).toBe(3);
    expect(s.world.tutorial.status).toBe('done');
    expect(s.world.partner.charge).toBeGreaterThanOrEqual(9);
    expect(s.world.economy.owned).toContain('raft');
    useGame.getState().devCompleteToRing(999, true);
    s = useGame.getState();
    expect(s.world.continent.blackStones).toBe(8);
    expect(s.world.continent.gateOpen).toBe(true);
    expect(s.world.continent.visitedRegions).toHaveLength(15);
    useGame.getState().resetSave();
  });
});


describe('save safety v2.5: staged + checksum + mirror', () => {
  it('writeSave stages, promotes, checksums, mirrors, clears staged', () => {
    const storage = fakeStorage();
    expect(writeSave(storage, NAME, saveJson({ answered: 11 }))).toBe(true);
    expect(storage.data.get(`${NAME}-staged`)).toBeUndefined();
    expect(storage.data.get(`${NAME}-mirror`))
      .toBe(storage.data.get(NAME));
    expect(storage.data.get(`${NAME}-checksum`))
      .toBe(saveChecksum(storage.data.get(NAME)!));
    expect(readSave(storage, NAME).state.answered).toBe(11);
  });

  it('garbage is never promoted over a good main save', () => {
    const storage = fakeStorage({ [NAME]: saveJson({ answered: 5 }) });
    expect(writeSave(storage, NAME, '{"state":{"version":99}}')).toBe(false);
    expect(readSave(storage, NAME).state.answered).toBe(5);
  });

  it('checksum tamper on main recovers from mirror + quarantines', () => {
    const storage = fakeStorage();
    writeSave(storage, NAME, saveJson({ answered: 21 }));
    const tampered = saveJson({ answered: 999 });
    storage.data.set(NAME, tampered); // valid JSON, wrong checksum
    const { state, notice } = readSave(storage, NAME);
    expect(notice).toBe('recovered-backup');
    expect(state.answered).toBe(21);
    expect(storage.data.get(`${NAME}-quarantine`)).toBe(tampered);
  });

  it('interrupted write: staged slot recovers when main is corrupt', () => {
    const storage = fakeStorage({
      [NAME]: 'corrupt{',
      [`${NAME}-staged`]: saveJson({ answered: 33 }),
    });
    const { state, notice } = readSave(storage, NAME);
    expect(notice).toBe('recovered-backup');
    expect(state.answered).toBe(33);
  });

  it('clearSaveSlots removes every v2.5 slot', () => {
    const storage = fakeStorage({
      [NAME]: 'a', [`${NAME}-backup`]: 'b',
      [`${NAME}-quarantine`]: 'c', [`${NAME}-staged`]: 'd',
      [`${NAME}-mirror`]: 'e', [`${NAME}-checksum`]: 'f',
    });
    clearSaveSlots(storage, NAME);
    expect(storage.data.size).toBe(0);
  });
});

describe('ring seal save law v2.6 (grandfather once + bounds)', () => {
  function preSeal(patch: Record<string, unknown>) {
    const world = { ...freshWorld(), ...patch } as
      Record<string, unknown>;
    delete world.ringsMigrated;
    return migratePersisted({
      version: 4, lang: 'ar', xp: 0, elo: 1000, bestStreak: 0,
      answered: 0, correctCount: 0, nemesis: {}, mastery: {},
      bossesDefeated: [], misconceptions: {}, dailyBest: 0,
      dailyLastDate: '', dailyLastScore: 0,
      chain: FRESH_CHAIN, world,
    })!;
  }
  it('grandfathers visited floor once, then marks migrated', () => {
    const w = freshWorld();
    const migrated = preSeal({
      ringsPassed: 0,
      continent: {
        ...w.continent, visitedRegions: [8, 7],
      },
    });
    expect(migrated.world.ringsPassed).toBe(6);
    expect(migrated.world.ringsMigrated).toBe(true);
    // Second migration never re-derives: visited later = no land.
    const again = migratePersisted({
      ...migrated,
      world: {
        ...migrated.world,
        continent: {
          ...migrated.world.continent,
          visitedRegions: [8, 7, 9, 10, 11],
        },
      },
    })!;
    expect(again.world.ringsPassed).toBe(6);
  });
  it('duplicate/out-of-range visited never inflate; schema dedupes', () => {
    const w = freshWorld();
    const migrated = preSeal({
      ringsPassed: 0,
      continent: {
        ...w.continent,
        visitedRegions: [8, 8, 99, -1],
        visitedPlaces: ['island', 'island', 'moon'],
      },
    });
    expect(migrated.world.ringsPassed).toBe(0);
    expect(migrated.world.continent.visitedRegions).toEqual([8]);
    expect(migrated.world.continent.visitedPlaces).toEqual(['island']);
  });
  it('schema bounds: player/waypoint/ringsPassed clamped', () => {
    const w = freshWorld();
    const migrated = migratePersisted({
      version: 4, lang: 'ar', xp: 0, elo: 1000, bestStreak: 0,
      answered: 0, correctCount: 0, nemesis: {}, mastery: {},
      bossesDefeated: [], misconceptions: {}, dailyBest: 0,
      dailyLastDate: '', dailyLastScore: 0,
      chain: FRESH_CHAIN,
      world: {
        ...w, ringsPassed: 999, ringsMigrated: true,
        continent: {
          ...w.continent, waypoint: { x: 9999, z: -9999 },
        },
      },
      player: { x: 9999, z: -9999, heading: 0 },
    })!;
    expect(migrated.world.ringsPassed).toBeLessThanOrEqual(112);
    expect(Math.abs(migrated.world.continent.waypoint!.x)).toBeLessThanOrEqual(340);
    expect(Math.abs(migrated.player.x)).toBeLessThanOrEqual(340);
    expect(Math.abs(migrated.player.z)).toBeLessThanOrEqual(340);
  });
});

describe('BLISS DIMENSIONS rename save migration', () => {
  it('copies every legacy slot verbatim when the new save is absent', () => {
    const main = saveJson({ answered: 17 });
    const storage = fakeStorage({
      [LEGACY_NAME]: main,
      [`${LEGACY_NAME}-checksum`]: saveChecksum(main),
      [`${LEGACY_NAME}-backup`]: saveJson({ answered: 9 }),
    });
    expect(migrateSaveSlots(storage)).toBe(true);
    expect(storage.data.get(NAME)).toBe(main);
    expect(readSave(storage, NAME).state.answered).toBe(17);
    // Legacy remains as rollback until explicit reset.
    expect(storage.data.get(LEGACY_NAME)).toBe(main);
  });

  it('never overwrites a newer BLISS DIMENSIONS save', () => {
    const storage = fakeStorage({
      [NAME]: saveJson({ answered: 99 }),
      [LEGACY_NAME]: saveJson({ answered: 1 }),
    });
    expect(migrateSaveSlots(storage)).toBe(false);
    expect(readSave(storage, NAME).state.answered).toBe(99);
  });

  it('explicit reset clears new and legacy slots (no resurrection)', () => {
    const storage = fakeStorage({
      [NAME]: saveJson(), [LEGACY_NAME]: saveJson(),
      [`${LEGACY_NAME}-mirror`]: saveJson(),
    });
    clearSaveSlots(storage, NAME);
    expect(storage.data.size).toBe(0);
    expect(migrateSaveSlots(storage)).toBe(false);
  });
});
