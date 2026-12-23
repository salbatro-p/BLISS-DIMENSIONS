/**
 * Chain Reaction — pure game/learning logic (no React, fully tested).
 *
 * Learning engine (research 2026-12-22): spaced retrieval production is
 * the attack itself (intrinsic integration). An invisible spawn director
 * serves due rules first, interleaves confusable lookalikes, fades the
 * scaffold per rule (recognition → completion → production → speed),
 * and only calls a rule "mastered" after correct production in ≥3
 * spaced sessions (successive relearning). No leaderboards, no streak
 * punishment, no energy timers.
 */
import { EVOLUTIONS, LOOKALIKES, RULES, RULE_BY_ID, type Rule } from './rules';

/** Scaffold level per rule: 0 recognition, 1 completion, 2 production, 3 speed. */
export type Scaffold = 0 | 1 | 2 | 3;

export interface RuleProgress {
  scaffold: Scaffold;
  /** Distinct session dates (yyyy-mm-dd) with a correct production. */
  correctSessions: string[];
  /** Epoch ms when the rule is next due (spawn director priority). */
  dueAt: number;
  /** Current spacing interval in days. */
  intervalDays: number;
  casts: number;
  correctCasts: number;
  lapses: number;
  mechanics: string[];
  nearMiss: boolean;
  condition: boolean;
  bestMs: number;
}

export interface CastContext {
  mechanic?: string;
  nearMiss?: boolean;
  condition?: boolean;
  ms?: number;
}

export function freshRuleProgress(now = Date.now()): RuleProgress {
  return {
    scaffold: 0, correctSessions: [], dueAt: now,
    intervalDays: 0, casts: 0, correctCasts: 0, lapses: 0,
    mechanics: [], nearMiss: false, condition: false, bestMs: 0,
  };
}

/**
 * Verified mastery — repetition until SURE. A rule is "learned" only
 * when produced correctly from memory across ≥3 spaced sessions, in
 * ≥3 different games/mechanics, including near-miss discrimination
 * and condition recall, at production scaffold or above. One success
 * never counts as learned; until then the director keeps returning it.
 */
export function isMastered(p: RuleProgress | undefined): boolean {
  return !!p
    && p.correctSessions.length >= 3
    && p.scaffold >= 2
    && (p.mechanics?.length ?? 0) >= 3
    && p.nearMiss === true
    && p.condition === true;
}
/** Honest partial state for the album (0..1 toward verified mastery). */
export function masteryFraction(p: RuleProgress | undefined): number {
  if (!p) return 0;
  const parts = [
    Math.min(1, p.correctSessions.length / 3),
    Math.min(1, (p.mechanics?.length ?? 0) / 3),
    p.nearMiss ? 1 : 0,
    p.condition ? 1 : 0,
    Math.min(1, p.scaffold / 2),
  ];
  return parts.reduce((a, b) => a + b, 0) / parts.length;
}

/**
 * Record one cast. Correct production (scaffold ≥1) promotes the
 * scaffold and stretches the interval; a lapse demotes one level and
 * makes the rule due again soon (more loot, never punishment).
 */
export function recordCast(
  prev: RuleProgress | undefined,
  correct: boolean,
  today: string,
  now = Date.now(),
  ctx: CastContext = {},
): RuleProgress {
  const p: RuleProgress = prev
    ? { ...freshRuleProgress(now), ...prev,
        correctSessions: [...prev.correctSessions],
        mechanics: [...(prev.mechanics ?? [])] }
    : freshRuleProgress(now);
  p.casts += 1;
  if (correct) {
    p.correctCasts += 1;
    if (p.scaffold >= 1 && !p.correctSessions.includes(today)) {
      p.correctSessions.push(today);
    }
    if (ctx.mechanic && !ctx.mechanic.startsWith('training')
      && !p.mechanics.includes(ctx.mechanic)) {
      p.mechanics.push(ctx.mechanic);
    }
    p.nearMiss = p.nearMiss || ctx.nearMiss === true;
    p.condition = p.condition || ctx.condition === true;
    if (ctx.ms && (p.bestMs === 0 || ctx.ms < p.bestMs)) p.bestMs = ctx.ms;
    p.scaffold = Math.min(3, p.scaffold + 1) as Scaffold;
    p.intervalDays = p.intervalDays === 0 ? 1 : Math.min(30, p.intervalDays * 2);
    p.dueAt = now + p.intervalDays * 86_400_000;
  } else {
    p.lapses += 1;
    p.scaffold = Math.max(0, p.scaffold - 1) as Scaffold;
    p.intervalDays = 0;
    p.dueAt = now; // due again today — the director will resend it
  }
  return p;
}

