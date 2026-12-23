import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { Flame, Heart, Shield, Sparkles, Swords, Trophy } from 'lucide-react';
import { DISTRICTS, EVOLUTIONS, FAMILY_COLOR, FAMILY_ICON, RULES, RULE_BY_ID } from '../lib/rules';
import {
  BOSS_CHECKLIST, MISSION_DEFS, RELICS, bossPhases, castScore,
  districtMastery, draftOptions, isMastered, missionProgress,
  nextChainNode, orbitAngle, orbitBall, orbitComboMult, orbitHit,
  orbitTolerance, planWave, pursuerStep, rng, shuffle, campfireRule,
  FAMILY_SWIPE, GAME_IDENTITY, masteryFraction, RHYTHM_LANES, RHYTHM_SEQUENCE, RHYTHM_TRAP,
  swipeDirection, unlockedEvolutions, waveType,
  type BossPhase, type DraftOption, type SwipeDir,
  type SpawnPlan,
} from '../lib/chain';
import type { TrapCategory } from '../lib/types';
import type { StringKey } from '../lib/i18n';

const TRAP_LABEL: Record<TrapCategory, StringKey> = {
  sign: 'trapSign', missing_chain_factor: 'trapChain',
  substitution_factor: 'trapSubstitution', extra_term: 'trapExtra',
  domain: 'trapDomain', constant: 'trapConstant',
};
const ORBIT_POS = [
  { x: 28, y: 62 }, { x: 72, y: 34 }, { x: 30, y: 28 }, { x: 74, y: 64 },
  { x: 50, y: 24 }, { x: 24, y: 48 }, { x: 78, y: 48 }, { x: 50, y: 70 },
];
import { useGame } from '../lib/store';
import { t } from '../lib/i18n';
import { sfx } from '../lib/sound';
import { haptics } from '../lib/haptics';
import { WhyCard } from '../components/WhyCard';
import { RULE_WHY_BY_ID } from '../lib/why';
import { Tex } from '../components/Tex';

/**
 * Chain Reaction — Derivative Survivors.
 * DOM arena (not canvas): ≤6 enemies + ≤40 particles, so React can
 * re-render at rAF rate on Galaxy-M12-class hardware while KaTeX enemy
 * labels stay crisp/accessible. Movement uses rAF with delta time,
 * hit-stop freezes, slow-motion while casting, pause on tab hide.
 * Casting IS the retrieval: assemble the derivative/integral from
 * tiles; scaffold fades per rule. Removing calculus removes the game.
 */
type Phase = 'map' | 'title' | 'gauntlet-end' | 'orbit' | 'arena' | 'rhythm' | 'swipe' | 'draft' | 'campfire' | 'checklist' | 'boss' | 'end';

interface Enemy {
  uid: number;
  plan: SpawnPlan;
  x: number; y: number; // percent of arena
  speed: number; // percent per second
  lapsed: boolean;
}
interface Particle { id: number; x: number; y: number; dx: number; dy: number; life: number; color: string }
interface Floater { id: number; x: number; y: number; text: string; life: number }

const MAX_ALIVE = 5;
const WAVE_SIZE = 4;

