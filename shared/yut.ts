/**
 * 윷놀이 규칙 엔진 (클라이언트·서버 공용, 순수 함수)
 *
 * 말판 번호
 *  - 바깥 길 0~19 : 0은 출발·도착점(참먹이, 오른쪽 아래), 위로 1→5(오른쪽 위 모서리), 왼쪽으로 6→10(왼쪽 위),
 *    아래로 11→15(왼쪽 아래), 오른쪽으로 16→19 를 지나 0으로 돌아온다.
 *  - 5번 모서리에서 가운데로 가는 지름길: 20, 21 → 22(방, 가운데) → 23, 24 → 15
 *  - 10번 모서리에서 가운데로 가는 지름길: 25, 26 → 22(방) → 27, 28 → 0(도착)
 *  - 방(22)에 멈춘 말은 가장 빠른 길(27, 28 → 도착)로 간다.
 *  - 출발점(0)에 도착하거나 지나가면 '난 말'(도착)이 된다. (단순화 규칙)
 */

export const WAIT = -1;
export const DONE = 99;

export const YUT_NAMES: Record<number, string> = { 1: '도', 2: '개', 3: '걸', 4: '윷', 5: '모' };

/** 각 칸의 화면 좌표 (0~100) */
export const YUT_NODE_POS: [number, number][] = (() => {
  const p: [number, number][] = [];
  p[0] = [100, 100];
  for (let i = 1; i <= 5; i++) p[i] = [100, 100 - i * 20];
  for (let i = 6; i <= 10; i++) p[i] = [100 - (i - 5) * 20, 0];
  for (let i = 11; i <= 15; i++) p[i] = [0, (i - 10) * 20];
  for (let i = 16; i <= 19; i++) p[i] = [(i - 15) * 20, 100];
  const t = 100 / 6;
  p[20] = [100 - t, t];
  p[21] = [100 - 2 * t, 2 * t];
  p[22] = [50, 50];
  p[23] = [2 * t, 100 - 2 * t];
  p[24] = [t, 100 - t];
  p[25] = [t, t];
  p[26] = [2 * t, 2 * t];
  p[27] = [100 - 2 * t, 100 - 2 * t];
  p[28] = [100 - t, 100 - t];
  return p;
})();

export const YUT_BOARD_LINES: [number, number][] = (() => {
  const l: [number, number][] = [];
  for (let i = 0; i < 19; i++) l.push([i, i + 1]);
  l.push([19, 0]);
  l.push([5, 20], [20, 21], [21, 22], [22, 23], [23, 24], [24, 15]);
  l.push([10, 25], [25, 26], [26, 22], [22, 27], [27, 28], [28, 0]);
  return l;
})();

/** 큰 점(모서리·방) */
export const YUT_BIG_NODES = [0, 5, 10, 15, 22];

function successor(node: number, prev: number): number {
  if (node >= 0 && node <= 18) return node + 1;
  switch (node) {
    case 19: return 0;
    case 20: return 21;
    case 21: return 22;
    case 22: return prev === 21 ? 23 : 27;
    case 23: return 24;
    case 24: return 15;
    case 25: return 26;
    case 26: return 22;
    case 27: return 28;
    case 28: return 0;
  }
  throw new Error('bad node ' + node);
}

/**
 * pos에서 steps칸 갈 때 지나가는 칸들. 도착하면 마지막 원소가 DONE.
 */
export function yutPath(pos: number, steps: number): number[] {
  if (pos === DONE) return [];
  const path: number[] = [];
  let cur = pos === WAIT ? 0 : pos;
  let prev = -1;
  for (let s = 0; s < steps; s++) {
    let nxt: number;
    if (s === 0 && pos !== WAIT && (cur === 5 || cur === 10 || cur === 22)) {
      nxt = cur === 5 ? 20 : cur === 10 ? 25 : 27;
    } else {
      nxt = successor(cur, prev);
    }
    if (nxt === 0) {
      path.push(0);
      path.push(DONE);
      return path;
    }
    path.push(nxt);
    prev = cur;
    cur = nxt;
  }
  return path;
}