/** Deterministic RNG (mulberry32) so waves/tests are reproducible. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: readonly T[], rand: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = out[i] as T; out[i] = out[j] as T; out[j] = tmp;
  }
  return out;
}

export interface SpawnPlan {
  ruleId: string;
  instanceIdx: number;
  elite: boolean;
}

/**
 * Spawn director: due rules first (most overdue), then new rules, then
 * lookalikes of whatever was just served (interleaved discrimination),
 * mastered rules only as rare combo fodder. Deterministic given seed.
 */
export function planWave(
  progress: Record<string, RuleProgress>,
  wave: number,
  count: number,
  rand: () => number,
  now = Date.now(),
): SpawnPlan[] {
  // Weakest rules over-sampled (keybr-style): lapses and low accuracy
  // outrank mere due-ness, so production practice targets weakness.
  const weakness = (id: string): number => {
    const p = progress[id];
    if (!p) return 0;
    const acc = p.casts ? p.correctCasts / p.casts : 1;
    return p.lapses * 2 + (1 - acc) * 3;
  };
  const due = RULES
    .filter((r) => progress[r.id] && (progress[r.id]?.dueAt ?? 0) <= now)
    .sort((a, b) => weakness(b.id) - weakness(a.id)
      || (progress[a.id]?.dueAt ?? 0) - (progress[b.id]?.dueAt ?? 0));
  const fresh = shuffle(RULES.filter((r) => !progress[r.id]), rand);
  const rest = shuffle(
    RULES.filter((r) => progress[r.id] && (progress[r.id]?.dueAt ?? 0) > now),
    rand,
  );
  const queue: Rule[] = [...due, ...fresh, ...rest];
  const picked: Rule[] = [];
  for (const rule of queue) {
    if (picked.length >= count) break;
    if (!picked.some((p) => p.id === rule.id)) picked.push(rule);
    // Interleave: right after serving a rule, slip in its lookalike.
    const look = (LOOKALIKES[rule.id] ?? [])
      .map((id) => RULE_BY_ID[id])
      .find((r) => r && !picked.some((p) => p.id === r.id));
    if (look && picked.length < count && rand() < 0.7) picked.push(look);
  }
  // Top up with repeats (different instance) if the pool ran dry.
  let guard = 0;
  while (picked.length < count && guard++ < 50) {
    const r = queue[Math.floor(rand() * queue.length)] ?? RULES[0];
    if (r) picked.push(r);
  }
  return picked.slice(0, count).map((rule, i) => ({
    ruleId: rule.id,
    instanceIdx: Math.floor(rand() * rule.instances.length),
    // Error-spotting elite: last enemy of every 3rd wave.
    elite: waveType(wave) === 'elite-arena' && i === count - 1,
  }));
}

/** Chips × Mult scoring (Balatro two-axis explosion). */
export function castScore(chips: number, combo: number, fast: boolean): number {
  const mult = 1 + Math.min(combo, 20) * 0.5;
  return Math.round(chips * mult * (fast ? 1.5 : 1));
}

export type DraftKind = 'weapon' | 'heal' | 'relic';
export interface DraftOption {
  kind: DraftKind;
  ruleId?: string;
  relicId?: string;
}

export const RELICS = [
  {
    id: 'co-negative', nameTr: 'Ko-Negatif Tılsımı', nameAr: 'تعويذة المرافق السالب',
    descTr: 'Trigonometri büyülerinde işaret hatası kalkanı verir.',
    descAr: 'درع ضد خطأ الإشارة في تعويذات المثلثات.',
  },
  {
    id: 'plus-c-shield', nameTr: '+C Kalkanı', nameAr: 'درع الثابت',
    descTr: 'İntegral büyüsünde +C unutursan kalkan kurtarır.',
    descAr: 'ينقذك الدرع إن نسيت الثابت في التكامل.',
  },
  {
    id: 'slow-time', nameTr: 'Zaman Yavaşlatma', nameAr: 'إبطاء الزمن',
    descTr: 'Düşmanlar %25 yavaşlar.',
    descAr: 'يبطئ الأعداء بنسبة خمسة وعشرين بالمئة.',
  },
] as const;

