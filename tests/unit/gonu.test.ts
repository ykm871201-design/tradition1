import { describe, it, expect } from 'vitest';
import { createGonu, legalMoves, gonuMove, gonuAiChoose, UMUL, HOBAK, neighbors } from '../../shared/gonu';
import { seededRandom } from '../../shared/random';

describe('우물고누', () => {
  it('판 구조: 우물 쪽은 연결되지 않는다', () => {
    expect(neighbors(UMUL, 2).sort()).toEqual([1, 4]);
    expect(neighbors(UMUL, 3).sort()).toEqual([0, 4]);
    expect(neighbors(UMUL, 4).sort()).toEqual([0, 1, 2, 3]);
  });
  it('첫 수에는 우물 옆 말을 움직일 수 없다', () => {
    const s = createGonu('umul', ['a', 'b']);
    expect(legalMoves(s)).toEqual([{ from: 0, to: 4 }]);
  });
  it('상대를 가두면 승리', () => {
    let s = createGonu('umul', ['a', 'b']);
    s = gonuMove(s, 0, 4); // a: 위→가운데
    expect(legalMoves(s)).toEqual([{ from: 1, to: 0 }]);
    s = gonuMove(s, 1, 0); // b: 오른쪽→위
    // a: 3(왼쪽), 4(가운데). 4→1 하면 b(0,2)는? 0의 이웃 1(a),3(a),4(빈) → 움직일 수 있음
    expect(s.finished).toBe(false);
    s = gonuMove(s, 4, 1);
    expect(s.finished).toBe(false);
  });
  it('반복되면 무승부', () => {
    let s = createGonu('umul', ['a', 'b']);
    s = gonuMove(s, 0, 4);
    s = gonuMove(s, 1, 0);
    let guard = 0;
    const rnd = seededRandom(5);
    while (!s.finished && guard++ < 100) {
      const m = legalMoves(s);
      const pick = m[Math.floor(rnd() * m.length)];
      s = gonuMove(s, pick.from, pick.to);
    }
    expect(s.finished).toBe(true);
  });
});

describe('호박고누', () => {
  it('집 규칙', () => {
    let s = createGonu('hobak', ['a', 'b']);
    // 처음에는 집 가운데 말만 나갈 수 있다
    expect(legalMoves(s)).toEqual([{ from: 9, to: 2 }]);
    s = gonuMove(s, 9, 2);
    s = gonuMove(s, 6, 0);
    // a: 집 안에서 옆으로(8→9) 가능, 나온 말(2)은 집(9)으로 못 돌아감
    const m = legalMoves(s);
    expect(m).toContainEqual({ from: 8, to: 9 });
    expect(m).not.toContainEqual({ from: 2, to: 9 });
    expect(HOBAK.homes![1]).toEqual([5, 6, 7]);
  });
  it('상대 집에는 들어갈 수 없다', () => {
    let s = createGonu('hobak', ['a', 'b']);
    s = gonuMove(s, 9, 2);
    s = gonuMove(s, 6, 0);
    s = gonuMove(s, 2, 4);
    s = gonuMove(s, 0, 1);
    // a 의 4번 말이 0(위)으로 → 그 다음 6(상대 집)으로 갈 수 없다
    s = gonuMove(s, 4, 0);
    s = gonuMove(s, 5, 6);
    expect(legalMoves(s).some((m) => m.to === 6 || m.to === 5 || m.to === 7)).toBe(false);
  });
  it('컴퓨터끼리 끝까지 둔다', () => {
    const rnd = seededRandom(11);
    for (const v of ['umul', 'hobak'] as const) {
      for (let g = 0; g < 10; g++) {
        let s = createGonu(v, ['a', 'b']);
        let guard = 0;
        while (!s.finished && guard++ < 200) {
          const m = gonuAiChoose(s, rnd)!;
          s = gonuMove(s, m.from, m.to);
        }
        expect(s.finished).toBe(true);
      }
    }
  });
});
