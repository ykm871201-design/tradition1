import { describe, it, expect } from 'vitest';
import { PUZZLES, isSolved, validateSubmission, readEquation, buildSlots } from '../../shared/sangaji';
import { solve } from '../../shared/sangajiSolver';

describe('산가지 퍼즐 15개', () => {
  it('쉬움·보통·어려움 각 5문제', () => {
    expect(PUZZLES.length).toBe(15);
    for (const lv of ['easy', 'normal', 'hard']) expect(PUZZLES.filter((p) => p.level === lv).length).toBe(5);
    expect(new Set(PUZZLES.map((p) => p.kind))).toEqual(new Set(['fish', 'triangle', 'square', 'shape', 'equation']));
  });
  for (const p of PUZZLES) {
    it(`${p.id} ${p.title}: 처음엔 풀리지 않고, ${p.maxMoves}개 이하로 풀 수 있다`, () => {
      const slots = new Set(buildSlots(p.lattice).map((s) => s.id));
      for (const id of p.initial) expect(slots.has(id), id).toBe(true);
      expect(new Set(p.initial).size).toBe(p.initial.length);
      expect(isSolved(p, p.initial)).toBe(false);
      const r = solve(p, 1000);
      expect(r.moves).toBeGreaterThan(0);
      expect(r.moves).toBeLessThanOrEqual(p.maxMoves);
      for (const sol of r.solutions) expect(validateSubmission(p, sol).ok).toBe(true);
      if (p.lattice.kind === 'equation') console.log(p.id, readEquation(p.lattice.cells, new Set(p.initial)), '->', r.solutions.map((s) => readEquation((p.lattice as any).cells, new Set(s))).join(', '));
      else console.log(p.id, 'min moves', r.moves, 'solutions', r.solutions.length);
    }, 60000);
  }
  it('막대 수나 옮긴 횟수가 맞지 않으면 거절', () => {
    const p = PUZZLES.find((x) => x.id === 'e2')!;
    expect(validateSubmission(p, p.initial.slice(1)).ok).toBe(false);
    expect(validateSubmission(p, [...p.initial.slice(1), 'zzz']).ok).toBe(false);
  });
});