/** Draft 1-of-3 after each wave: new rule-weapon / heal / relic. */
export function draftOptions(
  progress: Record<string, RuleProgress>,
  ownedRelics: readonly string[],
  rand: () => number,
): DraftOption[] {
  const unlearned = shuffle(RULES.filter((r) => !progress[r.id]), rand);
  const options: DraftOption[] = [];
  const weapon = unlearned[0] ?? shuffle(RULES, rand)[0];
  if (weapon) options.push({ kind: 'weapon', ruleId: weapon.id });
  options.push({ kind: 'heal' });
  const relic = RELICS.find((r) => !ownedRelics.includes(r.id));
  if (relic) options.push({ kind: 'relic', relicId: relic.id });
  else if (unlearned[1]) options.push({ kind: 'weapon', ruleId: unlearned[1].id });
  return shuffle(options, rand).slice(0, 3);
}

/** Evolutions whose components are all manually mastered. */
export function unlockedEvolutions(
  progress: Record<string, RuleProgress>,
): string[] {
  return EVOLUTIONS
    .filter((e) => e.requires.every((id) => isMastered(progress[id])))
    .map((e) => e.id);
}

/** Composite boss: phases peel outer→inner, interleaving rule types. */
export interface BossPhase {
  ruleId: string;
  instanceIdx: number;
  labelTex: string;
}
export function bossPhases(wave: number, rand: () => number): BossPhase[] {
  const pool = shuffle(
    RULES.filter((r) => r.family === 'structure' || r.family === 'integral'),
    rand,
  );
  const n = Math.min(3 + Math.floor(wave / 5), 5);
  return pool.slice(0, n).map((rule, i) => ({
    ruleId: rule.id,
    instanceIdx: Math.floor(rand() * rule.instances.length),
    labelTex: i === 0 ? '(x^2+1)^5' : i === 1 ? 'x^2\\sin x' : '\\int xe^x\\,dx',
  }));
}

/** Pre-boss checklist (externalize, don't memorize — aviation lesson). */
export const BOSS_CHECKLIST = [
  { id: 'plus-c', tr: 'Belirsiz integralde +C var mı?', ar: 'هل الثابت موجود في التكامل غير المحدد؟' },
  { id: 'abs-log', tr: 'ln|x| mutlak değerli mi?', ar: 'هل اللوغاريتم بقيمة مطلقة؟' },
  { id: 'chain-factor', tr: 'Zincirde iç çarpan yazıldı mı?', ar: 'هل كتب عامل الداخل في السلسلة؟' },
  { id: 'sign', tr: 'Ko-fonksiyon eksi işareti kontrol edildi mi?', ar: 'هل فحصت إشارة المرافق السالبة؟' },
  { id: 'domain', tr: 'Payda sıfır olamaz — tanım kümesi tamam mı?', ar: 'المقام لا يصفر، هل المجال كامل؟' },
] as const;

/** Teach-the-apprentice: pick the correct why among lookalike whys. */
export interface TeachQuestion {
  ruleId: string;
  optionRuleIds: string[]; // shuffled; correct one is ruleId
}
export function teachQuestion(
  progress: Record<string, RuleProgress>,
  rand: () => number,
): TeachQuestion {
  const known = RULES.filter((r) => progress[r.id]);
  const rule = shuffle(known.length ? known : RULES, rand)[0] ?? RULES[0];
  const wrongPool = shuffle(
    RULES.filter((r) => r.id !== rule?.id && r.family === rule?.family),
    rand,
  );
  const wrongs = (wrongPool.length >= 2 ? wrongPool : shuffle(RULES, rand))
    .filter((r) => r.id !== rule?.id)
    .slice(0, 2);
  return {
    ruleId: rule?.id ?? 'power',
    optionRuleIds: shuffle([rule?.id ?? 'power', ...wrongs.map((r) => r.id)], rand),
  };
}

/** District mastery 0..1 for the palace map + knowledge gate. */
export function districtMastery(
  districtId: string,
  progress: Record<string, RuleProgress>,
): { total: number; mastered: number; seen: number; gateOpen: boolean } {
  const rules = RULES.filter((r) => r.district === districtId);
  const mastered = rules.filter((r) => isMastered(progress[r.id])).length;
  const seen = rules.filter((r) => progress[r.id]).length;
  // Knowledge gate: boss visible from day one, opens when every rule in
  // the district has been cast correctly at least once (comprehension).
  const gateOpen = rules.every(
    (r) => (progress[r.id]?.correctCasts ?? 0) >= 1,
  );
  return { total: rules.length, mastered, seen, gateOpen };
}

