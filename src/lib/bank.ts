import rawBank from '../data/bank_v1.json';
import { BankSchema, type Problem } from './types';

const parsed = BankSchema.parse(rawBank);
export const PROBLEMS: Problem[] = parsed.problems;

export function byTopic(topic: string): Problem[] {
  return PROBLEMS.filter((p) => p.topic === topic);
}
export function byId(id: string): Problem | undefined {
  return PROBLEMS.find((p) => p.id === id);
}
export function shuffled<T>(arr: readonly T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function sample<T>(arr: readonly T[], n: number): T[] {
  return shuffled(arr).slice(0, n);
}