export function yutDest(pos: number, steps: number): number {
  const p = yutPath(pos, steps);
  return p[p.length - 1];
}

/** 도착까지 남은 칸 수 (방·모서리에서는 지름길 기준) */
export function yutRemaining(pos: number): number {
  if (pos === DONE) return 0;
  const p = yutPath(pos, 40);
  return p.indexOf(0) + 1;
}

export interface YutLastThrow {
  sticks: boolean[]; // true = 평평한 면(배)이 위
  value: number; // 1~5
  by: number; // player index
  seq: number;
}

export interface YutLastMove {
  side: number;
  pieces: number[]; // 움직인 말 번호들
  from: number;
  path: number[];
  captured: { side: number; pieces: number[] }[];
  stacked: boolean;
  seq: number;
}

export interface YutState {
  kind: 'yut';
  players: string[]; // 차례 순서대로
  sideOf: number[]; // player index -> side
  sideCount: number;
  team: boolean;
  pieces: number[][]; // [side][piece] = 위치
  turn: number; // player index
  throwsLeft: number;
  pending: number[];
  active: boolean[];
  lastThrow: YutLastThrow | null;
  lastMove: YutLastMove | null;
  winnerSide: number | null;
  finished: boolean;
  seq: number;
  message: string;
}

export function createYut(players: string[], opts: { team: boolean; pieceCount: number }): YutState {
  const team = opts.team && players.length === 4;
  const sideOf = players.map((_, i) => (team ? i % 2 : i));
  const sideCount = team ? 2 : players.length;
  const pieces = Array.from({ length: sideCount }, () => Array.from({ length: opts.pieceCount }, () => WAIT));
  return {
    kind: 'yut',
    players,
    sideOf,
    sideCount,
    team,
    pieces,
    turn: 0,
    throwsLeft: 1,
    pending: [],
    active: players.map(() => true),
    lastThrow: null,
    lastMove: null,
    winnerSide: null,
    finished: false,
    seq: 0,
    message: '',
  };
}

export function sticksValue(sticks: boolean[]): number {
  const flat = sticks.filter(Boolean).length;
  return flat === 0 ? 5 : flat;
}

/** 공정한 윷가락 4개 (각각 1/2 확률) */
export function randomSticks(rand: () => number): boolean[] {
  return [0, 1, 2, 3].map(() => rand() < 0.5);
}

export type YutError = string;

export function canThrow(s: YutState): boolean {
  return !s.finished && s.throwsLeft > 0;
}

export function yutThrow(s0: YutState, sticks: boolean[]): YutState {
  if (!canThrow(s0)) throw new Error('지금은 윷을 던질 수 없어요.');
  const s = clone(s0);
  const value = sticksValue(sticks);
  s.seq++;
  s.throwsLeft--;
  s.pending.push(value);
  if (value >= 4) s.throwsLeft++;
  s.lastThrow = { sticks, value, by: s.turn, seq: s.seq };
  s.message = value >= 4 ? `${YUT_NAMES[value]}! 한 번 더 던져요` : YUT_NAMES[value] + '!';
  return s;
}

export interface YutMoveOption {
  piece: number; // 대표 말 번호
  value: number;
  from: number;
  dest: number;
  path: number[];
  group: number[];
  captures: number; // 잡을 말 수
  stacks: boolean;
}

export function pieceGroup(s: YutState, side: number, piece: number): number[] {
  const pos = s.pieces[side][piece];
  if (pos === WAIT || pos === DONE) return [piece];
  return s.pieces[side].map((p, i) => (p === pos ? i : -1)).filter((i) => i >= 0);
}