/**
 * Wave-type registry — variety by construction (zero-boredom goal).
 * New mechanic types register here and in the mode's phase switch;
 * the 5-wave cycle guarantees no two minutes feel the same:
 * orbit-chain → arena assembly → arena+elite → orbit-chain → boss.
 * Campfire teaching and draft choices punctuate between waves.
 */
export type WaveType = 'orbit' | 'arena' | 'rhythm' | 'elite-arena' | 'swipe' | 'boss';
export const WAVE_REGISTRY: Record<WaveType, { tempo: string }> = {
  orbit: { tempo: 'one-tap timing, combo climb, pursuer pressure' },
  arena: { tempo: 'dodge + tile assembly casting' },
  'elite-arena': { tempo: 'arena ending in an error-spotting elite' },
  boss: { tempo: 'checklist ritual + composite phases' },
  rhythm: { tempo: '4-beat trig cycle chant, minus lane, inner-beat trap' },
  swipe: { tempo: 'family gesture strike, then tile production' },
};
/** Genre identity per game — distinct controls, layout, palette, tempo. */
export const GAME_IDENTITY: Record<WaveType, {
  genreTr: string; genreAr: string; icon: string; palette: string;
}> = {
  orbit: { genreTr: 'Stadyum Zamanlaması', genreAr: 'توقيت الملعب', icon: '⚽', palette: 'game-orbit' },
  arena: { genreTr: 'Uzay Nişancısı', genreAr: 'قناص الفضاء', icon: '🚀', palette: 'game-arena' },
  rhythm: { genreTr: 'Neon Ritim Şeridi', genreAr: 'ممر الإيقاع النيوني', icon: '🎵', palette: 'game-rhythm' },
  'elite-arena': { genreTr: 'Hata Avcısı Arenasi', genreAr: 'ساحة صيد الأخطاء', icon: '🕵️', palette: 'game-elite' },
  swipe: { genreTr: 'Dojo Kombo Dövüşü', genreAr: 'قتال الدوجو بالحركات', icon: '🥋', palette: 'game-swipe' },
  boss: { genreTr: 'Bölüm Hız Koşusu', genreAr: 'سباق سرعة الأقسام', icon: '🏁', palette: 'game-boss' },
};
export function waveType(wave: number): WaveType {
  const cycle: WaveType[] = ['orbit', 'arena', 'rhythm', 'elite-arena', 'swipe', 'orbit', 'boss'];
  return cycle[(wave - 1) % cycle.length] ?? 'arena';
}

/**
 * Wydad-orbit fusion: nodes are the rules in curriculum order; the
 * chain itself engraves the sequence. One tap releases the ball along
 * the tangent; collect the next node in order, combo climbs ×1→×8
 * for fast successive passes, a pursuer (referee) closes in while
 * you linger. Due rules reappear as revenge nodes (spaced retrieval).
 */
export const ORBIT_LAP_MS = 2300; // measured Wydad Orbit lap ≈2.3s
export function orbitAngle(elapsedMs: number, lapMs = ORBIT_LAP_MS): number {
  return ((elapsedMs % lapMs) / lapMs) * Math.PI * 2;
}
/** Ball position on a circle (percent coords, y down). */
export function orbitBall(
  cx: number, cy: number, radius: number, angle: number,
): { x: number; y: number } {
  return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius };
}
/**
 * Tangent-release hit test: releasing at `angle` sends the ball along
 * the tangent (direction angle+90°). Hit iff that direction points at
 * the target centre within `toleranceRad` (generous early, tightens
 * as combo climbs — accuracy first, speed later).
 */