export function ChainReaction() {
  const lang = useGame((s) => s.lang);
  const chain = useGame((s) => s.chain);
  const recordChainCast = useGame((s) => s.recordChainCast);
  const recordChainRun = useGame((s) => s.recordChainRun);
  const recordOrbitPass = useGame((s) => s.recordOrbitPass);
  const claimMission = useGame((s) => s.claimMission);
  const toggleDecoration = useGame((s) => s.toggleDecoration);
  const go = useGame((s) => s.go);

  const [phase, setPhase] = useState<Phase>('map');
  const [wave, setWave] = useState(1);
  const [hp, setHp] = useState(6);
  const [shield, setShield] = useState(false);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [enemies, setEnemies] = useState<Enemy[]>([]);
  const [player, setPlayer] = useState({ x: 50, y: 78 });
  const [targetUid, setTargetUid] = useState<number | null>(null);
  const [built, setBuilt] = useState<string[]>([]);
  const [flashTile, setFlashTile] = useState<string | null>(null);
  const [particles, setParticles] = useState<Particle[]>([]);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [draft, setDraft] = useState<DraftOption[]>([]);
  const [teach, setTeach] = useState<{ ruleId: string } | null>(null);
  const [teachDone, setTeachDone] = useState<boolean | null>(null);
  const [checks, setChecks] = useState<string[]>([]);
  const [boss, setBoss] = useState<BossPhase[]>([]);
  const [bossIdx, setBossIdx] = useState(0);
  const [killer, setKiller] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [relics, setRelics] = useState<string[]>([]);
  const [shake, setShake] = useState(false);
  const [paused, setPaused] = useState(false);
  // orbit-chain state
  const [orbitPasses, setOrbitPasses] = useState(0);
  const [orbitStreak, setOrbitStreak] = useState(0);
  const [pressure, setPressure] = useState(0);
  const [angle, setAngle] = useState(0);
  const [gateCleared, setGateCleared] = useState(false);
  const [demoSeen, setDemoSeen] = useState<Set<number>>(new Set());
  const orbitStartRef = useRef(0);
  const [rhythmIdx, setRhythmIdx] = useState(0);
  const [rhythmTrap, setRhythmTrap] = useState(false);
  const [swipeIdx, setSwipeIdx] = useState(0);
  const [swipeStruck, setSwipeStruck] = useState(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const [pendingWave, setPendingWave] = useState(1);
  // Grand Final gauntlet: segments chain every game back-to-back.
  const GAUNTLET_SEGMENTS = [1, 3, 5, 4, 7]; // orbit→rhythm→swipe→elite→boss
  const [gauntlet, setGauntlet] = useState<{ seg: number; district: string } | null>(null);
  const [gauntletPassed, setGauntletPassed] = useState(false);
  const swipePlanRef = useRef<SpawnPlan[]>([]);
  const lastPassRef = useRef(0);

  const queueRef = useRef<SpawnPlan[]>([]);
  const uidRef = useRef(1);
  const spawnAtRef = useRef(0);
  const freezeUntilRef = useRef(0);
  const castStartRef = useRef(0);
  const recordedRef = useRef(false);
  const knownEvolutionsRef = useRef<string[]>([]);
  const forgivenRef = useRef<Set<string>>(new Set());
  const stateRef = useRef({ phase, targetUid, player, relics, hp, shield });
  stateRef.current = { phase, targetUid, player, relics, hp, shield };

  const target = enemies.find((e) => e.uid === targetUid) ?? null;
  const targetRule = target ? RULE_BY_ID[target.plan.ruleId] : undefined;
  const targetInst = targetRule?.instances[target?.plan.instanceIdx ?? 0];
  const scaffold = targetRule
    ? (chain.rules[targetRule.id]?.scaffold ?? 0)
    : 0;

  const pool = useMemo(() => {
    if (!target || !targetInst || !targetRule) return [] as string[];
    const rand = rng(target.uid * 7919 + wave);
    if (target.plan.elite) {
      // Elite shows a fake cast; player REBUILDS the correct one from
      // material (production, never pick-the-wrong-term).
      return shuffle([...targetInst.tiles, ...targetInst.distractors], rand);
    }
    // NO multiple-choice anywhere (user hard rule): tiles are building
    // material for open construction. Scaffold 0 = guided production
    // after a worked-example demo; wrong tiles simply don't fit.
    const needed = scaffold === 1 ? targetInst.tiles.slice(1) : targetInst.tiles;
    const material = scaffold === 0
      ? [...needed, '+', 'C', 'x'] // generic material, not answer options
      : [...needed, ...targetInst.distractors];
    return shuffle(material, rand);
  }, [target, targetInst, targetRule, scaffold, wave]);

  const expected: string[] = useMemo(() => {
    if (!target || !targetInst) return [];
    if (scaffold === 1) return targetInst.tiles.slice(1);
    return targetInst.tiles;
  }, [target, targetInst, scaffold]);

  const startWave = useCallback((w: number) => {
    // Entering a different game: genre title card first (tap to skip).
    setPendingWave(w);
    setPhase('title');
    sfx.draft();
  }, []);
  const beginWave = useCallback((w: number) => {
    const progress = useGame.getState().chain.rules;
    setEnemies([]);
    setTargetUid(null);
    setBuilt([]);
    spawnAtRef.current = 0;
    forgivenRef.current = new Set();
    const type = waveType(w);
    if (type === 'boss') {
      setChecks([]);
      setPhase('checklist');
    } else if (type === 'orbit') {
      setOrbitPasses(0);
      setOrbitStreak(0);
      setPressure(0);
      setGateCleared(false);
      orbitStartRef.current = performance.now();
      lastPassRef.current = performance.now();
      setPhase('orbit');
    } else if (type === 'rhythm') {
      setRhythmIdx(0);
      setRhythmTrap(false);
      setPhase('rhythm');
    } else if (type === 'swipe') {
      swipePlanRef.current = planWave(progress, w, 4, rng(Date.now() % 1_000_000 + w * 17));
      setSwipeIdx(0);
      setSwipeStruck(false);
      setPhase('swipe');
    } else {
      queueRef.current = planWave(progress, w, WAVE_SIZE, rng(Date.now() % 1_000_000 + w * 131));
      setPhase('arena');
    }
  }, []);

  const startRun = useCallback(() => {
    recordedRef.current = false;
    knownEvolutionsRef.current = unlockedEvolutions(useGame.getState().chain.rules);
    setWave(1); setHp(6); setShield(false); setScore(0); setCombo(0);
    setKiller(null); setRelics([]); setPlayer({ x: 50, y: 78 });
    startWave(1);
  }, [startWave]);

  const endRun = useCallback((killerRule: string | null) => {
    setKiller(killerRule);
    setPhase('end');
    sfx.defeat(); haptics.hurt();
    if (!recordedRef.current) {
      recordedRef.current = true;
      recordChainRun(wave, Math.round(score / 10), relics);
    }
  }, [recordChainRun, wave, score, relics]);

  // ---- arena loop ----
  useEffect(() => {
    if (phase !== 'arena') return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (document.hidden || now < freezeUntilRef.current) return;
      const st = stateRef.current;
      const slowmo = st.targetUid !== null ? 0.22 : 1;
      const relicSlow = st.relics.includes('slow-time') ? 0.75 : 1;

      // spawn from queue
      if (queueRef.current.length && now >= spawnAtRef.current) {
        setEnemies((prev) => {
          if (prev.length >= MAX_ALIVE) return prev;
          const plan = queueRef.current.shift();
          if (!plan) return prev;
          spawnAtRef.current = now + 1300;
          const side = Math.floor(Math.random() * 3);
          const pos = side === 0
            ? { x: 8 + Math.random() * 84, y: 4 }
            : side === 1 ? { x: 4, y: 10 + Math.random() * 40 }
              : { x: 96, y: 10 + Math.random() * 40 };
          return [...prev, {
            uid: uidRef.current++, plan, ...pos,
            speed: (4.2 + wave * 0.55) * (plan.elite ? 0.8 : 1),
            lapsed: false,
          }];
        });
      }

      setEnemies((prev) => {
        const next: Enemy[] = [];
        for (const e of prev) {
          const dx = st.player.x - e.x;
          const dy = st.player.y - e.y;
          const dist = Math.hypot(dx, dy) || 1;
          if (dist < 9) {
            // enemy reached the player
            if (st.shield) {
              setShield(false);
              setBanner(t(lang, 'chainShield'));
            } else {
              const nhp = st.hp - 1;
              setHp(nhp);
              setCombo(0);
              setShake(true);
              window.setTimeout(() => setShake(false), 320);
              sfx.hurt(); haptics.hurt();
              if (nhp <= 0) {
                window.setTimeout(() => endRun(e.plan.ruleId), 0);
              }
            }
            if (st.targetUid === e.uid) { setTargetUid(null); setBuilt([]); }
            continue;
          }
          const step = e.speed * dt * slowmo * relicSlow;
          next.push({ ...e, x: e.x + (dx / dist) * step, y: e.y + (dy / dist) * step });
        }
        return next;
      });
      setParticles((prev) => prev
        .map((p) => ({ ...p, x: p.x + p.dx * dt, y: p.y + p.dy * dt, life: p.life - dt * 1.6 }))
        .filter((p) => p.life > 0));
      setFloaters((prev) => prev
        .map((f) => ({ ...f, y: f.y - dt * 9, life: f.life - dt }))
        .filter((f) => f.life > 0));
    };
    raf = requestAnimationFrame(tick);
    const onVis = () => setPaused(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVis); };
  }, [phase, wave, lang, endRun]);

  // wave cleared?
  useEffect(() => {
    if (phase !== 'arena') return;
    if (enemies.length === 0 && queueRef.current.length === 0 && hp > 0) {
      const timer = window.setTimeout(() => {
        if (wave % 4 === 2) {
          setTeach(campfireRule(useGame.getState().chain.rules, rng(Date.now() % 99991)));
          setTeachDone(null);
          setBuilt([]);
          setPhase('campfire');
        } else {
          setDraft(draftOptions(useGame.getState().chain.rules, relics, rng(Date.now() % 99991)));
          setPhase('draft');
        }
      }, 650);
      return () => window.clearTimeout(timer);
    }
  }, [phase, enemies.length, hp, wave, relics]);

  const burst = (x: number, y: number, color: string) => {
    const parts: Particle[] = Array.from({ length: 16 }, (_, i) => {
      const ang = (i / 16) * Math.PI * 2;
      const sp = 14 + Math.random() * 22;
      return {
        id: uidRef.current++, x, y,
        dx: Math.cos(ang) * sp, dy: Math.sin(ang) * sp,
        life: 0.7, color,
      };
    });
    setParticles((prev) => [...prev, ...parts].slice(-40));
  };

  const killEnemy = (enemy: Enemy) => {
    const rule = RULE_BY_ID[enemy.plan.ruleId];
    if (!rule) return;
    const fast = scaffold >= 3 && performance.now() - castStartRef.current < 6000;
    const gained = castScore(rule.chips * (enemy.plan.elite ? 2 : 1), combo, fast);
    setScore((s) => s + gained);
    setCombo((c) => c + 1);
    freezeUntilRef.current = performance.now() + 90; // hit-stop
    burst(enemy.x, enemy.y, FAMILY_COLOR[rule.family]);
    setFloaters((prev) => [...prev, {
      id: uidRef.current++, x: enemy.x, y: enemy.y,
      text: `+${gained}`, life: 1.1,
    }].slice(-8));
    sfx.cast(combo); sfx.explosion(); haptics.explosion();
    recordChainCast(rule.id, true, { mechanic: 'arena', nearMiss: enemy.plan.elite });
    setEnemies((prev) => prev.filter((e) => e.uid !== enemy.uid));
    setTargetUid(null);
    setBuilt([]);
    // evolution check
    const nowUnlocked = unlockedEvolutions(useGame.getState().chain.rules);
    const fresh = nowUnlocked.filter((id) => !knownEvolutionsRef.current.includes(id));
    if (fresh.length) {
      knownEvolutionsRef.current = nowUnlocked;
      const evo = EVOLUTIONS.find((e) => e.id === fresh[0]);
      setBanner(`${t(lang, 'chainEvolution')} ${lang === 'tr' ? evo?.nameTr : evo?.nameAr}`);
      confetti({ particleCount: 130, spread: 80, origin: { y: 0.6 } });
      window.setTimeout(() => setBanner(null), 3200);
    }
  };

  const tapTile = (tile: string) => {
    if (!target || !targetRule) return;
    const want = expected[built.length];
    if (tile === want) {
      const next = [...built, tile];
      setBuilt(next);
      sfx.cast(combo + next.length); haptics.cast();
      if (next.length >= expected.length) killEnemy(target);
      return;
    }
    // wrong tile: fizzle + corrective flash (feedback, not punishment)
    const relicSave =
      (relics.includes('co-negative') && targetRule.family === 'trig'
        && !forgivenRef.current.has('co-negative'))
      || (relics.includes('plus-c-shield') && targetRule.family === 'integral'
        && !forgivenRef.current.has('plus-c-shield'));
    if (relicSave) {
      forgivenRef.current.add(
        targetRule.family === 'trig' ? 'co-negative' : 'plus-c-shield');
      setBanner(t(lang, 'chainShield'));
      window.setTimeout(() => setBanner(null), 1800);
      return;
    }
    setFlashTile(want ?? null);
    window.setTimeout(() => setFlashTile(null), 900);
    setBanner(`${t(lang, TRAP_LABEL[targetRule.misconception])}: ${lang === 'tr' ? targetRule.whyTr : targetRule.whyAr}`);
    window.setTimeout(() => setBanner(null), 2600);
    setCombo(0);
    sfx.wrong(); haptics.wrong();
    if (!target.lapsed) {
      recordChainCast(targetRule.id, false);
      setEnemies((prev) => prev.map(
        (e) => (e.uid === target.uid ? { ...e, lapsed: true } : e)));
    }
  };

  const pickDraft = (opt: DraftOption) => {
    sfx.draft(); haptics.correct();
    if (opt.kind === 'heal') setHp((h) => Math.min(6, h + 2));
    if (opt.kind === 'relic' && opt.relicId) setRelics((r) => [...r, opt.relicId as string]);
    if (opt.kind === 'weapon' && opt.ruleId) {
      // Drafting a weapon seeds its first spaced session today.
      recordChainCast(opt.ruleId, true, { mechanic: 'draft' });
    }
    if (gauntlet) {
      const seg = gauntlet.seg + 1;
      if (seg >= GAUNTLET_SEGMENTS.length) {
        setGauntletPassed(true);
        setGauntlet(null);
        setPhase('gauntlet-end');
        confetti({ particleCount: 260, spread: 110, origin: { y: 0.45 } });
        return;
      }
      setGauntlet({ ...gauntlet, seg });
      setWave(GAUNTLET_SEGMENTS[seg] ?? 1);
      startWave(GAUNTLET_SEGMENTS[seg] ?? 1);
      return;
    }
    const next = wave + 1;
    setWave(next);
    startWave(next);
  };

  // ---- boss ----
  const bossRule = boss[bossIdx] ? RULE_BY_ID[boss[bossIdx]?.ruleId ?? ''] : undefined;
  const bossInst = bossRule?.instances[boss[bossIdx]?.instanceIdx ?? 0];
  const bossPool = useMemo(() => {
    if (!bossInst) return [] as string[];
    return shuffle([...bossInst.tiles, ...bossInst.distractors], rng(4242 + bossIdx));
  }, [bossInst, bossIdx]);

  const tapBossTile = (tile: string) => {
    if (!bossRule || !bossInst) return;
    const want = bossInst.tiles[built.length];
    if (tile !== want) {
      setFlashTile(want ?? null);
      window.setTimeout(() => setFlashTile(null), 900);
      setCombo(0); sfx.wrong(); haptics.wrong();
      recordChainCast(bossRule.id, false);
      return;
    }
    const next = [...built, tile];
    setBuilt(next);
    sfx.cast(combo + next.length);
    if (next.length < bossInst.tiles.length) return;
    recordChainCast(bossRule.id, true, { mechanic: 'boss', nearMiss: true, condition: true });
    const gained = castScore(bossRule.chips * 3, combo, false);
    setScore((s) => s + gained);
    setCombo((c) => c + 1);
    sfx.explosion(); haptics.explosion();
    setBuilt([]);
    if (bossIdx + 1 >= boss.length) {
      confetti({ particleCount: 200, spread: 100, origin: { y: 0.5 } });
      sfx.victory(); haptics.victory();
      setDraft(draftOptions(useGame.getState().chain.rules, relics, rng(Date.now() % 99991)));
      setPhase('draft');
    } else {
      setBossIdx(bossIdx + 1);
    }
  };

  // ---- orbit-chain (Wydad fusion) ----
  const node = nextChainNode(chain.chainIndex, chain.rules);
  const nodeRule = RULE_BY_ID[node.ruleId];
  const nodeInst = nodeRule?.instances[chain.chainIndex % 2];
  const curPos = ORBIT_POS[orbitPasses % ORBIT_POS.length] ?? { x: 28, y: 62 };
  const nextPos = ORBIT_POS[(orbitPasses + 1) % ORBIT_POS.length] ?? { x: 72, y: 34 };
  const ball = orbitBall(curPos.x, curPos.y, 13, angle);

  useEffect(() => {
    if (phase !== 'orbit') return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (document.hidden) return;
      setAngle(orbitAngle(now - orbitStartRef.current, wave <= 1 ? 3400 : 2300));
      setPressure((prev) => {
        const next = pursuerStep(prev, dt, false);
        if (next >= 1) {
          // referee caught you: lose a heart, pressure resets halfway
          window.setTimeout(() => {
            setHp((h) => {
              if (h - 1 <= 0) endRun(node.ruleId);
              return h - 1;
            });
            setOrbitStreak(0);
            setShake(true);
            window.setTimeout(() => setShake(false), 320);
            sfx.hurt(); haptics.hurt();
          }, 0);
          return 0.5;
        }
        return next;
      });
      setParticles((prev) => prev
        .map((pt) => ({ ...pt, x: pt.x + pt.dx * dt, y: pt.y + pt.dy * dt, life: pt.life - dt * 1.6 }))
        .filter((pt) => pt.life > 0));
      setFloaters((prev) => prev
        .map((f) => ({ ...f, y: f.y - dt * 9, life: f.life - dt }))
        .filter((f) => f.life > 0));
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const tapOrbit = () => {
    if (!nodeRule || (node.gate && !gateCleared)) return;
    const hit = orbitHit(angle, ball, nextPos, orbitTolerance(orbitStreak) + (wave <= 1 ? 0.25 : 0));
    if (!hit) {
      setOrbitStreak(0);
      sfx.wrong(); haptics.wrong();
      return;
    }
    const now = performance.now();
    const fast = now - lastPassRef.current < 3500;
    const streak = fast ? orbitStreak + 1 : 1;
    const mult = orbitComboMult(streak - 1);
    const gained = nodeRule.chips * mult;
    setOrbitStreak(streak);
    setCombo(streak);
    setScore((sc) => sc + gained);
    setPressure((prev) => pursuerStep(prev, 0, true));
    burst(nextPos.x, nextPos.y, FAMILY_COLOR[nodeRule.family]);
    setFloaters((prev) => [...prev, {
      id: uidRef.current++, x: nextPos.x, y: nextPos.y,
      text: `×${mult} +${gained}`, life: 1.1,
    }].slice(-8));
    sfx.cast(streak); haptics.cast();
    recordOrbitPass(mult, !node.revenge);
    lastPassRef.current = now;
    const passes = orbitPasses + 1;
    setOrbitPasses(passes);
    setGateCleared(false);
    setBuilt([]);
    if (passes >= 6) {
      window.setTimeout(() => {
        setDraft(draftOptions(useGame.getState().chain.rules, relics, rng(Date.now() % 99991)));
        setPhase('draft');
      }, 500);
    }
  };

  const gatePool = useMemo(() => {
    if (!nodeInst) return [] as string[];
    return shuffle([...nodeInst.tiles, ...nodeInst.distractors],
      rng(777 + chain.chainIndex));
  }, [nodeInst, chain.chainIndex]);

  const tapGateTile = (tile: string) => {
    if (!nodeRule || !nodeInst) return;
    const want = nodeInst.tiles[built.length];
    if (tile !== want) {
      setFlashTile(want ?? null);
      window.setTimeout(() => setFlashTile(null), 900);
      sfx.wrong(); haptics.wrong();
      recordChainCast(nodeRule.id, false);
      return;
    }
    const next = [...built, tile];
    setBuilt(next);
    sfx.cast(next.length);
    if (next.length >= nodeInst.tiles.length) {
      recordChainCast(nodeRule.id, true, { mechanic: 'orbit-gate', nearMiss: node.revenge, condition: nodeInst.tiles.includes('C') || nodeInst.tiles.includes('ln|x|') });
      setGateCleared(true);
      setBuilt([]);
      confetti({ particleCount: 60, spread: 60, origin: { y: 0.6 } });
    }
  };


  // ---------- render ----------
  if (phase === 'map') {
    return (
      <div data-testid="chain-map">
        <div className="hud">
          <span><Sparkles size={16} /> {t(lang, 'chainInsight')} {chain.insight}</span>
          <span><Trophy size={16} /> {t(lang, 'chainBestWave')} {chain.bestWave}</span>
          <span><Flame size={16} /> {RULES.filter((r) => isMastered(chain.rules[r.id])).length}/{RULES.length} {t(lang, 'chainMastered')}</span>
        </div>
        <h2 className="section-title">{t(lang, 'chainMap')}</h2>
        <div className="district-grid">
          {DISTRICTS.map((d) => {
            const m = districtMastery(d.id, chain.rules);
            return (
              <div key={d.id} className="district-card" style={{ borderColor: d.color }}>
                <strong>{d.icon} {lang === 'tr' ? d.nameTr : d.nameAr}</strong>
                <div className="mastery-bar">
                  <div style={{ width: `${m.total ? (m.mastered / m.total) * 100 : 0}%`, background: d.color }} />
                </div>
                <small>
                  {m.mastered}/{m.total} {t(lang, 'chainMastered')} ·{' '}
                  {m.gateOpen ? t(lang, 'chainGateOpen') : t(lang, 'chainGateLocked')}
                </small>
                {(() => {
                  const rules = RULES.filter((r) => r.district === d.id);
                  const avg = rules.reduce(
                    (a, r) => a + masteryFraction(chain.rules[r.id]), 0)
                    / Math.max(1, rules.length);
                  const unlocked = avg >= 0.4;
                  return (
                    <button type="button" className="icon-btn" data-testid="gauntlet-start"
                      disabled={!unlocked}
                      onClick={() => {
                        setGauntlet({ seg: 0, district: d.id });
                        setScore(0); setHp(6); setCombo(0); setWave(1);
                        startWave(GAUNTLET_SEGMENTS[0] ?? 1);
                      }}>
                      🏆 {t(lang, 'chainGauntlet')}
                      {!unlocked && ` — ${t(lang, 'chainGauntletLocked')}`}
                    </button>
                  );
                })()}
                <div className="rule-chips">
                  {RULES.filter((r) => r.district === d.id).map((r) => (
                    <span key={r.id} className={isMastered(chain.rules[r.id]) ? 'rule-chip mastered' : 'rule-chip'}>
                      {lang === 'tr' ? r.nameTr : r.nameAr}
                      {'★'.repeat(chain.rules[r.id]?.scaffold ?? 0)}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        {(() => {
          const mastered = RULES.filter((r) => isMastered(chain.rules[r.id])).length;
          const dueCount = RULES.filter((r) => chain.rules[r.id]
            && (chain.rules[r.id]?.dueAt ?? 0) <= Date.now()
            && (chain.rules[r.id]?.correctCasts ?? 0) > 0).length;
          const power = Math.max(0, mastered * 10 - dueCount * 2);
          const families = [...new Set(RULES.map((r) => r.family))];
          return (
            <div className="survival-panel" data-testid="survival-panel">
              <div className="survival-hero">
                <span>🧙</span>
                <strong>⚔️ {power}</strong>
                <small>{dueCount > 0 ? `💤 ${dueCount}` : '☀️'}</small>
              </div>
              <div className="companion-row">
                {families.map((fam) => {
                  const famRules = RULES.filter((r) => r.family === fam);
                  const captured = famRules.some(
                    (r) => masteryFraction(chain.rules[r.id]) >= 0.6);
                  const level = famRules.reduce(
                    (a, r) => a + (chain.rules[r.id]?.correctCasts ?? 0), 0);
                  const sleepy = famRules.some((r) => chain.rules[r.id]
                    && (chain.rules[r.id]?.dueAt ?? 0) <= Date.now()
                    && (chain.rules[r.id]?.correctCasts ?? 0) > 0);
                  return (
                    <div key={fam} className={`creature${captured ? ' captured' : ''}`}
                      data-testid="creature">
                      <span>{captured ? FAMILY_ICON[fam] : '🥚'}</span>
                      <small>{captured ? `Lv.${Math.min(99, level)}${sleepy ? ' 💤' : ''}` : '?'}</small>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}
        <div className="companion" data-testid="companion" role="status">
          <span className="companion-face">🦉</span>
          <span>{banner ?? '✨'}</span>
        </div>
        <h2 className="section-title">{t(lang, 'chainAlbum')}</h2>
        <p className="input-hint">{t(lang, 'chainAlbumNote')}</p>
        <div className="album-grid" data-testid="chain-album">
          {RULES.map((r, i) => {
            const earned = (chain.rules[r.id]?.correctCasts ?? 0) >= 1;
            const shiny = isMastered(chain.rules[r.id]);
            return (
              <button key={r.id} type="button" data-testid="album-slot"
                className={`album-slot${earned ? ' earned' : ''}${shiny ? ' shiny' : ''}`}
                style={{ borderColor: FAMILY_COLOR[r.family] }}
                onClick={() => earned && toggleDecoration(r.id)}>
                {chain.decorations.includes(r.id) && <span>🏰⭐</span>}
                <small>#{i + 1}</small>
                <span>{earned ? FAMILY_ICON[r.family] : '❔'}</span>
                <small>{earned
                  ? (lang === 'tr' ? r.nameTr : r.nameAr)
                  : (lang === 'tr' ? r.whyTr : r.whyAr)}</small>
                <small data-testid="album-progress">
                  {shiny ? '🏆' : `${Math.round(masteryFraction(chain.rules[r.id]) * 100)}%`}
                  {' · '}{chain.rules[r.id]?.correctSessions.length ?? 0}/3
                  {' · '}{chain.rules[r.id]?.mechanics?.length ?? 0}/3
                </small>
              </button>
            );
          })}
        </div>
        <h2 className="section-title">{t(lang, 'chainMissions')}</h2>
        <div className="report-list" data-testid="chain-missions">
          {MISSION_DEFS.map((def) => {
            const prog = missionProgress(
              chain.missions.date === new Date().toISOString().slice(0, 10)
                ? chain.missions
                : { date: '', collected: 0, casts: 0, bestCombo: 0, claimed: [] },
            ).find((x) => x.id === def.id);
            const value = chain.missions.date === new Date().toISOString().slice(0, 10)
              ? chain.missions[def.metric] : 0;
            return (
              <div key={def.id} className="report-row">
                <span>{lang === 'tr' ? def.tr : def.ar} ({Math.min(value, def.target)}/{def.target})</span>
                {prog?.done && !prog.claimed ? (
                  <button type="button" className="icon-btn" data-testid="mission-claim"
                    onClick={() => claimMission(def.id, def.insight)}>
                    {t(lang, 'chainClaim')} +{def.insight}
                  </button>
                ) : (
                  <span className={prog?.claimed ? 'report-ok' : ''}>
                    {prog?.claimed ? '✅' : `+${def.insight}`}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <button type="button" className="btn-primary" data-testid="chain-start" onClick={startRun}>
          <Swords size={18} /> {t(lang, 'chainStart')}
        </button>
        <p className="input-hint">{t(lang, 'chainMoveHint')}</p>
      </div>
    );
  }

  if (phase === 'end') {
    const killerRule = killer ? RULE_BY_ID[killer] : undefined;
    return (
      <div className="end-screen" data-testid="chain-end">
        <h2>{t(lang, 'gameOver')}</h2>
        <p className="big-score" data-testid="score">{score}</p>
        <p>{t(lang, 'chainWave')} {wave} · {t(lang, 'chainBestWave')} {Math.max(chain.bestWave, wave)}</p>
        {killerRule && (
          <p>{t(lang, 'chainKiller')}: <strong>{lang === 'tr' ? killerRule.nameTr : killerRule.nameAr}</strong>
            {' — '}{lang === 'tr' ? killerRule.whyTr : killerRule.whyAr}</p>
        )}
        <button type="button" className="btn-primary" data-testid="chain-rematch" onClick={startRun}>
          {t(lang, 'chainRematch')}
        </button>
        <button type="button" className="btn-ghost" onClick={() => go('home')}>{t(lang, 'home')}</button>
      </div>
    );
  }

  if (phase === 'draft') {
    // Earned unlock rotation — NOT a pick (no choices of any kind).
    // Rewards rotate deterministically: weapon → heal → relic → …
    const opt = draft[wave % Math.max(1, draft.length)] ?? draft[0];
    const rule = opt?.ruleId ? RULE_BY_ID[opt.ruleId] : undefined;
    const relic = RELICS.find((r) => r.id === opt?.relicId);
    return (
      <div data-testid="chain-draft">
        <h2 className="section-title">{t(lang, 'chainDraft')} — {t(lang, 'chainWave')} {wave}</h2>
        <div className="draft-card" data-testid="draft-reward">
          <span className="draft-icon">
            {opt?.kind === 'heal' ? '❤️' : opt?.kind === 'relic' ? '🔮'
              : rule ? FAMILY_ICON[rule.family] : '⚔️'}
          </span>
          <strong>
            {opt?.kind === 'heal' ? t(lang, 'chainHeal')
              : opt?.kind === 'relic' ? (lang === 'tr' ? relic?.nameTr : relic?.nameAr)
                : `${t(lang, 'chainNewWeapon')}: ${lang === 'tr' ? rule?.nameTr : rule?.nameAr}`}
          </strong>
          <small>
            {opt?.kind === 'relic'
              ? (lang === 'tr' ? relic?.descTr : relic?.descAr)
              : rule ? (lang === 'tr' ? rule.whyTr : rule.whyAr) : ''}
          </small>
        </div>
        <button type="button" className="btn-primary" data-testid="draft-claim"
          onClick={() => opt && pickDraft(opt)}>
          {t(lang, 'chainClaim')}
        </button>
      </div>
    );
  }

  if (phase === 'campfire' && teach) {
    const rule = RULE_BY_ID[teach.ruleId];
    return (
      <div data-testid="chain-campfire">
        <h2 className="section-title">🔥 {t(lang, 'chainCampfire')}</h2>
        <div className="problem-card">
          <p className="prompt-text">
            <strong>{lang === 'tr' ? rule?.nameTr : rule?.nameAr}</strong>
            {' — '}{t(lang, 'chainTeachQ')}
          </p>
          <p className="input-hint">{lang === 'tr' ? rule?.whyTr : rule?.whyAr}</p>
          {rule && RULE_WHY_BY_ID[rule.id] && (
            <WhyCard card={RULE_WHY_BY_ID[rule.id]!} lang={lang} compact />
          )}
          <div className="prompt-tex" dir="ltr"><Tex tex={rule?.instances[0]?.promptTex ?? ''} block /></div>
          <div className="cast-built" dir="ltr">
            {built.map((tile, i) => (
              <span key={i} className="cast-tile built"><Tex tex={tile} /></span>
            ))}
            {!built.length && <span className="cast-placeholder">✨</span>}
          </div>
          <div className="tile-pool" dir="ltr">
            {shuffle([...(rule?.instances[0]?.tiles ?? []),
              ...(rule?.instances[0]?.distractors ?? [])], rng(31))
              .map((tile, i) => (
                <button key={`${tile}-${i}`} type="button" data-testid="cast-tile"
                  className={`cast-tile${flashTile === tile ? ' flash' : ''}`}
                  disabled={teachDone !== null}
                  onClick={() => {
                    const want = rule?.instances[0]?.tiles[built.length];
                    if (tile !== want) {
                      setFlashTile(want ?? null);
                      window.setTimeout(() => setFlashTile(null), 900);
                      sfx.wrong();
                      if (rule) recordChainCast(rule.id, false);
                      return;
                    }
                    const next = [...built, tile];
                    setBuilt(next);
                    sfx.cast(next.length);
                    if (next.length >= (rule?.instances[0]?.tiles.length ?? 0)) {
                      if (rule) recordChainCast(rule.id, true, { mechanic: 'campfire', condition: true });
                      setTeachDone(true);
                      setShield(true);
                      sfx.correct(); haptics.correct();
                    }
                  }}>
                  <Tex tex={tile} />
                </button>
              ))}
          </div>
          {teachDone !== null && (
            <>
              <p role="status">{t(lang, 'chainTeachOk')}</p>
              <button type="button" className="btn-primary" data-testid="teach-next"
                onClick={() => {
                  setDraft(draftOptions(useGame.getState().chain.rules, relics, rng(Date.now() % 99991)));
                  setPhase('draft');
                }}>
                {t(lang, 'next')}
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  if (phase === 'checklist') {
    const all = checks.length === BOSS_CHECKLIST.length;
    return (
      <div data-testid="chain-checklist">
        <h2 className="section-title">👑 {t(lang, 'chainBoss')}</h2>
        <div className="problem-card">
          <p className="prompt-text">{t(lang, 'chainChecklist')}</p>
          <div className="choices">
            {BOSS_CHECKLIST.map((c) => (
              <button key={c.id} type="button" data-testid="check-item"
                aria-pressed={checks.includes(c.id)}
                className={`choice${checks.includes(c.id) ? ' choice-correct' : ''}`}
                onClick={() => setChecks((prev) => prev.includes(c.id)
                  ? prev.filter((x) => x !== c.id) : [...prev, c.id])}>
                {checks.includes(c.id) ? '✅ ' : '⬜ '}{lang === 'tr' ? c.tr : c.ar}
              </button>
            ))}
          </div>
          <button type="button" className="btn-primary" data-testid="boss-start"
            disabled={!all}
            onClick={() => {
              setShield(true);
              setBoss(bossPhases(wave, rng(Date.now() % 99991)));
              setBossIdx(0);
              setBuilt([]);
              setPhase('boss');
            }}>
            <Shield size={18} /> {t(lang, 'chainBoss')}
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'boss') {
    return (
      <div data-testid="chain-boss">
        <div className="hud">
          <span>👑 {t(lang, 'chainBoss')}</span>
          <span className="hud-score" data-testid="score">{score}</span>
          <span><Flame size={16} /> ×{(1 + Math.min(combo, 20) * 0.5).toFixed(1)}</span>
        </div>
        <div className="hp-bar boss" role="progressbar"
          aria-valuenow={boss.length - bossIdx} aria-valuemax={boss.length}>
          <div style={{ width: `${boss.length ? ((boss.length - bossIdx) / boss.length) * 100 : 0}%` }} />
        </div>
        <div className="problem-card">
          <p className="prompt-text">
            {bossRule ? (lang === 'tr' ? bossRule.nameTr : bossRule.nameAr) : ''}
          </p>
          <div className="prompt-tex" dir="ltr"><Tex tex={bossInst?.promptTex ?? ''} block /></div>
          <div className="cast-built" dir="ltr">
            {built.length
              ? built.map((tile, i) => <span key={i} className="cast-tile built"><Tex tex={tile} /></span>)
              : <span className="cast-placeholder">{t(lang, 'chainCast')}</span>}
          </div>
          <div className="tile-pool" dir="ltr">
            {bossPool.map((tile, i) => (
              <button key={`${tile}-${i}`} type="button" data-testid="cast-tile"
                className={`cast-tile${flashTile === tile ? ' flash' : ''}`}
                disabled={built.includes(tile) && bossInst?.tiles.filter((x) => x === tile).length === built.filter((x) => x === tile).length}
                onClick={() => tapBossTile(tile)}>
                <Tex tex={tile} />
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }



  if (phase === 'gauntlet-end') {
    return (
      <div className="game-title game-boss" data-testid="gauntlet-end">
        <span className="game-title-icon">{gauntletPassed ? '🏆' : '🏁'}</span>
        <strong>{t(lang, gauntletPassed ? 'chainGauntletPass' : 'chainGauntletFail')}</strong>
        <small>{t(lang, 'score')}: {score}</small>
        <button type="button" className="btn-primary"
          onClick={() => setPhase('map')}>
          {t(lang, 'chainMap')}
        </button>
      </div>
    );
  }

  if (phase === 'title') {
    const identity = GAME_IDENTITY[waveType(pendingWave)];
    return (
      <button type="button" data-testid="game-title"
        className={`game-title ${identity.palette}`}
        onClick={() => beginWave(pendingWave)}>
        <span className="game-title-icon">{identity.icon}</span>
        <strong>{lang === 'tr' ? identity.genreTr : identity.genreAr}</strong>
        <small>{t(lang, 'chainWave')} {pendingWave}</small>
      </button>
    );
  }

  // ---- rhythm chant + swipe-combo waves ----
  const finishWaveToDraft = () => {
    setDraft(draftOptions(useGame.getState().chain.rules, relics, rng(Date.now() % 99991)));
    setPhase('draft');
  };

  if (phase === 'rhythm') {
    const expectedLane = RHYTHM_SEQUENCE[rhythmIdx];
    const tapLane = (lane: number) => {
      if (rhythmTrap) return;
      if (lane !== expectedLane) {
        // minus lane is distinct: wrong sign names the misconception
        setBanner(`${t(lang, 'trapSign')}: sin→cos→−sin→−cos`);
        window.setTimeout(() => setBanner(null), 2400);
        setCombo(0); sfx.wrong(); haptics.wrong();
        recordChainCast(lane % 2 === 0 ? 'sin' : 'cos', false);
        return;
      }
      const next = rhythmIdx + 1;
      setRhythmIdx(next);
      setCombo(next);
      setScore((sc) => sc + castScore(8, next, false));
      sfx.cast(next); haptics.cast();
      if (next >= RHYTHM_SEQUENCE.length) {
        recordChainCast('sin', true, { mechanic: 'rhythm', nearMiss: true });
        recordChainCast('cos', true, { mechanic: 'rhythm', nearMiss: true });
        setRhythmTrap(true);
        setBuilt([]);
      }
    };
    return (
      <div data-testid="chain-rhythm" className="game-rhythm">
        <div className="hud">
          <span>{t(lang, 'chainWave')} {wave} · 🎵</span>
          <span><Flame size={16} /> {combo}</span>
          <span className="hud-score" data-testid="score">{score}</span>
        </div>
        {banner && <div className="chain-banner" role="status">{banner}</div>}
        <p className="prompt-text">{t(lang, 'chainRhythm')}</p>
        {!rhythmTrap ? (
          <div className="rhythm-lanes" dir="ltr">
            {RHYTHM_LANES.map((lane, i) => (
              <button key={lane} type="button" data-testid="rhythm-lane"
                className={`rhythm-lane${i >= 2 ? ' minus' : ''}${i === expectedLane ? ' expected' : ''}`}
                onClick={() => tapLane(i)}>
                <Tex tex={lane} />
              </button>
            ))}
          </div>
        ) : (
          <div className="cast-panel" data-testid="rhythm-trap">
            <p className="prompt-text">{t(lang, 'chainRhythmTrap')}</p>
            <div className="prompt-tex" dir="ltr"><Tex tex={RHYTHM_TRAP.promptTex} block /></div>
            <div className="cast-built" dir="ltr">
              {built.map((tile, i) => (
                <span key={i} className="cast-tile built"><Tex tex={tile} /></span>
              ))}
              {!built.length && <span className="cast-placeholder">✨</span>}
            </div>
            <div className="tile-pool" dir="ltr">
              {shuffle([...RHYTHM_TRAP.tiles, ...RHYTHM_TRAP.distractors], rng(97))
                .map((tile, i) => (
                  <button key={`${tile}-${i}`} type="button" data-testid="cast-tile"
                    className={`cast-tile${flashTile === tile ? ' flash' : ''}`}
                    onClick={() => {
                      const want = RHYTHM_TRAP.tiles[built.length];
                      if (tile !== want) {
                        setFlashTile(want ?? null);
                        window.setTimeout(() => setFlashTile(null), 900);
                        setBanner(t(lang, TRAP_LABEL[RHYTHM_TRAP.misconception]));
                        window.setTimeout(() => setBanner(null), 2400);
                        sfx.wrong();
                        recordChainCast('chain', false);
                        return;
                      }
                      const next = [...built, tile];
                      setBuilt(next);
                      sfx.cast(next.length + 4);
                      if (next.length >= RHYTHM_TRAP.tiles.length) {
                        recordChainCast('chain', true, { mechanic: 'rhythm', nearMiss: true, condition: true });
                        setScore((sc) => sc + castScore(30, combo, true));
                        confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
                        window.setTimeout(finishWaveToDraft, 600);
                      }
                    }}>
                    <Tex tex={tile} />
                  </button>
                ))}
            </div>
          </div>
        )}
        <p className="input-hint">{rhythmIdx}/{RHYTHM_SEQUENCE.length}</p>
      </div>
    );
  }

  if (phase === 'swipe') {
    const plan = swipePlanRef.current[swipeIdx];
    const rule = plan ? RULE_BY_ID[plan.ruleId] : undefined;
    const inst = rule?.instances[plan?.instanceIdx ?? 0];
    const wantDir: SwipeDir | undefined = rule ? FAMILY_SWIPE[rule.family] : undefined;
    const doSwipe = (dir: SwipeDir | null) => {
      if (!rule || swipeStruck || !dir) return;
      if (dir !== wantDir) {
        setBanner(`${lang === 'tr' ? rule.nameTr : rule.nameAr}: ${t(lang, 'chainSwipeHint')}`);
        window.setTimeout(() => setBanner(null), 2400);
        setCombo(0); sfx.wrong(); haptics.wrong();
        return;
      }
      setSwipeStruck(true);
      setBuilt([]);
      sfx.cast(swipeIdx + 2); haptics.cast();
    };
    return (
      <div data-testid="chain-swipe" className="game-swipe">
        <div className="hud">
          <span>{t(lang, 'chainWave')} {wave} · 👆</span>
          <span><Flame size={16} /> {combo}</span>
          <span className="hud-score" data-testid="score">{score}</span>
        </div>
        {banner && <div className="chain-banner" role="status">{banner}</div>}
        <p className="prompt-text">{t(lang, 'chainSwipe')}</p>
        <p className="input-hint">{t(lang, 'chainSwipeHint')}</p>
        <div className="swipe-pad" data-testid="swipe-pad"
          onPointerDown={(ev) => {
            swipeStartRef.current = { x: ev.clientX, y: ev.clientY };
          }}
          onPointerUp={(ev) => {
            const start = swipeStartRef.current;
            swipeStartRef.current = null;
            if (start) doSwipe(swipeDirection(ev.clientX - start.x, ev.clientY - start.y));
          }}>
          <span style={{ fontSize: 34 }}>{rule ? FAMILY_ICON[rule.family] : ''}</span>
          {inst && <Tex tex={inst.promptTex} block />}
          <small>{rule ? (lang === 'tr' ? rule.nameTr : rule.nameAr) : ''} · {swipeIdx + 1}/4</small>
        </div>
        {swipeStruck && rule && inst && (
          <div className="cast-panel" data-testid="swipe-cast">
            <div className="cast-built" dir="ltr">
              {built.map((tile, i) => (
                <span key={i} className="cast-tile built"><Tex tex={tile} /></span>
              ))}
              {!built.length && <span className="cast-placeholder">✨</span>}
            </div>
            <div className="tile-pool" dir="ltr">
              {shuffle([...inst.tiles, ...inst.distractors], rng(55 + swipeIdx))
                .map((tile, i) => (
                  <button key={`${tile}-${i}`} type="button" data-testid="cast-tile"
                    className={`cast-tile${flashTile === tile ? ' flash' : ''}`}
                    onClick={() => {
                      const want = inst.tiles[built.length];
                      if (tile !== want) {
                        setFlashTile(want ?? null);
                        window.setTimeout(() => setFlashTile(null), 900);
                        setBanner(`${t(lang, TRAP_LABEL[rule.misconception])}: ${lang === 'tr' ? rule.whyTr : rule.whyAr}`);
                        window.setTimeout(() => setBanner(null), 2600);
                        sfx.wrong();
                        recordChainCast(rule.id, false);
                        return;
                      }
                      const next = [...built, tile];
                      setBuilt(next);
                      sfx.cast(next.length);
                      if (next.length >= inst.tiles.length) {
                        recordChainCast(rule.id, true, { mechanic: 'swipe', condition: inst.tiles.includes('C') || inst.tiles.includes('ln|x|') });
                        setScore((sc) => sc + castScore(rule.chips, combo, false));
                        setCombo((c) => c + 1);
                        sfx.explosion(); haptics.explosion();
                        if (swipeIdx + 1 >= 4) {
                          window.setTimeout(finishWaveToDraft, 500);
                        } else {
                          setSwipeIdx(swipeIdx + 1);
                          setSwipeStruck(false);
                          setBuilt([]);
                        }
                      }
                    }}>
                    <Tex tex={tile} />
                  </button>
                ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (phase === 'orbit' && nodeRule && nodeInst) {
    return (
      <div data-testid="chain-orbit-wrap" className="game-orbit">
        <div className="hud">
          <span>{t(lang, 'chainWave')} {wave} · {t(lang, 'chainOrbit')}</span>
          <span aria-label={t(lang, 'lives')}>
            {Array.from({ length: 6 }, (_, i) => (
              <Heart key={i} size={16} fill={i < hp ? '#ff5d73' : 'none'} color="#ff5d73" />
            ))}
          </span>
          <span><Flame size={16} /> ×{orbitComboMult(Math.max(0, orbitStreak - 1))}</span>
          <span className="hud-score" data-testid="score">{score}</span>
        </div>
        <div className="pursuer-bar" role="progressbar" aria-label={t(lang, 'chainPursuer')}
          aria-valuenow={Math.round(pressure * 100)} aria-valuemax={100}>
          <div style={{ width: `${pressure * 100}%` }} />
          <span>🏃 {t(lang, 'chainPursuer')}</span>
        </div>
        {banner && <div className="chain-banner" role="status">{banner}</div>}
        <div className={`arena orbit-arena${shake ? ' shake' : ''}`}
          data-testid="chain-orbit" onClick={tapOrbit}>
          <div className="orbit-ring" style={{ left: `${curPos.x}%`, top: `${curPos.y}%` }} />
          <div className="orbit-node current" style={{
            left: `${curPos.x}%`, top: `${curPos.y}%`,
            borderColor: FAMILY_COLOR[nodeRule.family],
          }}>
            <span>{FAMILY_ICON[nodeRule.family]}</span>
            <small>{lang === 'tr' ? nodeRule.nameTr : nodeRule.nameAr}</small>
          </div>
          <div className="orbit-node next" data-testid="orbit-next" style={{
            left: `${nextPos.x}%`, top: `${nextPos.y}%`,
            borderColor: FAMILY_COLOR[nodeRule.family],
          }}>
            <Tex tex={nodeInst.promptTex} />
          </div>
          <div className="orbit-ball" style={{ left: `${ball.x}%`, top: `${ball.y}%` }}>⚽</div>
          {particles.map((pt) => (
            <span key={pt.id} className="particle"
              style={{ left: `${pt.x}%`, top: `${pt.y}%`, background: pt.color, opacity: pt.life }} />
          ))}
          {floaters.map((f) => (
            <span key={f.id} className="floater"
              style={{ left: `${f.x}%`, top: `${f.y}%`, opacity: f.life }}>{f.text}</span>
          ))}
        </div>
        <p className="input-hint" role="status">
          {node.revenge ? t(lang, 'chainRevenge') : t(lang, 'chainNextNode')}
          {': '}<strong>{lang === 'tr' ? nodeRule.nameTr : nodeRule.nameAr}</strong>
          {' · '}{orbitPasses}/6
          <br /><small>{lang === 'tr' ? nodeRule.whyTr : nodeRule.whyAr}</small>
        </p>
        {node.gate && !gateCleared ? (
          <div className="cast-panel" data-testid="gate-panel">
            <p className="prompt-text">{t(lang, 'chainGate')}</p>
            <div className="prompt-tex" dir="ltr"><Tex tex={nodeInst.promptTex} block /></div>
            <div className="cast-built" dir="ltr">
              {built.length
                ? built.map((tile, i) => (
                  <span key={i} className="cast-tile built"><Tex tex={tile} /></span>))
                : <span className="cast-placeholder">✨</span>}
            </div>
            <div className="tile-pool" dir="ltr">
              {gatePool.map((tile, i) => (
                <button key={`${tile}-${i}`} type="button" data-testid="cast-tile"
                  className={`cast-tile${flashTile === tile ? ' flash' : ''}`}
                  onClick={() => tapGateTile(tile)}>
                  <Tex tex={tile} />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="input-hint">{t(lang, 'chainOrbitHint')}</p>
        )}
      </div>
    );
  }

  // arena
  return (
    <div data-testid="chain-arena-wrap">
      <div className="hud">
        <span>{t(lang, 'chainWave')} {wave}</span>
        <span aria-label={t(lang, 'lives')}>
          {Array.from({ length: 6 }, (_, i) => (
            <Heart key={i} size={16} fill={i < hp ? '#ff5d73' : 'none'} color="#ff5d73" />
          ))}
          {shield && <Shield size={16} color="#8ec5ff" />}
        </span>
        <span><Flame size={16} /> ×{(1 + Math.min(combo, 20) * 0.5).toFixed(1)}</span>
        <span className="hud-score" data-testid="score">{score}</span>
      </div>
      {banner && <div className="chain-banner" role="status">{banner}</div>}
      <div
        className={`arena${shake ? ' shake' : ''}`}
        data-testid="chain-arena"
        onPointerMove={(ev) => {
          if (ev.buttons === 0 && ev.pointerType === 'mouse') return;
          const rect = ev.currentTarget.getBoundingClientRect();
          setPlayer({
            x: Math.max(6, Math.min(94, ((ev.clientX - rect.left) / rect.width) * 100)),
            y: Math.max(10, Math.min(92, ((ev.clientY - rect.top) / rect.height) * 100)),
          });
        }}
      >
        {enemies.map((e) => {
          const rule = RULE_BY_ID[e.plan.ruleId];
          const inst = rule?.instances[e.plan.instanceIdx];
          if (!rule || !inst) return null;
          return (
            <button
              key={e.uid}
              type="button"
              data-testid="chain-enemy"
              aria-label={lang === 'tr' ? rule.nameTr : rule.nameAr}
              className={`enemy${e.plan.elite ? ' elite' : ''}${targetUid === e.uid ? ' targeted' : ''}`}
              style={{
                left: `${e.x}%`, top: `${e.y}%`,
                borderColor: FAMILY_COLOR[rule.family],
                boxShadow: `0 0 18px ${FAMILY_COLOR[rule.family]}66`,
              }}
              onPointerDown={(ev) => ev.stopPropagation()}
              onClick={() => {
                setTargetUid(e.uid);
                setBuilt([]);
                castStartRef.current = performance.now();
                sfx.tap();
              }}
            >
              <span className="enemy-icon">{e.plan.elite ? '👹' : FAMILY_ICON[rule.family]}</span>
              <Tex tex={inst.promptTex} />
            </button>
          );
        })}
        {particles.map((p) => (
          <span key={p.id} className="particle"
            style={{ left: `${p.x}%`, top: `${p.y}%`, background: p.color, opacity: p.life }} />
        ))}
        {floaters.map((f) => (
          <span key={f.id} className="floater"
            style={{ left: `${f.x}%`, top: `${f.y}%`, opacity: f.life }}>{f.text}</span>
        ))}
        <div className="player" style={{ left: `${player.x}%`, top: `${player.y}%` }}
          aria-hidden="true">🧙</div>
        {paused && <div className="arena-paused">⏸</div>}
      </div>

      {target && targetRule && targetInst ? (
        <div className="cast-panel" data-testid="cast-panel">
          <p className="prompt-text">
            {target.plan.elite
              ? `${t(lang, 'chainElite')} (${t(lang, TRAP_LABEL[targetRule.misconception])})`
              : scaffold === 0 ? t(lang, 'chainRecognize')
                : scaffold === 1 ? t(lang, 'chainComplete')
                  : t(lang, 'chainCast')}
            {' · '}<strong>{lang === 'tr' ? targetRule.nameTr : targetRule.nameAr}</strong>
          </p>
          {target.plan.elite && (
            <div className="hint-box" role="status">
              <span dir="ltr"><Tex tex={targetInst.wrongAnswers[0] ?? ''} /></span>
              {' — '}{t(lang, TRAP_LABEL[targetRule.misconception])}
            </div>
          )}
          {scaffold === 0 && !demoSeen.has(target.uid) ? (
            <div data-testid="worked-demo">
              <div className="cast-built" dir="ltr">
                {targetInst.tiles.map((tile, i) => (
                  <span key={i} className="cast-tile built"><Tex tex={tile} /></span>
                ))}
              </div>
              <p className="input-hint">{lang === 'tr' ? targetRule.whyTr : targetRule.whyAr}</p>
              <button type="button" className="btn-primary" data-testid="demo-done"
                onClick={() => setDemoSeen((prev) => new Set(prev).add(target.uid))}>
                {t(lang, 'chainCast')}
              </button>
            </div>
          ) : (<>
          <div className="cast-built" dir="ltr">
            {scaffold === 1 && (
              <span className="cast-tile built"><Tex tex={targetInst.tiles[0] ?? ''} /></span>
            )}
            {built.map((tile, i) => (
              <span key={i} className="cast-tile built"><Tex tex={tile} /></span>
            ))}
            {!built.length && scaffold !== 1 && (
              <span className="cast-placeholder">✨</span>
            )}
          </div>
          <div className="tile-pool" dir="ltr">
            {pool.map((tile, i) => (
              <button key={`${tile}-${i}`} type="button" data-testid="cast-tile"
                className={`cast-tile${flashTile === tile ? ' flash' : ''}`}
                onClick={() => tapTile(tile)}>
                <Tex tex={tile} />
              </button>
            ))}
          </div>
          </>)}
        </div>
      ) : (
        <p className="input-hint" role="status">{t(lang, 'chainTapEnemy')}</p>
      )}
    </div>
  );
}
