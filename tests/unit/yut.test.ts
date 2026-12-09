import { describe, it, expect } from 'vitest';
import { yutPath, createYut, yutThrow, yutMove, yutMoveOptions, WAIT, DONE, yutRemovePlayer, yutAiChoose, randomSticks, sticksValue, yutRemaining } from '../../shared/yut';
import { seededRandom } from '../../shared/random';

const T = (n: number) => [true, true, true, true].map((_, i) => i < n); // n개 평평 → 도(1)~윷(4), 0 → 모

describe('윷판 길', () => {
  it('바깥길과 지름길', () => {
    expect(yutPath(WAIT, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(yutPath(5, 3)).toEqual([20, 21, 22]);
    expect(yutPath(5, 5)).toEqual([20, 21, 22, 23, 24]); // 방을 지나면 곧게
    expect(yutPath(22, 3)).toEqual([27, 28, 0, DONE]); // 방에 멈추면 지름길
    expect(yutPath(10, 3)).toEqual([25, 26, 22]);
    expect(yutPath(26, 3)).toEqual([22, 27, 28]);
    expect(yutPath(24, 2)).toEqual([15, 16]);
    expect(yutPath(19, 1)).toEqual([0, DONE]);
    expect(yutPath(18, 5)).toEqual([19, 0, DONE]);
    expect(yutPath(3, 2)).toEqual([4, 5]);
    expect(yutPath(4, 3)).toEqual([5, 6, 7]); // 모서리를 지나가면 바깥길
  });
  it('남은 칸', () => {
    expect(yutRemaining(22)).toBe(3);
    expect(yutRemaining(5)).toBe(11);
    expect(yutRemaining(1)).toBe(19);
  });
  it('윷 결과 값', () => {
    expect(sticksValue(T(1))).toBe(1);
    expect(sticksValue(T(4))).toBe(4);
    expect(sticksValue(T(0))).toBe(5);
  });
  it('공정한 확률', () => {
    const rnd = seededRandom(7);
    const c = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 16000; i++) c[sticksValue(randomSticks(rnd))]++;
    expect(c[2] / 16000).toBeCloseTo(6 / 16, 1);
    expect(c[5] / 16000).toBeCloseTo(1 / 16, 1);
  });
});

describe('윷놀이 진행', () => {
  it('윷·모는 한 번 더, 잡으면 한 번 더', () => {
    let s = createYut(['a', 'b'], { team: false, pieceCount: 2 });
    s = yutThrow(s, T(4)); // 윷
    expect(s.throwsLeft).toBe(1);
    s = yutThrow(s, T(0)); // 모
    expect(s.throwsLeft).toBe(1);
    s = yutThrow(s, T(1)); // 도
    expect(s.throwsLeft).toBe(0);
    expect(s.pending).toEqual([4, 5, 1]);
    expect(() => yutThrow(s, T(1))).toThrow();
    s = yutMove(s, 0, 4);
    s = yutMove(s, 0, 1); // 4 → 5
    expect(s.pieces[0][0]).toBe(5);
    s = yutMove(s, 1, 5);
    expect(s.pieces[0][1]).toBe(5);
    expect(s.turn).toBe(1);
    // b가 개로 2칸
    s = yutThrow(s, T(2));
    s = yutMove(s, 0, 2);
    expect(s.turn).toBe(0);
    // a의 업힌 말(5) 이 걸(3)로 22(방)
    s = yutThrow(s, T(3));
    const opts = yutMoveOptions(s);
    expect(opts.find((o) => o.from === 5)!.group).toEqual([0, 1]);
    s = yutMove(s, 0, 3);
    expect(s.pieces[0]).toEqual([22, 22]);
    expect(s.turn).toBe(1);
    // b: 2 → 개 → 4, 다시 a 차례에서 잡기 실험
    s = yutThrow(s, T(2));
    s = yutMove(s, 0, 2);
    expect(s.pieces[1][0]).toBe(4);
    // a 도: 방(22) → 27 , 이번엔 b 말이 없으니 그냥 이동
    s = yutThrow(s, T(1));
    s = yutMove(s, 1, 1);
    expect(s.pieces[0]).toEqual([27, 27]);
    // b가 새 말로 도 → 1
    s = yutThrow(s, T(1));
    s = yutMove(s, 1, 1);
    // a: 27 에서 개 → 0 → 도착 (두 말 함께)
    s = yutThrow(s, T(2));
    s = yutMove(s, 0, 2);
    expect(s.finished).toBe(true);
    expect(s.winnerSide).toBe(0);
  });

  it('잡기와 추가 던지기', () => {
    let s = createYut(['a', 'b'], { team: false, pieceCount: 2 });
    s = yutThrow(s, T(3));
    s = yutMove(s, 0, 3); // a: 3
    s = yutThrow(s, T(1));
    s = yutMove(s, 0, 1); // b: 1
    s = yutThrow(s, T(1));
    s = yutMove(s, 0, 1); // a: 4
    s = yutThrow(s, T(3));
    s = yutMove(s, 0, 3); // b: 1 → 4  잡기!
    expect(s.pieces[0][0]).toBe(WAIT);
    expect(s.turn).toBe(1);
    expect(s.throwsLeft).toBe(1);
    expect(s.lastMove!.captured[0]).toEqual({ side: 0, pieces: [0] });
  });

  it('윷이 나온 뒤 잡으면 남은 결과는 그대로, 던지기 1번 추가', () => {
    let s = createYut(['a', 'b'], { team: false, pieceCount: 2 });
    s = yutThrow(s, T(2));
    s = yutMove(s, 0, 2); // a: 2
    s = yutThrow(s, T(4)); // b 윷
    s = yutThrow(s, T(2)); // b 개
    s = yutMove(s, 0, 2); // b: 2 잡기
    expect(s.throwsLeft).toBe(1);
    expect(s.pending).toEqual([4]);
    expect(yutMoveOptions(s)).toEqual([]); // 먼저 던져야 함
    s = yutThrow(s, T(1));
    expect(s.pending).toEqual([4, 1]);
  });

  it('팀전: 같은 팀 말을 함께 쓴다', () => {
    let s = createYut(['a1', 'b1', 'a2', 'b2'], { team: true, pieceCount: 4 });
    expect(s.sideCount).toBe(2);
    expect(s.sideOf).toEqual([0, 1, 0, 1]);
    s = yutThrow(s, T(1));
    s = yutMove(s, 0, 1);
    s = yutThrow(s, T(3));
    s = yutMove(s, 0, 3); // b1: 3
    s = yutThrow(s, T(1)); // a2 가 a1 의 말을 움직인다
    s = yutMove(s, 0, 1);
    expect(s.pieces[0][0]).toBe(2);
    s = yutThrow(s, T(1)); // b2 가 b1 의 말을 움직인다
    s = yutMove(s, 0, 1);
    expect(s.pieces[1][0]).toBe(4);
    expect(s.turn).toBe(0);
  });

  it('나간 학생 처리', () => {
    let s = createYut(['a', 'b', 'c'], { team: false, pieceCount: 2 });
    s = yutRemovePlayer(s, 0);
    expect(s.turn).toBe(1);
    expect(s.finished).toBe(false);
    s = yutRemovePlayer(s, 2);
    expect(s.finished).toBe(true);
    expect(s.winnerSide).toBe(1);
  });

  it('컴퓨터끼리 끝까지 둔다', () => {
    const rnd = seededRandom(3);
    for (let g = 0; g < 30; g++) {
      let s = createYut(['me', 'cpu'], { team: false, pieceCount: 4 });
      let guard = 0;
      while (!s.finished && guard++ < 2000) {
        if (s.throwsLeft > 0) s = yutThrow(s, randomSticks(rnd));
        else {
          const o = yutAiChoose(s, rnd)!;
          s = yutMove(s, o.piece, o.value);
        }
      }
      expect(s.finished).toBe(true);
    }
  });
});

describe('윷 입력 검증', () => {
  it('정수가 아닌 말 번호·결과 값은 거절하고 상태를 바꾸지 않는다', () => {
    let s = createYut(['a', 'b'], { team: false, pieceCount: 2 });
    s = yutThrow(s, T(2)); // 개
    const before = JSON.stringify(s);
    for (const piece of [0.5, NaN, -1, 2, Infinity]) expect(() => yutMove(s, piece, 2)).toThrow(/없는 말/);
    for (const value of [NaN, 2.5]) expect(() => yutMove(s, 0, value)).toThrow(/움직일 수 없어요/);
    expect(JSON.stringify(s)).toBe(before);
    expect(yutMove(s, 0, 2).pieces[0][0]).not.toBe(WAIT);
  });
});