export function orbitHit(
  angle: number,
  ball: { x: number; y: number },
  target: { x: number; y: number },
  toleranceRad = 0.42,
): boolean {
  const tangent = angle + Math.PI / 2;
  const toTarget = Math.atan2(target.y - ball.y, target.x - ball.x);
  let diff = Math.abs(tangent - toTarget) % (Math.PI * 2);
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  return diff <= toleranceRad;
}
export function orbitTolerance(combo: number): number {
  return Math.max(0.2, 0.46 - combo * 0.035);
}
/** Combo multiplier ×1→×8 for fast successive passes (Wydad-measured). */
export function orbitComboMult(streak: number): number {
  return Math.min(8, 1 + streak);
}
/** Pursuer pressure 0..1; a pass pushes the referee back. */
export function pursuerStep(pressure: number, dtSec: number, passed: boolean): number {
  if (passed) return Math.max(0, pressure - 0.45);
  return Math.min(1, pressure + dtSec / 14); // gentle: ~14s lingering
}

/** Ordered chain: rule ids in curriculum order (RULES array order). */
export const CHAIN_SEQUENCE: string[] = RULES.map((r) => r.id);
export function nextChainNode(
  chainIndex: number,
  progress: Record<string, RuleProgress>,
  now = Date.now(),
): { ruleId: string; revenge: boolean; gate: boolean } {
  // Due rule (spaced retrieval) interrupts as a revenge node, unless it
  // is already the next in sequence.
  const due = RULES.find(
    (r) => progress[r.id] && (progress[r.id]?.dueAt ?? 0) <= now
      && (progress[r.id]?.lapses ?? 0) > 0,
  );
  const seqId = CHAIN_SEQUENCE[chainIndex % CHAIN_SEQUENCE.length] ?? 'power';
  if (due && due.id !== seqId) {
    return { ruleId: due.id, revenge: true, gate: true };
  }
  // Every 5th node is an assembly gate (elite/boss-style cast).
  return { ruleId: seqId, revenge: false, gate: chainIndex % 5 === 4 };
}

/** Daily missions (Wydad-style pull-back, zero streak punishment). */
export interface DailyMissions {
  date: string;
  collected: number;
  casts: number;
  bestCombo: number;
  claimed: string[];
}
export const MISSION_DEFS = [
  { id: 'collect-10', target: 10, metric: 'collected' as const,
    tr: '10 kural düğümü topla', ar: 'اجمع 10 عقد قواعد', insight: 20 },
  { id: 'cast-5', target: 5, metric: 'casts' as const,
    tr: '5 doğru büyü fırlat', ar: 'أطلق 5 تعويذات صحيحة', insight: 20 },
  { id: 'combo-4', target: 4, metric: 'bestCombo' as const,
    tr: 'Kombo ×4 e ulaş', ar: 'صل إلى مضاعف أربعة', insight: 30 },
];
export function freshMissions(today: string): DailyMissions {
  return { date: today, collected: 0, casts: 0, bestCombo: 0, claimed: [] };
}
export function missionProgress(
  m: DailyMissions,
): { id: string; done: boolean; claimed: boolean }[] {
  return MISSION_DEFS.map((d) => ({
    id: d.id,
    done: m[d.metric] >= d.target,
    claimed: m.claimed.includes(d.id),
  }));
}

/**
 * Rhythm chant: derivative cycle sin→cos→−sin→−cos as a 4-beat loop.
 * The minus is a distinct lane/sound (never smoothed over); the final
 * trap call sin(3x) demands the extra inner-beat tile 3 (chain factor).
 */
export const RHYTHM_LANES = ['\\sin x', '\\cos x', '-\\sin x', '-\\cos x'] as const;
export const RHYTHM_SEQUENCE: number[] = [
  0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, // three trig cycles
];
export const RHYTHM_TRAP = {
  promptTex: '\\frac{d}{dx}\\sin(3x)',
  tiles: ['3', '\\cos(3x)'],
  distractors: ['\\cos(3x)', '-3\\cos(3x)'],
  misconception: 'missing_chain_factor' as const,
};

/** Swipe-combo: gesture per family; integral = mirror gesture. */
export type SwipeDir = 'up' | 'right' | 'left' | 'down';
export const FAMILY_SWIPE: Record<string, SwipeDir> = {
  power: 'up', trig: 'right', explog: 'left', structure: 'down',
  limit: 'up', integral: 'down', // integral mirrors derivative families
};
export function swipeDirection(
  dx: number, dy: number,
): SwipeDir | null {
  if (Math.hypot(dx, dy) < 28) return null;
  return Math.abs(dx) > Math.abs(dy)
    ? (dx > 0 ? 'right' : 'left')
    : (dy > 0 ? 'down' : 'up');
}
