import {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import {
  ArrowLeft, BookOpen, CloudRain, Hammer, Info, Languages, LayoutGrid,
  ChevronsUp, Moon, PawPrint, ScrollText, ShoppingBag, Sparkles, Sun,
  Swords, X,
} from 'lucide-react';
import {
  DISTRICTS, FAMILY_COLOR, LESSON_CITIES, RULES, RULE_BY_ID,
} from '../lib/rules';
import { useGame } from '../lib/store';
import { t, type StringKey } from '../lib/i18n';
import {
  BUILDINGS, BUILDING_BY_ID, CREATURE_BY_ID, HYBRIDS, MATERIALS,
  MATERIAL_IDS, MAX_BUILDING_LEVEL, canCraft, creatureAlbum,
  districtStates, nightCheck, storyState, upgradeCost,
  weeklyEvent, type BuildingId, type CreatureJob, type WorldEvent,
} from '../lib/world';
import { heroXp, seaGateCheck, xpLossReimposes } from '../lib/power';
import { buildExamWaves, type ExamWave } from '../lib/continent';
import {
  BLACK_STONES_REQUIRED, FINAL_REGION, GATE_SITE, MAIN_ISLE, REGIONS,
  buildFinalWar, gateCheck, regionAt,
} from '../lib/regions';
import { sfx } from '../lib/sound';
import { WorldEngine } from '../world/engine';
import { buildLayout } from '../world/terrain';
import {
  ENCOUNTER_BY_ID, ENCOUNTER_TYPES, directorAllows, encounterSites,
  nearestSite, pickEncounterRules, travelAmbush,
  type EncounterTypeId,
} from '../lib/encounters';
import {
  SHOP_ITEMS, SHOP_BY_ID, buyCheck, ownsShip, shipSpeed, type ShopKind,
} from '../lib/economy';
import { EncounterOverlay, type EncounterResult } from './Encounter';
import {
  ENEMY_ASSET, ExamWaveOverlay, type ExamWaveResult,
} from './ExamWave';
import { CompassStrip, FullMap, Radar } from './MapHud';
import type {
  CompanionSpec, Placement, Proximity, StructureKind, WorldStats,
} from '../world/types';

/**
 * React shell around the 3D engine, wired to store.world (v2.0):
 * companions/buildings/quests/story all derive from persisted systems
 * state; the engine only renders and emits proximity/interact events.
 * Materials come only from correct production (recordChainCast).
 */

const GRID_SPACING = 1.7;
const DEFAULT_SLOT: Record<BuildingId, { x: number; z: number; rot: 0 | 1 | 2 | 3 }> = {
  campfire: { x: 0, z: -1, rot: 0 },
  station: { x: 3, z: -2, rot: 0 },
  house: { x: -3, z: -3, rot: 0 },
  museum: { x: 4, z: 2, rot: 0 },
  gate: { x: 0, z: -5, rot: 0 },
};
const JOBS: CreatureJob[] = ['gather', 'craft', 'cook', 'guard', 'scout', 'sing'];
const JOB_KEY: Record<CreatureJob, StringKey> = {
  gather: 'jobGather', craft: 'jobCraft', cook: 'jobCook',
  guard: 'jobGuard', scout: 'jobScout', sing: 'jobSing',
};
type Panel = 'build' | 'quests' | 'creatures' | 'story' | 'credits' | 'shop' | 'city' | 'gate';

export interface World3DProps {
  /** Launch a Chain Reaction expedition for a district (default: go chain). */
  onLaunchExpedition?: (districtId: string) => void;
}

interface Credit { title: string; author: string; license: string }

export function World3D({ onLaunchExpedition }: World3DProps) {
  const lang = useGame((s) => s.lang);
  const chain = useGame((s) => s.chain);
  const world = useGame((s) => s.world);
  const lastWorldEvents = useGame((s) => s.lastWorldEvents);
  const go = useGame((s) => s.go);
  const setLang = useGame((s) => s.setLang);
  const refreshWorld = useGame((s) => s.refreshWorld);
  const craftWorldBuilding = useGame((s) => s.craftWorldBuilding);
  const upgradeWorldBuilding = useGame((s) => s.upgradeWorldBuilding);
  const placeWorldBuilding = useGame((s) => s.placeWorldBuilding);
  const claimWorldQuest = useGame((s) => s.claimWorldQuest);
  const collectWorldWork = useGame((s) => s.collectWorldWork);
  const setCreatureJob = useGame((s) => s.setCreatureJob);
  const recordEncounter = useGame((s) => s.recordEncounter);
  const recordChainCast = useGame((s) => s.recordChainCast);
  const buyShopItem = useGame((s) => s.buyShopItem);
  const equipShopItem = useGame((s) => s.equipShopItem);
  const claimExamWave = useGame((s) => s.claimExamWave);
  const claimPoi = useGame((s) => s.claimPoi);
  const claimFinalWarVictory = useGame((s) => s.claimFinalWarVictory);
  const socketGate = useGame((s) => s.socketGate);
  const markRegionVisited = useGame((s) => s.markRegionVisited);
  const waypoint = world.continent?.waypoint ?? null;
  const setWaypoint = useGame((s) => s.setWaypoint);
  const [fullMapOpen, setFullMapOpen] = useState(false);
  const [radarZoom, setRadarZoom] = useState(45);
  const tr = lang === 'tr';
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<WorldEngine | null>(null);
  const [failed, setFailed] = useState(false);
  const [stats, setStats] = useState<WorldStats | null>(null);
  const [prox, setProx] = useState<Proximity>({
    districtId: null, poiId: null, poiKind: null,
  });
  const [toastQueue, setToastQueue] = useState<string[]>([]);
  const [rain, setRain] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [placing, setPlacing] = useState<BuildingId | null>(null);
  const [examWave, setExamWave] = useState<ExamWave | null>(null);
  const [seaDeniedAt, setSeaDeniedAt] = useState(0);
  const [credits, setCredits] = useState<Credit[]>([]);
  const [encounter, setEncounter] = useState<EncounterTypeId | null>(null);
  const travelRef = useRef({ x: 0, z: 9, travelled: 0, count: 0 });
  const sites = useMemo(() => encounterSites(), []);
  const layout = useMemo(() => buildLayout(), []);

  const showToast = useCallback((msg: string) => {
    setToastQueue((q) => (q.includes(msg) ? q : [...q.slice(-2), msg]));
  }, []);
  useEffect(() => {
    if (toastQueue.length === 0) return;
    const timer = window.setTimeout(
      () => setToastQueue((q) => q.slice(1)), 2600);
    return () => window.clearTimeout(timer);
  }, [toastQueue]);

  // World entry: today's quests + creature/story sync from progress.
  useEffect(() => { refreshWorld(); }, [refreshWorld]);

  // Toasts for systems events (capture/evolve/material/built/...).
  const seenEvents = useRef<WorldEvent[] | null>(null);
  useEffect(() => {
    if (seenEvents.current === lastWorldEvents) return;
    seenEvents.current = lastWorldEvents;
    for (const ev of lastWorldEvents) {
      if (ev.type === 'materials') {
        const gained = Object.entries(ev.gained)
          .map(([m, n]) => `${MATERIALS[m as keyof typeof MATERIALS].icon}×${n}`)
          .join(' ');
        const total = MATERIAL_IDS.reduce(
          (sum, m) => sum + useGame.getState().world.materials[m], 0);
        sfx.pickup(Object.keys(ev.gained)[0] ?? 'token');
        showToast(`🎁 ${t(lang, 'worldMaterialsGained')}: ${gained} · 🧰 ${total}`);
      } else if (ev.type === 'captured') {
        const sp = CREATURE_BY_ID[ev.speciesId];
        if (sp) showToast(`${sp.icon} ${t(lang, 'worldCaptured')} ${
          tr ? sp.stageNamesTr[0] : sp.stageNamesAr[0]}`);
      } else if (ev.type === 'evolved') {
        const sp = CREATURE_BY_ID[ev.speciesId];
        if (sp) showToast(`✨ ${t(lang, 'worldEvolved')} ${
          tr ? sp.stageNamesTr[ev.stage - 1] : sp.stageNamesAr[ev.stage - 1]}`);
      } else if (ev.type === 'hybrid') {
        const hy = HYBRIDS.find((h) => h.id === ev.hybridId);
        if (hy) showToast(`${hy.icon} ${t(lang, 'worldHybrid')} ${
          tr ? hy.nameTr : hy.nameAr}`);
      } else if (ev.type === 'built') {
        const b = BUILDING_BY_ID[ev.buildingId];
        showToast(`${b.icon} ${t(lang, 'worldBuilt')} ${
          tr ? b.nameTr : b.nameAr} ${t(lang, 'worldLevel')} ${ev.level}`);
      } else if (ev.type === 'quest-complete') {
        showToast(`📜 ${t(lang, 'worldQuestDone')}`);
      } else if (ev.type === 'chapter') {
        showToast(`📖 ${t(lang, 'worldChapterNew')}`);
      }
    }
  }, [lastWorldEvents, lang, tr, showToast]);

  const districts = useMemo(
    () => districtStates(chain.rules), [chain.rules]);
  const locked = useMemo(
    () => districts.filter((d) => !d.unlocked).map((d) => d.districtId),
    [districts]);
  const album = useMemo(
    () => creatureAlbum(world, chain.rules), [world, chain.rules]);
  const story = useMemo(
    () => storyState(world, chain.rules), [world, chain.rules]);
  const night = useMemo(
    () => nightCheck(chain.rules, world, today), [chain.rules, world, today]);
  const event = useMemo(() => weeklyEvent(today), [today]);
  // XP = POWER (v2.1): derived from verified mastery, never spent.
  const power = useMemo(
    () => heroXp(chain.rules, world), [chain.rules, world]);
  const revenge = useMemo(
    () => xpLossReimposes(chain.rules), [chain.rules]);
  const gate = seaGateCheck(power, ownsShip(world.economy));
  const claimedPois = useMemo(
    () => new Set(world.continent?.claimedPois ?? []),
    [world.continent]);
  const claimedWaves = useMemo(
    () => new Set(world.continent?.claimedWaves ?? []),
    [world.continent]);
  const examWaves = useMemo(() => buildExamWaves(20261222, 6), []);
  const nextWave = examWaves.find((w) => !claimedWaves.has(w.id))
    ?? (examWaves[examWaves.length - 1] as ExamWave);
  const materialTotal = MATERIAL_IDS.reduce(
    (sum, m) => sum + world.materials[m], 0);
  const capturedCount = album.filter((a) => a.captured).length
    + world.hybrids.length;

  // Companions: captured species + hybrids as GLBs. Vitality decides
  // sleep; job decides work-at-base vs follow. Stage scales the model
  // (evolution visual) and stage 3 / hybrids float a badge.
  const companions = useMemo<CompanionSpec[]>(() => {
    const specs: CompanionSpec[] = [];
    for (const entry of album) {
      if (!entry.captured) continue;
      const state = world.creatures[entry.species.id];
      const job = state?.job ?? entry.species.job;
      const vit = entry.vitality.state;
      specs.push({
        id: entry.species.id,
        color: FAMILY_COLOR[entry.species.family],
        state: vit === 'sleeping' || vit === 'weakened' ? 'sleep'
          : job === 'guard' || job === 'scout' || job === 'sing'
            || vit === 'drowsy' ? 'follow' : 'work',
        assetKey: `creature-${entry.species.id}`,
        scale: [0.78, 1, 1.28][entry.stage - 1] ?? 1,
        ...(entry.stage >= 3 ? { badge: '⭐' }
          : world.economy.owned.includes('creature-armor')
            ? { badge: '🛡️' } : {}),
      });
    }
    for (const hybridId of world.hybrids) {
      const hy = HYBRIDS.find((h) => h.id === hybridId);
      if (!hy) continue;
      specs.push({
        id: hybridId,
        color: FAMILY_COLOR[hy.families[0]],
        state: 'follow',
        assetKey: `creature-${hybridId}`,
        scale: 1.3,
        badge: '✨',
      });
    }
    if (specs.length === 0) {
      // Wild starters: day one is alive before the first capture.
      specs.push(
        { id: 'wild-blob', color: '#2ee6a8', state: 'follow',
          assetKey: 'creature-wild-blob', scale: 0.9 },
        { id: 'wild-mushnub', color: '#ff8fab', state: 'follow',
          assetKey: 'creature-wild-mushnub', scale: 0.9 },
      );
    }
    return specs;
  }, [album, world.creatures, world.hybrids, world.economy.owned]);

  // Buildings from persisted placements (grid -> world metres).
  const placements = useMemo<Placement[]>(() => BUILDINGS.flatMap((def) => {
    const b = world.buildings[def.id];
    if (!b?.placement) return [];
    return [{
      id: def.id,
      kind: def.id as StructureKind,
      x: b.placement.x * GRID_SPACING,
      z: b.placement.z * GRID_SPACING,
      rotationY: b.placement.rot * (Math.PI / 2),
      scale: 1 + (b.level - 1) * 0.18,
    }];
  }), [world.buildings]);

  const launch = useCallback((districtId?: string) => {
    if (districtId && locked.includes(districtId)) {
      showToast(`🔒 ${t(lang, 'worldLocked')}`);
      return;
    }
    if (onLaunchExpedition && districtId) onLaunchExpedition(districtId);
    else go('chain');
  }, [locked, lang, onLaunchExpedition, go, showToast]);
  const launchRef = useRef(launch);
  useEffect(() => { launchRef.current = launch; }, [launch]);
  // Latest-value refs for engine callbacks (created once).
  const gateRef = useRef(gate);
  const powerRef = useRef(power);
  const langRef = useRef(lang);
  const examCooldownUntil = useRef(0);
  const prevRegion = useRef<string>('first-map');
  const interacted = useRef(false);
  const testModeRef = useRef<string | null>(null);
  const footstepAcc = useRef(0);
  useEffect(() => { gateRef.current = gate; }, [gate]);
  useEffect(() => { powerRef.current = power; }, [power]);
  useEffect(() => { langRef.current = lang; }, [lang]);
  useEffect(() => {
    const mark = () => { interacted.current = true; };
    window.addEventListener('pointerdown', mark, { once: true });
    return () => window.removeEventListener('pointerdown', mark);
  }, []);
  const cityLabels = useMemo(() => Object.fromEntries(
    DISTRICTS.map((d) => [d.id, tr ? d.nameTr : d.nameAr])), [tr]);

  const initial = useRef({ locked, companions, placements });
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let engine: WorldEngine;
    try {
      engine = new WorldEngine(host, {
        lockedDistricts: initial.current.locked,
        companions: initial.current.companions,
        placements: initial.current.placements,
        cityLabels: Object.fromEntries(DISTRICTS.map(
          (d) => [d.id, langRef.current === 'tr' ? d.nameTr : d.nameAr])),
        regionMarkers: [
          { n: 0, x: MAIN_ISLE.x, z: MAIN_ISLE.z, radius: MAIN_ISLE.radius,
            color: '#ffffff',
            label: langRef.current === 'tr'
              ? 'Ana Ada' : 'الجزيرة الرئيسية' },
          ...REGIONS.map((r) => ({
            n: r.n, x: r.x, z: r.z, radius: r.radius,
            color: DISTRICTS.find((d) => d.id === r.districtId)?.color
              ?? '#ffd166',
            label: langRef.current === 'tr' ? r.nameTr : r.nameAr,
          })),
        ],
        gateSite: { x: GATE_SITE.x, z: GATE_SITE.z },
        onStats: (st) => directorRef.current(st),
        onProximity: setProx,
        onEnterDistrict: (id) => {
          const d = DISTRICTS.find((x) => x.id === id);
          const city = LESSON_CITIES[id];
          const l = langRef.current;
          if (d && city) {
            showToast(`${d.icon} ${l === 'tr' ? d.nameTr : d.nameAr} · ${
              city.mayorIcon} ${l === 'tr' ? city.mayorTr : city.mayorAr}: ${
              t(l, 'cityWelcome')}`);
          }
        },
        onInteractDistrict: (id) => launchRef.current(id),
        onInteractPOI: (poiId, kind, districtId) => {
          handlePoiRef.current(poiId, kind, districtId);
        },
        onSeaGateDenied: () => {
          // Ship turns back, nothing lost (recoverable). Denied cue,
          // never a reward sound (harvest feedback contract).
          sfx.denied();
          setSeaDeniedAt(Date.now());
          const l = langRef.current;
          const p = powerRef.current;
          showToast(gateRef.current.reason === 'no-ship'
            ? t(l, 'seaDeniedShip')
            : `${t(l, 'seaDeniedPower')} (${p.masteredCount}/${
              p.seaMasteredRequired} · ⚡${p.xp}/${p.seaXpRequired})`);
          if (testModeRef.current === 'sea') {
            engineRef.current?.setMoveInput(0, 0);
          }
        },
      });
    } catch {
      setFailed(true);
      return;
    }
    engineRef.current = engine;
    // Documented dev/test query hook (production-safe: it cannot
    // bypass the sea gate or mint rewards — ?worldtest=sea sails at
    // the closed gate so denial is observable; ?worldtest=exam opens
    // the next exam wave overlay, answers still required).
    const testMode = new URLSearchParams(window.location.search)
      .get('worldtest');
    testModeRef.current = testMode;
    if (testMode === 'sea') {
      engine.teleport(202, 0);
      engine.setMoveInput(1, 0);
    } else if (testMode === 'exam') {
      window.setTimeout(() => startExamRef.current(), 600);
    } else if (testMode === 'final') {
      window.setTimeout(() => startFinalRef.current(), 600);
    } else if (testMode === 'map') {
      window.setTimeout(() => setFullMapOpen(true), 600);
    } else if (testMode === 'gate') {
      engine.teleport(GATE_SITE.x, GATE_SITE.z - 24);
      engine.setHeading(0); // face south, toward the Gate
      engine.setCamera(0.12, 17);
      window.setTimeout(() => setPanel('gate'), 600);
    }
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Engine is created once; live state syncs through effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { engineRef.current?.setLockedDistricts(locked); }, [locked]);
  useEffect(() => { engineRef.current?.setCompanions(companions); }, [companions]);
  useEffect(() => { engineRef.current?.setPlacements(placements); }, [placements]);
  useEffect(() => { engineRef.current?.setWeather(rain ? 'rain' : 'clear'); }, [rain]);
  useEffect(() => {
    engineRef.current?.setGhost(placing as StructureKind | null);
  }, [placing]);
  const mountItem = world.economy.mountId
    ? SHOP_BY_ID[world.economy.mountId] : undefined;
  useEffect(() => {
    if (!mountItem) {
      void engineRef.current?.setMount(null);
      return;
    }
    const kind = mountItem.assetKey ?? mountItem.id;
    void engineRef.current?.setMount(kind, mountItem.speedMul ?? 1);
  }, [mountItem]);
  const shipMul = shipSpeed(world.economy);
  const shipItem = SHOP_ITEMS
    .filter((i) => i.kind === 'ship' && world.economy.owned.includes(i.id))
    .sort((a, b) => (b.speedMul ?? 0) - (a.speedMul ?? 0))[0];
  useEffect(() => {
    engineRef.current?.setShip(shipMul, shipItem?.assetKey);
  }, [shipMul, shipItem?.assetKey]);
  // Sea gate wiring: ship AND power (28/31 mastered, >=90% XP).
  const prevGateOpen = useRef(false);
  useEffect(() => {
    engineRef.current?.setSeaGate(gate.canCross);
    if (gate.canCross && !prevGateOpen.current) {
      showToast(`🌊 ${t(lang, 'seaOpen')}`);
      sfx.victory();
    }
    prevGateOpen.current = gate.canCross;
  }, [gate.canCross, lang, showToast]);
  useEffect(() => {
    engineRef.current?.setCityLabels(cityLabels);
  }, [cityLabels]);
  const gateOpen = world.continent?.gateOpen ?? false;
  const blackStones = world.continent?.blackStones ?? 0;
  useEffect(() => {
    engineRef.current?.setGateState(gateOpen, gateOpen);
  }, [gateOpen]);
  useEffect(() => {
    engineRef.current?.setCosmetics(
      world.economy.hat, world.economy.capeColor);
  }, [world.economy.hat, world.economy.capeColor]);

  // Credits list from the real manifest (offline-bundled file).
  useEffect(() => {
    if (panel !== 'credits' || credits.length > 0) return;
    let alive = true;
    fetch(`${import.meta.env.BASE_URL}assets3d/manifest.json`)
      .then((r) => r.json())
      .then((raw: { assets?: Credit[] }) => {
        if (alive && Array.isArray(raw.assets)) {
          setCredits(raw.assets.map((a) => ({
            title: a.title, author: a.author, license: a.license,
          })));
        }
      })
      .catch(() => { /* static note still shows */ });
    return () => { alive = false; };
  }, [panel, credits.length]);

  // ---- virtual joystick ----
  const joyRef = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [sprinting, setSprinting] = useState(false);
  const sprintRef = useRef(false);
  // Engine sprint/jump: prefer a direct API when the engine exposes
  // one, else the keys it already listens to (Shift = sprint).
  const setSprint = useCallback((on: boolean) => {
    if (sprintRef.current === on) return;
    sprintRef.current = on;
    setSprinting(on);
    const eng = engineRef.current as unknown as
      { setSprint?: (v: boolean) => void } | null;
    if (eng?.setSprint) eng.setSprint(on);
    else window.dispatchEvent(new KeyboardEvent(
      on ? 'keydown' : 'keyup', { key: 'Shift' }));
  }, []);
  const jump = useCallback(() => {
    const eng = engineRef.current as unknown as
      { jump?: () => void } | null;
    if (eng?.jump) { eng.jump(); return; }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    window.setTimeout(() => window.dispatchEvent(
      new KeyboardEvent('keyup', { key: ' ' })), 120);
  }, []);
  const joyPointer = useRef<number | null>(null);
  const joyMove = (e: React.PointerEvent) => {
    const el = joyRef.current;
    if (!el || joyPointer.current !== e.pointerId) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = (e.clientX - cx) / (rect.width / 2);
    let dy = (e.clientY - cy) / (rect.height / 2);
    const mag = Math.hypot(dx, dy);
    if (mag > 1) { dx /= mag; dy /= mag; }
    // Push the stick to its rim to run (Palworld/mobile grammar).
    setSprint(mag > 0.92);
    setKnob({ x: dx * 34, y: dy * 34 });
    engineRef.current?.setMoveInput(dx, -dy);
  };
  const joyEnd = (e: React.PointerEvent) => {
    if (joyPointer.current !== e.pointerId) return;
    joyPointer.current = null;
    setSprint(false);
    setKnob({ x: 0, y: 0 });
    engineRef.current?.setMoveInput(0, 0);
  };

  const startEncounter = useCallback((typeId: EncounterTypeId) => {
    setPanel(null);
    setMenuOpen(false);
    setEncounter(typeId);
    engineRef.current?.setFrozen(true);
    void engineRef.current?.showFigures(ENCOUNTER_BY_ID[typeId].figureKeys);
    showToast(`${ENCOUNTER_BY_ID[typeId].icon} ${
      tr ? ENCOUNTER_BY_ID[typeId].nameTr : ENCOUNTER_BY_ID[typeId].nameAr}`);
  }, [showToast, tr]);
  const startRef = useRef(startEncounter);
  useEffect(() => { startRef.current = startEncounter; }, [startEncounter]);

  // Far-continent exam wave: next unclaimed wave, enemy GLBs in-world.
  const startExamWave = useCallback(() => {
    setPanel(null);
    setMenuOpen(false);
    setExamWave(nextWave);
    engineRef.current?.setFrozen(true);
    const kinds = [...new Set(nextWave.enemies.map((e) => e.kind))];
    void engineRef.current?.showFigures(
      kinds.map((k) => ENEMY_ASSET[k] as string));
    showToast(`⚔️ ${tr ? nextWave.titleTr : nextWave.titleAr}`);
  }, [nextWave, showToast, tr]);
  const startExamRef = useRef(startExamWave);
  useEffect(() => { startExamRef.current = startExamWave; }, [startExamWave]);

  // Region-15 Final War: requires seaReady power (XP powers the
  // journey); victory awards exactly 8 black stones once.
  const startFinalWar = useCallback(() => {
    if (!powerRef.current.seaReady
      && testModeRef.current !== 'final') {
      sfx.denied();
      showToast(`⚔️ ${t(langRef.current, 'finalWarNeedPower')} (${
        powerRef.current.masteredCount}/${
        powerRef.current.seaMasteredRequired})`);
      return;
    }
    const war = buildFinalWar();
    setPanel(null);
    setMenuOpen(false);
    setExamWave(war);
    engineRef.current?.setFrozen(true);
    const kinds = [...new Set(war.enemies.map((e) => e.kind))];
    void engineRef.current?.showFigures(
      kinds.map((k) => ENEMY_ASSET[k] as string));
    showToast(`⚔️ ${t(langRef.current, 'finalWarIntro')}`);
  }, [showToast]);
  const startFinalRef = useRef(startFinalWar);
  useEffect(() => { startFinalRef.current = startFinalWar; }, [startFinalWar]);

  // POI per-kind handling; claims persist in world.continent.
  const handlePoi = useCallback((
    poiId: string, kind: string, districtId: string,
  ) => {
    const state = useGame.getState();
    const already = (state.world.continent?.claimedPois ?? [])
      .includes(poiId);
    if (districtId === 'continent' && (kind === 'camp' || kind === 'risk')) {
      showToast(`⚔️ ${t(lang, 'poiRiskReceipt')}`);
      startExamRef.current();
      return;
    }
    if (already) {
      sfx.denied();
      showToast(`✅ ${t(lang, 'poiAlreadyClaimed')}`);
      return;
    }
    if (kind === 'risk') {
      claimPoi(poiId, 0);
      showToast(`⚔️ ${t(lang, 'poiRiskReceipt')}`);
      startRef.current('rival-duel');
      return;
    }
    const tokens = kind === 'chest' ? 10 : kind === 'camp' ? 5 : 0;
    const granted = claimPoi(poiId, tokens);
    const total = useGame.getState().world.economy.tokens;
    if (granted > 0) sfx.pickup('token'); else sfx.receipt();
    const receipt = kind === 'chest' ? t(lang, 'poiChestReceipt')
      : kind === 'ruin' ? t(lang, 'poiRuinReceipt')
        : kind === 'shrine'
          ? `${t(lang, 'poiShrineReceipt')} (${revenge.revengeCount})`
          : kind === 'tower' ? t(lang, 'poiTowerReceipt')
            : t(lang, 'poiCampReceipt');
    const icon = kind === 'chest' ? '🎁' : kind === 'ruin' ? '🏛️'
      : kind === 'shrine' ? '⛩️' : kind === 'tower' ? '🗼' : '⛺';
    // Hit -> receive exact receipt (harvest contract): delta + total.
    showToast(granted > 0
      ? `${icon} ${receipt}: +${granted}🪙 · 🪙 ${total}`
      : `${icon} ${receipt}`);
  }, [claimPoi, lang, revenge.revengeCount, showToast]);
  const handlePoiRef = useRef(handlePoi);
  useEffect(() => { handlePoiRef.current = handlePoi; }, [handlePoi]);

  // Director: seeded sites on the roads + travel ambushes, cooldowns,
  // weakest/due rules prioritized inside the encounter itself.
  const onStatsDirector = useCallback((st: WorldStats) => {
    setStats(st);
    const travel = travelRef.current;
    const step = Math.hypot(st.heroX - travel.x, st.heroZ - travel.z);
    if (step < 30) {
      travel.travelled += step; // ignore teleports
      // Surface footsteps (harvest soundscape), after first touch.
      footstepAcc.current += step;
      if (interacted.current && footstepAcc.current > 2.4 && !st.sailing) {
        footstepAcc.current = 0;
        sfx.footstep(st.region === 'sea' ? 'wade'
          : st.region === 'island' ? 'shore'
            : st.region === 'continent' ? 'stone' : 'earth');
      }
    }
    travel.x = st.heroX;
    travel.z = st.heroZ;
    // Landing on the far continent launches the next exam wave
    // (once per entry, with a post-wave cooldown to explore).
    if (st.region === 'continent' && prevRegion.current !== 'continent'
      && !encounter && !examWave
      && Date.now() > examCooldownUntil.current) {
      prevRegion.current = st.region;
      startExamRef.current();
      return;
    }
    prevRegion.current = st.region;
    if (encounter || examWave) return;
    const ledger = useGame.getState().world.encounters;
    const site = nearestSite(sites, st.heroX, st.heroZ);
    if (site && directorAllows(ledger, site.typeId)) {
      travel.travelled = 0;
      travel.count++;
      startRef.current(site.typeId);
      return;
    }
    const ambush = travelAmbush(
      travel.travelled, travel.count,
      st.timeOfDay < 0.24 || st.timeOfDay > 0.8);
    if (ambush && directorAllows(ledger, ambush)) {
      travel.travelled = 0;
      travel.count++;
      startRef.current(ambush);
    }
  }, [encounter, examWave, sites]);
  const directorRef = useRef(onStatsDirector);
  useEffect(() => { directorRef.current = onStatsDirector; }, [onStatsDirector]);

  const finishEncounter = useCallback((result: EncounterResult) => {
    if (!encounter) return;
    const type = ENCOUNTER_BY_ID[encounter];
    for (const ruleId of result.ruleIds) {
      recordChainCast(ruleId, result.success, {
        mechanic: `encounter-${encounter}`,
        condition: type.conditionTile && result.success,
        nearMiss: type.nearMissBank && result.success,
      });
    }
    const outcome = recordEncounter(
      encounter, result.success, result.ruleIds[0] ?? 'power');
    if (result.success && outcome.recoveredInsight > 0) {
      showToast(`🏴‍☠️ ${t(lang, 'encRecovered')} +${outcome.recoveredInsight}✨`);
    }
    if (result.success) sfx.receipt(); else sfx.denied();
    showToast(result.success
      ? `${type.icon} ${t(lang, 'encWin')} +${type.rewardInsight}✨ +10🪙 · 🪙 ${
        useGame.getState().world.economy.tokens}`
      : `${type.icon} ${t(lang, 'encLose')}`);
    setEncounter(null);
    engineRef.current?.setFrozen(false);
    engineRef.current?.clearFigures();
  }, [encounter, recordChainCast, recordEncounter, showToast, lang]);

  const finishExam = useCallback((result: ExamWaveResult) => {
    const granted = claimExamWave(result.waveId, result.tokensEarned);
    if (result.waveId === 'final-war-region-15') {
      if (result.passed) {
        const stones = claimFinalWarVictory();
        sfx.victory();
        showToast(stones > 0
          ? `⚫ ${t(lang, 'finalWarWon')} · ${t(lang, 'gateTitle')}`
          : `🏆 ${result.grade} · ⚫ ${BLACK_STONES_REQUIRED}/${
            BLACK_STONES_REQUIRED}`);
      } else {
        sfx.denied();
        showToast(`💨 ${result.grade} · ${t(lang, 'finalWarLost')}`);
      }
      setExamWave(null);
      examCooldownUntil.current = Date.now() + 25_000;
      engineRef.current?.setFrozen(false);
      engineRef.current?.clearFigures();
      return;
    }
    let routed = 0;
    if (!result.passed) {
      // Fail routes rules back: wrong topics' rules become due again.
      for (const topic of [...new Set(result.wrongTopics)]) {
        const rule = RULES.find((r) => r.topic === topic);
        if (rule) {
          recordChainCast(rule.id, false, { mechanic: 'exam-wave' });
          routed++;
        }
      }
    }
    const total = useGame.getState().world.economy.tokens;
    showToast(result.passed
      ? `🏆 ${result.grade} · +${granted}🪙 · 🪙 ${total} · ${
        t(lang, 'examNextWave')}`
      : `💨 ${result.grade} · +${granted}🪙 · 🪙 ${total} · ${
        routed} ${t(lang, 'examRulesBack')}`);
    setExamWave(null);
    examCooldownUntil.current = Date.now() + 25_000;
    engineRef.current?.setFrozen(false);
    engineRef.current?.clearFigures();
  }, [claimExamWave, claimFinalWarVictory, recordChainCast, showToast, lang]);

  const nearDistrict = DISTRICTS.find((d) => d.id === prox.districtId);
  const nearState = districts.find((d) => d.districtId === prox.districtId);
  const isNight = stats ? stats.timeOfDay < 0.24 || stats.timeOfDay > 0.8 : false;
  const isDusk = stats
    ? stats.timeOfDay >= 0.68 || stats.timeOfDay < 0.3 : false;
  const clock = stats
    ? `${String(Math.floor(stats.timeOfDay * 24)).padStart(2, '0')}:${
      String(Math.floor((stats.timeOfDay * 24 % 1) * 60)).padStart(2, '0')}`
    : '--:--';

  const costChips = (cost: Partial<Record<string, number>>) => (
    <span className="world-cost">
      {Object.entries(cost).map(([m, n]) => {
        const def = MATERIALS[m as keyof typeof MATERIALS];
        const have = world.materials[m as keyof typeof MATERIALS];
        return (
          <span key={m} className={have >= (n ?? 0) ? 'ok' : 'missing'}>
            {def.icon} {have}/{n}
          </span>
        );
      })}
    </span>
  );

  const tabs: {
    id: Panel; icon: typeof Hammer; label: StringKey;
  }[] = [
    { id: 'build', icon: Hammer, label: 'worldBuild' },
    { id: 'quests', icon: ScrollText, label: 'worldQuests' },
    { id: 'creatures', icon: PawPrint, label: 'worldCreatures' },
    { id: 'story', icon: BookOpen, label: 'worldStory' },
    { id: 'shop', icon: ShoppingBag, label: 'shopTitle' },
    { id: 'credits', icon: Info, label: 'worldCredits' },
  ];

  const region = stats?.region ?? 'first-map';
  const regionKey: StringKey = region === 'continent' ? 'regionContinent'
    : region === 'island' ? 'regionIsland'
      : region === 'sea' ? 'regionSea' : 'regionFirstMap';
  // Honest compass (harvest #16): heading + bearing to the continent
  // derive from the same measured hero position/heading as the world.
  const currentRegion = stats ? regionAt(stats.heroX, stats.heroZ) : null;
  const visitedRegions = world.continent?.visitedRegions ?? [];
  useEffect(() => {
    if (currentRegion) markRegionVisited(currentRegion.n);
  }, [currentRegion?.n, markRegionVisited]); // eslint-disable-line
  useEffect(() => {
    engineRef.current?.setFrozen(fullMapOpen);
  }, [fullMapOpen]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        setFullMapOpen((o) => !o);
      } else if (e.key.toLowerCase() === 'c') {
        setWaypoint(null);
      } else if (e.key === 'Escape') {
        setFullMapOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setWaypoint]);
  useEffect(() => {
    if (waypoint && stats && Math.hypot(
      stats.heroX - waypoint.x, stats.heroZ - waypoint.z) < 8) {
      setWaypoint(null);
      sfx.receipt();
    }
  }, [stats, waypoint]);
  const nearGate = stats
    ? Math.hypot(stats.heroX - GATE_SITE.x, stats.heroZ - GATE_SITE.z) < 34
    : false;
  const gateState = gateCheck(power, blackStones, gateOpen);
  const nearSite = nearDistrict
    ? layout.districts.find((d) => d.id === nearDistrict.id) : null;
  const objectiveTarget = waypoint
    ?? (nearSite ? { x: nearSite.x, z: nearSite.z } : null);
  const objectiveBearing = objectiveTarget
    ? Math.round(((Math.atan2(
      objectiveTarget.x - (stats?.heroX ?? 0),
      -(objectiveTarget.z - (stats?.heroZ ?? 0))) * 180) / Math.PI
      + 360) % 360)
    : null;

  const overlayOpen = menuOpen || panel !== null || encounter !== null
    || examWave !== null || fullMapOpen;
  const objectiveKey = region === 'continent'
    ? 'objectiveContinent' : 'objectiveGate';
  // Weekly event + objective changes surface as one toast, not a card.
  const weeklyToastShown = useRef(false);
  useEffect(() => {
    if (weeklyToastShown.current) return;
    weeklyToastShown.current = true;
    const timer = window.setTimeout(() => {
      setToastQueue((q) => (q.length > 0 ? q : [...q,
        `🎪 ${t(lang, 'worldEvent')}: ${tr ? event.nameTr : event.nameAr}`]));
    }, 1600);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const prevObjective = useRef(objectiveKey);
  useEffect(() => {
    if (prevObjective.current === objectiveKey) return;
    prevObjective.current = objectiveKey;
    showToast(`🎯 ${t(lang, objectiveKey)}`);
  }, [objectiveKey, lang, showToast]);
  const nightToastShown = useRef(false);
  useEffect(() => {
    if (night.threat === 'danger' && isDusk && !nightToastShown.current) {
      nightToastShown.current = true;
      showToast(`👹 ${t(lang, 'worldNightDanger')} (${
        night.unreviewedDue.length})`);
    }
    if (night.threat !== 'danger') nightToastShown.current = false;
  }, [night.threat, night.unreviewedDue.length, isDusk, lang, showToast]);

  if (failed) {
    return <p className="world-failed" data-testid="world-failed">{t(lang, 'worldNoWebgl')}</p>;
  }
  return (
    <div className="world-wrap" data-testid="world-wrap"
      data-region={region} data-sea-gate={gate.canCross ? 'open' : 'closed'}
      data-sea-denied={seaDeniedAt > 0 ? '1' : '0'}
      data-black-stones={blackStones}
      data-gate-open={gateOpen ? '1' : '0'}>
      <div className="world-host" ref={hostRef} />

      {/* Always-on HUD only: back, vitals, compass, radar, joystick,
          one menu button + contextual chip. Hidden under any overlay. */}
      <div className={overlayOpen || placing
        ? 'world-hud-layer hud-hidden' : 'world-hud-layer'}>
        <button type="button" className="world-back" data-testid="world-back"
          aria-label={t(lang, 'back')} onClick={() => go('home')}>
          <ArrowLeft size={20} />
        </button>
        <div className="world-vitals" data-testid="world-power">
          <span className="world-level-badge">
            <small>{tr ? 'SEVİYE' : 'المستوى'}</small>
            <strong>{power.level}</strong>
          </span>
          <span className="world-vitals-main">
            <span className="world-xp-text">
              ⚡ {power.xp}/{power.maxXp} XP
            </span>
            <span className="world-xp-bar">
              <div style={{ width: `${Math.round(power.fraction * 100)}%` }} />
            </span>
            <span className="world-sea-line" data-testid="world-sea-progress">
              🌊 {power.masteredCount}/{power.seaMasteredRequired}
              {gate.canCross ? ' ✅' : ''}
            </span>
            {mountItem && stats && (
              <span className="world-stamina-line" data-testid="world-stamina">
                {mountItem.icon} {Math.round(stats.stamina * 100)}%
              </span>
            )}
            {power.decay > 0 && (
              <span className="world-decay" data-testid="world-decay">
                ⚠️ -{power.decay} XP
              </span>
            )}
          </span>
          <span className="world-vitals-side">
            <span data-testid="world-tokens">🪙 {world.economy.tokens}</span>
            <span data-testid="world-stones">
              ⚫ {blackStones}/{BLACK_STONES_REQUIRED}
            </span>
          </span>
        </div>
        {isDusk && night.threat === 'danger' && (
          <div className="world-night-chip" data-testid="world-night">
            👹 {night.unreviewedDue.length}
          </div>
        )}
        <CompassStrip heading={stats?.heading ?? Math.PI}
          objectiveBearing={objectiveBearing} lang={lang} />
        <Radar heroX={stats?.heroX ?? 0} heroZ={stats?.heroZ ?? 0}
          heading={stats?.heading ?? Math.PI}
          visited={visitedRegions} waypoint={waypoint}
          objective={objectiveTarget}
          caption={objectiveTarget
            ? `${waypoint ? '📍' : '⚔️'} ${Math.round(Math.hypot(
              objectiveTarget.x - (stats?.heroX ?? 0),
              objectiveTarget.z - (stats?.heroZ ?? 0)))}m`
            : region === 'sea' ? '🌊'
              : region === 'continent' ? '⚔️'
                : (currentRegion
                  ? `${currentRegion.n}/15`
                  : (tr ? 'Ana Ada' : 'الجزيرة الرئيسية'))}
          zoom={radarZoom} lang={lang}
          onToggleZoom={() => setRadarZoom((z) => (z <= 60 ? 110 : 45))}
          onOpenMap={() => setFullMapOpen(true)} />
        {!overlayOpen && toastQueue[0] && (
          <div className="world-toast" data-testid="world-toast">
            {toastQueue[0]}
          </div>
        )}
        <div className="world-bottom-end">
          {stats?.sailing ? (
            <span className="world-context-pill" data-testid="world-sailing">
              ⛵ {tr ? 'Yelken' : 'إبحار'}
            </span>
          ) : region === 'sea' ? (
            <span className="world-context-pill" data-testid="world-swimming">
              🏊 {tr ? 'Yüzme' : 'سباحة'}
            </span>
          ) : mountItem ? (
            <span className="world-context-pill" data-testid="world-riding">
              {mountItem.icon} {tr ? mountItem.nameTr : mountItem.nameAr}
            </span>
          ) : null}
          {prox.poiId ? (
            <button type="button" className="world-chip"
              data-testid="world-interact"
              onClick={() => engineRef.current?.interact()}>
              <Sparkles size={19} />
              {claimedPois.has(prox.poiId) ? '✅ ' : ''}
              {prox.poiDistrictId === 'continent'
                ? t(lang, 'examTitle') : t(lang, 'worldInteract')}
            </button>
          ) : nearGate ? (
            <button type="button" className="world-chip"
              data-testid="world-gate-button"
              onClick={() => setPanel('gate')}>
              ⛩️ {t(lang, 'gateTitle')}
              <small>⚫ {blackStones}/{BLACK_STONES_REQUIRED}</small>
            </button>
          ) : nearDistrict ? (
            <button type="button" className="world-chip"
              data-testid="world-near"
              style={{ borderColor: nearDistrict.color }}
              onClick={() => setPanel('city')}>
              {nearState?.mystery === 'unknown'
                ? `❓ ${t(lang, 'worldDistrictUnknown')}`
                : `${nearDistrict.icon} ${
                  tr ? nearDistrict.nameTr : nearDistrict.nameAr}`}
              {nearState && !nearState.unlocked ? ' 🔒' : ''}
              {nearState && (
                <small>
                  {nearState.mastered}/{nearState.total}
                  {LESSON_CITIES[nearDistrict.id]
                    ? ` · ${LESSON_CITIES[nearDistrict.id]?.mayorIcon} ${
                      tr ? LESSON_CITIES[nearDistrict.id]?.mayorTr
                        : LESSON_CITIES[nearDistrict.id]?.mayorAr}`
                    : ''}
                </small>
              )}
            </button>
          ) : null}
          <button type="button" className="world-jump-btn"
            data-testid="world-jump"
            aria-label={tr ? 'Zıpla' : 'اقفز'}
            onPointerDown={(e) => { e.preventDefault(); jump(); }}>
            <ChevronsUp size={26} />
          </button>
          <button type="button" className="world-menu-btn"
            data-testid="world-menu-btn" aria-label={tr ? 'Menü' : 'القائمة'}
            onClick={() => setMenuOpen(true)}>
            <LayoutGrid size={26} />
          </button>
        </div>
      </div>

      {placing && !overlayOpen && (
        <div className="world-buildbar" data-testid="world-buildbar">
          <span>{BUILDING_BY_ID[placing].icon} {t(lang, 'worldPlaceHint')}</span>
          <button type="button" className="world-place" data-testid="world-place"
            onClick={() => {
              const ghost = engineRef.current?.ghostPlacement(placing);
              if (!ghost) return;
              const clampGrid = (v: number) => Math.max(-6, Math.min(6, v));
              const rot = ((Math.round((ghost.rotationY ?? 0) / (Math.PI / 2)) % 4) + 4) % 4;
              const ok = placeWorldBuilding(placing, {
                x: clampGrid(Math.round(ghost.x / GRID_SPACING)),
                z: clampGrid(Math.round(ghost.z / GRID_SPACING)),
                rot: rot as 0 | 1 | 2 | 3,
              });
              if (ok) setPlacing(null);
              else showToast(`🚫 ${t(lang, 'worldOccupied')}`);
            }}>
            {t(lang, 'worldPlace')}
          </button>
          <button type="button" className="world-tool"
            onClick={() => setPlacing(null)}>
            {t(lang, 'worldClose')}
          </button>
        </div>
      )}
      {!overlayOpen && (
        <div
          className={`world-joystick${
            knob.x !== 0 || knob.y !== 0 ? ' active' : ''}${
            sprinting ? ' sprinting' : ''}`}
          style={{ zIndex: 6 }}
          ref={joyRef} data-testid="world-joystick"
          data-sprint={sprinting ? '1' : '0'}
          role="application" aria-label="joystick"
          onPointerDown={(e) => {
            joyPointer.current = e.pointerId;
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
            joyMove(e);
          }}
          onPointerMove={joyMove}
          onPointerUp={joyEnd}
          onPointerCancel={joyEnd}
        >
          <div className="world-knob"
            style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
        </div>
      )}

      {menuOpen && !panel && (
        <section className="world-sheet" data-testid="world-menu">
          <div className="world-sheet-inner">
            <header className="world-sheet-head">
              <strong>🌍 {t(lang, 'worldTitle')}</strong>
              <button type="button" className="world-icon-btn"
                aria-label={t(lang, 'worldClose')}
                data-testid="world-menu-close"
                onClick={() => setMenuOpen(false)}>
                <X size={20} />
              </button>
            </header>
            <div className="menu-status">
              <div className="menu-status-grid">
                <span className="menu-stat" data-testid="world-clock">
                  {isNight ? <Moon size={17} /> : <Sun size={17} />}
                  <strong>{clock}</strong>
                </span>
                <span className="menu-stat" data-testid="world-companions">
                  <PawPrint size={17} />
                  <strong>{capturedCount}</strong>
                </span>
                <span className="menu-stat" data-testid="world-materials">
                  <span>🧰</span>
                  <strong>{materialTotal}</strong>
                </span>
              </div>
              <p className="menu-line" data-testid="world-region">
                {region === 'continent' ? '⚔️' : region === 'island' ? '🏝️'
                  : region === 'sea' ? '🌊' : '🗺️'} {t(lang, regionKey)}
                <span className="dim" data-testid="world-current-region">
                  {' · '}{currentRegion
                    ? `${currentRegion.n}/15 ${tr
                      ? currentRegion.nameTr : currentRegion.nameAr}`
                    : `🏝️ ${t(lang, 'mainIsle')}`}
                </span>
              </p>
              <p className="menu-line" data-testid="world-sea-goal">
                🌊 {t(lang, 'powerSeaGoal')}: {power.masteredCount}/
                {power.seaMasteredRequired} {t(lang, 'powerMastered')}
                {' · '}⚡{power.xp}/{power.seaXpRequired}
                {gate.canCross ? ' ✅' : ''}
              </p>
              <div className="world-progress">
                <div style={{ width: `${Math.round(power.fraction * 100)}%` }} />
              </div>
              <p className="menu-line" data-testid="world-objective">
                🎯 {t(lang, objectiveKey)}
              </p>
              <p className="menu-line" data-testid="world-weekly">
                🎪 {t(lang, 'worldEvent')}:{' '}
                <strong>{tr ? event.nameTr : event.nameAr}</strong>
                <span className="dim">
                  {' — '}{tr ? event.descTr : event.descAr}
                </span>
              </p>
              {(isDusk || night.threat === 'danger') && (
                <p className="menu-line" data-testid="world-night-menu">
                  {night.threat === 'safe'
                    ? `🌙 ${t(lang, 'worldNightSafe')}`
                    : night.threat === 'danger'
                      ? `👹 ${t(lang, 'worldNightDanger')} (${night.unreviewedDue.length})`
                      : `🌆 ${t(lang, 'worldNightUneasy')} (${night.unreviewedDue.length})`}
                </p>
              )}
              {power.decay > 0 && (
                <p className="menu-line" data-testid="world-decay-menu">
                  ⚠️ {t(lang, 'powerDecay')}: -{power.decay} XP · {
                    revenge.revengeCount} {t(lang, 'powerRevenge')}
                </p>
              )}
            </div>
            <div className="menu-grid" role="tablist">
              {tabs.map(({ id, icon: Icon, label }) => (
                <button key={id} type="button" role="tab"
                  aria-selected={panel === id} className="menu-tile"
                  data-testid={id === 'build' ? 'world-build' : `world-tab-${id}`}
                  onClick={() => { setMenuOpen(false); setPanel(id); }}>
                  <Icon size={30} />
                  <span>{t(lang, label)}</span>
                </button>
              ))}
            </div>
            <div className="menu-toggles">
              <button type="button" className="world-tool" aria-pressed={rain}
                data-testid="world-rain" onClick={() => setRain((r) => !r)}>
                <CloudRain size={18} /> {t(lang, 'worldRain')}
              </button>
              <button type="button" className="world-tool"
                data-testid="world-daynight"
                onClick={() => engineRef.current?.setTimeOfDay(isNight ? 0.38 : 0.9)}>
                {isNight ? <Sun size={18} /> : <Moon size={18} />}{' '}
                {t(lang, isNight ? 'worldDay' : 'worldNight')}
              </button>
              <button type="button" className="world-tool"
                data-testid="lang-toggle" aria-pressed={lang === 'ar'}
                onClick={() => setLang(lang === 'tr' ? 'ar' : 'tr')}>
                <Languages size={18} /> {lang === 'tr' ? 'عربي' : 'TR'}
              </button>
            </div>
            <p className="world-note">{t(lang, 'worldHint')}</p>
            <p className="world-note">
              {tr
                ? 'Kumandayı kenara it: koş · ⬆ düğmesi: zıpla'
                : 'ادفع عصا التحكم إلى الحافة: اركض · زر ⬆: اقفز'}
            </p>
            {stats && (
              <p className="menu-stats-footer" data-testid="world-stats">
                {stats.fps}fps · {stats.drawCalls}dc · {stats.glbModels}glb
              </p>
            )}
          </div>
        </section>
      )}

      {panel && (
        <section className="world-sheet" data-testid="world-panel">
          <div className="world-sheet-inner">
          <header className="world-sheet-head">
            <button type="button" className="world-icon-btn flip-rtl"
              aria-label={tr ? 'Menü' : 'القائمة'}
              data-testid="world-panel-menu"
              onClick={() => { setPanel(null); setMenuOpen(true); }}>
              <ArrowLeft size={20} />
            </button>
            <strong>
              {panel === 'city'
                ? `${nearDistrict?.icon ?? '🏙️'} ${
                  tr ? nearDistrict?.nameTr : nearDistrict?.nameAr}`
                : panel === 'gate' ? `⛩️ ${t(lang, 'gateTitle')}`
                  : t(lang, tabs.find((x) => x.id === panel)?.label ?? 'worldTitle')}
            </strong>
            <button type="button" className="world-icon-btn"
              aria-label={t(lang, 'worldClose')}
              data-testid="world-panel-close" onClick={() => setPanel(null)}>
              <X size={20} />
            </button>
          </header>

          {panel === 'gate' && (
            <div data-testid="world-gate-panel">
              <div className="gate-sockets" data-testid="gate-sockets">
                {Array.from({ length: BLACK_STONES_REQUIRED }, (_, i) => (
                  <span key={i} className={
                    gateOpen || i < blackStones
                      ? 'gate-socket filled' : 'gate-socket'}>
                    ⚫
                  </span>
                ))}
              </div>
              <p className="world-note">
                ⚫ {t(lang, 'gateStones')}: {blackStones}/
                {BLACK_STONES_REQUIRED}
                {' · '}⚡ {power.masteredCount}/{power.seaMasteredRequired}
                {' · '}{power.xp}/{power.seaXpRequired} XP
              </p>
              {!power.seaReady && (
                <p className="world-note">🌊 {t(lang, 'gateNeedPower')}</p>
              )}
              {blackStones < BLACK_STONES_REQUIRED && (
                <p className="world-note">
                  ⚔️ {t(lang, 'gateNeedStones')}
                </p>
              )}
              {gateOpen ? (
                <div data-testid="math2-teaser">
                  <p className="world-note">
                    ✨ {t(lang, 'gateOpened')}
                  </p>
                  <p className="world-note">{t(lang, 'math2Teaser')}</p>
                </div>
              ) : (
                <button type="button"
                  className="world-action world-action-big"
                  data-testid="gate-socket-button"
                  disabled={!gateState.canOpen}
                  onClick={() => {
                    if (socketGate()) {
                      sfx.victory();
                      showToast(`⛩️ ${t(lang, 'gateOpened')}`);
                    }
                  }}>
                  ⛩️ {t(lang, 'gateSocket')}
                </button>
              )}
              <button type="button" className="world-action world-action-big"
                data-testid="world-final-war"
                onClick={() => startFinalWar()}>
                ⚔️ {t(lang, 'finalWarStart')} — {
                  tr ? FINAL_REGION.nameTr : FINAL_REGION.nameAr}
              </button>
            </div>
          )}

          {panel === 'city' && nearDistrict && LESSON_CITIES[nearDistrict.id] && (
            <div data-testid="world-city-panel">
              <p className="world-note">
                🏙️ {t(lang, 'cityTitle')} · {
                  LESSON_CITIES[nearDistrict.id]?.mayorIcon} {
                  t(lang, 'cityMayor')}: {
                  tr ? LESSON_CITIES[nearDistrict.id]?.mayorTr
                    : LESSON_CITIES[nearDistrict.id]?.mayorAr}
              </p>
              <p className="world-note">
                📚 {t(lang, 'cityLesson')}: {
                  tr ? LESSON_CITIES[nearDistrict.id]?.lessonTr
                    : LESSON_CITIES[nearDistrict.id]?.lessonAr}
              </p>
              <button type="button" className="world-action world-action-big"
                data-testid="world-city-expedition"
                onClick={() => launch(nearDistrict.id)}>
                <Swords size={20} /> {t(lang, 'worldExpedition')} — {
                  tr ? nearDistrict.nameTr : nearDistrict.nameAr}
              </button>
              <h4>{t(lang, 'cityRules')}</h4>
              {RULES.filter((r) => r.district === nearDistrict.id)
                .map((r) => (
                  <article key={r.id} className="world-card">
                    <div className="world-card-main">
                      <span className="world-card-icon">{nearDistrict.icon}</span>
                      <div>
                        <strong>{tr ? r.nameTr : r.nameAr}</strong>
                        <p>{r.topic}</p>
                      </div>
                    </div>
                    <span>
                      {chain.rules[r.id]?.correctSessions.length
                        ? `✅ ${chain.rules[r.id]?.correctSessions.length}`
                        : '⬜'}
                    </span>
                  </article>
                ))}
            </div>
          )}

          {panel === 'build' && (
            <div data-testid="world-build-panel">
              <div className="world-material-row">
                {MATERIAL_IDS.map((m) => (
                  <span key={m} className="world-pill">
                    {MATERIALS[m].icon} {tr ? MATERIALS[m].nameTr : MATERIALS[m].nameAr}
                    {' '}{world.materials[m]}
                  </span>
                ))}
              </div>
              <p className="world-note">{t(lang, 'worldMaterialsNote')}</p>
              {BUILDINGS.map((def) => {
                const built = world.buildings[def.id];
                const craftable = canCraft(world, def.id);
                const upCost = built && built.level < MAX_BUILDING_LEVEL
                  ? upgradeCost(def.id, built.level) : null;
                return (
                  <article key={def.id} className="world-card">
                    <div className="world-card-main">
                      <span className="world-card-icon">{def.icon}</span>
                      <div>
                        <strong>{tr ? def.nameTr : def.nameAr}</strong>
                        {built && (
                          <span> {'⭐'.repeat(built.level)} {t(lang, 'worldLevel')} {built.level}</span>
                        )}
                        <p>{tr ? def.descTr : def.descAr}</p>
                        {!built && def.requires && !world.buildings[def.requires] && (
                          <p>🔒 {t(lang, 'worldRequires')}: {
                            tr ? BUILDING_BY_ID[def.requires].nameTr
                              : BUILDING_BY_ID[def.requires].nameAr}</p>
                        )}
                        {!built && costChips(def.cost)}
                        {upCost && costChips(upCost)}
                      </div>
                    </div>
                    <div className="world-card-actions">
                      {!built && (
                        <button type="button" className="world-action"
                          disabled={!craftable}
                          data-testid={`world-craft-${def.id}`}
                          onClick={() => {
                            const ok = craftWorldBuilding(
                              def.id, DEFAULT_SLOT[def.id])
                              || craftWorldBuilding(def.id, null);
                            if (ok && !useGame.getState().world
                              .buildings[def.id]?.placement) {
                              setPanel(null);
                              setPlacing(def.id);
                            }
                          }}>
                          🔨 {t(lang, 'worldCraft')}
                        </button>
                      )}
                      {built && upCost && (
                        <button type="button" className="world-action"
                          data-testid={`world-upgrade-${def.id}`}
                          onClick={() => upgradeWorldBuilding(def.id)}>
                          ⬆️ {t(lang, 'worldUpgrade')}
                        </button>
                      )}
                      {built && (
                        <button type="button" className="world-action"
                          data-testid={`world-move-${def.id}`}
                          onClick={() => { setPanel(null); setPlacing(def.id); }}>
                          📍 {t(lang, 'worldMove')}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {panel === 'quests' && (
            <div data-testid="world-quests">
              <button type="button" className="world-action world-action-big"
                data-testid="world-expedition-daily"
                onClick={() => launch()}>
                <Swords size={20} /> {t(lang, 'worldDailyExpedition')}
              </button>
              <h4>{t(lang, 'encFastTravel')}</h4>
              <div className="world-material-row">
                <button type="button" className="world-tool"
                  data-testid="world-travel-base"
                  onClick={() => {
                    engineRef.current?.teleport(0, 9);
                    setPanel(null);
                  }}>🏠 {t(lang, 'worldBase')}</button>
                {layout.districts.map((d) => {
                  const info = DISTRICTS.find((x) => x.id === d.id);
                  const isLocked = locked.includes(d.id);
                  return (
                    <button key={d.id} type="button" className="world-tool"
                      disabled={isLocked}
                      data-testid={`world-travel-${d.id}`}
                      onClick={() => {
                        engineRef.current?.teleport(d.x, d.z + 10);
                        setPanel(null);
                      }}>
                      {isLocked ? '🔒' : info?.icon} {
                        tr ? info?.nameTr : info?.nameAr}
                    </button>
                  );
                })}
                <button type="button" className="world-tool"
                  disabled={!ownsShip(world.economy)}
                  data-testid="world-travel-island"
                  onClick={() => {
                    engineRef.current?.teleport(
                      layout.island.x, layout.island.z + 8);
                    setPanel(null);
                  }}>
                  🏝️ {t(lang, 'regionIsland')}
                </button>
                <button type="button" className="world-tool"
                  disabled={!gate.canCross}
                  data-testid="world-travel-continent"
                  onClick={() => {
                    engineRef.current?.teleport(
                      layout.seaChannel.x1 + 14, 0);
                    setPanel(null);
                  }}>
                  {gate.canCross ? '⚔️' : '🔒'} {t(lang, 'regionContinent')}
                  {' '}({power.masteredCount}/{power.seaMasteredRequired})
                </button>
              </div>
              <h4>🗺️ 1–15 {t(lang, 'regionNow')}</h4>
              <div className="world-material-row">
                {REGIONS.map((r) => (
                  <button key={r.id} type="button" className="world-tool"
                    data-testid={`world-travel-region-${r.n}`}
                    title={tr ? r.nameTr : r.nameAr}
                    onClick={() => {
                      engineRef.current?.teleport(r.x, r.z + r.radius * 0.5);
                      setPanel(null);
                    }}>
                    {r.n}
                  </button>
                ))}
                <button type="button" className="world-tool"
                  data-testid="world-travel-gate"
                  disabled={!ownsShip(world.economy)}
                  onClick={() => {
                    engineRef.current?.teleport(
                      GATE_SITE.x, GATE_SITE.z - 24);
                    engineRef.current?.setHeading(0);
                    setPanel(null);
                  }}>
                  ⛩️ GATE
                </button>
              </div>
              <button type="button" className="world-action world-action-big"
                data-testid="world-final-war-quests"
                onClick={() => startFinalWar()}>
                ⚔️ {t(lang, 'finalWarStart')}
              </button>
              <p className="world-note">{t(lang, 'shopIsland')}</p>
              <h4>{t(lang, 'encCatalogue')}</h4>
              <p className="world-note">{t(lang, 'encCatalogueNote')}</p>
              <div className="world-material-row">
                {ENCOUNTER_TYPES.map((enc) => (
                  <button key={enc.id} type="button" className="world-tool"
                    data-testid={`world-encounter-${enc.id}`}
                    onClick={() => startEncounter(enc.id)}>
                    {enc.icon} {tr ? enc.nameTr : enc.nameAr}
                  </button>
                ))}
              </div>
              {world.quests.list.map((q) => (
                <article key={q.id} className="world-card">
                  <div className="world-card-main">
                    <span className="world-card-icon">
                      {q.rarity === 'epic' ? '🌟' : q.rarity === 'rare' ? '💎' : '📜'}
                    </span>
                    <div>
                      <strong>{tr ? q.titleTr : q.titleAr}</strong>
                      <p>{tr ? q.descTr : q.descAr}</p>
                      <div className="world-progress">
                        <div style={{
                          width: `${Math.min(100, (q.progress / q.target) * 100)}%`,
                        }} />
                      </div>
                      <p>{q.progress}/{q.target} · +{q.rewardInsight} ✨</p>
                      {q.cliffhanger && story.cliffhanger && (
                        <p>🔮 {tr ? story.cliffhanger.teaserTr
                          : story.cliffhanger.teaserAr}</p>
                      )}
                    </div>
                  </div>
                  <div className="world-card-actions">
                    {q.claimed
                      ? <span>✅</span>
                      : (
                        <button type="button" className="world-action"
                          disabled={q.progress < q.target}
                          data-testid={`world-quest-claim-${q.id}`}
                          onClick={() => claimWorldQuest(q.id)}>
                          🎁 {t(lang, 'chainClaim')}
                        </button>
                      )}
                  </div>
                </article>
              ))}
            </div>
          )}

          {panel === 'creatures' && (
            <div data-testid="world-creatures">
              {capturedCount === 0 && (
                <p className="world-note">{t(lang, 'worldWildNote')}</p>
              )}
              <button type="button" className="world-action world-action-big"
                data-testid="world-collect-work"
                onClick={() => {
                  const insight = collectWorldWork();
                  showToast(insight > 0
                    ? `✨ +${insight} ${t(lang, 'worldWorkCollected')}`
                    : `💤 ${t(lang, 'worldWorkNone')}`);
                }}>
                🧺 {t(lang, 'worldWork')}
              </button>
              {album.map((entry) => {
                const sp = entry.species;
                const state = world.creatures[sp.id];
                const vitKey: StringKey = entry.vitality.state === 'awake'
                  ? 'worldAwake' : entry.vitality.state === 'drowsy'
                    ? 'worldDrowsy' : entry.vitality.state === 'sleeping'
                      ? 'worldSleeping' : 'worldWeakened';
                return (
                  <article key={sp.id} className="world-card">
                    <div className="world-card-main">
                      <span className={`world-card-icon${
                        entry.mystery === 'silhouette' ? ' silhouette' : ''}`}>
                        {entry.mystery === 'unknown' ? '❓' : sp.icon}
                      </span>
                      <div>
                        <strong>
                          {entry.captured
                            ? (tr ? sp.stageNamesTr[entry.stage - 1]
                              : sp.stageNamesAr[entry.stage - 1])
                            : entry.mystery === 'silhouette'
                              ? t(lang, 'worldSilhouetteCreature')
                              : t(lang, 'worldUnknownCreature')}
                        </strong>
                        {entry.captured && (
                          <p>
                            {t(lang, 'worldStage')} {entry.stage}/3 · {
                              t(lang, 'worldLevel')} {entry.level} · {
                              t(lang, vitKey)}
                          </p>
                        )}
                        <div className="world-progress">
                          <div style={{ width: `${Math.round(entry.avg * 100)}%` }} />
                        </div>
                        {entry.captured && <p>{tr ? sp.descTr : sp.descAr}</p>}
                      </div>
                    </div>
                    {entry.captured && state && (
                      <div className="world-card-actions">
                        <button type="button" className="world-action"
                          data-testid={`world-job-${sp.id}`}
                          onClick={() => {
                            const next = JOBS[
                              (JOBS.indexOf(state.job) + 1) % JOBS.length];
                            if (next) setCreatureJob(sp.id, next);
                          }}>
                          {t(lang, 'worldJob')}: {t(lang, JOB_KEY[state.job])} ↻
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
              {HYBRIDS.map((hy) => {
                const unlocked = world.hybrids.includes(hy.id);
                return (
                  <article key={hy.id} className="world-card">
                    <div className="world-card-main">
                      <span className="world-card-icon">
                        {unlocked ? hy.icon : '🥚'}
                      </span>
                      <div>
                        <strong>{unlocked
                          ? (tr ? hy.nameTr : hy.nameAr) : '???'}</strong>
                        <p>{unlocked
                          ? (tr ? hy.descTr : hy.descAr)
                          : hy.requiresRules.map((id) => {
                            const r = RULE_BY_ID[id];
                            return r ? (tr ? r.nameTr : r.nameAr) : id;
                          }).join(' + ')}</p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {panel === 'story' && (
            <div data-testid="world-story">
              {story.unlocked.map((ch) => (
                <article key={ch.id} className="world-card">
                  <div className="world-card-main">
                    <span className="world-card-icon">📖</span>
                    <div>
                      <strong>{tr ? ch.titleTr : ch.titleAr}</strong>
                      <p>{tr ? ch.bodyTr : ch.bodyAr}</p>
                    </div>
                  </div>
                </article>
              ))}
              {story.cliffhanger && (
                <article className="world-card mystery">
                  <div className="world-card-main">
                    <span className="world-card-icon">🔮</span>
                    <div>
                      <strong>{t(lang, 'worldNextChapter')}</strong>
                      <p>{tr ? story.cliffhanger.teaserTr
                        : story.cliffhanger.teaserAr}</p>
                    </div>
                  </div>
                </article>
              )}
            </div>
          )}

          {panel === 'shop' && (
            <div data-testid="world-shop">
              <p className="world-note">
                🪙 {t(lang, 'shopTokens')}: <strong>{world.economy.tokens}</strong>
                {' · '}⚡ {t(lang, 'powerXp')} {t(lang, 'level')} {power.level} · {power.xp}/{power.maxXp}
              </p>
              <p className="world-note">{t(lang, 'shopNote')}</p>
              <p className="world-note">{t(lang, 'powerNote')}</p>
              <p className="world-note">{t(lang, 'shopIsland')}</p>
              {([
                ['mount', 'shopStable'], ['ship', 'shopShipyard'],
                ['vehicle', 'shopVehicles'], ['cosmetic', 'shopCosmetics'],
                ['gear', 'shopGear'],
              ] as [ShopKind, StringKey][]).map(([kind, label]) => (
                <div key={kind}>
                  <h4>{t(lang, label)}</h4>
                  {SHOP_ITEMS.filter((i) => i.kind === kind).map((item) => {
                    const owned = world.economy.owned.includes(item.id);
                    const gatesOpen = districts.filter(
                      (d) => d.gateOpen).length;
                    const reason = buyCheck(
                      world.economy, item.id, power.level, gatesOpen);
                    const silhouette = !owned && reason !== 'ok'
                      && reason !== 'tokens';
                    const equipped = world.economy.mountId === item.id
                      || (item.id === 'hero-hat' && world.economy.hat)
                      || (item.capeColor !== undefined
                        && world.economy.capeColor === item.capeColor);
                    return (
                      <article key={item.id} className="world-card">
                        <div className="world-card-main">
                          <span className={`world-card-icon${
                            silhouette ? ' silhouette' : ''}`}>
                            {item.icon}
                          </span>
                          <div>
                            <strong>{tr ? item.nameTr : item.nameAr}</strong>
                            <p>{tr ? item.descTr : item.descAr}</p>
                            <p>
                              🪙 {item.price}
                              {item.levelGate > 1
                                && ` · ${t(lang, 'shopNeedLevel')} ${item.levelGate}`}
                              {item.gateGate > 0
                                && ` · 🚪×${item.gateGate}`}
                              {item.speedMul
                                && ` · 🏃×${item.speedMul}`}
                            </p>
                          </div>
                        </div>
                        <div className="world-card-actions">
                          {!owned && (
                            <button type="button" className="world-action"
                              disabled={reason !== 'ok'}
                              data-testid={`world-buy-${item.id}`}
                              onClick={() => {
                                const r = buyShopItem(item.id);
                                if (r === 'ok') {
                                  showToast(`${item.icon} ${
                                    tr ? item.nameTr : item.nameAr} ✅`);
                                }
                              }}>
                              🪙 {t(lang, 'shopBuy')}
                            </button>
                          )}
                          {owned && (item.kind === 'mount'
                            || item.kind === 'vehicle'
                            || item.kind === 'cosmetic') && (
                            <button type="button" className="world-action"
                              data-testid={`world-equip-${item.id}`}
                              onClick={() => equipShopItem(
                                equipped && (item.kind === 'mount'
                                  || item.kind === 'vehicle')
                                  ? null : item.id)}>
                              {equipped
                                ? `✅ ${t(lang, 'shopEquipped')}`
                                : t(lang, 'shopEquip')}
                            </button>
                          )}
                          {owned && item.kind !== 'mount'
                            && item.kind !== 'vehicle'
                            && item.kind !== 'cosmetic' && (
                            <span>✅ {t(lang, 'shopOwned')}</span>
                          )}
                          {!owned && reason === 'tokens' && (
                            <small>{t(lang, 'shopNeedTokens')}</small>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              ))}
            </div>
          )}

          {panel === 'credits' && (
            <div data-testid="world-credits">
              <p className="world-note">{t(lang, 'worldCreditsNote')}</p>
              <p className="world-note" data-testid="world-credits-count">
                🎨 {credits.length} GLB
              </p>
              <ul className="world-credits-list">
                {credits.map((c, i) => (
                  <li key={`${c.title}-${i}`}>
                    <strong>{c.title}</strong> — {c.author} · {c.license}
                  </li>
                ))}
              </ul>
            </div>
          )}
          </div>
        </section>
      )}

      {encounter && (
        <EncounterOverlay
          type={ENCOUNTER_BY_ID[encounter]}
          rules={pickEncounterRules(
            chain.rules, ENCOUNTER_BY_ID[encounter].ruleCount,
            `${encounter}|${today}`)}
          progress={chain.rules}
          lang={lang}
          firstEver={(world.encounters.completed[encounter] ?? 0) === 0}
          onFinish={finishEncounter}
        />
      )}

      {fullMapOpen && (
        <FullMap heroX={stats?.heroX ?? 0} heroZ={stats?.heroZ ?? 0}
          heading={stats?.heading ?? Math.PI}
          visited={visitedRegions} waypoint={waypoint} lang={lang}
          onWaypoint={(p) => {
            setWaypoint(p);
            if (p) showToast(`📍 ${p.x}, ${p.z}`);
          }}
          onTravelRegion={(n) => {
            const r = REGIONS.find((x) => x.n === n);
            if (r) {
              engineRef.current?.teleport(r.x, r.z + r.radius * 0.5);
              setFullMapOpen(false);
            }
          }}
          onClose={() => setFullMapOpen(false)} />
      )}
      {examWave && (
        <ExamWaveOverlay
          wave={examWave}
          lang={lang}
          alreadyClaimed={claimedWaves.has(examWave.id)}
          onFinish={finishExam}
        />
      )}

    </div>
  );
}
