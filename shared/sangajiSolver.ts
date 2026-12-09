import { buildSlots, isSolved, type PuzzleDef } from './sangaji.js';

function* combos<T>(arr: T[], k: number, start = 0, cur: T[] = []): Generator<T[]> {
  if (cur.length === k) { yield cur.slice(); return; }
  for (let i = start; i <= arr.length - (k - cur.length); i++) {
    cur.push(arr[i]); yield* combos(arr, k, i + 1, cur); cur.pop();
  }
}

/** moves 개를 옮겨서 풀리는 모든 해 (moves 이하) */
export function solve(p: PuzzleDef, limit = 50): { moves: number; solutions: string[][] } {
  const all = buildSlots(p.lattice).map((s) => s.id);
  const init = new Set(p.initial);
  const empty = all.filter((id) => !init.has(id));
  for (let k = 0; k <= p.maxMoves; k++) {
    const sols: string[][] = [];
    for (const rem of combos(p.initial, k)) {
      const remSet = new Set(rem);
      const base = p.initial.filter((x) => !remSet.has(x));
      for (const add of combos(empty, k)) {
        const cand = [...base, ...add];
        if (isSolved(p, cand)) { sols.push(cand); if (sols.length >= limit) return { moves: k, solutions: sols }; }
      }
    }
    if (sols.length) return { moves: k, solutions: sols };
  }
  return { moves: -1, solutions: [] };
}