export function yutMoveOptions(s: YutState): YutMoveOption[] {
  if (s.finished || s.throwsLeft > 0 || s.pending.length === 0) return [];
  const side = s.sideOf[s.turn];
  const mine = s.pieces[side];
  const reps: number[] = [];
  const seenPos = new Set<number>();
  let waitingAdded = false;
  mine.forEach((pos, i) => {
    if (pos === DONE) return;
    if (pos === WAIT) {
      if (!waitingAdded) {
        reps.push(i);
        waitingAdded = true;
      }
      return;
    }
    if (!seenPos.has(pos)) {
      seenPos.add(pos);
      reps.push(i);
    }
  });
  const values = [...new Set(s.pending)];
  const out: YutMoveOption[] = [];
  for (const value of values) {
    for (const piece of reps) {
      const from = mine[piece];
      const path = yutPath(from, value);
      const dest = path[path.length - 1];
      let captures = 0;
      let stacks = false;
      if (dest !== DONE) {
        s.pieces.forEach((arr, sd) => {
          arr.forEach((p) => {
            if (p === dest) {
              if (sd === side) stacks = true;
              else captures++;
            }
          });
        });
      }
      out.push({ piece, value, from, dest, path, group: pieceGroup(s, side, piece), captures, stacks });
    }
  }
  return out;
}

export function yutMove(s0: YutState, piece: number, value: number): YutState {
  if (s0.finished) throw new Error('게임이 끝났어요.');
  if (s0.throwsLeft > 0) throw new Error('먼저 윷을 던져요.');
  if (!Number.isInteger(value)) throw new Error('그 결과로는 움직일 수 없어요.');
  const idx = s0.pending.indexOf(value);
  if (idx < 0) throw new Error('그 결과로는 움직일 수 없어요.');
  const side = s0.sideOf[s0.turn];
  // 0.5·NaN 같은 값이 배열 칸으로 쓰이면 상태가 깨진다
  if (!Number.isInteger(piece) || piece < 0 || piece >= s0.pieces[side].length) throw new Error('없는 말이에요.');
  const from = s0.pieces[side][piece];
  if (from === DONE) throw new Error('이미 도착한 말이에요.');
  const s = clone(s0);
  s.seq++;
  s.pending.splice(idx, 1);
  const group = pieceGroup(s, side, piece);
  const path = yutPath(from, value);
  const dest = path[path.length - 1];
  const captured: { side: number; pieces: number[] }[] = [];
  let stacked = false;
  if (dest !== DONE) {
    s.pieces.forEach((arr, sd) => {
      if (sd === side) {
        if (arr.some((p, i) => p === dest && !group.includes(i))) stacked = true;
        return;
      }
      const caps: number[] = [];
      arr.forEach((p, i) => {
        if (p === dest) {
          arr[i] = WAIT;
          caps.push(i);
        }
      });
      if (caps.length) captured.push({ side: sd, pieces: caps });
    });
  }
  for (const g of group) s.pieces[side][g] = dest;
  s.lastMove = { side, pieces: group, from, path, captured, stacked, seq: s.seq };
  const names = YUT_NAMES[value];
  if (captured.length) {
    s.throwsLeft++;
    s.message = `${names}로 상대 말을 잡았어요! 한 번 더 던져요`;
  } else if (dest === DONE) {
    s.message = group.length > 1 ? `말 ${group.length}개가 함께 도착했어요!` : '말이 도착했어요!';
  } else if (stacked) {
    s.message = '말을 업었어요!';
  } else {
    s.message = '';
  }
  if (s.pieces[side].every((p) => p === DONE)) {
    s.finished = true;
    s.winnerSide = side;
    s.pending = [];
    s.throwsLeft = 0;
    s.message = '모든 말이 도착했어요!';
    return s;
  }
  if (s.throwsLeft === 0 && s.pending.length === 0) advanceTurn(s);
  return s;
}

function advanceTurn(s: YutState) {
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const t = (s.turn + k) % n;
    if (s.active[t]) {
      s.turn = t;
      break;
    }
  }
  s.throwsLeft = 1;
  s.pending = [];
}

/** 접속이 끊긴 학생 차례 넘기기 */
export function yutSkipTurn(s0: YutState): YutState {
  const s = clone(s0);
  s.seq++;
  advanceTurn(s);
  s.message = '차례를 넘겼어요.';
  return s;
}

