import { parse, type MathNode } from 'mathjs';
import type { IntervalAnswer } from './types';

/**
 * Pure-TypeScript math verifier. No eval / new Function.
 * Equivalence is decided by AST structure + numeric sampling, never string matching.
 */

export type Verdict = { ok: boolean; reason: string };

const ok = (): Verdict => ({ ok: true, reason: 'ok' });
const fail = (reason: string): Verdict => ({ ok: false, reason });

const ALLOWED_SYMBOLS = new Set(['x', 'C', 'e', 'pi']);
const ALLOWED_FUNCTIONS = new Set([
  'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh',
  'exp', 'log', 'log10', 'log2', 'sqrt', 'abs',
]);

function normalize(expr: string): string {
  return expr
    .replace(/−/g, '-')
    .replace(/·/g, '*')
    .replace(/\bln\s*\(/g, 'log(')
    .replace(/\barcsin\s*\(/g, 'asin(')
    .replace(/\barccos\s*\(/g, 'acos(')
    .replace(/\barctan\s*\(/g, 'atan(')
    .trim();
}

type Parsed = { node: MathNode } | { error: string };

function parseSafe(raw: string): Parsed {
  const expr = normalize(raw ?? '');
  if (!expr) return { error: 'empty' };
  if (expr.length > 512) return { error: 'too-long' };
  let node: MathNode;
  try {
    node = parse(expr);
  } catch {
    return { error: 'parse-error' };
  }
  let bad: string | null = null;
  let nodeCount = 0;
  node.traverse((n: MathNode, path: string | null, parent: MathNode | null) => {
    if (bad) return;
    nodeCount += 1;
    if (nodeCount > 128) { bad = 'too-complex'; return; }
    // mathjs traverse also visits a FunctionNode's name SymbolNode — skip it.
    if (parent?.type === 'FunctionNode' && path === 'fn') return;
    if (n.type === 'SymbolNode') {
      const name = (n as unknown as { name: string }).name;
      if (!ALLOWED_SYMBOLS.has(name)) bad = `unknown-symbol:${name}`;
    } else if (n.type === 'FunctionNode') {
      const fn = n as unknown as { fn: { name: string }; args: MathNode[] };
      if (!ALLOWED_FUNCTIONS.has(fn.fn.name)) bad = `unknown-function:${fn.fn.name}`;
      else if (fn.args.length !== 1) bad = 'bad-arity';
    } else if (n.type === 'AssignmentNode' || n.type === 'AccessorNode' || n.type === 'IndexNode') {
      bad = 'not-an-expression';
    }
  });
  if (bad) return { error: bad };
  // Depth cap: reject pathological nesting before evaluation.
  const depth = (n: MathNode): number => {
    const kids = (n as unknown as { args?: MathNode[]; content?: MathNode });
    const childList = kids.args ?? (kids.content ? [kids.content] : []);
    return childList.length === 0 ? 1 : 1 + Math.max(...childList.map(depth));
  };
  if (depth(node) > 24) return { error: 'too-deep' };
  return { node };
}

function evalAt(node: MathNode, x: number): number {
  try {
    const v = node.compile().evaluate({ x, C: 0, e: Math.E, pi: Math.PI });
    return typeof v === 'number' ? v : NaN;
  } catch {
    return NaN;
  }
}

const SAMPLES = [0.3, 0.7, 1.3, 2.1, 3.0, -0.6, -1.4, -2.3, 0.05, 4.2];

function close(a: number, b: number, tol: number): boolean {
  return Math.abs(a - b) <= tol * (1 + Math.abs(b));
}

/** Expression equivalence by numeric sampling. */
export function checkExpression(userRaw: string, correctExpr: string): Verdict {
  const user = parseSafe(userRaw);
  if ('error' in user) return fail(user.error);
  const correct = parseSafe(correctExpr);
  if ('error' in correct) return fail('bank-error');
  let valid = 0;
  for (const x of SAMPLES) {
    const cv = evalAt(correct.node, x);
    if (!Number.isFinite(cv)) continue;
    const uv = evalAt(user.node, x);
    if (!Number.isFinite(uv)) return fail('undefined-where-defined');
    if (!close(uv, cv, 1e-6)) return fail('not-equivalent');
    valid++;
  }
  if (valid < 4) return fail('insufficient-domain');
  return ok();
}

/** Numeric answer check (accepts fractions / expressions like sqrt(2)/2). */
export function checkNumeric(userRaw: string, value: number, tolerance: number): Verdict {
  const user = parseSafe(userRaw);
  if ('error' in user) return fail(user.error);
  let hasX = false;
  user.node.traverse((n: MathNode) => {
    if (n.type === 'SymbolNode' && (n as unknown as { name: string }).name === 'x') hasX = true;
  });
  if (hasX) return fail('expected-number');
  const uv = evalAt(user.node, 0);
  if (!Number.isFinite(uv)) return fail('not-a-number');
  return Math.abs(uv - value) <= Math.max(tolerance, 1e-9) ? ok() : fail('wrong-value');
}

function countSymbol(node: MathNode, name: string): number {
  let count = 0;
  node.traverse((n: MathNode) => {
    if (n.type === 'SymbolNode' && (n as unknown as { name: string }).name === name) count++;
  });
  return count;
}

/**
 * +C anti-cheat (AST-level): C must appear exactly once, as a standalone
 * top-level additive term with coefficient +1.
 * Rejects: missing C, x^2+0*C, x^2+C*x, x^2+2*C, x^2-C, C inside a function, ...
 */
export function checkPlusC(userRaw: string): Verdict {
  const user = parseSafe(userRaw);
  if ('error' in user) return fail(user.error);
  const total = countSymbol(user.node, 'C');
  if (total === 0) return fail('missing-plus-c');
  if (total > 1) return fail('c-not-constant');

  // Flatten top-level +/- chain into signed terms.
  type Term = { node: MathNode; sign: 1 | -1 };
  const terms: Term[] = [];
  const walk = (n: MathNode, sign: 1 | -1): void => {
    if (n.type === 'ParenthesisNode') {
      walk((n as unknown as { content: MathNode }).content, sign);
      return;
    }
    if (n.type === 'OperatorNode') {
      const op = n as unknown as { op: string; args: MathNode[] };
      if (op.op === '+' && op.args.length === 2) {
        const [l, r] = op.args; if (l && r) { walk(l, sign); walk(r, sign); } return;
      }
      if (op.op === '-' && op.args.length === 2) {
        const [l, r] = op.args; if (l && r) { walk(l, sign); walk(r, (sign * -1) as 1 | -1); } return;
      }
      if (op.op === '-' && op.args.length === 1) {
        const only = op.args[0]; if (only) walk(only, (sign * -1) as 1 | -1); return;
      }
    }
    terms.push({ node: n, sign });
  };
  walk(user.node, 1);

  const cTerms = terms.filter((t) => countSymbol(t.node, 'C') > 0);
  if (cTerms.length !== 1) return fail('c-not-constant');
  const t = cTerms[0];
  if (!t) return fail('c-not-constant');
  const isBareC =
    t.node.type === 'SymbolNode' &&
    (t.node as unknown as { name: string }).name === 'C';
  if (!isBareC || t.sign !== 1) return fail('c-not-constant');
  return ok();
}

/** True if AST contains log(abs(...)) structure. */
export function hasAbsLog(userRaw: string): boolean {
  const user = parseSafe(userRaw);
  if ('error' in user) return false;
  let found = false;
  user.node.traverse((n: MathNode) => {
    if (n.type === 'FunctionNode') {
      const fn = n as unknown as { fn: { name: string }; args: MathNode[] };
      if (fn.fn.name === 'log' && fn.args.length === 1) {
        fn.args[0]?.traverse((inner: MathNode) => {
          if (inner.type === 'FunctionNode' &&
              (inner as unknown as { fn: { name: string } }).fn.name === 'abs') {
            found = true;
          }
        });
      }
    }
  });
  return found;
}

function numericDerivative(node: MathNode, x: number): number {
  const h = 1e-5 * (1 + Math.abs(x));
  const a = evalAt(node, x + h);
  const b = evalAt(node, x - h);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
  return (a - b) / (2 * h);
}

/**
 * Antiderivative check: +C anti-cheat, ln|x| domain rule, then numeric
 * derivative of the player's answer vs derivative of the correct one.
 */
export function checkAntiderivative(
  userRaw: string,
  correctExpr: string,
  requiresAbsLog: boolean,
  sampleComponents?: { points: number[] }[],
): Verdict {
  const plusC = checkPlusC(userRaw);
  if (!plusC.ok) return plusC;
  if (requiresAbsLog && !hasAbsLog(userRaw)) return fail('missing-abs-log');

  const user = parseSafe(userRaw);
  if ('error' in user) return fail(user.error);
  const correct = parseSafe(correctExpr);
  if ('error' in correct) return fail('bank-error');

  const samples = sampleComponents?.length
    ? sampleComponents.flatMap((c) => c.points)
    : SAMPLES;
  let valid = 0;
  let validNegative = 0;
  for (const x of samples) {
    const cd = numericDerivative(correct.node, x);
    if (!Number.isFinite(cd)) continue;
    const ud = numericDerivative(user.node, x);
    if (!Number.isFinite(ud)) return fail('undefined-where-defined');
    if (!close(ud, cd, 2e-3)) return fail('wrong-antiderivative');
    valid++;
    if (x < 0) validNegative++;
  }
  if (valid < 4) return fail('insufficient-domain');
  if (requiresAbsLog && validNegative < 1) return fail('missing-abs-log');
  return ok();
}

/**
 * Interval answer check. Accepted syntax (keypad-friendly):
 *   [a,b]  (a,b)  [a,b)  (a,b]  with a/b numbers, fractions, -inf/inf.
 * Endpoints compared numerically; openness must match exactly.
 */
export function parseInterval(raw: string): IntervalAnswer | null {
  const m = /^\s*([[(])\s*([^,]+?)\s*,\s*([^\])]+?)\s*([\])])\s*$/.exec(raw ?? '');
  if (!m) return null;
  const endpoint = (txt: string): number | null | undefined => {
    const t = txt.trim().toLowerCase().replace(/−/g, '-');
    if (t === '-inf' || t === '-∞' || t === '-infinity') return null;
    if (t === 'inf' || t === '+inf' || t === '∞' || t === '+∞') return null;
    const parsed = parseSafe(t);
    if ('error' in parsed) return undefined;
    const v = evalAt(parsed.node, 0);
    return Number.isFinite(v) ? v : undefined;
  };
  const lo = endpoint(m[2] ?? '');
  const hi = endpoint(m[3] ?? '');
  if (lo === undefined || hi === undefined) return null;
  return { lo, hi, loOpen: m[1] === '(', hiOpen: m[4] === ')' };
}

export function checkInterval(userRaw: string, correct: IntervalAnswer): Verdict {
  if (!userRaw?.trim()) return fail('empty');
  const user = parseInterval(userRaw);
  if (!user) return fail('parse-interval');
  const eqEnd = (a: number | null, b: number | null) =>
    a === null || b === null ? a === b : Math.abs(a - b) <= 1e-9 * (1 + Math.abs(b));
  if (!eqEnd(user.lo, correct.lo) || !eqEnd(user.hi, correct.hi)) {
    return fail('wrong-interval');
  }
  // Infinite endpoints are always open mathematically.
  const loOpen = correct.lo === null ? true : user.loOpen;
  const hiOpen = correct.hi === null ? true : user.hiOpen;
  if (loOpen !== correct.loOpen || hiOpen !== correct.hiOpen) {
    return fail('wrong-interval-openness');
  }
  return ok();
}

/** Scalar-or-DNE: correct answer may be a number or "does not exist". */
export function checkScalarOrDne(
  userRaw: string,
  correct: { dne: boolean; value?: number; tolerance?: number },
): Verdict {
  const t = (userRaw ?? '').trim().toLowerCase();
  if (!t) return fail('empty');
  const saysDne = ['dne', 'yok', 'yoktur', 'tanımsız', 'لا توجد', 'غير موجودة',
    'لا يوجد'].includes(t);
  if (correct.dne) return saysDne ? ok() : fail('limit-dne');
  if (saysDne) return fail('limit-exists');
  return checkNumeric(userRaw, correct.value ?? NaN, correct.tolerance ?? 1e-6);
}
