import { describe, it, expect } from 'vitest';
import { simulateThrow, POT_DISTANCES, createTuho, tuhoThrow, tuhoTimeUp, TUHO_ARROWS, rankByScore, quantize, clamp } from '../../shared/tuho';

describe('투호 물리', () => {
  it('모든 거리에서 넣을 수 있고, 성공 범위가 너무 좁지 않다', () => {
    POT_DISTANCES.forEach((_, i) => {
      for (const angle of [35, 45, 55]) {
        let hits = 0;
        for (let p = 0; p <= 1000; p++) if (simulateThrow({ angle, power: p / 1000 }, i).hit) hits++;
        expect(hits, `거리 ${i} 각도 ${angle}`).toBeGreaterThan(30); // 힘 범위의 3% 이상
      }
    });
  });
  it('같은 입력은 같은 결과', () => {
    const a = simulateThrow({ angle: 45.04, power: 0.4321 }, 3);
    const b = simulateThrow({ angle: 45.0, power: 0.432 }, 3);
    expect(a).toEqual(b);
  });
});

describe('투호 진행', () => {
  it('점수·중복·시간', () => {
    let s = createTuho(['a', 'b'], 1000);
    const now = s.startAt + 10;
    s = tuhoThrow(s, 'a', 0, { angle: 45, power: 0 }, now);
    expect(s.per.a.thrown).toBe(1);
    expect(() => tuhoThrow(s, 'a', 0, { angle: 45, power: 0.5 }, now)).toThrow(); // 같은 화살 다시
    expect(() => tuhoThrow(s, 'a', 1, { angle: 45, power: 0.5 }, s.endAt + 5000)).toThrow();
    for (let i = 1; i < TUHO_ARROWS; i++) s = tuhoThrow(s, 'a', i, { angle: 45, power: 0.5 }, now);
    expect(() => tuhoThrow(s, 'a', 10, { angle: 45, power: 0.5 }, now)).toThrow();
    expect(s.finished).toBe(false);
    expect(() => tuhoTimeUp(s, now)).toThrow();
    s = tuhoTimeUp(s, s.endAt + 1);
    expect(s.finished).toBe(true);
  });
  it('동점 공동 순위', () => {
    const r = rankByScore([{ id: 'a', score: 3 }, { id: 'b', score: 5 }, { id: 'c', score: 3 }]);
    expect(r.map((x) => x.rank)).toEqual([1, 2, 2]);
  });
});

describe('투호 입력 검증', () => {
  it('숫자가 아닌 각도·힘·번호는 거절하고, NaN 이 판정에 퍼지지 않는다', () => {
    const s = createTuho(['a', 'b'], 1000);
    const now = s.startAt + 10;
    for (const input of [
      { angle: NaN, power: 0.5 },
      { angle: 45, power: NaN },
      { angle: Infinity, power: 0.5 },
      { angle: 'x' as unknown as number, power: 0.5 },
    ])
      expect(() => tuhoThrow(s, 'a', 0, input, now)).toThrow(/올바르지/);
    for (const index of [NaN, 0.5]) expect(() => tuhoThrow(s, 'a', index, { angle: 45, power: 0.5 }, now)).toThrow(/올바르지/);
    expect(s.per.a.thrown).toBe(0);
    const q = quantize({ angle: NaN, power: NaN });
    expect(Number.isFinite(q.angle) && Number.isFinite(q.power)).toBe(true);
    expect(clamp(NaN, 1, 2)).toBe(1);
    expect(clamp(Infinity, 1, 2)).toBe(2);
  });
});