/** 학생이 방을 나갔을 때 */
export function yutRemovePlayer(s0: YutState, playerIndex: number): YutState {
  const s = clone(s0);
  if (!s.active[playerIndex] || s.finished) return s;
  s.active[playerIndex] = false;
  s.seq++;
  const side = s.sideOf[playerIndex];
  const sideStillPlaying = s.active.some((a, i) => a && s.sideOf[i] === side);
  if (!sideStillPlaying) s.pieces[side] = s.pieces[side].map((p) => (p === DONE ? DONE : WAIT));
  const aliveSides = new Set(s.active.map((a, i) => (a ? s.sideOf[i] : -1)).filter((x) => x >= 0));
  if (aliveSides.size <= 1) {
    s.finished = true;
    s.winnerSide = aliveSides.size === 1 ? [...aliveSides][0] : null;
    s.message = '다른 친구들이 나가서 게임이 끝났어요.';
    return s;
  }
  if (s.turn === playerIndex) advanceTurn(s);
  return s;
}

export function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

/** Firebase는 빈 배열을 저장하지 않으므로 읽은 뒤 빈 배열을 복원한다 */
export function normalizeYut(raw: any): YutState {
  const s = raw as YutState;
  s.pending = s.pending ? Object.values(s.pending) as number[] : [];
  s.pieces = Object.values(s.pieces ?? []).map((a: any) => Object.values(a) as number[]);
  s.players = Object.values(s.players ?? []) as string[];
  s.sideOf = Object.values(s.sideOf ?? []) as number[];
  s.active = Object.values(s.active ?? []) as boolean[];
  s.lastThrow = s.lastThrow ?? null;
  if (s.lastThrow) s.lastThrow.sticks = Object.values(s.lastThrow.sticks) as boolean[];
  s.lastMove = s.lastMove ?? null;
  if (s.lastMove) {
    s.lastMove.pieces = Object.values(s.lastMove.pieces ?? []) as number[];
    s.lastMove.path = Object.values(s.lastMove.path ?? []) as number[];
    s.lastMove.captured = Object.values(s.lastMove.captured ?? []).map((c: any) => ({
      side: c.side,
      pieces: Object.values(c.pieces ?? []) as number[],
    }));
  }
  s.winnerSide = s.winnerSide ?? null;
  s.message = s.message ?? '';
  return s;
}

/* ------------------------------------------------------------------ */
/* 컴퓨터 (초등학생 수준) */

export function yutAiChoose(s: YutState, rand: () => number = Math.random): YutMoveOption | null {
  const opts = yutMoveOptions(s);
  if (!opts.length) return null;
  const side = s.sideOf[s.turn];
  let best: YutMoveOption | null = null;
  let bestScore = -Infinity;
  for (const o of opts) {
    let score = 0;
    if (o.dest === DONE) score += 60 * o.group.length;
    score += o.captures * 70;
    if (o.stacks) score += 12;
    if ([5, 10, 22].includes(o.dest)) score += 20;
    if (o.from === WAIT) score += 8;
    const before = o.from === WAIT ? 21 : yutRemaining(o.from);
    const after = o.dest === DONE ? 0 : yutRemaining(o.dest);
    score += (before - after) * 2;
    // 위험: 상대 말이 1~5칸 뒤에 있으면 잡힐 수 있다
    if (o.dest !== DONE) {
      let danger = 0;
      s.pieces.forEach((arr, sd) => {
        if (sd === side) return;
        arr.forEach((p) => {
          if (p === DONE) return;
          for (let v = 1; v <= 5; v++) if (yutDest(p, v) === o.dest) danger = Math.max(danger, v <= 3 ? 1 : 0.4);
        });
      });
      score -= danger * 25 * o.group.length;
    }
    score += rand() * 14; // 실수도 하는 컴퓨터
    if (score > bestScore) {
      bestScore = score;
      best = o;
    }
  }
  return best;
}
