import {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import {
  ArrowDown, ArrowLeft, ArrowUp, Backpack, BookOpen, CloudRain,
  Feather, Hammer, Heart, Info, Languages, LayoutGrid, ChevronsUp,
  Moon, PawPrint, ScrollText, Settings, ShoppingBag, Sparkles, Sun,
  Swords, Wind, X,
} from 'lucide-react';
import { create as createJoystick } from 'nipplejs';
import {
  DISTRICTS, FAMILY_COLOR, LESSON_CITIES, RULES, RULE_BY_ID,
} from '../lib/rules';
import { useGame } from '../lib/store';
import { registerBackHandler } from '../lib/backStack';
import { t, type StringKey } from '../lib/i18n';
import {
  BUILDINGS, BUILDING_BY_ID, CREATURE_BY_ID, CREATURE_BY_FAMILY,
  HYBRIDS, MATERIALS, MATERIAL_IDS, MAX_BUILDING_LEVEL, canCraft,
  creatureAlbum, districtStates, nightCheck, storyState, upgradeCost,
  weeklyEvent, type BuildingId, type CreatureJob, type WorldEvent,
} from '../lib/world';
import { heroXp, seaGateCheck, xpLossReimposes } from '../lib/power';
import { buildExamWaves, type ExamWave } from '../lib/continent';
import {
  BLACK_STONES_REQUIRED, FINAL_REGION, GATE_SITE, MAIN_ISLE, REGIONS,
  buildFinalWar, gateCheck, regionAt,
} from '../lib/regions';
import {
  setCombatLayer, setListenerHeading, setMusicMode, setRainAmbience, sfx,
} from '../lib/sound';
import { forgettingField, forgettingText } from '../lib/forgetting';
import { haptics } from '../lib/haptics';
import { WorldEngine } from '../world/engine';
import { buildLayout } from '../world/terrain';
import {
  ENCOUNTER_BY_ID, ENCOUNTER_TYPES, cooldownRemainingMs,
  encounterSites, pickEncounterRules,
  type EncounterTypeId,
} from '../lib/encounters';
import {
  MICRO_BEAT_TEXT, TELEGRAPH_SEC, directorResolved, directorTick,
  freshDirector, siteTrigger, type DirectorState, type MicroBeatKind,
} from '../lib/director';
import {
  CHALLENGES, CHALLENGE_FOR_ENCOUNTER, challengeDifficulty,
  planChallenge, type ChallengeKind, type ChallengePlan,
} from '../lib/challenges';
import { TUTORIAL_TEXT } from '../lib/tutorial';
import {
  RINGS, canTravelTo, clampTargetToTerritory, currentRing,
  effectivePassed, ringGateRuleIds, territoryName, territoryVerdict,
  unlockedRadius, type TerritoryCtx,
} from '../lib/rings';
import {
  BOND_TEXT, COMPANION_ABILITIES, PARTNER_SKILL_COST, TEAM_SLOTS,
  PERSONALITY_TEXT, RARITY_TEXT, STARTER_BENEFIT_CARDS, WILD_GUIDES,
  WORK_STATION, bondLevel, bondSkillRefund, canSummon,
  canUsePartnerSkill, companionBark, companionEncounterHelp,
  companionHelpLabel, companionJournal, companionNeeds,
  companionPersonality, companionRarity, normalizeTeam,
  partnerChargeText, starterBenefitCard, summonText,
  type BarkKind, type CompanionHelpKind,
} from '../lib/companions';
import {
  SHOP_ITEMS, SHOP_BY_ID, buyCheck, ownsShip, shipSpeed, type ShopKind,
} from '../lib/economy';
import { EncounterOverlay, type EncounterResult } from './Encounter';
import {
  JOB_COUNTER, JOB_FINISHERS, TILE_HIT_DMG, companionAutoCooldown,
  companionAutoDamage, companionProductionBonus, counterReport,
  productionStrike, softLockGuard, summonCombatProfile,
  SUMMON_COMBAT_ROLES, type CompanionCombatProfile,
  type EnemyKind,
} from '../lib/summonCombat';
import { understandingState } from '../lib/understanding';
import {
  TOAST_PRIORITY, enqueueToast, type ToastItem,
} from '../lib/toastQueue';
import { isMastered, masteryFraction } from '../lib/chain';
import {
  BUILD_CATEGORY, BUILD_CATEGORY_TEXT, captureReadout,
  centreBandWinner, hudFaded, slotState, sortUnlocks,
  type BuildCategory, type UnlockFact,
} from '../lib/uiGrammar';
import { BagPanel } from './BagPanel';
import { CreatureBox } from './CreatureBox';
import {
  ENEMY_ASSET, ExamWaveOverlay, type ExamWaveResult,
} from './ExamWave';
import {
  CompassStrip, FullMap, Radar, type EnemyPing,
} from './MapHud';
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
type Panel = 'bag' | 'build' | 'quests' | 'creatures' | 'story'
  | 'credits' | 'shop' | 'city' | 'gate' | 'codex' | 'options';

// ---- v2.4 engine contract (parallel chunk; every member optional
// here so this shell compiles/runs before/without it, and keeps
// compiling once the fields land in world/types) ----
interface EngineV24 {
  dodge?: () => void;
  setCrouch?: (on: boolean) => void;
  contextAction?: () => void;
  attack?: () => void;
  heroState?: string;
}
type StatsV24 = WorldStats & {
  heroState?: string;
  /** 0..1 fraction (or points if heroMaxHp present). */
  heroStamina?: number;
  /** 0..1 fraction, or points (see heroMaxHp; >1 without max = /100). */
  heroHp?: number;
  heroMaxHp?: number;
  /** 0 calm, 1 suspicious (?), 2 aggro (!). */
  enemyAlert?: number;
  nearestEnemyDist?: number | null;
  enemies?: EnemyPing[];
};
/** Normalize hero HP to a 0..1 fraction whatever scale engine uses. */
function hpFraction(hp?: number, maxHp?: number): number | null {
  if (hp === undefined || !Number.isFinite(hp)) return null;
  const f = maxHp && maxHp > 0 ? hp / maxHp : hp <= 1 ? hp : hp / 100;
  return Math.min(1, Math.max(0, f));
}
type HeroMode = 'ground' | 'air' | 'glide' | 'swim' | 'dive'
  | 'climb' | 'ledge' | 'crouch' | 'ride' | 'death';
function heroMode(state: string | undefined, sailing: boolean): HeroMode {
  if (sailing) return 'ride';
  const s = (state ?? '').toLowerCase();
  if (s.includes('death') || s.includes('dead')) return 'death';
  if (s.includes('dive') || s.includes('underwater')) return 'dive';
  if (s.includes('swim') || s.includes('tread') || s.includes('wade')
    || s.includes('water')) return 'swim';
  if (s.includes('ledge') || s.includes('hang') || s.includes('mantle')) return 'ledge';
  if (s.includes('climb') || s.includes('wall')) return 'climb';
  if (s.includes('glid')) return 'glide';
  if (s.includes('air') || s.includes('fall') || s.includes('jump')) return 'air';
  if (s.includes('crouch') || s.includes('sneak')) return 'crouch';
  if (s.includes('ride') || s.includes('mount') || s.includes('sail')) return 'ride';
  return 'ground';
}
/** Context-button label per hero mode (local strings; i18n owned
 * elsewhere — move to i18n keys when coordinator adds them). */
const CONTEXT_LABEL: Record<HeroMode, { tr: string; ar: string }> = {
  ground: { tr: 'Zıpla', ar: 'اقفز' },
  air: { tr: 'Yavaşça in', ar: 'انزل ببطء' },
  glide: { tr: 'İn', ar: 'انزل' },
  swim: { tr: 'Dal', ar: 'اغطس' },
  dive: { tr: 'Yüzeye çık', ar: 'اصعد' },
  climb: { tr: 'Bırak', ar: 'اترك' },
  ledge: { tr: 'Tırman', ar: 'تسلّق' },
  crouch: { tr: 'Kalk', ar: 'انهض' },
  ride: { tr: 'Zıpla', ar: 'اقفز' },
  death: { tr: 'Zıpla', ar: 'اقفز' },
};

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
  const markPlaceVisited = useGame((s) => s.markPlaceVisited);
  const settings = useGame((s) => s.settings);
  const ensureTutorialState = useGame((s) => s.ensureTutorialState);
  const advanceTutorialState = useGame((s) => s.advanceTutorialState);
  const skipTutorialState = useGame((s) => s.skipTutorialState);
  const setActivePartner = useGame((s) => s.setActivePartner);
  const spendPartnerCharge = useGame((s) => s.spendPartnerCharge);
  const setPartnerFlags = useGame((s) => s.setPartnerFlags);
  const toggleWishlist = useGame((s) => s.toggleWishlist);
  const addPartnerCharge = useGame((s) => s.addPartnerCharge);
  const summonPartner = useGame((s) => s.summonPartner);
  const recallPartner = useGame((s) => s.recallPartner);
  const switchPartner = useGame((s) => s.switchPartner);
  const faintPartner = useGame((s) => s.faintPartner);
  const feedPartner = useGame((s) => s.feedPartner);
  const setTeamMember = useGame((s) => s.setTeamMember);
  const markIntroduced = useGame((s) => s.markIntroduced);
  const passRing = useGame((s) => s.passRing);
  const devCompleteToRing = useGame((s) => s.devCompleteToRing);
  const setPlayerPosition = useGame((s) => s.setPlayerPosition);
  const waypoint = world.continent?.waypoint ?? null;
  const setWaypoint = useGame((s) => s.setWaypoint);
  const [fullMapOpen, setFullMapOpen] = useState(false);
  const [radarZoom, setRadarZoom] = useState(45);
  const headingUp = settings.minimapHeadingUp ?? true;
  const setSettings = useGame((st) => st.setSettings);
  const [crouchUi, setCrouchUi] = useState(false);
  // Damage vignette flash (onHeroHit) + last enemy-event ping.
  const [hitFlash, setHitFlash] = useState<{
    opacity: number; color: string;
  }>({ opacity: 0, color: '190,18,40' });
  const [hitHp, setHitHp] = useState<number | null>(null);
  const [enemyPing, setEnemyPing] = useState<
    (EnemyPing & { at: number }) | null>(null);
  const [beatOn, setBeatOn] = useState(false);
  const tr = lang === 'tr';
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<WorldEngine | null>(null);
  const [failed, setFailed] = useState(false);
  const [stats, setStats] = useState<WorldStats | null>(null);
  const [prox, setProx] = useState<Proximity>({
    districtId: null, poiId: null, poiKind: null,
  });
  const [toastQueue, setToastQueue] = useState<ToastItem[]>([]);
  // v3.1 side notice drawer: writing never covers the hero.
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [noticeSeen, setNoticeSeen] = useState('');
  const [rain, setRain] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  // TEMPORARY developer stages (owner order, remove at dev end).
  const [devOpen, setDevOpen] = useState(false);
  // v3.6 owner suggestion: only the «رفقاء الاستدعاء» title shows at
  // the bottom; tapping it raises the companions smoothly.
  const [summonOpen, setSummonOpen] = useState(false);
  // v2.6 UI grammar state: box selection, build recipe, capture
  // shake rehearsal, quit confirm, HUD wake clock.
  const [selectedCreature, setSelectedCreature] = useState<string | null>(null);
  const [buildCat, setBuildCat] = useState<BuildCategory | 'all'>('all');
  const [selectedBuilding, setSelectedBuilding] =
    useState<BuildingId>('campfire');
  const [captureShake, setCaptureShake] = useState<{
    speciesId: string; beat: number;
  } | null>(null);
  const [quitConfirm, setQuitConfirm] = useState(false);
  const [hudWakeAt, setHudWakeAt] = useState(() => Date.now());
  const [hudNow, setHudNow] = useState(() => Date.now());
  // One timeout to the fade moment — never a 1s re-render loop.
  useEffect(() => {
    const id = window.setTimeout(() => setHudNow(Date.now()), 4050);
    return () => window.clearTimeout(id);
  }, [hudWakeAt]);
  const [placing, setPlacing] = useState<BuildingId | null>(null);
  const [examWave, setExamWave] = useState<ExamWave | null>(null);
  const [seaDeniedAt, setSeaDeniedAt] = useState(0);
  const [credits, setCredits] = useState<Credit[]>([]);
  const [encounter, setEncounter] = useState<EncounterTypeId | null>(null);
  const encounterTraining = useRef(false);
  const encounterGentle = useRef(false);
  const encounterExtraFlash = useRef(0);
  const encounterRulesOverride = useRef<typeof RULES | null>(null);
  const tutorialEncounter = useRef<'produce' | 'ambush' | 'mushroom' | 'ring' | null>(null);
  const spatialSuccess = useRef<boolean | null>(null);
  interface ChallengeRun {
    typeId: EncounterTypeId; kind: ChallengeKind; plan: ChallengePlan;
    phase: 'telegraph' | 'active' | 'action' | 'hold';
    idx: number; phaseUntil: number; deadline: number;
    startX: number; startZ: number; holdAcc: number;
    tutorial: boolean;
  }
  const [challenge, setChallenge] = useState<ChallengeRun | null>(null);
  const challengeRef = useRef<ChallengeRun | null>(null);
  const [microTarget, setMicroTarget] = useState<{
    beat: MicroBeatKind; x: number; z: number; until: number;
  } | null>(null);
  const microRef = useRef<typeof microTarget>(null);
  const directorState = useRef<DirectorState>(freshDirector());
  const lastTickAt = useRef(0);
  const tutorialCamStart = useRef<number | null>(null);
  const devMode = import.meta.env.DEV
    || (import.meta.env.VITE_WORLDTEST === '1'
      && new URLSearchParams(window.location.search).get('dev') === '1');
  // Loading splash until the hero model settles (AUDIT Bug 1).
  const [heroReady, setHeroReady] = useState(false);
  const [loadPct, setLoadPct] = useState(0.08);
  const heroReadyRef = useRef(false);
  const lastStats = useRef<WorldStats | null>(null);
  const lastPersist = useRef({ at: 0, x: 0, z: 9 });
  const spawnRef = useRef(useGame.getState().player);
  const travelRef = useRef({
    x: spawnRef.current.x, z: spawnRef.current.z, travelled: 0, count: 0,
  });
  const sites = useMemo(() => encounterSites(), []);
  const layout = useMemo(() => buildLayout(), []);

  const showToast = useCallback((
    msg: string,
    priority: number = TOAST_PRIORITY.normal,
  ) => {
    setToastQueue((q) => enqueueToast(q, msg, priority));
  }, []);
  useEffect(() => {
    if (toastQueue.length === 0 || !noticeOpen) return;
    const timer = window.setTimeout(
      () => setToastQueue((q) => q.slice(1)), 4200);
    return () => window.clearTimeout(timer);
  }, [toastQueue, noticeOpen]);

  // World entry: today's quests + creature/story sync from progress.
  useEffect(() => { refreshWorld(); }, [refreshWorld]);
  // Tutorial: fresh players start the chain, returning players
  // with real progress are never forced through it.
  useEffect(() => {
    const st = useGame.getState();
    const hasReal = st.world.productionCount > 0
      || st.world.economy.tokens > 0
      || (st.world.continent?.visitedRegions.length ?? 0) > 0
      || Object.values(st.chain.rules).some((r) => r.casts > 0);
    ensureTutorialState(hasReal);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Procedural music/ambience follows world state + settings.
  // v2.4: enemyAlert 2 (aggro) switches pad to 'encounter' and adds
  // the combat drum layer; alert dropping restores day/night.
  const musicNight = stats
    ? stats.timeOfDay < 0.24 || stats.timeOfDay > 0.8 : false;
  const statsV24 = stats as StatsV24 | null;
  const enemyAlert = statsV24?.enemyAlert
    ?? (enemyPing && Date.now() - enemyPing.at < 5000
      ? (enemyPing.alert ?? 1) : 0);
  const aggro = enemyAlert >= 2;
  useEffect(() => {
    if (!heroReady) return;
    setMusicMode(encounter || challenge || aggro ? 'encounter'
      : musicNight ? 'night' : 'day');
    setCombatLayer(aggro && !encounter);
  }, [heroReady, encounter, challenge, musicNight, aggro,
    settings.soundOn, settings.volume]);
  useEffect(() => () => {
    setMusicMode('off');
    setCombatLayer(false);
  }, []);
  // Horror heartbeat: night + alerted enemy pulses the vignette
  // (render below) and thumps; stronger/faster at aggro.
  const horrorBeat = heroReady && musicNight && enemyAlert >= 1
    && !encounter;
  useEffect(() => {
    if (!horrorBeat) { setBeatOn(false); return; }
    const reduced = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)').matches;
    const period = aggro ? 780 : 1050;
    const tick = () => {
      sfx.heartbeat(aggro ? 0.95 : 0.55);
      if (!reduced) {
        setBeatOn(true);
        window.setTimeout(() => setBeatOn(false), period * 0.45);
      }
    };
    tick();
    const id = window.setInterval(tick, period);
    return () => window.clearInterval(id);
  }, [horrorBeat, aggro]);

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
        if (sp) {
          const capturedAt = useGame.getState().world
            .creatures[ev.speciesId]?.capturedAt ?? Date.now();
          const rarity = companionRarity(ev.speciesId, capturedAt);
          const ability = COMPANION_ABILITIES[sp.job];
          const teamNow = useGame.getState().world.partner.team ?? [];
          setCaptureDrama({
            icon: sp.icon,
            name: tr ? sp.stageNamesTr[0] : sp.stageNamesAr[0],
            sub: `${ability.icon} ${tr ? ability.nameTr : ability.nameAr} · ${
              tr ? ability.benefitTr : ability.benefitAr} · ${
              teamNow.includes(ev.speciesId)
                ? (tr ? `Takım yuvası ${teamNow.indexOf(ev.speciesId) + 1}`
                  : `مكان الفريق ${teamNow.indexOf(ev.speciesId) + 1}`)
                : teamNow.length < TEAM_SLOTS
                  ? (tr ? 'Takımda yer var: Yoldaşlar sekmesinden ekle'
                    : 'يوجد مكان فارغ في الفريق. أضفه من قسم «الرفاق».')
                  : (tr ? 'Takım dolu; kampta bekleyecek.'
                    : 'الفريق ممتلئ، وسينتظر في القاعدة.')}`,
            rarity: `${RARITY_TEXT[rarity].icon} ${
              tr ? RARITY_TEXT[rarity].tr : RARITY_TEXT[rarity].ar}`,
            color: RARITY_TEXT[rarity].color,
          });
          sfx.victory();
          window.setTimeout(() => setCaptureDrama(null), 5200);
        }
      } else if (ev.type === 'evolved') {
        const sp = CREATURE_BY_ID[ev.speciesId];
        if (sp) {
          setCaptureDrama({
            icon: sp.icon,
            name: (tr ? sp.stageNamesTr[ev.stage - 1]
              : sp.stageNamesAr[ev.stage - 1]) ?? sp.icon,
            sub: tr ? 'Evrim! Daha güçlü, daha büyük.'
              : 'تطوَّر! صار أقوى وأكبر.',
            rarity: `⭐ ${ev.stage}/3`, color: '#ffd166',
          });
          sfx.victory();
          window.setTimeout(() => setCaptureDrama(null), 5200);
        }
      } else if (ev.type === 'hybrid') {
        const hy = HYBRIDS.find((h) => h.id === ev.hybridId);
        if (hy) {
          setCaptureDrama({
            icon: hy.icon,
            name: tr ? hy.nameTr : hy.nameAr,
            sub: tr ? hy.descTr : hy.descAr,
            rarity: tr ? '🧬 Füzyon' : '🧬 اندماج', color: '#c77dff',
          });
          sfx.victory();
          window.setTimeout(() => setCaptureDrama(null), 5200);
        }
      } else if (ev.type === 'built') {
        const b = BUILDING_BY_ID[ev.buildingId];
        showToast(`${b.icon} ${t(lang, 'worldBuilt')} ${
          tr ? b.nameTr : b.nameAr} ${t(lang, 'worldLevel')} ${ev.level}`);
      } else if (ev.type === 'quest-complete') {
        showToast(`📜 ${t(lang, 'worldQuestDone')}`);
      } else if (ev.type === 'chapter') {
        showToast(`📖 ${t(lang, 'worldChapterNew')}`,
          TOAST_PRIORITY.story);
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
  // Forgetting field (v2.5): FSRS decay as spatial weather. Night
  // amplifies staging only; decayXp mirrors power.decay exactly.
  const forgetting = useMemo(
    () => forgettingField(chain.rules, world.fsrs, Date.now(), musicNight),
    [chain.rules, world.fsrs, musicNight]);
  const forgettingCopy = forgettingText(forgetting, lang);
  const needs = useMemo(() => companionNeeds({
    forgetting: forgetting.intensity,
    vitality: album.find((e) => e.captured)?.vitality.vitality ?? 1,
    charge: world.partner.charge,
    masteredFraction: power.totalRules > 0
      ? power.masteredCount / power.totalRules : 0,
  }), [forgetting.intensity, album, world.partner.charge,
    power.masteredCount, power.totalRules]);
  const [bark, setBark] = useState<string | null>(null);
  // On-screen label at the exact moment a companion helps (v2.5):
  // the benefit must be impossible to miss, not buried in a panel.
  const [helpLabel, setHelpLabel] = useState<string | null>(null);
  const helpLabelTimer = useRef<number>(0);
  const [introCard, setIntroCard] = useState<string | null>(null);
  const [captureDrama, setCaptureDrama] = useState<{
    icon: string; name: string; sub: string; rarity: string;
    color: string;
  } | null>(null);
  const showHelpLabel = useCallback((kind: CompanionHelpKind) => {
    setHelpLabel(companionHelpLabel(kind, lang));
    window.clearTimeout(helpLabelTimer.current);
    helpLabelTimer.current = window.setTimeout(
      () => setHelpLabel(null), 6500);
  }, [lang]);
  const barkAt = useRef(0);
  useEffect(() => {
    engineRef.current?.setForgetting(forgetting.intensity);
    engineRef.current?.setCompanionSense({
      forgetting: forgetting.intensity, alert: enemyAlert,
      charge: world.partner.charge, vitality: needs.energy,
    });
  }, [forgetting.intensity, enemyAlert, world.partner.charge,
    needs.energy, heroReady]);
  // Companion bark: real state, throttled, never during overlay.
  useEffect(() => {
    if (!heroReady || encounter || challenge) return;
    const now = Date.now();
    if (now - barkAt.current < 45_000) return;
    let kind: BarkKind | null = null;
    if (enemyAlert >= 2) kind = 'warn';
    else if (forgetting.level === 'fog' || forgetting.level === 'storm') {
      kind = 'demand-review';
    } else if (needs.dominant === 'energy' && needs.energy < 0.45) {
      kind = 'rest';
    } else if (musicNight && forgetting.overdueCount > 0) kind = 'night';
    if (!kind) return;
    barkAt.current = now;
    const weakest = forgetting.weakestRuleIds[0]
      ? RULE_BY_ID[forgetting.weakestRuleIds[0]] : undefined;
    setBark(companionBark(kind, lang,
      weakest ? (tr ? weakest.nameTr : weakest.nameAr) : undefined));
    sfx.spatial('bark', 3, (stats?.heading ?? Math.PI) + 0.7);
    const timer = window.setTimeout(() => setBark(null), 5200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heroReady, encounter, challenge, enemyAlert, forgetting.level,
    needs.dominant, musicNight, lang]);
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
  const tutorial = world.tutorial;
  const tutorialActive = tutorial.status === 'active';
  const partner = world.partner;
  useEffect(() => {
    engineRef.current?.setSummoned(partner.summonedId ?? null);
  }, [partner.summonedId, heroReady]);
  // Concentric lesson rings: player level, not place.
  // Ring law (v2.6): stored ringsPassed only. The visited/mastery
  // floor was grandfathered ONCE at save migration, then deleted.
  const ringsPassed = effectivePassed(world.ringsPassed ?? 0);
  const ringsPassedRef = useRef(ringsPassed);
  ringsPassedRef.current = ringsPassed;
  // Single territory context for engine + every travel/guidance UI.
  const territoryCtx = useMemo<TerritoryCtx>(() => ({
    passed: ringsPassed,
    hasShip: ownsShip(world.economy),
    seaGateOpen: gate.canCross,
    gateEarned: power.seaReady
      || (world.continent?.blackStones ?? 0) > 0,
  }), [ringsPassed, world.economy, gate.canCross, power.seaReady,
    world.continent?.blackStones]);
  const territoryRef = useRef(territoryCtx);
  territoryRef.current = territoryCtx;
  useEffect(() => {
    engineRef.current?.setTerritory(territoryCtx);
  }, [territoryCtx, heroReady]);
  useEffect(() => {
    const ring = currentRing(ringsPassed);
    const next = RINGS[ringsPassed + 1];
    engineRef.current?.setRings(
      ringsPassed, unlockedRadius(ringsPassed),
      next ? next.radius : unlockedRadius(ringsPassed),
      ring?.kind === 'review');
  }, [ringsPassed, heroReady]);
  const activeSpecies = partner.activeId
    ? CREATURE_BY_ID[partner.activeId] : undefined;
  const activeJob = partner.activeId
    ? (world.creatures[partner.activeId]?.job
      ?? activeSpecies?.job
      ?? WILD_GUIDES[partner.activeId]?.job ?? 'gather')
    : null;
  const companionCombatProfile: CompanionCombatProfile | null =
    partner.summonedId ? summonCombatProfile(
      partner.summonedId,
      world.creatures[partner.summonedId]?.stage
        ?? (HYBRIDS.some((h) => h.id === partner.summonedId) ? 2 : 1),
      partner.bond ?? 0) : null;
  const activeName = partner.activeId
    ? (activeSpecies
      ? (tr ? activeSpecies.stageNamesTr[0] : activeSpecies.stageNamesAr[0])
      : (tr ? WILD_GUIDES[partner.activeId]?.nameTr
        : WILD_GUIDES[partner.activeId]?.nameAr) ?? partner.activeId)
    : null;
  const siteMarkers = useMemo(() => sites.map((site) => ({
    x: site.x, z: site.z,
    icon: ENCOUNTER_BY_ID[site.typeId].icon,
    color: CHALLENGES[CHALLENGE_FOR_ENCOUNTER[site.typeId]].color,
    // Beyond the wall: shown dimmed/locked, never triggerable.
    locked: !canTravelTo(site.x, site.z, territoryCtx),
  })), [sites, territoryCtx]);
  const safeZones = useMemo(() => [
    { x: 0, z: 0, radius: 12 }, // plaza; authored anchor sits outside
    ...layout.districts.map((d) => ({ x: d.x, z: d.z, radius: 20 })),
    ...(world.buildings.campfire?.placement
      ? [{
        x: world.buildings.campfire.placement.x * GRID_SPACING,
        z: world.buildings.campfire.placement.z * GRID_SPACING,
        radius: 9,
      }] : []),
  ], [layout, world.buildings.campfire]);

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
  const activeJobRef = useRef(activeJob);
  const activeNameRef = useRef(activeName);
  useEffect(() => { activeJobRef.current = activeJob; }, [activeJob]);
  useEffect(() => { activeNameRef.current = activeName; }, [activeName]);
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

  const initial = useRef({
    locked, companions, placements,
    territory: territoryCtx,
    // QA bypass ONLY for sea/gate fixtures (audit S3-1); every
    // other worldtest mode keeps the ring law fully on.
    territoryBypass: (() => {
      const m = (import.meta.env.DEV
        || import.meta.env.VITE_WORLDTEST === '1')
        ? new URLSearchParams(window.location.search).get('worldtest')
        : null;
      return m === 'sea' || m === 'gate';
    })(),
    spawn: {
      x: spawnRef.current.x, z: spawnRef.current.z,
      heading: spawnRef.current.heading,
    },
    quality: useGame.getState().settings.quality,
    sensitivity: useGame.getState().settings.sensitivity,
  });
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let engine: WorldEngine;
    try {
      engine = new WorldEngine(host, {
        spawn: initial.current.spawn,
        quality: initial.current.quality,
        sensitivity: initial.current.sensitivity,
        onHeroReady: () => {
          heroReadyRef.current = true;
          setLoadPct(1);
          setHeroReady(true);
        },
        onLoadProgress: (f) => setLoadPct((p) => Math.max(p, f)),
        territory: initial.current.territory,
        territoryBypass: initial.current.territoryBypass,
        onTerritoryDenied: () => {
          // Toast-only: the engine wall already slid the hero.
          const l = langRef.current;
          showToast(l === 'tr'
            ? `⭕ Halka kapalı: ${territoryName(ringsPassedRef.current, l)} testini geç, toprak genişlesin.`
            : `⭕ الحلقة مغلقة: اجتز اختبار ${territoryName(ringsPassedRef.current, l)} حتى تتسع الأرض.`);
        },
        onCompanionFaint: () => {
          faintPartner();
          const l = langRef.current;
          showToast(l === 'tr'
            ? '🔮 Yoldaşın bayıldı, kapsülde dinleniyor. Bağ kaybı yok; kalkan ailesine uygun yoldaş dene!'
            : '🔮 أغمي على رفيقك وهو يرتاح في الكبسولة. لن تخسر الرابطة بينكما. جرّب رفيقًا مناسبًا لدرع العدو!');
        },
        onCompanionAutoRecall: () => {
          recallPartner();
          engineRef.current?.setSummoned(null);
          const l = langRef.current;
          showToast(l === 'tr'
            ? '🔮 Yoldaşın kapsüle döndü: suda yüzemez, karada çağır.'
            : '🔮 عاد رفيقك إلى الكبسولة لأنه لا يستطيع السباحة. استدعِه عندما تصل إلى اليابسة.');
        },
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
          // Urgent: a queued story/normal toast must never hide
          // the denial or its required 28/31 (CI failure).
          showToast(gateRef.current.reason === 'no-ship'
            ? t(l, 'seaDeniedShip')
            : `${t(l, 'seaDeniedPower')} (${p.masteredCount}/${
              p.seaMasteredRequired} · ⚡${p.xp}/${p.seaXpRequired})`,
          TOAST_PRIORITY.urgent);
          if (testModeRef.current === 'sea') {
            engineRef.current?.setMoveInput(0, 0);
          }
        },
        // v2.4 callbacks (spread so this compiles before the fields
        // land in WorldCallbacks; harmless once they do).
        ...({
          onHeroHit: (hp: number, kind?: string) => {
            const frac = hpFraction(hp,
              (lastStats.current as StatsV24 | null)?.heroMaxHp);
            if (frac !== null) setHitHp(frac);
            const k = (kind ?? '').toLowerCase();
            const color = k.includes('poison') ? '34,160,60'
              : k.includes('fire') ? '240,110,20'
                : k.includes('drown') ? '20,90,190'
                  : k.includes('thief') ? '230,170,20' : '190,18,40';
            setHitFlash({ opacity: 0.85, color });
            window.setTimeout(
              () => setHitFlash((f) => ({ ...f, opacity: 0 })), 70);
            sfx.hurt(kind);
            haptics.hurt();
          },
          onEnemyEvent: (kind: string, x: number, z: number) => {
            const st = lastStats.current;
            const dist = st
              ? Math.hypot(x - st.heroX, z - st.heroZ) : null;
            const bearing = st
              ? Math.atan2(x - st.heroX, z - st.heroZ) : null;
            if (st) setListenerHeading(st.heading);
            sfx.enemyEvent(kind, dist, bearing);
            const k = kind.toLowerCase();
            // Engine: alert = pack entered combat (aggro), horror =
            // night stalker; flee/stagger are not alert raises.
            const alert = k.includes('aggro') || k.includes('chase')
              || k.includes('attack') || k.includes('alert')
              || k.includes('horror') ? 2
              : k.includes('suspicious') || k.includes('spot') ? 1 : 0;
            setEnemyPing({ x, z, alert, at: Date.now() });
          },
        } as Record<string, unknown>),
      });
    } catch {
      setFailed(true);
      return;
    }
    engineRef.current = engine;
    // Splash safety net: a broken asset path can never soft-lock
    // entry (engine reveals the primitive fallback at 8s; this is
    // the last-resort reveal at 10s).
    const splashTimer = window.setTimeout(() => {
      heroReadyRef.current = true;
      engine.setInputLocked(false);
      setHeroReady(true);
    }, 10_000);
    // Dev/test query hook, compiled out of production builds unless
    // explicitly enabled for QA (VITE_WORLDTEST=1): ?worldtest=final
    // bypassed the seaReady gate and could mint the 8 black stones
    // on web (REVIEW §0.5), so production must never honour it.
    const testMode = (import.meta.env.DEV
      || import.meta.env.VITE_WORLDTEST === '1')
      ? new URLSearchParams(window.location.search).get('worldtest')
      : null;
    testModeRef.current = testMode;
    if (testMode === 'sea') {
      engine.teleport(202, 0);
      engine.setMoveInput(1, 0);
    } else if (testMode === 'gate') {
      engine.teleport(GATE_SITE.x, GATE_SITE.z - 24);
      engine.setHeading(0); // face south, toward the Gate
      engine.setCamera(0.12, 17);
    }
    // exam/final/map/gate-panel/challenge overlays start from the
    // heroReady effect below: opening them during the loading
    // splash hid the HUD before it ever mounted (CI race).
    return () => {
      window.clearTimeout(splashTimer);
      // Persist the exact spot Continue should resume from.
      const st = lastStats.current;
      if (st && heroReadyRef.current
        && territoryVerdict(st.heroX, st.heroZ, territoryRef.current)
          !== 'denied') {
        setPlayerPosition(st.heroX, st.heroZ, st.heading);
      }
      engine.dispose();
      engineRef.current = null;
    };
    // Engine is created once; live state syncs through effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { engineRef.current?.setLockedDistricts(locked); }, [locked]);
  useEffect(() => {
    engineRef.current?.setQuality(settings.quality);
  }, [settings.quality]);
  useEffect(() => {
    engineRef.current?.setSensitivity(settings.sensitivity);
  }, [settings.sensitivity]);
  useEffect(() => { engineRef.current?.setCompanions(companions); }, [companions]);
  useEffect(() => {
    engineRef.current?.setCompanionCombat(companionCombatProfile);
  }, [companionCombatProfile?.job, companionCombatProfile?.stage,
    companionCombatProfile?.bond, companionCombatProfile?.family,
    heroReady]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (heroReady) engineRef.current?.setSiteMarkers(siteMarkers);
  }, [heroReady, siteMarkers]);
  useEffect(() => {
    if (!heroReady) return;
    const mode = testModeRef.current;
    if (mode === 'exam') startExamRef.current();
    else if (mode === 'final') startFinalRef.current();
    else if (mode === 'map') setFullMapOpen(true);
    else if (mode === 'gate') setPanel('gate');
    if (mode === 'sea') engineRef.current?.setMoveInput(1, 0);
    if (mode === 'challenge') {
      // QA hook (worldtest builds only): start on demand so the
      // 3.2s telegraph is observable after loading settles.
      (window as unknown as Record<string, unknown>).__muStartChallenge =
        () => startChallengeRef.current('bandit-ambush');
    }
  }, [heroReady]);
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

  // ---- virtual joystick (v2.4: nipplejs floating/dynamic) ----
  // dataOnly mode: nipplejs owns touch tracking (multitouch-safe —
  // the other thumb can hit attack/dodge/context simultaneously),
  // our overlay divs keep the existing skin. Stick spawns where the
  // thumb lands in the bottom-left zone and follows beyond its rim.
  const [joyZone, setJoyZone] = useState<HTMLDivElement | null>(null);
  const joyBaseRef = useRef<HTMLDivElement>(null);
  const joyKnobRef = useRef<HTMLDivElement>(null);
  const [joyActive, setJoyActive] = useState(false);
  const [sprinting, setSprinting] = useState(false);
  const sprintRef = useRef(false);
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
  useEffect(() => {
    if (!joyZone) return;
    const manager = createJoystick({
      zone: joyZone,
      mode: 'dynamic',
      dataOnly: true,
      multitouch: true,
      maxNumberOfJoysticks: 1,
      size: 104,
      threshold: 0.08,
      follow: true,
      color: {
        front: 'radial-gradient(circle at 35% 30%, rgba(255,255,255,.9), rgba(255,209,102,.9) 55%, rgba(251,133,0,.9))',
        back: 'rgba(10,15,32,.30)',
      },
    });
    const paint = (baseX: number, baseY: number,
      knobX: number, knobY: number) => {
      const base = joyBaseRef.current;
      const knob = joyKnobRef.current;
      if (base) {
        base.style.left = `${baseX - 52}px`;
        base.style.top = `${baseY - 52}px`;
        base.style.bottom = 'auto';
      }
      if (knob) {
        knob.style.transform =
          `translate(${knobX}px, ${knobY}px)`;
      }
    };
    manager.on('start', (evt) => {
      setJoyActive(true);
      const rect = joyZone.getBoundingClientRect();
      const pos = (evt.data as unknown as {
        position: { x: number; y: number };
      }).position;
      paint(pos.x - rect.left, pos.y - rect.top, 0, 0);
    });
    manager.on('move', (evt) => {
      const { vector, force, instance } = evt.data;
      const rect = joyZone.getBoundingClientRect();
      const pos = (instance as unknown as {
        position: { x: number; y: number };
      }).position;
      // vector.y is up-positive (nipplejs); knob screen dy flips.
      paint(pos.x - rect.left, pos.y - rect.top,
        vector.x * 34, -vector.y * 34);
      // Rim = sprint with hysteresis (force >1 past the rim).
      setSprint(sprintRef.current ? force > 0.8 : force > 0.92);
      const dead = force < 0.08;
      engineRef.current?.setMoveInput(
        dead ? 0 : vector.x, dead ? 0 : vector.y);
    });
    manager.on('end', () => {
      setJoyActive(false);
      setSprint(false);
      engineRef.current?.setMoveInput(0, 0);
      const base = joyBaseRef.current;
      const knob = joyKnobRef.current;
      if (base) {
        base.style.left = '16px';
        base.style.top = 'auto';
        base.style.bottom = 'calc(20px + var(--safe-bottom, 0px))';
      }
      if (knob) knob.style.transform = 'translate(0px, 0px)';
    });
    return () => {
      manager.destroy();
      setJoyActive(false);
      setSprint(false);
      engineRef.current?.setMoveInput(0, 0);
    };
  }, [joyZone, setSprint]);
  // ---- v2.4 right-cluster actions (guarded engine contract) ----
  const engineV24 = useCallback(() => engineRef.current as unknown as
    EngineV24 | null, []);
  const attack = useCallback(() => {
    engineV24()?.attack?.();
    sfx.attackSwing();
  }, [engineV24]);
  const dodge = useCallback(() => {
    engineV24()?.dodge?.();
    sfx.dodge();
  }, [engineV24]);
  const toggleCrouch = useCallback((next: boolean) => {
    setCrouchUi(next);
    engineV24()?.setCrouch?.(next);
  }, [engineV24]);
  const contextAction = useCallback((mode: HeroMode) => {
    const eng = engineV24();
    if (mode === 'ground' || mode === 'ride') { jump(); return; }
    if (mode === 'crouch') { toggleCrouch(false); return; }
    if (eng?.contextAction) {
      eng.contextAction();
      if (mode === 'swim' || mode === 'dive') sfx.splash(mode === 'swim');
      else if (mode === 'ledge') sfx.climb();
      else if (mode === 'air' || mode === 'glide') sfx.dodge();
      return;
    }
    // Pre-contract engine: jump is the only verb it understands.
    jump();
  }, [engineV24, jump, toggleCrouch]);
  // Grounded context button: tap = jump, long-press = contextAction
  // (mantle a ledge / start climbing a steep face — engine verbs
  // with no other touch entry). Morph modes fire on pointer-down.
  const contextHold = useRef<{
    timer: number; fired: boolean; mode: HeroMode;
  } | null>(null);
  const contextDown = useCallback((mode: HeroMode) => {
    if (mode !== 'ground' && mode !== 'crouch') {
      contextAction(mode);
      return;
    }
    const hold = { timer: 0, fired: false, mode };
    hold.timer = window.setTimeout(() => {
      hold.fired = true;
      const eng = engineV24();
      if (eng?.contextAction) {
        eng.contextAction();
        sfx.climb();
        haptics.cast();
      }
    }, 450);
    contextHold.current = hold;
  }, [contextAction, engineV24]);
  const contextUp = useCallback(() => {
    const hold = contextHold.current;
    contextHold.current = null;
    if (!hold) return;
    window.clearTimeout(hold.timer);
    if (!hold.fired) contextAction(hold.mode);
  }, [contextAction]);

  const startEncounter = useCallback((
    typeId: EncounterTypeId, opts: { training?: boolean } = {},
  ) => {
    if (opts.training) {
      // Manual catalogue: training only, cooldowns respected — the
      // menu can no longer farm stake-0 encounters for tokens.
      const remaining = cooldownRemainingMs(
        useGame.getState().world.encounters, typeId);
      if (remaining > 0) {
        sfx.denied();
        showToast(`⏳ ${t(langRef.current, 'encCooldown')}: ${
          Math.ceil(remaining / 1000)}s`);
        return;
      }
    }
    encounterTraining.current = opts.training ?? false;
    const partnerNow = useGame.getState().world.partner;
    encounterGentle.current = !opts.training && partnerNow.shieldNext;
    encounterExtraFlash.current = !opts.training && partnerNow.extraFlashNext
      ? 1 : 0;
    if (encounterGentle.current || encounterExtraFlash.current) {
      setPartnerFlags({ shieldNext: false, extraFlashNext: false });
    }
    setPanel(null);
    setMenuOpen(false);
    setEncounter(typeId);
    engineRef.current?.setFrozen(true);
    void engineRef.current?.showFigures(ENCOUNTER_BY_ID[typeId].figureKeys);
    showToast(`${ENCOUNTER_BY_ID[typeId].icon} ${
      tr ? ENCOUNTER_BY_ID[typeId].nameTr : ENCOUNTER_BY_ID[typeId].nameAr}`);
  }, [showToast, tr, setPartnerFlags]);
  const startRef = useRef(startEncounter);
  useEffect(() => { startRef.current = startEncounter; }, [startEncounter]);

  // ---- Spatial challenge runner: telegraph (>=3s visible figure)
  // -> checkpoints/hold/action with the hands -> flash-produce. ----
  const openProduction = useCallback((run: ChallengeRun,
    spatialOk: boolean) => {
    spatialSuccess.current = spatialOk;
    challengeRef.current = null;
    setChallenge(null);
    engineRef.current?.setChallengeMarker(null);
    engineRef.current?.setCompanionGuard(false);
    if (run.kind === 'storm-shelter') setRain(false);
    showToast(spatialOk
      ? `🏆 ${tr ? 'Başardın! Şimdi kuralı ezberden yaz.' : 'نجحت! الآن اكتب القاعدة من ذاكرتك.'}`
      : `💨 ${tr ? 'Yetişemedin ama sorun yok: kuralı ezberden yaz.' : 'لم تصل في الوقت، لا بأس: اكتب القاعدة من ذاكرتك.'}`);
    startRef.current(run.typeId);
  }, [showToast, tr]);
  const openProductionRef = useRef(openProduction);
  useEffect(() => { openProductionRef.current = openProduction; },
    [openProduction]);

  const startChallenge = useCallback((typeId: EncounterTypeId,
    opts: { tutorial?: boolean } = {}) => {
    if (challengeRef.current || encounter) return;
    const st = lastStats.current;
    const heroX = st?.heroX ?? 0;
    const heroZ = st?.heroZ ?? 9;
    const heading = st?.heading ?? Math.PI;
    const kind = CHALLENGE_FOR_ENCOUNTER[typeId];
    const completedTotal = Object.values(
      useGame.getState().world.encounters.completed)
      .reduce((a, b) => a + b, 0);
    const difficulty = challengeDifficulty(
      powerRef.current.masteredCount, completedTotal);
    const plan = planChallenge(kind, heroX, heroZ, heading, difficulty,
      `${typeId}|${Date.now()}`, territoryRef.current);
    const now = Date.now();
    const run: ChallengeRun = {
      typeId, kind, plan, phase: 'telegraph', idx: 0,
      phaseUntil: now + TELEGRAPH_SEC * 1000,
      deadline: now + (TELEGRAPH_SEC + plan.timerSec) * 1000,
      startX: heroX, startZ: heroZ, holdAcc: 0,
      tutorial: opts.tutorial ?? false,
    };
    challengeRef.current = run;
    setChallenge(run);
    setPanel(null);
    setMenuOpen(false);
    // Figure/event is VISIBLE for the whole telegraph before any
    // overlay; companion warns / guard intercepts in front.
    void engineRef.current?.showFigures(
      ENCOUNTER_BY_ID[typeId].figureKeys);
    const help = companionEncounterHelp(activeJobRef.current);
    engineRef.current?.setCompanionGuard(help.intercepts);
    engineRef.current?.companionReact(help.warns ? 'warn' : 'encourage');
    if (kind === 'storm-shelter') {
      setRain(true);
      setRainAmbience(true);
    }
    const def = CHALLENGES[kind];
    showToast(`${def.icon} ${tr ? def.telegraphTr : def.telegraphAr}`
      + (activeNameRef.current
        ? ` · ${tr ? help.hintTr : help.hintAr}` : ''));
    sfx.draft();
  }, [encounter, showToast, tr]);
  const startChallengeRef = useRef(startChallenge);
  useEffect(() => { startChallengeRef.current = startChallenge; },
    [startChallenge]);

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
    // Anywhere-access closed (v2.6): the War starts at the Gate /
    // region 15 ground the hero can legally stand on.
    if (testModeRef.current !== 'final') {
      const st = lastStats.current;
      const nearGateGround = st
        && (Math.hypot(st.heroX - GATE_SITE.x, st.heroZ - GATE_SITE.z) < 40
          || Math.hypot(st.heroX + 40, st.heroZ - 262) < 40)
        && territoryVerdict(st.heroX, st.heroZ, territoryRef.current)
          !== 'denied';
      if (!nearGateGround) {
        sfx.denied();
        showToast(langRef.current === 'tr'
          ? '⚔️ Son Savaş Kapı topraklarında başlar: önce oraya yürü.'
          : '⚔️ تبدأ المعركة الأخيرة في منطقة البوابة. امشِ إلى هناك أولًا.');
        return;
      }
    }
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
    const poiSite = layout.pois.find((x) => x.id === poiId);
    if (poiSite && !canTravelTo(poiSite.x, poiSite.z,
      territoryRef.current)) {
      sfx.denied();
      showToast(langRef.current === 'tr'
        ? `⭕ Halka kapalı: ${territoryName(ringsPassedRef.current, 'tr')} testini geç.`
        : `⭕ الحلقة مغلقة: اجتز اختبار ${territoryName(ringsPassedRef.current, 'ar')}.`);
      return;
    }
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
      startChallengeRef.current('rival-duel');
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

  // Director (v2.3): movement-required pacing, micro-beats every
  // 35-50s, full encounter every 120-180s of travel, visible sites
  // by agency, safe zones, suppressed under any overlay/tutorial.
  const onStatsDirector = useCallback((st: WorldStats) => {
    setStats(st);
    lastStats.current = st;
    if (!heroReadyRef.current) return; // still behind the splash
    const nowMs = Date.now();
    const dtSec = lastTickAt.current
      ? Math.min(1, (nowMs - lastTickAt.current) / 1000) : 0.25;
    lastTickAt.current = nowMs;
    if (nowMs - lastPersist.current.at > 2000
      && Math.hypot(st.heroX - lastPersist.current.x,
        st.heroZ - lastPersist.current.z) > 0.5) {
      lastPersist.current = { at: nowMs, x: st.heroX, z: st.heroZ };
      if (territoryVerdict(st.heroX, st.heroZ, territoryRef.current)
        !== 'denied') {
        setPlayerPosition(st.heroX, st.heroZ, st.heading);
      }
    }
    const travel = travelRef.current;
    const step = Math.hypot(st.heroX - travel.x, st.heroZ - travel.z);
    const movedM = step < 30 ? step : 0; // ignore teleports
    if (step < 30) {
      travel.travelled += step;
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
    // Ring wall (v2.6): enforced per-frame inside the engine at
    // every heroPos writer (radial slide). React is toast-only via
    // onTerritoryDenied — no poll, no clamp teleport, no region or
    // sailing exemption, inland water is territory.
    // Tutorial spatial beats: walk to the ring / look around.
    const tut = useGame.getState().world.tutorial;
    if (tut.status === 'active' && tut.step === 'move'
      && Math.hypot(st.heroX - 0, st.heroZ - 0) < 3.5) {
      advanceTutorialState();
      engineRef.current?.companionReact('celebrate');
      showToast(`🎉 ${tr ? 'Yürüdün! Şimdi etrafa bak.' : 'مشيت! الآن انظر حولك.'}`);
    }
    if (tut.status === 'active' && tut.step === 'look-gate') {
      if (tutorialCamStart.current === null) {
        tutorialCamStart.current = st.camYaw;
      } else if (Math.abs(st.camYaw - tutorialCamStart.current) > 0.65) {
        tutorialCamStart.current = null;
        advanceTutorialState();
        showToast(`⛩️ ${tr ? 'Kapıyı gördün!' : 'رأيت البوابة!'}`);
      }
    }

    // Challenge runner progression.
    const run = challengeRef.current;
    if (run && (menuOpen || panel !== null || fullMapOpen)) {
      // Reading a menu never burns the challenge clock.
      const shifted = {
        ...run,
        phaseUntil: run.phaseUntil + dtSec * 1000,
        deadline: run.deadline + dtSec * 1000,
      };
      challengeRef.current = shifted;
      setChallenge(shifted);
      return;
    }
    if (run && !encounter && !examWave) {
      const target = run.plan.checkpoints[run.idx]
        ?? run.plan.checkpoints[run.plan.checkpoints.length - 1];
      if (run.phase === 'telegraph') {
        // Walk-away agency: flee far during the telegraph and the
        // event is escaped, with grace before the next one.
        if (Math.hypot(st.heroX - run.startX, st.heroZ - run.startZ) > 40
          && !run.tutorial) {
          challengeRef.current = null;
          setChallenge(null);
          engineRef.current?.clearFigures();
          engineRef.current?.setCompanionGuard(false);
          engineRef.current?.setChallengeMarker(null);
          if (run.kind === 'storm-shelter') setRain(false);
          directorState.current = directorResolved(
            directorState.current, true);
          showToast(`💨 ${tr ? 'Kaçtın! Olay geride kaldı.' : 'هربت! تركت الحدث خلفك.'}`);
          return;
        }
        if (nowMs >= run.phaseUntil) {
          const nextRun = { ...run, phase: 'active' as const };
          challengeRef.current = nextRun;
          setChallenge(nextRun);
          if (target) {
            engineRef.current?.setChallengeMarker({
              x: target.x, z: target.z,
              color: CHALLENGES[run.kind].color,
              icon: CHALLENGES[run.kind].icon,
              propKey: CHALLENGES[run.kind].propKey,
            });
          }
        }
        return;
      }
      if (nowMs > run.deadline) {
        openProductionRef.current(run, false);
        return;
      }
      if (target && run.phase !== 'action') {
        const dist = Math.hypot(st.heroX - target.x, st.heroZ - target.z);
        if (run.phase === 'hold') {
          const holdAcc = dist < 3.8 ? run.holdAcc + dtSec
            : Math.max(0, run.holdAcc - dtSec);
          if (holdAcc >= run.plan.holdSec) {
            openProductionRef.current(run, true);
            return;
          }
          const nextRun = { ...run, holdAcc };
          challengeRef.current = nextRun;
          setChallenge(nextRun);
          return;
        }
        if (dist < 3.8) {
          const isFinal = run.idx + 1 >= run.plan.checkpoints.length;
          sfx.pickup('token');
          engineRef.current?.companionReact('celebrate');
          if (!isFinal) {
            const nextRun = { ...run, idx: run.idx + 1 };
            challengeRef.current = nextRun;
            setChallenge(nextRun);
            const nt = run.plan.checkpoints[nextRun.idx];
            if (nt) {
              engineRef.current?.setChallengeMarker({
                x: nt.x, z: nt.z,
                color: CHALLENGES[run.kind].color,
                icon: CHALLENGES[run.kind].icon,
                propKey: CHALLENGES[run.kind].propKey,
              });
            }
            showToast(`${CHALLENGES[run.kind].icon} ${nextRun.idx + 1}/${run.plan.checkpoints.length}`);
          } else if (run.plan.actionAtFinal) {
            const nextRun = { ...run, phase: 'action' as const };
            challengeRef.current = nextRun;
            setChallenge(nextRun);
          } else if (run.plan.holdSec > 0) {
            const nextRun = { ...run, phase: 'hold' as const, holdAcc: 0 };
            challengeRef.current = nextRun;
            setChallenge(nextRun);
          } else {
            openProductionRef.current(run, true);
          }
          return;
        }
      }
      return; // director paused while a challenge runs
    }

    // Micro-beat target: reach it for a companion-find moment.
    const micro = microRef.current;
    if (micro) {
      if (nowMs > micro.until) {
        microRef.current = null;
        setMicroTarget(null);
        engineRef.current?.setChallengeMarker(null);
      } else if (Math.hypot(st.heroX - micro.x, st.heroZ - micro.z) < 3.8) {
        microRef.current = null;
        setMicroTarget(null);
        engineRef.current?.setChallengeMarker(null);
        engineRef.current?.companionReact('celebrate');
        sfx.receipt();
        showToast(`${MICRO_BEAT_TEXT[micro.beat].icon} ${
          tr ? 'Bulduk! Yoldaşın sevindi.' : 'وجدنا! فرح رفيقك.'}`);
        if (micro.beat === 'sparkle') showHelpLabel('gather-collected');
        const tutNow = useGame.getState().world.tutorial;
        if (tutNow.status === 'active' && tutNow.step === 'blob-help') {
          recallPartner();
          engineRef.current?.setSummoned(null);
          advanceTutorialState();
        }
      }
    }

    if (st.region === 'continent'
      && territoryVerdict(st.heroX, st.heroZ, territoryRef.current)
        !== 'denied'
      && prevRegion.current !== 'continent'
      && !encounter && !examWave
      && Date.now() > examCooldownUntil.current) {
      prevRegion.current = st.region;
      startExamRef.current();
      return;
    }
    prevRegion.current = st.region;
    if (encounter || examWave) return;

    const suppressed = menuOpen || panel !== null || fullMapOpen
      || placing !== null || st.sailing
      || tut.status === 'active';
    const ledger = useGame.getState().world.encounters;
    // Site agency first: deliberate entry into a visible ring.
    if (!suppressed && movedM > 0.01) {
      const legalSites = sites.filter(
        (site) => canTravelTo(site.x, site.z, territoryRef.current));
      const siteResult = siteTrigger(directorState.current, legalSites,
        st.heroX, st.heroZ, safeZones, ledger, nowMs);
      directorState.current = {
        ...directorState.current, insideSites: siteResult.insideSites,
      };
      if (siteResult.site) {
        directorState.current = {
          ...directorState.current,
          lastType: siteResult.site.typeId, sinceBeatSec: 0,
          sinceEncounterSec: 0, count: directorState.current.count + 1,
        };
        startChallengeRef.current(siteResult.site.typeId);
        return;
      }
    } else {
      // Keep inside-list fresh so re-entry re-arms correctly.
      const inside = sites
        .filter((site) => canTravelTo(site.x, site.z, territoryRef.current)
          && Math.hypot(st.heroX - site.x, st.heroZ - site.z) <= 11)
        .map((site) => site.id);
      directorState.current = {
        ...directorState.current, insideSites: inside,
      };
    }
    const result = directorTick(directorState.current, {
      dtSec, movedM, x: st.heroX, z: st.heroZ,
      isNight: st.timeOfDay < 0.24 || st.timeOfDay > 0.8,
      raining: rain, safeZones, suppressed, ledger, nowMs,
    });
    directorState.current = result.state;
    if (result.event?.kind === 'micro') {
      const beat = result.event.beat;
      const fx = Math.sin(st.heading); const fz = Math.cos(st.heading);
      const rawX = st.heroX + fx * 16 + (beat === 'vista' ? 6 : 0);
      const rawZ = st.heroZ + fz * 16;
      // Guidance legality: clamp to the wall; unearned exempt-zone
      // targets are suppressed, never projected dishonestly.
      const clamped = clampTargetToTerritory(
        rawX, rawZ, territoryRef.current);
      if (!clamped) return;
      const target = {
        beat, x: clamped.x, z: clamped.z, until: nowMs + 90_000,
      };
      microRef.current = target;
      setMicroTarget(target);
      engineRef.current?.setChallengeMarker({
        x: clamped.x, z: clamped.z, color: '#ffd166',
        icon: MICRO_BEAT_TEXT[beat].icon,
      });
      engineRef.current?.companionReact('warn');
      showToast(`${MICRO_BEAT_TEXT[beat].icon} ${
        tr ? MICRO_BEAT_TEXT[beat].tr : MICRO_BEAT_TEXT[beat].ar}`);
    } else if (result.event?.kind === 'encounter') {
      startChallengeRef.current(result.event.typeId);
    }
  }, [encounter, examWave, sites, setPlayerPosition, menuOpen, panel,
    fullMapOpen, placing, rain, safeZones, advanceTutorialState,
    showToast, tr]);
  const directorRef = useRef(onStatsDirector);
  useEffect(() => { directorRef.current = onStatsDirector; }, [onStatsDirector]);

  const finishEncounter = useCallback((result: EncounterResult) => {
    if (!encounter) return;
    const type = ENCOUNTER_BY_ID[encounter];
    const training = encounterTraining.current;
    for (const ruleId of result.ruleIds) {
      recordChainCast(ruleId, result.success, {
        mechanic: training
          ? `training-encounter-${encounter}` : `encounter-${encounter}`,
        condition: result.conditionRuleIds.includes(ruleId),
        nearMiss: type.nearMissBank && result.success,
      });
    }
    const outcome = recordEncounter(
      encounter, result.success, result.ruleIds[0] ?? 'power',
      { training, gentle: encounterGentle.current,
        bonus: { insight: result.bonusInsight ?? 0,
          tokens: result.bonusTokens ?? 0 } });
    if (result.success && outcome.recoveredInsight > 0) {
      showToast(`🏴‍☠️ ${t(lang, 'encRecovered')} +${outcome.recoveredInsight}✨`);
    }
    if (result.success) sfx.receipt(); else sfx.denied();
    showToast(training
      ? `${type.icon} ${t(lang, 'encTraining')}`
      : result.success
        ? `${type.icon} ${t(lang, 'encWin')} +${type.rewardInsight
          + (result.bonusInsight ?? 0)}✨ +${10
          + (result.bonusTokens ?? 0)}🪙 · 🪙 ${
          useGame.getState().world.economy.tokens}`
        : `${type.icon} ${t(lang, 'encLose')}`);
    // v2.6 summon combat: correct production IS the companion's
    // heavy strike (chips x resonance x mastery x combo).
    if (result.success) {
      const st = useGame.getState();
      const rule = RULE_BY_ID[result.ruleIds[0] ?? 'power'];
      const info = engineRef.current?.nearestEnemyInfo();
      const summoned = st.world.partner.summonedId;
      if (rule && info && summoned) {
        const species = CREATURE_BY_ID[summoned];
        const families = species ? [species.family] : [rule.family];
        const uState = understandingState(
          st.understanding[rule.id]);
        const mastery = isMastered(st.chain.rules[rule.id])
          ? 'mastered' as const
          : uState === 'understood' ? 'understood' as const
          : (st.chain.rules[rule.id]?.correctCasts ?? 0) > 0
            ? 'producing' as const : 'introduced' as const;
        const dmg = productionStrike({
          chips: rule.chips, companionFamilies: families,
          shield: info.shield as never, mastery,
          consecutiveCorrectTiles: result.comboTiles ?? 0,
          marked: info.marked,
          jobCounter: JOB_COUNTER[info.kind as EnemyKind]
            === activeJobRef.current,
        }) + companionProductionBonus(summonCombatProfile(
          summoned, st.world.creatures[summoned]?.stage ?? 1,
          st.world.partner.bond ?? 0));
        const strike = engineRef.current?.companionStrike(dmg);
        if (strike?.hit) {
          showToast(tr
            ? `🐾 Yoldaş vuruşu: -${dmg}${strike.killed ? ' · düşman düştü!' : ''}${strike.shieldBroke ? ' · kalkan kırıldı, değişim bedava!' : ''}`
            : `🐾 ضربة الرفيق: -${dmg}${strike.killed ? ' · سقط العدو!' : ''}${strike.shieldBroke ? ' · انكسر الدرع والتبديل مجاني!' : ''}`);
        }
      } else if (rule && info && !summoned) {
        showToast(tr
          ? '🐾 Kılıcın kalkanlıyı bitiremez: yoldaş çağır, yazmak vuruş olsun!'
          : '🐾 سيفك لا يقضي على صاحب الدرع: استدع رفيقا ليكون كتابة الجواب من الذاكرة ضربة!');
      }
    }
    // Director grace + pity, companion reaction, spatial bonus
    // charge (only after correct production), tutorial advance.
    directorState.current = directorResolved(
      directorState.current, result.success);
    engineRef.current?.companionReact(
      result.success ? 'celebrate' : 'encourage');
    if (result.success && spatialSuccess.current) addPartnerCharge(1);
    spatialSuccess.current = null;
    encounterRulesOverride.current = null;
    if (tutorialEncounter.current === 'produce' && result.success) {
      addPartnerCharge(2); // test passed = summon charge earned
      advanceTutorialState();
    } else if (tutorialEncounter.current === 'ambush'
      || tutorialEncounter.current === 'mushroom') {
      advanceTutorialState();
    } else if (tutorialEncounter.current === 'ring'
      && result.success) {
      passRing();
      const nextPassed = ringsPassedRef.current + 1;
      showToast(tr
        ? `⭕ Halka açıldı! Toprak genişledi: ${territoryName(nextPassed, lang)}`
        : `⭕ فُتحت الحلقة! اتسعت الأرض: ${territoryName(nextPassed, lang)}`);
      sfx.victory();
    }
    tutorialEncounter.current = null;
    setEncounter(null);
    engineRef.current?.setFrozen(false);
    engineRef.current?.clearFigures();
    engineRef.current?.setCompanionGuard(false);
  }, [encounter, recordChainCast, recordEncounter, showToast, lang,
    addPartnerCharge, advanceTutorialState]);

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

  // Tutorial beats that need a tap / panel / scripted encounter.
  const tutorialAction = useCallback(() => {
    const tut = useGame.getState().world.tutorial;
    if (tut.status !== 'active') return;
    sfx.tap();
    switch (tut.step) {
      case 'look-gate':
      case 'companion':
        if (tut.step === 'companion' && !useGame.getState().world.partner.activeId) {
          setActivePartner(capturedCount > 0
            ? (album.find((a) => a.captured)?.species.id ?? 'wild-blob')
            : 'wild-blob');
        }
        advanceTutorialState();
        break;
      case 'produce': {
        // Guided production x4 of the power rule: repetition until
        // memorized, and casts 2-4 mint the campfire's 3 embers.
        const powerRule = RULE_BY_ID.power;
        if (powerRule) {
          encounterRulesOverride.current = [
            powerRule, powerRule, powerRule, powerRule,
          ];
        }
        tutorialEncounter.current = 'produce';
        startRef.current('lost-traveler');
        break;
      }
      case 'blob-help': {
        // Live loop: test passed -> summon blob -> it marks a
        // sparkle -> collect -> recall into capsule.
        if (!doSummon('wild-blob')) break;
        const st = lastStats.current;
        const hx = st?.heroX ?? 0; const hz = st?.heroZ ?? 0;
        const clamped = clampTargetToTerritory(
          hx + 9, hz - 9, territoryRef.current)
          ?? { x: hx, z: hz };
        const target = {
          beat: 'sparkle' as MicroBeatKind,
          x: clamped.x, z: clamped.z, until: Date.now() + 180_000,
        };
        microRef.current = target;
        setMicroTarget(target);
        setWaypoint({ x: Math.round(target.x), z: Math.round(target.z) });
        engineRef.current?.setChallengeMarker({
          x: target.x, z: target.z, color: '#2ee6a8', icon: '✨',
        });
        engineRef.current?.companionReact('celebrate');
        showHelpLabel('gather-marked');
        break;
      }
      case 'mushroom-help': {
        // Summon mushroom first; its song = extra flash round.
        if (!doSummon('wild-mushnub')) break;
        setPartnerFlags({ extraFlashNext: true });
        tutorialEncounter.current = 'mushroom';
        const powerRule = RULE_BY_ID.power;
        if (powerRule) encounterRulesOverride.current = [powerRule];
        startRef.current('lost-traveler');
        break;
      }
      case 'bond':
        if (!useGame.getState().world.partner.activeId) {
          setActivePartner('wild-blob');
        }
        engineRef.current?.companionReact('celebrate');
        showToast(`❤️ ${tr
          ? 'Bağ kuruldu! Her doğru cevap yeteneği doldurur.'
          : 'صار رفيقك! كل إجابة صحيحة تملأ شريط المهارة.'}`);
        advanceTutorialState();
        break;
      case 'campfire':
        if (useGame.getState().world.buildings.campfire) {
          advanceTutorialState();
        } else {
          setPanel('build');
        }
        break;
      case 'ambush':
        tutorialEncounter.current = 'ambush';
        startChallengeRef.current('bandit-ambush', { tutorial: true });
        break;
      case 'map':
        setFullMapOpen(true);
        break;
      case 'wishlist':
        setPanel('shop');
        break;
      case 'mayor': {
        const city = layout.districts[0];
        if (city && canTravelTo(city.x, city.z, territoryRef.current)) {
          setWaypoint({ x: Math.round(city.x), z: Math.round(city.z) });
          const info = DISTRICTS.find((d) => d.id === city.id);
          showToast(`🏙️ ${info ? (tr ? info.nameTr : info.nameAr) : ''} 📍`);
        }
        advanceTutorialState();
        break;
      }
      case 'release':
        advanceTutorialState();
        engineRef.current?.companionReact('celebrate');
        sfx.victory();
        showToast(`🌅 ${tr ? 'Dünya senin!' : 'العالم لك!'}`);
        break;
      default:
        break;
    }
  }, [advanceTutorialState, album, capturedCount, layout, setActivePartner,
    setWaypoint, showToast, showHelpLabel, setPartnerFlags, tr]);
  // Auto-advance: campfire built / wishlist chosen / map opened.
  useEffect(() => {
    if (tutorialActive && tutorial.step === 'campfire'
      && world.buildings.campfire) advanceTutorialState();
  }, [tutorialActive, tutorial.step, world.buildings.campfire,
    advanceTutorialState]);
  useEffect(() => {
    if (tutorialActive && tutorial.step === 'wishlist'
      && world.wishlist.length > 0) advanceTutorialState();
  }, [tutorialActive, tutorial.step, world.wishlist.length,
    advanceTutorialState]);
  useEffect(() => {
    if (tutorialActive && tutorial.step === 'map' && fullMapOpen) {
      advanceTutorialState();
    }
  }, [tutorialActive, tutorial.step, fullMapOpen, advanceTutorialState]);
  // Tutorial move ring marker.
  useEffect(() => {
    if (tutorialActive && tutorial.step === 'move' && heroReady) {
      engineRef.current?.setChallengeMarker({
        x: 0, z: 0, color: '#2ee6a8', icon: '🕹️',
      });
    } else if (!challenge && !microTarget) {
      engineRef.current?.setChallengeMarker(null);
    }
  }, [tutorialActive, tutorial.step, heroReady, challenge, microTarget]);

  // Summon law: capsule -> throw -> help -> recall. Charge comes
  // ONLY from correct production (memorization test passed).
  const doSummon = useCallback((id?: string): boolean => {
    const current = useGame.getState().world.partner;
    if (id && current.summonedId && current.summonedId !== id) {
      const info = engineRef.current?.nearestEnemyInfo();
      if (!switchPartner(id, info?.breakWindow ?? false)) {
        sfx.denied();
        showToast(tr
          ? '⚡ Değişim 1 güç ister (kalkan kırılınca bedava). Kural yazarak güç kazan!'
          : '⚡ التبديل يطلب قوة واحدة ومجاني عند كسر الدرع. اكسب القوة بكتابة الجواب من الذاكرة!');
        return false;
      }
      engineRef.current?.setSummoned(id);
      engineRef.current?.throwRelease('#ffd166');
      sfx.victory();
      showToast(tr ? '🔄 Yoldaş değişti!' : '🔄 غيّرت رفيقك!');
      return true;
    }
    if (id) setTeamMember(id);
    const before = useGame.getState().world.partner;
    if (!before.activeId && !id) return false;
    if (!summonPartner()) {
      sfx.denied();
      showToast(`🔮 ${summonText(lang,
        useGame.getState().world.partner.charge)}`);
      return false;
    }
    const activeId = useGame.getState().world.partner.activeId;
    engineRef.current?.setSummoned(activeId);
    engineRef.current?.throwRelease(
      activeId === 'wild-mushnub' ? '#ff8fab' : '#2ee6a8');
    sfx.victory();
    if (activeId
      && !(useGame.getState().world.partner.introduced ?? [])
        .includes(activeId)) {
      setIntroCard(activeId);
      markIntroduced(activeId);
    }
    return true;
  }, [setTeamMember, summonPartner, switchPartner, markIntroduced,
    showToast, lang, tr]);
  const doRecall = useCallback(() => {
    recallPartner();
    engineRef.current?.setSummoned(null);
    sfx.tap();
    showToast(tr
      ? '🔮 Kapsüle döndü. Gerektiğinde yine çağır.'
      : '🔮 عاد إلى الكبسولة. استدعِه عند الحاجة.');
  }, [recallPartner, showToast, tr]);

  // Partner skill: charged by correct production, never answers.
  const usePartnerSkill = useCallback(() => {
    const partnerNow = useGame.getState().world.partner;
    if (!partnerNow.summonedId) {
      // Stored in capsule: tapping summons first (bring out when needed).
      doSummon();
      return;
    }
    if (!canUsePartnerSkill(partnerNow)) {
      sfx.denied();
      showToast(`🐾 ${partnerChargeText(lang,
        useGame.getState().world.partner.charge)}`);
      return;
    }
    if (!spendPartnerCharge()) return;
    const job = activeJobRef.current ?? 'gather';
    const affected = engineRef.current?.partnerSkillFx(job) ?? 0;
    if (job === 'cook') engineRef.current?.healFromCompanion(25);
    if (affected > 0) {
      showToast(tr
        ? `⚔️ ${JOB_FINISHERS[job].nameTr}: ${affected} düşman vuruldu!`
        : `⚔️ ${JOB_FINISHERS[job].nameAr}: ضرب ${affected} عدو!`);
    }
    const refund = bondSkillRefund(
      useGame.getState().world.partner.bond ?? 0);
    if (refund > 0) addPartnerCharge(refund);
    engineRef.current?.companionReact('celebrate');
    sfx.victory();
    if (job === 'scout' || job === 'gather') {
      const st = lastStats.current;
      const nearest = sites
        .filter((site) => canTravelTo(site.x, site.z,
          territoryRef.current))
        .sort((a, b) =>
        Math.hypot(a.x - (st?.heroX ?? 0), a.z - (st?.heroZ ?? 0))
        - Math.hypot(b.x - (st?.heroX ?? 0), b.z - (st?.heroZ ?? 0)))[0];
      if (nearest) {
        setWaypoint({ x: Math.round(nearest.x), z: Math.round(nearest.z) });
        const target = {
          beat: 'companion-find' as MicroBeatKind,
          x: nearest.x, z: nearest.z, until: Date.now() + 120_000,
        };
        microRef.current = target;
        setMicroTarget(target);
        engineRef.current?.setChallengeMarker({
          x: nearest.x, z: nearest.z, color: '#ffd166',
          icon: ENCOUNTER_BY_ID[nearest.typeId].icon,
        });
        showHelpLabel(job === 'gather' ? 'gather-marked' : 'scout-marked');
        showToast(`${COMPANION_ABILITIES[job].icon} ${
          tr ? COMPANION_ABILITIES[job].skillTr
            : COMPANION_ABILITIES[job].skillAr} 📍`);
      }
    } else if (job === 'guard') {
      setPartnerFlags({ shieldNext: true });
      engineRef.current?.setCompanionGuard(true);
      window.setTimeout(
        () => engineRef.current?.setCompanionGuard(false), 3000);
      showHelpLabel('guard-shield');
      showToast(`🛡️ ${tr ? COMPANION_ABILITIES.guard.skillTr
        : COMPANION_ABILITIES.guard.skillAr}`);
    } else if (job === 'sing') {
      setPartnerFlags({ extraFlashNext: true });
      showHelpLabel('sing-flash');
      showToast(`🎵 ${tr ? COMPANION_ABILITIES.sing.skillTr
        : COMPANION_ABILITIES.sing.skillAr}`);
    } else if (job === 'craft') {
      setPanel('build');
      showHelpLabel('craft-open');
      showToast(`🔨 ${tr ? COMPANION_ABILITIES.craft.skillTr
        : COMPANION_ABILITIES.craft.skillAr}`);
    } else {
      showToast(`🍲 ${tr
        ? `Dinlen: ${night.unreviewedDue.length} tekrar seni bekliyor`
        : `استرح: ${night.unreviewedDue.length} مراجعات تنتظرك`}`);
    }
  }, [night.unreviewedDue.length, setPartnerFlags, setWaypoint,
    showToast, sites, spendPartnerCharge, tr]);

  const nearDistrict = DISTRICTS.find((d) => d.id === prox.districtId);
  const nearState = districts.find((d) => d.districtId === prox.districtId);
  const isNight = stats ? stats.timeOfDay < 0.24 || stats.timeOfDay > 0.8 : false;
  const isDusk = stats
    ? stats.timeOfDay >= 0.68 || stats.timeOfDay < 0.3 : false;
  const clock = stats
    ? `${String(Math.floor(stats.timeOfDay * 24)).padStart(2, '0')}:${
      String(Math.floor((stats.timeOfDay * 24 % 1) * 60)).padStart(2, '0')}`
    : '--:--';
  // v2.4 HUD derivations (all optional-contract safe).
  const heroStateRaw = statsV24?.heroState
    ?? (engineRef.current as unknown as EngineV24 | null)?.heroState;
  const mode = heroMode(heroStateRaw, stats?.sailing ?? false);
  const crouchOn = crouchUi || mode === 'crouch';
  const hpFrac = hpFraction(statsV24?.heroHp, statsV24?.heroMaxHp)
    ?? hitHp ?? 1;
  const heroStaminaFrac = statsV24?.heroStamina !== undefined
    ? Math.min(1, Math.max(0, statsV24.heroStamina > 1
      ? statsV24.heroStamina / 100 : statsV24.heroStamina))
    : (stats?.stamina ?? 1);
  const nearestEnemyDist = (statsV24?.nearestEnemyDist !== undefined
    && statsV24.nearestEnemyDist >= 0)
    ? statsV24.nearestEnemyDist
    : (enemyPing && stats
      ? Math.round(Math.hypot(enemyPing.x - stats.heroX,
        enemyPing.z - stats.heroZ)) : null);
  const enemyPings: EnemyPing[] | undefined = statsV24?.enemies
    ?? (enemyPing && Date.now() - enemyPing.at < 5000
      ? [enemyPing] : undefined);
  const lowHp = hpFrac <= 0.3 && heroReady && !encounter;
  // HUD auto-hide: wake on any number that changes / danger.
  const hudDanger = enemyAlert >= 2 || lowHp || !!challenge;
  useEffect(() => {
    setHudWakeAt(Date.now());
  }, [partner.charge, partner.summonedId, world.economy.tokens,
    power.xp, hpFrac, toastQueue.length, challenge]);
  const faded = hudFaded({
    mode: settings.hudMode ?? 'auto',
    msSinceChange: hudNow - hudWakeAt,
    danger: hudDanger,
    overlayOpen: menuOpen || panel !== null || fullMapOpen || !!encounter,
  });
  // Capture aim readout: near a lesson city whose family companion
  // is not captured yet, show the exact deterministic mastery %.
  const captureTarget = (() => {
    if (!nearDistrict || encounter || challenge) return null;
    const family = RULES.find((r) => r.district === nearDistrict.id)?.family;
    if (!family) return null;
    const species = CREATURE_BY_FAMILY[family];
    const entry = album.find((a) => a.species.id === species.id);
    if (!entry || entry.captured) return null;
    const facts = RULES.filter((r) => r.family === family).map((r) => ({
      id: r.id,
      fraction: masteryFraction(chain.rules[r.id]),
      mastered: isMastered(chain.rules[r.id]),
    }));
    return {
      species, entry,
      readout: captureReadout({
        avg: entry.avg, rules: facts,
        teamSize: (partner.team ?? []).length, teamSlots: TEAM_SLOTS,
      }),
    };
  })();
  const centre = centreBandWinner({
    challenge: !!challenge && !encounter,
    capture: !!captureTarget && !captureShake,
    toast: !!toastQueue[0] && !menuOpen && panel === null,
    objective: true,
  });
  // Side-drawer notice identity: any new writing flashes the tab
  // until the player opens it; closing after reading stops flash.
  const noticeKey = [
    tutorialActive ? `tut:${tutorial.step}` : '',
    toastQueue[0]?.msg ?? '',
    challenge ? `ch:${challenge.kind}:${challenge.phase}` : '',
    captureTarget ? `cap:${captureTarget.species.id}` : '',
    bark ?? '', helpLabel ?? '',
  ].join('|');
  const noticeUnread = !noticeOpen && noticeKey.replace(/\|/g, '') !== ''
    && noticeKey !== noticeSeen;
  useEffect(() => {
    if (noticeOpen) setNoticeSeen(noticeKey);
  }, [noticeOpen, noticeKey]);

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
    id: Panel; icon: typeof Hammer;
    label?: StringKey; labelTr?: string; labelAr?: string;
  }[] = [
    { id: 'bag', icon: Backpack, labelTr: 'Çanta', labelAr: 'الحقيبة' },
    { id: 'creatures', icon: PawPrint, label: 'worldCreatures' },
    { id: 'build', icon: Hammer, label: 'worldBuild' },
    { id: 'quests', icon: ScrollText, label: 'worldQuests' },
    { id: 'shop', icon: ShoppingBag, label: 'shopTitle' },
    { id: 'codex', icon: BookOpen, label: 'codexTitle' },
    { id: 'story', icon: BookOpen, label: 'worldStory' },
    { id: 'options', icon: Settings, labelTr: 'Seçenekler', labelAr: 'الخيارات' },
    { id: 'credits', icon: Info, label: 'worldCredits' },
  ];
  const tabLabel = (tab: (typeof tabs)[number]): string => tab.label
    ? t(lang, tab.label)
    : (tr ? tab.labelTr ?? tab.id : tab.labelAr ?? tab.id);

  const region = stats?.region ?? 'first-map';
  const regionKey: StringKey = region === 'continent' ? 'regionContinent'
    : region === 'island' ? 'regionIsland'
      : region === 'sea' ? 'regionSea' : 'regionFirstMap';
  // Honest compass (harvest #16): heading + bearing to the continent
  // derive from the same measured hero position/heading as the world.
  const currentRegion = stats ? regionAt(stats.heroX, stats.heroZ) : null;
  const visitedRegions = world.continent?.visitedRegions ?? [];
  const heroVerdict = stats
    ? territoryVerdict(stats.heroX, stats.heroZ, territoryCtx) : 'denied';
  useEffect(() => {
    // Marking defence (v2.6): hero ready + occupiable + centre legal.
    if (heroReady && currentRegion && heroVerdict !== 'denied'
      && canTravelTo(currentRegion.x, currentRegion.z, territoryCtx)) {
      markRegionVisited(currentRegion.n);
    }
  }, [currentRegion?.n, heroReady, heroVerdict]); // eslint-disable-line
  const visitedPlaces = world.continent?.visitedPlaces ?? [];
  useEffect(() => {
    if (!heroReady || heroVerdict === 'denied') return;
    if (region === 'island'
      && canTravelTo(layout.island.x, layout.island.z, territoryCtx)) {
      markPlaceVisited('island');
    } else if (region === 'continent'
      && canTravelTo(layout.seaChannel.x1 + 14, 0, territoryCtx)) {
      markPlaceVisited('continent');
    }
  }, [region, heroReady, heroVerdict]); // eslint-disable-line
  // Panel/menu/map freeze (v2.6): reading never walks the hero
  // into the wall or past a site; placing stays live.
  useEffect(() => {
    engineRef.current?.setFrozen(
      (fullMapOpen || menuOpen || panel !== null) && placing === null);
  }, [fullMapOpen, menuOpen, panel, placing]);
  // Direct shortcuts (Palworld grammar): every screen one key away,
  // Esc closes the TOPMOST layer only. Typing fields are exempt.
  const keyStateRef = useRef({ menuOpen, panel, fullMapOpen });
  keyStateRef.current = { menuOpen, panel, fullMapOpen };
  // v3.8: Android back / Escape closes ONE layer per press, topmost
  // first — never exits the app from under an open layer. During an
  // encounter/exam the press is swallowed (no accidental exit).
  const layerRef = useRef({
    devOpen, fullMapOpen, panel, menuOpen, noticeOpen, summonOpen,
    placing, encounter, examWave,
  });
  layerRef.current = {
    devOpen, fullMapOpen, panel, menuOpen, noticeOpen, summonOpen,
    placing, encounter, examWave,
  };
  useEffect(() => registerBackHandler(() => {
    const st = layerRef.current;
    if (st.devOpen) { setDevOpen(false); return true; }
    if (st.fullMapOpen) { setFullMapOpen(false); return true; }
    if (st.panel) { setPanel(null); setMenuOpen(true); return true; }
    if (st.menuOpen) { setMenuOpen(false); return true; }
    if (st.noticeOpen) { setNoticeOpen(false); return true; }
    if (st.summonOpen) { setSummonOpen(false); return true; }
    if (st.placing) { setPlacing(null); return true; }
    if (st.encounter || st.examWave) return true;
    return false;
  }), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT'
        || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      const st = keyStateRef.current;
      if (e.key === 'Tab') {
        e.preventDefault();
        setFullMapOpen((o) => !o);
      } else if (e.key === 'Escape') {
        // Same one-layer rule as Android back (v3.8).
        const lr = layerRef.current;
        if (lr.devOpen) setDevOpen(false);
        else if (st.fullMapOpen) setFullMapOpen(false);
        else if (st.panel) { setPanel(null); setMenuOpen(true); }
        else if (st.menuOpen) setMenuOpen(false);
        else if (lr.noticeOpen) setNoticeOpen(false);
        else if (lr.summonOpen) setSummonOpen(false);
      } else if (e.key.toLowerCase() === 'm') {
        setFullMapOpen((o) => !o);
      } else if (e.key.toLowerCase() === 'b') {
        setMenuOpen(false); setPanel('bag');
      } else if (e.key.toLowerCase() === 'c') {
        setMenuOpen(false); setPanel('creatures');
      } else if (['1', '2', '3'].includes(e.key)) {
        const team = normalizeTeam(
          useGame.getState().world.partner.team ?? [],
          useGame.getState().world.partner.activeId);
        const id = team[Number(e.key) - 1];
        if (id) {
          if (useGame.getState().world.partner.summonedId === id) {
            doRecall();
          } else doSummon(id);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setWaypoint, doSummon, doRecall]);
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
  useEffect(() => {
    if (nearGate && heroReady && heroVerdict !== 'denied'
      && canTravelTo(GATE_SITE.x, GATE_SITE.z, territoryCtx)) {
      markPlaceVisited('gate');
    }
  }, [nearGate, heroReady, heroVerdict]); // eslint-disable-line
  const gateState = gateCheck(power, blackStones, gateOpen);
  const nearSite = nearDistrict
    ? layout.districts.find((d) => d.id === nearDistrict.id) : null;
  const challengeTarget = challenge
    ? challenge.plan.checkpoints[challenge.idx] : null;
  const nearestSiteInfo = stats
    ? sites.filter((site) => canTravelTo(site.x, site.z, territoryCtx))
      .sort((a, b) =>
      Math.hypot(a.x - stats.heroX, a.z - stats.heroZ)
      - Math.hypot(b.x - stats.heroX, b.z - stats.heroZ))[0]
    : undefined;
  const legalWaypoint = waypoint
    ? clampTargetToTerritory(waypoint.x, waypoint.z, territoryCtx)
    : null;
  const objectiveTarget = challengeTarget
    ?? (microTarget ? { x: microTarget.x, z: microTarget.z } : null)
    ?? legalWaypoint
    ?? (nearSite ? { x: nearSite.x, z: nearSite.z } : null)
    ?? (nearestSiteInfo
      ? { x: nearestSiteInfo.x, z: nearestSiteInfo.z } : null);
  const objectiveDist = objectiveTarget && stats
    ? Math.round(Math.hypot(objectiveTarget.x - stats.heroX,
      objectiveTarget.z - stats.heroZ)) : null;
  const nextActionText = tutorialActive
    ? `${TUTORIAL_TEXT[tutorial.step].icon} ${
      tr ? TUTORIAL_TEXT[tutorial.step].objectiveTr
        : TUTORIAL_TEXT[tutorial.step].objectiveAr}`
    : challenge
      ? `${CHALLENGES[challenge.kind].icon} ${
        challenge.phase === 'telegraph'
          ? (tr ? CHALLENGES[challenge.kind].telegraphTr
            : CHALLENGES[challenge.kind].telegraphAr)
          : (tr ? CHALLENGES[challenge.kind].objectiveTr
            : CHALLENGES[challenge.kind].objectiveAr)}${
        objectiveDist !== null ? ` · ${objectiveDist}m` : ''}`
      : microTarget
        ? `${MICRO_BEAT_TEXT[microTarget.beat].icon} ${
          tr ? MICRO_BEAT_TEXT[microTarget.beat].tr
            : MICRO_BEAT_TEXT[microTarget.beat].ar}${
          objectiveDist !== null ? ` · ${objectiveDist}m` : ''}`
        : waypoint
          ? `📍 ${tr ? 'İşarete git' : 'اذهب إلى العلامة'} · ${objectiveDist ?? 0}m`
          : nearestSiteInfo
            ? `${ENCOUNTER_BY_ID[nearestSiteInfo.typeId].icon} ${
              tr ? ENCOUNTER_BY_ID[nearestSiteInfo.typeId].nameTr
                : ENCOUNTER_BY_ID[nearestSiteInfo.typeId].nameAr} · ${
              objectiveDist ?? 0}m`
            : `🎯 ${t(lang, region === 'continent'
              ? 'objectiveContinent' : 'objectiveGate')}`;
  const objectiveBearing = objectiveTarget
    ? Math.round(((Math.atan2(
      objectiveTarget.x - (stats?.heroX ?? 0),
      -(objectiveTarget.z - (stats?.heroZ ?? 0))) * 180) / Math.PI
      + 360) % 360)
    : null;

  const overlayOpen = menuOpen || panel !== null || encounter !== null
    || examWave !== null || fullMapOpen || !heroReady;
  const objectiveKey = region === 'continent'
    ? 'objectiveContinent' : 'objectiveGate';
  // Weekly event + objective changes surface as one toast, not a card.
  const weeklyToastShown = useRef(false);
  useEffect(() => {
    if (weeklyToastShown.current) return;
    weeklyToastShown.current = true;
    const timer = window.setTimeout(() => {
      setToastQueue((q) => (q.length > 0 ? q : enqueueToast(q,
        `🎪 ${t(lang, 'worldEvent')}: ${tr ? event.nameTr : event.nameAr}`)));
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

  // Floating joystick zone (nipplejs dynamic, dataOnly): inside the
  // HUD layer normally (tutorial card z7 stays tappable above the
  // zone z6); while placing, HUD hides so the zone renders outside
  // it — movement while placing keeps working as in v2.3.
  const joystickZone = !overlayOpen ? (
    <div className="world-joystick-zone"
      ref={setJoyZone} data-testid="world-joystick"
      data-sprint={sprinting ? '1' : '0'}
      data-active={joyActive ? '1' : '0'}
      role="application" aria-label="joystick"
      style={{ position: 'absolute', left: 0, bottom: 0,
        width: 'min(38vw, 160px)', height: 170, zIndex: 6,
        touchAction: 'none', userSelect: 'none',
        WebkitUserSelect: 'none' }}>
      <div ref={joyBaseRef}
        className={`world-joystick${
          joyActive ? ' active' : ''}${
          sprinting ? ' sprinting' : ''}`}
        style={{ position: 'absolute', left: 16,
          bottom: 'calc(20px + var(--safe-bottom, 0px))',
          pointerEvents: 'none' }}>
        <div className="world-knob" ref={joyKnobRef} />
      </div>
    </div>
  ) : null;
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
      {!heroReady && (
        <div className="world-loading-screen" data-testid="world-loading"
          role="status" aria-label={t(lang, 'loadingWorld')}>
          <img
            src={`${import.meta.env.BASE_URL}brand/icon.jpg`}
            alt=""
            className="brand-emblem loading-emblem"
            data-testid="loading-emblem"
          />
          <h2 dir="ltr">{t(lang, 'appName')}</h2>
          <div className="world-loading-bar" dir="ltr">
            <div style={{ width: `${Math.round(loadPct * 100)}%` }} />
          </div>
          <p>{t(lang, 'loadingWorld')}{' '}
            <bdi dir="ltr">{Math.round(loadPct * 100)}%</bdi>
          </p>
          <p>{t(lang, 'loadingTip')}</p>
        </div>
      )}

      {/* Always-on HUD only: back, vitals, compass, radar, joystick,
          one menu button + contextual chip. Hidden under any overlay. */}
      <div className={`world-hud-layer${overlayOpen || placing
        ? ' hud-hidden' : ''}${faded ? ' hud-faded' : ''}${
        settings.hudMode === 'minimal' ? ' hud-minimal' : ''}`}
        data-testid="hud-layer" data-faded={faded ? '1' : '0'}>
        <button type="button" className="world-back" data-testid="world-back"
          aria-label={tr ? 'Duraklat / seçenekler' : 'إيقاف مؤقت / الخيارات'}
          onClick={() => { setMenuOpen(false); setPanel('options'); }}>
          <ArrowLeft size={20} />
        </button>
        <button type="button" className="dev-stages-btn"
          data-testid="dev-stages-btn"
          onClick={() => setDevOpen(true)}>
          🛠️ {tr ? 'Aşamalar' : 'المراحل'}
        </button>
        <div className="world-vitals" data-testid="world-power">
          <img
            src={`${import.meta.env.BASE_URL}brand/icon.jpg`}
            alt=""
            className="world-portrait"
            data-testid="world-portrait"
            aria-hidden="true"
          />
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
            <span className="world-hero-bars" data-testid="world-hero-bars">
              <span className="hud-bar hud-hp" data-testid="world-hero-hp"
                role="meter" aria-valuenow={Math.round(hpFrac * 100)}
                aria-label={tr ? 'Can' : 'الصحة'}>
                <span style={{ width: `${Math.round(hpFrac * 100)}%` }}
                  className={hpFrac <= 0.3 ? 'low' : ''} />
              </span>
              <span className="hud-bar hud-stamina"
                data-testid="world-hero-stamina" role="meter"
                aria-valuenow={Math.round(heroStaminaFrac * 100)}
                aria-label={tr ? 'Dayanıklılık' : 'التحمل'}>
                <span style={{
                  width: `${Math.round(heroStaminaFrac * 100)}%`,
                }} className={heroStaminaFrac <= 0.2 ? 'low' : ''} />
              </span>
            </span>
            <span className="world-nameplate" dir="ltr">BLISS GRADUATE</span>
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
        </div>
        {isDusk && night.threat === 'danger' && (
          <div className="world-night-chip" data-testid="world-night">
            👹 {night.unreviewedDue.length}
          </div>
        )}
        {enemyAlert >= 1 && (
          <div className="world-enemy-alert" data-testid="world-enemy-alert"
            data-alert={enemyAlert}
            style={{ position: 'absolute',
              top: 'calc(184px + var(--safe-top, 0px))', right: 10,
              zIndex: 6, pointerEvents: 'none',
              background: enemyAlert >= 2
                ? 'rgba(150,10,30,.85)' : 'rgba(120,80,0,.85)',
              border: `1.5px solid ${enemyAlert >= 2 ? '#ff5d73' : '#ffb703'}`,
              color: '#fff', borderRadius: 999, padding: '3px 10px',
              fontSize: 12, fontWeight: 900, whiteSpace: 'nowrap',
              boxShadow: '0 4px 14px rgba(0,0,0,.5)' }}>
            {enemyAlert >= 2 ? '❗' : '❓'}
            {nearestEnemyDist !== null && nearestEnemyDist !== undefined
              ? ` ${Math.round(nearestEnemyDist)}m` : ''}
          </div>
        )}
        {forgetting.intensity > 0.08 && (
          <div className="forgetting-vignette" aria-hidden="true"
            data-testid="forgetting-vignette"
            style={{ opacity: Math.min(0.9, forgetting.intensity) }} />
        )}
        {forgettingCopy && !encounter && (
          <button type="button" className="forgetting-chip"
            data-testid="forgetting-chip"
            data-level={forgetting.level}
            style={{ position: 'absolute',
              top: 'calc(148px + var(--safe-top, 0px))', insetInlineStart: 10,
              zIndex: 6 }}
            onClick={() => {
              const typeId = forgetting.level === 'storm'
                ? 'asymptote-stalker' as const
                : forgetting.level === 'fog'
                  ? 'echo-mimic' as const : 'bandit-ambush' as const;
              const remaining = cooldownRemainingMs(
                useGame.getState().world.encounters, typeId);
              if (remaining > 0) {
                sfx.denied();
                showToast(`⏳ ${t(lang, 'encCooldown')}: ${
                  Math.ceil(remaining / 1000)}s`);
                return;
              }
              startEncounter(typeId);
            }}>
            <span aria-hidden="true">🌫️</span>
            <span>{forgettingCopy.title}
              <small>{forgettingCopy.body}</small>
            </span>
          </button>
        )}
        {bark && !encounter && (
          <div className="companion-bark" data-testid="companion-bark"
            style={{ position: 'absolute',
              bottom: 'calc(196px + var(--safe-bottom, 0px))',
              insetInlineStart: 14, zIndex: 6 }}>
            🐾 {bark}
          </div>
        )}
        {/* Damage flash + horror/low-HP heartbeat vignettes. */}
        <div className="world-damage-vignette" aria-hidden="true"
          data-testid="world-damage-vignette"
          style={{ position: 'absolute', inset: 0, zIndex: 4,
            pointerEvents: 'none', opacity: hitFlash.opacity,
            transition: 'opacity .5s ease',
            background: `radial-gradient(ellipse at center, transparent 42%, rgba(${hitFlash.color},.55) 78%, rgba(${hitFlash.color},.9) 100%)` }} />
        <div className="world-horror-vignette" aria-hidden="true"
          data-testid="world-horror-vignette"
          style={{ position: 'absolute', inset: 0, zIndex: 4,
            pointerEvents: 'none',
            opacity: beatOn ? (aggro ? 0.95 : 0.7)
              : lowHp ? 0.45 : horrorBeat ? 0.3 : 0,
            transition: 'opacity .32s ease',
            background: 'radial-gradient(ellipse at center, transparent 38%, rgba(20,0,8,.55) 75%, rgba(60,0,14,.92) 100%)' }} />
        <CompassStrip heading={stats?.heading ?? Math.PI}
          objectiveBearing={objectiveBearing} lang={lang} />
        <Radar heroX={stats?.heroX ?? 0} heroZ={stats?.heroZ ?? 0}
          heading={stats?.heading ?? Math.PI}
          visited={visitedRegions} waypoint={waypoint}
          objective={objectiveTarget}
          caption={waypoint
            ? `📍 ${Math.round(Math.hypot(
              waypoint.x - (stats?.heroX ?? 0),
              waypoint.z - (stats?.heroZ ?? 0)))}m · ⭕ ${
              currentRing(ringsPassed)?.lessonTo ?? '✓'}.L`
            : region === 'sea' ? '🌊'
            : region === 'continent' ? '⚔️'
              : `⭕ ${currentRing(ringsPassed)?.kind === 'review' ? `↺1–${currentRing(ringsPassed)?.lessonTo}.L` : `${currentRing(ringsPassed)?.lessonTo ?? '✓'}.L`}${objectiveTarget
                ? ` · ${Math.round(Math.hypot(
                  objectiveTarget.x - (stats?.heroX ?? 0),
                  objectiveTarget.z - (stats?.heroZ ?? 0)))}m` : ''}`}
          zoom={radarZoom} lang={lang} sites={siteMarkers}
          headingUp={headingUp} enemies={enemyPings}
          onToggleHeadingUp={() => setSettings({ minimapHeadingUp: !headingUp })}
          onToggleZoom={() => setRadarZoom((z) => (z <= 60 ? 110 : 45))}
          onOpenMap={() => setFullMapOpen(true)} />
        {/* Currency adjunct under radar: spendable, apart from XP. */}
        <div className="hud-currency" data-testid="hud-currency">
          <span data-testid="world-tokens">🪙 {world.economy.tokens}</span>
          <span data-testid="world-stones">
            ⚫ {blackStones}/{BLACK_STONES_REQUIRED}
          </span>
        </div>
        {/* v3.1: all writing lives in a side drawer. A flashing
            tab on the edge announces it; tapping slides the text
            in from the side, never over the hero's centre view. */}
        <button type="button"
          className={`notice-tab${noticeUnread ? ' flashing' : ''}${
            noticeOpen ? ' open' : ''}`}
          data-testid="notice-tab"
          data-unread={noticeUnread ? '1' : '0'}
          aria-expanded={noticeOpen}
          aria-label={tr ? 'Görev ve metinler' : 'المهمة والنصوص'}
          onClick={() => setNoticeOpen((o) => !o)}>
          <span className="notice-tab-icon" aria-hidden="true">◆</span>
          <span className="notice-tab-label">
            {tr ? 'GÖREV' : 'المهمة'}
          </span>
          {noticeUnread && <span className="notice-badge">!</span>}
        </button>
        <aside className={`notice-drawer${noticeOpen ? ' open' : ''}`}
          data-testid="notice-drawer" aria-hidden={!noticeOpen}>
          <div className="notice-drawer-head">
            <strong>◆ {tr ? 'GÖREV' : 'المهمة'}</strong>
            <button type="button" className="notice-close"
              data-testid="notice-close"
              aria-label={tr ? 'Kapat' : 'أغلق'}
              onClick={() => setNoticeOpen(false)}>✕</button>
          </div>
        {/* Centre band = one queue slot: challenge > capture >
            toast > objective. Never a stack (old same-slot bug). */}
        {centre === 'toast' && toastQueue[0] && (
          <div className="world-toast" data-testid="world-toast">
            {toastQueue[0].msg}
          </div>
        )}
        {centre === 'objective' && (
          <div className="world-objective-line"
            data-testid="world-objective-line">
            {nextActionText}
          </div>
        )}
        {centre === 'capture' && captureTarget && (
          <div className="capture-readout" data-testid="capture-readout"
            data-pct={captureTarget.readout.pct} role="status">
            <span className="capture-reticle" aria-hidden="true">◎</span>
            <strong>
              {captureTarget.species.icon}{' '}
              {tr ? captureTarget.species.stageNamesTr[0]
                : captureTarget.species.stageNamesAr[0]}
            </strong>
            <span className="capture-pct">
              {tr ? 'Ezber' : 'الحفظ'} %{captureTarget.readout.pct}
            </span>
            <small>
              {tr
                ? `Ustalaşılan ${captureTarget.readout.masteredCount}/${captureTarget.readout.totalRules} kural · şans yok, ezber var`
                : `أتقنت ${captureTarget.readout.masteredCount} من ${captureTarget.readout.totalRules} قواعد · لا حظ، بل حفظ`}
              {captureTarget.readout.missingRuleIds[0] && (
                <> · {tr ? 'Sıradaki' : 'التالي'}:{' '}
                  {(() => { const r = RULE_BY_ID[captureTarget.readout.missingRuleIds[0] as string];
                    return r ? (tr ? r.nameTr : r.nameAr) : ''; })()}
                </>
              )}
            </small>
            <button type="button" className="world-action"
              data-testid="capture-call"
              onClick={() => setCaptureShake({
                speciesId: captureTarget.species.id, beat: 0,
              })}>
              🔮 {tr ? 'Onu çağır ve salla' : 'استدعِه وهزّه'}
            </button>
          </div>
        )}
        {tutorialActive && !encounter && (
          <div className="tutorial-card" data-testid="tutorial-card"
            data-step={tutorial.step}>
            <p className="tutorial-guide">
              🐾 {tr ? TUTORIAL_TEXT[tutorial.step].guideTr
                : TUTORIAL_TEXT[tutorial.step].guideAr}
            </p>
            {(tutorial.step === 'companion'
              || tutorial.step === 'blob-help'
              || tutorial.step === 'mushroom-help') && (
              <div className="benefit-cards">
                {STARTER_BENEFIT_CARDS.filter((card) =>
                  tutorial.step === 'companion'
                  || (tutorial.step === 'blob-help'
                    && card.id === 'wild-blob')
                  || (tutorial.step === 'mushroom-help'
                    && card.id === 'wild-mushnub')).map((card) => (
                  <article key={card.id} className="benefit-card"
                    data-testid={`companion-benefit-${card.id}`}>
                    <strong>{card.icon} {tr ? card.nameTr : card.nameAr}
                      {' · '}{tr ? card.jobTr : card.jobAr}</strong>
                    <p>{tr ? card.benefitTr : card.benefitAr}</p>
                  </article>
                ))}
                <p className="benefit-charge">
                  {partnerChargeText(lang, partner.charge)}
                </p>
              </div>
            )}
            <div className="tutorial-actions">
              {(tr ? TUTORIAL_TEXT[tutorial.step].actionTr
                : TUTORIAL_TEXT[tutorial.step].actionAr) && (
                <button type="button" className="world-action"
                  data-testid="tutorial-action"
                  onClick={tutorialAction}>
                  {tr ? TUTORIAL_TEXT[tutorial.step].actionTr
                    : TUTORIAL_TEXT[tutorial.step].actionAr}
                </button>
              )}
              <button type="button" className="world-tool"
                data-testid="tutorial-skip"
                onClick={() => {
                  skipTutorialState();
                  engineRef.current?.setChallengeMarker(null);
                  showToast(`🌅 ${tr
                    ? 'Şerhi atladın; dünya senin!'
                    : 'تخطيت الشرح، والعالم لك!'}`);
                }}>
                {tr ? 'Biliyorum, atla' : 'أعرف هذا، تخطَّ الشرح'}
              </button>
            </div>
          </div>
        )}
        {helpLabel && !encounter && (
          <div className="companion-help-label"
            data-testid="companion-help-label" role="status">
            {helpLabel}
          </div>
        )}
        {challenge && !encounter && centre === 'challenge' && (
          <div className="challenge-banner" data-testid="challenge-banner"
            data-kind={challenge.kind} data-phase={challenge.phase}>
            <strong>
              {CHALLENGES[challenge.kind].icon}{' '}
              {tr ? CHALLENGES[challenge.kind].nameTr
                : CHALLENGES[challenge.kind].nameAr}
              {' '}{'⭐'.repeat(challenge.plan.difficulty)}
            </strong>
            <span>
              {challenge.phase === 'telegraph'
                ? (tr ? CHALLENGES[challenge.kind].telegraphTr
                  : CHALLENGES[challenge.kind].telegraphAr)
                : challenge.phase === 'hold'
                  ? `${tr ? 'Halkada kal' : 'ابق في الحلقة'} ${
                    Math.ceil(challenge.plan.holdSec - challenge.holdAcc)}s`
                  : (tr ? CHALLENGES[challenge.kind].objectiveTr
                    : CHALLENGES[challenge.kind].objectiveAr)}
              {challenge.plan.checkpoints.length > 1
                && ` · ${challenge.idx + 1}/${challenge.plan.checkpoints.length}`}
            </span>
            {challenge.phase === 'action' && (
              <button type="button" className="world-action"
                data-testid="challenge-action"
                onClick={() => openProduction(challenge, true)}>
                {challenge.kind === 'gather-fishing'
                  ? (tr ? '🎣 Olta at / topla' : '🎣 ألقِ الصنارة / اجمع')
                  : (tr ? '🗼 Tırman' : '🗼 تسلَّقْ')}
              </button>
            )}
          </div>
        )}
        {currentRing(ringsPassed) && !encounter
          && Math.hypot(stats?.heroX ?? 0, stats?.heroZ ?? 0)
            > unlockedRadius(ringsPassed) - 14 && (
          <button type="button" className="ring-gate-btn"
            data-testid="ring-gate-test"
            onClick={() => {
              const ruleIds = ringGateRuleIds(ringsPassed);
              const rules = ruleIds
                .map((id) => RULE_BY_ID[id])
                .filter((r): r is NonNullable<typeof r> => !!r);
              if (rules.length > 0) {
                encounterRulesOverride.current = rules;
              }
              tutorialEncounter.current = 'ring';
              startRef.current(currentRing(ringsPassed)?.kind === 'review'
                ? 'storm-shelter' : 'lost-traveler');
            }}>
            ⭕ {tr
              ? `Halka testi: ${territoryName(ringsPassed, lang)}`
              : `اختبار الحلقة: ${territoryName(ringsPassed, lang)}`}
          </button>
        )}
        {enemyAlert >= 1 && engineRef.current?.nearestEnemyInfo()
          && (engineRef.current.nearestEnemyInfo()?.dist ?? 99) < 30 && (
          <div className="scout-report" data-testid="scout-report"
            role="status">
            🛡️ {counterReport(
              engineRef.current.nearestEnemyInfo()!.kind as EnemyKind,
              lang)}
            {softLockGuard(partner.charge, !!partner.summonedId)
              .offerDesperateProduction && (
              <span> {tr
                ? 'Gücün yok: bir kuralları ezberden yaz ya da geri çekil, her zaman kaçabilirsin.'
                : 'لا قوة عندك: اكتب قاعدة من ذاكرتك أو انسحب، يمكنك الهرب دائما.'}</span>
            )}
          </div>
        )}
        </aside>
        {/* Bottom-start survival cluster (Palworld grammar):
            party capsule portraits (hotbar) + HP/stamina slim bars,
            above the joystick thumb zone. */}
        <div className={`hud-party summon-tray${summonOpen ? ' open' : ' collapsed'}`}
          data-testid="hud-party" data-open={summonOpen ? '1' : '0'}>
          <button type="button" className="summon-tray-title"
            data-testid="summon-tray-title" aria-expanded={summonOpen}
            aria-label={tr ? 'Çağrı Yoldaşları' : 'رفقاء الاستدعاء'}
            onClick={() => setSummonOpen((v) => !v)}>
            <span aria-hidden="true">◆</span>
            {tr ? 'Çağrı Yoldaşları' : 'رفقاء الاستدعاء'}
            <span className="summon-tray-chevron" aria-hidden="true">
              {summonOpen ? '▾' : '▴'}
            </span>
            <span aria-hidden="true">◆</span>
          </button>
          <div className="hud-exp" data-testid="hud-exp" dir="ltr">
            <span>EXP {Math.round(power.fraction * 1000) / 10}%</span>
            <i><b style={{ width: `${Math.round(power.fraction * 100)}%` }} /></i>
          </div>
          <div className="capsule-bar" data-testid="capsule-bar"
            data-testid-hotbar="hud-hotbar">
            {normalizeTeam(partner.team && partner.team.length > 0
              ? partner.team : ['wild-blob', 'wild-mushnub'],
              partner.activeId).map((id, slot) => {
              if (!id) {
                return (
                  <span key={`empty-${slot}`}
                    className="capsule-btn capsule-empty"
                    data-testid={`capsule-empty-${slot}`}
                    aria-hidden="true">
                    <span className="summon-empty-mark">✦</span>
                    <small>{tr ? 'Boş yoldaş yeri' : 'مكان فارغ لرفيق'}</small>
                  </span>
                );
              }
              const guide = WILD_GUIDES[id];
              const sp = CREATURE_BY_ID[id];
              const hy = HYBRIDS.find((h) => h.id === id);
              const icon = guide?.icon ?? sp?.icon ?? hy?.icon ?? '🐾';
              const name = guide
                ? (tr ? guide.nameTr : guide.nameAr)
                : sp ? (tr ? sp.stageNamesTr[0] : sp.stageNamesAr[0])
                : hy ? (tr ? hy.nameTr : hy.nameAr) : id;
              const entry = album.find((a) => a.species.id === id);
              const state = slotState({
                id, summonedId: partner.summonedId,
                faintedId: partner.faintedId ?? null,
                vitality: entry?.vitality.state,
              });
              const out = state === 'out';
              return (
                <button key={id} type="button"
                  className={`capsule-btn state-${state}${out ? ' out' : ''}`}
                  data-testid={`capsule-${id}`}
                  data-out={out ? '1' : '0'} data-state={state}
                  aria-label={name}
                  onClick={() => (out ? doRecall() : doSummon(id))}>
                  <span className="summon-portrait">{icon}</span>
                  <small className="summon-name">
                    {name}
                  </small>
                  <em className="summon-state">
                    {out && companionCombatProfile ? (
                      <span data-testid="companion-combat-stat">
                        ⚔️{companionAutoDamage(
                          companionCombatProfile, 'minion')}/
                        {companionAutoCooldown(companionCombatProfile)
                          .toFixed(1)}s
                      </span>
                    ) : out ? (tr ? 'Yanında' : 'بجانبك')
                      : state === 'sleep' ? (tr ? 'Uyuyor' : 'نائم')
                      : state === 'fainted' ? (tr ? 'Dinleniyor' : 'يستريح')
                      : '1⚡'}
                  </em>
                </button>
              );
            })}
            <span className="capsule-charge" data-testid="capsule-charge">
              ⚡{partner.charge}
            </span>
          </div>
          <p className="summon-acquire-note"
            data-testid="summon-acquire-note">
            {tr
              ? 'Yeni yoldaş: bir ailenin kurallarını ezberden yaz, ezber %15 olunca katılır; %40/%70 büyür.'
              : 'رفيق جديد: اكتب قواعد من ذاكرتك عائلة واحدة، عند حفظ 15% ينضم إليك؛ وعند 40%/70% يكبر.'}
          </p>
        </div>

        {devOpen && (
          <div className="dev-stages-panel" data-testid="dev-stages-panel"
            role="dialog" aria-label={tr ? 'Geliştirici aşamaları' : 'مراحل المطور'}>
            <header>
              <strong>🛠️ {tr ? 'Geliştirici aşamaları (geçici)' : 'مراحل المطور (مؤقت)'}</strong>
              <button type="button" data-testid="dev-stages-close"
                onClick={() => setDevOpen(false)}>✕</button>
            </header>
            <p>{tr
              ? 'Her aşama, sanki bitirmişsin gibi açılır — sınav yok.'
              : 'تُفتح كل مرحلة كأنك أكملتها، دون امتحانات.'}</p>
            <div className="dev-stages-list">
              <button type="button" data-testid="dev-stage-main"
                onClick={() => { setDevOpen(false);
                  engineRef.current?.teleportDev(0, 9); }}>
                🏠 Main
              </button>
              {RINGS.map((ring) => (
                <button key={ring.index} type="button"
                  data-testid={`dev-stage-ring-${ring.index + 1}`}
                  onClick={() => {
                    devCompleteToRing(ring.index + 1);
                    setDevOpen(false);
                    engineRef.current?.teleportDev(
                      0, -(ring.radius - 8));
                  }}>
                  {ring.kind === 'review' ? '🔁' : '📚'}{' '}
                  {ring.lessonTo}.L{ring.kind === 'review'
                    ? (tr ? ' tekrar' : ' مراجعة') : ''}
                  {(world.ringsPassed ?? 0) > ring.index ? ' ✓' : ''}
                </button>
              ))}
              {REGIONS.map((r) => (
                <button key={r.id} type="button"
                  data-testid={`dev-stage-region-${r.n}`}
                  onClick={() => {
                    devCompleteToRing(RINGS.length, r.n === 15);
                    setDevOpen(false);
                    engineRef.current?.teleportDev(r.x, r.z + 8);
                  }}>
                  🏙️ {tr ? r.nameTr : r.nameAr}
                </button>
              ))}
              <button type="button" data-testid="dev-stage-sea"
                onClick={() => { devCompleteToRing(RINGS.length);
                  setDevOpen(false);
                  engineRef.current?.teleportDev(202, 0); }}>
                🌊 {tr ? 'Deniz / gemi' : 'البحر / السفينة'}
              </button>
              <button type="button" data-testid="dev-stage-continent"
                onClick={() => { devCompleteToRing(RINGS.length, true);
                  setDevOpen(false);
                  engineRef.current?.teleportDev(293, 0); }}>
                🌍 {tr ? 'Kıta' : 'القارة'}
              </button>
              <button type="button" data-testid="dev-stage-gate"
                onClick={() => { devCompleteToRing(RINGS.length, true);
                  setDevOpen(false);
                  engineRef.current?.teleportDev(GATE_SITE.x, GATE_SITE.z - 24); }}>
                ⛩️ {tr ? 'Kapı açık (8 taş)' : 'البوابة مفتوحة (8 أحجار)'}
              </button>
              <button type="button" data-testid="dev-stage-all"
                onClick={() => { devCompleteToRing(RINGS.length, true);
                  setDevOpen(false);
                  showToast(tr ? '🛠️ Her şey tamam sayıldı'
                    : '🛠️ اعتُبر كل شيء مكتملًا'); }}>
                👑 {tr ? 'Her şeyi tamamla' : 'أكمل كل شيء'}
              </button>
            </div>
          </div>
        )}
        {captureDrama && (
          <div className="capture-drama" data-testid="capture-drama"
            role="status" style={{ borderColor: captureDrama.color }}>
            <div className="capture-sphere" aria-hidden="true">🔮</div>
            <div className="capture-icon">{captureDrama.icon}</div>
            <strong>{captureDrama.name}</strong>
            <span style={{ color: captureDrama.color }}>
              {captureDrama.rarity}
            </span>
            <p>{captureDrama.sub}</p>
            <button type="button" className="world-action"
              data-testid="capture-drama-close"
              onClick={() => setCaptureDrama(null)}>
              {tr ? 'Takıma katıldı!' : 'انضم إلى الفريق!'}
            </button>
          </div>
        )}
        {captureShake && captureTarget
          && captureShake.speciesId === captureTarget.species.id && (
          <div className="capture-drama capture-sheet"
            data-testid="capture-shakes" role="status">
            <div className="capture-sphere" aria-hidden="true">🔮</div>
            <strong>
              {captureTarget.species.icon}{' '}
              {tr ? 'Ezber' : 'الحفظ'} %{captureTarget.readout.pct}
            </strong>
            <div className="world-progress" aria-hidden="true">
              <div style={{ width: `${captureTarget.readout.pct}%` }} />
            </div>
            {captureShake.beat < 3 ? (
              <>
                <p data-testid="capture-shake-beat">
                  {tr ? `Sallanma ${captureShake.beat + 1}/3`
                    : `الهزة ${captureShake.beat + 1} من 3`}
                  {captureTarget.readout.shakeRuleIds[captureShake.beat]
                    ? `: ${(() => {
                      const r = RULE_BY_ID[captureTarget.readout
                        .shakeRuleIds[captureShake.beat] as string];
                      return r ? `${tr ? r.nameTr : r.nameAr} ✅` : '';
                    })()}`
                    : (tr ? ': henüz ustalaşılan kural yok'
                      : ': لم تتقن أي قاعدة بعد')}
                </p>
                <button type="button" className="world-action"
                  data-testid="capture-shake-next"
                  onClick={() => setCaptureShake({
                    ...captureShake, beat: captureShake.beat + 1,
                  })}>
                  {tr ? 'Salla' : 'هزّه'}
                </button>
              </>
            ) : (
              <>
                <p data-testid="capture-shake-result">
                  {captureTarget.readout.ready
                    ? (tr ? 'Ezber tamam: yoldaş seninle!'
                      : 'أحسنت! حفظت كل شيء، والرفيق صار معك.')
                    : (tr
                      ? `Üçüncü sallanma durdu: şans değil, ezber eksik. Şu kuralı ezberden yaz: ${
                        (() => { const r = RULE_BY_ID[captureTarget
                          .readout.missingRuleIds[0] as string];
                          return r ? r.nameTr : ''; })()}`
                      : `توقفت الهزة الثالثة: ليس حظا، بل حفظ ناقص. اكتب هذه القاعدة من ذاكرتك: ${
                        (() => { const r = RULE_BY_ID[captureTarget
                          .readout.missingRuleIds[0] as string];
                          return r ? r.nameAr : ''; })()}`)}
                </p>
                <button type="button" className="world-action"
                  data-testid="capture-shake-close"
                  onClick={() => setCaptureShake(null)}>
                  {tr ? 'Anladım, çalışacağım' : 'فهمت، سأتدرب'}
                </button>
              </>
            )}
          </div>
        )}
        {introCard && starterBenefitCard(introCard) && (
          <div className="capture-drama" data-testid="intro-card"
            role="status">
            <div className="capture-icon">
              {starterBenefitCard(introCard)?.icon}
            </div>
            <strong>
              {tr ? starterBenefitCard(introCard)?.nameTr
                : starterBenefitCard(introCard)?.nameAr}
              {' · '}
              {tr ? starterBenefitCard(introCard)?.jobTr
                : starterBenefitCard(introCard)?.jobAr}
            </strong>
            <p>{tr ? starterBenefitCard(introCard)?.benefitTr
              : starterBenefitCard(introCard)?.benefitAr}</p>
            <button type="button" className="world-action"
              data-testid="intro-card-close"
              onClick={() => setIntroCard(null)}>
              {tr ? 'Anladım, yardım et!' : 'فهمت، ساعدني!'}
            </button>
          </div>
        )}
        {partner.activeId && activeJob && (
          <div className={`hud-equipped${summonOpen ? '' : ' tray-collapsed'}`} data-testid="hud-equipped">
            <button type="button"
              className={`partner-skill-btn equipped-slot${
                canUsePartnerSkill(partner) ? ' ready' : ''}`}
              data-testid="partner-skill"
              data-charge={partner.charge}
              aria-label={`${partnerChargeText(lang, partner.charge)} ${
                tr ? COMPANION_ABILITIES[activeJob].benefitTr
                  : COMPANION_ABILITIES[activeJob].benefitAr}`}
              onClick={usePartnerSkill}
              onContextMenu={(e) => {
                e.preventDefault();
                if (partner.summonedId) doRecall();
              }}>
              <span className="equipped-portrait">
                {WILD_GUIDES[partner.activeId]?.icon
                  ?? CREATURE_BY_ID[partner.activeId]?.icon ?? '🐾'}
              </span>
              <span className="equipped-skill">
                {COMPANION_ABILITIES[activeJob].icon}
              </span>
              <small>
                {'●'.repeat(Math.min(partner.charge, PARTNER_SKILL_COST))}
                {'○'.repeat(Math.max(0,
                  PARTNER_SKILL_COST - partner.charge))}
                {' '}{Math.min(partner.charge, PARTNER_SKILL_COST)}/
                {PARTNER_SKILL_COST}
              </small>
              <em className="partner-skill-caption"
                data-testid="partner-skill-label">
                {!partner.summonedId
                  ? (tr ? 'Kapsülde · bas çağır (1⚡)'
                    : 'في الكبسولة · اضغط لاستدعائه (1⚡)')
                  : canUsePartnerSkill(partner)
                  ? (tr ? 'Hazır! Bas: yardım etsin'
                    : 'جاهز! اضغط ليبدأ مساعدتك.')
                  : `${tr ? COMPANION_ABILITIES[activeJob].nameTr
                    : COMPANION_ABILITIES[activeJob].nameAr} ${
                    Math.min(partner.charge, PARTNER_SKILL_COST)}/${
                    PARTNER_SKILL_COST}`}
              </em>
            </button>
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
          ) : null}
          {nearGate ? (
            <button type="button" className="world-chip"
              data-testid="world-gate-button"
              onClick={() => setPanel('gate')}>
              ⛩️ {t(lang, 'gateTitle')}
              <small>⚫ {blackStones}/{BLACK_STONES_REQUIRED}</small>
            </button>
          ) : null}
          {nearDistrict ? (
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
          {/* v2.4 right cluster: crouch/dodge over attack/context,
              menu beside it. Pointer-down (not click) + touch-action
              none so it works while the joystick thumb is held. */}
          <div className="world-controls-cluster"
            data-testid="world-controls">
            {!stats?.sailing && mode !== 'death' && (
              <div className="world-action-arc">
                <button type="button" className="world-jump-btn world-crouch-btn"
                  data-testid="world-crouch"
                  aria-pressed={crouchOn ? 'true' : 'false'}
                  aria-label={tr ? 'Çömel' : 'انحنِ'}
                  style={{ touchAction: 'none',
                    visibility: mode === 'ground' || mode === 'crouch'
                      ? 'visible' : 'hidden',
                    ...(crouchOn ? { background: 'rgba(255,183,3,.8)',
                      color: '#3a2400' } : {}) }}
                  onPointerDown={(e) => {
                    e.preventDefault(); toggleCrouch(!crouchOn);
                  }}>
                  <ArrowDown size={20} />
                  <small style={{ fontSize: 9, fontWeight: 900,
                    lineHeight: 1 }}>
                    {tr ? 'Çömel' : 'انحنِ'}
                  </small>
                </button>
                <button type="button" className="world-jump-btn world-dodge-btn"
                  data-testid="world-dodge"
                  aria-label={tr ? 'Kaçın' : 'تفادَ'}
                  style={{ touchAction: 'none',
                    // Engine dodge no-ops while swimming/climbing/riding.
                    visibility: mode === 'climb' || mode === 'ledge'
                      || mode === 'swim' || mode === 'dive'
                      || mode === 'ride' ? 'hidden' : 'visible' }}
                  onPointerDown={(e) => { e.preventDefault(); dodge(); }}>
                  <Wind size={22} />
                  <small style={{ fontSize: 9, fontWeight: 900,
                    lineHeight: 1 }}>
                    {tr ? 'Kaçın' : 'تفادَ'}
                  </small>
                </button>
                <button type="button" className="world-jump-btn world-attack-btn"
                  data-testid="world-attack"
                  aria-label={tr ? 'Saldır' : 'هاجم'}
                  style={{ touchAction: 'none',
                    visibility: mode === 'climb' || mode === 'ledge'
                      || mode === 'dive' ? 'hidden' : 'visible',
                    background: 'rgba(150,10,30,.55)',
                    borderColor: 'rgba(255,93,115,.8)' }}
                  onPointerDown={(e) => { e.preventDefault(); attack(); }}>
                  <Swords size={24} />
                  <small style={{ fontSize: 9, fontWeight: 900,
                    lineHeight: 1 }}>
                    {tr ? 'Saldır' : 'هاجم'}
                  </small>
                </button>
                <button type="button" className="world-jump-btn world-context-btn"
                  data-testid="world-jump" data-hero-mode={mode}
                  aria-label={tr
                    ? CONTEXT_LABEL[mode].tr : CONTEXT_LABEL[mode].ar}
                  style={{ touchAction: 'none' }}
                  title={mode === 'ground'
                    ? (tr ? 'Dokun: zıpla · Basılı tut: tırman'
                      : 'المس: اقفز · اضغط مطولًا: تسلّق')
                    : undefined}
                  onPointerDown={(e) => {
                    e.preventDefault(); contextDown(mode);
                  }}
                  onPointerUp={(e) => {
                    e.preventDefault(); contextUp();
                  }}
                  onPointerCancel={contextUp}
                  onPointerLeave={contextUp}>
                  {mode === 'swim' ? <ArrowDown size={26} />
                    : mode === 'dive' ? <ArrowUp size={26} />
                      : mode === 'climb' ? <ArrowDown size={26} />
                        : mode === 'air' || mode === 'glide'
                          ? <Feather size={26} />
                          : <ChevronsUp size={26} />}
                  <small style={{ fontSize: 9.5, fontWeight: 900,
                    lineHeight: 1, whiteSpace: 'nowrap' }}>
                    {tr ? CONTEXT_LABEL[mode].tr : CONTEXT_LABEL[mode].ar}
                  </small>
                </button>
              </div>
            )}
            <button type="button" className="world-menu-btn"
              data-testid="world-menu-btn" aria-label={tr ? 'Menü' : 'القائمة'}
              onClick={() => setMenuOpen(true)}>
              <LayoutGrid size={26} />
            </button>
          </div>
        </div>
        {!placing && joystickZone}
      </div>
      {placing && joystickZone}

      {placing && !overlayOpen && (
        <div className="world-buildbar" data-testid="world-buildbar">
          <span data-testid="build-ghost-hint">
            {BUILDING_BY_ID[placing].icon} {t(lang, 'worldPlaceHint')}
            {' · '}{tr
              ? 'Döndürmek için yönünü değiştir; kırmızı alan dolu demektir'
              : 'غيّر اتجاهك للتدوير؛ المنطقة الحمراء مشغولة'}
          </span>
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
      {(menuOpen || panel) && (
        <section className="world-sheet"
          data-testid={panel ? 'world-panel' : 'world-menu'}
          data-paused="1">
          <div className="world-sheet-inner">
            <header className="world-sheet-head">
              {panel ? (
                <button type="button" className="world-icon-btn flip-rtl"
                  aria-label={tr ? 'Durum' : 'الحالة'}
                  data-testid="world-panel-menu"
                  onClick={() => { setPanel(null); setMenuOpen(true); }}>
                  <ArrowLeft size={20} />
                </button>
              ) : <span className="sheet-head-spacer" aria-hidden="true" />}
              <strong>
                {panel === 'city'
                  ? `${nearDistrict?.icon ?? '🏙️'} ${
                    tr ? nearDistrict?.nameTr : nearDistrict?.nameAr}`
                  : panel === 'gate' ? `⛩️ ${t(lang, 'gateTitle')}`
                    : panel
                      ? tabLabel(tabs.find((x) => x.id === panel)
                        ?? tabs[0] as (typeof tabs)[number])
                      : `🌍 ${t(lang, 'worldTitle')}`}
              </strong>
              <span className="paused-badge" data-testid="world-paused">
                ⏸<span className="paused-text"> {tr
                  ? 'Duraklatıldı' : 'متوقفة مؤقتًا'}</span>
              </span>
              <button type="button" className="world-tool sheet-lang"
                data-testid="lang-toggle" aria-pressed={lang === 'ar'}
                onClick={() => setLang(lang === 'tr' ? 'ar' : 'tr')}>
                <Languages size={18} /> {lang === 'tr' ? 'عربي' : 'TR'}
              </button>
              <button type="button" className="world-icon-btn"
                aria-label={t(lang, 'worldClose')}
                data-testid={panel ? 'world-panel-close' : 'world-menu-close'}
                onClick={() => { setPanel(null); setMenuOpen(false); }}>
                <X size={20} />
              </button>
            </header>
            {/* Persistent tab shell: lateral movement, no corridor. */}
            <nav className="sheet-tabs" data-testid="sheet-tabs"
              role="tablist" aria-label={tr ? 'Menü sekmeleri' : 'أقسام القائمة'}>
              {tabs.map((tab) => (
                <button key={tab.id} type="button" role="tab"
                  aria-selected={panel === tab.id}
                  className={`sheet-tab${panel === tab.id ? ' on' : ''}`}
                  data-testid={tab.id === 'build'
                    ? 'world-build' : `world-tab-${tab.id}`}
                  onClick={() => { setMenuOpen(false); setPanel(tab.id); }}>
                  <tab.icon size={20} />
                  <span>{tabLabel(tab)}</span>
                </button>
              ))}
            </nav>
            {!panel && (
              <>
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
            <div className="menu-toggles">
              {devMode && (
                <>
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
                </>
              )}
            </div>
            <p className="world-note">{t(lang, 'worldHint')}</p>
            <p className="world-note">
              {tr
                ? 'Kumandayı kenara it: koş · ⬆ düğmesi: zıpla'
                : 'ادفع عصا التحكم إلى الحافة: اركض · زر ⬆: اقفز'}
            </p>
            {devMode && stats && (
              <p className="menu-stats-footer" data-testid="world-stats">
                {stats.fps}fps · {stats.drawCalls}dc · {stats.glbModels}glb
              </p>
            )}
              </>
            )}
            {panel === 'bag' && (
              <BagPanel lang={lang} world={world} level={power.level}
                xp={power.xp} maxXp={power.maxXp}
                masteredCount={power.masteredCount}
                totalRules={power.totalRules}
                hpFrac={hpFrac} staminaFrac={heroStaminaFrac}
                blackStones={blackStones}
                blackStonesRequired={BLACK_STONES_REQUIRED}
                onEquip={(id) => equipShopItem(id)}
                onOpenShop={() => setPanel('shop')} />
            )}
            {panel === 'options' && (
              <div data-testid="world-options">
                <p className="world-note">
                  ⏸ {tr
                    ? 'Oyun duraklatıldı: düşmanlar ve saat bekliyor. İlerlemen otomatik kaydedilir.'
                    : 'اللعبة متوقفة مؤقتًا؛ كل شيء متوقف: الأعداء والوقت. يُحفظ تقدمك تلقائيًا.'}
                </p>
                <h4>{tr ? 'Ekran göstergesi' : 'عناصر الشاشة'}</h4>
                <div className="chip-row" role="tablist"
                  aria-label={tr ? 'Gösterge kipi' : 'طريقة عرض العناصر'}>
                  {([
                    ['auto', 'Otomatik gizle', 'إخفاء تلقائي'],
                    ['always', 'Hep göster', 'إظهار دائم'],
                    ['minimal', 'En az', 'الأدنى'],
                  ] as const).map(([id, labelTr, labelAr]) => (
                    <button key={id} type="button" role="tab"
                      aria-selected={(settings.hudMode ?? 'auto') === id}
                      className={`filter-chip${
                        (settings.hudMode ?? 'auto') === id ? ' on' : ''}`}
                      data-testid={`options-hud-${id}`}
                      onClick={() => setSettings({ hudMode: id })}>
                      {tr ? labelTr : labelAr}
                    </button>
                  ))}
                </div>
                <h4>{tr ? 'Kamera ve ses' : 'الكاميرا والصوت'}</h4>
                <label className="options-row">
                  <span>{tr ? 'Kamera duyarlılığı' : 'حساسية الكاميرا'}{' '}
                    <bdi dir="ltr">×{settings.sensitivity.toFixed(1)}</bdi></span>
                  <input type="range" min={40} max={250}
                    data-testid="options-sensitivity"
                    value={Math.round(settings.sensitivity * 100)}
                    onChange={(e) => setSettings({
                      sensitivity: Number(e.target.value) / 100,
                    })} />
                </label>
                <label className="options-row">
                  <span>{tr ? 'Ses' : 'الصوت'}{' '}
                    <bdi dir="ltr">{Math.round(settings.volume * 100)}%</bdi></span>
                  <input type="range" min={0} max={100}
                    data-testid="options-volume"
                    value={Math.round(settings.volume * 100)}
                    disabled={!settings.soundOn}
                    onChange={(e) => setSettings({
                      volume: Number(e.target.value) / 100,
                    })} />
                </label>
                <div className="chip-row">
                  <button type="button" className="world-tool"
                    data-testid="options-sound"
                    aria-pressed={settings.soundOn}
                    onClick={() => setSettings({
                      soundOn: !settings.soundOn,
                    })}>
                    {settings.soundOn ? '🔊' : '🔇'}{' '}
                    {tr ? 'Ses açık/kapalı' : 'الصوت يعمل/صامت'}
                  </button>
                  <button type="button" className="world-tool"
                    data-testid="options-minimap"
                    aria-pressed={headingUp}
                    onClick={() => setSettings({
                      minimapHeadingUp: !headingUp,
                    })}>
                    🧭 {tr ? 'Küçük harita yöne döner' : 'الخريطة الصغيرة تدور مع الاتجاه'}
                  </button>
                </div>
                <h4>{tr ? 'Grafik' : 'الرسوم'}</h4>
                <div className="chip-row" role="tablist"
                  aria-label={tr ? 'Grafik kalitesi' : 'جودة الرسوم'}>
                  {([
                    ['auto', 'Otomatik', 'تلقائي'],
                    ['performance', 'Hızlı', 'سريع'],
                    ['quality', 'Güzel', 'جميل'],
                  ] as const).map(([id, labelTr, labelAr]) => (
                    <button key={id} type="button" role="tab"
                      aria-selected={settings.quality === id}
                      className={`filter-chip${
                        settings.quality === id ? ' on' : ''}`}
                      data-testid={`options-quality-${id}`}
                      onClick={() => setSettings({ quality: id })}>
                      {tr ? labelTr : labelAr}
                    </button>
                  ))}
                </div>
                <button type="button"
                  className="world-action world-action-big"
                  data-testid="options-resume"
                  onClick={() => { setPanel(null); setMenuOpen(false); }}>
                  ▶ {tr ? 'Oyuna dön' : 'ارجع إلى اللعبة'}
                </button>
                {!quitConfirm ? (
                  <button type="button" className="world-tool"
                    data-testid="options-quit"
                    onClick={() => setQuitConfirm(true)}>
                    🚪 {tr ? 'Ana ekrana çık' : 'اخرج إلى الشاشة الرئيسية'}
                  </button>
                ) : (
                  <div className="quit-confirm" data-testid="quit-confirm">
                    <p className="world-note">
                      {tr
                        ? 'İlerlemen kayıtlı. Ana ekrana çıkılsın mı?'
                        : 'تقدمك محفوظ. هل تخرج إلى الشاشة الرئيسية؟'}
                    </p>
                    <button type="button" className="world-action"
                      data-testid="options-quit-yes"
                      onClick={() => go('title')}>
                      {tr ? 'Evet, çık' : 'نعم، اخرج'}
                    </button>
                    <button type="button" className="world-tool"
                      data-testid="options-quit-no"
                      onClick={() => setQuitConfirm(false)}>
                      {tr ? 'Kal' : 'ابق'}
                    </button>
                  </div>
                )}
              </div>
            )}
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
              {/* Crafting grammar: category -> recipe -> detail. */}
              <div className="chip-row" role="tablist"
                aria-label={tr ? 'İnşa kategorileri' : 'فئات البناء'}>
                <button type="button" role="tab"
                  aria-selected={buildCat === 'all'}
                  className={`filter-chip${buildCat === 'all' ? ' on' : ''}`}
                  data-testid="build-cat-all"
                  onClick={() => setBuildCat('all')}>
                  🔨 {tr ? 'Hepsi' : 'كل الفئات'}
                </button>
                {(Object.keys(BUILD_CATEGORY_TEXT) as BuildCategory[])
                  .map((cat) => (
                    <button key={cat} type="button" role="tab"
                      aria-selected={buildCat === cat}
                      className={`filter-chip${buildCat === cat ? ' on' : ''}`}
                      data-testid={`build-cat-${cat}`}
                      onClick={() => setBuildCat(cat)}>
                      {BUILD_CATEGORY_TEXT[cat].icon}{' '}
                      {tr ? BUILD_CATEGORY_TEXT[cat].tr
                        : BUILD_CATEGORY_TEXT[cat].ar}
                    </button>
                  ))}
              </div>
              {(() => {
                const def = BUILDING_BY_ID[selectedBuilding];
                const built = world.buildings[def.id];
                const helper = album.find((a) => a.captured
                  && (world.creatures[a.species.id]?.job
                    ?? a.species.job) === 'craft');
                return (
                  <article className="bag-detail" data-testid="build-detail">
                    <span className="world-card-icon">{def.icon}</span>
                    <div>
                      <strong>{tr ? def.nameTr : def.nameAr}
                        {built ? ` · ⭐${built.level}/${MAX_BUILDING_LEVEL}` : ''}</strong>
                      <p>{tr ? def.descTr : def.descAr}</p>
                      {!built && costChips(def.cost)}
                      <p>
                        {helper
                          ? `🔨 ${tr
                            ? `${helper.species.stageNamesTr[0]} üste yardım eder`
                            : `${helper.species.stageNamesAr[0]} يساعد في القاعدة`}`
                          : (tr
                            ? 'Usta bir yoldaş yakalarsan inşa yardımcısı olur.'
                            : 'إذا حصلت على رفيق صانع، سيساعدك في البناء.')}
                      </p>
                    </div>
                  </article>
                );
              })()}
              <div className="base-workers" data-testid="base-workers">
                <strong>🧺 {tr ? 'Kampta kim çalışıyor?' : 'من يعمل في القاعدة؟'}</strong>
                {album.filter((a) => a.captured).length === 0 ? (
                  <p className="world-note">{tr
                    ? 'Henüz yoldaş yok: kurallarda ustalaş, yakala, iş ver.'
                    : 'ليس عندك رفيق بعد. أتقن القواعد ليحصل لك رفيق، ثم كلّفه بعمل.'}</p>
                ) : album.filter((a) => a.captured).map((a) => {
                  const job = world.creatures[a.species.id]?.job
                    ?? a.species.job;
                  return (
                    <span key={a.species.id} className="world-pill">
                      {a.species.icon} {WORK_STATION[job].icon}{' '}
                      {tr ? WORK_STATION[job].tr : WORK_STATION[job].ar}
                    </span>
                  );
                })}
              </div>
              <div className="world-material-row">
                {MATERIAL_IDS.map((m) => (
                  <span key={m} className="world-pill">
                    {MATERIALS[m].icon} {tr ? MATERIALS[m].nameTr : MATERIALS[m].nameAr}
                    {' '}{world.materials[m]}
                  </span>
                ))}
              </div>
              <p className="world-note">{t(lang, 'worldMaterialsNote')}</p>
              {BUILDINGS.filter((def) => buildCat === 'all'
                || BUILD_CATEGORY[def.id] === buildCat).map((def) => {
                const built = world.buildings[def.id];
                const craftable = canCraft(world, def.id);
                const upCost = built && built.level < MAX_BUILDING_LEVEL
                  ? upgradeCost(def.id, built.level) : null;
                return (
                  <article key={def.id}
                    className={`world-card${selectedBuilding === def.id
                      ? ' selected-card' : ''}`}
                    onClick={() => setSelectedBuilding(def.id)}>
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
              <p className="world-note">{t(lang, 'travelNote')}</p>
              <div className="world-material-row">
                <button type="button" className="world-tool"
                  data-testid="world-travel-base"
                  onClick={() => {
                    if (engineRef.current?.teleport(0, 9)) {
                      setPanel(null);
                    }
                  }}>🏠 {t(lang, 'worldBase')}</button>
                {layout.districts.map((d) => {
                  const info = DISTRICTS.find((x) => x.id === d.id);
                  // Single canTravelTo law for every travel button.
                  const ringLocked = !canTravelTo(
                    d.x, d.z + 10, territoryCtx);
                  const isLocked = locked.includes(d.id) || ringLocked;
                  return (
                    <button key={d.id} type="button" className="world-tool"
                      disabled={isLocked}
                      title={ringLocked
                        ? territoryName(ringsPassed, lang) : undefined}
                      data-testid={`world-travel-${d.id}`}
                      onClick={() => {
                        if (engineRef.current?.teleport(d.x, d.z + 10)) {
                          setPanel(null);
                        }
                      }}>
                      {ringLocked ? '⭕' : isLocked ? '🔒' : info?.icon} {
                        tr ? info?.nameTr : info?.nameAr}
                    </button>
                  );
                })}
                <button type="button" className="world-tool"
                  disabled={!canTravelTo(
                    layout.island.x, layout.island.z + 8, territoryCtx)
                    || !visitedPlaces.includes('island')}
                  title={visitedPlaces.includes('island')
                    ? undefined : t(lang, 'travelLocked')}
                  data-testid="world-travel-island"
                  onClick={() => {
                    if (engineRef.current?.teleport(
                      layout.island.x, layout.island.z + 8)) {
                      setPanel(null);
                    }
                  }}>
                  🏝️ {t(lang, 'regionIsland')}
                </button>
                <button type="button" className="world-tool"
                  disabled={!canTravelTo(
                    layout.seaChannel.x1 + 14, 0, territoryCtx)
                    || !visitedPlaces.includes('continent')}
                  title={visitedPlaces.includes('continent')
                    ? undefined : t(lang, 'travelLocked')}
                  data-testid="world-travel-continent"
                  onClick={() => {
                    if (engineRef.current?.teleport(
                      layout.seaChannel.x1 + 14, 0)) {
                      setPanel(null);
                    }
                  }}>
                  {gate.canCross ? '⚔️' : '🔒'} {t(lang, 'regionContinent')}
                  {' '}({power.masteredCount}/{power.seaMasteredRequired})
                </button>
              </div>
              <h4>🗺️ 1–15 {t(lang, 'regionNow')}</h4>
              <div className="world-material-row">
                {REGIONS.map((r) => {
                  const visited = visitedRegions.includes(r.n)
                    && canTravelTo(
                      r.x, r.z + r.radius * 0.5, territoryCtx);
                  return (
                    <button key={r.id} type="button" className="world-tool"
                      disabled={!visited}
                      data-testid={`world-travel-region-${r.n}`}
                      title={visited
                        ? (tr ? r.nameTr : r.nameAr)
                        : t(lang, 'travelLocked')}
                      onClick={() => {
                        if (engineRef.current?.teleport(
                          r.x, r.z + r.radius * 0.5)) {
                          setPanel(null);
                        }
                      }}>
                      {visited ? r.n : `🔒${r.n}`}
                    </button>
                  );
                })}
                <button type="button" className="world-tool"
                  data-testid="world-travel-gate"
                  disabled={!canTravelTo(
                    GATE_SITE.x, GATE_SITE.z - 24, territoryCtx)
                    || !visitedPlaces.includes('gate')}
                  title={visitedPlaces.includes('gate')
                    ? undefined : t(lang, 'travelLocked')}
                  onClick={() => {
                    if (engineRef.current?.teleport(
                      GATE_SITE.x, GATE_SITE.z - 24)) {
                      engineRef.current?.setHeading(0);
                      setPanel(null);
                    }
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
                {ENCOUNTER_TYPES.map((enc) => {
                  const remaining = cooldownRemainingMs(
                    world.encounters, enc.id);
                  return (
                    <button key={enc.id} type="button" className="world-tool"
                      disabled={remaining > 0}
                      data-testid={`world-encounter-${enc.id}`}
                      onClick={() => startEncounter(
                        enc.id, { training: true })}>
                      {enc.icon} {tr ? enc.nameTr : enc.nameAr}
                      {remaining > 0
                        ? ` · ⏳${Math.ceil(remaining / 1000)}s` : ''}
                    </button>
                  );
                })}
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
              <p className="world-note" data-testid="companion-help-note">
                🐾 {tr
                  ? 'Yoldaşlar sana yardım eder ama cevabı asla onlar vermez. Her doğru cevap şu anki yoldaşın yeteneğini doldurur (3 dolunca düğmeye bas). Ailesinin kurallarını ezberden yaztikçe beslenir ve büyür; tekrar gecikirse uyur, uyanmak için tekrar et.'
                  : 'الرفاق يساعدونك لكنهم لا يعطون الجواب أبدا. كتابة الجواب الصحيح يملأ مهارة رفيقك الحالي (عند 3 اضغط الزر). يتغذى ويكبر بكتابة الجواب من الذاكرة قواعد عائلته؛ إن تأخرت المراجعة نام، وراجع ليستيقظ.'}
              </p>
              <p className="world-note summon-acquire-panel"
                data-testid="summon-acquire-panel">
                🐾 {tr
                  ? 'Yeni hayvan yoldaş nasıl alınır? Bir kural ailesinin kurallarını ezberden yaz: aile ezberi %15 olunca o ailenin yoldaşı kendiliğinden katılır, %40 ikinci aşama, %70 + kuralların yarısı ustalaşınca üçüncü aşama. İki ebeveyni yakalayıp iki özel kuralı ustalaşırsan hibrit doğar. Sonra takımına ekleyip 1⚡ ile çağır.'
                  : 'كيف تكسب رفيقا حيوانيا جديدا؟ اكتب قواعد من ذاكرتك عائلة واحدة من الذاكرة: عند نسبة حفظ قواعد العائلة 15% ينضم رفيقها من تلقاء نفسه، وعند 40% المرحلة الثانية، وعند 70% مع إتقان نصف القواعد المرحلة الثالثة. وإن أمسكت الوالدين وأتقنت قاعدتين خاصتين يولد هجين. ثم أضفه إلى فريقك واستدعه بقوة واحدة.'}
              </p>
              <p className="world-note" data-testid="partner-charge-note">
                🐾 {partnerChargeText(lang, partner.charge)}
                {' '}{summonText(lang, partner.charge)}
              </p>
              {/* Three panes: team | box grid | detail. */}
              <div className="box-panes" data-testid="box-panes">
              <div className="box-pane-team">
              <h4>🎒 {tr ? 'Takım' : 'الفريق'} ({(partner.team ?? []).length}/{TEAM_SLOTS})</h4>
              <div className="team-slots" data-testid="team-slots">
                {normalizeTeam(partner.team ?? [],
                  partner.activeId).map((id, i) => (
                  <div key={i} className="team-slot"
                    data-testid={`team-slot-${i}`}>
                    {id ? (
                      <>
                        <span>{WILD_GUIDES[id]?.icon
                          ?? CREATURE_BY_ID[id]?.icon
                          ?? HYBRIDS.find((h) => h.id === id)?.icon
                          ?? '🐾'}</span>
                        <small>{partner.summonedId === id
                          ? (tr ? 'Dışarıda' : 'خارج')
                          : (tr ? 'Kapsülde' : 'في الكبسولة')}</small>
                        <button type="button" className="world-tool"
                          data-testid={`team-summon-${id}`}
                          onClick={() => (partner.summonedId === id
                            ? doRecall() : doSummon(id))}>
                          {partner.summonedId === id
                            ? (tr ? 'Geri çağır' : 'أعد')
                            : (tr ? 'Çağır (1⚡)' : 'استدع')}
                        </button>
                      </>
                    ) : (
                      <small>{tr ? 'Boş yer: bir yoldaş yakala ve ekle'
                        : 'مكان فارغ: احصل على رفيق وأضفه'}</small>
                    )}
                  </div>
                ))}
              </div>
              </div>
              <div className="box-pane-box">
                <h4>📦 {tr ? 'Yoldaş kutusu' : 'صندوق الرفاق'}</h4>
                <CreatureBox lang={lang} album={album}
                  hybridsOwned={world.hybrids}
                  team={normalizeTeam(partner.team ?? [], partner.activeId)}
                  summonedId={partner.summonedId}
                  faintedId={partner.faintedId ?? null}
                  activeId={partner.activeId}
                  selectedId={selectedCreature ?? partner.activeId
                    ?? album.find((a) => a.captured)?.species.id
                    ?? 'wild-blob'}
                  onSelect={setSelectedCreature} />
              </div>
              <div className="box-pane-detail" data-testid="box-detail">
                <h4>🔍 {tr ? 'Ayrıntı' : 'التفاصيل'}</h4>
                {(() => {
                  const selId = selectedCreature ?? partner.activeId
                    ?? album.find((a) => a.captured)?.species.id
                    ?? 'wild-blob';
                  const entry = album.find((a) => a.species.id === selId);
                  const guide = WILD_GUIDES[selId];
                  const hy = HYBRIDS.find((h) => h.id === selId);
                  const job = SUMMON_COMBAT_ROLES[selId]?.job
                    ?? world.creatures[selId]?.job
                    ?? entry?.species.job ?? guide?.job ?? 'guard';
                  const name = entry
                    ? (entry.captured
                      ? (tr ? entry.species.stageNamesTr[entry.stage - 1]
                        : entry.species.stageNamesAr[entry.stage - 1])
                      : '???')
                    : guide ? (tr ? guide.nameTr : guide.nameAr)
                    : hy ? (tr ? hy.nameTr : hy.nameAr) : selId;
                  const icon = entry?.species.icon ?? guide?.icon
                    ?? hy?.icon ?? '🐾';
                  const captured = !!entry?.captured || !!guide
                    || world.hybrids.includes(selId);
                  const state = slotState({
                    id: selId, summonedId: partner.summonedId,
                    faintedId: partner.faintedId ?? null,
                    vitality: entry?.vitality.state,
                  });
                  return (
                    <article className="bag-detail">
                      <span className="world-card-icon">{icon}</span>
                      <div>
                        <strong>{name}</strong>
                        <p>{COMPANION_ABILITIES[job].icon}{' '}
                          {tr ? COMPANION_ABILITIES[job].benefitTr
                            : COMPANION_ABILITIES[job].benefitAr}</p>
                        {SUMMON_COMBAT_ROLES[selId] && (
                          <p data-testid="summon-combat-role">
                            ⚔️ {tr
                              ? SUMMON_COMBAT_ROLES[selId].roleTr
                              : SUMMON_COMBAT_ROLES[selId].roleAr}
                            {' · '}{companionAutoDamage(
                              summonCombatProfile(selId,
                                entry?.stage ?? (hy ? 2 : 1),
                                partner.bond ?? 0), 'minion')}
                            /{companionAutoCooldown(
                              summonCombatProfile(selId,
                                entry?.stage ?? (hy ? 2 : 1),
                                partner.bond ?? 0)).toFixed(1)}s
                          </p>
                        )}
                        {entry && (
                          <p>{tr ? 'Aile ezberi' : 'نسبة حفظ قواعد العائلة'}{' '}
                            {Math.round(entry.avg * 100)}%
                            {entry.captured
                              ? ` · ⭐${entry.stage}/3 · ${tr ? 'Seviye' : 'المستوى'} ${entry.level}`
                              : ''}</p>
                        )}
                        <p>💛 {tr ? 'Bağ' : 'الرابطة'} {partner.bond ?? 0}/100
                          {' · '}{state === 'out'
                            ? (tr ? 'Dışarıda' : 'خارج')
                            : state === 'sleep'
                              ? (tr ? 'Uyuyor: tekrar edince uyanır' : 'نائم: راجع القواعد ليستيقظ')
                              : (tr ? 'Kapsülde' : 'في الكبسولة')}</p>
                        {captured && (
                          <div className="bag-detail-actions">
                            <button type="button" className="world-action"
                              data-testid="box-summon"
                              onClick={() => (partner.summonedId === selId
                                ? doRecall() : doSummon(selId))}>
                              {partner.summonedId === selId
                                ? (tr ? 'Geri çağır' : 'أعد')
                                : (tr ? 'Çağır (1⚡)' : 'استدع')}
                            </button>
                            <button type="button" className="world-tool"
                              data-testid="box-active"
                              onClick={() => setActivePartner(selId)}>
                              {partner.activeId === selId ? '⭐' : '☆'}{' '}
                              {tr ? 'Şu anki yoldaş' : 'رفيقك الحالي'}
                            </button>
                          </div>
                        )}
                        {!captured && entry && (
                          <p>{tr
                            ? 'Yakalamak için ailesinin kurallarını ezberden yaz: aile ezberi %15 olunca kendiliğinden katılır.'
                            : 'لإمساكه اكتب قواعد من ذاكرتك عائلته: عند نسبة حفظ قواعد العائلة 15% ينضم من تلقاء نفسه.'}</p>
                        )}
                      </div>
                    </article>
                  );
                })()}
              </div>
              </div>
              <div className="bond-row" data-testid="bond-meter">
                <span>💛 {tr ? 'Bağ' : 'الرابطة'} {partner.bond ?? 0}/100
                  {' · '}{tr
                    ? BOND_TEXT[bondLevel(partner.bond ?? 0)]?.tr
                    : BOND_TEXT[bondLevel(partner.bond ?? 0)]?.ar}</span>
                <div className="world-progress">
                  <div style={{ width: `${partner.bond ?? 0}%` }} />
                </div>
                <button type="button" className="world-action"
                  data-testid="feed-partner"
                  disabled={!canSummon(partner)
                    && !partner.summonedId}
                  onClick={() => {
                    if (feedPartner()) {
                      engineRef.current?.companionReact('celebrate');
                      showToast(tr
                        ? '🍖 Besledin! Bağ +12. Güçlü bağ = yetenek daha kolay dolar.'
                        : '🍖 أطعمته! زادت الرابطة 12 نقطة. كلما قويت الرابطة امتلأت المهارة أسرع.');
                    } else {
                      sfx.denied();
                      showToast(tr
                        ? 'Beslemek için 1 köz gerek (kural yazarak kazanırsın).'
                        : 'الإطعام يحتاج جمرة واحدة (تكسبها بكتابة الجواب من الذاكرة).');
                    }
                  }}>
                  {tr ? '🍖 Besle (1 köz)' : '🍖 أطعمه (جمرة واحدة)'}
                </button>
              </div>
              {/* Fusion depth: parents + required rules */}
              <div data-testid="fusion-list">
                <h3>{tr ? '🧬 Füzyonlar' : '🧬 الرفاق الهجناء'}</h3>
                {HYBRIDS.map((hy) => {
                  const owned = world.hybrids.includes(hy.id);
                  return (
                    <article key={hy.id} className="world-card"
                      data-testid={`fusion-${hy.id}`}>
                      <div className="world-card-main">
                        <span className="world-card-icon">{hy.icon}</span>
                        <div>
                          <strong>{tr ? hy.nameTr : hy.nameAr}
                            {owned ? ' ✅' : ' 🔒'}</strong>
                          <p>{tr ? hy.descTr : hy.descAr}</p>
                          <p>{hy.requiresRules.map((rid) => {
                            const rule = RULE_BY_ID[rid];
                            const done = (chain.rules[rid]
                              ?.correctSessions.length ?? 0) >= 3;
                            return `${done ? '✅' : '⬜'} ${
                              rule ? (tr ? rule.nameTr : rule.nameAr) : rid}`;
                          }).join(' + ')}</p>
                          <p>{tr
                            ? 'İki kuralı da ustalaş + iki ebeveyni yakala = füzyon doğar.'
                            : 'أتقن القاعدتين وامسك الوالدين = يولد الاندماج.'}</p>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
              <div className="benefit-cards">
                {STARTER_BENEFIT_CARDS.map((card) => (
                  <article key={card.id} className="benefit-card"
                    data-testid={`panel-benefit-${card.id}`}>
                    <strong>{card.icon} {tr ? card.nameTr : card.nameAr}
                      {' · '}{tr ? card.jobTr : card.jobAr}</strong>
                    <p>{tr ? card.benefitTr : card.benefitAr}</p>
                  </article>
                ))}
              </div>
              <div data-testid="companion-journal">
                <div className="needs-row" data-testid="companion-needs">
                  <span>{tr ? 'Enerji' : 'الطاقة'} {Math.round(needs.energy * 100)}%</span>
                  <span>{tr ? 'Neşe' : 'السعادة'} {Math.round(needs.joy * 100)}%</span>
                  <span>{tr ? 'Güven' : 'الثقة'} {Math.round(needs.trust * 100)}%</span>
                </div>
                {companionJournal({
                  masteredCount: power.masteredCount,
                  totalRules: power.totalRules,
                  overdueCount: forgetting.overdueCount,
                  weakestRuleNameTr: forgetting.weakestRuleIds[0]
                    ? RULE_BY_ID[forgetting.weakestRuleIds[0]]?.nameTr ?? null
                    : null,
                  weakestRuleNameAr: forgetting.weakestRuleIds[0]
                    ? RULE_BY_ID[forgetting.weakestRuleIds[0]]?.nameAr ?? null
                    : null,
                  charge: partner.charge,
                  partnerNameTr: tr ? activeName : null,
                  partnerNameAr: tr ? null : activeName,
                }).map((entry) => (
                  <article key={entry.id} className="journal-entry"
                    data-journal={entry.id}>
                    <strong>{entry.icon} {tr ? entry.titleTr : entry.titleAr}</strong>
                    <p>{tr ? entry.bodyTr : entry.bodyAr}</p>
                  </article>
                ))}
              </div>
              {partner.activeId && activeJob && (
                <p className="world-note" data-testid="active-partner">
                  ⭐ {tr ? 'Şu anki yoldaş' : 'رفيقك الحالي'}: {activeName}
                  {' · '}{COMPANION_ABILITIES[activeJob].icon}{' '}
                  {tr ? COMPANION_ABILITIES[activeJob].nameTr
                    : COMPANION_ABILITIES[activeJob].nameAr}
                  {' · '}●{partner.charge}/{PARTNER_SKILL_COST}
                </p>
              )}
              {capturedCount === 0 && (
                <>
                  <p className="world-note">{t(lang, 'worldWildNote')}</p>
                  {Object.entries(WILD_GUIDES).map(([id, guide]) => (
                    <article key={id} className="world-card">
                      <div className="world-card-main">
                        <span className="world-card-icon">{guide.icon}</span>
                        <div>
                          <strong>{tr ? guide.nameTr : guide.nameAr}</strong>
                          <p>{COMPANION_ABILITIES[guide.job].icon}{' '}
                            {tr ? COMPANION_ABILITIES[guide.job].descTr
                              : COMPANION_ABILITIES[guide.job].descAr}</p>
                          <p>⭐ {tr ? COMPANION_ABILITIES[guide.job].skillTr
                            : COMPANION_ABILITIES[guide.job].skillAr}</p>
                          <p>{tr ? COMPANION_ABILITIES[guide.job].benefitTr
                            : COMPANION_ABILITIES[guide.job].benefitAr}</p>
                        </div>
                      </div>
                      <div className="world-card-actions">
                        <button type="button" className="world-action"
                          data-testid={`world-partner-${id}`}
                          onClick={() => setActivePartner(id)}>
                          {partner.activeId === id ? '⭐' : '☆'}{' '}
                          {tr ? 'Şu anki yoldaş' : 'رفيقك الحالي'}
                        </button>
                      </div>
                    </article>
                  ))}
                </>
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
                        <p>
                          {COMPANION_ABILITIES[state?.job ?? sp.job].icon}{' '}
                          <strong>{tr
                            ? COMPANION_ABILITIES[state?.job ?? sp.job].nameTr
                            : COMPANION_ABILITIES[state?.job ?? sp.job].nameAr}</strong>
                          {': '}{tr
                            ? COMPANION_ABILITIES[state?.job ?? sp.job].descTr
                            : COMPANION_ABILITIES[state?.job ?? sp.job].descAr}
                        </p>
                        <p>⭐ {tr
                          ? COMPANION_ABILITIES[state?.job ?? sp.job].skillTr
                          : COMPANION_ABILITIES[state?.job ?? sp.job].skillAr}</p>
                        <p>{tr
                          ? COMPANION_ABILITIES[state?.job ?? sp.job].benefitTr
                          : COMPANION_ABILITIES[state?.job ?? sp.job].benefitAr}</p>
                        {entry.captured && state && (
                          <>
                            <p style={{ color: RARITY_TEXT[
                              companionRarity(sp.id, state.capturedAt)].color }}>
                              {RARITY_TEXT[companionRarity(
                                sp.id, state.capturedAt)].icon}{' '}
                              {tr ? RARITY_TEXT[companionRarity(
                                sp.id, state.capturedAt)].tr
                                : RARITY_TEXT[companionRarity(
                                  sp.id, state.capturedAt)].ar}
                              {' · '}
                              {PERSONALITY_TEXT[companionPersonality(
                                sp.id, state.capturedAt)].icon}{' '}
                              {tr ? PERSONALITY_TEXT[companionPersonality(
                                sp.id, state.capturedAt)].tr
                                : PERSONALITY_TEXT[companionPersonality(
                                  sp.id, state.capturedAt)].ar}
                              {' — '}
                              {tr ? PERSONALITY_TEXT[companionPersonality(
                                sp.id, state.capturedAt)].idleTr
                                : PERSONALITY_TEXT[companionPersonality(
                                  sp.id, state.capturedAt)].idleAr}
                            </p>
                            <p>{WORK_STATION[state.job].icon}{' '}
                              {tr ? WORK_STATION[state.job].tr
                                : WORK_STATION[state.job].ar}
                              {' · '}
                              {tr ? WORK_STATION[state.job].outputTr
                                : WORK_STATION[state.job].outputAr}
                            </p>
                            <button type="button" className="world-tool"
                              data-testid={`team-add-${sp.id}`}
                              onClick={() => doSummon(sp.id)}>
                              {tr ? 'Takıma al + çağır (1⚡)'
                                : 'أضفه إلى الفريق واستدعِه (1⚡)'}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    {entry.captured && state && (
                      <div className="world-card-actions">
                        <button type="button" className="world-action"
                          data-testid={`world-partner-${sp.id}`}
                          onClick={() => setActivePartner(sp.id)}>
                          {partner.activeId === sp.id ? '⭐' : '☆'}{' '}
                          {tr ? 'Şu anki yoldaş' : 'رفيقك الحالي'}
                        </button>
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
                          <button type="button" className="world-action"
                            data-testid={`world-wishlist-${item.id}`}
                            aria-pressed={world.wishlist.includes(item.id)}
                            aria-label={tr ? 'İstek listesi' : 'قائمة الأمنيات'}
                            onClick={() => toggleWishlist(item.id)}>
                            <Heart size={16}
                              fill={world.wishlist.includes(item.id)
                                ? '#ff5d73' : 'none'} />
                          </button>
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

          {panel === 'codex' && (
            <div data-testid="world-codex">
              <h4>🪜 {tr ? 'Sırada açılacaklar' : 'ما سيُفتح بعد ذلك'}</h4>
              <div data-testid="next-unlocks">
                {sortUnlocks(([
                  {
                    icon: '🌊',
                    nameTr: 'Deniz geçişi', nameAr: 'عبور البحر',
                    gateTr: `Ustalaşılan kural ${power.masteredCount}/${power.seaMasteredRequired} · güç ${power.xp}/${power.seaXpRequired} XP · gemi ${ownsShip(world.economy) ? 'var' : 'yok'}`,
                    gateAr: `قواعد متقنة ${power.masteredCount} من ${power.seaMasteredRequired} · قوة ${power.xp} من ${power.seaXpRequired} · سفينة ${ownsShip(world.economy) ? 'موجودة' : 'غير موجودة'}`,
                    done: gate.canCross,
                  },
                  {
                    icon: '⛩️',
                    nameTr: 'Matematik 2 kapısı', nameAr: 'بوابة الرياضيات 2',
                    gateTr: `Siyah taş ${blackStones}/${BLACK_STONES_REQUIRED} (15. bölge Final Savaşı)`,
                    gateAr: `أحجار سوداء ${blackStones} من ${BLACK_STONES_REQUIRED} (حرب المنطقة 15 النهائية)`,
                    done: gateOpen,
                  },
                  ...album.filter((a) => !a.captured).map((a) => ({
                    icon: a.species.icon,
                    nameTr: a.species.stageNamesTr[0],
                    nameAr: a.species.stageNamesAr[0],
                    gateTr: `Aile ezberi %${Math.round(a.avg * 100)}: kuralları ezberden yaz, %100 olunca katılır`,
                    gateAr: `نسبة حفظ قواعد العائلة ${Math.round(a.avg * 100)} بالمئة: اكتب القواعد من ذاكرتك، وعند الاكتمال ينضم`,
                    done: false,
                  })),
                  ...BUILDINGS.filter((b) => !world.buildings[b.id])
                    .map((b) => ({
                      icon: b.icon, nameTr: b.nameTr, nameAr: b.nameAr,
                      gateTr: b.requires && !world.buildings[b.requires]
                        ? `Önce ${BUILDING_BY_ID[b.requires].nameTr} inşa et`
                        : 'Malzemeleri ezberden doğru yazarak topla, İnşa sekmesinde kur',
                      gateAr: b.requires && !world.buildings[b.requires]
                        ? `ابن أولا ${BUILDING_BY_ID[b.requires].nameAr}`
                        : 'اجمع المواد بكتابة الجواب الصحيح وابن من قسم البناء',
                      done: false,
                    })),
                ] as UnlockFact[])).map((u) => (
                  <article key={`${u.icon}-${u.nameTr}`}
                    className="world-card">
                    <div className="world-card-main">
                      <span className="world-card-icon">{u.icon}</span>
                      <div>
                        <strong>{tr ? u.nameTr : u.nameAr}
                          {u.done ? ' ✅' : ' 🔒'}</strong>
                        <p>{tr ? u.gateTr : u.gateAr}</p>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
              {([
                ['⚡ XP', tr
                  ? 'XP güçtür, para değil. Ustalaştığın kurallardan gelir, harcanmaz. Tekrar etmezsen azalır; tekrar edince geri gelir.'
                  : 'XP قوة لا مال. تأتي من القواعد التي تتقنها ولا تنفق. تنقص إن لم تراجع وتعود بالمراجعة.'],
                ['🪙 ' + (tr ? 'Jeton' : 'العملات'), tr
                  ? 'Jeton tek paradır. Yalnızca ezberden doğru yazarak kazanılır, pazarda binek, gemi ve eşya alır.'
                  : 'العملات هي المال الوحيد. تكسب فقط بكتابة الجواب الصحيح وتشتري بها الركوب والسفن والأشياء.'],
                ['🏙️ ' + (tr ? 'Ders Şehirleri' : 'مدن الدروس'), tr
                  ? '15 bölge, 6 şehir. Şehre yaklaş, başkanla konuş, sefere çıkıp kuralları ezberden yaz. Şehir çevresi güvenlidir: pusu olmaz.'
                  : '15 منطقة و6 مدن. اقترب من المدينة وكلم الرئيس وانطلق في مهمة واكتب القواعد من ذاكرتك. حول المدينة آمن: لا كمين.'],
                ['🌊 ' + (tr ? 'Deniz' : 'البحر'), tr
                  ? 'Büyük denizi geçmek için gemi ve güç gerekir: 28/31 kural ustalaşmalı, güç %90 olmalı. Karşıda sınav kıtası var.'
                  : 'عبور البحر الكبير يحتاج سفينة وقوة: إتقان 28 من 31 قاعدة وقوة 90 بالمئة. في الجهة الأخرى قارة الامتحان.'],
                ['⛩️ ' + (tr ? 'Kapı' : 'البوابة'), tr
                  ? '15. Bölge Final Savaşını kazan, 8 siyah taşı al, Kapıya yerleştir: Matematik 2 açılır.'
                  : 'اربح حرب المنطقة 15 النهائية وخذ الأحجار السوداء الثمانية وضعها في البوابة: تفتح الرياضيات 2.'],
                ['🗺️ ' + (tr ? 'Harita' : 'الخريطة'), tr
                  ? 'Küçük haritaya dokun, büyük harita açılır. Dokunup işaret koy. Simgeler olay yerleridir: halkanın içine girersen olay başlar.'
                  : 'المس الخريطة الصغيرة لتفتح الكبيرة. المس لوضع علامة. العملات أماكن أحداث: ادخل الحلقة فيبدأ الحدث.'],
                ['🐾 ' + (tr ? 'Yoldaşlar' : 'الرفاق'), tr
                  ? 'Her yoldaşın işi var: izci gösterir, koruyucu araya girer, şarkıcı ritmi tutar, toplayıcı bulur, usta inşa eder, aşçı dinlendirir. Cevabı asla onlar vermez.'
                  : 'لكل رفيق عمل: الكشاف يدل، والحارس يقف بينكما، والمغني يحفظ الإيقاع، والجامع يجد، والصانع يبني، والطباخ يريحك. لا يعطون الجواب أبدا.'],
                ['🍲 ' + (tr ? 'Besleme ve büyüme' : 'التغذية والنمو'), tr
                  ? 'Yoldaş, ailesinin kurallarını doğru yazdıkça beslenir ve büyür (3 aşama). Tekrar gecikirse uyur; ceza yok, tekrar edince uyanır.'
                  : 'يتغذى الرفيق ويكبر كلما كتبت من ذاكرتك قواعد عائلته صحيحة (3 مراحل). إن تأخرت المراجعة نام؛ لا عقاب، راجع فيستيقظ.'],
                ['⭐ ' + (tr ? 'Yoldaş yeteneği' : 'مهارة الرفيق'), tr
                  ? 'Her doğru cevap şu anki yoldaşın yeteneğini doldurur. 3 dolunca ekrandaki düğmeye bas.'
                  : 'كتابة الجواب الصحيح يملأ مهارة رفيقك الحالي. عند 3 اضغط الزر على الشاشة.'],
                ['🏴‍☠️ ' + (tr ? 'Olaylar' : 'الأحداث'), tr
                  ? 'Yolda olaylar önce görünür: kaçabilir ya da yaklaşabilirsin. Sonra parçalar parlar, tamamını ezberden yazirsin. Kaybettiğin jeton geri kazanılır.'
                  : 'الأحداث تظهر أولا في الطريق: يمكنك الهرب أو الاقتراب. ثم تلمع الأجزاء وتكتب من ذاكرتك الجواب كاملا من الذاكرة. ما تخسره تستعيده.'],
              ] as [string, string][]).map(([title, body]) => (
                <article key={title} className="world-card">
                  <div className="world-card-main">
                    <div>
                      <strong>{title}</strong>
                      <p>{body}</p>
                    </div>
                  </div>
                </article>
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
          rules={encounterRulesOverride.current ?? pickEncounterRules(
            chain.rules, ENCOUNTER_BY_ID[encounter].ruleCount,
            `${encounter}|${today}`)}
          extraFlashRounds={encounterExtraFlash.current}
          helpBanner={encounterExtraFlash.current > 0
            ? companionHelpLabel('sing-flash', lang) : undefined}
          flashRoundsOverride={tutorialEncounter.current === 'produce'
            ? 1 : undefined}
          progress={chain.rules}
          lang={lang}
          firstEver={(world.encounters.completed[encounter] ?? 0) === 0}
          difficulty={Math.min(3, challengeDifficulty(
            power.masteredCount,
            Object.values(world.encounters.completed)
              .reduce((a, b) => a + b, 0)))}
          isNight={musicNight}
          onCorrectTile={() => {
            if (useGame.getState().world.partner.summonedId) {
              engineRef.current?.companionStrike(TILE_HIT_DMG);
            }
          }}
          onFinish={finishEncounter}
        />
      )}

      {fullMapOpen && (
        <FullMap heroX={stats?.heroX ?? 0} heroZ={stats?.heroZ ?? 0}
          heading={stats?.heading ?? Math.PI}
          visited={visitedRegions} waypoint={waypoint} lang={lang}
          sites={siteMarkers} enemies={enemyPings}
          ringsPassed={ringsPassed}
          territoryCtx={territoryCtx}
          regionProgress={Object.fromEntries(REGIONS.map((r) => {
            const d = districts.find((x) => x.districtId === r.districtId);
            return [r.n, {
              mastered: d?.mastered ?? 0, total: d?.total ?? 0,
            }];
          }))}
          objective={objectiveTarget}
          onWaypoint={(p) => {
            if (!p) { setWaypoint(null); return; }
            const clamped = clampTargetToTerritory(
              p.x, p.z, territoryCtx);
            if (!clamped) {
              showToast(tr
                ? `⭕ Halka kapalı: ${territoryName(ringsPassed, lang)} testini geç.`
                : `⭕ الحلقة مغلقة: اجتز اختبار ${territoryName(ringsPassed, lang)}.`);
              return;
            }
            setWaypoint({
              x: Math.round(clamped.x), z: Math.round(clamped.z),
            });
            showToast(`📍 ${Math.round(clamped.x)}, ${
              Math.round(clamped.z)}`);
          }}
          onTravelRegion={(n) => {
            const r = REGIONS.find((x) => x.n === n);
            if (r && visitedRegions.includes(n)
              && canTravelTo(r.x, r.z + r.radius * 0.5, territoryCtx)
              && engineRef.current?.teleport(
                r.x, r.z + r.radius * 0.5)) {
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
